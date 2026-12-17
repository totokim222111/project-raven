// S13-A chapter 13 · 거울의 매복: 위조 시그널 (OP-13: MIRROR AMBUSH). World layout and collision.
// World units are metres (the HUD shows distances x3). The route runs toward -z; `s` is the route distance.
// Zone A 0~650 the reflective canyon approach (floor 0 -> +55): 45° leaning obsidian mirror slabs on both walls, the
// Gulf MIRROR TRACK silver data platters with their read heads mid-canyon, three forged relay beacons. Zone B 650~1,350
// the refraction corridor (floor +55 -> +110): staggered free-standing mirror slabs, the basin gate at the end. Zone C
// the throat descending into the obsidian mirror basin (a sunken bowl: diameter 340 m, centre s 1,710, floor +60, so
// Kimi's 원안 band +90~+140 m stands 30~80 m over it) behind a low lit rim (key art), six tall
// faceted obsidian pillars on its rim, the outer crater cliffs beyond, the ambush seal that shuts the throat behind the
// pilot, and the mirror ward GLM raises over the rim for the duel (drawn where the duel boundary holds).
// Axis-aligned solids here are drawn from the same numbers (mirror-field.mjs); turned, tilted and round pieces
// (slabs, platters, crater ring, pillars) get their colliders from the drawn scene (tools/solids_extract.mjs).
export const cap=43.4;
const origin=950;
export const station=z=>origin-z;
export const point=(s,x=0,height=0)=>({s,x,z:origin-s,height});
export const zones={A:[0,650],B:[650,1350],C:[1350,1900]};
// 원안 2.2: obsidian mirror black, the forged amber gold, GLM's emerald, Kimi's crescent silver and lavender, the abyss
// violet of Mythos. Red is never here (danger only: the sight lines draw it).
export const ink={obsidian:0x090b10,amber:0xf5b041,emerald:0x14b8a6,silver:0xe2e8f0,lavender:0xa78bfa,violet:0x6d28d9,
  ice:0xc7d2fe,steel:0x5b6676,night:0x0b1020,teal:0x5eead4,gold:0xd4a24c};
export const limits={x:240,z:1100,ceiling:300};
export const floorY=60;
export const shelf=110;

// --- the floor: a straight climb in A, a level shelf, a climb in B, the basin level ---------------------------------
export const slopes=[[40,0],[600,55],[700,55],[1300,shelf],[1352,shelf],[1546,floorY]];
export function groundAt(s){
  if(s<=slopes[0][0])return slopes[0][1];
  for(let i=1;i<slopes.length;i++){
    const [s0,h0]=slopes[i-1],[s1,h1]=slopes[i];
    if(s<=s1)return h0+(h1-h0)*(s-s0)/(s1-s0);
  }
  return floorY;
}
export const groundHeight=(x,z)=>groundAt(origin-z);
// Line of sight against the floor: piecewise linear in z, so the clearance is linear between kinks (exact entry).
const kinks=slopes.map(([s])=>s);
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

// The basin (원안 'Zone C 지름 340m 거울 원형 분지'), defined first: the canyon walls end at its crater.
export const basin={...point(1710,0,floorY),radius:170,wall:[172,181],rim:floorY+16,top:340,segments:44,pillarRing:157,pillarRadius:9,
  pillarTop:floorY+132,tipTop:floorY+176,ward:168,outer:[300,330]};
export const basinRange=p=>Math.hypot(p.x-basin.x,p.z-basin.z);
export const inBasin=(p,pad=0)=>basinRange(p)<=basin.radius+pad;
// The throat between the canyon and the basin (원안 1,350~), half width 24, the gate at its start.
export const throat={s0:1342,s1:1548,half:24};

