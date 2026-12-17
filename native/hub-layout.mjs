// S12-A chapter 12 · 중립 허브와 회색 버튼 (OP-12: GRAY LOGOUT). World layout and collision.
// World units are metres (the HUD shows distances x3). The route runs toward -z; `s` is the route distance.
// Zone A 0~700 snow sniper canyon (floor +50 -> +180), B 700~1,455 the tri-wing electronic-warfare relay room
// (indoor at +180), C the observation dome (diameter 290 m, centre s 1,600) with the sealed panel at its centre.
// Every axis-aligned solid here is drawn from the same numbers (hub-field.mjs); round and turned pieces (basalt
// pillars, the dome drum and vault) get their colliders from the drawn scene (tools/solids_extract.mjs).
export const cap=43.4;
const origin=760;
export const station=z=>origin-z;
export const point=(s,x=0,height=0)=>({s,x,z:origin-s,height});
export const zones={A:[0,700],B:[700,1455],C:[1455,1760]};
export const ink={ice:0xe2e8f0,silver:0x94a3b8,rose:0xec4899,cyan:0x0ea5e9,gray:0x4b5563,basalt:0x2b2f36,amber:0xf59e0b,
  white:0xf1f5f9,steel:0x64748b,night:0x0f172a,crimson:0xef4444,teal:0x5eead4};
export const limits={x:170,z:1000,ceiling:330};
export const floorY=180;

// --- Zone A: the canyon floor (a straight climb, flat at both ends) ---------------------------------------------------
export const climb={from:40,to:660,low:50,high:floorY};
export function groundAt(s){
  if(s<=climb.from)return climb.low;
  if(s>=climb.to)return climb.high;
  return climb.low+(climb.high-climb.low)*(s-climb.from)/(climb.to-climb.from);
}
export const groundHeight=(x,z)=>groundAt(origin-z);
// Line of sight against the canyon floor: the floor is piecewise linear in z, so the clearance along a segment is
// linear between the two kinks; the first crossing below the floor is found exactly (wallEntry reads this).
const kinks=[climb.from,climb.to];
export function groundEntry(a,b){
  const dz=b.z-a.z,cuts=[0,1];
  if(Math.abs(dz)>1e-9)for(const s of kinks){const t=(origin-s-a.z)/dz;if(t>0&&t<1)cuts.push(t);}
  cuts.sort((p,q)=>p-q);
  const gap=t=>a.y+(b.y-a.y)*t-groundAt(origin-(a.z+dz*t));
  for(let i=0;i<cuts.length-1;i++){
    const t0=cuts[i],t1=cuts[i+1],f0=gap(t0),f1=gap(t1);
    if(f0<-.05)return t0;
    if(f1<-.05)return t0+(t1-t0)*f0/(f0-f1);
  }
  return Infinity;
}

