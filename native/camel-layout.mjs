// S18-A chapter 18 · 이동 요새 다큰낙타-Ω 격파. World layout, the walking fortress frame and its collision.
// World units are metres (the HUD shows distances x3). The route runs toward -z; `s` is the route distance.
// 원안 3,500 x 2,000 m snowfield -> 1,440 x 2,120 m flight box (the P-06 length rule: the 4 min approach becomes about
// 100 s and the raid walks the fortress about 800 m; the far plain is the sky's glacier ranges and the blizzard veil).
// The fortress (C-02, 180 m) walks from s 1,980 toward the border wall behind the launch line; its pose is mission
// state from the first tick (the field draws it, the hull collides), the boss units ride that pose once the raid opens.
export const cap=43.4;
const origin=1000;
export const station=z=>origin-z;
export const point=(s,x=0,height=0)=>({s,x,z:origin-s,height});
export const limits={x:720,z:1060,ceiling:200};
export const ink={glacier:0x0f172a,frost:0xe0f2fe,cryo:0x06b6d4,cryoLight:0x67e8f9,emerald:0x10b981,flame:0xf97316,rapier:0x3b82f6,
  ivory:0xdcd6c8,navy:0x27324a,gold:0xc9a463,danger:0xff3b30,amber:0xf5b942,white:0xf4f8ff};
export const start=point(0,0,0);

