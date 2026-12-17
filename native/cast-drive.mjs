import * as T from 'three';
import {makeFieldRig} from '../render/field-frame.mjs';
import {pilotFrames} from './adversaries.mjs';
import {casting,alloy,escapement,blue,gold,iron,bronze,nickel,turn,ember} from './clockwork.mjs';
import {ports,valveOpen,scheduled} from './cast-layout.mjs';
import {automaton,portJoint} from './cast-rig.mjs';
import {enlargement} from './closed-loop.mjs';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const axis=v(0,1,0),silver=0x736659,black=0x10131a;
const hot=new T.Color(4.3,.68,.068);
// Only the armour modules supply the human outline. There are no equipment
// mounts in the cast, no pilot rig in the scene and no shared mesh edits.
function foundation(b,low){
  const stock=pilotFrames.get('rival-claude-mythos');
  const {core,arms,legs}=stock.build.assembly;
  const rig=makeFieldRig({...stock,build:{assembly:{core,arms,legs,head:'hd-04'}},
    frameLevel:low?'patrol':'flight',weapons:[],attachWeapon:null});
  for(const [slot,piece] of rig.airframe.members){
    if(slot==='head'||slot==='booster')continue;
    const g=piece.geometry.clone().scale(enlargement,enlargement,enlargement).rotateY(Math.PI);
    b.add(g,slot==='arms'?blue:slot==='legs'?0x343235:iron,null,g.attributes.hinge.array);
  }
  rig.airframe.dispose();
}
function truss(batch,low){
  let joint=0;
  const b={add:(g,c,m)=>batch.add(g,c,m,joint)};
  const beam=(a,d,r,c,head=r)=>{
    const p=v(...a),q=v(...d),delta=q.clone().sub(p),len=delta.length();
    const m=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(axis,delta.normalize()));
    b.add(new T.CylinderGeometry(head,r,len,low?6:10),c,m.setPosition(p.lerp(q,.5)));
  };
  const ring=(x,y,z,r,w,c)=>b.add(new T.TorusGeometry(r,w,low?4:6,low?24:48).translate(x,y,z),c);
  const hub=(x,y,z,r,d,c)=>b.add(new T.CylinderGeometry(r*.94,r,d,low?12:24).rotateX(Math.PI/2).translate(x,y,z),c);
  const wheel=(x,y,z,r,c)=>{
    hub(x,y,z-2,r*1.13,4.26,iron);ring(x,y,z,r*1.03,r*.082,c);
    ring(x,y,z+.5,r*.84,r*.048,bronze);
    if(!low)for(let j=0;j<12;j++){
      const a=turn*j/12;
      hub(x+Math.sin(a)*r,y+Math.cos(a)*r,z+.56,.15+r*.032,.58,nickel);
    }
  };
  // Open cathedral of braces behind the empty seat. The crown is a rail
  // carrying concentric scales, clock weights and the shaft bearings.
  hub(0,110,0,11.8,13,black);
  wheel(0,113,14,9.45,bronze);
  ring(0,113,12,14.8,1.41,blue);
  ring(0,113,10.5,16.4,.58,gold);
  joint=1;
  ring(0,107,-8,35.4,1.87,blue);
  ring(0,107,-8,37.6,.62,gold);
  ring(0,107,-8,32.8,.45,bronze);
  for(let j=0;j<48;j++){
    const a=turn*j/48;
    b.add(new T.BoxGeometry(j%4?1.18:2.46,j%4?3.12:6.28,2.6).translate(0,35.4,-7.32)
      .rotateZ(a).translate(0,107,0),j%4?bronze:nickel);
  }
  wheel(0,90,27.5,13.7,gold);
  joint=2;wheel(0,71,17.5,6.44,gold);
  for(const s of [-1,1]){
    const arm=s<0?3:6,leg=s<0?9:12;
    joint=1;
    const rod=(a,d,r,c,k)=>beam([s*a[0],a[1],a[2]],[s*d[0],d[1],d[2]],r,c,k);
    rod([4,105,11],[14,124,3],4.6,blue,1.65);
    rod([12,102,3],[29,123,-8],2.42,bronze,1.3);
    rod([27,102,0],[25,133,-9],1.46,silver,.82);
    rod([18,104,6],[32,119,-8],1.91,blue);
    rod([8,105,16],[12,95,17],2.4,nickel,1.2);
    rod([2,104,16],[7,111,16],1.4,bronze);
    rod([2,104,16],[2,109,16],.51,ember);
    for(let k=0;k<3;k++){
      const z=5.7+k*3.04;
      rod([11,97,z],[31,105,z],1.31,nickel);
      rod([18,99.8,z],[29,104.2,z],1.97,k===1?gold:blue);
    }
    // Slotted mantles cover the shoulders. A conical bearing at the elbow
    // and five articulated, empty fingers replace handheld equipment.
    joint=arm;
    for(let k=0;k<4;k++){
      const L=low?8:14;
      b.add(new T.CylinderGeometry(9.2+k*.91,12.4+k*.74,5.7,L,1,false,-.48,4.94)
        .rotateZ(-s*.83).translate(s*(40-k*2.7),102+k*4.4,0),k%2?blue:0x514746);
      rod([28+k*2,107,13],[39+k*1.77,102,11],.69,k%2?gold:bronze);
    }
    wheel(s*33,103,17,8.2,bronze);
    joint=arm+1;wheel(s*35,83,17,6.32,bronze);
    joint=leg+1;
    // Load-bearing knee cylinder with a recessed bearing and twin cooling pipes.
    hub(s*17,43,9.1,7.35,15.3,blue);
    for(const z of [9.3,14.4,16.2])ring(s*17,43,z,7.44,.31,nickel);
    for(const k of [-1,1])beam([s*(17+4*k),39,15],[s*(17+4.8*k),26,12],.58,bronze,.45);
    wheel(s*17,43,16.5,6.7,bronze);
    for(const dx of [-1,1]){
      joint=arm+1;
      rod([34+dx*4,93,14],[40+dx*3,68,14],1.07,nickel);
      rod([37+dx*3,79,14],[40+dx*3,68,14],1.7,bronze);
      joint=leg+1;
      rod([17+dx*4,56,14],[19+dx*4,15,12],1.16,nickel);
      rod([18+dx*4,39,13],[19+dx*4,19,12],2,blue);
    }
    joint=arm+2;
    for(let j=0;j<5;j++){
      const x=31.4+j*2.82,h=51+Math.abs(j-2)*1.6;
      rod([x,62,12],[x+1.92,h,17],1.62,blue,1.21);
      rod([x+1.92,h,17],[x-1.4,h-5.8,14],1.26,silver,.31);
      hub(x*s,h+4,16.07,.82,2,bronze);
    }
    joint=1;
    // Layered spring ribs link the sternum to the bank of escapements.
    for(let j=0;j<7;j++){
      const y=75+4.2*j,x=9+Math.sin(Math.PI*j/7)*5;
      rod([x,y,23],[23,y+3.4,18],1.71,j%2?blue:silver,2.16);
      rod([23,y+3.4,18],[29,y+6.52,6],2.17,blue,1.24);
      if(!low)rod([x,y+.96,24.3],[23,y+4.36,19.3],.38,gold);
    }
    // Recessed lift bells, attached to the pelvic frame.
    joint=2;
    for(const z of [-12,8]){
      b.add(new T.CylinderGeometry(4.4,6.7,9,low?10:24).translate(s*24,65,z),blue);
      for(let k=0;k<3;k++)b.add(new T.TorusGeometry(6.45-.48*k,.41,5,low?12:24).rotateX(Math.PI/2).translate(s*24,60.6+2*k,z),k===2?gold:bronze);
    }
    if(!low){
      // Oil return pipes, split clamp and articulated tread on the foot
      // joint. The shoe rolls with the ankle rather than with the shin.
      joint=leg+2;
      const x=s*19;
      for(const k of [-1,1]){
        const side=x+9.68*k;
        beam([side,5.5,-10],[side,5.5,16],.65,blue);
        beam([side,6.85,-9.5],[side,6.85,15.45],.39,bronze);
        for(let j=0;j<7;j++){
          const z=14-j*4.1;
          b.add(new T.BoxGeometry(1.4,3.4,3.52).translate(side,2.92,z),j%2?blue:iron);
          b.add(new T.CylinderGeometry(.27,.32,1.52,8).rotateZ(Math.PI/2).translate(side,3.66,z),nickel);
          if(j%2===0)b.add(new T.BoxGeometry(1.42,2.7,.44).translate(side,6.23,z),silver);
        }
      }
      for(let j=0;j<5;j++){
        const xj=x+(j-2)*3.65;
        b.add(new T.BoxGeometry(3.41,2.9,3.7).rotateX(-.29).translate(xj,3.37,17.14),j%2?black:blue);
        hub(xj,3.62,19.32,.38,.42,bronze);
        if(j!==2)b.add(new T.BoxGeometry(2.25,.23,.12).translate(xj,2.7,19.34),gold);
      }
    }
    joint=leg;
    for(let k=0;k<(low?3:7);k++){
      const x=7.2+k*1.17;
      const path=new T.CatmullRomCurve3([v(s*x,75,14),v(s*(x-.22*k),62,18),v(s*(x+2),54,15),v(s*(x+7),44,7)]);
      b.add(new T.TubeGeometry(path,low?6:14,.48,low?4:6,false),k%2?bronze:iron);
    }
  }
  for(const p of ports){
    joint=portJoint(p);
    hub(p.x,p.y,p.z-7.4,4.36,13.8,blue);
    ring(p.x,p.y,p.z-.43,3.71,.57,bronze);
    hub(p.x,p.y,p.z-.63,3.16,.67,black);
    ring(p.x,p.y,p.z-.16,2.42,.27,gold);
  }
}
export function castDrive(root,low,lamps){
  const mat=alloy(low,'brine'),b=casting(low);
  foundation(b,low);truss(b,low);
  const rig=automaton(),{delta}=rig;
  const carcass=new T.SkinnedMesh(b.geometry(),mat);
  carcass.add(rig.root);carcass.bind(rig.skeleton,new T.Matrix4());carcass.frustumCulled=false;
  carcass.name='C-00 · vacant automaton';root.add(carcass);
  const pivots=[[0,113,15,8.64,1],[0,90,29,12.61,-1],[0,71,18.9,5.73,1]];
  for(const s of [-1,1])pivots.push([s*33,103,18.2,7.45,s],[s*35,83,18.2,5.87,-s],[s*17,43,17.7,6.1,s]);
  const axles=[0,1,2,3,4,10,6,7,13];
  const gears=new T.InstancedMesh(escapement(low),mat,pivots.length);
  gears.name='C-00 · differential';gears.frustumCulled=false;root.add(gears);
  const cage=casting(low);
  for(const r of [6.75,8.35])cage.rim(r,.39,0,r>7?gold:bronze);
  cage.teeth(7.49,.47,2.11,0,.67,low?12:24,nickel,.25);
  cage.teeth(4.3,.67,7.92,0,.83,3,bronze,.35);
  cage.rim(2.65,.61,0,blue);cage.hub(1.99,1.52,0,hot);
  const balance=new T.Mesh(cage.geometry(),mat);balance.position.set(0,90,32);const sternum=new T.Group();sternum.matrixAutoUpdate=false;root.add(sternum);sternum.add(balance);
  const spindle=new T.Group();balance.add(spindle);
  const inner=new T.Mesh(escapement(low,hot).scale(5.2,5.2,4.9),mat);
  spindle.position.z=1.25;spindle.add(inner);
  const shutter=casting(low);shutter.rim(2.73,.35,0,bronze);shutter.teeth(2.21,.83,2.45,.27,.74,8,nickel,.67);
  const lids=new T.InstancedMesh(shutter.geometry(),mat,ports.length);
  const hearts=new T.InstancedMesh(new T.CircleGeometry(2.13,16),new T.MeshBasicMaterial({color:hot}),ports.length);
  for(const o of [lids,hearts]){o.frustumCulled=false;root.add(o);}
  const glow=(bone,pt,w,h,color)=>{
    const a={bone,point:v(...pt),w,h,color:new T.Color(color),brightness:0};
    lamps.push(a);return a;
  };
  const sockets=ports.map(p=>glow(root,[p.x,p.y,p.z+1],13,9,0xff550e));
  const heart=glow(inner,[0,0,1.4],18,15,0xff6434);
  const sight=glow(root,[0,113,17],13,8,0xffae53);
  const pose=new T.Object3D();
  const exhaust=liftColumns(root,glow,low);
  const drive=(time,cam,fall,state)=>{
    rig.pose(state);
    exhaust(state,delta[2]);
    sternum.matrix.copy(delta[1]);sternum.matrixWorldNeedsUpdate=true;
    sight.point.set(0,113,17).applyMatrix4(delta[0]);
    const wind=cam?T.MathUtils.smoothstep(time,cam.at-1.48,cam.at):0;
    const age=Math.max(0,fall-1.85),t=time-age+Math.min(age,.95)*(1-.51*Math.min(age,.95));
    const spin=t*.63+.036*Math.atan(5*Math.sin(6.4*t))+wind*.55;
    for(const [i,[x,y,z,r,s]] of pivots.entries()){
      pose.position.set(x,y,z);pose.scale.set(r,r,r*.72);
      pose.rotation.set(0,0,s*spin*9/r);pose.updateMatrix();gears.setMatrixAt(i,pose.matrix.premultiply(delta[axles[i]]));
    }
    gears.instanceMatrix.needsUpdate=true;
    balance.rotation.set(Math.sin(t*1.44)*.56,Math.cos(t*1.21)*.51,spin*1.3);
    spindle.rotation.set(.66*Math.cos(t),-.38*Math.sin(t*1.47),-2.4*spin);
    heart.brightness=age?0:.59+.89*wind;sight.brightness=age?0:.68;
    for(const [i,p] of ports.entries()){
      const joint=delta[portJoint(p)];
      sockets[i].point.set(p.x,p.y,p.z+1).applyMatrix4(joint);
      const charge=valveOpen(cam,p.row,time);
      const dt=cam?time-scheduled(cam,p.row):1;
      sockets[i].brightness=charge*(dt>=0?1.74:.74);
      pose.position.set(p.x,p.y,p.z);pose.rotation.set(0,0,p.side*(t*.34+charge*1.33));
      pose.scale.setScalar(1+.19*charge);pose.updateMatrix();lids.setMatrixAt(i,pose.matrix.premultiply(joint));
      pose.scale.setScalar(.04+charge);pose.updateMatrix();hearts.setMatrixAt(i,pose.matrix.premultiply(joint));
    }
    lids.instanceMatrix.needsUpdate=hearts.instanceMatrix.needsUpdate=true;
  };
  drive.dispose=()=>rig.skeleton.dispose();
  return drive;
}

