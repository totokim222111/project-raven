// COLLIDE-2: shared checks. Surface cells of everything drawn, and colliders whose faces have no picture near.
import {worldTriangles,sampleTriangles} from './fit.mjs';

/** 2 m cells holding a drawn solid surface (every solid-looking mesh, any family). */
export function surfaceCells(T,meshes){
  const cells=new Set();
  for(const rec of meshes){
    if(!rec.solid||rec.moving)continue;
    for(const {matrix} of rec.instanced?rec.matrices:rec.matrices.slice(0,1)){
      const pts=sampleTriangles(worldTriangles(T,rec.mesh,matrix),1);
      for(let i=0;i<pts.length;i+=3)cells.add(Math.floor(pts[i]/2)+','+Math.floor(pts[i+1]/2)+','+Math.floor(pts[i+2]/2));
    }
  }
  return cells;
}
export function nearCells(cells,x,y,z){
  const X=Math.floor(x/2),Y=Math.floor(y/2),Z=Math.floor(z/2);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++)if(cells.has((X+a)+','+(Y+b)+','+(Z+c)))return true;
  return false;
}
/** Share of a collider's visible faces with a drawn surface within one cell (null if no face is exposed). */
/** COLLIDE-5: points on the faces of a tilted box (all six) or a shell (outer and inner face, both ends). */
export function formSamples(r){
  const out=[];
  if(r.form===1){
    const at=(u,v,w)=>out.push([0,1,2].map(k=>[r.x,r.y,r.z][k]+[r.ax,r.ay,r.az][k].reduce((n,a,i)=>n+a*[u,v,w][i]*r.e[i],0)));
    for(let i=0;i<3;i++)for(const f of [-1,1])for(let s=-.8;s<=.81;s+=.4)for(let t=-.8;t<=.81;t+=.4){
      const p=[0,0,0];p[i]=f;p[(i+1)%3]=s;p[(i+2)%3]=t;at(...p);}
    return out;
  }
  if(r.form===2){
    const n=48;
    for(let j=0;j<n;j++){const a=j/n*2*Math.PI,sx=Math.sin(a),sz=Math.cos(a);
      for(const u of [.05,.2,.35,.5,.65,.8,.95]){const y=r.bottom+(r.h-r.bottom)*u,R=r.r0+r.k*(y-r.bottom);
        for(const s of [-1,1]){const d=Math.max(0,R+s*r.ht);out.push([r.x+sx*d,y,r.z+sz*d]);}}}
  }
  return out;
}
export function faceSeen(space,stage,r,cells,ground){
  const L=stage.limits,samples=r.form?formSamples(r):[];
  const at=(lx,ly,lz)=>{const k=r.taper===1?1:1-(1-r.taper)*Math.max(0,Math.min(1,(ly-r.bottom)/Math.max(.01,r.h-r.bottom)));
    const X=lx*k,Z=lz*k;samples.push([r.x+X*r.c+Z*r.s,ly,r.z-X*r.s+Z*r.c]);};
  if(!r.form)for(const f of [-1,1])for(let t=-.8;t<=.81;t+=.4)for(let u=.15;u<=.86;u+=.35){const y=r.bottom+(r.h-r.bottom)*u;
    if(r.shape==='cyl'){const a=(f*.5+t*.25+.25)*Math.PI*2;samples.push([r.x+Math.cos(a)*r.r,y,r.z+Math.sin(a)*r.r]);}
    else{at(f*r.hx,y,t*r.hz);at(t*r.hx,y,f*r.hz);}}
  if(!r.form)for(let t=-.8;t<=.81;t+=.4)for(let u=-.8;u<=.81;u+=.4)at(t*r.hx*.9,r.h,u*r.hz*.9);
  // Faces under the ground, outside the flight space or against a neighbouring collider are hidden by nature.
  const neighbour=(x,y,z)=>{let hit=false;space.forSolidsNear(stage,x-.4,z-.4,x+.4,z+.4,o=>{if(o!==r&&space.solidEntry({x,y,z},{x,y,z},o,.4)!==Infinity){hit=true;return false;}});return hit;};
  const live=samples.filter(([x,y,z])=>y>ground(x,z)+.4&&y<=L.ceiling&&Math.abs(x)<=L.x&&Math.abs(z)<=L.z&&!neighbour(x,y,z));
  if(!live.length)return null;
  return live.filter(p=>nearCells(cells,...p)).length/live.length;
}
/** Share of a box's face samples within 2 m of the given surface points (1 = the faces sit on the picture). */
export function looseness(b,pts,topOnly=false){
  const cells=new Set();for(let i=0;i<pts.length;i+=3)cells.add(Math.floor(pts[i]/2)+','+Math.floor(pts[i+1]/2)+','+Math.floor(pts[i+2]/2));
  const c=Math.cos(b.yaw??0),s=Math.sin(b.yaw??0),samples=[];
  const at=(lx,y,lz)=>samples.push([b.x+lx*c+lz*s,y,b.z-lx*s+lz*c]);
  if(!topOnly)for(const f of [-1,1])for(let t=-.8;t<=.81;t+=.4)for(let u=.15;u<=.86;u+=.35){const y=b.bottom+(b.h-b.bottom)*u;at(f*b.w/2,y,t*b.d/2);at(t*b.w/2,y,f*b.d/2);}
  for(let t=-.8;t<=.81;t+=.4)for(let u=-.8;u<=.81;u+=.4)at(t*b.w/2*.9,b.h,u*b.d/2*.9);
  return samples.filter(p=>nearCells(cells,...p)).length/samples.length;
}
/** True if (x,y,z) lies on an authored deck (a disk or a ramp): within tol, or 3 % of the deck's size below and
 * around it (the drawn rim and the truss under a 200 m ring deck belong to that deck), and 0.6 m above its top. */
