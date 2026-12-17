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
function rampCoordinates(p,r){
  const x=p.x-r.a.x,z=p.z-r.a.z;
  const along=x*r.dx+z*r.dz;
  return {x:x*r.dz-z*r.dx,z:along-r.length/2,y:p.y-(r.a.height+along*r.grade)};
}
function diskEntry(a,b,d){
  const dx=b.x-a.x,dz=b.z-a.z,x=a.x-d.x,z=a.z-d.z;
  const span=dx*dx+dz*dz,offset=x*x+z*z-d.radius*d.radius,dot=dx*x+dz*z;
  const disc=dot*dot-span*offset;
  if(disc<0||span===0&&offset>0)return Infinity;
  const near=span===0?0:Math.max(0,(-dot-Math.sqrt(disc))/span);
  const far=span===0?1:Math.min(1,(-dot+Math.sqrt(disc))/span);
  const low=d.height-d.depth,dy=b.y-a.y;
  if(!dy)return a.y>=low&&a.y<=d.height&&near<=far?near:Infinity;
  const y1=(low-a.y)/dy,y2=(d.height-a.y)/dy;
  const start=Math.max(near,Math.min(y1,y2));
  return start<=Math.min(far,Math.max(y1,y2))?start:Infinity;
}
// COLLIDE-1: physics colliders. stage.blocks keeps the authored axis-aligned boxes (renderers read
// those). stage.solids adds yawed boxes, vertical cylinders and tapered prisms that only physics reads.
// A block with physics:false stays drawn but no longer collides. Both lists are indexed on a 24 m XZ grid.
const CELL=24,GRID_PAD=4;
const indexes=new WeakMap();
let stamp=1;
// COLLIDE-5: two more shapes, physics only.
//  tilt  a box turned on all three axes (three.js Euler XYZ rx, ry, rz; sizes sx, sy, sz; centre x, y, z): vault
//        plates, leaning ribs, sloped roof panels.
//  shell a cone or cylinder shell around a vertical axis at (x, z): mid-surface radius r0 at `bottom`, r1 at `h`,
//        normal thickness t. Both faces block; the space inside (under a roof, inside a drum) stays open.
// A tilted top or a cone face up to MAX_STAND_SLOPE holds a body; a steeper one slides it downhill (6 m/s shove, as a
// narrow top does) and cannot be walked up (no 2 m step onto it).
export const MAX_STAND_SLOPE=35;
const STAND_COS=Math.cos(MAX_STAND_SLOPE*Math.PI/180);
function tiltRecord(s){
  const a=Math.cos(s.rx??0),b=Math.sin(s.rx??0),c=Math.cos(s.ry??0),d=Math.sin(s.ry??0),e=Math.cos(s.rz??0),f=Math.sin(s.rz??0);
  const ae=a*e,af=a*f,be=b*e,bf=b*f;
  // Columns of the three.js XYZ rotation matrix: the world directions of the local x, y and z axes.
  const ax=[c*e,-c*f,d],ay=[af+be*d,ae-bf*d,-b*c],az=[bf-ae*d,be+af*d,a*c],ext=[s.sx/2,s.sy/2,s.sz/2];
  const hm=[0,1,2].map(i=>Math.hypot(ax[i],az[i]));
  const fx=ext.reduce((n,v,i)=>n+Math.abs(ax[i])*v,0),fy=ext.reduce((n,v,i)=>n+Math.abs(ay[i])*v,0),fz=ext.reduce((n,v,i)=>n+Math.abs(az[i])*v,0);
  // A face is wide enough to stand on when both of its sides reach 2 m (the narrow-top rule of the other shapes).
  const wide=[0,1,2].map(i=>2*Math.min(...ext.filter((_,j)=>j!==i))>=2);
  return {source:s,legacy:false,shape:'tilt',form:1,x:s.x,y:s.y,z:s.z,ax,ay,az,e:ext,hm,wide,hx:fx,hz:fz,r:0,c:1,s:0,yaw:0,
    bottom:s.y-fy,h:s.y+fy,taper:1,hasBottom:true,standFlag:s.standable,standable:false,minX:s.x-fx,maxX:s.x+fx,minZ:s.z-fz,maxZ:s.z+fz,q:0};
}
function shellRecord(s){
  const bottom=s.bottom??0,k=(s.r1-s.r0)/Math.max(.01,s.h-bottom),ht=s.t/2*Math.hypot(1,k);
  const rMax=Math.max(s.r0,s.r1)+ht,rMin=Math.max(0,Math.min(s.r0,s.r1)-ht);
  return {source:s,legacy:false,shape:'shell',form:2,x:s.x,z:s.z,r0:s.r0,r1:s.r1,k,ht,rMax,rMin,hx:rMax,hz:rMax,r:rMax,c:1,s:0,yaw:0,
    bottom,h:s.h,taper:1,hasBottom:true,standFlag:s.standable,standable:false,minX:s.x-rMax,maxX:s.x+rMax,minZ:s.z-rMax,maxZ:s.z+rMax,q:0};
}
// Convex hull of the actual two end profiles of a poured wall, tapered
// pier or polygonal conduit. All planes are relative to the centre. The
// same planes give a vertical support column and a continuous ray entry.
function loftRecord(s){
  const r=tiltRecord(s),[count,lower,upper,shearX,shearZ]=s.profile;
  const n=count||4,points=[],planes=[];
  let hx=0,hy=0,hz=0;
  const dot=(a,x,y,z)=>a[0]*x+a[1]*y+a[2]*z;
  for(let layer=0;layer<2;layer++){
    const size=layer?upper:lower,side=layer-.5;
    for(let k=0;k<n;k++){
      const angle=2*Math.PI*k/n;
      const x=side*shearX+(count?Math.sin(angle):k===1||k===2?1:-1)*size;
      const y=side*s.sy;
      const z=side*shearZ+(count?Math.cos(angle)*size*s.sz/s.sx:(k<2?1:-1)*s.sz*.5);
      const a=dot(r.ax,x,y,z),b=dot(r.ay,x,y,z),c=dot(r.az,x,y,z);
      points.push([a,b,c]);
      hx=Math.max(hx,Math.abs(a));hy=Math.max(hy,Math.abs(b));hz=Math.max(hz,Math.abs(c));
    }
  }
  function face(i,j,k,wide){
    const a=points[i],b=points[j],c=points[k];
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
    let nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    const scale=(dot(a,nx,ny,nz)<0?-1:1)/Math.max(1e-14,Math.hypot(nx,ny,nz));
    nx*=scale;ny*=scale;nz*=scale;
    planes.push({nx,ny,nz,d:dot(a,nx,ny,nz),hm:Math.hypot(nx,nz),wide});
  }
  face(0,1,2,Math.min(lower*2,s.sz)>=2);
  face(n,n+1,n+2,Math.min(upper*2,s.sz)>=2);
  for(let i=0;i<n;i++)face(i,(i+1)%n,n+i,
    Math.min(s.sy,count?Math.min(s.sx,s.sz):i%2===0?s.sx:s.sz)>=2);
  return {...r,shape:'loft',form:3,planes,points,hx,hz,bottom:r.y-hy,h:r.y+hy,
    minX:r.x-hx,maxX:r.x+hx,minZ:r.z-hz,maxZ:r.z+hz};
}
function loftColumn(r,x,z,rho,out){
  let lo=r.bottom-r.y,hi=r.h-r.y,face=null;
  for(let i=0;i<r.planes.length;i++){
    const p=r.planes[i],v=p.d+rho*p.hm-p.nx*x-p.nz*z;
    if(Math.abs(p.ny)<1e-9){if(v< -1e-8)return false;continue;}
    const y=v/p.ny;
    if(p.ny>0){
      if(y<=hi+1e-8){hi=y;face=p;}
    }else if(y>lo)lo=y;
    if(lo>hi+1e-8)return false;
  }
  // Expanding a footprint cannot raise the highest point of a solid.
  out.hi=Math.min(r.h,r.y+hi);out.lo=Math.max(r.bottom,r.y+lo);
  out.nx=face?.nx??0;out.ny=face?.ny??1;out.nz=face?.nz??0;
  out.wide=face?.wide??r.hx>=1;
  return true;
}
function loftEntry(a,b,r,pad,padY){
  const ox=a.x-r.x,oy=a.y-r.y,oz=a.z-r.z;
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  let lo=0,hi=1;
  for(let i=0;i<r.planes.length;i++){
    const p=r.planes[i];
    const to=p.d+p.hm*pad+Math.abs(p.ny)*padY-p.nx*ox-p.ny*oy-p.nz*oz;
    const dir=p.nx*dx+p.ny*dy+p.nz*dz;
    if(Math.abs(dir)<1e-10){if(to< -1e-8)return Infinity;continue;}
    const t=to/dir;
    if(dir>0){if(t<hi)hi=t;}else if(t>lo)lo=t;
    if(lo>hi)return Infinity;
  }
  return lo;
}
function record(s,legacy){
  if(!legacy&&s.profile&&s.shape==='tilt')return loftRecord(s);
  if(!legacy&&s.shape==='tilt')return tiltRecord(s);
  if(!legacy&&s.shape==='shell')return shellRecord(s);
  const shape=legacy?'box':s.shape??'box',yaw=legacy?0:s.yaw??0,c=Math.cos(yaw),sn=Math.sin(yaw);
  const bottom=s.bottom??0,h=s.h,taper=shape==='prism'?s.taper??1:1;
  const hx=shape==='cyl'?s.r:s.w/2,hz=shape==='cyl'?s.r:s.d/2;
  const ex=Math.abs(c)*hx+Math.abs(sn)*hz,ez=Math.abs(sn)*hx+Math.abs(c)*hz;
  const top=Math.min(hx,hz)*taper*2;
  return {source:s,legacy,shape,x:s.x,z:s.z,hx,hz,r:s.r??0,c,s:sn,yaw,bottom,h,taper,hasBottom:legacy?s.bottom!=null:bottom!==0,
    standable:legacy?true:s.standable??(top>=2),minX:s.x-ex,maxX:s.x+ex,minZ:s.z-ez,maxZ:s.z+ez,q:0};
}
// Authored blocks that move in place every frame (sliding shutters) carry dynamic:true; they stay out
// of the grid and are read live on every query.
function refresh(r){
  const s=r.source;
  r.x=s.x;r.z=s.z;r.hx=s.w/2;r.hz=s.d/2;r.h=s.h;r.bottom=s.bottom??0;r.hasBottom=s.bottom!=null;
  r.minX=s.x-r.hx;r.maxX=s.x+r.hx;r.minZ=s.z-r.hz;r.maxZ=s.z+r.hz;
}
function buildGrid(list,legacy){
  const grid=new Map(),records=[],dynamic=[];let forms=0;
  for(const s of list){
    if(!s||s.physics===false)continue;
    const r=record(s,legacy);records.push(r);if(r.form)forms++;
    if(legacy&&s.dynamic){dynamic.push(r);continue;}
    const i0=Math.floor((r.minX-GRID_PAD)/CELL),i1=Math.floor((r.maxX+GRID_PAD)/CELL);
    const k0=Math.floor((r.minZ-GRID_PAD)/CELL),k1=Math.floor((r.maxZ+GRID_PAD)/CELL);
    for(let i=i0;i<=i1;i++)for(let k=k0;k<=k1;k++){
      // COLLIDE-5: a shell only joins the cells its ring reaches (the open middle of a dome stays empty).
      if(r.form===2){
        const x0=i*CELL-GRID_PAD,x1=(i+1)*CELL+GRID_PAD,z0=k*CELL-GRID_PAD,z1=(k+1)*CELL+GRID_PAD;
        const near=Math.hypot(Math.max(0,x0-r.x,r.x-x1),Math.max(0,z0-r.z,r.z-z1));
        const far=Math.hypot(Math.max(Math.abs(x0-r.x),Math.abs(x1-r.x)),Math.max(Math.abs(z0-r.z),Math.abs(z1-r.z)));
        if(far<r.rMin||near>r.rMax)continue;
      }
      const key=(i+32768)*65536+k+32768;
      let cell=grid.get(key);if(!cell)grid.set(key,cell=[]);cell.push(r);
    }
  }
  return {grid,records,dynamic,forms};
}
// COLLIDE-2: the version lives with the list itself, so shallow copies of a stage ({...stage}) that share
// the same blocks array also share one index (no rebuild thrash between copies).
const versions=new WeakMap();
function indexOf(list,legacy){
  if(!list?.length)return null;
  const version=versions.get(list)??0;
  let entry=indexes.get(list);
  if(!entry||entry.length!==list.length||entry.version!==version){
    entry={length:list.length,version,...buildGrid(list,legacy)};indexes.set(list,entry);
  }
  return entry;
}

