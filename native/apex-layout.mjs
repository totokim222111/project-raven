// S11-A chapter 11 · 아펙스 중앙 코어 침투. World layout and collision.
// World units are metres (the HUD shows distances x3). The route runs toward -z; `s` is the route distance.
// Zone A: the white ceramic security lobby (s 0~520, floor 0, a grand ramp up to the +35 m terrace).
// Zone B: the optical-fibre atrium, a 160 m glass cylinder (centre s 600) climbed from +35 m to the dome floor (+320 m).
// Zone C: the Omni celestial chamber, a 320 m white hemisphere over the shaft; the shaft opens into its floor (a hatch).
// Every block is an axis-aligned box drawn from the same numbers (apex-field.mjs); the shaft wall, the gate ring, the
// dome bands and the columns are drawn meshes whose colliders come from tools/solids_extract.mjs (native/solids/stage11.mjs).
export const cap=43.4;
const origin=600;
export const station=z=>origin-z;
export const point=(s,x=0,height=0)=>({s,x,z:origin-s,height});
export const zones={A:[0,520],B:[520,680],C:[440,760]};
// 원안 팔레트: 순백 세라믹·플래티넘 실버, 지피의 달빛 시안·오팔 화이트, 침입 경보 스칼렛(위험 표시에만).
export const ink={ceramic:0xf8fafc,platinum:0xcbd5e1,moon:0x38bdf8,opal:0xe0f2fe,scarlet:0xf43f5e,steel:0x94a3b8,night:0x0f172a,amber:0xf5b942};
export const limits={x:172,z:632,ceiling:470};

// --- Zone A · the security lobby -----------------------------------------------------------------------------------
export const lobby={s0:-16,s1:520,half:88,ceiling:100,rampFrom:360,rampTo:450,terrace:35,wall:6};
// --- Zone B · the shaft ------------------------------------------------------------------------------------------------
// The gate ring (35~100 m) is wall segments with the lobby gate open; the glass cylinder (100~316 m) is one shell.
export const shaft={...point(600,0,0),r:80,floor:35,gateTop:100,top:316,t:2,gateHalf:30};
// --- Zone C · the dome -------------------------------------------------------------------------------------------------
export const dome={...point(600,0,0),r:160,floor:320,apex:480,oculus:22,slab:4,tile:40,hatch:40};
export const inDome=p=>Math.hypot(p.x-dome.x,p.z-dome.z)<dome.r&&p.y>=dome.floor-1;
export const domeRange=p=>Math.hypot(p.x-dome.x,p.z-dome.z);
export const shaftRange=p=>Math.hypot(p.x-shaft.x,p.z-shaft.z);
// Inside the hemisphere: the roof height over a floor point (the shell keeps a body below it; this is for AI goals).
export const domeRoof=d=>dome.floor+Math.sqrt(Math.max(0,dome.r*dome.r-d*d));

// Floor: the lobby at 0, the grand ramp (21°), the +35 m terrace and the shaft floor. The dome floor is its slab (blocks).
export function ground(x,z){
  const s=station(z);
  if(s<=lobby.rampFrom)return 0;
  if(s>=lobby.rampTo)return lobby.terrace;
  return lobby.terrace*(s-lobby.rampFrom)/(lobby.rampTo-lobby.rampFrom);
}

const box=(id,s0,s1,x0,x1,bottom,h,extra={})=>({id,x:(x0+x1)/2,z:origin-(s0+s1)/2,w:Math.abs(x1-x0),d:Math.abs(s1-s0),
  ...(bottom?{bottom}:{}),h,...extra});
