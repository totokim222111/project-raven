// COLLIDE-2: family rules turn one drawn object into one collider (or a few for compound forms).
import {looseness} from './audit.mjs';
import {boxFromMatrix,fitBox,hull2d,minRect,worldTriangles,triangleParts,partPoints,sampleTriangles,insideFraction} from './fit.mjs';

const vol=b=>Math.max(.01,b.w)*Math.max(.01,b.d)*Math.max(.01,b.h-b.bottom);
const cornersOf=b=>{
  const c=Math.cos(b.yaw),s=Math.sin(b.yaw),out=[];
  for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])for(const y of [b.bottom,b.h]){
    const lx=u*b.w/2,lz=v*b.d/2;out.push(b.x+lx*c+lz*s,y,b.z-lx*s+lz*c);
  }
  return out;
};
export const unionBox=(a,b)=>fitBox([...cornersOf(a),...cornersOf(b)]);

/** Drop parts mostly inside a bigger part, then join pairs whose joint box adds little empty space. */
export function mergeParts(boxes,{absorb=.97,pad=.4,tight=1.18,maxRounds=6}={}){
  let list=boxes.slice().sort((p,q)=>vol(q)-vol(p));
  const kept=[];
  for(const b of list){const i=kept.findIndex(k=>insideFraction(b,k,pad)>=absorb);if(i<0){kept.push({...b});continue;}
    // The absorbed part may poke out a little (a cap on a post): the keeper grows to hold it.
    const k=kept[i];kept[i]={...unionBox(k,b),list:k.list&&b.list?[...k.list,...b.list]:k.list??b.list};}
  list=kept;
  for(let round=0;round<maxRounds;round++){
    let merged=false;
    for(let i=0;i<list.length&&!merged;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i],b=list[j];
      const gap=Math.hypot(a.x-b.x,a.z-b.z)-(Math.hypot(a.w,a.d)+Math.hypot(b.w,b.d))/2;
      if(gap>1)continue;
      const u=unionBox(a,b);
      if(vol(u)<=tight*(vol(a)+vol(b))){list.splice(j,1);list[i]={...u,tag:a.tag,list:a.list&&b.list?[...a.list,...b.list]:a.list??b.list};merged=true;break;}
    }
    if(!merged)break;
  }
  return list;
}

/** Axis-aligned tapered prism from one part (distant silhouettes): foot rectangle and top rectangle. */
export function prismOf(points){
  let y0=Infinity,y1=-Infinity;
  for(let i=1;i<points.length;i+=3){y0=Math.min(y0,points[i]);y1=Math.max(y1,points[i]);}
  const span=(lo)=>{let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;
    for(let i=0;i<points.length;i+=3)if(Math.abs(points[i+1]-lo)<.05){a=Math.min(a,points[i]);b=Math.max(b,points[i]);c=Math.min(c,points[i+2]);d=Math.max(d,points[i+2]);}
    return {x:(a+b)/2,z:(c+d)/2,w:b-a,d:d-c};};
  const foot=span(y0),top=span(y1);
  return {shape:'prism',x:foot.x,z:foot.z,w:foot.w,d:foot.d,bottom:y0,h:y1,taper:Math.min(1,Math.max(.05,top.w/Math.max(.01,foot.w))),yaw:0};
}

/** Arch: two piers and a lintel above the widest opening along the long axis (gates, gantries, cranes). */
export function archOf(points,{minOpening=6}={}){
  const all=fitBox(points);
  const long=all.w>=all.d,c=Math.cos(all.yaw),s=Math.sin(all.yaw);
  const local=[];
  for(let i=0;i<points.length;i+=3){
    const dx=points[i]-all.x,dz=points[i+2]-all.z,lx=dx*c-dz*s,lz=dx*s+dz*c;
    local.push(long?lx:lz,points[i+1],long?lz:lx);
  }
  const half=(long?all.w:all.d)/2;
  // Lintel underside: lowest point within the middle third.
  let under=Infinity;
  for(let i=0;i<local.length;i+=3)if(Math.abs(local[i])<half/3)under=Math.min(under,local[i+1]);
  if(!(under-all.bottom>=minOpening))return [all];
  const sel=f=>{const p=[];for(let i=0;i<local.length;i+=3)if(f(local[i],local[i+1]))p.push(points[i],points[i+1],points[i+2]);return p;};
  const parts=[];
  for(const side of [-1,1]){const p=sel((u,y)=>u*side>0&&y<under-.3);if(p.length>=3)parts.push(fitBox(p));}
  const top=sel((u,y)=>y>=under-.3);if(top.length>=3)parts.push(fitBox(top));
  return parts.length?parts:[all];
}

