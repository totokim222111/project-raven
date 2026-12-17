// COLLIDE-2: small geometric fits for one object = one collider (or a few).
// Yaw follows three.js rotation.y: local +x maps to world (cos yaw, -sin yaw) on (x, z).

/** Convex hull of 2D points [x0,z0,x1,z1,...] (Andrew monotone chain), as [[x,z],...] counter-clockwise. */
export function hull2d(flat){
  const pts=[];for(let i=0;i<flat.length;i+=2)pts.push([flat[i],flat[i+1]]);
  pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const uniq=pts.filter((p,i)=>i===0||p[0]!==pts[i-1][0]||p[1]!==pts[i-1][1]);
  if(uniq.length<3)return uniq;
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const lower=[],upper=[];
  for(const p of uniq){while(lower.length>=2&&cross(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p);}
  for(let i=uniq.length-1;i>=0;i--){const p=uniq[i];while(upper.length>=2&&cross(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p);}
  upper.pop();lower.pop();
  return lower.concat(upper);
}
export function hullArea(h){let a=0;for(let i=0;i<h.length;i++){const p=h[i],q=h[(i+1)%h.length];a+=p[0]*q[1]-q[0]*p[1];}return Math.abs(a)/2;}

/** Minimum-area enclosing rectangle of a hull (rotating edges). Returns {x,z,w,d,yaw}. */
export function minRect(h){
  if(h.length===0)return null;
  if(h.length<3){
    const xs=h.map(p=>p[0]),zs=h.map(p=>p[1]);
    return {x:(Math.min(...xs)+Math.max(...xs))/2,z:(Math.min(...zs)+Math.max(...zs))/2,w:Math.max(...xs)-Math.min(...xs),d:Math.max(...zs)-Math.min(...zs),yaw:0};
  }
  let best=null;
  const tryAxis=(ux,uz)=>{
    const vx=-uz,vz=ux;let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
    for(const [x,z] of h){const a=x*ux+z*uz,b=x*vx+z*vz;if(a<a0)a0=a;if(a>a1)a1=a;if(b<b0)b0=b;if(b>b1)b1=b;}
    const area=(a1-a0)*(b1-b0);
    if(!best||area<best.area-1e-6){
      const ca=(a0+a1)/2,cb=(b0+b1)/2;
      best={area,x:ca*ux+cb*vx,z:ca*uz+cb*vz,w:a1-a0,d:b1-b0,ux,uz};
    }
  };
  tryAxis(1,0);// axis-aligned first wins ties
  for(let i=0;i<h.length;i++){
    const p=h[i],q=h[(i+1)%h.length],dx=q[0]-p[0],dz=q[1]-p[1],n=Math.hypot(dx,dz);
    if(n<1e-9)continue;tryAxis(dx/n,dz/n);
  }
  // Canonical yaw in (-pi/2, pi/2]: swap axes so |yaw| <= pi/4 when possible.
  let {x,z,w,d,ux,uz}=best;
  let yaw=Math.atan2(-uz,ux);
  const wrapHalf=a=>{while(a>Math.PI/2)a-=Math.PI;while(a<=-Math.PI/2)a+=Math.PI;return a;};
  yaw=wrapHalf(yaw);
  if(Math.abs(yaw)>Math.PI/4+1e-9){yaw=wrapHalf(yaw+Math.PI/2);[w,d]=[d,w];}
  if(Math.abs(yaw)<1e-4)yaw=0;
  return {x,z,w,d,yaw};
}

/** OBB of world points (Float64Array or array xyz...). */
export function fitBox(points){
  let y0=Infinity,y1=-Infinity;const flat=new Float64Array(points.length/3*2);
  for(let i=0,j=0;i<points.length;i+=3,j+=2){flat[j]=points[i];flat[j+1]=points[i+2];const y=points[i+1];if(y<y0)y0=y;if(y>y1)y1=y;}
  const h=hull2d(flat),r=minRect(h);
  return r&&{...r,bottom:y0,h:y1,hullArea:hullArea(h)};
}

/** Box from 8 world corners of a transformed local box (instance or mesh bounds). */
export function boxFromMatrix(T,min,max,matrix){
  const pts=[],v=new T.Vector3();
  for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){v.set(x,y,z).applyMatrix4(matrix);pts.push(v.x,v.y,v.z);}
  return fitBox(pts);
}

/** World-space triangles of a mesh (one matrix) as Float64Array [ax,ay,az,bx,by,bz,cx,cy,cz,...]. */
export function worldTriangles(T,mesh,matrix){
  const g=mesh.geometry,pos=g.attributes.position,idx=g.index;
  if(!pos)return new Float64Array(0);
  const tris=idx?idx.count/3:pos.count/3,out=new Float64Array(tris*9),v=new T.Vector3();
  for(let t=0;t<tris;t++)for(let k=0;k<3;k++){
    v.fromBufferAttribute(pos,idx?idx.getX(t*3+k):t*3+k).applyMatrix4(matrix);
    out[t*9+k*3]=v.x;out[t*9+k*3+1]=v.y;out[t*9+k*3+2]=v.z;
  }
  return out;
}
/** Points spread over triangles about `step` metres apart (vertices included), Float64Array xyz. */
export function sampleTriangles(tri,step=1,list=null){
  const pts=[];
  for(let t=0;t<tri.length;t+=9){
    if(list&&!list.has(t/9))continue;
    const ax=tri[t],ay=tri[t+1],az=tri[t+2],bx=tri[t+3],by=tri[t+4],bz=tri[t+5],cx=tri[t+6],cy=tri[t+7],cz=tri[t+8];
    const span=Math.max(Math.hypot(bx-ax,by-ay,bz-az),Math.hypot(cx-bx,cy-by,cz-bz),Math.hypot(ax-cx,ay-cy,az-cz));
    const n=Math.min(200,Math.max(1,Math.ceil(span/step)));
    for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
      const u=i/n,w=j/n,v=1-u-w;
      pts.push(ax*v+bx*u+cx*w,ay*v+by*u+cy*w,az*v+bz*u+cz*w);
    }
  }
  return Float64Array.from(pts);
}
/** Connected parts of a triangle soup (triangles sharing a welded vertex), as arrays of triangle indices. */
export function triangleParts(tri,{weld=.02}={}){
  const tris=tri.length/9,key=new Map(),parent=new Int32Array(tris);
  for(let i=0;i<tris;i++)parent[i]=i;
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  for(let t=0;t<tris;t++)for(let k=0;k<3;k++){
    const o=t*9+k*3,id=Math.round(tri[o]/weld)+','+Math.round(tri[o+1]/weld)+','+Math.round(tri[o+2]/weld);
    const other=key.get(id);
    if(other==null)key.set(id,t);else{const a=find(t),b=find(other);if(a!==b)parent[a]=b;}
  }
  const groups=new Map();
  for(let t=0;t<tris;t++){const r=find(t);let list=groups.get(r);if(!list)groups.set(r,list=[]);list.push(t);}
  return [...groups.values()];
}
/** Vertices of the listed triangles, Float64Array xyz. */
export function partPoints(tri,list){
  const p=new Float64Array(list.length*9);
  list.forEach((t,j)=>{for(let k=0;k<9;k++)p[j*9+k]=tri[t*9+k];});
  return p;
}

