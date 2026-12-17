import * as T from 'three';

// Two hot exhaust cones and a pair of fine wake ribbons, batched per harbor.
// Only incoming craft contribute. All vertices live in the same buffer in XR.
export function approachWake(root,compact){
  const count=compact?32:80;
  const g=new T.BufferGeometry(),v=new Float32Array(4*count*3),attributes=new Float32Array(4*count*4);
  const index=[];
  for(let i=0;i<count*4;i+=4)index.push(i,i+2,i+1,i+1,i+2,i+3);
  g.setIndex(index);
  g.setAttribute('position',new T.BufferAttribute(v,3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('plume',new T.BufferAttribute(attributes,4).setUsage(T.DynamicDrawUsage));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 plume;
      varying vec4 mask;
      void main(){
        mask=plume;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 mask;
      void main(){
        float y=mask.y, x=abs(mask.x), jet=mask.w;
        float core=exp(-x*x*38.)*(1.-y);
        float penumbra=pow(max(0.,1.-x*x),3.);
        float light=pow(max(0.,1.-y),1.6)*mask.z*smoothstep(0.,.045,y);
        vec3 heat=vec3(1.7,.36,.058)*penumbra+vec3(2.9,2.6,1.9)*core;
        vec3 vapor=vec3(.52,.73,.95)*(.58*penumbra+core*.86);
        gl_FragColor=vec4(mix(vapor,heat,jet),light);
      }`
  });
  const mesh=new T.Mesh(g,material);
  mesh.name='approach-wake';mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=3;
  root.add(mesh);
  const axis=new T.Vector3(),edge=new T.Vector3(),eye=new T.Vector3();
  let idx=0;
  function ribbon(x,y,z,dx,dy,dz,w,intensity,jet){
    if(idx>=count)return;
    axis.set(dx,dy,dz);
    edge.set(eye.x-x,eye.y-y,eye.z-z).cross(axis).normalize();
    for(let i=0;i<4;i++){
      const end=i>>1,side=i%2*2-1;
      const d=side*w*(end?(jet?.54:3.3):1);
      const t=(idx*4+i)*3,k=(idx*4+i)*4;
      v[t]=x+end*dx+edge.x*d;v[t+1]=y+end*dy+edge.y*d;v[t+2]=z+end*dz+edge.z*d;
      attributes[k]=side;attributes[k+1]=end;attributes[k+2]=intensity;attributes[k+3]=jet;
    }
    idx++;
  }
  return (run,view)=>{
    idx=0;
    if(view?.camera)eye.copy(view.camera.position);
    for(const u of run.units??[]){
      const p=u.inbound;
      if(!p||u.hp<=0||u.departed||idx>=count)continue;
      const rad=u.radius,t=p.age/p.span,s=Math.sin(u.yaw),c=Math.cos(u.yaw);
      const fade=Math.min(1,t*9,(1-t)*5);
      const a=p.start,d=p.d,len=Math.max(1,Math.hypot(a.x-d.x,a.y-d.y,a.z-d.z));
      const contrail=Math.min(56,rad*12+9,len*t)*(1-t*t)/len;
      const burn=rad*(1.7+Math.sin(t*72)*.16+1.8*t),rear=burn*(1-t)*.83;
      for(const side of [-1,1]){
        const x=u.x+(c*side*.56-s*.24)*rad,z=u.z+(s*side*.56+c*.24)*rad,y=u.y+u.center*.93;
        ribbon(x,y,z,-s*rear,-burn,c*rear,rad*.37,fade*.95,1);
        if(!compact||u.spec.boss){
          ribbon(x,y+rad*.57,z,(a.x-d.x)*contrail,(a.y-d.y)*contrail,(a.z-d.z)*contrail,
            rad*.18,fade*.53,0);
        }
      }
    }
    mesh.visible=idx>0;
    if(idx){
      g.setDrawRange(0,6*idx);
      g.attributes.position.needsUpdate=g.attributes.plume.needsUpdate=true;
    }
  };
}
