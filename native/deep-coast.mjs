import {ephemeris} from './planetary.mjs';
import * as T from 'three';
import {stencil} from './tide-surface.mjs';
import {buildLeviathan} from './leviathan.mjs';
import {berthSign,mooredHull,portal,tuningRing} from './pier-steel.mjs';
import {dressed} from './block-works.mjs';

const black=0x151d2b,iron=0x344052,steel=0x728899,pale=0xacc1c9,hazard=0xc86d2e;
const PI=Math.PI;
// Sky radiance, light on the water and low-altitude haze are linear.
const light=[
  [.57,.47,.42, 1.42,.63,.23, .23,.157,.122, 0xffa247],
  [.31,.27,.44, 1.33,.45,.25, .145,.094,.158, 0xff6479],
  [.55,.64,.94, .5,1.27,1.67, .20,.26,.41, 0x92eeff],
  [.16,.27,.31, .46,.88,.65, .061,.102,.119, 0x82ffc4],
  [.74,.48,.38, 1.9,.74,.31, .255,.126,.102, 0xff8245],
  [.36,.49,.71, 1.12,1.3,1.44, .174,.24,.33, 0x63e9ff],
  [.46,.52,.64, .94,1.25,1.6, .147,.17,.22, 0x85cfff],
  [.22,.24,.39, 1.36,.6,.27, .14,.10,.19, 0xffb861],
  [.5,.63,.68, .96,.97,.7, .22,.29,.31, 0xc3ff91],
  [.19,.32,.4, .32,.83,.98, .075,.136,.181, 0x52e0ff],
  [.105,.1,.14, 1.19,.23,.12, .065,.036,.075, 0xff6245],
  [.75,.7,.6, 1.78,1.12,.62, .32,.266,.225, 0xffd98b]
];
export function coastLight(n){
  const row=light[n-19],v=i=>new T.Vector3(...row.slice(i,i+3));
  return {collarLight:new T.Color(row[9]),skyLight:v(0),waterLight:v(3),air:v(6),fog:n===22||n===28?.0064:.0047,
    // The Leviathan lies across the sun of chapter 20 and keeps the harbour air in its shadow.
    portLight:v(3).multiplyScalar(1.5),wet:n===30?.45:.84,sunMist:n===20?.17:.68,...(n===20?{bulk:new T.Vector4(54,-299,141,0)}:{}),
    sunDir:new T.Vector3(n%2?-.46:.57,n===30?.12:.31,-1).normalize(),
    lantern:new T.Vector3(0,11,-67),spot:new T.Vector3(0,8,-16),...(n===22?{roof:archiveRoof}:{})};
}
// Chapter 22 is indoors. Rain comes in through the two open wells of its roof and nowhere else.
const archiveRoof={y:58,over:[-64,-102.5,64,96.5],wells:[[-18,-90,18,-66],[-18,-54,18,-30]]};
// Twin inspection rails and a glazed operating bridge. The bridge uses
// the girder's existing vertical clearance across the two flight lanes.
function inspectionGate(b,l,z,w,c,low){
  const guide=0xfed297;
  for(const side of [-1,1]){
    const x=side*w*.5;
    b.box(x,19,z,5,38,6,iron);
    b.box(x,4,z,9,8,9,0x626d73,0,0,0,.65);
    b.box(x,40,z,8,7,8,hazard);
    b.beam(x,24,z,x-side*16,40,z,2.6,steel);
    b.beam(x,19,z+1.7,x-side*17,40,z+1.7,.73,black);
    for(const dz of [-1,1]){
      b.box(x,22,z+dz*3.1,3.4,24,.6,black);
      for(let i=0;i<3;i++){
        b.box(x,13+8*i,z+dz*3.55,2.6,6,.62,steel);
        b.box(x,13+8*i,z+dz*3.91,1.04,3.6,.21,i===2?c:guide,2.1);
      }
      b.box(x,35,z+dz*3.7,7,2,1.52,iron);
      b.box(x,35,z+dz*4.5,4,1.31,.17,c,51);
    }
    l.add(x,35,z+5,c,8,5);
    b.box(x,44.4,z,4,3.1,4.1,iron);
    b.tube(x,49,z,.27,8,steel,6);
    b.box(x,53,z,.57,.94,.57,0xff612d,6);
  }
  b.box(0,40,z,w+8,3.82,6.9,black);
  b.box(0,42.4,z,w-6,1.03,7.4,steel);
  for(const side of [-1,1]){
    const edge=z+side*3.62;
    for(let i=-5;i<=5;i++){
      const x=i*(w-6)/11;
      b.box(x,40,edge,(w-6)/11-.35,2.72,.61,iron);
      b.box(x,39.7,edge+side*.37,5.47,1.08,.28,i%3===0?c:guide,51);
      if(!low)b.box(x+3.71,40,edge+side*.51,.58,3.88,.42,hazard);
    }
  }
  if(z!==-7)return;
  for(const side of [-1,1]){
    const mid=side*32;
    b.box(mid,45.6,z,16,6.7,8.9,iron);
    b.box(mid,49.1,z,18,.88,10,steel);
    for(const dir of [-1,1]){
      const face=z+dir*4.53;
      b.box(mid,46.2,face,15,3,.46,black);
      for(let j=-3;j<=3;j++){
        b.box(mid+j*2.06,46.2,face+dir*.29,1.78,2.28,.18,j===side?iron:guide,j===side?0:1.38);
      }
      b.box(mid,44.3,face+dir*.34,16,.49,1.5,hazard);
    }
    if(!low)for(let j=0;j<3;j++)b.tube(mid-4+j*4,50,z,1.37,1.43,iron,10);
  }
}

