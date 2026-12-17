// S16 chapter 16 · METR 블랙사이트 침공 (OP-16: METR BLACKSITE). World layout and collision.
// World units are metres (the HUD shows distances x3). The route runs straight toward -z (station s = route distance).
// Depth: the surface datum is y = 175 ('0 m'); the bottom levels sit at y = 15 ('-160 m'). The engine's flight ceiling
// never goes below y = 0, so the underground floors and ceilings stay above it (depth = y - 175).
// Zone A (원안 '암반 수직 갱도 & 외곽 격리문', 0 m -> -160 m): the elevator top hall (y 175, s -40~70), the vertical rock
//   shaft (80 x 80 m, y 215 -> 15, s 70~150) with three security hatches Gem twists open for 15 s each in sequence
//   (원안 '보안문이 15초씩 순차 개방'), the infrared scan gallery (s 150~258) and the outer containment gate.
// Zone B (원안 '격리 캡슐 보관동', -160 m, 복층 창고): a 184 m wide hall (s 258~690) with mezzanine decks along both walls
//   (+32 m) and three cross bridges, rows of cryo-glass capsules on the floor and the decks, the three drop-order
//   terminals (원안 '거대 보스 투하 명령서 단말 3기'), the vault door (15 s windows) to
// Zone C (원안 '중앙 감사 문서고', 원형 격리 금고): a round vault (r 72, a 20-sided wall of document screens), the black
//   monolith server in the middle (the protocol), the supply point inside the entrance; the exhaust door opens with the
//   self-destruct alarm.
// Zone D (원안 '비상 배기 터널', -160 m -> 0 m 고속 상승): the inclined exhaust duct (s 852~1110, floor y 15 -> 110), the exit
//   chamber (s 1110~1290, floor 110, ceiling 175) where the kill-switch commander holds the way out, the vertical vent to
//   daylight (s 1298~1358, open to the sky; its kill-switch seal drops with the commander). Out of the vent top = escaped.
// Axis-aligned solids here are drawn from the same numbers (black-field.mjs); turned and round pieces (the vault ring,
// the capsules) get their colliders from the drawn scene (tools/solids_extract.mjs).
export const cap=43.4;
export const D=175;
export const depthOf=y=>y-D;
const origin=1000;
export const point=(s,x=0,height=0)=>({s,x,z:origin-s,height});
export const station=p=>origin-p.z;
export const limits={x:120,z:1080,ceiling:300};
// 원안 2.2: sterile fluorescent white and matte black iron, Gem's orbital sapphire, the kill-switch alarm crimson (danger
// only: the self-destruct). The IR scan lines are a pale amber (a warning, not a hit).
export const ink={white:0xe5e7eb,iron:0x0d1117,sapphire:0x38bdf8,crimson:0xdc2626,amber:0xffc469,navy:0x1e2a4a,gold:0xd6a640,
  steel:0x3a414c,screen:0xdff4ff};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};

// --- sections ----------------------------------------------------------------------------------------------------------
export const hall={s0:-40,s1:70,half:36,floor:175,ceil:215};
export const shaft={s0:70,s1:150,half:40,top:215,floor:15};
export const gallery={s0:150,s1:258,half:26,floor:15,ceil:58};
export const irGate={s:205,half:26,bottom:15,top:58};
export const vault={s0:258,s1:690,half:92,floor:15,deck:47,deckBottom:44,deckInner:62,ceil:110};
export const passage={s0:690,s1:702,half:20,ceil:55};
export const archive={s:772,r:72,wall:8,floor:15,ceil:112,sides:20};
export const duct={s0:852,s1:1110,half:32,rise:[860,1100],from:15,to:110,clear:46};
export const chamber={s0:1110,s1:1298,half:70,floor:110,ceil:175};
export const vent={s0:1298,s1:1358,half:30,floor:110,top:215,exitY:185};
export const F=15;
export const archiveCenter=point(archive.s);
export const rOf=p=>Math.hypot(p.x-archiveCenter.x,p.z-archiveCenter.z);