// Canyon cliffs: stacked rock walls on both sides, 24 m steps; the inner face narrows from A (~92 m) through B (~70 m)
// to the throat (24 m). Tops stand well over the flight band (there is no way over them into the void).
export function innerAt(s){
  if(s>=throat.s0-4)return throat.half;
  if(s>1270)return 70-(70-throat.half)*(s-1270)/(throat.s0-4-1270);
  if(s>650)return 70;
  if(s>560)return 92-22*(s-560)/90;
  return 92;
}
// The walls rise over the flight ceiling everywhere (no way over them), so each wall is a 44 m thick slab with a 30 m
// shoulder behind it: nothing behind them is reachable or needs a collider.
export const cliffs=(()=>{
  const rand=seeded(13077),out=[];
  // Where the corridor narrows into the throat the wall steps every 8 m (no snag corners for a frame sliding along it).
  for(const side of [-1,1])for(let s=-80,k=0;s<throat.s1;k++){
    const step=s>1236&&s<throat.s0?8:24;
    const jag=s<1236?14*rand():1.5*rand();
    const inner=Math.round((innerAt(s+step/2-12)+jag)*2)/2,w=44;
    const base=lowAlong(s-14,s+14)-8;
    const top=Math.round(Math.max(groundAt(s)+300+50*rand(),limits.ceiling+12,s>1180?basin.top:0));
    out.push(box(`mirror-cliff-${side<0?'w':'e'}${k}`,s+step/2-12,side*(inner+w/2),w,step+2,base,top,{kind:'cliff',side,row:0,inner}));
    // A shoulder set back from the face: the wall reads as two ledges, not one slab.
    const back=Math.round((inner+12+8*rand())*2)/2;
    out.push(box(`mirror-cliff-${side<0?'w':'e'}${k}-back`,s+6,side*(back+15),30,20,base,Math.round(top+10+30*rand()),
      {kind:'cliff',side,row:1,inner:back}));
    s+=step;
  }
  // The canyon's mouth behind the start.
  out.push(box('mirror-cliff-mouth',-96,0,2*(innerAt(0)+60),40,-8,limits.ceiling+20,{kind:'cliff',side:0,row:0,inner:0}));
  return out;
})();

// Zone A: obsidian mirror slabs leaning 45° on the cliff faces (원안 '흑요석 반사판이 45도로 기울어져 선 좁은 계곡').
// Each slab: 34 m along the route, 64 m along its incline, 3 m thick; its foot on the floor, its head on the wall.
// The wedge under it is cover. Tilted boxes: x/y/z centre, w (incline) / h (thickness) / d (along route), rz roll.
export const leaners=(()=>{
  const out=[],rand=seeded(1307);
  for(let s=70,k=0;s<620;s+=62,k++){
    const side=k%2?1:-1,len=64,tilt=Math.PI/4;
    const inner=innerAt(s)+2,g=groundAt(s);
    // Head against the wall at x = side*inner, foot toward the middle.
    const run=len*Math.cos(tilt),rise=len*Math.sin(tilt);
    const cx=side*(inner-run/2),cy=g+rise/2-1;
    out.push({id:'mirror-leaner-'+k,...point(s+8*(rand()-.5)),x:cx,y:cy,w:len,h:3,d:34,rx:0,ry:0,rz:side*tilt,side,ground:g});
  }
  return out;
})();
// Gulf MIRROR TRACK reuse: silver data platters (a disc on a spindle) with a read-head pylon and arm (disc style).
export const platters=[[170,-34],[330,36],[480,-26],[580,30]].map(([s,x],i)=>{
  const p=point(s,x),g=groundAt(s);
  const top=g+18+i%2*6,arm=Math.sign(x)||1;
  return {id:'mirror-platter-'+i,x:p.x,z:p.z,ground:g,r:22,thick:2.4,top,spindle:3.2,
    pylon:{x:p.x+arm*29,z:p.z+6,r:2.6,top:top+12},
    head:box('mirror-readhead-'+i,s-6,x+arm*15.5,25,3.2,top+9,top+11.6,{kind:'readhead'})};
});
// Forged relay beacons (원안 '위조 중계 비콘 3기'): amber masts broadcasting the fake rescue call; a destroyed one
// leaves its base. Their emitters show only to a scan (stage13 reveals them; until then they are not targets).
export const beacons=[[210,-62],[390,64],[555,-44]].map(([s,x],i)=>{
  const p=point(s,x),g=groundAt(s);
  return {id:'mirror-beacon-'+(i+1),...p,ground:g,
    base:box('mirror-beacon-base-'+(i+1),s,x,7,7,g-1,g+7,{kind:'beacon-base'}),
    mast:box('mirror-beacon-mast-'+(i+1),s,x,3,3,g+7,g+30,{kind:'beacon-mast',dynamic:true}),top:g+30};
});