/** Compound forms (landmarks, cranes, tilted hulls, crowns): in the object's own frame, split its surface into
 * columns on a coarse grid; each column keeps its vertical spans (a gap taller than `gap` stays open, so an arch,
 * a boom or a dome keeps the space under it), then neighbouring columns with matching spans join into boxes. */
export function columnsOf(points,{cells=12,minCell=2,maxCell=10,gap=6,tol=1,tolTop=.3}={}){
  const all=fitBox(points);
  const c=Math.cos(all.yaw),s=Math.sin(all.yaw);
  const g=Math.min(maxCell,Math.max(minCell,Math.max(all.w,all.d)/cells));
  const nu=Math.max(1,Math.ceil(all.w/g)),nv=Math.max(1,Math.ceil(all.d/g)),gu=all.w/nu,gv=all.d/nv;
  const cols=new Map();
  for(let i=0;i<points.length;i+=3){
    const dx=points[i]-all.x,dz=points[i+2]-all.z,u=dx*c-dz*s,v=dx*s+dz*c;
    const iu=Math.min(nu-1,Math.max(0,Math.floor((u+all.w/2)/gu))),iv=Math.min(nv-1,Math.max(0,Math.floor((v+all.d/2)/gv)));
    const k=iu*nv+iv;let list=cols.get(k);if(!list)cols.set(k,list=[]);list.push([points[i+1],u,v]);
  }
  // Spans per column.
  const spans=[];
  for(const [k,ys] of cols){
    ys.sort((a,b)=>a[0]-b[0]);
    let lo=ys[0][0],hi=lo,u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
    const push=()=>spans.push({iu:Math.floor(k/nv),iv:k%nv,lo,hi,u0,u1,v0,v1,used:false});
    for(const [y,u,v] of ys){
      if(y-hi>gap){push();lo=y;u0=v0=Infinity;u1=v1=-Infinity;}
      hi=y;u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);
    }
    push();
  }
  // Greedy rectangles of matching spans (grow along u, then along v).
  const at=new Map();for(const sp of spans)(at.get(sp.iu*nv+sp.iv)??at.set(sp.iu*nv+sp.iv,[]).get(sp.iu*nv+sp.iv)).push(sp);
  // Tops join only within 0.3 m (the standing height stays true); bottoms within 1 m.
  const match=(iu,iv,ref)=>(at.get(iu*nv+iv)??[]).find(o=>!o.used&&Math.abs(o.lo-ref.lo)<=tol&&Math.abs(o.hi-ref.hi)<=tolTop);
  const out=[];
  spans.sort((a,b)=>a.iu-b.iu||a.iv-b.iv);
  for(const sp of spans){
    if(sp.used)continue;sp.used=true;
    let u1=sp.iu,v1=sp.iv,lo=sp.lo,hi=sp.hi;const ext={u0:sp.u0,u1:sp.u1,v0:sp.v0,v1:sp.v1};
    const take=o=>{o.used=true;lo=Math.min(lo,o.lo);hi=Math.max(hi,o.hi);ext.u0=Math.min(ext.u0,o.u0);ext.u1=Math.max(ext.u1,o.u1);ext.v0=Math.min(ext.v0,o.v0);ext.v1=Math.max(ext.v1,o.v1);};
    while(true){const o=match(u1+1,sp.iv,sp);if(!o)break;take(o);u1++;}
    grow:while(true){
      const row=[];for(let iu=sp.iu;iu<=u1;iu++){const o=match(iu,v1+1,sp);if(!o)break grow;row.push(o);}
      row.forEach(take);v1++;
    }
    const cu=(ext.u0+ext.u1)/2,cv=(ext.v0+ext.v1)/2;
    out.push({x:all.x+cu*c+cv*s,z:all.z-cu*s+cv*c,w:Math.max(.3,ext.u1-ext.u0),d:Math.max(.3,ext.v1-ext.v0),bottom:lo,h:Math.max(hi,lo+.3),yaw:all.yaw});
  }
  return out;
}