// Translating assemblies keep their own local grid. A moving vessel does
// not invalidate any of the static harbour indices. A single translated
// record is kept per part and per voyage, never on a shared stage template.
// A turning car is tested as a rigid assembly. Transform its local
// support planes on demand. The camera never inherits this rotation.
function articulated(group,r){
  const d=group.offset,m=d.axes;
  let cache=group.cache.get(r);
  if(!cache){
    const part=r.form?r:tiltRecord({x:r.x,y:(r.h+r.bottom)*.5,z:r.z,
      sx:2*r.hx,sy:r.h-r.bottom,sz:2*r.hz,ry:r.yaw,standable:r.source.standable});
    const moved={...part,source:r.source,ax:[0,0,0],ay:[0,0,0],az:[0,0,0],hm:[0,0,0],
      points:part.points?.map(()=>[0,0,0]),planes:part.planes?.map(p=>({...p}))};
    cache={part,moved,revision:-1};group.cache.set(r,cache);
  }
  const {part:a,moved:b}=cache;
  if(cache.revision===d.revision)return b;
  cache.revision=d.revision;
  b.x=d.x+m[0]*a.x+m[4]*a.y+m[8]*a.z;
  b.y=d.y+m[1]*a.x+m[5]*a.y+m[9]*a.z;
  b.z=d.z+m[2]*a.x+m[6]*a.y+m[10]*a.z;
  let hx=0,hy=0,hz=0;
  for(let i=0;i<3;i++){
    const x=a.ax[i],y=a.ay[i],z=a.az[i];
    b.ax[i]=m[0]*x+m[4]*y+m[8]*z;
    b.ay[i]=m[1]*x+m[5]*y+m[9]*z;
    b.az[i]=m[2]*x+m[6]*y+m[10]*z;
    b.hm[i]=Math.hypot(b.ax[i],b.az[i]);
    if(a.form===1){
      hx+=Math.abs(b.ax[i])*a.e[i];hy+=Math.abs(b.ay[i])*a.e[i];hz+=Math.abs(b.az[i])*a.e[i];
    }
  }
  if(a.form===3){
    for(let i=0;i<a.points.length;i++){
      const p=a.points[i],v=b.points[i];
      v[0]=m[0]*p[0]+m[4]*p[1]+m[8]*p[2];
      v[1]=m[1]*p[0]+m[5]*p[1]+m[9]*p[2];
      v[2]=m[2]*p[0]+m[6]*p[1]+m[10]*p[2];
      hx=Math.max(hx,Math.abs(v[0]));hy=Math.max(hy,Math.abs(v[1]));hz=Math.max(hz,Math.abs(v[2]));
    }
    for(let i=0;i<a.planes.length;i++){
      const v=b.planes[i],p=a.planes[i];
      v.nx=m[0]*p.nx+m[4]*p.ny+m[8]*p.nz;
      v.ny=m[1]*p.nx+m[5]*p.ny+m[9]*p.nz;
      v.nz=m[2]*p.nx+m[6]*p.ny+m[10]*p.nz;
      v.hm=Math.hypot(v.nx,v.nz);
    }
  }
  b.hx=hx;b.hz=hz;
  // Preserve the exact datum on an upright roof while rounding a turnout.
  b.bottom=m[5]===1?d.y+r.bottom:b.y-hy;
  b.h=m[5]===1?d.y+r.h:b.y+hy;
  b.minX=b.x-hx;b.maxX=b.x+hx;b.minZ=b.z-hz;b.maxZ=b.z+hz;
  return b;
}
function shifted(group,r){
  if(group.offset.axes)return articulated(group,r);
  const d=group.offset;
  let o=group.cache.get(r);
  if(!o){o={...r};group.cache.set(r,o);}
  o.x=r.x+d.x;o.z=r.z+d.z;
  if(r.form)o.y=r.y+d.y;
  o.minX=r.minX+d.x;o.maxX=r.maxX+d.x;
  o.minZ=r.minZ+d.z;o.maxZ=r.maxZ+d.z;
  o.bottom=r.bottom+d.y;o.h=r.h+d.y;
  return o;
}
export function movingGrid(parts,offset={x:0,y:0,z:0}){
  const g={parts,offset,span:0,cache:new WeakMap(),enabled:true,minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};
  for(const r of indexOf(parts,false)?.records??[]){
    g.span=Math.max(g.span,Math.hypot(Math.max(Math.abs(r.minX),Math.abs(r.maxX)),Math.max(Math.abs(r.bottom),Math.abs(r.h)),Math.max(Math.abs(r.minZ),Math.abs(r.maxZ))));
    g.minX=Math.min(g.minX,r.minX);g.maxX=Math.max(g.maxX,r.maxX);
    g.minZ=Math.min(g.minZ,r.minZ);g.maxZ=Math.max(g.maxZ,r.maxZ);
  }
  return g;
}
function convoy(stage,x0,z0,x1,z1,q,fn){
  for(const group of stage.movers){
    if(!group.enabled)continue;
    const {x,z}=group.offset;
    if(group.offset.axes){
      const R=group.span;
      if(x1<x-R||x0>x+R||z1<z-R||z0>z+R||!group.parts.length)continue;
      for(const r of indexOf(group.parts,false).records){
        const world=articulated(group,r);
        if(world.maxX<x0||world.minX>x1||world.maxZ<z0||world.minZ>z1)continue;
        if(fn(world)===false)return false;
      }
      continue;
    }
    if(x1<group.minX+x||x0>group.maxX+x||z1<group.minZ+z||z0>group.maxZ+z)continue;
    if(eachIn(indexOf(group.parts,false),x0-x,z0-z,x1-x,z1-z,q,r=>fn(shifted(group,r)))===false)return false;
  }
}
/** Every physics collider record (legacy blocks with physics!==false, then solids), for overlays and checks. */
export function physicsRecords(stage){
  const records=[...(indexOf(stage.blocks,true)?.records??[]),...(indexOf(stage.solids,false)?.records??[])];
  if(stage.movers)for(const group of stage.movers)if(group.enabled)
    for(const r of indexOf(group.parts,false)?.records??[])records.push(shifted(group,r));
  return records;
}
/** Call after changing stage.blocks or stage.solids in place (doors, seals, destroyed props). */
export function touchSolids(stage){
  for(const list of [stage.blocks,stage.solids])if(list)versions.set(list,(versions.get(list)??0)+1);
}
function eachIn(index,x0,z0,x1,z1,q,fn){
  if(!index)return;
  const i0=Math.floor(x0/CELL),i1=Math.floor(x1/CELL),k0=Math.floor(z0/CELL),k1=Math.floor(z1/CELL);
  for(let i=i0;i<=i1;i++)for(let k=k0;k<=k1;k++){
    const cell=index.grid.get((i+32768)*65536+k+32768);if(!cell)continue;
    for(const r of cell){
      if(r.q===q||r.maxX<x0||r.minX>x1||r.maxZ<z0||r.minZ>z1)continue;
      r.q=q;if(fn(r)===false)return false;
    }
  }
  for(const r of index.dynamic){
    refresh(r);
    if(r.q===q||r.maxX<x0||r.minX>x1||r.maxZ<z0||r.minZ>z1)continue;
    r.q=q;if(fn(r)===false)return false;
  }
}
/** Visit every collider whose footprint meets the rectangle (legacy blocks first, then solids). */
export function forSolidsNear(stage,x0,z0,x1,z1,fn){
  const q=++stamp;
  if(eachIn(indexOf(stage.blocks,true),x0,z0,x1,z1,q,fn)===false)return;
  if(eachIn(indexOf(stage.solids,false),x0,z0,x1,z1,q,fn)===false)return;
  if(stage.movers)convoy(stage,x0,z0,x1,z1,q,fn);
}
/** Visit colliders that may meet the segment a-b inflated by pad (grid walk for long segments). */
export function forSolidsAlong(stage,a,b,pad,fn){
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
  if(length<CELL*3||pad>GRID_PAD)
    return forSolidsNear(stage,Math.min(a.x,b.x)-pad,Math.min(a.z,b.z)-pad,Math.max(a.x,b.x)+pad,Math.max(a.z,b.z)+pad,fn);
  const q=++stamp,lists=[indexOf(stage.blocks,true),indexOf(stage.solids,false)];
  // Amanatides-Woo cell walk; items are registered GRID_PAD beyond their footprint.
  let i=Math.floor(a.x/CELL),k=Math.floor(a.z/CELL);
  const i1=Math.floor(b.x/CELL),k1=Math.floor(b.z/CELL),si=Math.sign(dx),sk=Math.sign(dz);
  const tdx=si?CELL/Math.abs(dx):Infinity,tdz=sk?CELL/Math.abs(dz):Infinity;
  let tx=si?((si>0?(i+1)*CELL:i*CELL)-a.x)/dx:Infinity,tz=sk?((sk>0?(k+1)*CELL:k*CELL)-a.z)/dz:Infinity;
  const cells=Math.abs(i1-i)+Math.abs(k1-k)+1;
  for(let n=0;n<cells;n++){
    const key=(i+32768)*65536+k+32768;
    for(const index of lists){
      const cell=index?.grid.get(key);if(!cell)continue;
      for(const r of cell){if(r.q===q)continue;r.q=q;if(fn(r)===false)return;}
    }
    if(i===i1&&k===k1)break;
    if(i!==i1&&(k===k1||tx<tz)){tx+=tdx;i+=si;}else{tz+=tdz;k+=sk;}
  }
  for(const index of lists)for(const r of index?.dynamic??[]){refresh(r);if(r.q===q)continue;r.q=q;if(fn(r)===false)return;}
  if(stage.movers)convoy(stage,Math.min(a.x,b.x)-pad,Math.min(a.z,b.z)-pad,Math.max(a.x,b.x)+pad,Math.max(a.z,b.z)+pad,q,fn);
}
// World <-> collider frame. A three.js object turned by rotation.y=yaw maps local (x,z) to
// (x cos + z sin, -x sin + z cos); the inverse turns world offsets back.
const lx=(r,x,z)=>(x-r.x)*r.c-(z-r.z)*r.s;
const lz=(r,x,z)=>(x-r.x)*r.s+(z-r.z)*r.c;
function halfAt(r,y){
  if(r.taper===1)return 1;
  return 1-(1-r.taper)*clamp((y-r.bottom)/Math.max(.01,r.h-r.bottom),0,1);
}
// COLLIDE-5: the vertical column through a tilted box or a shell. column() fills `out` with the lowest and highest
// solid heights over the disk of radius rho around (x, z) (the body footprint) and the up normal of the face that
// bounds the top; false when the column misses the solid.
const scratch={lo:0,hi:0,nx:0,ny:1,nz:0,wide:true},centre={lo:0,hi:0,nx:0,ny:1,nz:0,wide:true};
function column(r,x,z,rho,out=scratch){
  if(r.form===3)return loftColumn(r,x-r.x,z-r.z,rho,out);
  const dx=x-r.x,dz=z-r.z;
  if(r.form===1){
    let lo=-Infinity,hi=Infinity,top=1,sign=1;
    for(let i=0;i<3;i++){
      const ay=r.ay[i],E=r.e[i]+rho*r.hm[i],s0=r.ax[i]*dx+r.az[i]*dz;
      if(Math.abs(ay)<1e-9){if(Math.abs(s0)>E)return false;continue;}
      const p=(-E-s0)/ay,q=(E-s0)/ay;
      if(ay>0){if(p>lo)lo=p;if(q<hi){hi=q;top=i;sign=1;}}
      else{if(q>lo)lo=q;if(p<hi){hi=p;top=i;sign=-1;}}
      if(lo>hi)return false;
    }
    // Expanding each slab by the footprint separately overestimates the
    // height of a sloping end. The footprint expands only along XZ. A brace
    // below a deck cannot protrude through it when the foot nears its end.
    out.lo=Math.max(r.bottom,r.y+lo);out.hi=Math.abs(r.ay[top])===1?r.h:Math.min(r.h,r.y+hi);
    if(out.lo>out.hi+1e-8)return false;
    out.nx=sign*r.ax[top];out.ny=sign*r.ay[top];out.nz=sign*r.az[top];out.wide=r.wide[top];
    return true;
  }
  const d=Math.hypot(dx,dz);
  if(d>r.rMax+rho||d+rho<r.rMin)return false;
  // The mid-surface radius R(y) must come within ht of some distance the disk covers.
  const dlo=Math.max(0,d-rho)-r.ht,dhi=d+rho+r.ht;
  let lo,hi,flat;
  if(r.k===0){if(r.r0<dlo||r.r0>dhi)return false;lo=r.bottom;hi=r.h;flat=true;}
  else{
    const y1=r.bottom+(dlo-r.r0)/r.k,y2=r.bottom+(dhi-r.r0)/r.k;
    lo=Math.max(r.bottom,Math.min(y1,y2));hi=Math.max(y1,y2);flat=hi>=r.h;if(flat)hi=r.h;
    if(lo>hi)return false;
  }
  out.lo=lo;out.hi=hi;
  if(flat||d<1e-6){out.nx=0;out.ny=1;out.nz=0;out.wide=2*r.ht>=2;return true;}
  // Cone face: a roof (radius shrinking upward) faces up and out, a bowl up and in.
  const n=1/Math.hypot(1,r.k),radial=-Math.sign(r.k)*n;
  out.nx=radial*dx/d;out.nz=radial*dz/d;out.ny=Math.abs(r.k)*n;out.wide=true;
  return true;
}
/** Top of collider r over (x, z): its flat top for the upright shapes; for a tilted box or a shell the surface height at
 * the point (or, off its footprint, the highest part within rho), null when it is not under (x, z). */
