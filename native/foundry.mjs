// Parts for machines the size of a building: armour plates, blocks, bars, hoses and rings, all wearing the patrol fleet's
// trim sheet. A drawing (world-model.mjs, c01-forge.mjs) puts them together at load, so a giant costs one sheet it shares.
import * as T from 'three';

const {PI,sin,cos,abs,min,max,hypot}=Math,TAU=2*PI,deg=PI/180;
const frame=2;
// Cells of the patrol fleet's trim sheet that carry no harbour markings.
const square={plate:0,hatch:1,grille:2,works:3,tread:4,bore:5,clean:6},wide={plate:0,grille:2};
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const unit=a=>{const l=hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
// t: angle from the eye (-z). f: around it, 0 at the top and 90 on the machine's left (+x).
export const dir=(t,f)=>[sin(t)*sin(f),sin(t)*cos(f),-cos(t)];
// The lids turn about the axis of the trunnions. e: height of a point on that turn, b: how far aside it sits.
export const lidDir=(e,b)=>[sin(b),cos(b)*sin(e),-cos(b)*cos(e)];
export const noise=n=>{const x=sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};

export function slot(name,w,h){
  // The unbroken half of the clean cell: for long narrow faces, which its seam would turn into planks.
  if(name==='bare')return (a,b)=>[(2.06+a*.88)*.25,(1.05+b*.40)*.25];
  let cell=square[name]??0,long=false,spin=false;
  if(w/h>1.62&&wide[name]!=null){cell=wide[name];long=true;}
  else if(w/h<.62&&wide[name]!=null){cell=wide[name];long=spin=true;}
  return (a,b)=>{
    if(spin)[a,b]=[b,1-a];
    a=.012+a*.976;b=.012+b*.976;
    return long?[(cell%2+a)*.5,.5+((cell>>1)+b)*.25]:[(cell%4+a)*.25,((cell>>2)+b)*.25];
  };
}

export class Foundry{
  constructor(low,joints){this.low=low;this.joints=joints;this.at=[];this.normal=[];this.uv=[];this.info=[];this.ink=[];this.loose=[];this.index=[];this.bone=0;this.flying=0;}
  on(bone,draw){const old=this.bone;this.bone=this.joints[bone];draw();this.bone=old;return this;}
  // Plates that come off when their part of the machine breaks.
  shed(draw){this.flying=1;draw();this.flying=0;return this;}
  // Draws in another frame: its origin and its own right, up and forward.
  within(at,[x,y,z],draw){
    const old=this.pose,go=(p,o)=>[0,1,2].map(k=>o[k]+x[k]*p[0]+y[k]*p[1]+z[k]*p[2]),none=[0,0,0];
    this.pose=(p,point)=>{const q=go(p,point?at:none);return old?old(q,point):q;};
    draw();this.pose=old;return this;
  }
  // extra: the beat of a lamp, or the stencil a painted plate carries (its own 0..1 window in ink).
  put(p,n,[u,v],coat,open=1,extra=-1,ink=null){
    if(this.pose){p=this.pose(p,true);n=this.pose(n,false);}
    this.at.push(p[0],p[1],p[2]);this.normal.push(n[0],n[1],n[2]);this.uv.push(u,v);
    this.info.push(this.bone,coat,open,extra);this.ink.push(ink?.[0]??-1,ink?.[1]??-1);this.loose.push(this.flying);
    return this.at.length/3-1;
  }
  // Wound to face the way its corners say, so no caller has to think about it.
  tri(a,b,c){
    const P=this.at,N=this.normal,p=i=>[P[3*i],P[3*i+1],P[3*i+2]],o=p(a),n=cross(sub(p(b),o),sub(p(c),o));
    if(dot(n,n)<1e-14)return;
    const s=[0,1,2].map(k=>N[3*a+k]+N[3*b+k]+N[3*c+k]);
    dot(n,s)<0?this.index.push(a,c,b):this.index.push(a,b,c);
  }
  quad(a,b,c,d){this.tri(a,b,c);this.tri(a,c,d);}
  // An armour plate of the ball with cut corners, a rounded edge and real thickness. Angles in degrees.
  plate(t0,t1,f0,f1,{r=11,deep=.9,cut=.12,nip=.075,coat=4,cell='plate',mark=-1,at=[.5,.5,.6],open=1,lid=false}={}){
    const tm=(t0+t1)*.5*deg,w=r*(lid?1:sin(tm))*(f1-f0)*deg,h=r*(lid?cos((f0+f1)*.5*deg):1)*(t1-t0)*deg,uv=slot(cell,w,h),step=this.low?17:7;
    const lines=(span,size)=>{
      const k=min(.3,nip*min(w,h)/size),n=max(1,Math.ceil(span/step)),out=[0,k];
      for(let i=1;i<n;i++)out.push(k+(1-2*k)*i/n);
      return [...out,1-k,1];
    };
    const A=lines(w/r/deg,w),B=lines(h/r/deg,h),na=A.length-1,nb=B.length-1;
    const place=(i,j,inset)=>{
      let a=A[i],b=B[j];
      if((i===0||i===na)&&(j===0||j===nb)){a=i?1-A[1]*.5:A[1]*.5;b=j?1-B[1]*.5:B[1]*.5;}
      const ca=inset/w,cb=inset/h;
      return [ca+a*(1-2*ca),cb+b*(1-2*cb)];
    };
    const on=([a,b])=>(lid?lidDir:dir)((t0+(t1-t0)*b)*deg,(f0+(f1-f0)*a)*deg);
    const skin=[],bevel=this.low?0:cut;
    for(let j=0;j<=nb;j++)for(let i=0;i<=na;i++){
      const q=place(i,j,bevel),d=on(q);
      const ink=mark<0?null:[((q[0]-at[0])*w/h/at[2]+.5),((q[1]-at[1])/at[2]+.5)];
      skin.push(this.put(d.map(v=>v*r),d,uv(q[0],q[1]),coat,open,mark,ink));
    }
    const id=(i,j)=>skin[j*(na+1)+i];
    for(let j=0;j<nb;j++)for(let i=0;i<na;i++)this.quad(id(i,j),id(i+1,j),id(i+1,j+1),id(i,j+1));
    const loop=[];
    for(let i=0;i<na;i++)loop.push([i,0]);for(let j=0;j<nb;j++)loop.push([na,j]);
    for(let i=na;i>0;i--)loop.push([i,nb]);for(let j=nb;j>0;j--)loop.push([0,j]);
    const clean=slot('clean',1,1),mid=on([.5,.5]),rows=loop.map(([i,j],k)=>{
      const top=on(place(i,j,bevel)),low=on(place(i,j,0)),d=low,out=unit(sub(sub(low,mid),d.map(v=>v*dot(sub(low,mid),d))));
      // The normal of a side comes from the edge itself. Only the cut corners turn.
      const side=(i===0||i===na)&&(j===0||j===nb)?out:unit(sub(on(place(i,j,-.2)),low)),s=k/loop.length;
      return [this.put(top.map(v=>v*r),top,clean(s*4%1,.1),coat,open),
        this.put(low.map(v=>v*(r-bevel)),side,clean(s*4%1,.3),coat,open*.58),
        this.put(low.map(v=>v*(r-deep)),side,clean(s*4%1,.9),frame,.10)];
    });
    rows.forEach((a,k)=>{const b=rows[(k+1)%rows.length];
      if(bevel)this.quad(a[0],b[0],b[1],a[1]);
      this.quad(a[1],b[1],b[2],a[2]);});
    return this;
  }
  // A turned part. profile: [radius, distance along the axis]. One flat band a step, `repeat` cells around it.
  lathe(at,axis,profile,n,coat,{cell='clean',repeat=4,open=1,extra=-1,arc=[0,TAU]}={}){
    const z=unit(axis),x=unit(cross(abs(z[1])>.9?[1,0,0]:[0,1,0],z)),y=cross(z,x),turn=a=>add(x.map(v=>v*cos(a)),y,sin(a));
    const per=max(1,Math.round(n/repeat));
    for(let i=1;i<profile.length;i++){
      const [r0,h0]=profile[i-1],[r1,h1]=profile[i],l=hypot(r1-r0,h1-h0);
      if(l<1e-5)continue;
      const nr=(h1-h0)/l,nz=-(r1-r0)/l,c=Array.isArray(coat)?coat[i-1]:coat,name=Array.isArray(cell)?cell[i-1]:cell;
      const o=Array.isArray(open)?open[i-1]:open,uv=slot(name,TAU*max(r0,r1)/repeat,l);
      let last=null;
      for(let j=0;j<=n;j++){
        const a=arc[0]+(arc[1]-arc[0])*j/n,d=turn(a),q=add(d.map(v=>v*nr),z,nz),k=j%per/per,pt=(r,h)=>add(add(at,d,r),z,h);
        const pair=s=>[this.put(pt(r0,h0),q,uv(s,0),c,o,extra),this.put(pt(r1,h1),q,uv(s,1),c,o,extra)];
        if(last)this.quad(last[0],last[1],...pair(k||1).reverse());
        if(j<n)last=k?[this.at.length/3-2,this.at.length/3-1]:pair(0);
      }
    }
    return this;
  }
  // A block with rounded edges. basis: its own right, up and forward. skip: faces nobody can see (0 left, 1 right, 2 below,
  // 3 above, 4 back, 5 front), left out where there are no rounded edges to hold on to them.
  block(at,[w,h,d],coat,{basis=[[1,0,0],[0,1,0],[0,0,1]],cut=.07,cell='clean',open=1,extra=-1,face=null,skip=null}={}){
    const e=[w/2,h/2,d/2],c=this.low?0:min(cut,min(w,h,d)*.33),place=v=>add(add(add(at,basis[0],v[0]),basis[1],v[1]),basis[2],v[2]);
    const corner=new Map(),clean=slot('clean',1,1);
    for(let k=0;k<3;k++)for(const s of [-1,1]){
      if(!c&&skip?.includes(k*2+(s>0?1:0)))continue;
      const i=(k+1)%3,j=(k+2)%3,n=basis[k].map(v=>v*s),own=face?.[k*2+(s>0?1:0)],tone=own?.coat??coat,uv=slot(own?.cell??cell,2*e[i],2*e[j]);
      const ids=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
        const v=[0,0,0];v[k]=s*e[k];v[i]=a*(e[i]-c);v[j]=b*(e[j]-c);
        // Upright cells: up in the sheet is up on the machine.
        const flat=k===0?[(b+1)/2,(1-a)/2]:k===1?[(b+1)/2,(a+1)/2]:[(a+1)/2,(1-b)/2];
        const id=this.put(place(v),n,uv(...flat),tone,own?.open??open,own?.extra??extra),sign=[0,0,0];
        sign[k]=s;sign[i]=a;sign[j]=b;corner.set(sign.join()+'|'+k,[place(v),n]);
        return id;
      });
      this.quad(...ids);
    }
    if(!c)return this;
    const edge=(s,k)=>{const [p,n]=corner.get(s.join()+'|'+k);return this.put(p,n,clean(.5,.5),coat,open*.95);};
    for(let k=0;k<3;k++){
      const i=(k+1)%3,j=(k+2)%3;
      for(const a of [-1,1])for(const b of [-1,1]){
        const s=[0,0,0],t=[0,0,0];s[k]=-1;t[k]=1;s[i]=t[i]=a;s[j]=t[j]=b;
        this.quad(edge(s,i),edge(t,i),edge(t,j),edge(s,j));
      }
    }
    for(const a of [-1,1])for(const b of [-1,1])for(const q of [-1,1]){const s=[a,b,q];this.tri(edge(s,0),edge(s,1),edge(s,2));}
    return this;
  }
  // A beam with flat faces: one convex outline at each station along it, every edge rounded. rows: [distance, [[across, up], ...]].
  // mark: {face, id, at: [along, across] 0..1, size, up}, or a few of them, lays stencils on faces; `up` is where their top points.
  // On an end the face is 'first' or 'last' and `at` a point of its outline.
  strake(rows,coat,{at=[0,0,0],basis=[[1,0,0],[0,1,0],[0,0,1]],cut=.14,cell='plate',cells=null,coats=null,cap='clean',caps=null,open=1,extra=-1,mark=null,step=2.8}={}){
    const [U,V,S]=basis,c=this.low?0:cut,N=rows[0][1].length,s0=rows[0][0],s1=rows.at(-1)[0],long=s1-s0;
    const P=(s,p)=>add(add(add(at,U,p[0]),V,p[1]),S,s),mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    const section=s=>{let k=0;while(k<rows.length-2&&s>rows[k+1][0])k++;const [a,A]=rows[k],[b,B]=rows[k+1];return A.map((p,i)=>mix(p,B[i],(s-a)/(b-a)));};
    const cuts=[s0+c];
    for(let k=0;k<rows.length-1;k++){
      const a=max(rows[k][0],s0+c),b=min(rows[k+1][0],s1-c),m=this.low?1:max(1,Math.ceil((b-a)/step));
      if(b-a>1e-5)for(let i=1;i<=m;i++)cuts.push(a+(b-a)*i/m);
    }
    const lines=cuts.map(section),K=cuts.length,clean=slot('clean',1,1),heart=o=>o.reduce((q,p)=>[q[0]+p[0]/N,q[1]+p[1]/N],[0,0]);
    const sides=[],marks=mark?[].concat(mark):[];
    for(let i=0;i<N;i++){
      const j=(i+1)%N,wide=lines.reduce((w,o)=>w+hypot(o[j][0]-o[i][0],o[j][1]-o[i][1])/K,0),m=this.low?1:max(1,Math.ceil(wide/step));
      const name=cells?.[i]??(wide*long<5||wide/long<.3?'bare':cell),uv=slot(name,long,max(.01,wide)),tone=coats?.[i]??coat;
      // The face's own lean along the beam, measured over its whole run.
      const first=mix(lines[0][i],lines[0][j],.5),last=mix(lines[K-1][i],lines[K-1][j],.5);
      const lean=unit(sub(P(cuts[K-1],last),P(cuts[0],first)));
      const rowsOf=lines.map((o,k)=>{
        const a=o[i],b=o[j],w=hypot(b[0]-a[0],b[1]-a[1])||1e-6,e=[(b[0]-a[0])/w,(b[1]-a[1])/w],q=min(c,w*.3),h=heart(o);
        const A=[a[0]+e[0]*q,a[1]+e[1]*q],B=[b[0]-e[0]*q,b[1]-e[1]*q];
        let n=cross(add(U.map(v=>v*e[0]),V,e[1]),lean);
        const out=add(U.map(v=>v*((a[0]+b[0])/2-h[0])),V,(a[1]+b[1])/2-h[1]);
        n=unit(dot(n,out)<0?n.map(v=>-v):n);
        return {A,B,n,s:cuts[k],w};
      });
      let ink=null;const sign=marks.find(m=>m.face===i);
      if(sign){
        const r=rowsOf[0],n=r.n,t=unit(sub(sign.up,n.map(v=>v*dot(n,sign.up)))),x=cross(t,n),k=sign.at[0],z=s0+long*k,o=section(z),p0=P(z,mix(o[i],o[j],sign.at[1]));
        ink=p=>{const d=sub(p,p0);return [dot(d,x)/sign.size+.5,.5-dot(d,t)/sign.size];};
      }
      let last_=null;
      for(const r of rowsOf){
        const ids=[];
        for(let k=0;k<=m;k++){const p=P(r.s,mix(r.A,r.B,k/m));ids.push(this.put(p,r.n,uv((r.s-s0)/long,k/m),tone,open,ink?sign.id:extra,ink?.(p)));}
        if(last_)for(let k=0;k<m;k++)this.quad(last_[k],last_[k+1],ids[k+1],ids[k]);
        last_=ids;
      }
      sides.push({rows:rowsOf,tone});
    }
    const lip=(p,s,n,tone)=>this.put(P(s,p),n,clean(.5,.5),tone,open*.95,extra);
    if(c)for(let i=0;i<N;i++){
      const a=sides[(i+N-1)%N],b=sides[i];
      for(let k=1;k<K;k++){
        const x=a.rows[k-1],y=b.rows[k-1],X=a.rows[k],Y=b.rows[k];
        this.quad(lip(x.B,x.s,x.n,b.tone),lip(y.A,y.s,y.n,b.tone),lip(Y.A,Y.s,Y.n,b.tone),lip(X.B,X.s,X.n,b.tone));
      }
    }
    [[s0,0,-1],[s1,K-1,1]].forEach(([s,k,sign],end)=>{
      const o=section(s),n=S.map(v=>v*sign),tone=caps?.[end]??coat;
      const q=o.map((p,i)=>{
        const a=o[(i+1)%N],b=o[(i+N-1)%N],la=hypot(a[0]-p[0],a[1]-p[1])||1e-6,lb=hypot(b[0]-p[0],b[1]-p[1])||1e-6,r=min(c,.3*min(la,lb));
        return [p[0]+r*((a[0]-p[0])/la+(b[0]-p[0])/lb),p[1]+r*((a[1]-p[1])/la+(b[1]-p[1])/lb)];
      });
      const lo=[0,1].map(d=>min(...q.map(p=>p[d]))),hi=[0,1].map(d=>max(...q.map(p=>p[d]))),w=max(.01,hi[0]-lo[0]),h=max(.01,hi[1]-lo[1]),uv=slot(cap,w,h);
      const decal=marks.find(m=>m.face===(end?'last':'first'));let ink=null;
      if(decal){const t=unit(sub(decal.up,n.map(v=>v*dot(n,decal.up)))),x=cross(t,n),p0=P(s,decal.at);ink=p=>{const d=sub(p,p0);return [dot(d,x)/decal.size+.5,.5-dot(d,t)/decal.size];};}
      const face=q.map(p=>{const at=P(s,p);return this.put(at,n,uv((p[0]-lo[0])/w,1-(p[1]-lo[1])/h),tone,open,ink?decal.id:extra,ink?.(at));});
      for(let i=1;i<N-1;i++)this.tri(face[0],face[i],face[i+1]);
      if(c)for(let i=0;i<N;i++){
        const j=(i+1)%N,r=sides[i].rows[k],t=sides[(i+N-1)%N].rows[k];
        this.quad(lip(r.A,r.s,r.n,tone),lip(r.B,r.s,r.n,tone),lip(q[j],s,n,tone),lip(q[i],s,n,tone));
        this.tri(lip(t.B,t.s,t.n,tone),lip(r.A,r.s,r.n,tone),lip(q[i],s,n,tone));
      }
    });
    return this;
  }
  // A round bar between two points.
  rod(a,b,r,coat,{n=8,tip=r,open=1,extra=-1}={}){
    const axis=sub(b,a);
    return this.lathe(a,axis,[[0,0],[r,0],[tip,hypot(...axis)],[0,hypot(...axis)]],this.low?max(4,n>>1):n,coat,{open,extra,repeat:1});
  }
  // A hose through a few points. It keeps its section square to the path.
  hose(path,r,coat,{n=6,cuts=4}={}){
    const P=[];
    for(let i=0;i<path.length-1;i++){
      const [a,b,c,d]=[path[max(0,i-1)],path[i],path[i+1],path[min(path.length-1,i+2)]];
      for(let k=0;k<cuts;k++){const t=k/cuts,q=t*t,s=q*t;P.push([0,1,2].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*q+(3*b[j]-a[j]-3*c[j]+d[j])*s)));}
    }
    P.push(path.at(-1));
    let x=null,last=null;const clean=slot('tread',1,1);
    P.forEach((p,i)=>{
      const z=unit(sub(P[min(P.length-1,i+1)],P[max(0,i-1)]));
      x=unit(x?sub(x,z.map(v=>v*dot(x,z))):cross(abs(z[1])>.8?[1,0,0]:[0,1,0],z));
      const y=cross(z,x),ring=[];
      for(let k=0;k<=n;k++){const a=k/n*TAU,d=add(x.map(v=>v*cos(a)),y,sin(a));ring.push(this.put(add(p,d,r),d,clean(k/n,i%2),coat,.8));}
      if(last)for(let k=0;k<n;k++)this.quad(last[k],last[k+1],ring[k+1],ring[k]);
      last=ring;
    });
    return this;
  }
  // One length of a ring in the x-y plane: an eight-sided beam swept from angle a0 to a1 (degrees).
  arc(r0,r1,w,a0,a1,coat,{cut=.13,n=null,cell='plate',open=1,ends=true,z=0,extra=-1,side='clean'}={}){
    const c=this.low?.001:cut,h=w/2,span=(a1-a0)*deg,steps=n??max(1,Math.ceil((a1-a0)/(this.low?13:4.6)));
    const ring=[[r1,-h+c,1,0],[r1,h-c,1,0],[r1-c,h,0,1],[r0+c,h,0,1],[r0,h-c,-1,0],[r0,-h+c,-1,0],[r0+c,-h,0,-1],[r1-c,-h,0,-1]];
    const at=(a,[r,v])=>[r*cos(a),r*sin(a),z+v],nor=(a,[,,p,q])=>[p*cos(a),p*sin(a),q];
    for(let k=0;k<8;k++){
      const A=ring[k],B=ring[(k+1)%8],main=k%2===0;
      if(!main&&this.low)continue;
      const flank=k===2||k===6,uv=main?slot(flank?side:cell,span*(r0+r1)/2,flank?r1-r0:w):slot('clean',1,1),inner=k===4?.72:1;
      let last=null;
      for(let i=0;i<=steps;i++){
        const a=a0*deg+span*i/steps,s=i/steps,p=[this.put(at(a,A),nor(a,A),uv(s,0),coat,open*inner,extra),this.put(at(a,B),nor(a,B),uv(s,1),coat,open*inner,extra)];
        if(last)this.quad(last[0],last[1],p[1],p[0]);
        last=p;
      }
    }
    if(ends)for(const [a,s] of [[a0*deg,-1],[a1*deg,1]]){
      const n=[-sin(a)*s,cos(a)*s,0],uv=slot('works',1,1),ids=ring.map(q=>this.put(at(a,q),n,uv((q[0]-r0)/(r1-r0),(q[1]+h)/w),frame,.55));
      for(let i=1;i<7;i++)this.tri(ids[0],ids[i],ids[i+1]);
    }
    return this;
  }
  geometry(){
    const g=new T.BufferGeometry(),set=(name,data,size)=>g.setAttribute(name,new T.Float32BufferAttribute(data,size));
    set('position',this.at,3);set('normal',this.normal,3);set('uv',this.uv,2);set('info',this.info,4);set('ink',this.ink,2);
    g.setIndex(this.index);g.boundingSphere=new T.Sphere(new T.Vector3(),23.5);
    return g;
  }
}
