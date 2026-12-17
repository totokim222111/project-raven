// S20-A chapter 20 · 작전명 리바이어던: 무한 스크롤 웜. World layout: the data-cable desert basin, its dune height field,
// the static field (mesas, burrow holes, the dopamine vortex, the rail mounts, cable relays) and the C-03 worm's spine
// (pose from the head's trail, sockets, the dynamic hull of capsules, the round blocker and the camera walls).
// World units are metres (the HUD shows distances x3). The basin centre is the origin; the launch line is south (+z).
// 원안 2,800 m basin -> a 1,470 m playable basin inside a 1,560 m flight box (the P-06 length rule: 13~17 min of which
// almost all is the raid -> 40~50 %; the far rim is the painted mesa ring and the dusk sky).
export const cap=43.4;
export const limits={x:780,z:780,ceiling:340};
export const point=(x,z,height=0)=>({x,z,height});
export const start=point(0,560,0);
export const ink={terracotta:0x7c2d12,ochre:0xf59e0b,iron:0x1c1917,scroll:0xfacc15,pink:0xec4899,gpi:0xe0f2fe,cyan:0x38bdf8,
  flame:0xf97316,violet:0xa855f7,azure:0x60a5fa,danger:0xff3b30,ivory:0xe7dcc4,plum:0x5b2148,gold:0xc9a463,white:0xf4f8ff};

// --- the basin -------------------------------------------------------------------------------------------------------
export const basin={rim:735,floor:700};
// Three burrow holes (S20-BC terrain sheet: broken rock rims, sand falling in) are the worm's tunnels and lure sites.
export const holes=[{id:'a',x:-300,z:150,r:34},{id:'b',x:320,z:70,r:34},{id:'c',x:-30,z:-330,r:34}];
// The dopamine vortex in the middle (yellow-pink swirl into the ground): the cycle-3 leap point.
export const vortex={x:0,z:0,r:130};
// Rail mounts (brief S20-A 4, the turret system reused: board on the pad, fire): 120 m from each hole toward the centre
// (the rising column is 120~145 m off in cycles 1~2, the cycle-3 arch about 330 m: the rail reaches 700 m), on a rock
// shelf 10 m up, each facing its hole.
const mountAt=h=>{const d=Math.hypot(h.x,h.z);return {x:h.x-h.x/d*120,z:h.z-h.z/d*120};};
export const mounts=holes.map(h=>{const p=mountAt(h);return {id:'worm-rail-'+h.id,hole:h.id,x:p.x,z:p.z,top:10,pad:8,w:18,d:18,
  face:Math.atan2(h.x-p.x,-(h.z-p.z))};});
// The joint supply pad on the launch line (the raid checkpoint anchor).
export const supply={x:120,z:400,pad:20};
// Three isolated sandstone mesas (terrain sheet); radius at the base, height, layered tiers drawn by the field.
export const mesas=[{id:'worm-mesa-0',x:-440,z:-190,r:64,h:96,seed:1},{id:'worm-mesa-1',x:430,z:-300,r:52,h:82,seed:2},
  {id:'worm-mesa-2',x:300,z:420,r:56,h:88,seed:3}];
// Fibre relay pylons where the buried cables surface (cover pieces; authored blocks are their own colliders).
export const relays=[[-150,330],[180,250],[-420,-20],[110,-170],[-220,-420],[420,-90]].map(([x,z],i)=>({id:'worm-relay-'+i,x,z,w:7,d:7,h:15,kind:'relay'}));
const shelf=m=>({id:m.id+'-shelf',x:m.x,z:m.z,w:m.w,d:m.d,h:m.top,kind:'shelf'});
export const blocks=[...mounts.map(shelf),...relays];

