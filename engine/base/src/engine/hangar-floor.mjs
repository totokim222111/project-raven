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