export function floorAt(s){
  if(s<hall.s1)return hall.floor;
  if(s<duct.rise[0])return F;
  if(s<duct.rise[1])return F+(duct.to-F)*smooth((s-duct.rise[0])/(duct.rise[1]-duct.rise[0]));
  return duct.to;
}
export function groundHeight(x,z){return floorAt(origin-z);}
// Line of sight against the floor (the hall's edge, the duct ramp): 2 m samples, refined linearly.
export function groundEntry(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz),n=Math.max(1,Math.ceil(len/2));
  let prev=a.y-groundHeight(a.x,a.z);
  if(prev<-.05)return 0;
  for(let i=1;i<=n;i++){
    const t=i/n,gap=a.y+dy*t-groundHeight(a.x+dx*t,a.z+dz*t);
    if(gap<-.05){const t0=(i-1)/n;return t0+(t-t0)*prev/(prev-gap);}
    prev=gap;
  }
  return Infinity;
}

const box=(id,s0,s1,x0,x1,bottom,h,extra={})=>({id,x:(x0+x1)/2,z:origin-(s0+s1)/2,w:x1-x0,d:s1-s0,bottom,h,...extra});
const pair=(id,s0,s1,x0,x1,bottom,h,extra={})=>[box(id+'-w',s0,s1,-x1,-x0,bottom,h,{side:-1,...extra}),box(id+'-e',s0,s1,x0,x1,bottom,h,{side:1,...extra})];

// --- Zone A ------------------------------------------------------------------------------------------------------------
const aWalls=[
  ...pair('black-hall-wall',hall.s0,hall.s1,hall.half,hall.half+8,hall.floor-25,240,{kind:'rock'}),
  box('black-hall-back',hall.s0-8,hall.s0,-hall.half-8,hall.half+8,hall.floor-25,240,{kind:'rock'}),
  ...pair('black-shaft-wall',shaft.s0,shaft.s1,shaft.half,shaft.half+8,0,240,{kind:'rock'}),
  box('black-shaft-back',shaft.s0-8,shaft.s0,-shaft.half,shaft.half,0,hall.floor,{kind:'rock'}),
  box('black-shaft-front',shaft.s1,shaft.s1+8,-shaft.half,shaft.half,gallery.ceil,240,{kind:'rock'}),
  ...pair('black-shaft-jamb',shaft.s1,shaft.s1+8,gallery.half,shaft.half,0,gallery.ceil,{kind:'rock'}),
  ...pair('black-gallery-wall',shaft.s1+8,gallery.s1,gallery.half,gallery.half+8,0,gallery.ceil+12,{kind:'rock'}),
];
// Ceilings (overhangs): the hall roof runs over the shaft top; the gallery roof.
const aRoofs=[
  box('black-hall-roof',hall.s0-8,shaft.s1+8,-shaft.half-8,shaft.half+8,hall.ceil,240,{kind:'roof'}),
  box('black-gallery-roof',shaft.s1,gallery.s1,-gallery.half-8,gallery.half+8,gallery.ceil,gallery.ceil+12,{kind:'roof'}),
];
// 원안 '젬의 궤도 해킹으로 보안문이 15초씩 순차 개방': three horizontal hatches across the shaft and the vertical outer gate.
export const hatches=[140,100,62].map((y,i)=>box('black-hatch-'+(i+1),shaft.s0,shaft.s1,-shaft.half,shaft.half,y-1.5,y+1.5,
  {kind:'hatch',dynamic:true,index:i,level:y}));
export const outerGate=box('black-outer-gate',gallery.s1-8,gallery.s1-4,-gallery.half,gallery.half,F,gallery.ceil,{kind:'gate',dynamic:true,index:3});