// --- the fortress (model metres: along = forward of the body centre, across = to its right, up from the snow) -----------
// 3-view sheet (S18-BC sheet-camel-a): a long ivory armour box on four thick legs with round cyan knee joints, two cryo
// domes on the back with the core hatch between them, a horse-like head on a forward neck, a segmented tail with ice
// crystals, three icicle flak clusters along each deck edge. 180 m tail tip to muzzle; standing deck 78 m, kneeling 65 m
// (원안 '고도 +65m 상부 갑판').
export const fortress={
  deck:78,bottom:50,crouch:13,
  hull:{rear:-60,front:58,half:21},
  hips:{front:44,rear:-42,across:17},
  thigh:29,shin:28.5,foot:{along:24,across:18,h:8},
  thighR:8.6,shinR:8,
  stride:34,speed:4.2,crawl:1.4,lift:9,
  humps:[{id:'f',along:22,r:16.5,top:12,h:21},{id:'r',along:-30,r:16.5,top:12,h:21}],
  core:{along:-4,r:7.5,h:7,rise:3.2},
  // Icicle flak clusters (원안 '고드름 대공포 6문'): three per deck edge, each facing across the deck (EF arc 75 deg).
  guns:[[42,-18.5],[4,-19],[-46,-18.5],[42,18.5],[4,19],[-46,18.5]].map(([along,across],i)=>({id:'camel-aa-'+(i+1),along,across,
    face:across<0?Math.PI/2:-Math.PI/2})),
  start:1980,maxProgress:1440,sway:{amp:70,len:210,x:150},
};
const F=fortress;
// The walking line: progress p (m) from s 1,980 toward the border, a slow S (70 m, 1.3 km period) 150 m east of the
// launch line, so a pilot coming from the depot meets it three-quarters on (the 180 m flank reads on the B3 card).
export function pathPose(p){
  const k=Math.min(Math.max(p,0),F.maxProgress),s=F.start-k,x=F.sway.x+F.sway.amp*Math.sin(k/F.sway.len),dx=F.sway.amp/F.sway.len*Math.cos(k/F.sway.len);
  return {x,z:origin-s,yaw:Math.atan2(dx,-1),s};
}
// Local (along, across, up) -> world. Forward f = (sin yaw, -cos yaw), right r = (cos yaw, sin yaw).
export function toWorld(f,along,across,up=0){
  const c=Math.cos(f.yaw),s=Math.sin(f.yaw);
  return {x:f.x+s*along+c*across,y:up,z:f.z-c*along+s*across};
}
export function toLocal(f,p){
  const c=Math.cos(f.yaw),s=Math.sin(f.yaw),dx=p.x-f.x,dz=p.z-f.z;
  return {along:dx*s-dz*c,across:dx*c+dz*s};
}
export const deckTop=f=>F.deck-(f.crouch??0)+(f.heave??0);
export const bodyBottom=f=>F.bottom-(f.crouch??0)+(f.heave??0);
export const legIds=['fl','fr','rl','rr'];
// Pace gait (a camel moves both legs of a side together): left pair phase 0, right pair phase 0.5. Stance 64 %.
const legPhase={fl:0,rl:0,fr:.5,rr:.5};
const hipOf=(id)=>({along:id[0]==='f'?F.hips.front:F.hips.rear,across:id[1]==='l'?-F.hips.across:F.hips.across});
// Foot target in the body frame for one leg at gait g (cycles) and its lift.
function footTarget(f,id){
  if(f.pads?.[id])return f.pads[id];
  const hip=hipOf(id),broken=f.broken?.has?.(id);
  const ph=((f.gait??0)+legPhase[id])%1,stance=.64;
  let along,lift=0;
  const reach=F.stride*(broken?.35:1)*(f.walking===false?0:1);
  if(ph<stance){along=reach*(.5-ph/stance);}
  else{const t=(ph-stance)/(1-stance);along=reach*(-.5+t);lift=Math.sin(t*Math.PI)*F.lift*(broken?.3:1)*(f.walking===false?0:1);}
  // Kneeling: the feet splay out a little and the knees come forward.
  const splay=(f.crouch??0)/F.crouch*3;
  return {along:hip.along+along+(f.crouch??0)*.35,across:hip.across+Math.sign(hip.across)*splay,up:lift};
}
// Two-bone leg: hip (body) -> knee -> ankle over the foot. The plane of the leg holds the hip, the ankle and the way
// forward, so a foot planted off to one side still sits at the end of the shin. A foot the body has outrun comes along
// on the end of the leg instead of being left standing on its own.
export function legPose(f,id){
  const hip=hipOf(id),foot=footTarget(f,id),hy=bodyBottom(f)+2,L1=F.thigh,L2=F.shin,reach=L1+L2-.35;
  let ax=foot.along-hip.along,az=foot.across-hip.across;
  const ay=(foot.up+F.foot.h)-hy,flat=Math.hypot(ax,az),room=Math.sqrt(Math.max(0,reach*reach-ay*ay));
  if(flat>room){ax*=room/flat;az*=room/flat;}
  const d=Math.max(1,Math.hypot(ax,ay,az)),x=ax/d,y=ay/d,z=az/d;
  const cosK=Math.max(-1,Math.min(1,(L1*L1+d*d-L2*L2)/(2*L1*d))),sinK=Math.sqrt(1-cosK*cosK),side=Math.sqrt(Math.max(1e-6,1-x*x));
  // The knee leaves the hip-ankle line towards the front (along +), square to that line.
  const knee={along:hip.along+L1*(x*cosK+side*sinK),up:hy+L1*(y*cosK-x*y/side*sinK),across:hip.across+L1*(z*cosK-x*z/side*sinK)};
  const along=hip.along+ax,across=hip.across+az;
  return {id,hip:{along:hip.along,across:hip.across,up:hy},knee,
    ankle:{along,across,up:foot.up+F.foot.h},foot:{along,across,up:foot.up}};
}
export function legsOf(f){return legIds.map(id=>legPose(f,id));}
// The way a camel lies down: the feet stay under the hips and the knees go to the ground in front of them. k: how far.
export const kneeling=26;
export const kneelPads=(pads,k)=>Object.fromEntries(legIds.map(id=>{
  const hip=hipOf(id),to={along:hip.along-2.5,across:hip.across*1.12,up:0},from=pads?.[id]??to;
  return [id,{along:from.along+(to.along-from.along)*k,across:from.across+(to.across-from.across)*k,up:from.up*(1-k)}];
}));

