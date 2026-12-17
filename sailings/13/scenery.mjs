import * as T from 'three';
import {stencil} from '../tide-surface.mjs';
import {prepareExaoneKit} from '../exaone-kit.mjs';

const {PI}=Math;
const frost=0x2a3544,silver=0x6f7e8e,greyBtn=0x5e656e,dark=0x161d26,magenta=0xff6ec7,cyan=0x78e6ff;

export function weather(){
  return {
    skyLight:new T.Vector3(.54,.62,.78),
    waterLight:new T.Vector3(.42,.56,.74),
    air:new T.Vector3(.16,.20,.28),
    sunDir:new T.Vector3(-.42,.48,-.77).normalize(),
    fog:.0036,wet:.78,
    spot:new T.Vector3(0,22,-22),
    lantern:new T.Vector3(0,12,-22),
    portLight:new T.Vector3(1.15,.95,1.45),
  };
}

export function build(root,env,plan,b,l,low,rng,kit){
  // Monumental central Grey Logout Button platform (y <= 1.2 so sightline to logout-btn is 100% open)
  b.box(0,.55,-22,22,1.1,22,silver);
  b.box(0,1.15,-22,16,0.35,16,greyBtn);
  stencil(root,'⏻',0,1.38,-22,8.5,8.5,{plate:null,tone:'#cfd8e3',glow:1.4,flat:true});
  l.add(0,8,-22,cyan,8.5,6.0);

  // Curved glass-dome arch ribs around the circular snowy hall
  for(const [x,z,h] of [[-52,-54,28],[52,-54,28],[-52,12,26],[52,12,26]]){
    b.box(x,h*.5,z,10,h,10,frost);
    b.box(x,h+1,z,11,1.4,11,silver);
    b.beam(x,h,z,x*.35,h+18,-22,2.2,silver,0,2.2);
    if(!low)l.add(x,h*.8,z,magenta,5.8,4.2);
  }
  // Overhead dome oculus ring
  const segs=low?10:20;
  for(let i=0;i<segs;i++){
    const a=i*2*PI/segs,nx=(i+1)*2*PI/segs;
    b.beam(Math.sin(a)*24,44,-22+Math.cos(a)*24,Math.sin(nx)*24,44,-22+Math.cos(nx)*24,1.8,cyan,2.8,1.8);
  }

  // Northern server archive bulkhead
  b.box(0,11,-84,48,22,10,frost);
  b.box(0,22.5,-84,50,1.2,10.8,silver);
  b.box(0,14,-78.6,26,3.0,.4,dark);
  stencil(root,'북부 중립 허브　·　중앙 로그아웃 단상',0,14,-78.3,22,1.5,{plate:null,tone:'#bfe8ff',glow:2.4});

  for(const [x,z,ry] of [[-20,52,PI*.5],[20,52,-PI*.5],[-60,-20,0],[60,-20,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }
  for(const [x,z] of [[-18,64],[18,64],[-18,46],[18,46]]){
    kit.add('bollard_heavy',x,0,z,{ry:0});
  }

  const prevPrepare=root.userData.prepareEquipment;
  root.userData.prepareEquipment=async(isCompact,renderer)=>{
    await Promise.all([prevPrepare?.(isCompact,renderer),typeof window!=='undefined'?prepareExaoneKit():null]);
  };

  return ()=>{};
}
