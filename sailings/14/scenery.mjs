import * as T from 'three';
import {stencil} from '../tide-surface.mjs';

const {PI}=Math;
const obsidian=0x192334,chrome=0x485d75,gold=0xffcb78,cyan=0x6ef2ff,ink=0x0d1320;

export function weather(){
  return {
    optical:true,skyLight:new T.Vector3(.38,.48,.74),
    waterLight:new T.Vector3(.35,.68,.88),
    air:new T.Vector3(.11,.15,.26),
    sunDir:new T.Vector3(-.38,.36,-.85).normalize(),
    fog:.0036,wet:.90,
    spot:new T.Vector3(0,20,-26),
    lantern:new T.Vector3(0,12,-26),
    portLight:new T.Vector3(.85,1.15,1.75),
  };
}

function obelisk(b,l,x,z,h,low){
  // Pivoting split mirrors seated in a four-sided instrument frame.
  const brass=0xa57948;
  b.box(x,h*.5-1,z,8.45,h+2,8.45,obsidian);
  b.box(x,2.3,z,10.4,4.6,10.4,chrome,0,0,0,.78);
  b.box(x,4.7,z,9.5,.68,9.5,brass);
  for(let i=0;i<4;i++){
    const a=i*PI*.5,cs=Math.cos(a),sn=Math.sin(a);
    const pane=(dx,y,d,w,v,tint,mode=0,tilt=0)=>b.face(
      x+cs*dx+sn*d,y,z-sn*dx+cs*d,w*cs,0,-w*sn,tilt*sn,v,tilt*cs,tint,mode);
    for(const side of [-1,1]){
      const bx=x+cs*side*3.9+sn*4.27,bz=z-sn*side*3.9+cs*4.27;
      b.box(bx,h*.5+1,bz,.82,h+1.7,.84,chrome);
      pane(side*3.92,h*.59,4.71,.19,h*.69,brass);
      pane(side*3.15,h*.56,4.33,.19,h-9,cyan,2.45);
      for(let k=0;k<3;k++){
        const ph=(h-7.4)/3;
        pane(side*1.48,5.63+(k+.5)*ph,4.57,2.77,ph-.17,chrome,-26,(1-k)*.59);
      }
      if(!low)for(let k=0;k<8;k++)pane(side*3.47,6.3+k*.79,4.75,.42,.13,gold,1.51);
    }
    pane(0,h*.54,4.95,.14,h-5,brass);
  }
  b.box(x,h-.51,z,9.7,1,9.7,chrome);
  b.tube(x,h+1.3,z,4.2,2.9,ink,12,0,3.3);
  for(const side of [-1,1]){
    b.box(x+side*2.73,h+4.5,z,2.56,9.5,5.4,chrome,0,0,side*1.36,.29);
    b.beam(x+side*1.52,h+1.1,z+2.77,x+side*3.14,h+8.4,z+2.77,.32,brass);
  }
  b.tube(x,h+5.2,z,1.36,6,cyan,8,2.36,.24);
  b.box(x,h+9.2,z,.18,4,.18,brass);
  l.add(x,h+5.2,z+1.2,cyan,6.3,3.7);
}

function lunarTransit(b,l,low){
  // Counter-tilted transit circles sit on bearings outside the boss arena.
  const tau=2*PI,brass=0x9a7143,cy=56,z=-143,steps=low?40:72;
  for(const side of [-1,1]){
    const x=side*41;
    b.box(x,25,z,8,62,19,obsidian,0,0,0,.63);
    b.beam(x,55,z,x*1.51,-4,z,4.8,chrome,0,9);
    b.box(x,cy,z,11,5.5,8.7,brass);
    b.box(x,cy,z+4.51,6.9,.94,.6,gold,51);
    b.line(x,42,z,x*2.56,6,z+23,.38,11,ink,low?9:18);
  }
  for(const [radius,tilt,metal] of [[40,.35,chrome],[35,-.65,brass]]){
    const p=(a,r,d=0)=>[Math.cos(a)*r,cy+Math.sin(a)*r*Math.cos(tilt),z+Math.sin(a)*r*Math.sin(tilt)+d];
    for(let i=0;i<steps;i++){
      const arc=t=>p(t*tau/steps,radius),a=i*tau/steps,d=tau/steps;
      b.beam(...arc(i),...arc(i+1),1.7,metal,0,2.3);
      if(i%2===0)b.beam(...p(a,radius+.84),...p(a,radius-2.4),.69,obsidian,0,2.85);
      if(radius===40){
        b.beam(...p(a,radius+2.8),...p(a+d,radius+2.8),.67,obsidian);
        if(i%4<2)b.beam(...p(a+.03*d,radius-.58,1.21),...p(a+.91*d,radius-.58,1.21),.26,cyan,2.65);
        if(!low)b.beam(...p(a,radius+.81),...p(a+d,radius+2.8),.38,chrome);
      }else if(i%4===0){
        b.beam(...p(a,34.6,1.4),...p(a,31.6,1.4),.57,gold,2.7);
      }
    }
  }
  for(const e of [-1,1]){
    b.beam(e*34,cy,z,e*11,cy,z,1.1,chrome);
    b.beam(e*12,cy,z,0,cy+8,z,.54,brass);
  }
  b.beam(0,cy,z-9,0,cy,z+10,10,ink);
  b.beam(0,cy,z+10,0,cy,z+11,6,cyan,3.5);
  l.add(0,cy,z+12,cyan,12,7);
}

export function build(root,env,plan,b,l,low,rng,kit){
  lunarTransit(b,l,low);
  obelisk(b,l,-56,-56,32,low);
  obelisk(b,l,56,-56,32,low);
  obelisk(b,l,-64,-12,30,low);
  obelisk(b,l,64,-12,30,low);
  obelisk(b,l,0,-86,34,low);

  b.box(0,12,-81,22,2.8,.4,ink);
  stencil(root,'월광 거울 해역　·　반사 열주 분지',0,12,-80.7,19,1.5,{plate:null,tone:'#9ef2ff',glow:2.5});
  l.add(0,10,-42,gold,10.5,7.5);

  for(const [x,z,ry] of [[-18,52,PI*.5],[18,52,-PI*.5],[-48,20,0],[48,20,PI]]){
    kit.add('floodlight_mast',x,0,z,{ry});
  }
  for(const [x,z] of [[-16,66],[16,66],[-16,46],[16,46]]){
    kit.add('bollard_heavy',x,0,z,{ry:0});
  }

  return ()=>{};
}