// --- the dune height field (the ground the pilot stands on is the ground the field draws) ------------------------------
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const duneWind=[.88,.47];
export function dune(x,z){
  const u=x*.88+z*.47,v=-x*.47+z*.88;
  const ridge=.5+.5*Math.sin(u/34+1.6*Math.sin(v/96)+.7*Math.sin(v/41+u/170));
  return 4.4*ridge**1.7+1.6*(.5+.5*Math.sin(v/131+u/223));
}
const flats=[{x:start.x,z:start.z,a:40,b:95},{x:vortex.x,z:vortex.z,a:70,b:165},{x:supply.x,z:supply.z,a:28,b:60},
  ...mounts.map(m=>({x:m.x,z:m.z,a:16,b:42})),...relays.map(r=>({x:r.x,z:r.z,a:8,b:26})),...mesas.map(m=>({x:m.x,z:m.z,a:m.r,b:m.r+34}))];
// Hole berms: a raised ring of broken crust round each hole (+7 m at 52 m), the pit floor at 0.
export function berm(d,r=34){return d<r||d>=r+44?0:7*Math.sin(Math.PI*(d-r)/44)**1.4;}
export function groundHeight(x,z){
  let m=1;
  for(const f of flats){const dx=x-f.x,dz=z-f.z;if(Math.abs(dx)>f.b||Math.abs(dz)>f.b)continue;m=Math.min(m,smooth(f.a,f.b,Math.hypot(dx,dz)));}
  let h=m>0?dune(x,z)*m:0;
  for(const o of holes){const dx=x-o.x,dz=z-o.z;if(Math.abs(dx)>80||Math.abs(dz)>80)continue;const d=Math.hypot(dx,dz);
    h=d<o.r+6?h*smooth(o.r-6,o.r+6,d):h;h+=berm(d,o.r);}
  return h;
}

// Rounds and sight lines meet the dunes (the 17장 groundEntry: 3 m steps under the tallest crest and berm).
export const maxGround=13.2;
export function groundEntry(a,b){
  if(Math.min(a.y,b.y)>maxGround+.1)return Infinity;
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz),n=Math.max(1,Math.ceil(len/3));
  let prev=a.y-groundHeight(a.x,a.z);
  if(prev<-.05)return 0;
  for(let i=1;i<=n;i++){
    const t=i/n,gap=a.y+dy*t-groundHeight(a.x+dx*t,a.z+dz*t);
    if(gap<-.05){const t0=(i-1)/n;return t0+(t-t0)*prev/(prev-gap);}
    prev=gap;
  }
  return Infinity;
}

// --- the worm (C-03, 420 m; S20-BC 3-view sheet stage20-worm-sheet: hooded head with two horns, yellow ring eyes and a
// round drill-toothed mouth with the feed screen, twenty ring segments with magenta seams and ivory plates, burrowing
// claws under every segment, the heart core window in the middle segment under four petal plates, a film-strip tail) ---
export const worm={length:420,head:34,segments:20,seg:17,tail:46,depth:-46,coreSeg:9,tailPieces:3};
const segRadius=i=>i<=11?18.5:18.5-(i-11)*(7.5/8);
// The spine nodes, head tip to tail end: {name, s0, s1, r} (s = arc length from the head tip).
export const nodes=(()=>{
  const out=[{name:'head',s0:0,s1:worm.head,r:19.5}];
  for(let i=0;i<worm.segments;i++)out.push({name:'seg'+i,s0:worm.head+i*worm.seg,s1:worm.head+(i+1)*worm.seg,r:segRadius(i),index:i});
  const t0=worm.head+worm.segments*worm.seg,tl=worm.tail/worm.tailPieces;
  for(let i=0;i<worm.tailPieces;i++)out.push({name:'tail'+i,s0:t0+i*tl,s1:t0+(i+1)*tl,r:7-i*1.4,index:i,film:true});
  return out;
})();
export const coreNode=nodes[1+worm.coreSeg];
export const coreS=(coreNode.s0+coreNode.s1)/2;
export const headNode=nodes[0];

