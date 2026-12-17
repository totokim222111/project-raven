// S9-A chapter 9 · 눈물의 해적선 요격. World layout and collision.
// World units are metres (the HUD shows distances x3). The route runs toward -z; `s` is the route distance.
// D-8: the 910 m flagship spans s 850..1760. B is its flight deck, C the hangar corridor below the deck,
// D the bridge (island) roof. The authored 850~2,600 m zone marks are read as route distance.
import {arkHeightFields} from './ark-heights.mjs';

export const cap=43.4;
export const station=z=>900-z;
export const zones={A:[0,850],B:[850,1450],C:[1450,1660],D:[1660,1840]};
export const ink={crimson:0xdc2626,cyan:0x06b6d4,white:0xe2e8f0,teal:0x0b161e,amber:0xf59e0b,gold:0xe0ad52,rust:0x8a5544,navy:0x1b2333};
export const deckTop=40.06,hangarFloor=20,hangarCeiling=36,bridgeTop=70,escortDeck=8;
export const point=(s,x=0,height=0)=>({s,x,z:900-s,height});
// Volumes that start at or below the sea carry no ottom, so they never act as a ceiling (space.flightCeiling).
export const volume=(id,s0,s1,x0,x1,bottom,h,extra={})=>({id,x:(x0+x1)/2,z:900-(s0+s1)/2,w:x1-x0,d:s1-s0,...(bottom>0?{bottom}:{}),h,...extra});

// Zone A · escort fleet (fixed in the world; the motion comes from bow spray, wake and swell only).
// The kit faces +Z; every hull here is turned 180 degrees so its bow points along the route.
export const escorts=[{id:'escort-1',s:39,x:0},{id:'escort-2',s:450,x:-22},{id:'escort-3',s:735,x:26}]
  .map(e=>({...e,...point(e.s,e.x,escortDeck),yaw:Math.PI}));
export const landing=e=>point(e.s-39,e.x,escortDeck);
export const buoys=[[170,14,22],[246,-12,28],[318,9,24],[575,-4,26],[640,14,31],[826,4,33]]
  .map(([s,x,h],i)=>({id:'buoy-'+(i+1),...point(s,x,h),radius:6.28,top:h+.42}));

// Zone B · flight deck. Three 24 m longitudinal strips of 30 m modules (variant order per strip).
export const deckStrips=[-24,0,24];
export const deckOrder='ABCBACBCABACBCABCBAC';
export const deckModules=deckStrips.flatMap((x,j)=>Array.from({length:27},(_,i)=>({x,s:865+i*30,
  variant:deckOrder[(i+j*7)%deckOrder.length]}))).filter(m=>!(m.x===0&&(m.s===1465||m.s===1645)));
export const hullSides=[-1,1].flatMap(side=>Array.from({length:30},(_,i)=>({side,s:865+i*30})));
export const pods=[[1015,-23],[1140,24],[1268,-24],[1386,22]].map(([s,x],i)=>({id:'ark-pod-'+(i+1),...point(s,x,deckTop)}));
// Six anti-air batteries on deck-edge sponsons, three pairs (turret family TB, 2-round mortar).
export const flakMounts=[[985,-1],[985,1],[1205,-1],[1205,1],[1418,-1],[1418,1]]
  .map(([s,side],i)=>({id:'ark-flak-'+(i+1),...point(s,side*31,deckTop),side,top:deckTop+2.2}));
// COLLIDE-9: the closed hatch is a progress gate (open once B clears). MERGE-COLLIDE9: its two leaves are drawn over the
// well (ark-field hatchLeaf, same numbers) and slide out under the deck when it opens, so it is no longer a boundary.
export const hatch=volume('ark-elevator-hatch',1450,1480,-12,12,deckTop-1.2,deckTop);

// Zone C · hangar corridor (24 m wide, floor 20, ceiling 36) and the main thruster shutter at s 1636.
export const shutter={...point(1636,0,hangarFloor),id:'ark-shutter'};
export const corridorPillars=[[1522,-6],[1574,6]].map(([s,x],i)=>({id:'ark-pillar-'+i,...point(s,x,hangarFloor)}));
// Unmanned defence batteries (TA, EG values): one per bay, each facing the approach.
export const sentryMounts=[[1505,9.4],[1555,-9.4],[1606,9.4]].map(([s,x],i)=>({id:'ark-sentry-'+(i+1),...point(s,x,hangarFloor+9)}));

