import * as T from 'three';
import {cirque} from './cirque.mjs';
import {Plates,Lenses,stencil,sequence} from '../tide-surface.mjs';
import {carriage,carHeight,carAt,turnout,merge,sleeperCount} from './mission.mjs';
const {PI}=Math,coal=0x141f26,ash=0x45494a,grey=0x686b67,zinc=0x8b8a7f,ochre=0x99512e,
  rust=0x6e2a1f,oxide=0x98392a,primer=0x562522,sea=0x164343,white=0xe5dcc1,cream=0xffce79,red=0xff351a,cyan=0x5ef4ff;
export function weather(){
  return {skyLight:new T.Vector3(.712,.798,.911),waterLight:new T.Vector3(.239,.371,.46),air:new T.Vector3(.308,.386,.472),
    sunDir:new T.Vector3(-.62,.44,.65).normalize(),fog:.004336,wet:.31,frost:true,
    spot:new T.Vector3(-4,9,-75),lantern:new T.Vector3(12,4,52),portLight:new T.Vector3(1.304,.599,.264)};
}
function flange(b,x,y,z,X,Y,Z,w,color,n=0){
  b.beam(x,y,z,X,Y,Z,w*.46,color,0,w);
  for(const s of [-1,1])b.beam(x+s*.457*w,y,z,X+s*.457*w,Y,Z,w*.134,color,0,w*1.14);
  for(let j=1;j<=n;j++){
    const f=j/(n+1);
    b.box(x+(X-x)*f,y+(Y-y)*f,z+(Z-z)*f,1.318*w,1.234*w,1.353*w,primer);
  }
}
function arm(b,l,x,z,s,low){
  // Tapered cantilever chords. Keep the interior of the span open.
  const sign=x>0?1:-1,n=5,step=7.221;
  for(let j=0;j<n;j++){
    const a=z+s*step*j,u=z+s*step*(j+1);
    const top=40.2-j*7.32,bottom=-12.67+1.631*j,t=top-7.32,d=bottom+1.631;
    const w=1.02-j*.082;
    flange(b,x,top,a,x,t,u,1.89*w,oxide);
    flange(b,x,bottom,a,x,d,u,1.83*w,rust);
    b.beam(x,bottom,a,x,top,a,1.42*w,oxide,0,1.16*w);
    if(low)b.beam(x,top,a,x,d,u,w,rust);
    else flange(b,x,top,a,x,d,u,.968*w,rust,1);
    b.beam(x+sign*w,bottom,a,x+sign*w,t,u,.39*w,oxide);
    for(const y of [top,bottom])b.box(x,y,a,2.94*w,2.515*w,2.91*w,primer);
    b.box(x,-1.28,a,2.67,1.46,2.811,primer);
    b.box(x,-.16,a,2.32,.26,.851,zinc);
    if(j===1||j===4){
      b.box(x-sign*1.277,6,a,.61,.449,.378,cream,4.46);
      l.add(x-sign*1.644,6,a,cream,2.083,1.44);
    }
    if(!low)for(let k=0;k<4;k++){
      b.box(x-sign*1.46*w,top+(k%2?1:-1)*.655*w,a+(k<2?1:-1)*.717*w,.207*w,.281*w,.284*w,zinc);
    }
  }
}
function pier(b,l,o,low){
  const {x,z}=o,k=Math.sign(x);
  b.tube(x,-17,z,7.298,27,ash,low?10:22,0,5.937);
  b.tube(x,-3.1,z,6.358,1.234,coal,low?10:18);
  b.box(x,-.962,z,10.26,4.351,8.45,primer);
  for(const s of [-1,1]){
    const X=x+s*3.66;
    b.box(X,19.854,z,2.2,42.721,4.112,oxide);
    for(let i=0;i<6;i++){
      const y=i*6.854;
      b.box(X,y,z,2.52,.773,4.619,rust);
      b.beam(X,y,z+1.972,x-s*3.66,y+6.854,z+1.972,.491,rust);
      if(!low){
        b.beam(X,y,z-1.981,x-s*3.66,y+6.854,z-1.981,.464,rust);
        b.box(X+s*.95,y+3.26,z,1.014,6.71,.38,primer);
      }
    }
    b.box(X,41.344,z,1.754,1.39,1.44,coal);
    b.tube(X,42.74,z,.418,1.756,red,6,4.7);
    l.add(X,43.54,z,red,5.229,4.37,true);
    arm(b,l,x,z+s*2.38,s,low);
  }
  b.box(x,39.12,z,10.72,1.386,6.562,rust);
  const X=x-k*4.77;
  b.box(X,18.424,z,.652,38.1,2.051,coal);
  for(let j=0;j<(low?6:21);j++)b.box(X-k*.34,j*(low?6.2:1.77),z,.189,.19,2.273,zinc);
}
function portal(b,l,x,z,X,Z,low){
  for(const s of [-1,1]){
    for(const y of [38.697,41.069])b.beam(x,y,z+s*2.092,X,y,Z+s*2.092,.627,oxide);
    const n=low?8:14;
    for(let i=0;i<n;i++){
      const u=i/n,v=(i+1)/n,w=z+(Z-z)*u+s*2.094;
      b.beam(x+(X-x)*u,i%2?39:40.9,w,x+(X-x)*v,i%2?40.9:39,z+(Z-z)*v+s*2.094,.41,primer);
    }
  }
  b.beam(x,39.64,z,X,39.64,Z,2.64,rust,0,3.821);
  for(let i=0;i<6;i++){
    const u=(i+.5)/6,U=x+(X-x)*u,W=z+(Z-z)*u;
    b.box(U,38.213,W,3.395,.21,.374,white,3.64);
    l.add(U,38,W,cream,5.31,1.697);
  }
}
function track(b,low,branch){
  // One-metre sleepers. The upper line is continuous where the sidings meet.
  const n=sleeperCount,height=z=>carAt(z).y,x=z=>branch?turnout(z):merge;
  const start=branch?-28:-170,spacing=branch?1:2;
  const count=branch?111:n+17;
  const length=count*spacing;
  const divisions=low?24:51;
  for(let k=0;k<divisions;k++){
    const z=start+length*k/divisions,Z=start+length*(k+1)/divisions,a=x(z),u=x(Z),y=height(z),Y=height(Z);
    if(!branch||z>4)b.beam(a,y-1.088,z,u,Y-1.088,Z,1.67,coal,0,7.06);
    for(const i of [-1,1]){
      const d=i*2.19;
      b.beam(a+d,y,z,u+d,Y,Z,.226,grey,0,.234);
      b.beam(a+d,y+.139,z,u+d,Y+.139,Z,.113,zinc,0,.216);
      if(!branch)b.beam(a+i*3.45,y-1.173,z,u+i*3.45,Y-1.173,Z,1.735,primer,0,.413);
    }
  }
  for(let i=0;i<count;i++){
    const z=start+(i+.5)*spacing,p=carAt(z);
    if(!branch||z>6)b.box(x(z),p.y-.184,z,5.872,.287,.41,i%4?ash:ochre,0,branch?p.angle:0);
    if(i%9===3&&(!branch||z>0))b.box(x(z)-3.14,p.y+.038,z,.289,.292,.341,white,2.86);
    if(i%(branch?18:13))continue;
    const X=x(z);
    b.box(X,p.y-13.092,z,5.61,23.36,5.31,grey);
    b.box(X,p.y-2.168,z,7.619,1.179,7.153,ash);
    b.box(X,p.y-5,z,6.027,1.049,5.619,rust);
    // The shaft is cast between steel corners, tied every lift, and stands on its own pile cap.
    for(const s of [-1,1])for(const k of [-1,1]){
      b.box(X+s*2.63,p.y-13.79,z+k*2.48,.918,17.02,.936,ash);
      if(!low)b.beam(X+s*2.94,p.y-6.13,z+k*2.27,X+s*3.51,p.y-2.83,z+k*2.93,.448,oxide);
    }
    for(const y of low?[13.7]:[9.35,13.7,18.05])b.box(X,p.y-y,z,6.318,.612,6.024,oxide);
    b.box(X,p.y-22.86,z,8.35,2.32,8.04,ash);
    if(!low){
      b.box(X-2.97,p.y-14.2,z,.147,17.9,1.226,coal);
      for(let j=0;j<11;j++)b.box(X-3.09,p.y-6.4-j*1.56,z,.121,.093,.944,zinc);
    }
  }
}
function carriageMesh(root,env,n,low){
  const b=new Plates(),l=new Lenses(),motor=n===2,recovered=n===0;
  const tint=motor?oxide:recovered?sea:0x25374a;
  b.box(0,1.3,0,5.783,1.21,23.39,coal);
  b.box(0,3.62,0,6.249,4.682,23.24,tint);
  b.box(0,5.958,0,6.355,.851,23.651,grey);
  b.box(0,6.642,0,6.341,1.05,23.577,ash,0,0,0,.872);
  b.box(0,7.179,0,5.323,.294,23.714,zinc);
  for(const s of [-1,1]){
    b.box(0,4.077,s*11.72,2.985,4.35,.52,coal);
    b.box(0,4.15,s*12.018,2.52,3.8,.242,tint);
    b.box(0,4.923,s*12.17,1.66,1.658,.131,cream,1.39);
    b.box(0,1.386,s*12.13,.94,.663,.923,coal);
    b.box(0,1.426,s*12.512,1.227,.781,.235,rust);
    b.box(s*3.154,3.293,0,.131,.385,23.263,motor?cream:white);
    for(const k of [-1,1]){
      const z=7.176*k;
      b.box(s*2.288,.898,z,1.115,.861,6.173,ash);
      for(const dz of [-1.713,1.713]){
        b.box(s*2.376,.63,z+dz,.616,1.146,1.067,coal);
        b.box(s*2.813,.714,z+dz,.413,.416,.424,zinc);
        b.box(s*2.713,1.16,z+dz,.571,.312,2.031,grey);
      }
      b.box(s*2.38,3.88,k*11.76,.716,.472,.269,k<0&&motor?white:red,4.715);
      l.add(s*2.38,3.862,k*12.051,k<0&&motor?white:red,k<0&&motor?5.12:2.82,2.248);
      b.box(s*3.152,4.052,k*9.736,.21,4.518,2.186,coal);
      b.box(s*3.27,4.037,k*9.736,.122,4.318,1.934,grey);
      b.box(s*3.337,4.942,k*9.736,.085,1.329,1.181,cream,recovered?3.567:0);
      b.box(s*3.54,1.832,k*9.736,.761,.203,2.261,zinc);
      if(low)continue;
      for(let j=0;j<3;j++)b.box(s*3.52,1.55-j*.371,k*9.736,.444,.103,1.884,ash);
      for(const d of [-1,1])b.box(s*3.496,2.631,k*9.736+d*1.088,.097,3.588,.098,ochre);
    }
    for(let i=-4;i<=4;i++){
      b.box(s*3.18,4.922,i*1.848,.161,1.91,1.714,coal);
      b.box(s*3.283,4.981,i*1.848,.088,1.617,1.495,motor?ash:recovered?cream:0x69949c,motor?0:recovered?2.127:.392);
      b.box(s*3.361,5.21,i*1.848,.083,.102,1.564,coal);
      if(motor&&!low)for(let k=0;k<4;k++)b.box(s*3.361,4.36+k*.358,i*1.848,.121,.161,1.562,coal);
      if(recovered&&i%2===0)l.add(s*3.343,4.817,i*1.848,cream,1.973,1.709);
    }
    for(let k=0;k<(low?7:13);k++)b.box(s*2.291,7.314,(k+.5)*(22/(low?7:13))-11,.81,.114,.379,grey);
  }
  if(motor){
    b.box(0,4.934,-11.881,5.32,1.834,.594,coal);
    for(const s of [-1,1]){
      b.box(s*1.374,5.118,-12.243,2.291,1.214,.289,0xb2d2de,1.72);
      b.beam(s*1.14,4.347,-12.449,s*1.689,5.18,-12.441,.087,coal);
      b.box(0,7.619,5.841*s,3.313,.556,5.913,ash);
      for(let j=0;j<6;j++)b.box(0,7.96,5.841*s-1.967+j*.816,2.229,.173,.416,coal);
    }
  }
  const car=new T.Group();car.name='rail shuttle '+n;root.add(car);
  b.mesh(car,env.alloy,'coach');l.mesh(car,env);
  return t=>{
    const p=carriage(t,n);
    car.position.set(p.x,p.y,p.z);car.rotation.y=p.angle;
  };
}
function office(b,l,o,low){
  const {x,z,w,d,h}=o;
  b.box(x,h*.357-3.99,z,w-.151,h*.714+7.98,d-.129,ash);
  b.box(x,h*.831,z,w,h*.247,d,grey,-1);
  b.box(x,h*.994,z,w+.012,h*.076,d+.027,coal);
  b.box(x,h+.713,z,w*.51,1.422,d*.79,zinc);
  for(const s of [-1,1]){
    const X=x+s*(w*.5-.42),Z=z+s*(d*.5-.13);
    b.box(X,h*.438,z,.96,h*.951,d*.781,ochre);
    b.box(x,h*.49,Z,w*.97,.281,.317,white);
    b.box(x,h*.664,Z,w*.27,.204,.337,cream,3.78);
    l.add(x,h*.612,Z+s*.35,cream,4.164,1.372);
    const n=low?5:14;
    for(let i=0;i<n;i++)b.box(x,h*.466*(i+.5)/n,Z+s*.163,w*.611,h*.355/n,.241,coal);
  }
}
function signal(b,l,x,z,h=7.11){
  b.box(x,1.23,z,1.411,2.52,1.414,coal);
  b.tube(x,h*.5,z,.23,h,grey,8);
  b.box(x,h,z,1.696,3.45,.841,coal);
  b.box(x,h+1.656,z+.291,1.69,.148,1.501,ash);
  for(let i=0;i<3;i++){
    const y=h+1-i;
    b.box(x,y,z+.478,.721,.721,.149,i===2?cyan:0x334140,i===2?3.89:0);
    if(i===2)l.add(x,y,z+.66,cyan,2.91,2.88);
  }
}
export function build(root,env,plan,b,l,low,rng){
  env.water.position.y=-14.036;
  track(b,low,false);track(b,low,true);
  for(const o of plan.blocks){
    if(o.dynamic||o.id.startsWith('portal-'))continue;
    if(o.id.startsWith('tower-'))pier(b,l,o,low);
    else office(b,l,o,low);
  }
  portal(b,l,-29,33,45,31,low);portal(b,l,-29,-38,45,-49,low);
  for(const s of [-1,1]){
    // Ribs, conduits and joints carry the elevated maintenance road.
    const x=s>0?10.1:-16.13;
    b.box(x,-2.401,0,1.52,4.262,296,primer);
    b.box(x,-4.43,0,2.167,.586,296,oxide);
    b.box(x,-.144,0,.877,.247,296,grey);
    for(let i=0;i<16;i++){
      const z=-136+17.48*i;
      b.beam(x,-4.48,z,x,-.671,z+17.49,.668,rust);
      b.box(x,-1.486,z,1.94,5.24,.684,oxide);
      if(i%4===0)b.box(x,-8.63,z,3.054,15.787,4.177,grey);
      b.box(x,.107,z,.427,.186,.826,white);
    }
  }
  cirque(root,env,plan,new Plates(),low,sequence(18387));
  for(const s of [-1,1]){
    const x=s>0?64:-59;
    for(let i=0;i<6;i++){
      const z=-132+48*i;
      b.box(x,4.81,z,.522,35.26,.611,grey);
      b.box(x,20.12,z,3.374,.403,.659,coal);
      for(const d of [-1,1])b.line(x+d*1.311,20.71,z,x+d*1.311,20.71,z+48,.088,3.33,coal,low?5:11);
    }
  }
  signal(b,l,7.97,-84);
  signal(b,l,8.16,48,6.72);
  stencil(root,'152',-19.036,31.443,-36.106,10.635,5.221,{plate:'#432217',tone:'#f5e6ca',glow:1.35});
  b.box(-19,31.462,-36.539,11.03,5.729,.641,primer);
  b.beam(-27,29,-38,-13,29,-36.621,.854,rust);
  for(const x of [-23.45,-14.55]){
    b.beam(x,28.77,-36.697,x,39.124,-38-(x+29)*11/74,.311,coal);
    b.beam(x,33.94,-36.739,x,38.651,-39.55,.222,zinc);
    b.box(x,34.287,-36.535,.718,.409,.811,oxide);
    b.box(x,28.71,-36.535,.718,.409,.811,oxide);
  }
  const trains=[0,1,2].map(n=>carriageMesh(root,env,n,low));
  const line=new Plates();
  for(let i=0;i<sleeperCount;i++){
    const z=56.5-i;
    b.box(8.093,.016,z,1.288,.031,.414,coal);
    line.box(8.093,.04,z,1.026,.037,.251,cream,3.36);
  }
  const ticks=line.mesh(root,env.alloy,'signal strip');
  const marker=env.uniforms.lantern.value;
  return run=>{
    const s=run.route,t=s?.trail??0;
    for(const update of trains)update(t);
    const q=carriage(t,0);
    marker.set(q.x-3.824,q.y+5.846,q.z);
    ticks.visible=s?.step?.kind==='escort';
    if(ticks.visible)ticks.geometry.setDrawRange(0,36*Math.min(sleeperCount,Math.ceil(57-q.z)));
  };
}