/** Fraction of box a's volume inside box b grown by pad (sampled on a 4x3x4 lattice). */
export function insideFraction(a,b,pad=0){
  let inside=0,total=0;
  const ca=Math.cos(a.yaw??0),sa=Math.sin(a.yaw??0),cb=Math.cos(b.yaw??0),sb=Math.sin(b.yaw??0);
  for(const u of [-.4,-.13,.13,.4])for(const t of [.1,.5,.9])for(const w of [-.4,-.13,.13,.4]){
    const lx=u*a.w,lz=w*a.d,x=a.x+lx*ca+lz*sa,z=a.z-lx*sa+lz*ca,y=a.bottom+(a.h-a.bottom)*t;
    const bx=(x-b.x)*cb-(z-b.z)*sb,bz=(x-b.x)*sb+(z-b.z)*cb;
    total++;
    if(Math.abs(bx)<=b.w/2+pad&&Math.abs(bz)<=b.d/2+pad&&y>=b.bottom-pad&&y<=b.h+pad)inside++;
  }
  return inside/total;
}
/** Surface area of the listed triangles. */
export function partArea(tri,list){
  let a=0;
  for(const t of list){const o=t*9,ux=tri[o+3]-tri[o],uy=tri[o+4]-tri[o+1],uz=tri[o+5]-tri[o+2],vx=tri[o+6]-tri[o],vy=tri[o+7]-tri[o+1],vz=tri[o+8]-tri[o+2];
    a+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;}
  return a;
}
/** Excluded by rule: a pole or cable (footprint under 1 m across, or thinner than 1 m and line-like: its surface
 * under 30 % of its long side face, as a slanted cable or a thin post is). */
export function thinPole(box,area){
  if(Math.max(box.w,box.d)<1)return true;
  return Math.min(box.w,box.d)<1&&area<.3*Math.max(box.w,box.d)*Math.max(.1,box.h-box.bottom);
}