function liftColumns(root,glow,low){
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    side:T.DoubleSide,uniforms:{power:{value:0},clock:{value:0}},
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float power,clock;
      void main(){
        float h=p.y,phase=h*34.+clock*16.;
        float stream=.57+.21*sin(phase)+.12*cos(p.x*75.398+clock*4.)+.1*sin(phase*1.74);
        vec3 c=mix(vec3(.85,.19,.06),vec3(2.1,1.37,.68),h*h);
        gl_FragColor=vec4(c,stream*power*h*h);
        #include <colorspace_fragment>
      }`});
  mat.forceSinglePass=true;
  const mesh=new T.InstancedMesh(new T.CylinderGeometry(5.2,1.4,1,low?10:24,1,true),mat,4);
  mesh.frustumCulled=false;mesh.name='C-00 · undercarriage';root.add(mesh);
  const bells=[[-24,-12],[-24,8],[24,-12],[24,8]];
  const lights=bells.map(([x,z])=>glow(root,[x,60,z],23,19,0xff9038));
  const jet=new T.Object3D();
  return ({t,thrust},mount)=>{
    mesh.visible=thrust>.001;mat.uniforms.power.value=thrust;mat.uniforms.clock.value=t;
    for(const [i,[x,z]] of bells.entries()){
      const h=thrust*(48+5*Math.sin(27*t+i));
      lights[i].brightness=thrust*2.6;
      lights[i].point.set(x,58,z).applyMatrix4(mount);
      jet.position.set(x,60-h*.5,z);jet.scale.y=h;jet.updateMatrix();
      mesh.setMatrixAt(i,jet.matrix.premultiply(mount));
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}