// The trail: points the head left behind (newest first), each with the head odometer when it was laid. The spine at arc
// length s is the trail point whose odometer is (head odometer - s).
export function freshTrail(head,dir={x:0,y:0,z:-1}){
  const d=unitOf(dir.x,dir.y,dir.z),pts=[];
  for(let k=0;k<=230;k++){const s=k*2;pts.push({x:head.x-d.x*s,y:head.y-d.y*s,z:head.z-d.z*s,o:-s});}
  return {pts,odo:0};
}
export function unitOf(x,y,z){const n=Math.hypot(x,y,z)||1;return {x:x/n,y:y/n,z:z/n};}
// Move the head to p (the head always moves forward along its route).
export function pushHead(trail,p){
  const h=trail.pts[0],d=Math.hypot(p.x-h.x,p.y-h.y,p.z-h.z);
  if(d<1e-6)return;
  trail.odo+=d;
  if(d>=.5||trail.pts.length<2){trail.pts.unshift({x:p.x,y:p.y,z:p.z,o:trail.odo});}
  else{Object.assign(h,{x:p.x,y:p.y,z:p.z,o:trail.odo});}
  while(trail.pts.length>3&&trail.odo-trail.pts[trail.pts.length-2].o>worm.length+30)trail.pts.pop();
}
// The spine point at arc length s behind the head tip (beyond the trail: straight on along its last direction).
export function spineAt(trail,s,out={x:0,y:0,z:0}){
  const pts=trail.pts,o=trail.odo-s;
  if(o>=pts[0].o){out.x=pts[0].x;out.y=pts[0].y;out.z=pts[0].z;return out;}
  // Binary search (odometer falls with the index).
  let lo=0,hi=pts.length-1;
  if(o<=pts[hi].o){const a=pts[hi-1],b=pts[hi],span=Math.max(1e-6,a.o-b.o),t=(pts[hi].o-o)/span;
    out.x=b.x+(b.x-a.x)*t;out.y=b.y+(b.y-a.y)*t;out.z=b.z+(b.z-a.z)*t;return out;}
  while(hi-lo>1){const mid=(lo+hi)>>1;if(pts[mid].o>=o)lo=mid;else hi=mid;}
  const a=pts[lo],b=pts[hi],t=(a.o-o)/Math.max(1e-6,a.o-b.o);
  out.x=a.x+(b.x-a.x)*t;out.y=a.y+(b.y-a.y)*t;out.z=a.z+(b.z-a.z)*t;return out;
}
// Frames along the spine: centre, forward (toward the head), dorsal (up for a level worm) and side, parallel transported
// from the head's side vector (no flips on the vertical rear-up and the leap).
export function spineFrames(w,out=[]){
  const trail=w.trail,a={x:0,y:0,z:0},b={x:0,y:0,z:0};
  let side=w.side??{x:1,y:0,z:0};
  out.length=nodes.length;
  for(let k=0;k<nodes.length;k++){
    const n=nodes[k],mid=(n.s0+n.s1)/2;
    spineAt(trail,Math.max(0,mid-3),a);spineAt(trail,mid+3,b);
    const f=unitOf(a.x-b.x,a.y-b.y,a.z-b.z),c=spineAt(trail,mid,{x:0,y:0,z:0});
    const dot=side.x*f.x+side.y*f.y+side.z*f.z;
    let s=unitOf(side.x-f.x*dot,side.y-f.y*dot,side.z-f.z*dot);
    if(!Number.isFinite(s.x)||Math.hypot(side.x-f.x*dot,side.y-f.y*dot,side.z-f.z*dot)<1e-4)s=unitOf(-f.z,0,f.x);
    // dorsal = side x forward (right-handed: side right, forward ahead -> up).
    const up={x:s.y*f.z-s.z*f.y,y:s.z*f.x-s.x*f.z,z:s.x*f.y-s.y*f.x};
    out[k]={name:n.name,c,f,side:s,up,r:n.r,s0:n.s0,s1:n.s1};
    side=s;
  }
  return out;
}
// Keep the head's side vector transported from tick to tick (the head frame never flips).
export function carrySide(w){
  const a=spineAt(w.trail,0),b=spineAt(w.trail,6),f=unitOf(a.x-b.x,a.y-b.y,a.z-b.z),s=w.side??unitOf(-f.z,0,f.x);
  const dot=s.x*f.x+s.y*f.y+s.z*f.z,n=Math.hypot(s.x-f.x*dot,s.y-f.y*dot,s.z-f.z*dot);
  w.side=n<1e-4?unitOf(-f.z,0,f.x):{x:(s.x-f.x*dot)/n,y:(s.y-f.y*dot)/n,z:(s.z-f.z*dot)/n};
  // Level worms keep their dorsal side up: ease the side back toward horizontal while the head is not steep.
  if(Math.abs(f.y)<.6){const h=unitOf(-f.z,0,f.x),sign=w.side.x*h.x+w.side.z*h.z>=0?1:-1;
    w.side=unitOf(w.side.x+(h.x*sign-w.side.x)*.08,w.side.y*.92,w.side.z+(h.z*sign-w.side.z)*.08);}
}

