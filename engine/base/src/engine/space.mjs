import {reliefEntry,reliefHeight} from '../content/campaign/relief.mjs';

// Displacement samples are transient and restart at rest when a checkpoint is loaded.
export const freshTravel=(x=0,y=0,z=0)=>({tickOrigin:{x,y,z},travelVelocity:{x:0,y:0,z:0}});
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const ease=(rate,dt)=>1-Math.exp(-rate*dt);
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const bearing=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
export const horizontal=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
export const center=a=>({x:a.x,y:a.y+a.center,z:a.z});
export const unit=(x,y,z)=>{const n=Math.hypot(x,y,z)||1;return {x:x/n,y:y/n,z:z/n};};
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function seeded(seed){
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  Object.defineProperty(next,'state',{get:()=>seed>>>0});
  return next;
}

export function boxEntry(a,b,box,pad=0){
  let near=0,far=1;
  const bottom=box.bottom??0;
  const widths=[box.w/2+pad,(box.h-bottom)/2+pad,box.d/2+pad];
  const origin=[box.x,(box.h+bottom)/2,box.z];
  for(const [i,key] of ['x','y','z'].entries()){
    const delta=b[key]-a[key], start=a[key]-origin[i], width=widths[i];
    if(Math.abs(delta)<.00001){if(Math.abs(start)>width)return Infinity;continue;}
    let lo=(-width-start)/delta,hi=(width-start)/delta;
    if(lo>hi)[lo,hi]=[hi,lo];
    near=Math.max(near,lo);far=Math.min(far,hi);
    if(near>far)return Infinity;
  }
  return near;
}
export function wallEntry(a,b,stage){
  let hit=reliefEntry(a,b,stage.relief);
  const left=Math.min(a.x,b.x),right=Math.max(a.x,b.x),north=Math.min(a.z,b.z),south=Math.max(a.z,b.z),low=Math.min(a.y,b.y),high=Math.max(a.y,b.y);
  for(const box of stage.blocks){
    if(box.z+box.d/2<north||box.z-box.d/2>south||box.x+box.w/2<left||box.x-box.w/2>right||box.h<low||(box.bottom??0)>high)continue;
    hit=Math.min(hit,boxEntry(a,b,box));
  }
  return hit;
}
export function sphereEntry(a,b,p,r){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,ox=a.x-p.x,oy=a.y-p.y,oz=a.z-p.z;
  const d=dx*dx+dy*dy+dz*dz;if(d<.000001)return Infinity;
  const c=ox*ox+oy*oy+oz*oz-r*r;if(c<=0)return 0;
  const h=ox*dx+oy*dy+oz*dz,disc=h*h-d*c;
  if(disc<0)return Infinity;
  const t=(-h-Math.sqrt(disc))/d;return t>=0&&t<=1?t:Infinity;
}
export function insideGroundZone(x,z,polygon){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}
export function terrainHeight(body,stage){
  let floor=reliefHeight(stage.relief,body.x,body.z);
  for(const box of stage.blocks){
      // The landing footprint and ceiling footprint meet at the same deck edge.
      // A descending foot inside that rim is supported before the underside tests run.
      if(body.y>=box.h-.3 && Math.abs(body.x-box.x)<box.w/2+body.radius*.64 &&
         Math.abs(body.z-box.z)<box.d/2+body.radius*.64)floor=Math.max(floor,box.h);
  }
  return floor;
}
// A body's y is at its feet. Suspended decks have a solid underside and a standable top.
export function flightCeiling(body,stage){
  let limit=stage.limits.ceiling;
  const head=2*(body.center??body.radius),pad=body.radius*.64;
  for(const box of stage.overhangs??stage.blocks){
    if(box.bottom==null||body.y>=box.h-.3)continue;
    if(Math.abs(body.x-box.x)<box.w/2+pad&&Math.abs(body.z-box.z)<box.d/2+pad)limit=Math.min(limit,box.bottom-head);
  }
  return Math.max(0,limit);
}
export function moveBody(body,vx,vz,dt,stage){
  const radius=body.radius*.64;
  const canOccupy=(x,z)=>!stage.blocks.some(b=>body.y<b.h-.25&&(b.bottom==null||body.y+2*(body.center??body.radius)>b.bottom+.01)&&Math.abs(x-b.x)<b.w/2+radius&&Math.abs(z-b.z)<b.d/2+radius);
  const x=clamp(body.x+vx*dt,-stage.limits.x+radius,stage.limits.x-radius);
  const z=clamp(body.z+vz*dt,-stage.limits.z+radius,stage.limits.z-radius);
  if(canOccupy(x,body.z))body.x=x;
  if(canOccupy(body.x,z))body.z=z;
}
// Resolve a hull contact on the horizontal plane only while the 3D bounds overlap.
// If a wall absorbs the shove, the remaining distance goes to the other body.
export function separateHulls(actor,foe,stage){
  const r=actor.radius+foe.radius,dy=actor.y+actor.center-foe.y-foe.center;
  if(Math.abs(dy)>=r)return;
  const dx=actor.x-foe.x,dz=actor.z-foe.z,len=Math.hypot(dx,dz),gap=Math.sqrt(r*r-dy*dy)-len;
  if(gap<=0)return;
  const nx=len>.01?dx/len:Math.sin(foe.yaw),nz=len>.01?dz/len:-Math.cos(foe.yaw);
  const amount=foe.spec.boss||foe.pattern?gap:gap*.52,x=actor.x,z=actor.z;
  moveBody(actor,nx*amount,nz*amount,1,stage);
  const rest=gap-(actor.x-x)*nx-(actor.z-z)*nz;
  if(rest>.001&&!foe.pattern)moveBody(foe,-nx*rest,-nz*rest,1,stage);
}
export const at=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