// --- the fortress hull: oriented boxes (box.yaw = -fortress yaw: local x = across, local z = -along), cylinders and
// leg capsules, rebuilt from the pose every tick. The same boxes are the chase camera's walls (stage.cameraWalls). ---------
export function hullOf(f,out={boxes:[],cylinders:[],capsules:[]}){
  const D=deckTop(f),B=bodyBottom(f);
  out.boxes.length=out.cylinders.length=out.capsules.length=0;
  const box=(id,a0,a1,half,b0,b1,x0=-half,x1=half)=>{const c=toWorld(f,(a0+a1)/2,(x0+x1)/2);
    out.boxes.push({id,x:c.x,z:c.z,w:x1-x0,d:a1-a0,bottom:b0,h:b1,yaw:-f.yaw,top:true});};
  box('camel-hull',F.hull.rear,F.hull.front,F.hull.half,B,D);
  box('camel-chest',F.hull.front-2,F.hull.front+7,15,B+3,D-3);
  box('camel-neck',F.hull.front+4,F.hull.front+20,8,D-6,D+11);
  box('camel-head',F.hull.front+16,F.hull.front+32,7.5,D+3,D+18);
  box('camel-tail',F.hull.rear-28,F.hull.rear,4.5,D-17,D-6);
  for(const h of F.humps){const c=toWorld(f,h.along,0);out.cylinders.push({id:'camel-hump-'+h.id,x:c.x,z:c.z,r:h.r-1,bottom:D,h:D+h.h,top:true});}
  if(f.coreOpen){const c=toWorld(f,F.core.along,0);out.cylinders.push({id:'camel-core',x:c.x,z:c.z,r:F.core.r,bottom:D,h:D+F.core.h,top:false});}
  for(const leg of legsOf(f)){
    const hip=toWorld(f,leg.hip.along,leg.hip.across,leg.hip.up),knee=toWorld(f,leg.knee.along,leg.knee.across,leg.knee.up);
    const ankle=toWorld(f,leg.ankle.along,leg.ankle.across,leg.ankle.up);
    out.capsules.push({id:'camel-thigh-'+leg.id,a:hip,b:knee,r:F.thighR});
    out.capsules.push({id:'camel-shin-'+leg.id,a:knee,b:ankle,r:F.shinR});
    const c=toWorld(f,leg.foot.along+2,leg.foot.across);
    out.boxes.push({id:'camel-foot-'+leg.id,x:c.x,z:c.z,w:F.foot.across,d:F.foot.along,bottom:leg.foot.up,h:leg.foot.up+F.foot.h,yaw:-f.yaw,top:true});
  }
  return out;
}
// A box in its own frame (the camera-boom convention): local x along w, local z along d.
export function boxLocal(b,p){
  const c=Math.cos(b.yaw),s=Math.sin(b.yaw),dx=p.x-b.x,dz=p.z-b.z;
  return {x:dx*c-dz*s,z:dx*s+dz*c};
}
// Standable tops under a body (the deck, the head and neck, the domes, the feet): the highest top whose footprint holds
// the body centre and whose top is at most 0.6 m above the feet (원안 '요새 등에 직접 착지').
export function hullFloor(h,body,floor=0){
  for(const b of h.boxes){
    if(!b.top||body.y<b.h-.6||b.h<=floor)continue;
    const l=boxLocal(b,body);
    if(Math.abs(l.x)<=b.w/2&&Math.abs(l.z)<=b.d/2)floor=b.h;
  }
  for(const c of h.cylinders){
    if(!c.top||body.y<c.h-.6||c.h<=floor)continue;
    if(Math.hypot(body.x-c.x,body.z-c.z)<=c.r)floor=c.h;
  }
  return floor;
}
function capsulePoint(c,p){
  const ax=c.b.x-c.a.x,ay=c.b.y-c.a.y,az=c.b.z-c.a.z,len=ax*ax+ay*ay+az*az;
  const t=len>0?Math.max(0,Math.min(1,((p.x-c.a.x)*ax+(p.y-c.a.y)*ay+(p.z-c.a.z)*az)/len)):0;
  return {x:c.a.x+ax*t,y:c.a.y+ay*t,z:c.a.z+az*t};
}
// The push that takes a body (feet y0, head y1, radius pad) out of the hull, or null. Tops it stands on never push.
export function hullPush(h,x,z,y0,y1,pad){
  let best=null;
  const take=(px,py,pz,part)=>{const n=Math.hypot(px,py,pz);if(n>1e-6&&(!best||n<best.n))best={push:[px,py,pz],n,part};};
  for(const b of h.boxes){
    if(y1<=b.bottom||y0>=b.h-.35)continue;
    const l=boxLocal(b,{x,z}),ox=b.w/2+pad-Math.abs(l.x),oz=b.d/2+pad-Math.abs(l.z);
    if(ox<=0||oz<=0)continue;
    const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
    // Local axis to world: inverse of boxLocal's rotation.
    const lx=Math.sign(l.x||1)*ox,lz=Math.sign(l.z||1)*oz;
    const down=y1-b.bottom;
    if(ox<=oz&&ox<=down)take(lx*c+0*s,0,-lx*s,b.id);
    else if(oz<=down)take(lz*s,0,lz*c,b.id);
    else take(0,-down,0,b.id);
  }
  for(const cy of h.cylinders){
    if(y1<=cy.bottom||y0>=cy.h-.35)continue;
    const dx=x-cy.x,dz=z-cy.z,d=Math.hypot(dx,dz),o=cy.r+pad-d;
    if(o<=0)continue;
    if(d<1e-6)take(o,0,0,cy.id);else take(dx/d*o,0,dz/d*o,cy.id);
  }
  for(const cap of h.capsules){
    // The body as a vertical segment: test it at five heights against the slanted axis, keep the deepest.
    let worst=null;
    for(let k=0;k<=4;k++){
      const y=y0+(y1-y0)*k/4,q=capsulePoint(cap,{x,y,z});
      const dx=x-q.x,dy=y-q.y,dz=z-q.z,flat=Math.hypot(dx,dz),lim=cap.r+pad;
      if(Math.abs(dy)>=lim)continue;
      const o=Math.sqrt(lim*lim-dy*dy)-flat;
      if(o>0&&(!worst||o>worst.o))worst={o,dx,dz,flat};
    }
    if(!worst)continue;
    if(worst.flat<1e-6)take(worst.o,0,0,cap.id);else take(worst.dx/worst.flat*worst.o,0,worst.dz/worst.flat*worst.o,cap.id);
  }
  return best;
}
// Is a point inside the drawn hull (the cockpit test)?
export function insideFortress(h,p){
  for(const b of h.boxes){if(p.y<=b.bottom||p.y>=b.h)continue;const l=boxLocal(b,p);if(Math.abs(l.x)<b.w/2&&Math.abs(l.z)<b.d/2)return b.id;}
  for(const c of h.cylinders){if(p.y>c.bottom&&p.y<c.h&&Math.hypot(p.x-c.x,p.z-c.z)<c.r)return c.id;}
  for(const cap of h.capsules){const q=capsulePoint(cap,p);if(Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)<cap.r)return cap.id;}
  return null;
}
export function onDeck(f,p,pad=0){
  const l=toLocal(f,p);
  return l.along>=F.hull.rear-pad&&l.along<=F.hull.front+pad&&Math.abs(l.across)<=F.hull.half+pad;
}
// Camera walls: boxes as they are, a dome and the open core as their squares, a leg segment as the box round it.
export function cameraWallsOf(f,h,out=[]){
  out.length=0;
  for(const b of h.boxes)out.push(b);
  for(const c of h.cylinders)out.push({x:c.x,z:c.z,w:c.r*1.7,d:c.r*1.7,bottom:c.bottom,h:c.h,yaw:-f.yaw});
  for(const cap of h.capsules){
    const la=toLocal(f,cap.a),lb=toLocal(f,cap.b),c=toWorld(f,(la.along+lb.along)/2,(la.across+lb.across)/2);
    out.push({x:c.x,z:c.z,w:Math.abs(la.across-lb.across)+cap.r*1.6,d:Math.abs(la.along-lb.along)+cap.r*1.6,
      bottom:Math.min(cap.a.y,cap.b.y)-cap.r*.6,h:Math.max(cap.a.y,cap.b.y)+cap.r*.6,yaw:-f.yaw});
  }
  return out;
}
// Sockets the boss units ride (model metres): knees, dome cores, the core, the flak clusters, the mortar (head).
export function socketWorld(f,name){
  const D=deckTop(f);
  if(name.startsWith('knee-')){const leg=legPose(f,name.slice(5));const w=toWorld(f,leg.knee.along,leg.knee.across);return {...w,y:leg.knee.up,yaw:f.yaw};}
  if(name.startsWith('hump-')){const h=F.humps.find(q=>q.id===name.slice(5));const w=toWorld(f,h.along,0);return {...w,y:D+h.top,yaw:f.yaw};}
  if(name==='core'){const w=toWorld(f,F.core.along,0);return {...w,y:D+(f.coreRise??0),yaw:f.yaw};}
  if(name.startsWith('camel-aa-')){const g=F.guns.find(q=>q.id===name);const w=toWorld(f,g.along,g.across);return {...w,y:D,yaw:f.yaw+g.face};}
  if(name==='mortar'){const w=toWorld(f,F.hull.front+26,0);return {...w,y:D+16,yaw:f.yaw};}
  if(name==='body'){return {x:f.x,y:0,z:f.z,yaw:f.yaw};}
  return null;
}