const W=lobby.wall,H=lobby.ceiling+W;
// Lobby shell: side walls, the rear wall, the ceiling slab and the end wall with the shaft gate (|x| < 30, y 35~100).
export const lobbyShell=[
  box('apex-lobby-wall-w',lobby.s0,lobby.s1+W,-lobby.half-W,-lobby.half,0,H,{kind:'wall'}),
  box('apex-lobby-wall-e',lobby.s0,lobby.s1+W,lobby.half,lobby.half+W,0,H,{kind:'wall'}),
  box('apex-lobby-wall-rear',lobby.s0-W,lobby.s0,-lobby.half-W,lobby.half+W,0,H,{kind:'wall'}),
  box('apex-lobby-ceiling',lobby.s0,lobby.s1+W,-lobby.half,lobby.half,lobby.ceiling,H,{kind:'ceiling'}),
  box('apex-lobby-end-w',lobby.s1,lobby.s1+W,-lobby.half,-shaft.gateHalf,0,lobby.ceiling,{kind:'wall'}),
  box('apex-lobby-end-e',lobby.s1,lobby.s1+W,shaft.gateHalf,lobby.half,0,lobby.ceiling,{kind:'wall'}),
];
// The security shutter in the gate: it opens once the lobby is cleared (원안 '근위기 4기와 보안 터릿 6기 돌파').
export const gateShutter=box('apex-gate-shutter',lobby.s1,lobby.s1+W,-shaft.gateHalf,shaft.gateHalf,lobby.terrace,lobby.ceiling,{kind:'shutter'});
// Lobby furniture: mezzanine galleries (+32~36 m) on both walls, the reception island, four security pylons,
// the emblem plinth and two scanner arches' feet. Standable tops, cover from the guards' crossfire.
export const galleries=[-1,1].map(side=>box('apex-gallery-'+(side<0?'w':'e'),40,440,side*64,side*lobby.half,32,36,{kind:'gallery',side}));
export const furniture=[
  box('apex-reception',52,64,-16,16,0,3.6,{kind:'desk'}),
  ...[[-40,154],[-20,162],[20,162],[40,154]].map(([x,s],i)=>box('apex-pylon-'+i,s-3,s+3,x-3,x+3,0,14,{kind:'pylon'})),
  box('apex-emblem-plinth',252,270,-9,9,0,3,{kind:'plinth'}),
  ...[[-30,320],[30,320],[-30,334],[30,334]].map(([x,s],i)=>box('apex-scanner-foot-'+i,s-2,s+2,x-2.5,x+2.5,0,9,{kind:'scanner'})),
];
// S11-POLISH 원안 '서버 랙': rack rows under both galleries, against the side walls (authored blocks, drawn with the
// same numbers; standable 10 m tops). The nave, the guards' lanes and the turret rails stay clear.
export const racks=[-1,1].flatMap(side=>[78,108,138,168,198,228,258,288,318,348,378,408].map((s,i)=>
  box(`apex-rack-${side<0?'w':'e'}${i}`,s,s+20,side*79,side*lobby.half,0,10,{kind:'rack',side})));
// Cylinder columns along the nave (drawn; collision = extractor cylinders).
export const columns=[-54,54].flatMap(x=>[70,150,230,310].map((s,i)=>({id:`apex-column-${x<0?'w':'e'}${i}`,...point(s,x,0),r:3,h:lobby.ceiling})));

// --- the shaft furniture --------------------------------------------------------------------------------------------------
// Three terminal ledges and the supply ledge on the glass wall (axis-aligned boxes against the cardinal walls).
const ledge=(id,side,height,extra={})=>{
  const depth=14,width=24,c=shaft;
  if(side==='e')return box(id,station(c.z)-width/2,station(c.z)+width/2,c.r-depth,c.r,height-3,height,{kind:'ledge',side,...extra});
  if(side==='w')return box(id,station(c.z)-width/2,station(c.z)+width/2,-c.r,-c.r+depth,height-3,height,{kind:'ledge',side,...extra});
  if(side==='n')return box(id,station(c.z)+c.r-depth,station(c.z)+c.r,-width/2,width/2,height-3,height,{kind:'ledge',side,...extra});
  return box(id,station(c.z)-c.r,station(c.z)-c.r+depth,-width/2,width/2,height-3,height,{kind:'ledge',side,...extra});
};
// 원안 '3개 층에 보안 터미널 3기': the terminal floors at 120, 204 and 288 m; service balconies between them keep every
// climb within one EN bar (the ascent rule stays as it is); the supply balcony is a quarter turn from the last terminal floor.
export const ledges=[ledge('apex-ledge-1','e',120,{terminal:1}),ledge('apex-ledge-2','w',204,{terminal:2}),ledge('apex-ledge-3','n',288,{terminal:3}),
  ledge('apex-ledge-supply','e',300)];
