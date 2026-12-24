import * as T from 'three';
import {stencil} from '../tide-surface.mjs';
import {preparePatchKit} from '../patch-kit.mjs';

const {PI}=Math;
const stageDark=0x1e182a,truss=0x3f3652,magenta=0xff5fd0,cyan=0x3ee8df,gold=0xffcb5c,ink=0x120d1a,brace=0x7a6d96;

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

  // The lighting ring over the stage: three chords laced together, hung with lamps and carried by the four towers.
  const C=-22,R=54,Y=36,segs=low?24:48,at=(a,r,y)=>[Math.sin(a)*r,y,C+Math.cos(a)*r];
  for(let i=0;i<segs;i++){
    const a=i*2*PI/segs,n=(i+1)*2*PI/segs;
    if(low)b.beam(...at(a,R,Y),...at(n,R,Y),1.1,truss,0,1.5);
    else{
      for(const e of [-1,1])b.beam(...at(a,R+e*.95,Y+.7),...at(n,R+e*.95,Y+.7),.34,truss);
      b.beam(...at(a,R,Y-.9),...at(n,R,Y-.9),.34,truss);
      b.beam(...at(a,R-.95,Y+.7),...at(n,R,Y-.9),.17,brace);b.beam(...at(a,R,Y-.9),...at(n,R+.95,Y+.7),.17,brace);
      b.beam(...at(a,R-.95,Y+.7),...at(a,R+.95,Y+.7),.17,brace);
    }
    if(i%2)continue;
    const [x,,z]=at(a,R,0),col=[magenta,gold,cyan][(i/2)%3];
    b.box(x,Y-2.15,z,1.5,1.3,1.5,ink,0,a);b.box(...at(a,R-.1,Y-2.9),1.16,.18,1.16,col,3.2,a);
    if(!low){b.box(x,Y-1.3,z,.28,.6,.28,brace,0,a);if(i%4===0)l.add(...at(a,R-.3,Y-3.2),col,4.4,3);}
  }
  for(const [x,z,h] of [[-56,-56,26],[56,-56,26],[-56,14,24],[56,14,24]]){
    const a=Math.atan2(x,z-C);
    b.beam(x,h+1.6,z,x,44,z,1.1,truss);b.box(x,h+2.3,z,3.2,1.2,3.2,stageDark);
    b.beam(x,Y+.7,z,...at(a,R+.9,Y+.7),.6,truss);b.beam(x,h+3,z,...at(a,R+2.2,Y+.3),.4,truss);
    b.box(x,44.4,z,.5,.7,.5,0xff4a2a,6);l.add(x,44.7,z,0xff4a2a,3.4,3.4);
    if(!low)for(const e of [-1,1])b.line(x,43.6,z,...at(a+e*.42,R,Y+.9),.1,.4,ink,6);
  }

  for(const [x,z,ry] of [[-17.6,52,PI*.5],[17.6,52,-PI*.5],[-66,-22,0],[66,-22,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }

  const prevPrepare=root.userData.prepareEquipment;
  root.userData.prepareEquipment=async(isCompact,renderer)=>{
    await Promise.all([prevPrepare?.(isCompact,renderer),typeof window!=='undefined'?preparePatchKit():null]);
  };

  return ()=>{};
}