/** Tall slender forms (masts, spires, pylons, towers): one turned box per height slice of `step` metres;
 * neighbouring slices with a matching footprint (within `tol` m on each side) join. */
export function tiersOf(points,{step=10,tol=1.2,split=.75}={}){
  let y0=Infinity,y1=-Infinity;for(let i=1;i<points.length;i+=3){y0=Math.min(y0,points[i]);y1=Math.max(y1,points[i]);}
  const n=Math.max(1,Math.ceil((y1-y0)/step)),slices=Array.from({length:n},()=>[]);
  for(let i=0;i<points.length;i+=3)slices[Math.min(n-1,Math.floor((points[i+1]-y0)/step))].push(points[i],points[i+1],points[i+2]);
  const out=[];
  for(const p of slices){
    if(p.length<9)continue;
    const b=fitBox(p),last=out.at(-1);
    // A slice whose box is mostly air (spread legs, a ring around the mast) splits into columns.
    if(looseness(b,p)<split){for(const c of columnsOf(p,{cells:12,maxCell:6}))out.push({...c,split:true,pts:p});continue;}
    if(last&&!last.split&&Math.abs(last.w-b.w)<=tol&&Math.abs(last.d-b.d)<=tol&&Math.hypot(last.x-b.x,last.z-b.z)<=tol&&Math.abs(last.h-b.bottom)<=step*.6){
      out[out.length-1]={...unionBox(last,b),pts:[...last.pts,...p]};continue;
    }
    out.push({...b,pts:p});
  }
  return out;
}

/** Ring (torus instance): n boxes along the rim, the hole stays open. */
export function ringOf(T,geometry,matrix,n=10){
  geometry.computeBoundingBox();
  const bb=geometry.boundingBox,pos=new T.Vector3(),q=new T.Quaternion(),scl=new T.Vector3();
  matrix.decompose(pos,q,scl);
  // Torus lies in its local XY plane: radius from the bounds, tube thickness from the bounds' z.
  const R=(bb.max.x-bb.min.x)/2,tube=(bb.max.z-bb.min.z)/2;
  const out=[],a=new T.Vector3(),b=new T.Vector3();
  for(let k=0;k<n;k++){
    const t0=k/n*Math.PI*2,t1=(k+1)/n*Math.PI*2,mid=(R-tube)*.5+(R)*.5;
    const pts=[];
    for(const t of [t0,t1])for(const r of [R-2*tube,R])for(const z of [-tube,tube]){
      a.set(Math.cos(t)*r,Math.sin(t)*r,z).applyMatrix4(matrix);pts.push(a.x,a.y,a.z);
    }
    out.push(fitBox(pts));
  }
  return out;
}

/** Trunk of a pole model: width of the geometry in a band at 30-45 % of its height (local frame). */
export function trunkOf(T,geometry,matrix){
  const pos=geometry.attributes.position;geometry.computeBoundingBox();const bb=geometry.boundingBox;
  const y0=bb.min.y+(bb.max.y-bb.min.y)*.3,y1=bb.min.y+(bb.max.y-bb.min.y)*.45;
  const v=new T.Vector3(),pts=[];
  for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i);if(v.y>=y0&&v.y<=y1){v.applyMatrix4(matrix);pts.push(v.x,v.y,v.z);}}
  if(pts.length<6)return null;
  const band=fitBox(pts),top=new T.Vector3(0,bb.max.y,0).applyMatrix4(matrix).y,foot=new T.Vector3(0,bb.min.y,0).applyMatrix4(matrix).y;
  return {shape:'cyl',x:band.x,z:band.z,r:Math.max(band.w,band.d)/2,bottom:foot,h:top,trunk:Math.max(band.w,band.d)};
}
export {boxFromMatrix,fitBox,worldTriangles,triangleParts,partPoints,sampleTriangles,hull2d,minRect};

/** Chapter-wide pass per family: neighbouring boxes with the same turn and tops within 0.3 m join while the joint
 * box adds under 15 % air (rail runs, tile rows, stacked column pieces). */
