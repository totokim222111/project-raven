// Print the actual pilot's armour and equipped sockets onto the film.
// Only position and hinge are needed. Assemble a single shadow caster in
// flight detail. Nothing touches the player's materials or the XR camera.
import * as T from 'three';
import {rewind,frames97} from './exposure.mjs';
const vertex=/*glsl*/`
  attribute float hinge;
  uniform mat4 pose[25];
  uniform vec2 travel;
  uniform float yaw;
  varying float light;
  varying vec2 field;
  void main(){
    vec3 p=(pose[int(hinge+.5)]*vec4(position,1.)).xyz;
    float s=sin(yaw),c=cos(yaw);
    vec3 side=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
    field=travel+side.xy*2.41;
    light=clamp(.46+side.z*.127,0.,1.);
    gl_Position=projectionMatrix*viewMatrix*vec4(field,-76.072+side.z*.003,1.);
  }`;
const emulsion=/*glsl*/`
  varying float light;
  varying vec2 field;
  uniform float phase,invert;
  void main(){
    if(abs(field.x)>42.82||abs(field.y-29.22)>20.28)discard;
    // Printed, not scanned: the lamp breathes over the whole figure, and only a soft band of thin emulsion drifts down it.
    float band=.93+.07*sin(field.y*.46+phase*2.3),breath=.96+.04*sin(phase*17.);
    vec3 body=vec3(.070,.048,.055)+light*light*vec3(.128,.108,.110)*band*breath;
    gl_FragColor=vec4(mix(body,vec3(.84,.698,.57)-body,invert),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const empty=()=>new T.Matrix4();
function register(rig,run){
  const parts=[];
  rig.root.updateMatrixWorld(true);
  for(const [slot,member] of rig.airframe.members){
    const id=run.frame.build?.assembly?.[slot]??null;
    const g=(rig.airframe.level==='flight'?null:rig.airframe.sample(slot,id,'flight'))?.geometry??member.geometry;
    if(g.attributes.hinge)parts.push({g});
  }
  for(let k=0;k<4;k++){
    const socket=rig.grips?.[k];
    if(!socket)continue;
    const inv=socket.matrixWorld.clone().invert();
    socket.traverseVisible(o=>{
      if(o.isMesh&&!o.isInstancedMesh&&!o.material?.transparent&&o.geometry?.attributes.position)
        parts.push({g:o.geometry,joint:k+21,offset:inv.clone().multiply(o.matrixWorld)});
    });
  }
  let vc=0,ic=0;
  for(const {g} of parts){vc+=g.attributes.position.count;ic+=g.index?.count??g.attributes.position.count;}
  if(!vc)return;
  const points=new Float32Array(vc*3),joints=new Uint8Array(vc),order=vc<65536?new Uint16Array(ic):new Uint32Array(ic);
  let base=0,at=0;
  const p=new T.Vector3();
  for(const {g,joint,offset} of parts){
    const a=g.attributes.position,n=a.count,b=g.index;
    if(offset){
      for(let i=0;i<n;i++)p.fromBufferAttribute(a,i).applyMatrix4(offset).toArray(points,(base+i)*3);
      joints.fill(joint,base,base+n);
    }else{
      points.set(a.array,base*3);
      joints.set(g.attributes.hinge.array,base);
    }
    for(let k=0,len=b?.count??n;k<len;k++)order[at++]=base+(b?b.getX(k):k);
    base+=n;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(points,3));g.setAttribute('hinge',new T.BufferAttribute(joints,1));
  g.setIndex(new T.BufferAttribute(order,1));
  g.boundingSphere=new T.Sphere(new T.Vector3(0,29,-76),49.14);
  return g;
}
function printFrames(parent){
  let mesh,original,prev;
  const pose=Array.from({length:25},empty),stock=Array.from({length:frames97},()=>Array.from({length:25},empty));
  const uniforms={pose:{value:pose},phase:{value:0},invert:{value:0},travel:{value:new T.Vector2()},yaw:{value:0}};
  const ring=new WeakMap(),inv=empty();
  let ptr=0;
  return (run,t,view)=>{
    const s=run.route,rig=view?.actors?.get('player'),frame=rewind(s,t);
    if(mesh)mesh.visible=false;
    if(!frame||!rig?.airframe||s.darkAt!=null&&!s.log.exposed||s.used.seat!=null)return;
    if(original!==rig){
      const g=register(rig,run);
      if(!g)return;
      if(mesh){parent.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
      mesh=new T.Mesh(g,new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:emulsion,side:T.DoubleSide}));
      mesh.name='gate 97 / projection';parent.add(mesh);original=rig;prev=null;
    }
    if(frame!==prev){
      prev=frame;
      let row=ring.get(frame);
      if(!row){
        row=stock[ptr];ptr=(ptr+1)%frames97;
        const material=rig.airframe.members.values().next().value.material;
        const source=material.uniforms.joints.value;
        for(let i=0;i<21&&i<source.length;i++)row[i].copy(source[i]);
        inv.copy(rig.root.matrixWorld).invert();
        for(let i=0;i<4;i++)if(rig.grips?.[i])row[21+i].multiplyMatrices(inv,rig.grips[i].matrixWorld);
        ring.set(frame,row);
      }
      for(let i=0;i<25;i++)pose[i].copy(row[i]);
    }
    uniforms.phase.value=t;uniforms.invert.value=s.jumpCut!=null?Math.max(0,1-(t-s.jumpCut)*.93):0;
    uniforms.yaw.value=frame.yaw;
    uniforms.travel.value.set(frame.x*.526,11.9+frame.y*.316);
    mesh.visible=true;
  };
}
const streak=/*glsl*/`
  varying vec2 v;
  uniform float age,phase;
  void main(){
    float bar=.5+.5*sin(38.*v.x+phase*3.+7.*v.y);
    float band=pow(.5+.5*cos(19.*v.y-11.*phase),9.);
    float end=smoothstep(.89,1.,v.y);
    float a=.038+.035*bar+.044*band+.165*end;
    vec3 tone=mix(vec3(1.,.537,.292),vec3(1.,.171,.062),smoothstep(.58,1.,age));
    gl_FragColor=vec4(tone,a*(.65+age*1.47));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
export function retake(parent){
  const shadow=printFrames(parent),axis=new T.Vector3(0,1,0),aim=new T.Vector3();
  const cones=[0,1].map(i=>{
    const g=new T.CylinderGeometry(2.65,.66,1,10,1,true);
    g.translate(0,.5,0);
    const mat=new T.ShaderMaterial({
      uniforms:{age:{value:0},phase:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      blending:T.AdditiveBlending,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:streak
    });
    const o=new T.Mesh(g,mat);o.name='97 / finder '+i;o.visible=false;o.renderOrder=5;parent.add(o);return o;
  });
  return (r,t,view)=>{
    shadow(r,t,view);
    const flash=r.route?.splice;
    for(const [i,o] of cones.entries()){
      o.visible=!!flash;if(!flash)continue;
      const {p,end}=flash.beams[i],age=Math.min(1,Math.max(0,(t-flash.at)/flash.wait));
      o.position.copy(p);aim.subVectors(end,p);
      o.scale.set(1-age*.74,aim.length(),1-age*.74);
      o.quaternion.setFromUnitVectors(axis,aim.normalize());
      o.material.uniforms.age.value=age;o.material.uniforms.phase.value=t;
    }
  };
}