// --- the static field (authored blocks are their own colliders; rocks and pylons are fitted by the extractor) --------------
function seeded(seed){let s=seed>>>0;return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
const box=(id,s,x,w,d,h,extra={})=>{const p=point(s,x);return {id,x:p.x,z:p.z,w,d,h,...extra};};
// The border defence line behind the launch (원안 '소버린 설원 국경'): frosted concrete wall bays and watch towers.
export const borderWall=Array.from({length:21},(_,i)=>box('camel-border-wall-'+i,-34,-700+i*70,56,6,10,{kind:'wall'}));
export const borderTowers=[-520,-180,180,520].map((x,i)=>box('camel-border-tower-'+i,-30,x,12,12,34,{kind:'tower'}));
// The forward depot (the supply point): containers round the pad, a control hut.
export const depot={...point(600,-40,0),pad:22};
export const depotBlocks=[
  box('camel-depot-hut',618,-78,14,10,8,{kind:'hut'}),
  ...[[574,-84],[586,-84],[598,-84]].map(([s,x],i)=>box('camel-depot-crate-'+i,s,x,7,13,6.2,{kind:'crate'})),
  ...[[640,-14],[640,-2]].map(([s,x],i)=>box('camel-depot-crate-'+(3+i),s,x,13,7,6.2,{kind:'crate'})),
  box('camel-depot-crate-5',640,-8,13,7,12.4,{kind:'crate',bottom:6.2}),
];
// Ruined radar stations on the plain (cover from the mortars; the low walls are jumped).
export const radars=[{s:300,x:290},{s:960,x:-330},{s:1480,x:300}].map((r,i)=>({id:'camel-radar-'+i,...point(r.s,r.x),i}));
export const radarBlocks=radars.flatMap(r=>{const s=r.s;return [
  box(r.id+'-base',s,r.x,34,30,6,{kind:'base'}),
  box(r.id+'-wall-a',s-12,r.x-12,4,6,15,{kind:'ruin',bottom:6}),
  box(r.id+'-wall-b',s+10,r.x+9,14,4,11,{kind:'ruin',bottom:6}),
  box(r.id+'-mast',s,r.x+4,5,5,30,{kind:'mast',bottom:6}),
];});
export const blocks=[...borderWall,...borderTowers,...depotBlocks,...radarBlocks];
// Glacier boulders and seracs, clear of the fortress corridor (x 10~290) and the launch line.
export const rocks=(()=>{
  const rand=seeded(18077),out=[];
  while(out.length<30){
    const s=80+rand()*1840,side=rand()<.5?-1:1,x=side<0?-(60+rand()*590):320+rand()*330;
    if(radars.some(r=>Math.hypot(r.x-x,r.z-point(s).z)<70))continue;
    if(Math.hypot(depot.x-x,depot.z-point(s).z)<90)continue;
    if(out.some(o=>Math.hypot(o.x-x,o.z-point(s).z)<60))continue;
    const serac=rand()<.35,w=serac?7+rand()*8:12+rand()*20,h=serac?16+rand()*20:7+rand()*12;
    out.push({id:'camel-rock-'+out.length,...point(s,x),w,d:w*(.6+rand()*.6),h,ry:rand()*Math.PI,serac});
  }
  return out;
})();
// S18-POLISH: broken lake-ice slabs pushed up through the snow in clusters on the flanks (the key art's foreground
// floes). Low (2~5.5 m, a third sunk), clear of the fortress corridor, the launch-depot line, the pylon line, the radars,
// the depot and every rock; each slab is an instanced box (its collider is the extractor's turned box).
export const iceSlabs=(()=>{
  const rand=seeded(18241),out=[],centres=[];
  for(let tries=0;centres.length<12&&tries<400;tries++){
    const s=140+rand()*1740,side=rand()<.5?-1:1,x=side<0?-(130+rand()*500):335+rand()*320,z=point(s).z;
    if(Math.abs(x-383)<34)continue;
    if(radars.some(r=>Math.hypot(r.x-x,r.z-z)<90)||Math.hypot(depot.x-x,depot.z-z)<130)continue;
    if(rocks.some(o=>Math.hypot(o.x-x,o.z-z)<42)||centres.some(c=>Math.hypot(c.x-x,c.z-z)<150))continue;
    centres.push({x,z});
  }
  for(const c of centres){
    const n=3+Math.floor(rand()*3);
    for(let k=0;k<n;k++){
      const a=rand()*Math.PI*2,d=k?10+rand()*20:0,x=c.x+Math.cos(a)*d,z=c.z+Math.sin(a)*d;
      if(rocks.some(o=>Math.hypot(o.x-x,o.z-z)<26)||Math.abs(x-383)<22)continue;
      const w=8+rand()*14,h=2.2+rand()*3.3;
      out.push({id:'camel-ice-slab-'+out.length,x,z,w,d:5+rand()*7,h,ry:rand()*Math.PI,rx:(rand()-.5)*.16,rz:(rand()-.5)*.16});
    }
  }
  return out;
})();
// Frozen transmission towers along x = +380 (lattice columns; round colliders).
export const pylons=Array.from({length:11},(_,i)=>{const s=110+i*172,x=380+((i%2)?14:-8);return {id:'camel-pylon-'+i,...point(s,x),r:4.2,h:52};});
export const checkpointsAt={supply:{...point(600,-40,0),id:'camel-raid-supply'}};
// The fortress where a supply resume finds it (the raid opens about 450 m from the depot).
export const stagingProgress=860;
// The raid opens within this horizontal range of the fortress centre (the B3 card, the boss music): close enough that the
// 180 m body fills the card (the first cut at 430 m left it a far silhouette in the haze, 260 m a third of the frame).
export const raidRange=210;
