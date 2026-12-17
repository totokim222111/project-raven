// Terminal zero. +Z points out of the ferry. The slip, doors, and contact
// panel have real separate pivots for projection, approach, and collision.
import * as T from 'three';
import {Plates,Lenses,sequence,stencil} from './tide-surface.mjs';
const pitch=0x192126,iron=0x354046,basalt=0x242a2d,alum=0x788083,rust=0x724336,
  clay=0x994d2c,cream=0xb5b0a0,blue=0x445660,yellow=0xe18a36,amber=0xff9341,
  white=0xfaf7e7,red=0xff380c,ice=0xb6e1ff,night=0x0e1820;
const {PI,sin,cos}=Math;
import {curb,bow} from './vessel-support.mjs';
export {curb,bow};
const clip=t=>Math.min(1,Math.max(0,t));
const ease=t=>{t=clip(t);return t*t*(3-2*t);};
function guard(b,x1,z1,x2,z2,y,scale=1){
  const count=Math.max(1,Math.round(Math.hypot(x2-x1,z2-z1)/(2.5*scale)));
  for(let i=0;i<=count;i++){
    const x=x1+(x2-x1)*i/count,z=z1+(z2-z1)*i/count;
    b.box(x,y+.57*scale,z,.068*scale,1.14*scale,.072*scale,alum);
  }
  for(const h of [.46,1.12])b.beam(x1,y+h*scale,z1,x2,y+h*scale,z2,.059*scale,h>1?yellow:alum);
}
export function returnBoat(parent,env,compact=false,kit=null){
  const root=new T.Group();root.name='K-17 / Last Boat';parent.add(root);
  const b=new Plates(compact?0:1),hot=new Lenses(),rng=sequence(1986);
  // Twin pontoons, sacrificial rubbing strips, black rubber fenders and draft gauges.
  for(const side of [-1,1]){
    const sx=side*6.32;
    b.box(sx,-.24,-.8,3,3.5,30,pitch,0,0,0,1.38);
    b.box(sx,.53,14.47,4,2.43,1.7,basalt);
    b.box(sx,1.47,14.94,4.32,.52,1.1,iron);
    b.box(sx,.36,15.36,4,.76,.31,night);
    b.box(sx,.7,15.55,3.9,.08,.046,clay);
    for(let i=0;i<9;i++)b.box(sx-.2,.13*i,15.56,.21*(1+i%2),.045,.05,cream);
    for(const x of [5.19,7.46]){
      b.box(side*x,.72,15.6,.74,1.8,.79,night);
      for(const y of [.34,.63,.92,1.2])b.box(side*x,y,16.02,.77,.18,.18,pitch);
    }
    for(let i=0;i<9;i++){
      b.box(side*8.36,.81,-14+i*3.41,.527,1.59,.83,basalt);
      b.box(side*8.45,.65,-14+i*3.41,.56,1.07,.7,night);
    }
  }
  b.box(0,.33,-1.1,12.8,2.74,29.98,basalt);
  b.box(0,1.85,-.14,16.94,.54,30.8,iron);
  b.box(0,1.93,15.28,16.95,.23,.11,0x161a1b);
  for(const s of [-1,1]){
    const x=s*5.56;
    b.box(x,2.216,12.42,5.76,.20,6.07,cream);
    b.box(x,3.14,12.3,5.58,1.72,5.92,blue,0,0,-s*.23,.91);
    b.box(x,2.815,15.274,5.6,.46,.12,clay);
    b.box(x,3.13,15.29,5.44,.066,.13,cream);
    b.box(x,3.965,12.3,5.66,.21,6.09,alum);
    b.box(s*8.21,2.55,-1.4,.45,.88,27.52,blue);
    b.box(s*8.24,2.91,-1.4,.49,.08,27.52,yellow);
    b.box(s*8.13,3.33,15.33,.39,.71,.35,basalt);
    b.box(s*8.14,3.38,15.54,.24,.61,.11,s===1?0x2de8b7:red,3);
    hot.add(s*8.14,3.38,15.67,s===1?0x58ffca:red,2.2);
    for(const z of [12.26,14.11]){
      b.tube(s*6.62,4.36,z,.23,.75,pitch,8);
      b.tube(s*6.62,4.76,z,.35,.13,iron,8);
      b.tube(s*6.62,4.84,z,.30,.08,yellow,8);
    }
    guard(b,s*2.82,15.1,s*6.14,15.1,4.08);
    guard(b,s*7.93,14.55,s*7.93,6.2,4.08);
    guard(b,s*8.26,8.99,s*8.26,-14.35,2.96);
    // Passenger cabin and its single illuminated aisle.
    b.box(s*6.66,3.05,.44,.62,2.09,20,cream);
    b.box(s*6.69,4.71,.44,.44,1.37,20,night);
    b.box(s*4.52,4.26,9.74,4.94,4.3,.54,cream);
    b.box(s*4.53,4.52,10.04,4.57,1.54,.09,pitch);
    for(const xx of [3.47,5.58]){
      b.box(s*xx,4.56,10.09,1.94,1.34,.056,0x84938e,.0);
      b.box(s*xx,5.08,10.127,1.87,.11,.038,0xe4b969,2.1);
      b.box(s*xx,4.35,10.12,1.85,.85,.05,night);
    }
    for(let j=0;j<10;j++){
      const z=8.7-2*j;
      b.box(s*6.86,4.58,z,.31,2.03,.21,cream);
      b.box(s*6.94,5.1,z-.95,.066,.093,1.71,rng()<.45?0x936b4e:amber,1.83);
      if(j%2===0){
        b.box(s*2.78,5.48,z,.128,3.13,.14,iron);
        b.box(s*2.66,5.93,z,.13,.12,3.95,white,3.);
      }
      if(!compact||j<5){
        b.box(s*3.78,2.83,z,3,.22,.86,rust);
        b.box(s*3.78,3.34,z-.44,3,1.07,.18,blue);
        b.box(s*3.78,3.91,z-.44,2.96,.11,.23,alum);
      }
    }
    b.box(s*2.24,4.38,10.26,.28,4.07,.56,pitch);
    b.box(s*2.25,4.21,10.57,.079,3.77,.05,amber,24);
    b.box(s*2.19,2.165,12.75,.158,.066,5.1,yellow);
    b.box(s*1.24,2.179,6.53,.042,.05,17.2,white,1.76);
  }
  b.box(0,6.3,.78,14.62,.46,20.74,iron);
  b.box(0,6.57,.78,14.79,.17,20.96,cream);
  b.box(0,6.04,10.59,4.66,1.24,1.21,basalt);
  const board=stencil(root,'회　송',0,6.04,11.235,3.72,.94,{glow:3.27,tone:'#ff9029',plate:'#080706'});
  b.box(0,6.79,-1.22,11.5,.46,9.2,blue);
  b.box(0,7.4,-.18,10.82,1.26,5.36,cream);
  b.box(0,8.426,.0,10.7,1.428,5.17,night,0,0,0,1.11);
  for(let j=-3;j<4;j++){
    b.box(j*1.57,8.435,2.61,.136,1.5,.22,alum);
    b.box(j*1.57+.21,7.928,2.622,.092,.079,.18,j%2?red:amber,3.9);
  }
  b.box(0,9.26,0,12.5,.34,6.44,cream);
  for(const s of [-1,1]){
    b.tube(s*4.4,10.46,-1.26,.507,2.46,iron,10);
    b.tube(s*4.4,11.51,-1.26,.55,.386,clay,10);
    b.box(s*5.32,9.53,2.82,1.37,.59,.77,pitch);
    b.box(s*5.32,9.53,3.25,1.22,.44,.22,white,7.28);
    hot.add(s*5.32,9.53,3.39,white,6.48,2.66);
    b.beam(s*1.92,9.54,0,0,14.56,0,.186,alum);
    b.line(s*5.37,9.44,0,0,15.04,0,.048,1.4,iron,7);
  }
  b.tube(0,12.4,0,.233,6.25,cream,8,0,.094);
  b.box(0,13.51,0,5.93,.23,.199,cream);
  b.box(0,11.94,0,7.77,.295,.224,iron);
  for(const s of [-1,1]){
    b.box(2.79*s,13.87,0,.091,1.18,.079,pitch);
    b.box(3.74*s,12.25,0,.194,.33,.265,red,4.);
    b.tube(2.23*s,10.13,1.41,.64,1.07,cream,8);
  }
  b.box(0,15.719,0,.356,.35,.339,amber,31.);
  hot.add(0,15.7,.28,0xffa856,6.2,4.76,true);
  b.box(0,4.34,-9.6,13.76,4.26,.62,basalt);
  b.box(0,4.34,-9.2,2.06,4.2,.15,pitch);
  b.box(0,6.04,-8.93,1.85,.28,.14,ice,3.36);
  const hullMesh=b.mesh(root,env.alloy,'twin hull / bridge / passenger deck');
  kit?.upgrade(root,hullMesh,'k17_ferry_hull',{name:'k17-ferry-hull-kit'});
  hot.mesh(root,env);
  const doors=[];
  for(const side of [-1,1]){
    const pivot=new T.Group();pivot.position.set(side*1.021,0,9.99);root.add(pivot);
    const q=new Plates();
    q.box(0,4.01,0,2.025,3.84,.18,blue);
    q.box(0,4.54,.094,1.68,1.46,.101,pitch);
    q.box(0,4.54,.155,1.41,1.23,.045,night);
    q.box(0,4.96,.19,1.41,.048,.04,0xc59e6d,1.41);
    q.box(-side*.938,3.78,.175,.132,3.11,.15,yellow);
    for(let j=0;j<7;j++)q.box(0,2.61+j*.094,.118,1.46,.052,.077,iron);
    const legacyDoor=q.mesh(pivot,env.alloy,'sliding door');
    kit?.upgrade(pivot,legacyDoor,'k17_ferry_door',{name:'k17-ferry-door-kit'});
    doors.push(pivot);
  }
  const rampPivot=new T.Group();rampPivot.position.set(0,curb,15.22);root.add(rampPivot);
  const flap=new Plates();
  flap.box(0,-.13,1.985,4.69,.26,3.97,iron);
  for(let i=0;i<18;i++)flap.box(0,.039,i*.219,4.27,.065,.089,alum);
  for(const x of [-2.22,2.22])flap.box(x,.079,1.99,.19,.195,3.98,yellow);
  for(let i=0;i<8;i++)flap.box((i-3.5)*.554,-.302,1.93,.104,.144,3.88,pitch);
  flap.box(0,-.283,3.74,4.71,.11,.27,yellow);
  const legacyRamp=flap.mesh(rampPivot,env.alloy,'boarding ramp');
  kit?.upgrade(rampPivot,legacyRamp,'k17_ferry_ramp',{name:'k17-ferry-ramp-kit'});
  const ramp=rampPivot;
  const station=new T.Object3D();station.position.set(0,3.18,14.67);root.add(station);
  return {root,doors,ramp,station,board,
    pose(t,open,sill=curb,moored=false){
      const roll=.0091*sin(t*.84)*(.91-.59*open);
      root.rotation.set(moored?0:.0028*sin(t*.67),root.rotation.y,moored?0:roll,'YXZ');
      const delta=sill-curb-root.position.y+sin(root.rotation.x)*bow;
      ramp.rotation.x=-PI*.497*(1.-ease(open*1.62))-Math.atan2(delta,3.97)*ease(open*1.62);
      const spread=1.022+2.01*ease((open-.41)*1.71);
      doors[0].position.x=-spread;doors[1].position.x=spread;
    }
  };
}