// --- Zone B ------------------------------------------------------------------------------------------------------------
const V=vault;
const bWalls=[
  ...pair('black-vault-entry',V.s0,V.s0+8,gallery.half,V.half+8,0,V.ceil+15,{kind:'rock'}),
  box('black-vault-entry-lintel',V.s0,V.s0+8,-gallery.half,gallery.half,gallery.ceil,V.ceil+15,{kind:'rock'}),
  ...pair('black-vault-wall',V.s0+8,V.s1,V.half,V.half+8,0,V.ceil+15,{kind:'rock'}),
  ...pair('black-vault-far',V.s1-8,V.s1,passage.half,V.half+8,0,V.ceil+15,{kind:'rock'}),
  box('black-vault-far-lintel',V.s1-8,V.s1,-passage.half,passage.half,passage.ceil,V.ceil+15,{kind:'rock'}),
];
const bRoofs=[box('black-vault-roof',V.s0,V.s1,-V.half-8,V.half+8,V.ceil,V.ceil+15,{kind:'roof'})];
// The mezzanine decks (two-storey store) and the three cross bridges: solid undersides, standable tops.
export const decks=[
  ...pair('black-deck',V.s0+12,V.s1-20,V.deckInner,V.half,V.deckBottom,V.deck,{kind:'deck'}),
  ...[360,480,600].map((s,i)=>box('black-bridge-'+(i+1),s-4,s+4,-V.deckInner,V.deckInner,V.deckBottom,V.deck,{kind:'bridge'})),
];
export const vaultDoor=box('black-vault-door',V.s1-6,V.s1-2,-passage.half,passage.half,F,passage.ceil,{kind:'gate',dynamic:true,index:4});
// Cryo-glass capsules (round colliders from the scene): four floor lanes and one lane on each deck.
export const capsules=(()=>{
  const out=[];
  for(const x of [-46,-20,20,46])for(let s=290;s<=662;s+=28)out.push({id:`black-capsule-${x<0?'w':'e'}${Math.abs(x)}-${s}`,...point(s,x),
    r:4.4,bottom:F,top:F+28,deck:false});
  for(const x of [-82,82])for(let s=290;s<=650;s+=32)out.push({id:`black-capsule-d${x<0?'w':'e'}-${s}`,...point(s,x),r:4,bottom:V.deck,top:V.deck+24,deck:true});
  return out;
})();
// 원안 '거대 보스 투하 명령서 단말 3기': a console block and its tall screen (the screen sits on the console).
export const terminals=[[346,-33,F,'C-02 · 다큰낙타-Ω'],[474,72,V.deck,'C-03 · 리바이어던'],[626,0,F,'C-04 · JEPA-ZERO']].map(([s,x,g,label],i)=>{
  const p=point(s,x);
  return {id:'black-terminal-'+(i+1),index:i,label,...p,ground:g,top:g+9,
    console:box('black-terminal-console-'+(i+1),s-3,s+3,x-3,x+3,g-1,g+5,{kind:'terminal'})};
});
export const terminalRange=30;

// --- passage and Zone C ------------------------------------------------------------------------------------------------
const P=passage;
const cWalls=[
  ...pair('black-passage-wall',P.s0,P.s1,P.half,P.half+8,0,V.ceil+15,{kind:'rock'}),
];
const cRoofs=[
  box('black-passage-roof',P.s0,P.s1,-P.half-8,P.half+8,P.ceil,V.ceil+15,{kind:'roof'}),
  box('black-archive-roof',P.s1-4,duct.s0+2,-archive.r-archive.wall-6,archive.r+archive.wall+6,archive.ceil,archive.ceil+18,{kind:'roof'}),
];
// The vault ring: 20 turned wall segments around the centre; the entrance (near, +z) and the exhaust door (far, -z) each
// leave two segments out. Their colliders come from the drawn segments (solids extractor, turned boxes).
export const ringSegments=(()=>{
  const out=[],n=archive.sides,rc=archive.r+archive.wall/2;
  for(let k=0;k<n;k++){
    const a=(k+.5)/n*Math.PI*2;             // 0 = +z (toward the entrance), clockwise seen from above
    const gap=Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
    if(gap<Math.PI/n*2.01||Math.PI-gap<Math.PI/n*2.01)continue;
    out.push({id:'black-ring-'+k,k,angle:a,x:archiveCenter.x+Math.sin(a)*rc,z:archiveCenter.z+Math.cos(a)*rc,
      w:2*Math.PI*(archive.r+archive.wall)/n+.6,d:archive.wall,bottom:0,h:archive.ceil+18});
  }
  return out;
})();
const ringGapHalf=(archive.r)*Math.sin(Math.PI/archive.sides*2);   // ~22 m
// Door collars where the ring's gaps meet the passage and the duct (axis-aligned), the lintels over both doorways.
const nearS=archive.s-archive.r,farS=archive.s+archive.r;
const cCollars=[
  ...pair('black-archive-collar-near',P.s1-2,nearS+6,P.half,ringGapHalf+10,0,archive.ceil+18,{kind:'rock'}),
  box('black-archive-lintel-near',P.s1-2,nearS+6,-P.half,P.half,P.ceil,archive.ceil+18,{kind:'rock'}),
  ...pair('black-archive-collar-far',farS-6,duct.s0+6,P.half,duct.half+8,0,archive.ceil+18,{kind:'rock'}),
  box('black-archive-lintel-far',farS-6,duct.s0+6,-P.half,P.half,P.ceil,archive.ceil+18,{kind:'rock'}),
];
// 원안 '순백 형광등 아래 검은 모놀리스 서버 1기'.
export const monolith=box('black-monolith',archive.s-6,archive.s+6,-6,6,F-2,F+66,{kind:'monolith'});
export const protocolRange=34;
export const exhaustDoor=box('black-exhaust-door',farS+1,farS+5,-P.half,P.half,F,P.ceil,{kind:'gate',dynamic:true,index:5});

