// S17 chapter 17 · 고립된 연구소 구출 작전 (OP-17: RESCUE SONNET). World layout and collision.
// World units are metres (the HUD shows distances x3). No route: a wave defence round the research sanctuary.
// 원안 2: '폭풍 전야의 해안 절벽 위에 고립된 백색 유리 온실형 안전 연구소(지름 480m)'.
//  - The headland: a cliff-top plateau (floor 0) with the sea on three sides: the north cliff (z ≈ -290, coves and
//    headlands ±50 m) and the east and west cliffs (|x| ≈ 350 ± 56 m) fall sheer (7 m across) 62 m to the sea; the land runs
//    on to the south (the approach, low hills at the limit). S17-POLISH: deeper coves so the cliff faces show across the
//    water from the sanctuary (key art: a cut cliff, strata, the sea breaking at its foot).
//  - The sanctuary (480 m across, centred on the origin): the central geodesic glass dome (r 64, 52 m high), three glass
//    greenhouse wing domes (east, west, north) joined by glass corridors, two small glass pavilions, the entrance hall
//    and the supply pad on the south side, six white lab blocks round the rim, the relay mast.
//  - Under the west cliff (재사용 원안 표: 1장 항만 · 8장 방파제 해안): the quay, two harbour cranes, the breakwater and its
//    light, sea stacks.
// Axis-aligned solids here are drawn from the same numbers (rescue-field.mjs); the glass domes, the mast, the cranes and
// the sea stacks give their colliders to the extractor from the drawn scene (tools/solids_extract.mjs), so the glass you
// see is the glass you touch.
export const cap=43.4;
export const limits={x:520,z:520,ceiling:230};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t);};
// 원안 2.2: storm slate #1E293B, the sanctuary's warm protective light #FDE68A / #F59E0B, the purge drones' cold red scan
// #EF4444 (danger only: the drones' eyes, the deletion beam and its warning).
export const ink={slate:0x1e293b,storm:0x334155,warm:0xfde68a,amber:0xf59e0b,danger:0xef4444,glass:0x9fb6c6,rib:0xe8edf2,
  sea:0x1d3346,foam:0xdfe8ee,rock:0x3b4148,grass:0x3f5a3c,concrete:0xb8bec6,navy:0x1e2a4a,gold:0xc9a95a,sapphire:0x38bdf8};
// Station: distance along the approach (the launch flies north, toward -z).
export const station=p=>360-p.z;
export const point=(s,x=0,height=0)=>({s,x,z:360-s,height});

// --- the headland ----------------------------------------------------------------------------------------------------
export const sea=-62;
export const coast={north:-290,side:350,cliff:7};
export const wobN=x=>30*Math.sin(x/70+.5)+14*Math.sin(x/23+1.3)+3*Math.sin(x/9.1+.4);
export const wobS=z=>36*Math.sin(z/83+1)+14*Math.sin(z/29+2.1)+3*Math.sin(z/9.7+.9);
// Signed distance inland from the cliff edge (positive on the plateau).
export const inland=(x,z)=>Math.min(z-coast.north+wobN(x),coast.side+wobS(z)-Math.abs(x));
// The south hills toward the limit (the land side of the headland).
const hills=(x,z)=>z<=360?0:28*smooth(360,520,z)*(.75+.25*Math.sin(x/53+.7));
// The cliff-top height without the cliff (the drawn plateau runs on under the cut; rescue-field.mjs).
export const plateau=hills;
export function groundHeight(x,z){
  const d=inland(x,z);
  if(d>=0)return hills(x,z);
  return sea+(hills(x,z)-sea)*(1-smooth(0,coast.cliff,-d));
}
const maxGround=30;
// Line of sight against the floor: 3 m samples, refined linearly.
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

