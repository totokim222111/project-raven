// S14 chapter 14 · 패치워크 아레나 탈환 (OP-14: PATCHWORK DOME). World layout and collision.
// World units are metres (the HUD shows distances x3). Zone A runs straight toward -z (station s = route distance);
// zones B and C sit inside the festival dome, a drum of radius 262~272 m around the dome centre.
// Zone A 0~588 the festival outer gate plaza (floor 0 -> +40): a street of tall neon festival halls on both sides
//   (their roofs stand over the flight ceiling), fluorescent patchwork arches across the plaza, giant speaker towers.
// The dome gate (drum south, s 588~598) opens onto
// Zone B the second-floor sound ring (원안 '돔 내부를 감싸는 360도 원형 조명 트러스 회랑'): a ring deck r 205~262 that climbs
//   +40 -> +95 clockwise from the gate (east) to the north, inner truss pylons with the overhead lighting truss ring,
//   road cases, the four auxiliary METR jam relays; the jamming curtain over the inner edge holds the pilot on the deck
//   until all four relays are down; stage scaffold barricades close the ring west of the gate and past the north.
// Zone C the central patchwork stage (원안 '지름 300m 원형 콘서트 아레나'): the LED equalizer floor (r 150, +40), the
//   seating bowl up to the deck, eight audio spectrum pillars, four speaker stacks, the stepped matte-black METR jamming
//   tower in the centre (it breaks open when the queen falls) whose spire pierces the dome cap.
// Axis-aligned solids here are drawn from the same numbers (patch-field.mjs); turned and round pieces (the drum, pylons,
// railing, pillars, stacks, cases, barricades) get their colliders from the drawn scene (tools/solids_extract.mjs).
export const cap=43.4;
const origin=950;
export const point=(s,x=0,height=0)=>({s,x,z:origin-s,height});
// 원안 2.2: festival coral, turquoise and gold against the jamming tower's matte carbon black. Red is danger only
// (the tower's warning lamps are its own, dim; the HUD keeps red for incoming fire).
export const ink={coral:0xfb7185,turquoise:0x2dd4bf,gold:0xfacc15,carbon:0x111827,magenta:0xff5fd0,rose:0xe05a8a,pearl:0xece2e6,
  violet:0x7c3aed,night:0x120c24,steel:0x3b3f4c,warn:0x7f1d1d};
export const limits={x:300,z:1100,ceiling:240};
export const floorY=40;
const F=floorY;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// --- the dome ---------------------------------------------------------------------------------------------------------
// Drum wall r 262~272 to +300 (over the ceiling), the cap above it; the ring deck r 205~262; the stage r < 150.
export const dome={x:0,z:origin-860,wall:[262,272],deck:[205,262],route:233,arena:150,top:300,cap:430,segments:60,
  gate:{half:29,top:F+72},curtain:212,pylonR:208,pylonTop:58,pillarR:172,stackR:190};
export const rOf=p=>Math.hypot(p.x-dome.x,p.z-dome.z);
// Angle around the dome: 0 at the gate (south, toward the plaza), +π/2 east, ±π north.
export const phiOf=p=>Math.atan2(p.x-dome.x,p.z-dome.z);
export const ringAt=(phi,r=dome.route,height=0)=>({x:dome.x+Math.sin(phi)*r,z:dome.z+Math.cos(phi)*r,height,phi,r});
// The deck climbs from +40 at the gate to +95 at the north, the same on both halves of the ring.
export const deckLow=.2,deckHigh=2.9;
export function deckH(phi){const a=Math.abs(wrap(phi));return F+55*clamp((a-deckLow)/(deckHigh-deckLow),0,1);}
// The route around the ring: clockwise from the gate (φ 0) to the north (φ π).
export const ringStart=600,ringEnd=ringStart+Math.PI*dome.route;
export const arenaStation=ringEnd+dome.route;
export function station(p){
  const r=rOf(p);
  if(r>=dome.wall[1]||p.z>dome.z+dome.wall[0])return origin-p.z;
  if(r<dome.arena)return ringEnd+(dome.route-r);
  return ringStart+wrap(phiOf(p))*dome.route;
}
export const zones={A:[0,588],B:[588,ringEnd],C:[ringEnd,arenaStation]};