export function decks(s,x,y,z,tol=.6){
  for(const d of s.disks??[]){const k=Math.max(tol,.06*d.radius);
    if(Math.hypot(x-d.x,z-d.z)<d.radius+k&&y>d.height-d.depth-k&&y<d.height+Math.max(tol,.6))return true;}
  for(const r of s.ramps??[]){const px=x-r.a.x,pz=z-r.a.z,al=px*r.dx+pz*r.dz,sd=px*r.dz-pz*r.dx,top=r.a.height+al*r.grade;
    const k=Math.max(tol,.03*r.length);
    if(al>-k&&al<r.length+k&&Math.abs(sd)<r.width/2+Math.max(tol,.03*r.width)+.2&&y<top+Math.max(tol,.6)&&y>top-(r.depth??4)-k)return true;}
  return false;
}
/** Highest authored deck top (disk or ramp) under (x,z) at or below height y: a walkable surface for the knee rule. */
export function deckTop(s,x,z,y){
  let top=-Infinity;
  for(const d of s.disks??[])if(Math.hypot(x-d.x,z-d.z)<d.radius&&d.height<=y+.5)top=Math.max(top,d.height);
  for(const r of s.ramps??[]){const px=x-r.a.x,pz=z-r.a.z,al=px*r.dx+pz*r.dz,sd=px*r.dz-pz*r.dx;
    if(al>=-1&&al<=r.length+1&&Math.abs(sd)<=r.width/2+1){const t=r.a.height+Math.max(0,Math.min(r.length,al))*r.grade;if(t<=y+.5)top=Math.max(top,t);}}
  return top;
}
/** Highest rise of a part above the walkable surface under each of its points (ground, disk or ramp). */
export function rise(s,ground,pts){
  let best=-Infinity;const step=3*Math.max(1,Math.floor(pts.length/3/200));
  for(let i=0;i<pts.length;i+=step){const x=pts[i],y=pts[i+1],z=pts[i+2];best=Math.max(best,y-Math.max(ground(x,z),deckTop(s,x,z,y)));}
  return best;
}
