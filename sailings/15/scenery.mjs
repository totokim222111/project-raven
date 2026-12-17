import * as T from 'three';
import {stencil} from '../tide-surface.mjs';
import {preparePatchKit} from '../patch-kit.mjs';

const {PI}=Math;
const stageDark=0x1e182a,truss=0x3f3652,magenta=0xff5fd0,cyan=0x3ee8df,gold=0xffcb5c,ink=0x120d1a;

export function weather(){
  return {
    skyLight:new T.Vector3(.55,.38,.72),
    waterLight:new T.Vector3(.75,.36,.78),
    air:new T.Vector3(.17,.12,.25),
    sunDir:new T.Vector3(-.44,.42,-.79).normalize(),
    fog:.0036,wet:.76,
    spot:new T.Vector3(0,22,-24),
    lantern:new T.Vector3(0,12,-24),
    portLight:new T.Vector3(1.65,.62,1.55),
  };
}

export function build(root,env,plan,b,l,low,rng,kit){
  // Four corner concert speaker towers matching collision barriers
  for(const [x,z,h,col] of [[-56,-56,26,magenta],[56,-56,26,cyan],[-56,14,24,gold],[56,14,24,magenta]]){
    b.box(x,h*.5,z,12,h,12,stageDark);
    b.box(x,h*.35,z,12.4,2.0,12.4,col,3.4);
    b.box(x,h*.72,z,12.4,2.0,12.4,col,3.4);
    b.box(x,h+1,z,13,1.4,13,truss);
    if(!low)l.add(x,h*.75,z,col,8.0,5.5);
  }
  // Central dark monolith spire at north edge
  b.box(0,18,-86,18,36,14,stageDark);
  b.tube(0,40,-86,5.5,12,truss,low?6:12,0,.6,true);
  b.box(0,14,-78.6,26,3.0,.4,ink);
  stencil(root,'패치워크 돔　·　광역 증폭 무대',0,14,-78.3,22,1.5,{plate:null,tone:'#ff9ee8',glow:2.8});
  l.add(0,24,-78,magenta,10,7);

  // Overhead circular stadium lighting ring
  const segs=low?12:24;
  for(let i=0;i<segs;i++){
    const a=i*2*PI/segs,nx=(i+1)*2*PI/segs;
    b.beam(Math.sin(a)*54,36,-22+Math.cos(a)*54,Math.sin(nx)*54,36,-22+Math.cos(nx)*54,1.6,truss,0,1.6);
  }

  for(const [x,z,ry] of [[-20,52,PI*.5],[20,52,-PI*.5],[-66,-22,0],[66,-22,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }

  const prevPrepare=root.userData.prepareEquipment;
  root.userData.prepareEquipment=async(isCompact,renderer)=>{
    await Promise.all([prevPrepare?.(isCompact,renderer),typeof window!=='undefined'?preparePatchKit():null]);
  };

  return ()=>{};
}
