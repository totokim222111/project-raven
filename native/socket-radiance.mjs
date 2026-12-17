import * as T from 'three';

// One depth-tested batch of camera-facing haloes per boss. Bind positions
// are in the local frame of each joint and never move with the camera.
export function lightVeil(parent,anchors){
  const g=new T.BufferGeometry(),n=anchors.length;
  const p=new T.BufferAttribute(new Float32Array(12*n),3).setUsage(T.DynamicDrawUsage);
  const c=new T.BufferAttribute(new Float32Array(12*n),3).setUsage(T.DynamicDrawUsage);
  const corners=[],indices=[],u=new T.Vector3(),inv=new T.Matrix4();
  for(let i=0;i<n;i++){
    const {w,h}=anchors[i],j=4*i;
    corners.push(-w,-h,w,-h,w,h,-w,h);indices.push(j,j+1,j+2,j,j+2,j+3);
  }
  g.setIndex(indices);g.setAttribute('position',p);g.setAttribute('radiance',c);
  g.setAttribute('extent',new T.Float32BufferAttribute(corners,2));
  const mat=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      attribute vec3 radiance;
      attribute vec2 extent;
      varying vec2 uvGlow;
      varying vec3 energy;
      void main(){
        vec4 q=modelViewMatrix*vec4(position,1.);
        energy=radiance*smoothstep(3.,13.,-q.z);
        q.xy+=extent*length(modelMatrix[0].xyz);
        uvGlow=sign(extent);
        gl_Position=projectionMatrix*q;
      }`,
    fragmentShader:`
      varying vec2 uvGlow;
      varying vec3 energy;
      void main(){
        float r=dot(uvGlow,uvGlow);
        float glare=.62*exp(-10.*r)+.17*exp(-3.*r);
        glare+=.26*exp(-105.*uvGlow.y*uvGlow.y-4.*uvGlow.x*uvGlow.x);
        gl_FragColor=vec4(energy,glare*(1.-smoothstep(.4,1.,r)));
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=4;
  mesh.name='socket light scatter';parent.add(mesh);
  return {update(){
    inv.copy(parent.matrixWorld).invert();
    for(let i=0;i<n;i++){
      const a=anchors[i];
      u.copy(a.point).applyMatrix4(a.bone.matrixWorld).applyMatrix4(inv);
      const v=a.color,f=a.brightness;
      for(let k=4*i;k<4*i+4;k++){
        p.setXYZ(k,u.x,u.y,u.z);c.setXYZ(k,v.r*f,v.g*f,v.b*f);
      }
    }
    c.needsUpdate=true;p.needsUpdate=true;
  },dispose(){g.dispose();mat.dispose();mesh.removeFromParent();}};
}