// Deterministic generator (same seed, same canyon every run and in every tool).
function seeded(seed){let s=seed>>>0;return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
const box=(id,s,x,w,d,bottom,h,extra={})=>{const p=point(s,x);return {id,x:p.x,z:p.z,w,d,bottom,h,...extra};};
const lowAlong=(s0,s1)=>Math.min(groundAt(s0),groundAt(s1));

// Canyon cliffs: stacked basalt-and-snow walls on both sides, 24 m steps; the inner face narrows toward the hub.
export const cliffs=(()=>{
  const rand=seeded(12077),out=[];
  for(const side of [-1,1])for(let s=-80,k=0;s<730;s+=24,k++){
    const narrow=s>560?(s-560)/140:0;
    const inner=Math.round((88+14*rand()-18*narrow)*2)/2,outer=limits.x+8;
    const w=outer-inner,base=lowAlong(s-14,s+14)-8;
    const top=Math.min(limits.ceiling+40,groundAt(s+12)+120+70*rand()+(s>520?90:0));
    out.push(box(`hub-cliff-${side<0?'w':'e'}${k}`,s,side*(inner+w/2),w,26,base,Math.round(top),{kind:'cliff',side,row:0}));
    // A shoulder set back from the face: the wall reads as two ledges, not one slab.
    const back=Math.round((inner+10+8*rand())*2)/2;
    out.push(box(`hub-cliff-${side<0?'w':'e'}${k}-back`,s+6,side*(back+(outer-back)/2),outer-back,20,base,Math.round(Math.min(limits.ceiling+60,top+30+40*rand())),
      {kind:'cliff',side,row:1}));
  }
  // The canyon's mouth behind the start.
  out.push(box('hub-cliff-mouth',-96,0,2*limits.x+16,40,climb.low-8,climb.low+170,{kind:'cliff',side:0,row:0}));
  return out;
})();

// Basalt pillars (원안 '눈 덮인 현무암 바위 기둥'): cover from the hub's sniper line. Cylinders (solids from the scene).
export const pillars=(()=>{
  const rand=seeded(1207),out=[];
  const rows=[[86,-30],[104,26],[132,-58],[150,4],[176,48],[198,-18],[226,-64],[244,30],[268,-6],[296,58],[318,-40],[338,16],
    [366,-62],[384,40],[408,-14],[432,62],[452,-44],[474,18],[500,-66],[520,46],[546,-20],[566,64],[592,-50],[612,22],[636,-8]];
  rows.forEach(([s,x],i)=>{
    const r=Math.round((5+5*rand())*10)/10,h=Math.round(16+34*rand());
    const p=point(s+8*(rand()-.5),x+6*(rand()-.5)),g=groundAt(station(p.z));
    out.push({id:'hub-basalt-'+i,x:Math.round(p.x*10)/10,z:Math.round(p.z*10)/10,r,bottom:g-4,h:Math.round(g+h),ground:g,lean:(rand()-.5)*.08});
  });
  return out;
})();

// --- Zone B: the relay room (one building, cliff to cliff, with its facade up to the flight ceiling) -------------------
export const hub={front:700,hall:[770,1370],back:1455,outer:72,inner:68,ceiling:228,roof:236};
export const corridors={entry:{s0:702,s1:770,half:13,top:200},exit:{s0:1370,s1:1462,half:15,top:202}};
const F=floorY;
export const facade=[
  // The tri-wing facade: wall faces beside the door, the lintel, the upper wings to the ceiling (no way over the roof).
  box('hub-facade-w',700,-56.5,87,6,F-2,hub.roof,{kind:'facade'}),
  box('hub-facade-e',700,56.5,87,6,F-2,hub.roof,{kind:'facade'}),
  box('hub-facade-lintel',700,0,26,6,corridors.entry.top,hub.roof,{kind:'facade'}),
  box('hub-facade-crown',700,0,204,10,hub.roof,limits.ceiling+20,{kind:'crown'}),
];
// Sniper balcony on the crown (Exaone's perch in zone A, 원안 '1.2km 전방 허브 상단').
export const perch={...point(690,0,300),ledge:box('hub-perch-ledge',690,0,22,12,296,300,{kind:'ledge'})};
export const shell=[
  box('hub-wall-w',1078,-(hub.outer+hub.inner)/2,hub.outer-hub.inner,756,F-2,hub.roof,{kind:'glasswall',side:-1}),
  box('hub-wall-e',1078,(hub.outer+hub.inner)/2,hub.outer-hub.inner,756,F-2,hub.roof,{kind:'glasswall',side:1}),
  // Entry and exit corridor masses (solid service blocks either side, a low ceiling over the corridor).
  box('hub-entry-mass-w',736,-(corridors.entry.half+hub.inner)/2,hub.inner-corridors.entry.half,68,F-2,hub.roof,{kind:'mass'}),
  box('hub-entry-mass-e',736,(corridors.entry.half+hub.inner)/2,hub.inner-corridors.entry.half,68,F-2,hub.roof,{kind:'mass'}),
  box('hub-entry-roof',736,0,2*corridors.entry.half,68,corridors.entry.top,hub.roof,{kind:'ceiling'}),
  box('hub-exit-mass-w',1416,-(corridors.exit.half+hub.inner)/2,hub.inner-corridors.exit.half,92,F-2,hub.roof,{kind:'mass'}),
  box('hub-exit-mass-e',1416,(corridors.exit.half+hub.inner)/2,hub.inner-corridors.exit.half,92,F-2,hub.roof,{kind:'mass'}),
  box('hub-exit-roof',1416,0,2*corridors.exit.half,92,corridors.exit.top,hub.roof,{kind:'ceiling'}),
  // The hall roof (its underside is the hall ceiling). Above it and outside the glass nothing is reachable: the facade
  // crown runs to the flight ceiling between the cliffs, the vault closes the dome.
  box('hub-hall-roof',1070,0,2*hub.outer,600,hub.ceiling,hub.roof,{kind:'ceiling'}),
];
// Server pillars (원안 '백색 서버 기둥이 대칭으로 선 연구동'): four columns, six rows, floor to ceiling.
export const servers=[];
for(const s of [830,920,1010,1100,1190,1280])for(const x of [-44,-20,20,44])
  servers.push(box(`hub-server-${servers.length}`,s,x,6,6,F,hub.ceiling,{kind:'server'}));
// S12-POLISH: e-war rack banks against both glass walls (12 m tall, the glass above stays clear), drawn = collided.
// They stand 3 m behind the jammer bases (x ±53~59) and leave the corridors and the hall middle as they were.
export const racks=[];
for(const side of [-1,1])for(let s=800;s<=1340;s+=45)
  racks.push(box(`hub-rack-${side<0?'w':'e'}${racks.length}`,s,side*(hub.inner-3),6,34,F,F+12,{kind:'rack',side}));
// S12-POLISH: snow pines along the cliff feet in zone A (cylinder colliders from the drawn scene, family hub-pine).
// Each stands clear of the basalt pillars, the cliff face and the canyon middle (|x| > 58).
export const pines=(()=>{
  const rand=seeded(12093),out=[];
  const innerAt=(side,s)=>{
    let best=null,gap=Infinity;
    for(const c of cliffs)if(c.side===side&&c.row===0){const d=Math.abs(station(c.z)-s);if(d<gap){gap=d;best=c;}}
    return best?Math.abs(best.x)-best.w/2:90;
  };
  for(const side of [-1,1])for(let s=14;s<650;s+=17+14*rand()){
    if(rand()<.22)continue;
    const h=Math.round((11+13*rand())*10)/10,r=Math.round(h*(.26+.06*rand())*10)/10;
    const inner=innerAt(side,s),x=side*(inner-r-1.5-9*rand());
    if(Math.abs(x)<58)continue;
    const p=point(s,x);
    if(pillars.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<q.r+r+6))continue;
    if(out.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<q.r+r+1))continue;
    const g=groundAt(s);
    out.push({x:Math.round(p.x*10)/10,z:Math.round(p.z*10)/10,r,h,ground:g,yaw:rand()*6.28});
  }
  return out;
})();
// Doors: the entry shutter opens once the canyon is clear, the dome gate once the six guards are down.
export const doors={
  entry:box('hub-door-entry',703,0,26,3,F,corridors.entry.top,{kind:'door',dynamic:true}),
  exit:box('hub-door-exit',1372,0,30,3,F,corridors.exit.top,{kind:'door',dynamic:true}),
};
// Jammer towers (원안 '전자전 재머 타워 4기'): masts by the glass walls; a broken one leaves its 8 m stub.
export const jammers=[[900,-56],[1000,56],[1160,-56],[1250,56]].map(([s,x],i)=>({id:'hub-jammer-'+(i+1),...point(s,x,F),
  base:box('hub-jammer-base-'+(i+1),s,x,6,6,F,F+8,{kind:'jammer-base'}),
  mast:box('hub-jammer-mast-'+(i+1),s,x,4,4,F+8,F+34,{kind:'jammer-mast',dynamic:true}),top:F+34}));