function scanHead(b,l,x,y,z,c,low){
  b.box(x,y+2.4,z,3.86,6.2,5.4,iron,0,0,0,.72);
  b.box(x,y+4.45,z,4.2,.92,5.9,hazard);
  b.box(x,y+.19,z,4.36,1.56,6.14,black);
  b.box(x,y-.59,z,3.6,.5,5,c,2.19);
  for(const side of [-1,1]){
    b.box(x,y+1.35,z+side*2.69,2.65,1.55,.29,black);
    b.box(x,y+1.35,z+side*2.91,2.35,.77,.27,c,52);
    if(!low)b.tube(x+side*1.85,y+3.64,z,.33,6.82,steel,7);
  }
  l.add(x,y-.93,z,c,6.1,3.81);
}

function tower(b,x,z,h,c,low,l){
  const facets=low?12:40;
  b.tube(x,h*.5,z,11,h,0x46505e,facets,-21,6);
  for(let i=0;i<6;i++){
    const y=h*(i+.5)/6,r=11-i*.84;
    b.tube(x,y,z,r+.7,2.6,steel,facets,-22);
    // Recessed, louvred navigation panels between two unlit rolled flanges.
    b.tube(x,y+1.59,z,r+.34,.68,black,facets,0,r+.31,false);
    b.tube(x,y+1.99,z,r+.6,.25,steel,facets,0,r+.28,false);
    const modules=low?10:20;
    for(let k=0;k<modules;k++){
      const a=(k+.5)*2*PI/modules,s=Math.sin(a),co=Math.cos(a);
      const span=(r+.25)*Math.tan(PI/modules)*1.44;
      const xx=x+s*(r+.48),zz=z+co*(r+.48);
      const off=(i+k*7)%9<2;
      if(!low)b.box(xx,y+1.59,zz,span+.18,.64,.24,black,0,a);
      if(off)continue;
      b.face(xx+.132*s,y+1.59,zz+.132*co,span*co,0,-span*s,0,.395,0,c,51);
      l.add(xx+.22*s,y+1.59,zz+.22*co,c,low?4.2:3.8,2.55);
    }
    if(!low){
      b.tube(x,y-.79,z,r+.76,.24,black,facets,0,r+.78,false);
      // Clamps span the light band. The conduit follows the taper down to the collar below.
      for(let k=0;k<10;k++){
        const angle=k*PI*.2,s=Math.sin(angle),co=Math.cos(angle);
        b.box(x+s*(r+.68),y+.61,z+co*(r+.68),.51,3.14,.51,iron,0,angle);
        for(const dh of [-.63,1.19])b.box(x+s*(r+.94),y+dh,z+co*(r+.94),.31,.24,.13,steel,0,angle);
        const foot=i?y-h/6+1.8:0;
        b.beam(x+s*(r+.59),foot,z+co*(r+.59),x+s*(r-.18),y-1.22,z+co*(r-.18),.19,k%5?steel:hazard);
      }
    }
  }
  // External truss legs, elevator galleries and suspended service cables.
  for(const e of [-1,1]){
    b.beam(x+e*13,0,z,x+e*6,h,z,2.6,iron);
    const xx=x+e*10;
    for(let k=0;k<4;k++){
      const y=h*(.11+.22*k),w=11-k*.91;
      b.box(x+e*w,y,z+4.8,5.4,.81,8.6,iron);
      b.beam(x+e*(w+2),y,z+7,x+e*(w-1),y+h*.22,z+2,.55,steel);
      if(!low){
        b.box(x+e*w,y+.8,z+8.8,5.33,.21,.23,hazard);
        for(let j=-2;j<=2;j++)b.box(x+e*w+j,y+.4,z+8.7,.095,1,.1,pale);
        b.box(x+e*w,y-.67,z+8.25,2,.19,.2,pale,1.57);
      }
    }
    b.beam(xx,4,z+5,x+e*5,h+4,z+5,.76,hazard);
    if(!low){
      b.line(x+e*5,h-1,z+3,x+e*12,h*.25,z+6,.19,3,iron,14);
      for(const delta of [-.42,0,.42]){
        b.line(x+e*(5.33+delta),h*.97,z+4,x+e*(12+delta),h*.17,z+7,.078,6+delta*3,black,16);
      }
      for(let k=0;k<4;k++){
        const y=h*(k*.22+.11);
        b.beam(x+e*(14-k*.93),y-.33,z+7,x+e*(11.85-k*.94),y-3,z+4,.33,iron);
      }
    }
  }
  b.tube(x,h+1,z,7.66,2,steel,low?12:20,0,6.4);
  b.tube(x,h+2.1,z,5.3,1.2,black,low?12:20);
  b.box(x,h+4,z,8,3.4,7,iron,0,0,0,.81);
  b.box(x,h+4.3,z+3.56,6.6,.58,.2,0xffb77c,2.7);
  for(let j=-1;j<=1;j++){
    const m=8+3*(j+1);
    b.tube(x+3*j,h+5+m*.5,z,.24,m,steel,6);
    b.tube(x+3*j,h+5+m,z,.28,.73,c,6,4);
  }
}
// The back plates are the same solid pilings used by deck contact and trace.
// Fit the transducers and lock gates to their faces in the existing alloy batch.
function screenFace(b,l,o,n,c,low){
  const {x,z,w,d,h}=o,side=Math.sign(x),front=z+d*.5;
  const ring=n===21,accent=ring?c:0xffb15e;
  b.box(x,h*.5,z,w,h,d,iron);
  b.box(x,h*.51,front+.08,w*.86,h*.88,.24,black);
  b.box(x,h-.27,z,w+.12,.54,d+.14,steel);
  for(const e of [-1,1]){
    const col=x+e*(w*.5-.54);
    b.box(col,h*.48,front+.32,1.08,h*.96,.94,steel,0,0,0,.56);
    b.box(col,h*.13,front+.64,1.53,h*.26,.83,black,0,0,0,.68);
    if(!low)b.tube(col,h*.55,front+.89,.14,h*.58,hazard,10);
  }
  if(ring){
    const cy=h*.61,rad=w*.29;
    haloFace(b,x,cy,front+.43,rad,c,low);
    for(const e of [-1,1]){
      b.beam(x+e*rad,cy,front+.32,x+e*w*.24,h*.06,front+.32,.71,iron);
      b.box(x+e*w*.248,h*.18,front+.74,.25,h*.18,.24,steel);
    }
    l.add(x,cy,front+1,c,rad*2.2,3.4);
  }else{
    for(let i=0;i<5;i++){
      const y=h*(.19+i*.14);
      b.box(x,y,front+.26,w*.71,h*.117,.48,i%2?iron:0x4b4d50);
      // Each leaf is braced from its foot in the middle to its upper corner, seated in a plate at both ends.
      for(const e of [-1,1]){
        const a=x+e*w*.055,q=x+e*w*.315,s=h*.043;
        b.beam(a,y-s,front+.60,q,y+s,front+.60,.20,steel);
        if(!low){b.box(a,y-s,front+.60,1.05,.80,.24,black);b.box(q,y+s,front+.60,1.05,.80,.24,i===3?pale:hazard);}
      }
    }
    b.box(x,h*.89,front+.48,w*.82,.74,1.22,black);
    for(const e of [-1,1]){
      const sx=x+w*.29*e;
      b.box(sx,h*.88,front+1.12,1.8,.29,.16,accent,18);
      l.add(sx,h*.88,front+1.28,accent,3.5,1.7);
    }
  }
  const inside=x-side*w*.5;
  for(let i=0;i<6;i++){
    const dz=z+d*(i-2.5)/6;
    b.box(inside-side*.08,h*.49,dz,.29,h*.88,d*.128,i%2?black:iron);
    b.box(inside-side*.34,h*.71,dz,.32,.57,d*.083,i%3?steel:accent,i%3?0:6);
    if(!low)b.beam(inside-side*.29,h*.25,dz-d*.049,inside-side*.29,h*.66,dz+d*.049,.24,steel);
  }
}
function haloFace(b,x,y,z,r,c,low){
  const count=low?12:24;
  for(let i=0;i<count;i++){
    const a=i*2*PI/count,beta=(i+.965)*2*PI/count;
    const edge=(radius,dz,size,tint,brightness=0)=>b.beam(
      x+radius*Math.cos(a),y+radius*Math.sin(a),z+dz,
      x+radius*Math.cos(beta),y+radius*Math.sin(beta),z+dz,size,tint,brightness);
    edge(r,0,.73,i%3?iron:steel);
    if(i%3!==2)edge(r*.81,.2,.17,c,9);
    if(!low)edge(r*.54,0,.41,steel);
  }
}
export function buildCoast(root,env,plan,b,l,low,rng,kit){
  const n=plan.episode,c=light[n-19][9],odd=n%2?1:-1;
  for(const o of plan.blocks){
    if(o.id.startsWith('tuning-')||o.id.endsWith('-lock')){screenFace(b,l,o,n,c,low);continue;}
    b.box(o.x,o.h/2-1,o.z,o.w,o.h+2,o.d,iron);
    b.box(o.x,o.h,o.z,o.w+1,1.1,o.d+1,steel);
    if(o.id.startsWith('rail-')){
      const y=o.h+.57;
      for(const s of [-1,1]){
        const x=o.x+s*7.36;
        b.box(x,y,o.z,.36,.06,16.2,hazard);
        for(let j=-3;j<=3;j++)b.box(x-s*.48,y,o.z+2*j,1.22,.08,.32,steel);
        b.box(x,y+.22,o.z+8.84,.52,.54,1.52,c,3.5);
        l.add(x,y+.3,o.z+8.91,c,3.6,1.55);
      }
    }
    if(dressed(n,o))continue;
    const front=o.z+o.d*.5;
    for(const side of [-1,1]){
      const col=o.x+side*o.w*.39;
      b.box(col,o.h*.46,front,.062*o.w,o.h*.92,1.05,black,0,0,0,.64);
      b.beam(col,o.h*.63,front+.36,o.x+side*o.w*.16,o.h-.2,front+.36,.46,steel);
      if(!low)b.tube(o.x+side*o.w*.34,o.h*.43,front+.32,.21,o.h*.86,hazard,6);
    }
    b.box(o.x,o.h*.51,front+.15,o.w*.59,o.h*.67,.47,black);
    b.box(o.x,o.h*.86,front+.32,o.w*.72,.74,1.44,iron);
    b.box(o.x,o.h*.81,front+.45,o.w*.52,.19,.16,0xffcb92,1.86);
    if(!low)for(let k=0;k<7;k++)
      b.box(o.x,o.h*(.207+k*.083),front+.46,o.w*.56,.045*o.h,.35,iron,.29);
  }
  for(const e of [-1,1]){
    for(const z of [-73,3,69])kit.add('floodlight_mast',e*78,0,z,{ry:-e*PI/2});
    for(let i=0;i<3;i++)kit.add('container_40',e*(62+i*5),0,72,{ry:e*PI/2});
  }
  if(n===19){
    for(const x of [-93,93])tower(b,x,-12,68,c,low,l);
    for(const z of [-33,32])for(const s of [-1,1]){
      // The shore end: over a saddle, down into the dead-man, and along a trench to the junction that has to be held.
      const x=41*s;
      b.line(93*s,45,z*.25,x,3.75,z,.8,6,black,low?9:22);
      b.line(93*s,42,z*.25,x,4.35,z,.18,6,c,low?9:22);
      b.box(x+s*.8,.75,z,5,1.5,3.6,iron,0,0,0,.86);b.box(x+s*.8,1.56,z,3.7,.16,3.1,steel);
      for(const e of [-1,1]){b.beam(x+s*2,1.5,z+e*1.05,x,3.3,z+e*.62,.36,steel);b.beam(x-s*1,1.5,z+e*1.05,x,3.3,z+e*.62,.36,steel);}
      b.box(x,3.3,z,1.2,.5,1.9,hazard);b.box(x,4.2,z,.5,.24,1.3,steel);for(const e of [-1,1])b.box(x,3.8,z+e*.56,.5,.9,.16,steel);
      b.line(x,3.75,z,x-s*2.1,1,z,.8,-.24,black,low?2:5);
      b.box(x-s*2.3,.55,z,1.5,1.1,1.9,black);b.box(x-s*3.09,.62,z,.1,.4,.9,c,3);l.add(x-s*3.3,.7,z,c,2.6,1.6);
      b.face(38*s-s*1.2,.036,z,3.4,0,0,0,0,-1.1,black);
      for(let k=0;k<5;k++)b.face(38*s-s*1.2+(k-2)*.66,.044,z,.5,0,0,0,0,-.96,k%2?hazard:steel);
    }
    portal(b,l,0,-92,48,30,c,low);
  }else if(n===20){
    for(const e of [-1,1]){
      tower(b,e*134,-107,86,c,low,l);
      for(let i=0;i<3;i++){
        const x=e*(59+i*11);
        // Cast mooring plinth with a recessed lamp and sacrificial rub rails.
        b.box(x,.72,-114,4,1.44,9,iron,0,0,0,.91);
        b.box(x,1.66,-114,3.52,1.03,8.61,black,0,0,0,.84);
        b.box(x,2.14,-114,3.25,.19,8.39,steel);
        b.box(x,2.42,-116,2.88,.54,1.94,iron,0,0,0,.83);
        for(const dir of [-1,1]){
          b.box(x,2.5,-116+dir*.96,2.1,.19,.06,c,51);
          l.add(x,2.5,-116+dir*1.12,c,3.2,1.8);
          b.box(x+dir*1.99,1.07,-115.14,.14,.54,.75,black);
          b.box(x+dir*2.072,1.07,-115.14,.047,.21,.48,0xffb863,3.9);
          l.add(x+dir*2.13,1.08,-115.14,0xff9639,2.8,1.78);
          b.box(x+dir*1.43,2.33,-113,.17,.26,4.85,hazard);
          if(!low)for(let j=-2;j<=2;j++){
            b.box(x+dir*1.88,.75,-114+j*1.69,.22,1.22,.89,black);
            b.box(x+dir*1.98,1.12,-114+j*1.69,.048,.17,.63,j%2?hazard:pale);
          }
        }
        if(!low)for(const dz of [-1,1]){
          b.tube(x,2.47,-113+dz, .42,.49,black,16);
          b.tube(x,2.68,-113+dz, .59,.14,steel,16);
        }
      }
    }
  }else if(n===21){
    for(const side of [-1,1])tuningRing(b,side*69,42,-72,28,c,low);
    tuningRing(b,0,56,-103,55,c,low);
  }else if(n===22){
    for(let z=-96;z<=94;z+=36)portal(b,l,0,z,126,56,c,low);
    // Aisles of sealed archive drawers. Open individual bays interrupt the light strips.
    for(const e of [-1,1]){
      for(let j=0;j<7;j++){
        const z=78-j*26;
        b.box(e*56,26,z,7,54,20,black);
        for(let k=0;k<8;k++){
          const y=4.2+k*6.5;
          b.box(e*52.4,y,z,1.2,5.9,19,(j+k)%3===0?steel:iron);
          b.box(e*51.72,y+1.9,z+5,.26,.46,6,(j+k)%5===0?hazard:c,1.95);
          if(!low)b.box(e*51.62,y-.75,z,.53,.54,7,black);
        }
      }
    }
    // Archive service wells fit between the transverse trusses. Each
    // panel is part of both the draw mesh and the offline solid survey.
    for(const side of [-1,1])b.box(41*side,58,-3,46,2,199,iron);
    for(const [a,z] of [[-102.5,-90],[-66,-54],[-30,96.5]])
      b.box(0,58,(a+z)*.5,36,2,z-a,iron);
    for(const z of [-78,-42]){
      for(const side of [-1,1]){
        b.box(18.52*side,58,z,1.05,3,24,steel);
        b.box(18.07*side,59.55,z,.21,.14,22,c,3.7);
        b.box(0,58,z+12.56*side,36,3,1.12,black);
        b.box(0,59.55,z+12.13*side,34,.13,.22,c,3.7);
        for(let i=0;i<5;i++){
          const x=side*(20.5+i*1.76);
          for(const direction of [-1,1])
            b.beam(x,59.12,z+direction*3.56,x-side*1.48,59.12,z,.19,hazard,.4);
        }
        if(!low)for(let i=-2;i<=2;i++){
          b.box(18.34*side,55.28,z+i*4.3,.74,3.56,1.13,black);
          b.box(18.05*side,55.28,z+i*4.3,.28,2.4,.47,c,1.8);
        }
      }
    }
    // The strips stop short of every crosshead.
    for(const x of [-52,-22,22,52])for(let k=0;k<6;k++){const a=-96+36*k+4.4,d=k<5?a+27.2:95;b.box(x,56.7,(a+d)/2,1,.45,d-a,c,2.6);}
    for(let i=0;i<10;i++)b.box(-45+i*10,18,-105,9,42,5,black);
  }else if(n===23||n===24){
    for(const e of [-1,1])mooredHull(b,l,e*98,e*33,12+(n-23)*10,c,low);
    portal(b,l,0,-72,n===23?103:50,n===23?42:34,c,low);
    if(n===24)portal(b,l,0,15,91,43,c,low);
  }else if(n===25||n===26){
    tower(b,0,-116,n===25?166:120,c,low,l);
    if(n===25)for(const e of [-1,1]){
      // Curved elevator track hung above the free span between two service gantries.
      for(let i=0;i<10;i++){
        const z=64-i*16,y=34+i*i*.79;
        b.beam(e*13,y,z,e*13,34+(i+1)*(i+1)*.79,z-16,3.6,steel);
        b.beam(e*13,y-1.9,z,e*13,32.1+(i+1)*(i+1)*.79,z-16,.49,c,3.2);
        if(e===1)b.box(0,y+.5,z,28,.7,2.1,black);
        if(i%3===0)b.beam(e*13,y,z,e*49,2,z-7,2.3,iron);
      }
    }
    for(const x of [-26,26]){
      b.tube(x,108,-102,1.42,220,steel,8);
      b.tube(x,108,-100,.32,220,c,8,2.8);
    }
    portal(b,l,0,-71,106,61,c,low);
    if(n===26)tuningRing(b,0,72,-108,43,c,low);
  }else if(n===27){
    for(const [z,w] of [[-72,98],[-7,108],[61,103]])inspectionGate(b,l,z,w,c,low);
    for(const side of [-1,1]){
      b.line(side*49,41,-72,side*51,41,61,.9,17,black,22);
      for(let i=0;i<9;i++){
        const x=side*23,z=54-i*14;
        b.beam(x,42,z,x,42,z-14,2.5,iron);
        b.beam(x,42,z,-x*.05,58,z,1.8,steel);
        b.box(x,40.57,z-7,1.42,.46,6.94,steel);
        b.box(x,40.28,z-7,.81,.21,3.76,c,2.18);
        if(i%2===0){
          const len=10+3*(i%3);
          b.box(x,41-len/2,z,1.6,len,3.9,black);
          scanHead(b,l,x,41-len,z,c,low);
        }
      }
    }
  }else if(n===28){
    for(let i=0;i<4;i++)mooredHull(b,l,(i%2?1:-1)*(93+Math.floor(i/2)*22),i*33-52,14+i*5,c,low);
    for(let i=0;i<3;i++)tuningRing(b,0,44,-187-i*16,43-i*7,c,low);
  }else if(n===29){
    for(let i=0;i<3;i++)tuningRing(b,0,53,-91-i*12,47-i*13,c,low);
    for(const e of [-1,1])tower(b,e*94,-46,101,c,low,l);
    b.tube(0,47,-122,7,110,black,12);
  }else{
    mooredHull(b,l,-92,-51,17,c,low);mooredHull(b,l,93,-25,12,c,low);
    // Shelter on the last pier. The open end frames the dawn and the ticket office.
    for(let j=0;j<6;j++){
      const z=69-j*13;
      for(const e of [-1,1]){
        b.box(e*18,8,z,1.1,16,1.1,steel);
        b.beam(e*18,11,z,e*11,16,z,1.2,black);
        b.box(e*16,15.3,z,1,.24,11,c,2.4);
        if(j%2===0)b.box(e*16,1,z,3,2,6.4,iron);
      }
      b.box(0,16,z,39,1,1.8,iron);
      if(j<5)for(const e of [-1,1])b.box(e*13,16.7,z-6.5,14,.43,13,steel);
    }
    for(const e of [-1,1])for(let i=0;i<6;i++){
      b.box(14*e,1,-8-i*16,.8,2,.8,iron);
      b.box(14*e,2,-8-i*16,.87,.3,.87,c,3);
    }
    portal(b,l,0,-67,47,35,c,low);
  }
  if(n!==20){
    const signZ=-84;
    berthSign(b,l,signZ,c,low);
    stencil(root,n===30?'03 : 16　　/　　K – 17':n===29?'MANIFEST　/　0099':'BERTH　　'+n+'　　／　　K – 17',0,14,signZ+.54,27,2.1,{plate:null,tone:'#ffe3bb',glow:2.2});
  }
  // Actual hoist lamps rather than emissive particles on the objective.
  const moving=new T.Group();root.add(moving);
  const beacons=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial({color:c}),6);
  beacons.frustumCulled=false;moving.add(beacons);
  const m=new T.Matrix4(),lamp=new T.Vector3(1.2,6,.8);
  const oracle=n===21&&typeof window!=='undefined'?ephemeris(root,low):null;
  const leviathan=n===20&&typeof window!=='undefined'?buildLeviathan(root,low,env.uniforms?.bulk?.value):null;
  return (r,t)=>{
    oracle?.(r,t);leviathan?.(r);
    for(let i=0;i<6;i++){
      const a=i*PI/3+t*.23*odd;
      if(n===29||n===21)beacons.setMatrixAt(i,m.makeRotationZ(a).scale(lamp).setPosition(31*Math.cos(a),52+31*Math.sin(a),-90));
      else beacons.setMatrixAt(i,m.makeScale(.64,1.4,1.1).setPosition((i%2?1:-1)*78,14+Math.sin(t*.6+i)*1.8,[-73,3,69][i>>1]));
    }
    beacons.instanceMatrix.needsUpdate=true;
  };
}

