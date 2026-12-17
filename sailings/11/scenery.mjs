import * as T from 'three';
import {stencil} from '../tide-surface.mjs';

const {PI}=Math;
const abyss=0x16222c,pipeSteel=0x2a3b47,slate=0x202d36,cyan=0x5ceeff,violet=0xa88aff,amber=0xffa652,ink=0x0e151b;

export function weather(){
  return {
    skyLight:new T.Vector3(.22,.35,.46),
    waterLight:new T.Vector3(.20,.46,.56),
    air:new T.Vector3(.08,.14,.19),
    sunDir:new T.Vector3(-.35,.28,-.89).normalize(),
    fog:.0058,wet:.82,
    spot:new T.Vector3(0,18,-20),
    lantern:new T.Vector3(0,10,-20),
    portLight:new T.Vector3(.55,1.25,1.45),
  };
}

function intakeStack(b,l,x,z,h,low){
  b.box(x,3.5,z,10,7,10,slate);
  b.tube(x,h*.5+2,z,3.6,h,pipeSteel,low?8:16,0,3.2,true);
  b.box(x,h*.65,z,7.8,1.1,7.8,cyan,3.2);
  b.box(x,h+2.6,z,1.2,1.6,1.2,amber,4.0);
  if(!low)l.add(x,h*.65,z,cyan,6.8,5.4);
}

export function build(root,env,plan,b,l,low,rng,kit){
  // Four monumental seawater cooling intake chimneys
  intakeStack(b,l,-32,-42,26,low);
  intakeStack(b,l,32,-42,26,low);
  intakeStack(b,l,-32,2,24,low);
  intakeStack(b,l,32,2,24,low);

  // Overhead cryogenic conduit pipes linking the stacks to the northern C-01 manifold
  for(const sx of [-32,32]){
    b.beam(sx,18,2,sx,18,-42,2.4,pipeSteel,0,2.4);
    b.beam(sx,18,-42,sx*.5,19,-82,2.6,pipeSteel,0,2.6);
    b.beam(sx,16.4,2,sx,16.4,-42,.35,cyan,3.4,.35);
  }
  b.beam(-32,16,-20,32,16,-20,2.2,pipeSteel,0,2.2);

  // Flanking pump houses & northern heat-exchange manifold
  for(const side of [-1,1]){
    b.box(side*60,7,-20,12,14,34,abyss);
    b.box(side*60,14.5,-20,12.8,.9,34.8,pipeSteel);
    b.box(side*53.6,8,-20,.35,2.2,24,cyan,2.8);
  }
  b.box(0,11,-86,52,22,10,abyss);
  b.box(0,22.5,-86,54,1.2,10.8,pipeSteel);
  b.box(0,14,-80.6,24,2.8,.4,ink);
  stencil(root,'제4 심해 냉각 플랜트　·　C-01 열원 계통',0,14,-80.3,21,1.5,{plate:null,tone:'#7df2ff',glow:2.6});
  l.add(0,12,-76,violet,9.5,6.8);

  // Pressurized coolant tank racks and submerged lighting towers
  for(const [x,z,ry] of [[-18,52,PI*.5],[18,52,PI*.5],[-52,-68,0],[52,-68,0]]){
    kit.add('cargo_tanks',x,0,z,{ry});
  }
  for(const [x,z,ry] of [[-16,66,0],[16,66,PI],[-48,26,0],[48,26,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }
  for(const [x,z] of [[-16,58],[16,58],[-16,74],[16,74]]){
    kit.add('bollard_heavy',x,0,z,{ry:0});
  }

  return ()=>{};
}