export function joinNeighbours(boxes,{tight=1.15,tolTop=.3,cell=8}={}){
  const out=boxes.slice(),alive=out.map(()=>true),grid=new Map();
  const key=(i,k)=>i*100003+k,cellsOf=b=>{const r=Math.hypot(b.w,b.d)/2+1,list=[];
    for(let i=Math.floor((b.x-r)/cell);i<=Math.floor((b.x+r)/cell);i++)for(let k=Math.floor((b.z-r)/cell);k<=Math.floor((b.z+r)/cell);k++)list.push(key(i,k));return list;};
  const add=n=>{for(const c of cellsOf(out[n]))(grid.get(c)??grid.set(c,[]).get(c)).push(n);};
  out.forEach((b,n)=>{if(b.shape==='box')add(n);});
  let merged=true,rounds=0;
  while(merged&&rounds++<8){
    merged=false;
    for(let n=0;n<out.length;n++){
      if(!alive[n]||out[n].shape!=='box')continue;
      const a=out[n],seen=new Set();
      for(const c of cellsOf(a))for(const m of grid.get(c)??[]){
        if(m===n||!alive[m]||seen.has(m))continue;seen.add(m);
        const b=out[m];
        if(b.family!==a.family||Math.abs(Math.sin((b.yaw??0)-(a.yaw??0)))>.03||Math.abs(b.h-a.h)>tolTop)continue;
        const u=unionBox(a,b);
        if(vol(u)>tight*(vol(a)+vol(b))||Math.abs(u.h-Math.max(a.h,b.h))>tolTop)continue;
        out[n]={...a,...u,shape:'box',family:a.family,slide:a.slide};alive[m]=false;add(n);merged=true;break;
      }
    }
  }
  return out.filter((b,n)=>alive[n]);
}

/** COLLIDE-3: join boxes that continue one another (road barriers, rails, girders built per 10 m segment) into one
 * long box: same direction within `yaw` rad, same cross-section within `size`, bottoms and tops within `vert`, on one
 * line within `lat` (both ends of the joined piece), end to end within `gap`. Other boxes pass through unchanged. */
export function chainMerge(boxes,{yaw=.03,gap=1.5,lat=.5,vert=.5,size=.6,maxLen=600,minAspect=1.5}={}){
  const items=boxes.map(b=>{
    const y=b.yaw??0,along=(b.w??0)>=(b.d??0),L=Math.max(b.w,b.d),W=Math.min(b.w,b.d);
    const u=along?{x:Math.cos(y),z:-Math.sin(y)}:{x:Math.sin(y),z:Math.cos(y)};
    return {b,u,L,W,cx:b.x,cz:b.z,bottom:b.bottom,h:b.h,alive:b.shape==='box'&&L>=W*minAspect};
  });
  const sin=Math.sin(yaw);
  const tryJoin=(A,B)=>{
    let ux=B.u.x,uz=B.u.z;if(ux*A.u.x+uz*A.u.z<0){ux=-ux;uz=-uz;}
    if(Math.abs(A.u.x*uz-A.u.z*ux)>sin)return null;
    if(Math.abs(A.W-B.W)>size||Math.abs(A.bottom-B.bottom)>vert||Math.abs(A.h-B.h)>vert)return null;
    const nx=-A.u.z,nz=A.u.x,dx=B.cx-A.cx,dz=B.cz-A.cz;
    const t=dx*A.u.x+dz*A.u.z,off=dx*nx+dz*nz;
    // both ends of B on A's line
    const e1=off+(ux*nx+uz*nz)*B.L/2,e2=off-(ux*nx+uz*nz)*B.L/2;
    if(Math.abs(e1)>lat||Math.abs(e2)>lat)return null;
    const lo=Math.min(-A.L/2,t-B.L/2),hi=Math.max(A.L/2,t+B.L/2);
    if(Math.max(-A.L/2,t-B.L/2)-Math.min(A.L/2,t+B.L/2)>gap||hi-lo>maxLen)return null;
    const mid=(lo+hi)/2,shift=Math.max(Math.abs(e1),Math.abs(e2))/2*Math.sign(off||1);
    return {u:A.u,L:hi-lo,W:Math.max(A.W,B.W)+Math.abs(shift),cx:A.cx+A.u.x*mid+nx*shift/2,cz:A.cz+A.u.z*mid+nz*shift/2,
      bottom:Math.min(A.bottom,B.bottom),h:Math.max(A.h,B.h),alive:true,b:A.b};
  };
  for(let round=0;round<12;round++){
    let joined=0;
    const live=items.filter(i=>i.alive);
    // Bucket by direction and coarse position so the pass stays near-linear.
    const key=i=>Math.round(Math.atan2(i.u.z,i.u.x)%Math.PI/yaw/2);
    const groups=new Map();for(const i of live){const k=key(i);(groups.get(k)??groups.set(k,[]).get(k)).push(i);}
    for(const list of groups.values()){
      list.sort((p,q)=>(p.cx*p.u.x+p.cz*p.u.z)-(q.cx*q.u.x+q.cz*q.u.z));
      for(let i=0;i<list.length;i++){const A=list[i];if(!A.alive)continue;
        for(let j=i+1;j<list.length&&j<i+40;j++){const B=list[j];if(!B.alive)continue;
          const m=tryJoin(A,B);if(!m)continue;Object.assign(A,m);B.alive=false;B.dead=true;joined++;}}
    }
    if(!joined)break;
  }
  const out=[];
  for(const i of items){
    if(i.dead)continue;
    if(!i.alive||i.L===Math.max(i.b.w,i.b.d)&&i.cx===i.b.x&&i.cz===i.b.z){out.push(i.b);continue;}
    out.push({...i.b,x:i.cx,z:i.cz,w:i.L,d:i.W,bottom:i.bottom,h:i.h,yaw:Math.atan2(-i.u.z,i.u.x)});
  }
  return out;
}

