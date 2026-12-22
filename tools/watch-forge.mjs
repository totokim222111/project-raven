// Solid-modelling kit for the patrol fleet. Every primitive is a closed convex
// plate with a real chamfer, owned by one joint, and textured from the trim
// sheet. Three levels are rebuilt from the same drawing, not decimated.
export const coat={frame:2,steel:3,paint:4,accent:5,lens:6,glass:7,rubber:8,lamp:9,alloy:10,jet:11,trim:12};
const square={plate:0,hatch:1,grille:2,works:3,tread:4,bore:5,clean:6,number:7};
const wide={plate:0,hatch:0,grille:2,works:0,tread:0,bore:0,clean:0,number:3,hazard:1,band:3};
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(...a),unit=a=>{const l=len(a)||1;return mul(a,1/l);};
export const lerp=(a,b,t)=>a+(b-a)*t;
function turn([x,y,z],[a=0,b=0,c=0]){
  let s=Math.sin(c),k=Math.cos(c);[x,y]=[x*k-y*s,x*s+y*k];
  s=Math.sin(a);k=Math.cos(a);[y,z]=[y*k-z*s,y*s+z*k];
  s=Math.sin(b);k=Math.cos(b);[x,z]=[x*k+z*s,-x*s+z*k];
  return [x,y,z];
}