// --- the sanctuary ---------------------------------------------------------------------------------------------------
// A spherical cap: base radius r, height h (sphere radius R, centre cy below the floor).
const capOf=(id,x,z,r,h,extra={})=>{const R=(r*r+h*h)/(2*h);return {id,x,z,r,h,R,cy:h-R,...extra};};
export const dome=capOf('rescue-dome-main',0,0,64,52,{plinth:3,kind:'main'});
export const wings=[
  capOf('rescue-dome-east',160,0,28,22,{plinth:2,kind:'wing'}),
  capOf('rescue-dome-west',-160,0,28,22,{plinth:2,kind:'wing'}),
  capOf('rescue-dome-north',0,-165,28,22,{plinth:2,kind:'wing'}),
];
export const pavilions=[capOf('rescue-dome-pavilion-e',118,122,18,14,{plinth:1.5,kind:'pavilion'}),
  capOf('rescue-dome-pavilion-w',-118,122,18,14,{plinth:1.5,kind:'pavilion'})];
export const domes=[dome,...wings,...pavilions];
// Height of a cap's glass over (x, z), or -Infinity outside it.
export function capHeight(c,x,z){
  const d2=(x-c.x)**2+(z-c.z)**2;
  if(d2>c.r*c.r)return -Infinity;
  return c.cy+Math.sqrt(c.R*c.R-d2);
}
// The glass point the deletion beam strikes: the first crossing of the line from `from` toward the dome's crown, or the
// cap point nearest to it (the beam always ends on the main dome).
export function domeAim(from){
  const crown={x:dome.x,y:dome.h*.55,z:dome.z};
  const dx=crown.x-from.x,dy=crown.y-from.y,dz=crown.z-from.z,len=Math.hypot(dx,dy,dz);
  const c={x:dome.x,y:dome.cy,z:dome.z};
  // Ray-sphere intersection with the cap's sphere.
  const ux=dx/len,uy=dy/len,uz=dz/len,ox=from.x-c.x,oy=from.y-c.y,oz=from.z-c.z;
  const b=ox*ux+oy*uy+oz*uz,cc=ox*ox+oy*oy+oz*oz-dome.R*dome.R,disc=b*b-cc;
  if(disc>=0){const t=-b-Math.sqrt(disc);if(t>0){const p={x:from.x+ux*t,y:from.y+uy*t,z:from.z+uz*t};if(p.y>=0)return p;}}
  return {x:crown.x,y:dome.h,z:crown.z};
}
// Glass corridors from the central dome to each wing (axis-aligned blocks: they are their own colliders).
export const corridors=[
  {id:'rescue-corridor-east',x:(dome.r-4+wings[0].x-wings[0].r+3)/2,z:0,w:wings[0].x-wings[0].r+3-(dome.r-4),d:14,bottom:-1,h:10,kind:'corridor'},
  {id:'rescue-corridor-west',x:-(dome.r-4+wings[0].x-wings[0].r+3)/2,z:0,w:wings[0].x-wings[0].r+3-(dome.r-4),d:14,bottom:-1,h:10,kind:'corridor'},
  {id:'rescue-corridor-north',x:0,z:-(dome.r-4+(-wings[2].z)-wings[2].r+3)/2,w:14,d:(-wings[2].z)-wings[2].r+3-(dome.r-4),bottom:-1,h:10,kind:'corridor'},
];
// The entrance hall on the south side, the supply pad in front of it.
export const entrance={id:'rescue-entrance-hall',x:0,z:dome.r+12,w:46,d:26,bottom:-1,h:14,kind:'hall'};
// White lab blocks round the rim (roofs under 22 m).
export const labs=[[-175,-125,40,26,18],[175,-125,40,26,18],[-205,58,30,44,14],[205,58,30,44,14],[-130,170,46,24,12],[130,170,46,24,12]]
  .map(([x,z,w,d,h],i)=>({id:'rescue-lab-'+i,x,z,w,d,bottom:-1,h,kind:'lab',tone:i}));
// The relay mast (원안 16장 T-07 '3번 중계탑 연구소'): a tall lattice mast with dishes, a round collider.
export const mast={id:'rescue-mast',x:222,z:-232,r:3.6,bottom:-1,h:120};
// The landing and supply pad (F-53 boss supply), the approach road.
export const pad={x:0,z:126,height:0};

