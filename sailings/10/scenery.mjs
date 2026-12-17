import * as T from 'three';
import {stencil} from '../tide-surface.mjs';
import {relayAnchors} from './mission.mjs';

const {PI}=Math;
const steel=0x333f48,hullTone=0x44515a,dark=0x171f26,amber=0xffb866,cyan=0x78e6ea,rust=0x8c4a32,white=0xd2cec4;

export function weather(){
  return {
    skyLight:new T.Vector3(.48,.58,.68),
    waterLight:new T.Vector3(.54,.62,.68),
    air:new T.Vector3(.15,.19,.23),
    sunDir:new T.Vector3(-.56,.38,-.73).normalize(),
    fog:.0036,wet:.72,
    spot:new T.Vector3(0,14,-34),
    lantern:new T.Vector3(0,8,68),
    portLight:new T.Vector3(1.18,1.02,.76),
  };
}

function relayMast(b,l,x,z,low){
  b.box(x,2.5,z,7.4,5.0,7.4,steel);
  b.box(x,5.4,z,8.0,.7,8.0,rust);
  b.tube(x,15.5,z,1.35,20,hullTone,low?6:12,0,.75,true);
  b.box(x,24.5,z,7.2,1.1,1.1,white);
  b.box(x,26.2,z,.8,2.2,.8,cyan,4.6);
  l.add(x,26.2,z,cyan,7.5,5.2);
}

export function build(root,env,plan,b,l,low,rng,kit){
  // Three tall communications relay masts (10A defense landmarks / 10B depot towers)
  for(const a of relayAnchors)relayMast(b,l,a.x,a.z,low);

  // Border seawall & north gantry
  b.box(0,9,-94,76,18,8,steel);
  b.box(0,18.4,-94,78,1.2,8.8,rust);
  b.box(0,12.5,-89.6,24,2.8,.4,dark);
  stencil(root,'소버린 국경선　·　중계 보급 부두',0,12.5,-89.3,20.5,1.5,{plate:null,tone:'#9ef2ec',glow:2.2});

  // Side bunkers & pier sheds matching mission colliders
  for(const s of [-1,1]){
    b.box(s*54,6,-8,14,12,22,hullTone);
    b.box(s*54,12.5,-8,14.8,1.0,22.8,steel);
    b.box(s*38,12,-78,12,24,12,steel);
    b.box(s*38,24.6,-78,13.5,1.2,13.5,rust);
    b.box(s*38,26.2,-78,.7,1.4,.7,amber,4.2);
    if(!low)l.add(s*38,26.4,-78,amber,5.5,3.8);
  }
  b.box(0,4,-12,16,8,10,hullTone);

  // Supply containers, cargo tanks, bollards, and floodlights via shared Harbor Kit
  const cTints=[0x466d82,0xb4573a,0x557355,0xc68b40];
  for(const [i,[x,z,ry]] of [
    [-56,-36,0],[-20,-80,PI*.5],[22,-80,PI*.5],[56,-32,0],
    [-28,-12,0],[28,-12,0],[-30,48,PI*.5],[30,48,PI*.5]
  ].entries()){
    kit.add('container_40',x,0,z,{ry,tint:cTints[i%cTints.length]});
  }
  for(const [x,z,ry] of [[-18,62,PI*.5],[18,62,-PI*.5],[-58,-52,0],[58,-52,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }
  for(const [x,z] of [[-16,74],[16,74],[-16,56],[16,56]]){
    kit.add('bollard_heavy',x,0,z,{ry:0});
  }
  for(const [x,z] of [[-22,-22],[22,-22],[-22,-46],[22,-46]]){
    kit.add('barrier_jersey',x,0,z,{ry:0});
  }

  return ()=>{};
}