// --- the worm hull: capsules along the spine (one per node above the sand), rebuilt from the pose every tick ----------
export function hullOf(frames,out={capsules:[]}){
  out.capsules.length=0;
  for(const fr of frames){
    if(!fr)continue;
    const half=(fr.s1-fr.s0)/2;
    const a={x:fr.c.x+fr.f.x*half,y:fr.c.y+fr.f.y*half,z:fr.c.z+fr.f.z*half},b={x:fr.c.x-fr.f.x*half,y:fr.c.y-fr.f.y*half,z:fr.c.z-fr.f.z*half};
    if(Math.max(a.y,b.y)+fr.r<-1)continue;
    out.capsules.push({id:'worm-'+fr.name,a,b,r:fr.r,core:fr.name==='seg'+worm.coreSeg});
  }
  return out;
}
function capsulePoint(c,p){
  const ax=c.b.x-c.a.x,ay=c.b.y-c.a.y,az=c.b.z-c.a.z,len=ax*ax+ay*ay+az*az;
  const t=len>0?Math.max(0,Math.min(1,((p.x-c.a.x)*ax+(p.y-c.a.y)*ay+(p.z-c.a.z)*az)/len)):0;
  return {x:c.a.x+ax*t,y:c.a.y+ay*t,z:c.a.z+az*t};
}
// The push that takes a body (feet y0, head y1, radius pad) out of the hull, or null (18장 hullPush, capsules only).
export function hullPush(h,x,z,y0,y1,pad){
  let best=null;
  const take=(px,py,pz,part)=>{const n=Math.hypot(px,py,pz);if(n>1e-6&&(!best||n<best.n))best={push:[px,py,pz],n,part};};
  for(const cap of h.capsules){
    let worst=null;
    for(let k=0;k<=4;k++){
      const y=y0+(y1-y0)*k/4,q=capsulePoint(cap,{x,y,z});
      const dx=x-q.x,dy=y-q.y,dz=z-q.z,flat=Math.hypot(dx,dz),lim=cap.r+pad;
      if(Math.abs(dy)>=lim)continue;
      const o=Math.sqrt(lim*lim-dy*dy)-flat;
      if(o>0&&(!worst||o>worst.o))worst={o,dx,dz,flat,dy};
    }
    if(!worst)continue;
    if(worst.flat<1e-6)take(worst.o,0,0,cap.id);else take(worst.dx/worst.flat*worst.o,0,worst.dz/worst.flat*worst.o,cap.id);
  }
  return best;
}
export function insideWorm(h,p){
  for(const cap of h.capsules){const q=capsulePoint(cap,p);if(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<cap.r)return cap.id;}
  return null;
}
// The first point (0..1) where a segment a->b enters the hull, or null (player rounds stop on the drawn body; the core
// segment is left open: its barrier and core spheres are the targets there).
export function hullEntry(h,a,b){
  let best=null;
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz);
  if(len<1e-6)return null;
  for(const cap of h.capsules){
    if(cap.core)continue;
    // Coarse sphere test first (capsule midpoint, half length + radius).
    const mx=(cap.a.x+cap.b.x)/2,my=(cap.a.y+cap.b.y)/2,mz=(cap.a.z+cap.b.z)/2,rr=Math.hypot(cap.a.x-mx,cap.a.y-my,cap.a.z-mz)+cap.r;
    const t0=Math.max(0,Math.min(1,((mx-a.x)*dx+(my-a.y)*dy+(mz-a.z)*dz)/(len*len)));
    if(Math.hypot(a.x+dx*t0-mx,a.y+dy*t0-my,a.z+dz*t0-mz)>rr)continue;
    // March the segment (2 m steps near the capsule) for the first point inside the node's own cylinder (no end caps:
    // the neighbours' caps would roof the core window; the spine's cylinders meet end to end).
    const steps=Math.max(8,Math.ceil(len/2));
    const ax=cap.b.x-cap.a.x,ay=cap.b.y-cap.a.y,az=cap.b.z-cap.a.z,l2=ax*ax+ay*ay+az*az;
    for(let k=0;k<=steps;k++){
      const t=k/steps;if(best!=null&&t>=best)break;
      const px=a.x+dx*t-cap.a.x,py=a.y+dy*t-cap.a.y,pz=a.z+dz*t-cap.a.z,u=l2>0?(px*ax+py*ay+pz*az)/l2:0;
      if(u<0||u>1)continue;
      if(Math.hypot(px-ax*u,py-ay*u,pz-az*u)<cap.r){best=t;break;}
    }
  }
  return best;
}
// Camera walls: the box round each capsule above the sand (the chase camera never sits inside the worm).
export function cameraWallsOf(h,out=[]){
  out.length=0;
  for(const cap of h.capsules){
    const cx=(cap.a.x+cap.b.x)/2,cz=(cap.a.z+cap.b.z)/2,w=Math.abs(cap.a.x-cap.b.x)+cap.r*1.6,d=Math.abs(cap.a.z-cap.b.z)+cap.r*1.6;
    out.push({x:cx,z:cz,w,d,bottom:Math.min(cap.a.y,cap.b.y)-cap.r*.8,h:Math.max(cap.a.y,cap.b.y)+cap.r*.8,yaw:0});
  }
  return out;
}
// Sockets the boss units ride: the core window (dorsal surface of the core segment), the barrier (its centre), the mouth.
// The core window turns round the segment to the side Gpi cuts (theta: radians from the dorsal side toward the right).
export const coreDir=(fr,theta=0)=>{const c=Math.cos(theta),s=Math.sin(theta);
  return {x:fr.up.x*c+fr.side.x*s,y:fr.up.y*c+fr.side.y*s,z:fr.up.z*c+fr.side.z*s};};