export class Forge{
  constructor(level){
    this.level=level;this.tris=[];this.bone=0;this.mask=0;this.part=0;
    this.floor=[0,.030,.066][level];this.chamfer=[0,.060,1][level];
  }
  on(bone,draw){const old=this.bone;this.bone=bone;draw(this);this.bone=old;return this;}
  kit(mask,draw){const old=this.mask;this.mask=mask;draw(this);this.mask=old;return this;}
  // Drop a whole small fitting on a cheaper level. `keep` holds the shapes that carry the silhouette.
  skip(size,o){return !o.keep&&size<this.floor||o.only!=null&&this.level>o.only;}
  face(points,center,c,o={}){
    // Merge coincident corners first. Tapers and cut edges can close to a point.
    const poly=points.filter((p,i)=>len(sub(p,points[(i+1)%points.length]))>1e-5);
    if(poly.length<3)return;
    let n=[0,0,0],mid=[0,0,0];
    for(let i=0;i<poly.length;i++){n=add(n,cross(poly[i],poly[(i+1)%poly.length]));mid=add(mid,mul(poly[i],1/poly.length));}
    if(len(n)<1e-9)return;
    n=unit(n);
    if(dot(n,sub(mid,center))<0){poly.reverse();n=mul(n,-1);}
    const u=Math.abs(n[1])>.93?unit(cross(n,[0,0,-1])):unit(cross([0,1,0],n)),v=cross(n,u);
    let x0=9,x1=-9,y0=9,y1=-9;
    const flat=poly.map(p=>{const x=dot(p,u),y=dot(p,v);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);return [x,y];});
    const w=x1-x0||1,h=y1-y0||1,ratio=w/h,size=Math.sqrt(w*h),name=o.cell??'clean';
    let cell,spin=false,long=false;
    if(o.bevel||size<.026&&!['tread','bore','grille'].includes(name))cell=square.clean;
    else if(ratio>1.62&&wide[name]!=null&&name!=='clean'){cell=wide[name];long=true;}
    else if(ratio<.62&&wide[name]!=null&&name!=='clean'){cell=wide[name];long=spin=true;}
    else cell=square[name]??square.plate;
    const pad=.012,uv=flat.map(([x,y])=>{
      let a=(x-x0)/w,b=1-(y-y0)/h;
      if(spin)[a,b]=[b,1-a];
      a=pad+a*(1-2*pad);b=pad+b*(1-2*pad);
      return long?[(cell%2+a)*.5,.5+((cell>>1)+b)*.25]:[(cell%4+a)*.25,((cell>>2)+b)*.25];
    });
    for(let i=1;i<poly.length-1;i++)this.tris.push({
      p:[poly[0],poly[i],poly[i+1]],n:o.normals?[o.normals(poly[0]),o.normals(poly[i]),o.normals(poly[i+1])]:[n,n,n],
      uv:[uv[0],uv[i],uv[i+1]],bone:this.bone,mask:this.mask,coat:c,part:this.part,dark:o.dark??1
    });
  }
  // A block with cut edges. `top` narrows the upper face, `lean` shifts it.
  slab([x,y,z],[w,h,d],c,o={}){
    const sorted=[w,h,d].sort((a,b)=>b-a);
    if(this.skip(Math.sqrt(sorted[0]*sorted[1]),o))return this;
    this.part++;
    const b=Math.min(o.cut??.0085,sorted[2]*.34),[tx,tz]=o.top??[1,1],[lx,lz]=o.lean??[0,0],e=[w/2,h/2,d/2];
    const place=([a,q,r])=>{
      const t=(q/e[1]+1)/2;
      const p=turn([a*lerp(1,tx,t)+lx*t,q,r*lerp(1,tz,t)+lz*t],o.rot??[0,0,0]);
      return add(p,[x,y,z]);
    };
    const mid=place([0,0,0]);
    const corners=[];
    const cutting=this.level<2&&sorted[0]>=this.chamfer*(o.keep?.8:1)&&b>.0012;
    for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){
      const s=[sx,sy,sz],k=cutting?b:0;
      corners.push({s,pt:[0,1,2].map(axis=>place(s.map((v,i)=>v*(e[i]-(i===axis?0:k)))))});
    }
    const get=(s,axis)=>corners.find(q=>q.s[0]===s[0]&&q.s[1]===s[1]&&q.s[2]===s[2]).pt[axis];
    for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
      const i=(axis+1)%3,j=(axis+2)%3;
      const loop=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,q])=>{const s=[0,0,0];s[axis]=side;s[i]=a;s[j]=q;return get(s,axis);});
      const cell=typeof o.cell==='string'||o.cell==null?o.cell??'clean':o.cell[axis*2+(side>0?1:0)]??o.cell.all??'clean';
      const tone=o.faces?.[axis*2+(side>0?1:0)]??c;
      this.face(loop,mid,tone,{cell,dark:o.dark});
    }
    if(!cutting)return this;
    for(let axis=0;axis<3;axis++){
      const i=(axis+1)%3,j=(axis+2)%3;
      for(const a of [-1,1])for(const q of [-1,1]){
        const s0=[0,0,0],s1=[0,0,0];s0[axis]=-1;s1[axis]=1;s0[i]=s1[i]=a;s0[j]=s1[j]=q;
        this.face([get(s0,i),get(s1,i),get(s1,j),get(s0,j)],mid,o.edge??c,{bevel:true,dark:o.dark});
      }
    }
    for(const {pt} of corners)this.face(pt,mid,o.edge??c,{bevel:true,dark:o.dark});
    return this;
  }
  // Sections along an axis. Each ring is [position,width,depth,offsetA,offsetB,corner].
  loft(axis,rings,c,o={}){
    const span=Math.abs(rings.at(-1)[0]-rings[0][0]),wide=Math.max(...rings.map(r=>Math.max(r[1],r[2])));
    if(this.skip(Math.sqrt(span*wide),o))return this;
    this.part++;
    const at=o.at??[0,0,0],rot=o.rot??[0,0,0],q=o.basis;
    const hull=(t,a,b)=>q?add(at,add(add(mul(q[0],a),mul(q[1],b)),mul(q[2],t))):
      add(turn(axis==='y'?[a,t,b]:axis==='z'?[a,b,t]:[t,a,b],rot),at);
    const list=[...rings];
    if(this.level<1&&o.cap!==0){
      const b=o.cap??.009;
      const inset=(r,dir)=>[r[0]+dir*b,...r.slice(1)],small=r=>[r[0],Math.max(.001,r[1]-b*1.7),Math.max(.001,r[2]-b*1.7),...r.slice(3)];
      const sign=Math.sign(rings.at(-1)[0]-rings[0][0]);
      list.splice(0,1,small(rings[0]),inset(rings[0],sign));
      list.splice(-1,1,inset(rings.at(-1),-sign),small(rings.at(-1)));
    }
    const loops=list.map(([t,w,d,a=0,b=0,cut=.26])=>{
      const x=w/2,y=d/2,k=this.level>1?0:Math.min(w,d)*cut;
      const q=k?[[-x+k,-y],[x-k,-y],[x,-y+k],[x,y-k],[x-k,y],[-x+k,y],[-x,y-k],[-x,-y+k]]:[[-x,-y],[x,-y],[x,y],[-x,y]];
      return q.map(([i,j])=>hull(t,i+a,j+b));
    });
    // Stencils go on the broadest band only, so a number never wraps onto the chamfers.
    const areas=list.slice(1).map((b,i)=>Math.abs(b[0]-list[i][0])*(b[1]+b[2]+list[i][1]+list[i][2])),broad=areas.indexOf(Math.max(...areas));
    const stencil={number:'plate',hatch:'plate',hazard:'clean',grille:'clean'};
    const n=loops[0].length,mid=l=>mul(l.reduce(add,[0,0,0]),1/l.length);
    for(let i=0;i<loops.length-1;i++){
      const center=mul(add(mid(loops[i]),mid(loops[i+1])),.5);
      for(let j=0;j<n;j++){
        const flat=n===4||j%2===0;
        const which=n===4?[0,3,1,2][j]:({0:0,2:3,4:1,6:2})[j];
        let cell=!flat?'clean':typeof o.cell==='string'||o.cell==null?o.cell??'plate':o.cell[which]??o.cell.all??'plate';
        if(i!==broad)cell=stencil[cell]??cell;
        const tone=o.bands?.[i]??(flat?o.faces?.[which]:null)??c;
        this.face([loops[i][j],loops[i][(j+1)%n],loops[i+1][(j+1)%n],loops[i+1][j]],center,tone,{cell,bevel:!flat,dark:o.dark});
      }
    }
    const core=mul(add(mid(loops[0]),mid(loops.at(-1))),.5);
    this.face(loops[0],core,o.ends??c,{cell:o.endCell??'clean',dark:o.dark});
    this.face(loops.at(-1),core,o.ends??c,{cell:o.endCell??'clean',dark:o.dark});
    return this;
  }
  // A plate built between two joints, with sections given along the bone.
  limb(a,b,rings,c,o={}){
    // Width runs sideways and depth runs forward for every hanging limb.
    const d=sub(b,a),l=len(d),w=mul(d,1/l),u=unit(sub([1,0,0],mul(w,w[0]))),v=cross(w,u);
    return this.loft('z',rings.map(([t,x,y,i=0,j=0,cut])=>[t*l,x,y,i,j,cut]),c,{...o,basis:[u,v,w],at:add(a,o.shift??[0,0,0])});
  }
  // Lathe around a direction. Profile rows are [distance,radius,coat,cell].
  turned(origin,dir,profile,o={}){
    const reach=Math.max(...profile.map(p=>p[1]))*2,span=Math.abs(profile.at(-1)[0]-profile[0][0]);
    if(this.skip(Math.max(reach,Math.sqrt(reach*span)),o))return this;
    this.part++;
    const n=Math.max(4,Math.round((o.sides??12)*[1,.67,.42][this.level]));
    const w=unit(dir),u=unit(cross(Math.abs(w[1])>.9?[0,0,1]:[0,1,0],w)),v=cross(w,u);
    const ring=([t,r])=>Array.from({length:n},(_,i)=>{
      const a=(i+.5)*Math.PI*2/n;return add(add(origin,mul(w,t)),add(mul(u,Math.cos(a)*r),mul(v,Math.sin(a)*r)));
    });
    const rows=profile.map(ring);
    for(let i=0;i<rows.length-1;i++){
      const [t0,r0,c0=coat.steel,cell='clean']=profile[i],[t1,r1]=profile[i+1],inside=o.inside===i||o.inside?.includes?.(i);
      const slope=(r1-r0)*Math.sign(t1-t0)/Math.max(.0001,Math.abs(t1-t0));
      for(let j=0;j<n;j++){
        const q=[rows[i][j],rows[i][(j+1)%n],rows[i+1][(j+1)%n],rows[i+1][j]];
        const axis=add(origin,mul(w,(t0+t1)/2)),face=mul(q.reduce(add,[0,0,0]),1/4);
        // A bore faces its own centre line. A disc looks along the shaft.
        const disc=Math.abs(t1-t0)<Math.abs(r1-r0)*.35;
        const center=disc?add(axis,mul(w,-(o.look?.[i]??1))):inside?add(face,sub(face,axis)):axis;
        const smooth=n>=6&&!disc&&!o.flat;
        const radial=p=>{const s=sub(p,origin),along=dot(s,w),r=unit(sub(s,mul(w,along)));return unit(add(mul(r,inside?-1:1),mul(w,inside?slope:-slope)));};
        this.face(q,center,c0,{cell,dark:o.dark,normals:smooth?radial:null});
      }
    }
    for(const [row,sign,on] of [[rows[0],-1,o.start!==0],[rows.at(-1),1,o.end!==0]])if(on){
      const p=sign<0?profile[0]:profile.at(-1);
      if(p[1]>.001)this.face(row,add(row.reduce(add,[0,0,0]).map(x=>x/n),mul(w,-sign)),(sign<0?o.startCoat:o.endCoat)??p[2]??coat.steel,{cell:o.capCell??'clean',dark:o.dark});
    }
    return this;
  }
  rod(a,b,r,c,o={}){
    const d=sub(b,a);
    if(this.skip(Math.sqrt(len(d)*r*2),o))return this;
    return this.turned(a,d,[[0,r,c],[len(d),o.r2??r,c]],{sides:6,...o,keep:true});
  }
  hose(points,r,c,o={}){
    if(this.level>(o.only??0))return this;
    const curve=t=>{const [a,b,d]=points;return a.map((_,i)=>(1-t)**2*a[i]+2*t*(1-t)*b[i]+t*t*d[i]);};
    const n=o.segments??6;
    for(let i=0;i<n;i++)this.rod(curve(i/n),curve((i+1)/n),r,c,{sides:6,start:i?0:1,end:i<n-1?0:1});
    return this;
  }
  // Bell nozzle: collar, lip and a bright throat you can look into.
  nozzle(at,dir,r,o={}){
    return this.turned(at,dir,[[-r*.9,r*.72,coat.frame],[-r*.35,r*.98,coat.steel],[r*.15,r*.80,coat.steel],
      [r*.95,r*1.16,coat.alloy],[r*.95,r*.96,coat.frame],[-r*.05,r*.60,coat.jet],[-r*.12,r*.05,coat.jet]],
      {sides:14,keep:true,inside:[4],end:0,...o});
  }
  // Axle with a cap on each end.
  hinge([x,y,z],r,half,o={}){
    this.turned([x-half,y,z],[1,0,0],[[0,r*.78,coat.steel],[half*.22,r,coat.frame],[half*1.78,r,coat.steel],[half*2,r*.78,coat.steel]],{sides:12,capCell:'bore',...o});
    if(this.level<1)for(const s of [-1,1])this.turned([x+s*half,y,z],[s,0,0],[[0,r*.46,coat.alloy],[.006,r*.40,coat.alloy]],{sides:8});
    return this;
  }
}