export const balconies=[ledge('apex-balcony-1','w',78),ledge('apex-balcony-2','n',162),ledge('apex-balcony-3','e',246)];
const consoleOn=(l,i)=>{
  const out=l.side==='e'?{x:l.x+l.w/2-2.2,z:l.z}:l.side==='w'?{x:l.x-l.w/2+2.2,z:l.z}:l.side==='n'?{x:l.x,z:l.z-l.d/2+2.2}:{x:l.x,z:l.z+l.d/2-2.2};
  return {id:'apex-terminal-'+(i+1),x:out.x,z:out.z,w:3,d:3,bottom:l.h,h:l.h+4.2,kind:'terminal',ledge:l.id};
};
export const terminals=ledges.slice(0,3).map((l,i)=>({...consoleOn(l,i),name:'중앙 보안 터미널 '+(i+1),index:i,radius:22,height:l.h}));
export const terminalBlocks=terminals.map(({name,index,radius,height,...b})=>b);
export const hackSeconds=2.4;
// Cargo lifts (원안 '상승하는 화물 리프트를 발판 삼아'): three platforms riding their own lanes, dynamic blocks.
export const lifts=[45,165,285].map((deg,i)=>{
  const a=deg*Math.PI/180,r=50;
  return {id:'apex-lift-'+i,x:shaft.x+Math.sin(a)*r,z:shaft.z-Math.cos(a)*r,w:14,d:14,low:shaft.floor+1,high:shaft.top-22,speed:8,pause:3,phase:i*.37,kind:'lift',dynamic:true};
});
export function liftHeight(l,t){
  const travel=(l.high-l.low)/l.speed,period=2*(travel+l.pause),k=((t/period+l.phase)%1+1)%1*period;
  if(k<l.pause)return l.low;
  if(k<l.pause+travel)return l.low+(k-l.pause)*l.speed;
  if(k<2*l.pause+travel)return l.high;
  return l.high-(k-2*l.pause-travel)*l.speed;
}
// The dome floor slab: 40 m tiles under the mirror water, the shaft hatch (80 x 80 m) open until the duel.
export const floorTiles=(()=>{
  const out=[],n=Math.ceil(dome.r/dome.tile);
  for(let i=-n;i<n;i++)for(let k=-n;k<n;k++){
    const x0=i*dome.tile,x1=x0+dome.tile,s0=station(dome.z)+k*dome.tile,s1=s0+dome.tile;
    const nx=Math.max(Math.abs(x0),Math.abs(x1))<dome.hatch+1e-6&&Math.max(Math.abs(s0-station(dome.z)),Math.abs(s1-station(dome.z)))<dome.hatch+1e-6;
    if(nx)continue;
    // Keep a tile when any part of it is under the dome.
    const dx=Math.max(0,Math.abs((x0+x1)/2)-dome.tile/2),dz=Math.max(0,Math.abs((s0+s1)/2-station(dome.z))-dome.tile/2);
    if(Math.hypot(dx,dz)>=dome.r)continue;
    out.push(box(`apex-floor-${i+n}-${k+n}`,s0,s1,x0,x1,dome.floor-dome.slab,dome.floor,{kind:'floor'}));
  }
  return out;
})();
// The hatch leaves: two sliding plates close the floor over the shaft once the pilot is up (dynamic blocks).
export const hatchLeaves=[-1,1].map(side=>({id:'apex-hatch-'+(side<0?'w':'e'),side,x:side*dome.hatch*1.5,z:dome.z,w:dome.hatch,d:dome.hatch*2,
  bottom:dome.floor-dome.slab,h:dome.floor,kind:'hatch',dynamic:true}));
export const hatchSeconds=1.6;
// Platinum pillars around the chamber (원안 'pristine platinum pillars around the perimeter').
export const pillars=Array.from({length:16},(_,i)=>{const a=(i+.5)/16*Math.PI*2,r=138;
  return {id:'apex-pillar-'+i,x:Math.round((dome.x+Math.sin(a)*r)*10)/10,z:Math.round((dome.z-Math.cos(a)*r)*10)/10,r:3.2,bottom:dome.floor,h:dome.floor+66};});

export const blocks=[...lobbyShell,gateShutter,...galleries,...furniture,...ledges,...balconies,...terminalBlocks,...floorTiles,...racks];
// The climb in order (floor -> balconies and terminal floors -> supply -> hatch), for guides and pilots.
export const climbOrder=[balconies[0],ledges[0],balconies[1],ledges[1],balconies[2],ledges[2],ledges[3]].map(l=>l.id);

// Security turrets (원안 '보안 터릿 6기' = EL·EG): three lasers on the gallery rails, three guns on the pylons and desk.
export const turrets=[
  {id:'apex-el-1',kind:'EL',...point(118,-66,0),top:36,on:'apex-gallery-w',yaw:-Math.PI/2},
  {id:'apex-el-2',kind:'EL',...point(286,66,0),top:36,on:'apex-gallery-e',yaw:Math.PI/2},
  {id:'apex-el-3',kind:'EL',...point(416,-66,0),top:36,on:'apex-gallery-w',yaw:-Math.PI/2},
  {id:'apex-eg-1',kind:'EG',...point(154,-40,0),top:14,on:'apex-pylon-0',yaw:Math.PI},
  {id:'apex-eg-2',kind:'EG',...point(154,40,0),top:14,on:'apex-pylon-3',yaw:Math.PI},
  {id:'apex-eg-3',kind:'EG',...point(58,0,0),top:3.6,on:'apex-reception',yaw:Math.PI},
];

export const start=point(10,0,0);
export const checkpointsAt={
  shaft:{...point(500,0,lobby.terrace),id:'apex-shaft-checkpoint'},
  supply:{x:ledges[3].x,z:ledges[3].z,height:ledges[3].h,s:station(ledges[3].z),id:'apex-gpi-supply'},
};
// Gpi's descent from the moon ring and the duel's bounds.
export const gpiStart={...point(600,0,0),height:418};
export const gpiHover={...point(640,0,0),height:352};
export const duel={radius:138,floor:dome.floor+3,roof:458};
