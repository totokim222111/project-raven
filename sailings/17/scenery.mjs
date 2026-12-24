import * as T from 'three';
import {stencil} from '../tide-surface.mjs';

const {PI}=Math;
const glassSteel=0x2f3c48,brass=0xc49c54,warmLight=0xffd27d,cyan=0x78e8ff,redWarn=0xff5a5a,dark=0x141b22;

export function weather(){
  return {
    skyLight:new T.Vector3(.42,.50,.62),
    waterLight:new T.Vector3(.58,.62,.68),
    air:new T.Vector3(.14,.18,.24),
    sunDir:new T.Vector3(-.50,.40,-.76).normalize(),
    fog:.0040,wet:.84,
    spot:new T.Vector3(0,18,-24),
    lantern:new T.Vector3(0,10,-24),
    portLight:new T.Vector3(1.45,1.08,.56),
  };
}

// Seven archival stacks rise from the existing retaining wall. Brass
// spines carry a suspended reading gallery, leaving the playable court open.
function stacks(b,l,low){
  const pane=0x266075,ink=0x182632,opal=0xb5f1ff;
  for(let i=-3;i<=3;i++){
    const x=i*10.4,z=-90.7;
    const H=[61,52,43,35][Math.abs(i)],h=H-22;
    b.box(x,22+h*.5,z,8.7,h,7.68,ink,0,0,0,.87);
    b.box(x,22+h*.5,z+3.81,7.78,h-.42,.66,pane);
    // External conduits return to the walkway. Running lights mark
    // the active drawers, with bronze shelving between the dark spares.
    for(const side of [-1,1]){
      const px=x+side*3.05;
      b.tube(px,22+h*.5,z+4.91,.27,h,glassSteel,low?6:10);
      if(!low)for(let y=24;y<H;y+=5.5)b.tube(px,y,z+4.91,.39,.21,brass,9);
    }
    for(let y=26;y<H-1;y+=6.3){
      b.box(x,y,z+4.98,9.6,.53,2.74,ink);
      b.box(x,y+.31,z+6.23,9.51,.21,.23,brass);
      if(!low)for(const side of [-1,1])b.beam(x+side*4,y-2,z+4.08,x+side*4,y,z+6.22,.22,glassSteel);
    }
    b.box(x,H,z,9.45,.76,8.8,brass);
    b.box(x,H+.8,z,7.7,1.24,6.64,glassSteel);
    for(const s of [-1,1]){
      b.box(x+s*4,22+h*.5,z+4.2,.58,h,1.1,brass);
      b.beam(x+s*4,22,z+5,x+s*4,H-1,z+3.9,.31,cyan,1.95);
    }
    for(let k=0;k<h-1.7;k+=low?4.2:2.1){
      const y=23.1+k;
      b.box(x,y,z+4.32,7.98,.27,.24,glassSteel);
      for(let j=0;j<(low?1:4);j++){
        if(!low&&(j*31+Math.round(k*3)+i*13)%5===0)continue;
        const a=low?0:(j-1.5)*1.71;
        const active=Math.abs(7*j+5*i+Math.round(k))%5;
        const tint=active===1?warmLight:active===0?opal:pane;
        b.box(x+a,y+.8,z+4.24,low?5.6:1.22,low?.36:.98,.12,tint,active>1?0:1.41);
        if(!low)b.box(x+a,y+.45,z+4.37,.89,.063,.13,active>1?brass:opal,active>1?0:2.37);
      }
    }
    l.add(x,H-1,z+5,cyan,5.2,2.9);
  }
  // A pair of ribbed, glazed roofs over the outer racks only.
  for(const s of [-1,1]){
    for(const z of [-10,-2,6,14,22]){
      const x=s*64;
      b.beam(x-s*4,16,z,x-s*4,30,z,.62,glassSteel);
      b.beam(x+s*4,16,z,x+s*4,30,z,.62,glassSteel);
      for(const e of [-1,1])b.beam(x+e*4,30,z,x,34,z,.53,brass);
      if(!low)for(let i=0;i<4;i++){
        b.box(x-s*4.3,18+i*3.24,z,.48,.22,7.4,opal,1.75);
        b.box(x,17+i*3.24,z,8.1,.51,7.96,ink);
      }
    }
    b.box(s*64,23,6,7.37,14,32,pane);
    b.box(s*64,34,6,.78,.67,33,brass);
    b.beam(s*54,20,-52,s*32,35,-90,.98,glassSteel);
    b.beam(s*54,20,-52,s*20,43,-90,.43,brass);
  }
}

export function build(root,env,plan,b,l,low,rng,kit){
  stacks(b,l,low);
  // Low glass-conservatory plinth at center (open sightline to vault/core at y=2.2..3.5)
  b.box(0,.7,-24,18,1.4,18,glassSteel);
  b.box(0,1.45,-24,18.6,.3,18.6,brass);

  // Coastal archive glass-arch piers matching collision barriers
  for(const side of [-1,1]){
    b.box(side*54,10,-52,12,20,16,glassSteel);
    b.box(side*54,20.6,-52,12.8,1.2,16.8,brass);
    b.box(side*64,8,6,10,16,36,glassSteel);
    b.box(side*47.9,13.4,-52,.3,.62,11.4,warmLight,2.6);
    if(!low)l.add(side*47.5,13.4,-52,warmLight,4.4,2.6);
  }
  b.box(0,11,-90,72,22,8,glassSteel);
  b.box(0,22.5,-90,74,1.2,8.8,brass);
  b.box(0,14,-85.6,28,3.0,.4,dark);
  stencil(root,'해안 격리 서고　·　보안 봉쇄선',0,14,-85.3,24,1.5,{plate:null,tone:'#ffe2a2',glow:2.5});
  for(const [x,tone] of [[-34,redWarn],[34,cyan]]){b.box(x,12,-85.7,2.1,1.5,.6,tone,5);l.add(x,12,-85.1,tone,5.2,3.8);}

  for(const [x,z,ry] of [[-20,56,PI*.5],[20,56,-PI*.5],[-48,-18,0],[48,-18,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }
  for(const [x,z] of [[-18,70],[18,70],[-18,50],[18,50]]){
    kit.add('bollard_heavy',x,0,z,{ry:0});
  }

  return ()=>{};
}