export function socketWorld(frames,name,theta=0){
  if(name==='core'){const fr=frames[1+worm.coreSeg],d=coreDir(fr,theta);return {x:fr.c.x+d.x*fr.r*.6,y:fr.c.y+d.y*fr.r*.6,z:fr.c.z+d.z*fr.r*.6,dir:d};}
  if(name==='barrier'||name==='body'){const fr=frames[1+worm.coreSeg];return {x:fr.c.x,y:fr.c.y,z:fr.c.z,dir:fr.up};}
  if(name==='mouth'){const fr=frames[0];return {x:fr.c.x+fr.f.x*16,y:fr.c.y+fr.f.y*16,z:fr.c.z+fr.f.z*16,dir:fr.f};}
  if(name==='head'){const fr=frames[0];return {x:fr.c.x,y:fr.c.y,z:fr.c.z,dir:fr.f};}
  return null;
}

// --- head routes: polylines the head runs along (scripted rises, curls, dives, breaches, the rim run, the leap) -------
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
function line(out,a,b,step=3){const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)/step));for(let k=1;k<=n;k++)out.push(lerp(a,b,k/n));return out;}
// An arc in the vertical plane of the horizontal direction h: from `top` (heading up) bending over toward h.
function curl(out,top,h,radius,theta,step=3){
  const c={x:top.x+h.x*radius,y:top.y,z:top.z+h.z*radius},n=Math.max(2,Math.ceil(radius*theta/step));
  for(let k=1;k<=n;k++){const t=theta*k/n;out.push({x:c.x-h.x*radius*Math.cos(t),y:c.y+radius*Math.sin(t),z:c.z-h.z*radius*Math.cos(t)});}
  return out;
}
const flatDir=(yaw)=>({x:Math.sin(yaw),y:0,z:-Math.cos(yaw)});
// Swim underground from the head to below p (a gentle bend, all below the sand).
export function swimTo(head,p,depth=worm.depth){
  const out=[],a={x:head.x,y:Math.min(head.y,depth),z:head.z};
  if(head.y>depth+.5)line(out,head,a,3);
  const mid={x:(a.x+p.x)/2,y:depth,z:(a.z+p.z)/2};line(out,a,mid,4);line(out,mid,{x:p.x,y:depth,z:p.z},4);
  return out;
}
// Rise at a point: up to `height`, curl over toward `yaw` (theta radians past vertical) and hold. Returns the
// underground approach (`swim`, ending right under p) and the rise (`up`), so the warning can sit between them.
export function risePath(head,p,height,yaw,{radius=46,theta=2.0,depth=worm.depth}={}){
  const swim=swimTo(head,{x:p.x-flatDir(yaw).x*8,z:p.z-flatDir(yaw).z*8},depth);
  const bottom={x:p.x,y:depth,z:p.z},top={x:p.x,y:height,z:p.z};
  line(swim,swim.at(-1)??head,bottom,3);swim[swim.length-1]={...bottom};
  const up=line([],bottom,top,3);curl(up,top,flatDir(yaw),radius,theta);
  return {swim,up};
}
// Breach: up through p to `height`, over (half turn) and down into the sand ahead, then on underground.
export function breachPath(head,p,height,yaw,{radius=34,depth=worm.depth}={}){
  const h=flatDir(yaw),swim=swimTo(head,{x:p.x-h.x*30,z:p.z-h.z*30},depth);
  const bottom={x:p.x,y:depth,z:p.z},top={x:p.x,y:height,z:p.z};
  line(swim,swim.at(-1)??head,bottom,3);swim[swim.length-1]={...bottom};
  const up=line([],bottom,top,3);curl(up,top,h,radius,Math.PI);
  const down={x:p.x+h.x*radius*2,y:height,z:p.z+h.z*radius*2};
  line(up,up.at(-1),{x:down.x,y:depth,z:down.z},3);line(up,up.at(-1),{x:down.x+h.x*120,y:depth,z:down.z+h.z*120},4);
  return {swim,up};
}
// Dive head-first from the current pose: bend down toward the head's heading and run on underground.
export function divePath(frames,{radius=40,depth=worm.depth}={}){
  const fr=frames[0],tip={x:fr.c.x+fr.f.x*17,y:fr.c.y+fr.f.y*17,z:fr.c.z+fr.f.z*17};
  let h=unitOf(fr.f.x,0,fr.f.z);if(!Number.isFinite(h.x)||Math.hypot(fr.f.x,fr.f.z)<.05)h=unitOf(fr.up.x,0,fr.up.z);
  const out=[];let p=tip,d=fr.f;
  // Turn the heading down in steps (a smooth arc), then straight to the depth.
  for(let k=0;k<30&&d.y>-.97;k++){const t=unitOf(d.x*.9+h.x*.05,d.y*.9-.22,d.z*.9+h.z*.05);p={x:p.x+t.x*4,y:p.y+t.y*4,z:p.z+t.z*4};out.push(p);d=t;}
  line(out,p,{x:p.x+h.x*40,y:depth,z:p.z+h.z*40},3);line(out,out.at(-1),{x:p.x+h.x*200,y:depth,z:p.z+h.z*200},4);
  return out;
}
// The rim run (cycle 2): laps of the basin at radius R, the back arching through the sand in humps.
export function rimPath(head,R,laps,{depth=-26,crest=16,wave=150,dir=1}={}){
  const a0=Math.atan2(head.x,-head.z),out=swimTo(head,{x:Math.sin(a0)*R,z:-Math.cos(a0)*R},depth);
  const n=Math.ceil(2*Math.PI*R*laps/4);
  for(let k=1;k<=n;k++){const t=a0+dir*k*4/R,arc=k*4;out.push({x:Math.sin(t)*R,y:depth+(crest-depth)*(.5+.5*Math.sin(arc/wave*2*Math.PI)),z:-Math.cos(t)*R});}
  return out;
}
// The leap (cycle 3): straight up from the vortex, over in a half turn and the head hanging down toward the pilot: an
// arch over the vortex with the core near 250 m (rise 245 m, turn radius 45 m, head 60 m down: the core sits 195.5 m
// behind the head tip, just past the top of the rising column).
export function leapPath(head,p,height,yaw,{radius=45,theta=Math.PI,drop=60,depth=worm.depth}={}){
  const path=risePath(head,p,height,yaw,{radius,theta,depth}),last=path.up.at(-1);
  line(path.up,last,{x:last.x,y:last.y-drop,z:last.z},3);
  return path;
}
export const flat=flatDir;