// Zone B: free-standing mirror slabs in staggered rows (원안 '빛이 반사되어 적 실루엣이 2~3배로 겹쳐 보이는 거울 미로 통로'),
// each turned on its own yaw (the refraction maze). 34 m wide, 3 m thick, 46~58 m tall.
export const panes=(()=>{
  const out=[],rand=seeded(1313);
  const rows=[[740,[-42,18]],[812,[-12,44]],[884,[-46,8,52]],[956,[-26,34]],[1028,[-50,-2,46]],[1100,[-20,40]],
    [1172,[-44,14]],[1240,[-14,38]]];
  rows.forEach(([s,xs],k)=>xs.forEach((x,j)=>{
    const yaw=(k+j)%2?.52:-.52,g=groundAt(s),h=46+12*rand();
    out.push({id:`mirror-pane-${k}-${j}`,...point(s+6*(rand()-.5),x),y:g+h/2-1,ground:g,w:34,h,d:3,ry:yaw});
  }));
  return out;
})();
// The basin gate at the start of the throat; the lintel above it runs to the crater top (no way over).
export const gate={
  door:box('mirror-gate',throat.s0+2,0,2*throat.half,3,groundAt(throat.s0),groundAt(throat.s0)+62,{kind:'door',dynamic:true}),
  lintel:box('mirror-gate-lintel',throat.s0+2,0,2*throat.half,8,groundAt(throat.s0)+62,basin.top,{kind:'lintel'}),
};
// The ambush seal: two mirror leaves slide out of the throat walls and shut behind the pilot when the duel opens
// (floor to the crater top). At rest each leaf sits inside its cliff; closed they meet on the axis.
export const seal={s:throat.s1-14,leaves:[-1,1].map(side=>box('mirror-seal-'+(side<0?'w':'e'),throat.s1-14,side*(throat.half*1.5+.5),
  throat.half+1,3,floorY-2,basin.top,{kind:'seal',side,dynamic:true})),open:throat.half*1.5+.5,shut:throat.half/2-.25};

// The low lit rim around the basin (key art; turned boxes, solids from the drawn scene); the two facing the throat are
// the doorway.
export const crater=Array.from({length:basin.segments},(_,i)=>{
  const a=(i+.5)/basin.segments*Math.PI*2,r=(basin.wall[0]+basin.wall[1])/2;
  return {id:'mirror-crater-'+i,i,angle:a,x:basin.x+Math.sin(a)*r,z:basin.z+Math.cos(a)*r,w:2*Math.PI*basin.wall[1]/basin.segments+.8,
    d:basin.wall[1]-basin.wall[0],bottom:floorY-2,h:basin.rim};
}).filter(c=>!(c.i===0||c.i===basin.segments-1));
// The outer crater cliffs (r 300~330): faceted rock with mirror panels, the far wall of the crater seen over the rim.
// Segments that would stand in the throat are left out (the canyon cliffs stand there already).
export const outer=(()=>{
  const rand=seeded(1331),n=48,out=[];
  for(let i=0;i<n;i++){
    const a=(i+.5)/n*Math.PI*2,r=(basin.outer[0]+basin.outer[1])/2,x=basin.x+Math.sin(a)*r,z=basin.z+Math.cos(a)*r;
    if(Math.cos(a)>0&&Math.abs(Math.sin(a)*r)<throat.half+40)continue;
    out.push({id:'mirror-outer-'+i,i,angle:a,x,z,w:2*Math.PI*basin.outer[1]/n+2,d:basin.outer[1]-basin.outer[0],bottom:floorY-4,
      h:Math.round(floorY+38+40*rand()),lean:(rand()-.5)*.2});
  }
  return out;
})();
// Six faceted obsidian pillars on the basin rim (원안 '사방에 반사 기둥 6개', key art: tall pointed crystals).
// Hexagonal prisms (solid cylinders) with pointed tips (tapered prisms).
export const pillars=Array.from({length:6},(_,i)=>{
  const a=(i+.5)/6*Math.PI*2;
  return {id:'mirror-pillar-'+i,i,angle:a,x:basin.x+Math.sin(a)*basin.pillarRing,z:basin.z+Math.cos(a)*basin.pillarRing,
    r:basin.pillarRadius,bottom:floorY-2,h:basin.pillarTop,tip:basin.tipTop};
});

// --- route points, checkpoints, start ---------------------------------------------------------------------------------
export const start=point(0,0,0);
export const checkpointsAt={
  b:{...point(636,0,55),id:'mirror-b-checkpoint'},
  supply:{...point(1440,0,groundAt(1440)),id:'mirror-duo-supply'},
};
export const duelEntry=1556;
export const blocks=[...cliffs,...platters.map(p=>p.head),...beacons.flatMap(b=>[b.base,b.mast]),gate.door,gate.lintel,...seal.leaves];
// Ceilings (stage.overhangs): the gate lintel holds a frame below the door top.
export const overhangs=[gate.lintel];