/** COLLIDE-4: long sloped sheets (canyon walls). Split at the widest empty strip across the long axis (the open middle);
 * per `seg` m along each side, height bands of `step` m; a band joins the one above it while the joined strip stays
 * within `thick`+1 m across (a steep face). Each band is one box fitted to its own strip of the sheet (turned with
 * it, at least `thick` m through), so the boxes follow the face like a staircase and the canyon stays open. */
export function terracesOf(points,{seg=20,step=12,thick=2}={}){
  const all=fitBox(points),c=Math.cos(all.yaw),s=Math.sin(all.yaw),alongU=all.w>=all.d;
  const loc=[];
  for(let i=0;i<points.length;i+=3){
    const dx=points[i]-all.x,dz=points[i+2]-all.z,u=dx*c-dz*s,v=dx*s+dz*c;
    loc.push(alongU?[u,v,points[i+1],i]:[v,u,points[i+1],i]);
  }
  if(loc.length<3)return [];
  const across=loc.map(p=>p[1]).sort((p,q)=>p-q);
  let cut=0,widest=-1;
  for(let i=1;i<across.length;i++)if(across[i]-across[i-1]>widest){widest=across[i]-across[i-1];cut=(across[i]+across[i-1])/2;}
  let A0=Infinity;for(const p of loc)A0=Math.min(A0,p[0]);
  const out=[],pts=list=>{const r=[];for(const p of list)r.push(points[p[3]],points[p[3]+1],points[p[3]+2]);return r;};
  for(const side of [-1,1]){
    const cells=new Map();
    for(const p of loc){
      if((p[1]>cut?1:-1)!==side)continue;
      const k=Math.floor((p[0]-A0)/seg);(cells.get(k)??cells.set(k,[]).get(k)).push(p);
    }
    for(const list of cells.values()){
      if(list.length<3)continue;
      let y0=Infinity,y1=-Infinity;for(const p of list){y0=Math.min(y0,p[2]);y1=Math.max(y1,p[2]);}
      const n=Math.max(1,Math.ceil((y1-y0)/step)),bands=Array.from({length:n},()=>[]);
      for(const p of list)bands[Math.min(n-1,Math.floor((p[2]-y0)/step))].push(p);
      let run=[];
      const flush=()=>{if(run.length>=3){const b=fitBox(pts(run));if(Math.min(b.w,b.d)<thick){if(b.w<b.d)b.w=thick;else b.d=thick;}out.push(b);}run=[];};
      for(const band of bands){
        if(!band.length)continue;
        if(run.length){const b=fitBox(pts(run.concat(band)));if(Math.min(b.w,b.d)>thick+1)flush();}
        run=run.concat(band);
      }
      flush();
    }
  }
  return out;
}