// --- the static field (rocks fitted by the extractor) -------------------------------------------------------------------
function seeded(seed){let s=seed>>>0;return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
export const rocks=(()=>{
  const rand=seeded(20077),out=[];
  while(out.length<26){
    const a=rand()*Math.PI*2,rr=140+rand()*520,x=Math.sin(a)*rr,z=-Math.cos(a)*rr;
    if(Math.hypot(x-start.x,z-start.z)<120||Math.hypot(x,z)<170)continue;
    if(holes.some(h=>Math.hypot(h.x-x,h.z-z)<110)||mounts.some(m=>Math.hypot(m.x-x,m.z-z)<60))continue;
    if(mesas.some(m=>Math.hypot(m.x-x,m.z-z)<m.r+50)||relays.some(r=>Math.hypot(r.x-x,r.z-z)<40))continue;
    if(out.some(o=>Math.hypot(o.x-x,o.z-z)<55)||Math.hypot(supply.x-x,supply.z-z)<70)continue;
    const w=6+rand()*12;out.push({id:'worm-rock-'+out.length,x,z,w,d:w*(.6+rand()*.5),h:4+rand()*8,ry:rand()*Math.PI});
  }
  return out;
})();
// Buried fibre cables (glowing runs over the sand): relay to relay and out to the rim (painted on the ground).
export const cables=[[-150,330,180,250],[180,250,420,-90],[420,-90,110,-170],[110,-170,-220,-420],[-220,-420,-420,-20],[-420,-20,-150,330],
  [-150,330,-260,700],[180,250,420,560],[420,-90,700,-160],[-220,-420,-300,-690],[-420,-20,-700,40],[110,-170,0,0]];
export const checkpointsAt={supply:{...point(supply.x,supply.z,0),id:'worm-raid-supply'}};
// The raid opens once the joining exchange and the opening drones are done; the worm rises in front of the pilot.
export const firstRise={distance:250};