// Zone D · bridge (island roof 70) with the lattice mast, two auxiliary turrets and the duel boundary.
export const island={s0:1660,s1:1760,x:34};
export const mast={...point(1740,0,bridgeTop)};
export const auxMounts=[-1,1].map((side,i)=>({id:'ark-aux-'+(i+1),...point(1674,side*26,bridgeTop),side}));
export const arena={s0:1590,s1:1830,x:140,floor:hangarFloor,ceiling:150,center:point(1720,0,bridgeTop)};
export const inArena=p=>Math.abs(p.x)<=arena.x&&station(p.z)>=arena.s0&&station(p.z)<=arena.s1;
export const bossStart=point(1712,0,bridgeTop+6);

export const checkpointsAt={
  escort:{...landing(escorts[1]),id:'ark-escort-checkpoint'},
  deck:{...point(872,0,deckTop),id:'ark-deck-checkpoint'},
  interior:{...point(1488,0,hangarFloor),id:'ark-interior-checkpoint'},
  supply:{...point(1651,0,hangarFloor),id:'ark-llama-supply'},
};

// ---------------------------------------------------------------------------------------------
// Collision. Procedural flagship parts are boxes drawn from the same numbers (exact by construction).
// COLLIDE-9: the escort destroyers, the mast, the hangar corridor trim and the stern plates are fitted solids
// (native/solids/stage09.mjs, tools/solids_extract.mjs --stage 9) read by every body, shot and camera alike.
// Only the weight pods keep a baked LOD0 height field (ark-heights.mjs, 0.5 m cells) for standing and wall
// contact: a live pod is its own unit sphere for shots and sight, and its field swaps to the wreck's.
const shutterSteps=[[0,2,6],[2,4,7],[4,7,8],[7,9,9],[9,13,10],[13,16,12]];
const frameS=[shutter.s-5.75,shutter.s+5.75];
export const shutterFrame=[
  ...shutterSteps.flatMap(([bottom,top,half])=>[-1,1].map(side=>volume('ark-shutter-jamb-'+side+'-'+bottom,...frameS,
    side<0?-18.68:half,side<0?-half:18.68,hangarFloor+bottom,hangarFloor+top))),
  volume('ark-shutter-lintel',...frameS,-18.68,18.68,hangarFloor+16,hangarFloor+19.9),
];
// The 0.62 m threshold is a step (stood on at its drawn height, walked over like a deck lip), not a wall.
export const steps=[{id:'ark-shutter-sill',x0:-6,x1:6,s0:frameS[0],s1:frameS[1],top:hangarFloor+.62}];
export function stepSupport(body,floor){
  const s=station(body.z),pad=(body.radius??2)*.64;
  for(const p of steps)if(body.x>=p.x0-pad&&body.x<=p.x1+pad&&s>=p.s0-pad&&s<=p.s1+pad&&body.y>=p.top-fieldStep)floor=Math.max(floor,p.top);
  return floor;
}
export const shutterDoor=volume('ark-shutter-door',shutter.s-3.5,shutter.s+3.5,-12,12,hangarFloor+.62,hangarFloor+16);
const prow=[[835,850,30],[826,835,22],[818,826,13]].map(([a,b,half],i)=>volume('ark-prow-'+i,a,b,-half,half,-10,deckTop));
// True roofs (the only ceilings): corridor roof, shutter lintel and crown, deck-edge walkways.
export const overhangIds=['ark-corridor-roof','ark-shutter-crown','ark-shutter-lintel'];
export const flagship=[
  ...prow,
  volume('ark-hull-deck',850,1450,-36,36,-10,deckTop),
  ...[-1,1].map(side=>volume('ark-hull-walkway-'+side,850,1760,side<0?-39.65:36,side<0?-36:39.65,30,deckTop)),
  // The hull skirt runs flush with the side modules' outer face, so there is no sheltered pocket under them.
  ...[-1,1].map(side=>volume('ark-hull-skirt-'+side,850,1760,side<0?-39.65:36,side<0?-36:39.65,-10,30)),
  ...[-1,1].map(side=>volume('ark-hull-rail-'+side,850,1760,side*38.04-.25,side*38.04+.25,30,deckTop+1.385)),
  ...[-1,1].map(side=>volume('ark-hull-flank-'+side,1450,island.s0,side<0?-36:12,side<0?-12:36,-10,deckTop)),
  volume('ark-hangar-floor',1450,island.s0,-12,12,-10,hangarFloor),
  volume('ark-corridor-roof',1480,frameS[0],-12,12,hangarCeiling,deckTop),
  volume('ark-shutter-crown',...frameS,-12,12,hangarFloor+19.9,deckTop),
  volume('ark-island',island.s0,island.s1,-island.x,island.x,-10,bridgeTop),
  ...[-1,1].map(side=>volume('ark-island-flank-'+side,island.s0,island.s1,side<0?-36:island.x,side<0?-island.x:36,-10,deckTop)),
  ...corridorPillars.map(p=>volume(p.id,p.s-2.5,p.s+2.5,p.x-2.5,p.x+2.5,hangarFloor,hangarCeiling)),
  ...flakMounts.map(m=>volume(m.id+'-sponson',m.s-3.4,m.s+3.4,m.x-3.4,m.x+3.4,30,m.top)),
  ...sentryMounts.map(m=>volume(m.id+'-bracket',m.s-1.6,m.s+1.6,m.x>0?m.x-1.6:-12,m.x>0?12:m.x+1.6,m.height-1.2,m.height)),
  ...auxMounts.map(m=>volume(m.id+'-ring',m.s-3.2,m.s+3.2,m.x-3.2,m.x+3.2,bridgeTop,bridgeTop+1.4)),
  ...shutterFrame,
];// Coarse inner boxes in the kit's local frame [x, z, w, d, bottom, top]: always inside the drawn hull.
// COLLIDE-9: the destroyer and mast cores are retired by the extractor (the fitted solids carry those hulls).
const destroyerCore=[[0,-15.5,29,109,-12,0],[0,49.5,23,21,-12,0],[0,66,12,12,-12,0],[0,7,18,38,-12,3],
  [0,11,14,26,-12,6],[0,14,10,16,-12,9],[0,13.5,6,7,-12,12],[0,45.5,4,9,-12,6],[0,-16.5,4,9,-12,6]];