// --- Zone C: the observation dome -------------------------------------------------------------------------------------
export const dome={...point(1600,0,F),radius:145,drum:214,segments:36,thickness:4,
  // The vault: cone bands [radius, height] from the drum top to the cap (a faceted geodesic shell).
  vault:[[145,214],[134,238],[110,258],[76,274],[34,284]],cap:{r:36,bottom:284,h:287}};
export const domeRange=p=>Math.hypot(p.x-dome.x,p.z-dome.z);
export const inDome=(p,pad=0)=>domeRange(p)<=dome.radius+pad;
// Drum segments (turned boxes on the ring); the two facing the exit corridor are the doorway.
export const drum=Array.from({length:dome.segments},(_,i)=>{
  const a=(i+.5)/dome.segments*Math.PI*2,r=dome.radius+dome.thickness/2;
  return {id:'hub-drum-'+i,i,angle:a,x:dome.x+Math.sin(a)*r,z:dome.z+Math.cos(a)*r,w:2*Math.PI*dome.radius/dome.segments+.6,
    d:dome.thickness,bottom:F-2,h:dome.drum};
}).filter(d=>!(d.i===0||d.i===dome.segments-1));
// The sealed panel at the floor centre and the gray LOGOUT monolith under it (원안 '지름 40m 회색 로그아웃 모놀리스').
// The monolith rises out of the floor during the ceasefire; its collider is one box that grows with it.
// S12-POLISH: the key art's silhouette — an upright 40 m stone slab with round corners (radius 9 m), 14 m thick, the
// power key cut into both broad faces (they face the gate and the far drum); it climbs 24 m out of the broken floor.
export const monolith={x:dome.x,z:dome.z,w:40,d:14,rise:24,riseSeconds:6.5,seal:23,corner:9,height:30,
  block:{id:'hub-monolith',x:dome.x,z:dome.z,w:40,d:14,bottom:F-40,h:F-.6,kind:'monolith',dynamic:true}};