// --- the floor ---------------------------------------------------------------------------------------------------------
export const slopes=[[40,0],[200,12],[300,12],[520,F]];
export function plazaAt(s){
  if(s<=slopes[0][0])return slopes[0][1];
  for(let i=1;i<slopes.length;i++){const [s0,h0]=slopes[i-1],[s1,h1]=slopes[i];if(s<=s1)return h0+(h1-h0)*(s-s0)/(s1-s0);}
  return F;
}
export function groundHeight(x,z){
  const r=Math.hypot(x-dome.x,z-dome.z);
  if(r>=dome.wall[0])return plazaAt(origin-z);
  const phi=Math.atan2(x-dome.x,z-dome.z);
  if(r>=dome.deck[0])return deckH(phi);
  if(r>=dome.arena)return F+(deckH(phi)-F)*(r-dome.arena)/(dome.deck[0]-dome.arena);
  return F;
}
export const groundAt=s=>s<ringStart?plazaAt(s):s<=ringEnd?deckH((s-ringStart)/dome.route):F;
const maxGround=F+55;
// Line of sight against the floor (plaza slope, ring deck, seating bowl): 3 m samples, refined linearly.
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

function seeded(seed){let s=seed>>>0;return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
const box=(id,s,x,w,d,bottom,h,extra={})=>{const p=point(s,x);return {id,x:p.x,z:p.z,w,d,bottom,h,...extra};};

// --- Zone A: the festival hall street ---------------------------------------------------------------------------------
// Inner faces ~78 m off the axis (a 156 m plaza), 24 m steps with jagged façades; each hall a 46 m deep block whose
// roof stands over the flight ceiling, a lower annex behind it. They run into the drum.
export const innerA=s=>s>540?78+Math.min(30,(s-540)*.6):78;
export const halls=(()=>{
  const rand=seeded(14077),out=[];
  for(const side of [-1,1])for(let s=-80,k=0;s<580;k++){
    const step=24,jag=10*rand(),inner=Math.round((innerA(s+12)+jag)*2)/2,w=46;
    const top=Math.round(Math.max(limits.ceiling+20+60*rand(),plazaAt(s)+limits.ceiling));
    out.push(box(`patch-hall-${side<0?'w':'e'}${k}`,s+step/2,side*(inner+w/2),w,step+2,plazaAt(s)-8,top,{kind:'hall',side,row:0,inner,tone:k%5}));
    const back=Math.round((inner+30+10*rand())*2)/2;
    out.push(box(`patch-hall-${side<0?'w':'e'}${k}-back`,s+10,side*(back+16),32,18,plazaAt(s)-8,Math.round(top+20+40*rand()),
      {kind:'hall',side,row:1,inner:back,tone:(k+2)%5}));
    s+=step;
  }
  out.push(box('patch-hall-mouth',-96,0,2*(innerA(0)+60),40,-8,limits.ceiling+40,{kind:'hall',side:0,row:0,inner:0,tone:0}));
  return out;
})();
// Fluorescent patchwork arches across the plaza (원안 '형광 패치워크 아치'): two legs and a beam. The beam is a ceiling
// (overhangs) that a frame flies under.
export const arches=[110,230,350,470].map((s,i)=>{
  const g=plazaAt(s),half=58-6*(i%2),top=g+44+i*3;
  return {id:'patch-arch-'+i,s,g,half,top,
    legs:[-1,1].map(side=>box(`patch-arch-${i}-${side<0?'w':'e'}`,s,side*half,6,6,g-1,top,{kind:'arch-leg'})),
    beam:box(`patch-arch-${i}-beam`,s,0,2*half+6,6,top-5,top,{kind:'arch-beam'})};
});
// Giant speaker towers in front of the halls (원안 '거대 스피커 타워'): stacked cabinets.
export const speakers=[[60,-1],[150,1],[190,-1],[290,1],[320,-1],[420,1],[440,-1],[520,1]].map(([s,side],i)=>{
  // S14-POLISH: taller stacks (key art '대형 스피커 탑'), the same footprint.
  const g=plazaAt(s),x=side*(innerA(s)-14),h=66+14*(i%3);
  return box('patch-speaker-'+i,s,x,16,14,g-1,g+h,{kind:'speaker',side});
});
// Low stage risers and crowd barriers as cover in the plaza (solids from the scene: turned boxes).
export const risers=(()=>{
  const rand=seeded(1414),out=[];
  for(let k=0;k<12;k++){const s=70+k*40+rand()*12,x=(rand()-.5)*100,g=plazaAt(s);
    out.push({id:'patch-riser-'+k,...point(s,x),y:g,w:10+rand()*8,d:5+rand()*4,h:3+rand()*3.5,ry:(rand()-.5)*.9,ground:g});}
  return out;
})();

// --- the drum, the gate, the ring --------------------------------------------------------------------------------------
export const drum=Array.from({length:dome.segments},(_,i)=>{
  const a=(i+.5)/dome.segments*Math.PI*2,r=(dome.wall[0]+dome.wall[1])/2;
  return {id:'patch-drum-'+i,i,angle:a,x:dome.x+Math.sin(a)*r,z:dome.z+Math.cos(a)*r,w:2*Math.PI*dome.wall[1]/dome.segments+1,
    d:dome.wall[1]-dome.wall[0],bottom:F-4,h:dome.top};
}).filter(c=>!(Math.abs(Math.sin(c.angle)*((dome.wall[0]+dome.wall[1])/2))<dome.gate.half&&Math.cos(c.angle)>0));
// The dome's outer annex on both sides of the gate (r 272~330): it closes the hall street against the drum.
export const collar=(()=>{
  const out=[];
  for(const side of [-1,1])for(let a=.15,k=0;a<.9;a+=.065,k++){
    const r=301,ang=side*a;
    out.push({id:`patch-collar-${side<0?'w':'e'}${k}`,angle:ang,x:dome.x+Math.sin(ang)*r,z:dome.z+Math.cos(ang)*r,w:2*Math.PI*330*.065/(2*Math.PI)+3,
      d:58,bottom:F-6,h:dome.top-20});
  }
  return out;
})();
// The gate lintel spans the gap from the gate top to the drum top (axis-aligned).
export const gateLintel={id:'patch-gate-lintel',x:dome.x,z:dome.z+(dome.wall[0]+dome.wall[1])/2,w:2*dome.gate.half+4,
  d:dome.wall[1]-dome.wall[0]+2,bottom:dome.gate.top,h:dome.top,kind:'lintel'};
// Inner truss pylons along the deck edge (every 6°) carrying the overhead lighting truss ring.
export const pylons=Array.from({length:60},(_,i)=>{
  const a=(i+.5)/60*Math.PI*2,g=deckH(a);
  return {id:'patch-pylon-'+i,i,angle:a,...ringAt(a,dome.pylonR),r:1.6,bottom:g-1,h:g+dome.pylonTop};
});
// The low inner railing (a 1.6 m lip on the deck edge, turned boxes).
export const railing=Array.from({length:120},(_,i)=>{
  const a=(i+.5)/120*Math.PI*2,g=deckH(a);
  return {id:'patch-rail-'+i,i,angle:a,...ringAt(a,dome.deck[0]+.8),w:2*Math.PI*dome.deck[0]/120+.4,d:1.2,bottom:g-1,h:g+1.6};
});
// Stage scaffold barricades that close the ring deck west of the gate and past the north (LED screen towers).
export const barricades=[-.36,Math.PI+.36].map((a,i)=>({id:'patch-barricade-'+i,angle:a,...ringAt(a,(dome.deck[0]+dome.wall[0])/2),
  w:dome.wall[0]-dome.deck[0]+6,d:16,bottom:deckH(a)-2,h:limits.ceiling+40}));
// Road cases on the deck (cover).
export const cases=(()=>{
  const rand=seeded(1440),out=[];
  for(let k=0;k<16;k++){const a=.35+k*.17+rand()*.06,r=222+rand()*30,g=deckH(a),stack=k%4===1;
    if([.62,1.28,1.96,2.62].some(b=>Math.abs(a-b)<.07))continue;
    out.push({id:'patch-case-'+k,angle:a,...ringAt(a,r),y:g,w:7+rand()*3,d:4.5,h:stack?8.5:4.2,ry:a+(rand()-.5)*.6,ground:g});}
  return out;
})();
// The four auxiliary METR jam relays on the deck (원안 '보조 방해 중계기 4기'): a base block and a mast with a black
// emitter box; the unit's hit sphere is the emitter. A destroyed relay leaves its base.
export const relays=[.62,1.28,1.96,2.62].map((a,i)=>{
  const p=ringAt(a,dome.deck[0]+22),g=deckH(a),mast=g+24;
  const b=(id,w,d,bottom,h,extra)=>({id,x:p.x,z:p.z,w,d,bottom,h,...extra});
  return {id:'patch-relay-'+(i+1),angle:a,x:p.x,z:p.z,ground:g,top:mast,
    base:b('patch-relay-base-'+(i+1),8,8,g-1,g+6,{kind:'relay-base'}),
    mast:b('patch-relay-mast-'+(i+1),3,3,g+6,mast,{kind:'relay-mast',dynamic:true})};
});

// --- Zone C: the stage ------------------------------------------------------------------------------------------------
// The stepped METR tower (axis-aligned tiers; dynamic: it breaks open when the queen falls).
export const tower={x:dome.x,z:dome.z,tiers:[[26,F-2,F+44],[18,F+44,F+92],[11,F+92,F+132],[5,F+132,limits.ceiling+30]],spire:F+400};
export const towerBlocks=tower.tiers.map(([w,bottom,h],i)=>({id:'patch-tower-'+i,x:tower.x,z:tower.z,w,d:w,bottom,h,kind:'tower',dynamic:true}));
// Eight audio spectrum pillars on the seating bowl and four speaker stacks between them.
export const spectrum=Array.from({length:8},(_,i)=>{
  const a=(i+.5)/8*Math.PI*2,p=ringAt(a,dome.pillarR);
  return {id:'patch-spectrum-'+i,i,angle:a,x:p.x,z:p.z,w:9,d:9,bottom:groundHeight(p.x,p.z)-2,h:F+118};
});
export const stacks=[1,3,5,7].map((k,i)=>{
  const a=k*Math.PI/4,p=ringAt(a,dome.stackR);
  return {id:'patch-stack-'+i,i,angle:a,x:p.x,z:p.z,w:16,d:12,bottom:groundHeight(p.x,p.z)-2,h:groundHeight(p.x,p.z)+40};
});

// --- route points, checkpoints, start ---------------------------------------------------------------------------------
export const start=point(0,0,0);
export const checkpointsAt={
  b:{...ringAt(.08,dome.route,deckH(.08)),id:'patch-b-checkpoint'},
  supply:{...ringAt(2.98,dome.route,deckH(2.98)),id:'patch-duel-supply'},
};
export const duelRadius=dome.arena-4;
export const blocks=[...halls,...arches.flatMap(a=>[...a.legs,a.beam]),...speakers,gateLintel,...relays.flatMap(r=>[r.base,r.mast]),...towerBlocks];
// Ceilings: the arch beams and the gate lintel hold a frame below them.
export const overhangs=[...arches.map(a=>a.beam),gateLintel];
