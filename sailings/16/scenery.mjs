import * as T from 'three';
import {stencil} from '../tide-surface.mjs';
import {prepareJepaKit} from '../jepa-kit.mjs';

const {PI}=Math;
const snow=0xbfc9d6,ice=0x6f8ba6,concrete=0x485463,gold=0xffd27a,cyan=0x78e8ff,ink=0x1b2430;

export function weather(){
  return {
    frost:1,skyLight:new T.Vector3(.78,.84,.94),
    waterLight:new T.Vector3(.62,.76,.92),
    air:new T.Vector3(.42,.50,.60),
    sunDir:new T.Vector3(-.46,.54,-.70).normalize(),
    fog:.0038,wet:.86,
    spot:new T.Vector3(0,28,-28),
    lantern:new T.Vector3(0,12,-28),
    portLight:new T.Vector3(1.15,1.28,1.55),
  };
}

export function build(root,env,plan,b,l,low,rng,kit){
  // Ruined polar cooling towers & glacial pillars framing the white caldera
  for(const [x,z,h] of [[-56,-56,24],[56,-56,24],[-54,14,20],[54,14,20]]){
    b.tube(x,h*.5,z,5.6,h,concrete,low?8:14,0,4.2,true);
    b.box(x,h+1,z,9.0,1.2,9.0,snow);
    b.box(x,h*.65,z,10.2,.7,10.2,cyan,2.8);
    if(!low)l.add(x,h*.7,z,gold,6.5,5.0);
  }
  b.box(0,15,-90,46,30,12,concrete);
  b.box(0,30.6,-90,48,1.4,12.8,snow);
  b.box(0,16,-83.6,26,3.0,.4,ink);
  stencil(root,'극지 백색 칼데라　·　제파 관측 구역',0,16,-83.3,22,1.5,{plate:null,tone:'#ffe49c',glow:2.4});
  l.add(0,22,-40,gold,12,9);

  // Subtle floor trajectory grid lines in glowing ice-cyan
  for(const x of [-32,0,32]){
    b.beam(x,.15,36,x,.15,-74,.25,ice,2.0,.25);
  }
  for(const z of [-60,-28,4]){
    b.beam(-58,.15,z,58,.15,z,.25,ice,2.0,.25);
  }

  for(const [x,z,ry] of [[-20,56,PI*.5],[20,56,-PI*.5]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }

  const prevPrepare=root.userData.prepareEquipment;
  root.userData.prepareEquipment=async(isCompact,renderer)=>{
    await Promise.all([prevPrepare?.(isCompact,renderer),typeof window!=='undefined'?prepareJepaKit():null]);
  };

  return ()=>{};
}
