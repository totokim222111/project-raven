import {coreS,coreDir,headNode,nodes,worm} from './worm-layout.mjs';

// The Return Line shipyard uses its own rig scale. Keep the archive's desert layout intact.
export const ratio=7.6;
export const length=ratio*worm.length;
export const haulSeconds=13;
const jaw=(headNode.s0+headNode.s1)*.5;
const travel=(coreS-jaw)*ratio;
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
const mid=n=>(n.s0+n.s1)*.5;
// One closed centreline in world space, parameterized by distance. The jaw
// cuts the path. Each following collar crosses exactly the same point later.
const keys=[
  [0,54,-299],[-125,57,-300],[-248,88,-329],[-412,162,-371],
  [-635,172,-425],[-832,51,-485],[-987,-218,-599],[-1046,-311,-886],
  // A deep switchback keeps the entire 9.576 km train under the bed on approach.
  [-829,-435,-1134],[-222,-571,-1164],[456,-618,-1052],[797,-582,-835],
  [704,-536,-535],[290,-504,-481],[-144,-460,-707],[-311,-287,-802],
  [-252,-124,-636],[-181,0,-475],[-112,155,-337],[21,220,-301],[188,158,-337],
  [294,0,-392],[440,-210,-513],[569,-281,-591],[742,-286,-670],
  [842,-151,-854],[691,-63,-1014],[411,76,-1017],[215,116,-859],
  [277,-69,-701],[421,-234,-558],[408,-171,-439],[324,-6,-349],
  [214,43,-308],[120,54,-299]
];
const track=[];
const N=keys.length;
const samples=64;
let distance=0;
for(let i=0;i<N;i++){
  const a=keys[(i+N-1)%N],b=keys[i],c=keys[(i+1)%N],d=keys[(i+2)%N];
  for(let k=0;k<samples;k++){
    const f=k/samples;
    const [x,y,z]=b.map((v,j)=>v+.5*f*((c[j]-a[j])+f*((2*a[j]-5*v+4*c[j]-d[j])+f*(3*(v-c[j])+d[j]-a[j]))));
    const prev=track.at(-1);
    if(prev)distance+=Math.hypot(x-prev.x,y-prev.y,z-prev.z);
    track.push({s:distance,x,y,z});
  }
}
const last=track.at(-1),first=track[0];
const circuit=distance+Math.hypot(first.x-last.x,first.y-last.y,first.z-last.z);
track.push({...first,s:circuit});
const wrap=s=>s-Math.floor(s/circuit)*circuit;
const crossing=track[17*samples].s;
const idle={progress:0,collapse:0};
export const transitSpeed=255;
export const period=circuit/transitSpeed;
export const firstRise=1.84;
const cruise=t=>crossing+(t-firstRise)*transitSpeed;
function railAt(s,p){
  const u=wrap(s);
  let lo=0,hi=track.length-1;
  while(hi-lo>1){const k=(lo+hi)>>1;if(track[k].s<=u)lo=k;else hi=k;}
  const a=track[lo],b=track[hi],q=(u-a.s)/(b.s-a.s);
  p.x=a.x+(b.x-a.x)*q;p.y=a.y+(b.y-a.y)*q;p.z=a.z+(b.z-a.z)*q;
  return p;
}
function lead(t,tow){
  if(tow.progress>=1)return travel;
  if(tow.reel==null)return cruise(t);
  const start=cruise(t-tow.reel);
  // Catch the next docking pass. Braking never reverses the train.
  let run=wrap(travel-start);
  if(run<transitSpeed*haulSeconds/3)run+=circuit;
  const q=Math.max(0,Math.min(1,tow.reel/haulSeconds));
  return start+run*q*q*(3-2*q)+transitSpeed*haulSeconds*q*(1-q)*(1-q);
}
export const coreExposure=elapsed=>smooth(elapsed/1.65);
export function tension(s,t){
  if(!s)return idle;
  const p=s.tow??={progress:0,collapse:0};
  p.reel=s.step?.hauling?t-s.since:null;
  if(s.step?.hauling)p.progress=.16+.84*smooth((t-s.since)/haulSeconds);
  else if(s.step?.kind==='service')p.progress=.16*smooth((t-s.since)/5);
  else p.progress=s.used?.sherpa!=null?1:0;
  if(s.step?.observe)s.sinkingAt??=s.since;
  p.collapse=s.sinkingAt==null?0:smooth((t-s.sinkingAt)/5.4);
  return p;
}
export const heartTurn=-Math.PI*.5;
const xyz=()=>({x:0,y:0,z:0});
const a=xyz(),b=xyz();
function frame(k,t,tow,out){
  const n=nodes[k],d=lead(t,tow)-(mid(n)-jaw)*ratio;
  const c=railAt(d,out.c),f=out.f;
  // A chord close to the physical collar spacing rounds off tight corners.
  const reach=(n.s1-n.s0)*ratio*.34;
  railAt(d+reach,a);railAt(d-reach,b);
  const dx=a.x-b.x,dy=a.y-b.y,dz=a.z-b.z;
  const h=Math.hypot(dx,dz),len=Math.hypot(h,dy);
  f.x=dx/len;f.y=dy/len;f.z=dz/len;
  out.side.x=-dz/h;out.side.y=0;out.side.z=dx/h;
  out.up.x=-dx/h*f.y;out.up.y=h/len;out.up.z=-dz/h*f.y;
  c.x/=ratio;c.y=(c.y-tow.collapse*352)/ratio;c.z/=ratio;
  return out;
}
function blank(n){return {...n,c:xyz(),f:xyz(),side:xyz(),up:xyz()};}
export function sounderPose(t,tow=idle,out=nodes.map(blank)){
  for(let i=0;i<nodes.length;i++)frame(i,t,tow,out[i]);
  return out;
}
// Pull the heart out of the recessed armour once it has unfolded. The three
// clamps sit on the outside skin of adjacent vertebrae, facing the apron.
const pins=[worm.coreSeg+1,worm.coreSeg,worm.coreSeg+1,worm.coreSeg+2];
const turns=[heartTurn,heartTurn-.20,heartTurn+.22,heartTurn-.21];
const sample=blank(nodes[0]);
export function wormAnchor(t,i,tow={progress:1,collapse:0},exposure=1){
  const k=pins[i],fr=frame(k,t,tow,sample),dir=coreDir(fr,turns[i]);
  const offset=nodes[k].r*ratio*(i===0?.55+.71*exposure:i===2?1.14:1.09);
  return {x:fr.c.x*ratio+dir.x*offset,y:fr.c.y*ratio+dir.y*offset,z:fr.c.z*ratio+dir.z*offset,dir};
}
// The playable quay ends short of the skin. Ray contacts still stop at the moving hull.
export function hullContact(frames,from,to){
  if(!frames||Math.min(from.z,to.z)>-120)return Infinity;
  const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z;
  const aa=x*x+y*y+z*z;
  if(aa<1e-10)return Infinity;
  let best=Infinity;
  for(const fr of frames){
    if(fr.film)continue;
    const dx=from.x-fr.c.x*ratio,dy=from.y-fr.c.y*ratio,dz=from.z-fr.c.z*ratio;
    const along=dx*fr.f.x+dy*fr.f.y+dz*fr.f.z,rate=x*fr.f.x+y*fr.f.y+z*fr.f.z;
    const half=(fr.s1-fr.s0)*ratio*.51,rad=fr.r*ratio*.974;
    let enter=0,exit=Math.min(1,best);
    if(Math.abs(rate)<1e-8){if(Math.abs(along)>half)continue;}
    else{
      const first=(-half-along)/rate,last=(half-along)/rate;
      enter=Math.max(0,Math.min(first,last));exit=Math.min(exit,Math.max(first,last));
      if(enter>exit)continue;
    }
    const A=aa-rate*rate,B=x*dx+y*dy+z*dz-along*rate,C=dx*dx+dy*dy+dz*dz-along*along-rad*rad;
    if(A<1e-8){if(C>0)continue;}
    else{
      const disc=B*B-A*C;if(disc<0)continue;
      const root=Math.sqrt(disc);
      enter=Math.max(enter,(-B-root)/A);exit=Math.min(exit,(-B+root)/A);
    }
    if(enter<=exit)best=enter;
  }
  return best;
}