const podCore=[[0,0,10,10,0,3],[0,0,5,5,0,12]],wreckCore=[[0,0,10,10,0,3]];
const mastCore=[[0,0,14,12,0,2],[0,0,5,5,0,28]];
const local=(id,origin,yaw,[x,z,w,d,bottom,top])=>{
  const flip=yaw?-1:1;
  const low=origin.height+bottom;
  return {id,x:origin.x+flip*x,z:origin.z+flip*z,w,d,...(low>0?{bottom:low}:{}),h:origin.height+top};
};
export const escortBlocks=escorts.flatMap(e=>destroyerCore.map((b,i)=>local(e.id+'-core-'+i,e,e.yaw,b)));
export const podBlocks=(p,wreck)=>(wreck?wreckCore:podCore).map((b,i)=>local(p.id+'-core-'+i,p,0,b));
export const mastBlocks=mastCore.map((b,i)=>local('ark-mast-core-'+i,mast,0,b));
export const buoyDisks=buoys.map(b=>({id:b.id,x:b.x,z:b.z,radius:b.radius,height:b.top,depth:4.42}));

// COLLIDE-1 hand-off: everything above is axis aligned, so no rotated solids are pending.
export const pendingSolids=[];

// --- height fields ----------------------------------------------------------------------------
function bytes(text){
  if(typeof Buffer!=='undefined'){const b=Buffer.from(text,'base64');return new Uint8Array(b.buffer,b.byteOffset,b.length);}
  return Uint8Array.from(atob(text),c=>c.charCodeAt(0));
}
const fields=Object.fromEntries(Object.entries(arkHeightFields).map(([key,f])=>{
  const raw=bytes(f.data),copy=new Uint8Array(raw.length);copy.set(raw);
  return [key,{...f,top:new Int16Array(copy.buffer)}];
}));
const fieldInstance=(id,key,origin,yaw=0)=>{
  const f=fields[key],flip=yaw?-1:1,x1=f.x0+f.columns*f.cell,z1=f.z0+f.rows*f.cell;
  const xs=[origin.x+flip*f.x0,origin.x+flip*x1],zs=[origin.z+flip*f.z0,origin.z+flip*z1];
  return {id,key,x:origin.x,z:origin.z,y:origin.height,flip,
    minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs),top:origin.height+f.max};
};
// COLLIDE-9: the destroyer and mast fields are no longer instanced (solids); only the pods stand on a field.
export const podField=(p,wreck)=>fieldInstance(p.id,wreck?'podWreck':'pod',p);
function cellTop(inst,ix,iz){
  const f=fields[inst.key];
  if(ix<0||iz<0||ix>=f.columns||iz>=f.rows)return -Infinity;
  const v=f.top[iz*f.columns+ix];
  return v===-32768?-Infinity:inst.y+v/100;
}
export function fieldTopAt(inst,x,z){
  const f=fields[inst.key],lx=(x-inst.x)*inst.flip,lz=(z-inst.z)*inst.flip;
  return cellTop(inst,Math.floor((lx-f.x0)/f.cell),Math.floor((lz-f.z0)/f.cell));
}
// Each footprint cell is either floor (top within `step` of the feet) or wall.
function footprint(inst,body,pad,visit){
  const f=fields[inst.key],lx=(body.x-inst.x)*inst.flip,lz=(body.z-inst.z)*inst.flip;
  const i0=Math.floor((lx-pad-f.x0)/f.cell),i1=Math.floor((lx+pad-f.x0)/f.cell);
  const k0=Math.floor((lz-pad-f.z0)/f.cell),k1=Math.floor((lz+pad-f.z0)/f.cell);
  for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){
    const t=cellTop(inst,i,k);
    if(t>-Infinity&&visit(t))return true;
  }
  return false;
}
const near=(inst,p,pad)=>p.x>=inst.minX-pad&&p.x<=inst.maxX+pad&&p.z>=inst.minZ-pad&&p.z<=inst.maxZ+pad;
export const fieldStep=.6;
export function fieldSupport(list,body,floor=0){
  const pad=(body.radius??2)*.64;
  for(const inst of list){
    if(!near(inst,body,pad)||body.y<inst.y-12)continue;
    footprint(inst,body,pad,t=>{if(t<=body.y+fieldStep&&t>floor)floor=t;return false;});
  }
  return floor;
}
export function fieldBlocked(list,body){
  const pad=(body.radius??2)*.64,head=body.y+2*(body.center??body.radius??2);
  for(const inst of list){
    if(!near(inst,body,pad)||body.y>inst.top||head<inst.y-12)continue;
    if(footprint(inst,body,pad,t=>t>body.y+fieldStep))return true;
  }
  return false;
}
// First contact along a->b with a height field (0.25 m steps), as a 0..1 fraction or Infinity.
export function fieldEntry(list,a,b){
  let best=Infinity;
  const lowY=Math.min(a.y,b.y),length=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  if(length<1e-6)return best;
  for(const inst of list){
    if(lowY>inst.top)continue;
    if(Math.max(a.x,b.x)<inst.minX||Math.min(a.x,b.x)>inst.maxX||Math.max(a.z,b.z)<inst.minZ||Math.min(a.z,b.z)>inst.maxZ)continue;
    // Clip the segment to the field rectangle before marching.
    let t0=0,t1=1;
    for(const [p,q,lo,hi] of [[a.x,b.x,inst.minX,inst.maxX],[a.z,b.z,inst.minZ,inst.maxZ]]){
      const d=q-p;
      if(Math.abs(d)<1e-9){if(p<lo||p>hi){t0=1;t1=0;}continue;}
      let u=(lo-p)/d,v=(hi-p)/d;if(u>v)[u,v]=[v,u];
      t0=Math.max(t0,u);t1=Math.min(t1,v);
    }
    if(t0>t1||t0>=best)continue;
    const step=.25/length;
    for(let t=t0;t<=t1+1e-9&&t<best;t+=step){
      const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,z=a.z+(b.z-a.z)*t;
      if(y<fieldTopAt(inst,x,z)){best=t;break;}
    }
  }
  return best;
}

export const overhangs=flagship.filter(b=>overhangIds.includes(b.id));