// Ambient occlusion against the bind pose, stored in the length of the normal.
class Tree{
  constructor(tris){
    this.t=tris;const boxes=tris.map(({p})=>[[0,1,2].map(k=>Math.min(p[0][k],p[1][k],p[2][k])),[0,1,2].map(k=>Math.max(p[0][k],p[1][k],p[2][k]))]);
    const build=ids=>{
      const lo=[9,9,9],hi=[-9,-9,-9];
      for(const i of ids)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],boxes[i][0][k]);hi[k]=Math.max(hi[k],boxes[i][1][k]);}
      if(ids.length<9)return {lo,hi,ids};
      const size=sub(hi,lo),axis=size.indexOf(Math.max(...size));
      ids.sort((a,b)=>boxes[a][0][axis]+boxes[a][1][axis]-boxes[b][0][axis]-boxes[b][1][axis]);
      const half=ids.length>>1;return {lo,hi,a:build(ids.slice(0,half)),b:build(ids.slice(half))};
    };
    this.root=build(tris.map((_,i)=>i));
  }
  hit(o,d,far,group){
    const inv=d.map(x=>1/(Math.abs(x)<1e-9?1e-9:x)),stack=[this.root];let best=far;
    while(stack.length){
      const n=stack.pop();let a=0,b=best;
      for(let k=0;k<3;k++){const p=(n.lo[k]-o[k])*inv[k],q=(n.hi[k]-o[k])*inv[k];a=Math.max(a,Math.min(p,q));b=Math.min(b,Math.max(p,q));}
      if(a>b)continue;
      if(!n.ids){stack.push(n.a,n.b);continue;}
      for(const i of n.ids){
        const t=this.t[i];if(group&&t.mask&&!(t.mask&group))continue;
        const [p,q,r]=t.p,e=sub(q,p),f=sub(r,p),h=cross(d,f),det=dot(e,h);
        if(Math.abs(det)<1e-12)continue;
        const s=sub(o,p),u=dot(s,h)/det;if(u<0||u>1)continue;
        const g=cross(s,e),v=dot(d,g)/det;if(v<0||u+v>1)continue;
        const x=dot(f,g)/det;if(x>.0004&&x<best)best=x;
      }
    }
    return best;
  }
}
export function occlude(tris,rays,reach=.16){
  const tree=new Tree(tris),memo=new Map(),dirs=[];
  for(let i=0;i<rays;i++){const y=(i+.5)/rays,a=i*2.399963,r=Math.sqrt(1-y);dirs.push([Math.cos(a)*r,Math.sqrt(y),Math.sin(a)*r]);}
  for(const t of tris)t.ao=t.p.map((p,k)=>{
    const n=t.n[k],key=[...p,...n].map(x=>Math.round(x*2500)).join()+t.mask;
    if(memo.has(key))return memo.get(key);
    const u=unit(cross(Math.abs(n[1])>.9?[1,0,0]:[0,1,0],n)),v=cross(n,u);
    // Pull the origin toward the middle of its own face so a shared seam is not counted as a wall.
    const mid=mul(add(add(t.p[0],t.p[1]),t.p[2]),1/3),o=add(add(p,mul(sub(mid,p),.045)),mul(n,.0011));
    let open=0;
    for(const [a,b,c] of dirs)open+=Math.min(1,tree.hit(o,add(add(mul(u,a),mul(n,b)),mul(v,c)),reach,t.mask)/reach)**.62;
    const value=Math.max(.12,open/rays*t.dark);memo.set(key,value);return value;
  });
}
// Vertices are shared; every role owns one contiguous index range, so a hull
// never pays for the kits of the others.
export function pack(tris,roles){
  const rows=[],known=new Map(),short=(x,k)=>Math.max(-32767,Math.min(32767,Math.round(x*k)));
  for(const t of tris){
    t.index=[];
    for(let k=0;k<3;k++){
      const l=.35+.65*t.ao[k];
      const row=[...t.p[k].map(x=>short(x,60000)),...t.n[k].map(x=>short(x*l,32767)),...t.uv[k].map(x=>short(x,32767)),t.bone,t.coat];
      const key=row.join();let i=known.get(key);
      if(i==null){i=rows.length;known.set(key,i);rows.push(row);}
      t.index.push(i);
    }
  }
  if(rows.length>65535)throw Error('vertex range '+rows.length);
  const index=[],ranges=[];
  for(let r=0;r<roles;r++){
    const start=index.length;
    for(const t of tris)if(!t.mask||t.mask>>r&1)index.push(...t.index);
    ranges.push([start,index.length-start]);
  }
  const base=16+roles*8,out=Buffer.alloc(base+rows.length*20+index.length*2);
  out.write('RAV5',0,'latin1');[rows.length,index.length,roles].forEach((x,i)=>out.writeUInt32LE(x,4+i*4));
  ranges.flat().forEach((x,i)=>out.writeUInt32LE(x,16+i*4));
  rows.forEach((row,i)=>row.forEach((x,k)=>out.writeInt16LE(x,base+i*20+k*2)));
  index.forEach((x,i)=>out.writeUInt16LE(x,base+rows.length*20+i*2));
  return {out,vertices:rows.length};
}