export function solidTop(r,x,z,rho=0){
  if(!r.form)return r.h;
  if(column(r,x,z,0,centre))return centre.hi;
  return rho>0&&column(r,x,z,rho,centre)?centre.hi:null;
}
/** {lo, hi, nx, ny, nz} of a tilted box or shell over the disk of radius rho around (x, z), or null. */
export function solidColumn(r,x,z,rho=0){
  if(!r.form)return null;
  const o={lo:0,hi:0,nx:0,ny:1,nz:0,wide:true};
  return column(r,x,z,rho,o)?o:null;
}
/** Horizontal unit normal of the face of collider r a point at (x, y, z) meets (enemy detours, slides). */
export function solidNormal(r,x,z,y){return sideNormal(r,x,z,y);}
/** COLLIDE-5 overlay: line segments [x0,y0,z0,x1,y1,z1,...] outlining a tilted box or a shell (world). */
export function colliderEdges(r){
  const out=[];
  if(r.form===3){
    const n=r.points.length/2;
    const edge=(i,j)=>{
      const a=r.points[i],b=r.points[j];
      out.push(r.x+a[0],r.y+a[1],r.z+a[2],r.x+b[0],r.y+b[1],r.z+b[2]);
    };
    for(let i=0;i<n;i++){
      const next=(i+1)%n;
      edge(i,next);edge(n+i,n+next);edge(i,n+i);
    }
    return out;
  }
  if(r.form===1){
    const p=(u,v,w)=>[0,1,2].map(k=>[r.x,r.y,r.z][k]+[r.ax,r.ay,r.az][k].reduce((n,a,i)=>n+a*[u,v,w][i]*r.e[i],0));
    for(const [i,j] of [[0,1],[0,2],[1,2]])for(const s of [-1,1])for(const t of [-1,1]){
      const k=3-i-j,a=[0,0,0],b=[0,0,0];a[i]=b[i]=s;a[j]=b[j]=t;a[k]=-1;b[k]=1;out.push(...p(...a),...p(...b));
    }
    return out;
  }
  if(r.form===2){
    const n=32,ring=(rad,y)=>{for(let i=0;i<n;i++){const a=i/n*2*Math.PI,b=(i+1)/n*2*Math.PI;out.push(r.x+Math.sin(a)*rad,y,r.z+Math.cos(a)*rad,r.x+Math.sin(b)*rad,y,r.z+Math.cos(b)*rad);}};
    const R1=r.r0+r.k*(r.h-r.bottom);
    for(const s of [-1,1]){ring(Math.max(0,r.r0+s*r.ht),r.bottom);ring(Math.max(0,R1+s*r.ht),r.h);}
    for(let i=0;i<16;i++){const a=i/16*2*Math.PI,sx=Math.sin(a),sz=Math.cos(a);
      for(const s of [-1,1])out.push(r.x+sx*Math.max(0,r.r0+s*r.ht),r.bottom,r.z+sz*Math.max(0,r.r0+s*r.ht),r.x+sx*Math.max(0,R1+s*r.ht),r.h,r.z+sz*Math.max(0,R1+s*r.ht));}
  }
  return out;
}
// Top for the 2 m step: a face steeper than the stand limit cannot be stepped onto (Infinity).
function stepTop(r,x,z,rho){
  if(!r.form)return r.h;
  if(!column(r,x,z,0,centre)&&!column(r,x,z,rho,centre))return -Infinity;
  return centre.ny>=STAND_COS?centre.hi:Infinity;
}
function tiltEntry(a,b,r,pad,padY){
  let near=0,far=1;
  const ox=a.x-r.x,oy=a.y-r.y,oz=a.z-r.z,dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  for(let i=0;i<3;i++){
    const ax=r.ax[i],ay=r.ay[i],az=r.az[i],E=r.e[i]+pad*r.hm[i]+padY*Math.abs(ay);
    const start=ax*ox+ay*oy+az*oz,delta=ax*dx+ay*dy+az*dz;
    if(Math.abs(delta)<.00001){if(Math.abs(start)>E)return Infinity;continue;}
    let lo=(-E-start)/delta,hi=(E-start)/delta;
    if(lo>hi){const t=lo;lo=hi;hi=t;}
    if(lo>near)near=lo;if(hi<far)far=hi;
    if(near>far)return Infinity;
  }
  return near;
}
// Parameters t (on the whole line) where hypot(o + t d) <= c0 + k (oy + t dy) on the xz plane: one interval, since
// a cone's inside is convex. Writes [lo, hi] to span and returns false when empty.
const span=[0,0];
function coneSpan(ox,oy,oz,dx,dy,dz,c0,k,out=span){
  const g0=c0+k*oy,g1=k*dy;
  let lo=-Infinity,hi=Infinity;
  if(Math.abs(g1)<1e-12){if(g0<0)return false;}else if(g1>0)lo=-g0/g1;else hi=-g0/g1;
  const A=dx*dx+dz*dz-g1*g1,B=2*(ox*dx+oz*dz-g0*g1),C=ox*ox+oz*oz-g0*g0;
  if(Math.abs(A)<1e-12){
    if(Math.abs(B)<1e-12){if(C>0)return false;}
    else if(B>0)hi=Math.min(hi,-C/B);else lo=Math.max(lo,-C/B);
  }else{
    const disc=B*B-4*A*C;
    if(A>0){
      if(disc<0)return false;
      const q=Math.sqrt(disc);lo=Math.max(lo,(-B-q)/(2*A));hi=Math.min(hi,(-B+q)/(2*A));
    }else if(disc>=0){
      // Outside the roots; only the piece on the open side of the cone remains (the other is its mirror nappe).
      const q=Math.sqrt(disc),t1=Math.min((-B+q)/(2*A),(-B-q)/(2*A)),t2=Math.max((-B+q)/(2*A),(-B-q)/(2*A));
      const aLo=lo,aHi=Math.min(hi,t1),bLo=Math.max(lo,t2),bHi=hi;
      if(aLo<=aHi&&bLo<=bHi){lo=aLo;hi=bHi;}else if(aLo<=aHi){lo=aLo;hi=aHi;}else{lo=bLo;hi=bHi;}
    }
  }
  if(lo>hi)return false;
  out[0]=lo;out[1]=hi;return true;
}
function shellEntry(a,b,r,pad,padY){
  let lo=0,hi=1;
  const dy=b.y-a.y,yb=r.bottom-padY,yt=r.h+padY;
  if(Math.abs(dy)<1e-9){if(a.y<yb||a.y>yt)return Infinity;}
  else{let t1=(yb-a.y)/dy,t2=(yt-a.y)/dy;if(t1>t2){const t=t1;t1=t2;t2=t;}if(t1>lo)lo=t1;if(t2<hi)hi=t2;if(lo>hi)return Infinity;}
  const ht=r.ht+pad+Math.abs(r.k)*padY,ox=a.x-r.x,oz=a.z-r.z,oy=a.y-r.bottom,dx=b.x-a.x,dz=b.z-a.z;
  if(!coneSpan(ox,oy,oz,dx,dy,dz,r.r0+ht,r.k))return Infinity;
  if(span[0]>lo)lo=span[0];if(span[1]<hi)hi=span[1];
  if(lo>hi)return Infinity;
  // Inside the inner face is the open space: a segment that is there at lo meets the shell where it leaves it.
  if(!coneSpan(ox,oy,oz,dx,dy,dz,r.r0-ht,r.k)||span[1]<=lo||span[0]>lo)return lo;
  return span[1]<=hi?span[1]:Infinity;
}
/** First contact parameter of segment a-b with collider r (Infinity if none). */
export function solidEntry(a,b,r,pad=0,padY=pad){
  if(r.legacy)return padY===pad?boxEntry(a,b,r.source,pad):
    boxEntry(a,b,{x:r.x,z:r.z,w:2*r.hx+2*pad,d:2*r.hz+2*pad,h:r.h+padY,bottom:r.bottom-padY});
  if(r.form===3)return loftEntry(a,b,r,pad,padY);
  if(r.form)return r.form===1?tiltEntry(a,b,r,pad,padY):shellEntry(a,b,r,pad,padY);
  const ax=lx(r,a.x,a.z),az=lz(r,a.x,a.z),bx=lx(r,b.x,b.z),bz=lz(r,b.x,b.z);
  if(r.shape==='cyl'){
    const d=diskEntry({x:ax,y:a.y,z:az},{x:bx,y:b.y,z:bz},{x:0,z:0,radius:r.r+pad,height:r.h+padY,depth:r.h-r.bottom+2*padY});
    return d;
  }
  if(r.shape==='box')return boxEntry({x:ax,y:a.y,z:az},{x:bx,y:b.y,z:bz},{x:0,z:0,w:2*r.hx+2*pad,d:2*r.hz+2*pad,h:r.h+padY,bottom:r.bottom-padY});
  // Prism: six planes n.p <= d in the collider frame.
  const H=Math.max(.01,r.h-r.bottom),kx=r.hx*(1-r.taper)/H,kz=r.hz*(1-r.taper)/H;
  const planes=[[0,-1,0,-r.bottom+padY],[0,1,0,r.h+padY],[1,kx,0,r.hx+kx*r.bottom+pad],[-1,kx,0,r.hx+kx*r.bottom+pad],
    [0,kz,1,r.hz+kz*r.bottom+pad],[0,kz,-1,r.hz+kz*r.bottom+pad]];
  let near=0,far=1;
  const ex=bx-ax,ey=b.y-a.y,ez=bz-az;
  for(const [nx,ny,nz,d] of planes){
    const start=nx*ax+ny*a.y+nz*az-d,along=nx*ex+ny*ey+nz*ez;
    if(Math.abs(along)<1e-9){if(start>0)return Infinity;continue;}
    const t=-start/along;
    if(along<0)near=Math.max(near,t);else far=Math.min(far,t);
    if(near>far)return Infinity;
  }
  return near;
}
/** True if a body footprint at (x,z) overlaps collider r at the body's height. */
// Tilted box or shell: clear when the feet are on or above its surface at the body centre (or, off its footprint, its
// highest part under the footprint), or the head is under its lowest part under the footprint. A steep face gives no
// 0.25 m allowance, so it cannot be climbed by small moves either.
function formBlocks(r,body,x,z,radius,height){
  if(!column(r,x,z,radius))return false;
  const lo=scratch.lo,c=column(r,x,z,0,centre)?centre:scratch;
  return body.y<c.hi-(c.ny>=STAND_COS?.25:.02)&&body.y+height>lo+.01;
}
function blocksBody(r,body,x,z,radius,height){
  if(r.form)return formBlocks(r,body,x,z,radius,height);
  const top=r.legacy?r.h-.25:r.h-.25;
  if(body.y>=top)return false;
  if(r.legacy?r.hasBottom&&body.y+height<=r.bottom+.01:body.y+height<=r.bottom+.01)return false;
  if(r.legacy)return Math.abs(x-r.x)<r.hx+radius&&Math.abs(z-r.z)<r.hz+radius;
  if(r.shape==='cyl')return Math.hypot(x-r.x,z-r.z)<r.r+radius;
  const k=halfAt(r,Math.max(body.y,r.bottom));
  return Math.abs(lx(r,x,z))<r.hx*k+radius&&Math.abs(lz(r,x,z))<r.hz*k+radius;
}
function onTop(r,body,margin){
  if(r.shape==='cyl')return Math.hypot(body.x-r.x,body.z-r.z)<r.r+margin;
  if(r.legacy)return Math.abs(body.x-r.x)<r.hx+margin&&Math.abs(body.z-r.z)<r.hz+margin;
  return Math.abs(lx(r,body.x,body.z))<r.hx*r.taper+margin&&Math.abs(lz(r,body.x,body.z))<r.hz*r.taper+margin;
}
// Horizontal normal of a tilted box (the face the point lies furthest outside of, among faces that lean at all: a flat
// top or underside has no side) or a shell (out of the axis outside its mid-surface, toward it inside).
function formNormal(r,x,z,y){
  if(r.form===3){
    let face=null,gap=-Infinity;
    for(const p of r.planes){
      if(p.hm<.05)continue;
      const d=p.nx*(x-r.x)+p.ny*(y-r.y)+p.nz*(z-r.z)-p.d;
      if(d>gap){gap=d;face=p;}
    }
    if(face)return {x:face.nx/face.hm,z:face.nz/face.hm};
    return {x:1,z:0};
  }
  if(r.form===1){
    const dx=x-r.x,dy=y-r.y,dz=z-r.z;let best=-Infinity,nx=1,nz=0;
    for(let i=0;i<3;i++){
      if(r.hm[i]<.05)continue;
      const l=r.ax[i]*dx+r.ay[i]*dy+r.az[i]*dz,out=Math.abs(l)-r.e[i];
      if(out>best){best=out;const sg=Math.sign(l)||1;nx=sg*r.ax[i]/r.hm[i];nz=sg*r.az[i]/r.hm[i];}
    }
    return {x:nx,z:nz};
  }
  const dx=x-r.x,dz=z-r.z,d=Math.hypot(dx,dz)||1,yy=clamp(y,r.bottom,r.h);
  const sg=d>=r.r0+r.k*(yy-r.bottom)?1:-1;
  return {x:sg*dx/d,z:sg*dz/d};
}
/** Outward unit normal of collider r on the horizontal plane at (x,z) (y: the body centre height, for the new shapes). */
function sideNormal(r,x,z,y=r.h){
  if(r.form)return formNormal(r,x,z,y);
  if(r.shape==='cyl'){const dx=x-r.x,dz=z-r.z,n=Math.hypot(dx,dz)||1;return {x:dx/n,z:dz/n};}
  const px=lx(r,x,z),pz=lz(r,x,z);
  const ux=Math.abs(px)/Math.max(r.hx,.01),uz=Math.abs(pz)/Math.max(r.hz,.01);
  const nx=ux>=uz?Math.sign(px)||1:0,nz=ux>=uz?0:Math.sign(pz)||1;
  return {x:nx*r.c+nz*r.s,z:-nx*r.s+nz*r.c};
}
/** True if the segment a-b (inflated by pad) meets any collider. */
export function solidBetween(stage,a,b,pad=0){
  let hit=false;
  forSolidsAlong(stage,a,b,pad,r=>{if(solidEntry(a,b,r,pad)!==Infinity){hit=true;return false;}});
  return hit;
}
/** The collider holding point p (inflated by pad), or null. */
export function solidAt(stage,p,pad=0){
  let hit=null;
  forSolidsNear(stage,p.x-pad,p.z-pad,p.x+pad,p.z+pad,r=>{if(solidEntry(p,p,r,pad)!==Infinity){hit=r;return false;}});
  return hit;
}
// An operator may reach a control embedded in its own cabinet. Every
// other cabinet and arm still occludes it. Fire never passes an exception.
export function wallEntry(a,b,stage,operating=null){
  let hit=stage.groundEntry ? stage.groundEntry(a,b) : reliefEntry(a,b,stage.relief);
  const left=Math.min(a.x,b.x),right=Math.max(a.x,b.x),north=Math.min(a.z,b.z),south=Math.max(a.z,b.z),low=Math.min(a.y,b.y),high=Math.max(a.y,b.y);
  const test=r=>{
    if(operating&&r.source.station===operating)return;
    if(r.maxZ<north||r.minZ>south||r.maxX<left||r.minX>right||r.h<low||r.bottom>high)return;
    hit=Math.min(hit,solidEntry(a,b,r));
  };
  forSolidsAlong(stage,a,b,0,test);
  if(stage.wire)forSolidsAlong(stage.wire,a,b,0,test);
  if(stage.rigging)forSolidsAlong(stage.rigging,a,b,0,test);
  for(const r of stage.ramps??[])if(high>=r.bottom&&low<=r.top){
    hit=Math.min(hit,boxEntry(rampCoordinates(a,r),rampCoordinates(b,r),r.local));
  }
  for(const d of stage.disks??[])if(high>=d.height-d.depth&&low<=d.height)hit=Math.min(hit,diskEntry(a,b,d));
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
// COLLIDE-5: a tilted top or a cone face holds the feet at its height under the body centre. A steep face only catches
// a body coming down onto it (no 0.3 m lift up its side).
function formFloor(r,body,margin,floor){
  const c=column(r,body.x,body.z,0,centre)?centre:column(r,body.x,body.z,margin,centre)?centre:null;
  return c&&body.y>=c.hi-(c.ny>=STAND_COS?.3:.02)&&c.hi>floor?c.hi:floor;
}
// COLLIDE-5: a tilted box or a shell roofs a body whose feet are under its lowest part over the footprint.
function formCeiling(r,body,pad,head,limit){
  return column(r,body.x,body.z,pad)&&body.y<scratch.lo-.01?Math.min(limit,scratch.lo-head):limit;
}
export function terrainHeight(body,stage){
  let floor=stage.supportHeight ? stage.supportHeight(body) :
    stage.groundHeight ? stage.groundHeight(body.x,body.z) : reliefHeight(stage.relief,body.x,body.z);
  const margin=(body.radius??0)*.64;
  // The landing footprint and ceiling footprint meet at the same deck edge.
  // A descending foot inside that rim is supported before the underside tests run.
  forSolidsNear(stage,body.x-margin,body.z-margin,body.x+margin,body.z+margin,r=>{
    if(r.form){floor=formFloor(r,body,margin,floor);return;}
    if(body.y>=r.h-.3&&r.h>floor&&onTop(r,body,margin))floor=r.h;
  });
  for(const r of stage.ramps??[])if(body.y>=r.bottom){
    const p=rampCoordinates(body,r);
    if(Math.abs(p.x)<=r.width/2&&Math.abs(p.z)<=r.length/2+.8&&p.y>=-.75)floor=Math.max(floor,body.y-p.y);
  }
  for(const d of stage.disks??[])if(body.y>=d.height-.3&&horizontal(body,d)<d.radius)floor=Math.max(floor,d.height);
  return floor;
}
// A body's y is at its feet. Suspended decks have a solid underside and a standable top.
export function flightCeiling(body,stage){
  let limit=stage.limits.ceiling;
  const head=2*(body.center??body.radius),pad=body.radius*.64;
  if(stage.overhangs){
    for(const box of stage.overhangs){
      if(box.bottom==null||box.physics===false||body.y>=box.h-.3)continue;
      if(Math.abs(body.x-box.x)<box.w/2+pad&&Math.abs(body.z-box.z)<box.d/2+pad)limit=Math.min(limit,box.bottom-head);
    }
  }
  forSolidsNear(stage,body.x-pad,body.z-pad,body.x+pad,body.z+pad,r=>{
    if(r.legacy){
      if(stage.overhangs||!r.hasBottom||body.y>=r.h-.3)return;
      if(Math.abs(body.x-r.x)<r.hx+pad&&Math.abs(body.z-r.z)<r.hz+pad)limit=Math.min(limit,r.bottom-head);
      return;
    }
    if(r.form){limit=formCeiling(r,body,pad,head,limit);return;}
    // Solids roof a body only while its feet are below the underside.
    if(!r.hasBottom||body.y>=r.bottom-.01)return;
    if(r.shape==='cyl'?Math.hypot(body.x-r.x,body.z-r.z)<r.r+pad:
      Math.abs(lx(r,body.x,body.z))<r.hx+pad&&Math.abs(lz(r,body.x,body.z))<r.hz+pad)limit=Math.min(limit,r.bottom-head);
  });
  for(const d of stage.disks??[])if(body.y<d.height-.3&&horizontal(body,d)<d.radius)limit=Math.min(limit,d.height-d.depth-head);
  // A bridge over a navigable channel has a real ceiling below datum.
  return stage.sounding?limit:Math.max(0,limit);
}
function occupant(body,x,z,stage){
  const radius=body.radius*.64,height=2*(body.center??body.radius);
  for(const d of stage.disks??[])if(body.y<d.height-.3&&body.y+height>d.height-d.depth+.01&&horizontal({x,z},d)<d.radius)return d;
  let hit=null;
  forSolidsNear(stage,x-radius,z-radius,x+radius,z+radius,r=>{
    if(blocksBody(r,body,x,z,radius,height)){hit=r;return false;}
  });
  return hit;
}
/** Support under a body from the ground, ramps, disks and authored blocks (no new solids). */
function baseSupport(body,stage){
  let floor=stage.supportHeight?stage.supportHeight(body):stage.groundHeight?stage.groundHeight(body.x,body.z):reliefHeight(stage.relief,body.x,body.z);
  const margin=(body.radius??0)*.64;
  forSolidsNear(stage,body.x-margin,body.z-margin,body.x+margin,body.z+margin,r=>{if(r.legacy&&body.y>=r.h-.3&&r.h>floor&&onTop(r,body,margin))floor=r.h;});
  for(const r of stage.ramps??[])if(body.y>=r.bottom){
    const p=rampCoordinates(body,r);
    if(Math.abs(p.x)<=r.width/2&&Math.abs(p.z)<=r.length/2+.8&&p.y>=-.75)floor=Math.max(floor,body.y-p.y);
  }
  for(const d of stage.disks??[])if(body.y>=d.height-.3&&horizontal(body,d)<d.radius)floor=Math.max(floor,d.height);
  return floor;
}
/** Lift a body standing inside low new solids onto the highest of them (top within 2 m, room above). */
function liftOnto(body,stage){
  const radius=body.radius*.64,height=2*(body.center??body.radius);
  let top=-Infinity;
  forSolidsNear(stage,body.x-radius,body.z-radius,body.x+radius,body.z+radius,o=>{if(!o.legacy&&blocksBody(o,body,body.x,body.z,radius,height))top=Math.max(top,o.form?stepTop(o,body.x,body.z,radius):o.h);});
  if(!(top>body.y)||top-body.y>2)return false;
  const y=body.y;body.y=top+.01;
  if(occupant(body,body.x,body.z,stage)){body.y=y;return false;}
  return true;
}
/** Push a body that ended up inside a non-legacy collider (closing door, slide-off top) out sideways. */
export function ejectBody(body,stage){
  const radius=body.radius*.64,height=2*(body.center??body.radius);
  const stuck=(x,z)=>{let hit=false;forSolidsNear(stage,x-radius,z-radius,x+radius,z+radius,r=>{if(!r.legacy&&blocksBody(r,body,x,z,radius,height)){hit=true;return false;}});return hit;};
  if(!stuck(body.x,body.z))return false;
  // Nearest free spot on growing rings (a cluster of boxes must not bounce the body between them).
  for(let ring=.5;ring<=16;ring+=.5)for(let n=0;n<16;n++){
    const a=n*Math.PI/8,x=body.x+Math.cos(a)*ring,z=body.z+Math.sin(a)*ring;
    if(Math.abs(x)>stage.limits.x-radius||(z<-stage.limits.z+radius||z>(stage.limits.rear??stage.limits.z)-radius)||stuck(x,z)||occupant(body,x,z,stage))continue;
    body.x=x;body.z=z;return true;
  }
  return false;
}
// COLLIDE-5: a tilted top or cone face steeper than the stand limit (or narrower than 2 m) under the body centre slides
// it downhill (off the narrow side when it is flat), also between the hops of the slide. Fills `slide`.
const slide={top:0,x:0,z:0};
function formSlide(r,body){
  if(!column(r,body.x,body.z,0,centre)||body.y<centre.hi-.3||body.y>centre.hi+.6)return false;
  if(centre.ny>=STAND_COS&&centre.wide&&r.standFlag!==false)return false;
  const h=Math.hypot(centre.nx,centre.nz);slide.top=centre.hi;
  if(h>.02&&centre.ny<STAND_COS){slide.x=centre.nx/h;slide.z=centre.nz/h;}
  else{const n=formNormal(r,body.x,body.z,body.y);slide.x=n.x;slide.z=n.z;}
  return true;
}
export function moveBody(body,vx,vz,dt,stage){
  const radius=body.radius*.64;
  // A narrow or non-standable top holds the feet (terrainHeight) but shoves the body off its edge.
  // COLLIDE-2: only while that top is what holds the body (not when a ramp, deck or ground carries it at the same
  // height), and with a fixed 6 m/s shove so it never cancels the pilot's own steering.
  const grounded=body.grounded!==false;
  if(stage.solids?.length&&(grounded||indexOf(stage.solids,false)?.forms)){
    let held=null;
    forSolidsNear(stage,body.x-radius,body.z-radius,body.x+radius,body.z+radius,r=>{
      if(r.form){if(formSlide(r,body)){held=r;return false;}return;}
      if(!grounded||r.legacy||r.standable||body.y<r.h-.3||body.y>r.h+.6||!onTop(r,body,radius))return;
      held=r;return false;
    });
    if(held?.form){
      if(baseSupport(body,stage)<slide.top-.3){vx+=slide.x*6;vz+=slide.z*6;}
    }else if(held&&baseSupport(body,stage)<held.h-.3){
      const n=sideNormal(held,body.x,body.z);
      vx+=n.x*6;vz+=n.z*6;
    }
  }
  // A body that starts inside a solid (spawned, restored, or shoved there) stands up onto it when its top is within
  // the 2 m step (a deck plate, a curb), otherwise it steps out sideways.
  if(stage.solids?.length){
    const inside=occupant(body,body.x,body.z,stage);
    if(inside?.shape&&!inside.legacy&&!liftOnto(body,stage))ejectBody(body,stage);
  }
  const x=clamp(body.x+vx*dt,-stage.limits.x+radius,stage.limits.x-radius);
  const z=clamp(body.z+vz*dt,-stage.limits.z+radius,(stage.limits.rear??stage.limits.z)-radius);
  const fromX=body.x,fromZ=body.z;
  let blocker=null;
  // Low new solids (curbs, deck lips, booth plinths up to 2 m) are stepped onto rather than walked into.
  const step=(px,pz,r)=>{
    if(!r?.shape||r.legacy)return false;
    // The highest of the low solids under the new footprint (stacked rails, curb plus deck lip).
    let top=-Infinity;const height=2*(body.center??body.radius);
    forSolidsNear(stage,px-radius,pz-radius,px+radius,pz+radius,o=>{if(!o.legacy&&blocksBody(o,body,px,pz,radius,height))top=Math.max(top,o.form?stepTop(o,px,pz,radius):o.h);});
    if(!(top>body.y)||top-body.y>2)return false;
    const y=body.y;body.y=top+.01;
    if(occupant(body,px,pz,stage)){body.y=y;return false;}
    return true;
  };
  const free=(px,pz)=>{const r=occupant(body,px,pz,stage);if(r&&step(px,pz,r))return true;if(r&&r.shape&&!r.legacy&&r.radius==null)blocker=r;return !r;};
  if(free(x,body.z))body.x=x;
  if(free(body.x,z))body.z=z;
  // Turned boxes, cylinders and prisms: slide along the contact face instead of stair-stepping.
  if(blocker&&dt>0){
    const n=sideNormal(blocker,body.x,body.z,body.y+(body.center??body.radius)),into=vx*n.x+vz*n.z;
    if(into<0){
      const tx=vx-into*n.x,tz=vz-into*n.z,moved=Math.hypot(body.x-fromX,body.z-fromZ);
      const rest=Math.max(0,Math.hypot(vx,vz)*dt-moved)/Math.max(1e-6,Math.hypot(vx,vz)*dt);
      const sx=clamp(body.x+tx*dt*rest,-stage.limits.x+radius,stage.limits.x-radius);
      const sz=clamp(body.z+tz*dt*rest,-stage.limits.z+radius,(stage.limits.rear??stage.limits.z)-radius);
      if(!occupant(body,sx,sz,stage)){body.x=sx;body.z=sz;}
    }
  }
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
export const displayDistanceScale=3;
export const displayMeters=meters=>meters*displayDistanceScale;
export const worldMeters=meters=>meters/displayDistanceScale;
export const displaySpeedKmh=metersPerSecond=>displayMeters(metersPerSecond)*3.6;
export const worldSpeedMps=kilometersPerHour=>worldMeters(kilometersPerHour/3.6);