// ---- COLLIDE-5: tilted boxes and cone shells ---------------------------------------------------------------------
const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm3=a=>{const n=Math.hypot(...a)||1;return [a[0]/n,a[1]/n,a[2]/n];};
/** Box of one connected part from its own face directions (a drawn box turned on any axis): the largest-area face
 * normal, then the largest one square to it, then their cross product; extents from the vertices. Returns the tilt
 * collider {shape:'tilt', x,y,z, sx,sy,sz, rx,ry,rz (three.js Euler XYZ)} with `upright` true when one axis is within
 * `upright` radians of vertical (an ordinary yawed box), plus the footprint fields the extractor's filters read. */
export function obbOf(tri,list,{upright=.02,minThick=.3}={}){
  const normals=[];
  for(const t of list){const o=t*9,u=[tri[o+3]-tri[o],tri[o+4]-tri[o+1],tri[o+5]-tri[o+2]],v=[tri[o+6]-tri[o],tri[o+7]-tri[o+1],tri[o+8]-tri[o+2]];
    const c=cross3(u,v),a=Math.hypot(...c)/2;if(a>1e-6)normals.push([c[0]/(2*a),c[1]/(2*a),c[2]/(2*a),a]);}
  if(!normals.length)return null;
  const cluster=(pick)=>{let best=null,bestA=-1;
    for(const n of normals){if(!pick(n))continue;let a=0;for(const m of normals)if(pick(m)&&Math.abs(dot3(n,m))>.9994)a+=m[3];if(a>bestA){bestA=a;best=n;}}
    if(!best)return null;let s=[0,0,0];for(const m of normals)if(Math.abs(dot3(best,m))>.9994){const sg=Math.sign(dot3(best,m));s=[s[0]+sg*m[0]*m[3],s[1]+sg*m[1]*m[3],s[2]+sg*m[2]*m[3]];}
    return norm3(s);};
  const A=cluster(()=>true);
  let B=cluster(n=>Math.abs(dot3(n,A))<.035);
  const pts=partPoints(tri,list);
  if(!B){// one face direction (a sheet): the sides of its smallest enclosing rectangle within its plane
    const P=norm3(Math.abs(A[1])<.9?cross3(A,[0,1,0]):cross3(A,[1,0,0])),Q=cross3(A,P),flat=new Float64Array(pts.length/3*2);
    for(let i=0,j=0;i<pts.length;i+=3,j+=2){const p=[pts[i],pts[i+1],pts[i+2]];flat[j]=dot3(p,P);flat[j+1]=dot3(p,Q);}
    const rect=minRect(hull2d(flat));if(!rect)return null;
    // minRect's long side u = (cos yaw, -sin yaw) in its (first, second) coordinates
    const u0=Math.cos(rect.yaw),u1=-Math.sin(rect.yaw);B=norm3([P[0]*u0+Q[0]*u1,P[1]*u0+Q[1]*u1,P[2]*u0+Q[2]*u1]);
  }
  B=norm3([B[0]-dot3(B,A)*A[0],B[1]-dot3(B,A)*A[1],B[2]-dot3(B,A)*A[2]]);
  const C=cross3(A,B);
  // Local y = the most vertical axis (pointing up), local x = the next, local z = x cross y (a proper rotation).
  const axes=[A,B,C].sort((p,q)=>Math.abs(q[1])-Math.abs(p[1]));
  const Y=axes[0][1]<0?axes[0].map(v=>-v):axes[0],X=axes[1],Z=cross3(X,Y);
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<pts.length;i+=3){const p=[pts[i],pts[i+1],pts[i+2]];[X,Y,Z].forEach((a,k)=>{const v=dot3(a,p);if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;});}
  const size=[0,1,2].map(k=>Math.max(minThick,hi[k]-lo[k])),mid=[0,1,2].map(k=>(hi[k]+lo[k])/2);
  const c=[0,1,2].map(j=>X[j]*mid[0]+Y[j]*mid[1]+Z[j]*mid[2]);
  // Euler XYZ from the rotation matrix whose columns are X, Y, Z (three.js Euler.setFromRotationMatrix).
  const m13=Z[0],ry=Math.asin(Math.max(-1,Math.min(1,m13)));
  const rx=Math.abs(m13)<.9999999?Math.atan2(-Z[1],Z[2]):Math.atan2(Y[2],Y[1]),rz=Math.abs(m13)<.9999999?Math.atan2(-Y[0],X[0]):0;
  const fx=Math.abs(X[0])*size[0]/2+Math.abs(Y[0])*size[1]/2+Math.abs(Z[0])*size[2]/2;
  const fy=Math.abs(X[1])*size[0]/2+Math.abs(Y[1])*size[1]/2+Math.abs(Z[1])*size[2]/2;
  const fz=Math.abs(X[2])*size[0]/2+Math.abs(Y[2])*size[1]/2+Math.abs(Z[2])*size[2]/2;
  return {shape:'tilt',x:c[0],y:c[1],z:c[2],sx:size[0],sy:size[1],sz:size[2],rx,ry,rz,axes:[X,Y,Z],upright:Y[1]>Math.cos(upright),
    w:2*fx,d:2*fz,bottom:c[1]-fy,h:c[1]+fy,yaw:0};
}
const tiltVol=t=>t.sx*t.sy*t.sz;
// Union of two tilted boxes in the frame of a (same axes): returns the joined box.
function tiltUnion(a,b){
  const [X,Y,Z]=a.axes,lo=[],hi=[];
  for(const t of [a,b])for(const u of [-1,1])for(const v of [-1,1])for(const w of [-1,1]){
    const p=[0,1,2].map(j=>[t.x,t.y,t.z][j]+t.axes[0][j]*u*t.sx/2+t.axes[1][j]*v*t.sy/2+t.axes[2][j]*w*t.sz/2);
    [X,Y,Z].forEach((ax,k)=>{const q=dot3(ax,p);lo[k]=Math.min(lo[k]??Infinity,q);hi[k]=Math.max(hi[k]??-Infinity,q);});
  }
  const size=[0,1,2].map(k=>hi[k]-lo[k]),mid=[0,1,2].map(k=>(hi[k]+lo[k])/2),c=[0,1,2].map(j=>X[j]*mid[0]+Y[j]*mid[1]+Z[j]*mid[2]);
  const fx=Math.abs(X[0])*size[0]/2+Math.abs(Y[0])*size[1]/2+Math.abs(Z[0])*size[2]/2,fy=Math.abs(X[1])*size[0]/2+Math.abs(Y[1])*size[1]/2+Math.abs(Z[1])*size[2]/2;
  const fz=Math.abs(X[2])*size[0]/2+Math.abs(Y[2])*size[1]/2+Math.abs(Z[2])*size[2]/2;
  return {...a,x:c[0],y:c[1],z:c[2],sx:size[0],sy:size[1],sz:size[2],w:2*fx,d:2*fz,bottom:c[1]-fy,h:c[1]+fy};
}
const sameAxes=(a,b)=>a.axes.every(ax=>b.axes.some(bx=>Math.abs(dot3(ax,bx))>.99996));
/** Join tilted boxes of the same turn: a small one mostly inside a bigger one is absorbed, and a pair whose joint
 * box adds little air (a trim strip on its rib, plates continuing one another) merges (as mergeParts does). */