// --- under the west cliff ----------------------------------------------------------------------------------------------
// The harbour sits at the foot of the west cliff (briefing art): the quay a few metres off the rock along its whole length,
// the lift tower up the cliff face at its middle, two warehouses and a moored coaster, the breakwater and its light.
const cliffX=(z0,z1)=>{let m=-Infinity;for(let z=z0;z<=z1;z+=2)m=Math.max(m,coast.side+wobS(z));return -m-coast.cliff;};
const qx=Math.round(cliffX(-206,-74)-6-20);
export const quay={id:'rescue-quay',x:qx,z:-140,w:40,d:120,bottom:sea-6,h:sea+4,kind:'quay'};
export const breakwater={id:'rescue-breakwater',x:qx-36,z:-310,w:12,d:220,bottom:sea-6,h:sea+5,kind:'breakwater'};
export const lighthouse={id:'rescue-lighthouse',x:qx-36,z:-424,r:4.5,bottom:sea-2,h:sea+40};
export const cranes=[{id:'rescue-crane-0',x:qx-6,z:-176,ry:0},{id:'rescue-crane-1',x:qx-6,z:-104,ry:0}];
const liftX=-(coast.side+wobS(-140));
export const harbour=[
  {id:'rescue-harbour-lift',x:liftX-2,z:-140,w:12,d:10,bottom:sea-6,h:6,kind:'lift'},
  {id:'rescue-harbour-pier',x:(qx+20+liftX-8)/2,z:-140,w:liftX-8-(qx+20)+1,d:8,bottom:sea-6,h:sea+4,kind:'quay'},
  {id:'rescue-harbour-shed-0',x:qx+11,z:-172,w:14,d:40,bottom:sea+3,h:sea+15,kind:'shed',tone:1},
  {id:'rescue-harbour-shed-1',x:qx+11,z:-104,w:14,d:36,bottom:sea+3,h:sea+12,kind:'shed',tone:4},
  {id:'rescue-harbour-hull',x:qx-29,z:-128,w:11,d:52,bottom:sea-5,h:sea+5,kind:'hull'},
  {id:'rescue-harbour-bridge',x:qx-29,z:-112,w:9,d:12,bottom:sea+5,h:sea+13,kind:'bridge'},
];
export const stacks=[[-420,-330,26,40],[440,-310,30,46],[452,40,22,34],[-436,140,24,30],[180,-360,28,38],[-150,-372,20,28]]
  .map(([x,z,w,h],i)=>({id:'rescue-stack-'+i,i,x,z,w,d:w*.8,h,y:sea-4,ry:i*1.37}));

// --- spawn, checkpoints and the purge enforcer's stations -------------------------------------------------------------
export const start={x:0,z:360,height:70};
export const sonnetPost={x:0,z:dome.r+38,height:16};
export const checkpointsAt={
  w2:{x:0,z:168,height:26,yaw:0,id:'rescue-w2-checkpoint'},
  w3:{x:0,z:168,height:26,yaw:0,id:'rescue-w3-checkpoint'},
  supply:{...pad,id:'rescue-purge-supply-point'},
  arena:{x:0,z:190,height:30,yaw:0},
};
// PURGE-07 hovers at one of these stations (distance from the dome centre 165~186 m) while it charges the beam. They run
// round the dome in ring order, so the next station is always a neighbour (150~180 m away).
export const stations=[[0,-178],[128,-124],[176,52],[110,150],[-110,150],[-176,52],[-128,-124]].map(([x,z],i)=>({i,x,z}));
// The waves come in from: W1 the north cliff sky, W2 the east and west flanks, W3 straight down from above.
export const approaches={north:{x:0,z:-430},east:{x:440,z:-20},west:{x:-440,z:-20}};
export const blocks=[...corridors,entrance,...labs,quay,breakwater,...harbour];
export const overhangs=[];