// --- Zone D ------------------------------------------------------------------------------------------------------------
const Du=duct,C=chamber,Vn=vent;
const dWalls=[
  ...pair('black-duct-wall',duct.s0+6,C.s0,Du.half,Du.half+8,0,C.ceil+15,{kind:'rock'}),
  ...pair('black-chamber-near',C.s0,C.s0+8,Du.half,C.half+8,0,C.ceil+15,{kind:'rock'}),
  ...pair('black-chamber-wall',C.s0+8,C.s1,C.half,C.half+8,0,C.ceil+15,{kind:'rock'}),
  ...pair('black-chamber-far',C.s1-8,C.s1,Vn.half,C.half+8,0,C.ceil+15,{kind:'rock'}),
  ...pair('black-vent-wall',Vn.s0-8,Vn.s1+8,Vn.half,Vn.half+8,0,Vn.top,{kind:'rock'}),
  box('black-vent-back',Vn.s1,Vn.s1+8,-Vn.half,Vn.half,0,Vn.top,{kind:'rock'}),
];
// The duct ceiling steps up with the ramp (20 m steps, 46 m clear over the highest floor of the step).
export const ductRoofs=Array.from({length:Math.ceil((C.s0-duct.s0)/20)},(_,k)=>{
  const s0=duct.s0+k*20,s1=Math.min(C.s0+8,s0+20),top=Math.max(floorAt(s0),floorAt(s1))+Du.clear;
  return box('black-duct-roof-'+k,s0,s1,-Du.half-8,Du.half+8,top,top+15,{kind:'roof',step:k});
});
const dRoofs=[
  box('black-chamber-lintel',C.s0,C.s0+8,-Du.half,Du.half,Du.to+Du.clear,C.ceil+15,{kind:'rock'}),
  box('black-chamber-roof',C.s0,C.s1,-C.half-8,C.half+8,C.ceil,C.ceil+15,{kind:'roof'}),
];
// The chamber seal behind the pilot (closes as the duel begins) and the vent's kill-switch seal (drops with him).
export const chamberSeal=box('black-chamber-seal',C.s0+2,C.s0+6,-Du.half,Du.half,Du.to,Du.to+Du.clear,{kind:'seal',dynamic:true});
export const ventSeal=box('black-vent-seal',Vn.s0,Vn.s1,-Vn.half,Vn.half,149,151,{kind:'seal',dynamic:true});
export const duelArea={s0:C.s0+16,s1:C.s1-14,half:C.half-8,floor:C.floor,ceil:C.ceil};

// --- route points, checkpoints, start ----------------------------------------------------------------------------------
export const start={...point(0,0,hall.floor),yaw:0};
export const checkpointsAt={
  b:{...point(V.s0+16,0,F),id:'black-b-checkpoint'},
  supply:{...point(nearS+16,0,F),id:'black-duel-supply'},
};
// Door station (for the guide and the pilot): where each 15 s door sits.
export const doors=[...hatches,outerGate,vaultDoor];
export const blocks=[...aWalls,...aRoofs,...hatches,outerGate,...bWalls,...bRoofs,...decks,vaultDoor,...terminals.map(t=>t.console),
  ...cWalls,...cRoofs,...cCollars,monolith,exhaustDoor,...dWalls,...ductRoofs,...dRoofs,chamberSeal,ventSeal];
// Ceilings: every roof slab, the decks and bridges (a frame flies under them), the lintels.
// The shut hatches and the vent seal roof a frame below them too (the sortie swaps in its own moving copies).
export const overhangs=blocks.filter(b=>b.kind==='roof'||b.kind==='deck'||b.kind==='bridge'||b.kind==='hatch'||b.id===ventSeal.id||/lintel/.test(b.id));
// Where the engine lifts a frame onto the hall floor: the shaft edge has a lip at s 70 (the drop).
export const zones={A:[hall.s0,gallery.s1],B:[V.s0,V.s1],C:[P.s0,duct.s0],D:[duct.s0,Vn.s1]};
