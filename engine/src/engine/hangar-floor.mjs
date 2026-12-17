import {frameOrder} from '../content/frames.mjs';

export const berths=frameOrder.map((id,index)=>{
  const side=index%2?1:-1,z=-3-11*Math.floor(index/2);
  return {id,index,side,x:side*8.15,z,deskX:side*4.65,deskZ:z+1.35};
});
export const offices=[
  {id:'reception',deskX:-2.18,deskZ:6.75},
  {id:'dispatch',deskX:0,deskZ:-53.5},
];
export const stations=[...offices,...berths];
export const newWalk=()=>({x:0,z:5.15,yaw:0,pitch:0});
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export function nearbyStation(x,z){
  let best=null,range=3.10;
  for(const station of stations){
    const d=Math.hypot(station.deskX-x,station.deskZ-z);
    if(d<range){range=d;best=station;}
  }
  return best;
}

// The broad central aisle and the paths along the walls link around both ends of each cradle.
export function walkFloor(p,side,forward,facing,dt){
  const mag=Math.hypot(side,forward);
  if(!mag)return;
  const distance=Math.min(.065,Math.max(0,dt))*3.75/Math.max(1,mag);
  let x=clamp(p.x+(Math.cos(facing)*side+Math.sin(facing)*forward)*distance,-13.20,13.20);
  let z=clamp(p.z+(Math.sin(facing)*side-Math.cos(facing)*forward)*distance,-55.9,7.4);
  for(const b of berths){
    const dx=x-b.x,dz=z-b.z,d=Math.hypot(dx,dz);
    if(d<3.45){x=b.x+(d?dx/d:-b.side)*3.45;z=b.z+(d?dz/d:0)*3.45;}
  }
  for(const b of stations){
    const dx=x-b.deskX,dz=z-b.deskZ,d=Math.hypot(dx,dz);
    if(d<.62){x=b.deskX+(d?dx/d:0)*.62;z=b.deskZ+(d?dz/d:1)*.62;}
  }
  p.x=x;p.z=z;
}

export function visitStation(p,station){
  p.x=station.side?station.deskX-station.side*2.15:station.deskX;
  p.z=station.side?station.z-.5:station.deskZ+1.9;
  p.yaw=station.side?Math.atan2(station.x-p.x,p.z-station.z):0;p.pitch=station.side?.12:0;
}

export const ravenHull={x:0,z:-6.55};
export const ravenStations=[
  {id:'service',name:'정비',x:-3.65,z:-1.35,yaw:.46},
  {id:'shop',name:'상점',x:-8.1,z:-4.79,yaw:.48},
  {id:'arena',name:'아레나',x:8.1,z:-4.79,yaw:-.48},
  {id:'operations',name:'미션',x:3.65,z:-1.35,yaw:-.46},
  {id:'mail',name:'메일',x:-.9,z:7.24,yaw:Math.PI},
  {id:'boarding',name:'탑승',x:2.16,z:-4.45,yaw:-.47},
  {id:'settings',name:'설정',x:8.55,z:4.45,yaw:-1.1},
];
export const snapStep=Math.PI/6;
export const ravenMoveSpeeds=[1.15,2.05];
const obstacles=[
  {...ravenHull,halfX:1.40,halfZ:.91},
  ...ravenStations.map(s=>({...s,halfX:.41,halfZ:.31})),
  {x:-9.15,z:-4.9,halfX:.43,halfZ:.45},
  {x:-3.65,z:-1.53,halfX:.52,halfZ:.45},
  {x:-9.25,z:-5.21,halfX:1.60,halfZ:.28},
  {x:8.62,z:-5.29,halfX:1.44,halfZ:.27},
  {x:3.65,z:-1.62,halfX:.54,halfZ:.49},
  {x:-2.18,z:6.75,halfX:1,halfZ:.49},
  {x:0,z:-17.77,halfX:4.53,halfZ:.35},
];
const bodyRadius=.19;
function blocked(x,z){
  return obstacles.some(o=>{
    const dx=x-o.x,dz=z-o.z,a=o.yaw??0,c=Math.cos(a),s=Math.sin(a);
    return Math.abs(c*dx-s*dz)<o.halfX+bodyRadius&&Math.abs(s*dx+c*dz)<o.halfZ+bodyRadius;
  });
}

// Substeps also cover large room-scale corrections and preserve sliding along an obstacle.
export function moveRavenFloor(p,dx,dz){
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.11));
  const x=p.x,z=p.z;
  for(let i=0;i<steps;i++){
    const nx=clamp(p.x+dx/steps,-13.2,13.2),nz=clamp(p.z+dz/steps,p.walkLimit??-56.75,7.65);
    if(!blocked(nx,p.z))p.x=nx;
    if(!blocked(p.x,nz))p.z=nz;
  }
  return Math.hypot(p.x-x,p.z-z)>.0001;
}
export function walkRavenFloor(p,side,forward,yaw,dt,fast){
  const step=clamp(dt,0,.065)*ravenMoveSpeeds[Number(!!fast)]/Math.max(1,Math.hypot(side,forward));
  return moveRavenFloor(p,(Math.cos(yaw)*side+Math.sin(yaw)*forward)*step,
    (Math.sin(yaw)*side-Math.cos(yaw)*forward)*step);
}
export function ravenApproach(station){
  return {x:station.x+1.72*Math.sin(station.yaw),z:station.z+1.72*Math.cos(station.yaw),yaw:-station.yaw};
}
export function ravenSnap(axis,ready){
  return {ready:Math.abs(axis)<.28||ready&&Math.abs(axis)<.72,
    angle:ready&&Math.abs(axis)>=.72?Math.sign(axis)*snapStep:0};
}