// Out of reach beyond the hall glass (the facade crown, the cliffs and the roof seal it): pines and snowy rocks to look
// at through the windows. No colliders (family hub-outside).
export const outside=(()=>{
  const rand=seeded(12111),trees=[],rocks=[];
  for(const side of [-1,1]){
    for(let s=745;s<1480;s+=12+12*rand()){
      const x=side*(84+80*rand()),p=point(s,x),h=12+16*rand();
      if(Math.hypot(p.x-dome.x,p.z-dome.z)<dome.radius+12)continue;
      trees.push({x:p.x,z:p.z,r:h*(.27+.05*rand()),h,ground:floorY-.4,yaw:rand()*6.28});
    }
    for(let s=760;s<1460;s+=48+30*rand()){
      const x=side*(96+60*rand()),p=point(s,x);
      if(Math.hypot(p.x-dome.x,p.z-dome.z)<dome.radius+18)continue;
      rocks.push({x:p.x,z:p.z,r:6+10*rand(),h:5+12*rand(),yaw:rand()*6.28});
    }
  }
  return {trees,rocks};
})();

// --- route points, checkpoints, start ---------------------------------------------------------------------------------
export const start=point(0,0,climb.low);
export const checkpointsAt={
  b:{...point(680,0,F),id:'hub-b-checkpoint'},
  supply:{...point(1418,0,F),id:'hub-exaone-supply'},
};
export const duelEntry=1468;
export const blocks=[...cliffs,...facade,perch.ledge,...shell,...servers,...racks,doors.entry,doors.exit,...jammers.flatMap(j=>[j.base,j.mast]),monolith.block];
// Ceilings (stage.overhangs): the corridor roofs and the hall roof hold a frame below their undersides.
export const overhangs=[...shell.filter(b=>b.kind==='ceiling'),facade[2],perch.ledge];