export function mergeTilts(list,{tight=1.18,gap=1}={}){
  let out=list.slice().sort((p,q)=>tiltVol(q)-tiltVol(p));
  for(let round=0;round<8;round++){
    let merged=false;
    for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){
      const a=out[i],b=out[j];
      if(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)-(Math.hypot(a.sx,a.sy,a.sz)+Math.hypot(b.sx,b.sy,b.sz))/2>gap)continue;
      if(!sameAxes(a,b))continue;
      const u=tiltUnion(a,b);
      if(tiltVol(u)<=tight*(tiltVol(a)+tiltVol(b))||tiltVol(u)<=tiltVol(a)*1.03){
        if(a.samples||b.samples){const m=new Float64Array((a.samples?.length??0)+(b.samples?.length??0));m.set(a.samples??[]);m.set(b.samples??[],a.samples?.length??0);u.samples=m;}
        out[i]=u;out.splice(j,1);j--;merged=true;}
    }
    if(!merged)break;
  }
  return out;
}
/** A big round sheet (a cone roof welded into one part): its vertices sit on horizontal rings around one axis.
 * Consecutive rings make one shell each (mid-surface radius between the polygon's corners and its edge midpoints,
 * normal thickness t). Returns null when the part is not such a sheet. */
export function conesOf(tri,list,{t=1,minRing=8,round=.03}={}){
  const pts=partPoints(tri,list);
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(let i=0;i<pts.length;i+=3){x0=Math.min(x0,pts[i]);x1=Math.max(x1,pts[i]);z0=Math.min(z0,pts[i+2]);z1=Math.max(z1,pts[i+2]);}
  const cx=(x0+x1)/2,cz=(z0+z1)/2,rings=new Map();
  for(let i=0;i<pts.length;i+=3){
    const k=Math.round(pts[i+1]/.05),d=Math.hypot(pts[i]-cx,pts[i+2]-cz),a=Math.round(Math.atan2(pts[i]-cx,pts[i+2]-cz)*1e3);
    const r=rings.get(k)??rings.set(k,{y:pts[i+1],d:[],a:new Set()}).get(k);r.d.push(d);r.a.add(a);
  }
  const list2=[...rings.values()].filter(r=>r.a.size>=minRing).map(r=>{const lo=Math.min(...r.d),hi=Math.max(...r.d);return {y:r.y,lo,hi,n:r.a.size};});
  if(list2.length<2||list2.some(r=>r.hi-r.lo>round*r.hi))return null;
  // Every vertex of the sheet lies on one of the rings.
  const ys=new Set(list2.map(r=>Math.round(r.y/.05)));
  for(let i=1;i<pts.length;i+=3)if(!ys.has(Math.round(pts[i]/.05)))return null;
  list2.sort((p,q)=>p.y-q.y);
  const mid=r=>r.hi*(1+Math.cos(Math.PI/r.n))/2,out=[];
  for(let j=0;j+1<list2.length;j++){
    const a=list2[j],b=list2[j+1];
    out.push({shape:'shell',x:cx,z:cz,bottom:a.y,h:b.y,r0:mid(a),r1:mid(b),t,w:2*Math.max(a.hi,b.hi),d:2*Math.max(a.hi,b.hi),yaw:0});
  }
  return out;
}