export function gantry(b,hot,x,y,z,side=1,scale=1,compact=false,kit=null,parent=null){
  if(kit)kit.add('gantry_crane',x,y,z,{ry:side<0?PI:0,sx:scale,sy:scale,sz:scale,parent});
  const q=(a,h,d,w,l,k,m,f=0)=>b.box(x+a*scale*side,y+h*scale,z+d*scale,w*scale,l*scale,k*scale,m,f);
  const pipe=(a,h,d,tx,ty,tz,w,color)=>b.beam(x+a*scale*side,y+h*scale,z+d*scale,x+tx*scale*side,y+ty*scale,z+tz*scale,w*scale,color);
  for(const j of [-1,1]){
    for(const k of [-1,1]){
      q(j*6.35,.76,k*5.26,2.81,2.47,3.87,iron);
      pipe(j*6.35,1.4,k*5.26,j*3.1,20.4,k*2.13,1.91,rust);
      pipe(j*6.35,3.7,k*5.26,-j*3.1,15.9,k*2.13,.48,basalt);
    }
    q(0,17.58,j*2.87,11.82,3.97,1.11,iron);
    pipe(-5,19.3,j*1.87,-3,38,j*1.22,1.21,clay);
    pipe(9,21.9,j*2.73,-3,38,j*1.22,.72,clay);
    pipe(-3,38,j*1.22,36,23.1,j*2.51,.15,pitch);
    pipe(-3,38,j*1.22,17,22,j*2.51,.10,pitch);
    pipe(-3,38,j*1.22,-15.8,21.9,j*2.54,.229,pitch);
    q(8.9,21.86,j*2.53,55.64,.88,.92,clay);
    q(7.68,24.04,j*2.53,53.21,.46,.53,rust);
    for(let i=0;i<(compact?11:22);i++){
      const step=compact?4.8:2.4;
      pipe(-18.7+i*step,22+(i%2)*2.01,j*2.53,-18.7+i*step+step,22+(1-i%2)*2.01,j*2.53,.31,rust);
    }
    q(20.6,11.72,j*1.31,.071,20.81,.071,pitch);
  }
  q(-3,38,0,2.5,1.45,4.48,iron);q(-3,39.1,0,.5,.79,.59,red,8.2);
  hot.add(x-3*scale*side,y+39.1*scale,z+.39*scale,red,6*scale,4*scale);
  q(-12.4,21.36,0,12.76,7.49,7.95,basalt);
  q(-12.4,22.84,4.,12.39,.42,.35,cream);
  q(-4.44,19.83,0,14.68,3.1,8.81,iron);
  q(8.1,20.67,2.7,5.48,3.64,3.53,blue);
  q(8.41,20.95,4.54,4.83,1.02,.25,night);
  q(8.41,21.49,4.67,4.26,.17,.125,amber,2.3);
  q(29,21.91,0,16.6,.75,5.07,iron);q(36.91,22.26,0,.537,.48,5.06,amber,6.8);
  q(20.6,21.23,0,3.81,2.16,6.1,basalt);q(20.6,1.53,0,4.11,1.19,3.41,yellow);
}
const skylineArch=['skyline_refinery','skyline_silo','skyline_tower'];
const skylineTints=[0xffffff,0xdde6ec,0xe8ded3,0xcfd8df];
export function farWharf(b,hot,x,y,z,w,h,d,small=false,kit=null,parent=null,variant=0){
  if(kit){
    const idx=Math.abs(Math.round(variant))%skylineArch.length;
    const tint=skylineTints[Math.abs(Math.round(variant*3+x*.1))%skylineTints.length];
    kit.add(skylineArch[idx],x,y,z,{sx:w/24,sy:h/40,sz:d/24,ry:(Math.abs(Math.round(variant))%2)*PI,tint,parent});
  }
  b.box(x,y+h*.5,z,w,h,d,basalt);
  b.box(x-w*.11,y+h*1.002,z,w*.61,2.36,d*.82,iron);
  b.box(x+w*.23,y+h*1.064,z,w*.22,h*.167,d*.326,blue);
  b.box(x+w*.23,y+h*1.2,z,.22,h*.17,.22,pitch);
  b.box(x,y+h*.62,z+d*.501,w*.96,h*.65,.15,blue,-1);
  for(const s of [-1,1]){
    b.box(x+s*w*.46,y+h*.536,z+d*.511,1.79,h*1.07,2.4,iron);
    if(!small){
      b.tube(x+s*w*.25,y+h*.5,z+d*.5+.31,.51,h,pitch,6);
      b.box(x,y+h*(s>0?.47:.82),z+d*.51,w*1.04,1.5,3.22,basalt);
    }
  }
  b.box(x+w*.23,y+h*1.288,z,.413,.52,.413,red,6.4);
  hot.add(x+w*.23,y+h*1.288,z+.34,red,3.2);
}
export function crown(b,hot,x,y,z,r,compact=false){
  // One fractured service track. Each girder has two load flanges, then
  // insulated break points and a red mast. Leave the lower-right span open.
  const seg=compact?38:79,step=2*PI/seg;
  for(let i=0;i<seg;i++){
    const a=i*step;
    if(a>1.59&&a<2.58)continue;
    const ax=x+r*sin(a),ay=y+r*cos(a),bx=x+r*sin(a+step),by=y+r*cos(a+step);
    b.beam(ax,ay,z,bx,by,z,r*.059,iron,0,r*.167);
    b.beam(x+r*1.115*sin(a),y+r*1.115*cos(a),z,x+r*1.115*sin(a+step),y+r*1.115*cos(a+step),z,r*.021,basalt,0,r*.08);
    if(i%2===0){
      b.beam(ax,ay,z,x+r*1.145*sin(a),y+r*1.145*cos(a),z,r*.028,pitch,0,r*.205);
      if(!compact)b.beam(ax,ay,z+r*.087,bx,by,z+r*.087,.238,alum);
    }
    if(i%7===0){
      b.box(ax,ay,z+r*.09,r*.045,r*.059,r*.107,iron);
      b.box(ax,ay,z+r*.15,.489,.446,.303,red,5.37);
      hot.add(ax,ay,z+r*.161,red,4.88);
    }
  }
}
export function terminal(parent,env,compact,kit=null){
  const b=new Plates(compact?-1:1),rep=kit?new Plates(compact?-1:1):b,hot=new Lenses(),rng=sequence(1706);
  for(let i=0;i<(compact?34:68);i++){
    const x=rng()*545-274,z=-172-rng()*147,h=9+Math.pow(rng(),1.31)*104,w=8+rng()*21.77;
    farWharf(rep,hot,x,-5,z,w,h,13+rng()*25,true,kit,parent,i);
  }
  for(const s of [-1,1]){
    b.box(62*s,1,-32,41.7,4.52,143,basalt);
    for(let i=0;i<6;i++){
      const z=28-i*24,x=s*(63+rng()*15);
      farWharf(rep,hot,x,2,z,31+rng()*13,6+rng()*48,18,compact,kit,parent,i+(s>0?1:0));
      b.box(43*s,2.95,z,.43,.48,18,alum);
      b.box(43*s,2.23,z,.86,.135,9.887,amber,4.);
      b.box(42*s,2,z+7,1.33,5.22,2,iron);
      b.tube(40*s,1.5,z-8,1.04,8,iron,7);
    }
    gantry(rep,hot,51*s,3.21,-43-s*25,-s,1.06+.39*s,compact,kit,parent);
    gantry(rep,hot,48*s,3.21,-114,-s,1.67-.25*s,compact,kit,parent);
    for(let i=0;i<3;i++){
      const x=s*(34+5*i),z=-139+12*i;
      b.tube(x,34,z,3.22,79,blue,12,0,2.7);
      b.tube(x,65.9,z,3.16,4.48,rust,12);
      b.tube(x,73.6,z,3.65,1.29,basalt,12);
      b.box(x,74.8,z,.46,.47,.46,red,7.3);
      hot.add(x,74.8,z+.41,red,5.7,4.5);
      for(let k=0;k<4;k++)b.tube(x,11+k*11,z,3.48,.57,pitch,12);
    }
    for(let i=0;i<4;i++){
      const x=s*(25+i*3.1);
      b.line(x,51.3,-136,66*s,70.8,13+i*6,.224,22+i*6,basalt,compact?10:20);
    }
  }
  crown(b,hot,8,18,-161,69,compact);
  b.box(0,20,-141,66,5.11,10.79,basalt);
  b.box(0,22.34,-135,71,.57,1.5,alum);
  for(let i=-7;i<=7;i++){
    const x=i*4.36;
    b.box(x,19.74,-135,.77,5.47,1.52,iron);
    b.box(x,21.3,-134.45,.404,.131,.158,i%2?ice:amber,4.42);
    if(i%2)hot.add(x,21.39,-134.1,amber,4.9,2.11);
  }
  for(const s of [-1,1]){
    const x=20.11*s;
    b.box(x,14.08,-136.9,5.4,37.67,7.13,iron);
    b.box(x,10,-131.74,2.66,22.37,4.23,pitch);
    b.box(x,30.04,-132.87,4.12,2.98,3.12,rust);
    b.box(x,30.11,-131.16,.46,1.34,.25,red,6);
    hot.add(x,30.11,-130.7,red,5.42);
  }
  b.mesh(parent,env.alloy,'withdrawn tide / retired terminal');
  if(kit)kit.replace(rep.mesh(parent,env.alloy,'withdrawn tide / skyline legacy'));
  hot.mesh(parent,env,true);
  stencil(parent,'0 1',-20.11,25.71,-132.99,4.67,3.38,{plate:null,tone:'#959b9c',glow:.55});
}
export function pier(parent,env,compact,kit=null){
  const b=new Plates(compact?0:1),rep=kit?new Plates(compact?0:1):b,hot=new Lenses();
  b.box(0,.18,12,32.24,3.67,25,basalt);
  for(let i=-4;i<=4;i++){
    const x=i*3.52;
    for(let j=0;j<5;j++)b.box(x,2.071,1.94+j*4.897,3.48,.149,4.86,(i+j)%3?iron:blue);
    b.box(x,1.74,-.54,2.18,.35,.23,i%2?cream:yellow);
    b.box(x,1.35,-.66,3.29,.089,.16,amber,3.7);
  }
  for(const side of [-1,1]){
    guard(b,side*3.06,.27,side*15.75,.27,curb);
    guard(b,side*15.9,.27,side*15.9,18.74,curb);
    for(const x of [3.41,7.94,11.41,15.29]){
      rep.tube(x*side,1.15,-.52,.467,4.87,basalt,8);
      rep.tube(x*side,3.38,-.52,.536,.28,yellow,8);
      rep.tube(x*side,3.58,-.52,.39,.18,pitch,8);
      if(kit)kit.add('bollard_heavy',x*side,2.05,-.52,{ry:side<0?PI:0,parent});
    }
    for(let j=0;j<45;j++)b.box(side*2.53,2.156,.24+j*.53,.454,.021,.248,yellow,0,-.32);
    const sx=side*10.7;
    rep.box(sx,3.17,5.62,1.17,2.1,1.26,pitch);
    rep.tube(sx,9.1,5.62,.217,12.8,blue,10,0,.144);
    rep.tube(sx,14.73,5.62,.37,.37,pitch,9);
    rep.beam(sx,14.7,5.62,sx-side*2.36,15.61,5.62,.176,iron);
    rep.box(sx-side*2.39,15.51,5.62,1.854,.42,1.14,basalt);
    rep.box(sx-side*2.39,15.34,5.87,1.55,.304,.88,white,4.06);
    if(kit)kit.add('floodlight_mast',sx,2.08,5.62,{ry:side>0?PI:0,sx:.88,sy:.85,sz:.88,parent});
    hot.add(sx-side*2.39,15.33,6.36,ice,4.74,2.49);
    b.line(sx,14.92,5.63,sx+14*side,22.5,17,.079,4.92,pitch);
    b.line(sx,15.23,5.63,sx+14*side,22.5,17,.049,2.16,pitch);
    b.box(side*2.97,3.184,.84,.512,2.04,.773,iron);
    b.box(side*2.97,3.919,1.25,.37,.41,.091,amber,25.7);
    b.box(side*2.97,2.621,1.24,.18,.09,.088,red,5);
    hot.add(side*2.97,3.92,1.381,amber,2.77,2.114,true);
  }
  b.mesh(parent,env.alloy,'return wharf 17');
  if(kit)kit.replace(rep.mesh(parent,env.alloy,'return wharf 17 props legacy'));
  hot.mesh(parent,env,true);
}