/** COLLIDE-4: one sloped plate or beam (a roof panel, a tilted rib). Along its downhill axis (from a plane fit), cut it
 * into pieces whose height range stays within `step` m (or whose length stays within `thick` m on a steep face);
 * one fitted box per piece, so a box's top stays within `step` m of the slope it sits under. */
export function stepsOf(points,{step=4,thick=3}={}){
  const all=fitBox(points),c=Math.cos(all.yaw),s=Math.sin(all.yaw),n=points.length/3;
  if(n<3)return [all];
  let su=0,sv=0,sy=0,suu=0,svv=0,suv=0,suy=0,svy=0;const loc=new Float64Array(n*3);
  for(let i=0;i<n;i++){
    const dx=points[3*i]-all.x,dz=points[3*i+2]-all.z,u=dx*c-dz*s,v=dx*s+dz*c,y=points[3*i+1];
    loc[3*i]=u;loc[3*i+1]=v;loc[3*i+2]=y;su+=u;sv+=v;sy+=y;suu+=u*u;svv+=v*v;suv+=u*v;suy+=u*y;svy+=v*y;
  }
  // least squares y = a u + b v + k (centred)
  const mu=su/n,mv=sv/n,my=sy/n,cuu=suu/n-mu*mu,cvv=svv/n-mv*mv,cuv=suv/n-mu*mv,cuy=suy/n-mu*my,cvy=svy/n-mv*my;
  const det=cuu*cvv-cuv*cuv;
  const a=det>1e-9?(cuy*cvv-cvy*cuv)/det:0,b=det>1e-9?(cvy*cuu-cuy*cuv)/det:0;
  const g=Math.hypot(a,b);
  if(g<.02)return [all];
  const du=a/g,dv=b/g,order=[...Array(n).keys()].map(i=>[loc[3*i]*du+loc[3*i+1]*dv,i]).sort((p,q)=>p[0]-q[0]);
  const out=[];let group=[],t0=0,y0=Infinity,y1=-Infinity;
  const flush=()=>{if(group.length>=3){const p=[];for(const i of group)p.push(points[3*i],points[3*i+1],points[3*i+2]);out.push(fitBox(p));}group=[];y0=Infinity;y1=-Infinity;};
  for(const [t,i] of order){
    const y=loc[3*i+2];
    if(group.length&&Math.max(y1,y)-Math.min(y0,y)>step&&t-t0>thick)flush();
    if(!group.length)t0=t;
    group.push(i);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  flush();
  return out.length?out:[all];
}
