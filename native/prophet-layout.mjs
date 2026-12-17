// S15 chapter 15 · 설원의 예언자: 180초 생존 (OP-15: PROPHET OF SNOW). World layout and collision.
// World units are metres (the HUD shows distances x3). The route runs toward -z (station s = route distance).
// Zone A 0~480 the frozen polar server farm (원안 'Zone A · 동결된 극지 서버 팜', floor 0 -> +20): a glacial valley closed by
//   ice cliffs that stand over the flight ceiling; two rows of snow-buried server halls with cooling fin arrays, five
//   colossal frost-covered cooling monoliths along the avenue, iced transmission towers, three polar observation beacons.
// The basin gate (s 480~520) opens onto
// Zone B the white snowfield basin (원안 '지름 600m 개방 설원', centre s 820): a shallow dish (floor +10 at the centre, +14 at
//   the rim r 300), six glacier boulders and three half-ruined cooling towers; the ice cliff ring r 318~352 over the
//   ceiling with the south gate and the north canyon mouth; a serac wall closes the canyon mouth until the 180 s are up.
//   The survival ward holds the pilot inside r 292 while the clock runs.
// Zone C the glacier canyon evacuation line (원안 '빙하 협곡 하강로', s 1120~1660, floor +14 -> -40): a winding 84 m canyon
//   between ice cliffs over the ceiling, seracs as cover, the evacuation shelf and its flare at the end.
// Axis-aligned solids here are drawn from the same numbers (prophet-field.mjs); turned and round pieces (cliff segments,
// boulders, cooling towers, pylons, beacon masts, seracs) get their colliders from the drawn scene (tools/solids_extract.mjs).
export const cap=43.4;
const origin=850;
export const point=(s,x=0,height=0)=>({s,x,z:origin-s,height});
// 원안 2.2: polar white and pale ice blue, flawless chrome silver and geometric gold, the cyan prediction grid. Red is danger
// only (the warned strikes draw it; the prediction grid itself is cyan).
export const ink={snow:0xf1f5f9,ice:0xbae6fd,deep:0x7fb6d6,chrome:0xffffff,gold:0xfde68a,cyan:0x38bdf8,slate:0x303443,amber:0xffc469,
  steel:0x5a6472,concrete:0xb9c2cc};
export const limits={x:420,z:1100,ceiling:230};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const station=p=>origin-p.z;
function seeded(seed){let s=seed>>>0;return ()=>((s=(s*1664525+1013904223)>>>0)/4294967296);}
const box=(id,s,x,w,d,bottom,h,extra={})=>{const p=point(s,x);return {id,x:p.x,z:p.z,w,d,bottom,h,...extra};};

// --- the floor -----------------------------------------------------------------------------------------------------------
export const basin={s:820,x:0,r:300,floor:10,rim:14,ward:292,cliff:[318,352],gate:{half:46},mouth:{half:42}};
basin.z=origin-basin.s;
export const canyon={from:1120,to:1660,exit:1600,half:42,floor:-40};
export const rOf=p=>Math.hypot(p.x-basin.x,p.z-basin.z);
// The farm climbs to +20 and falls to the basin rim (+14) through the gate.
export function farmAt(s){
  if(s<=40)return 0;
  if(s<=440)return 20*(s-40)/400;
  if(s<=480)return 20;
  return 20-6*clamp((s-480)/40,0,1);
}
// The canyon's centre line winds two gentle bends; its floor descends to the shelf.
export const canyonX=s=>s<=canyon.from?0:46*Math.sin(clamp((s-canyon.from)/(canyon.to-canyon.from),0,1)*Math.PI*1.6);
export const canyonAt=s=>s<=canyon.from?basin.rim:s>=1580?canyon.floor:basin.rim+(canyon.floor-basin.rim)*(s-canyon.from)/(1580-canyon.from);
export function basinAt(r){return r<=basin.r?basin.floor+(basin.rim-basin.floor)*(r/basin.r)**2:basin.rim+26*clamp((r-basin.r)/40,0,1);}
export function groundHeight(x,z){
  const s=origin-z,r=Math.hypot(x-basin.x,z-basin.z);
  if(r<=basin.r)return basinAt(r);
  if(s<basin.s-basin.r)return farmAt(s);
  // The rim slope under the cliff ring, then the canyon (its walls are cliffs; outside them the floor holds its height).
  if(s<canyon.from)return basinAt(r);
  return canyonAt(s);
}
export const groundAt=s=>s<basin.s-basin.r?farmAt(s):s<canyon.from?basinAt(Math.abs(s-basin.s)):canyonAt(s);
const maxGround=50;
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
export const zones={A:[0,480],B:[480,canyon.from],C:[canyon.from,canyon.to]};

// --- Zone A: the frozen server farm -------------------------------------------------------------------------------------
// The valley's ice cliffs: turned segments (|x| 196~236), jagged, over the ceiling; a back wall behind the start.
// S15-POLISH: each segment also steps back by its own depth (0~18 m, outward only: the flight space only grows), so the
// wall reads as buttresses and bays instead of one flat face.
export const valleyCliffs=(()=>{
  const rand=seeded(15011),back=seeded(15111),out=[];
  for(const side of [-1,1])for(let s=-150,k=0;s<560;k++){
    const step=30,inner=196+12*rand()+18*back()**1.6,w=44;
    out.push({id:`prophet-valley-${side<0?'w':'e'}${k}`,...point(s+step/2,side*(inner+w/2)),w,d:step+4,bottom:farmAt(Math.max(0,s))-10,
      h:limits.ceiling+30+50*rand(),ry:(rand()-.5)*.22,side,inner,kind:'cliff'});
    s+=step;
  }
  out.push({id:'prophet-valley-back',...point(-178,0),w:480,d:40,bottom:-10,h:limits.ceiling+60,ry:0,side:0,inner:0,kind:'cliff'});
  return out;
})();
// Two rows of snow-buried server halls (원안 '눈에 반쯤 파묻힌 거대 냉각 핀') with alleys between them; roofs below 50 m.
export const halls=(()=>{
  const rand=seeded(1515),out=[];
  for(const side of [-1,1])for(let s=-30,k=0;s<450;k++){
    const d=40+8*rand(),inner=Math.round((78+10*rand())*2)/2,w=60+14*rand(),g=farmAt(Math.max(0,s+d/2));
    out.push(box(`prophet-hall-${side<0?'w':'e'}${k}`,s+d/2,side*(inner+w/2),w,d,g-6,Math.round(g+24+18*rand()),{kind:'hall',side,inner,tone:k%5}));
    s+=d+18+8*rand();
  }
  return out;
})();
// Five colossal frost-covered cooling monoliths along the avenue: thin tall slabs with fins (cover and landmarks).
export const monoliths=[[96,-34,0],[176,40,1],[258,-46,0],[338,30,1],[414,-18,0]].map(([s,x,a],i)=>{
  const g=farmAt(s),turn=a?{w:6,d:30}:{w:30,d:6};
  return box('prophet-monolith-'+i,s,x,turn.w,turn.d,g-2,g+52+(i%2)*8,{kind:'monolith',across:Boolean(a)});
});
// Iced transmission towers (lattice pylons) in two lines; cables sag between them (drawn only).
export const pylons=[40,150,260,370,470].flatMap((s,i)=>[-1,1].map(side=>{const p=point(s,side*(62+(i%2)*4));
  return {id:`prophet-pylon-${side<0?'w':'e'}${i}`,x:p.x,z:p.z,s,side,r:3.4,bottom:farmAt(s)-1,h:farmAt(s)+60};}));
// The three polar observation beacons (원안 '극지 관측 비콘 3기 스캔 회수'): a base block and a mast with a glowing dome.
export const beacons=[[205,-58],[316,60],[436,-54]].map(([s,x],i)=>{
  const p=point(s,x),g=farmAt(s);
  return {id:'prophet-beacon-'+(i+1),s,x:p.x,z:p.z,ground:g,top:g+18,
    base:{id:'prophet-beacon-base-'+(i+1),x:p.x,z:p.z,w:7,d:7,bottom:g-1,h:g+3,kind:'beacon-base'}};
});
export const beaconRange=120;

// --- Zone B: the basin --------------------------------------------------------------------------------------------------
// The cliff ring r 318~352 (turned segments over the ceiling) with the south gate and the north canyon mouth.
export const ringCliffs=(()=>{
  // S15-POLISH: every segment steps back by its own depth (0~22 m, outward only) and turns a little, so the ring is no
  // longer one smooth polygon (the ward holds the pilot inside r 292 while the clock runs).
  const rand=seeded(15022),back=seeded(15122),out=[],n=56;
  for(let i=0;i<n;i++){
    // The segments either side of the gate and the canyon mouth keep their place (the mouth stays sealed by the seracs).
    const a=(i+.5)/n*Math.PI*2,r0=(basin.cliff[0]+basin.cliff[1])/2,edge=Math.abs(Math.sin(a)*r0)<basin.gate.half+6+46,
      deep=22*back()**1.5,twist=(back()-.5)*.16,step=edge?0:deep,turn=edge?0:twist,r=r0+step,
      x=basin.x+Math.sin(a)*r,z=basin.z+Math.cos(a)*r;
    // a = 0 points +z (south, toward the farm); a = π points -z (north, the canyon).
    if(Math.cos(a)>0&&Math.abs(Math.sin(a)*r0)<basin.gate.half+6)continue;
    if(Math.cos(a)<0&&Math.abs(Math.sin(a)*r0)<basin.mouth.half+6)continue;
    out.push({id:'prophet-ring-'+i,i,angle:a+turn,x,z,w:2*Math.PI*(basin.cliff[1]+step)/n+4,d:basin.cliff[1]-basin.cliff[0],bottom:basin.rim-6,
      h:limits.ceiling+20+60*rand(),kind:'cliff'});
  }
  return out;
})();
// Six glacier boulders and three half-ruined cooling towers (원안 '빙하 바위 6개와 반파된 냉각탑 3개').
export const boulders=[[-0.9,120,26,16],[.5,170,32,20],[1.7,215,22,13],[2.6,130,28,18],[3.7,190,24,15],[5.0,230,30,22]].map(([a,r,w,h],i)=>{
  const x=basin.x+Math.sin(a)*r,z=basin.z+Math.cos(a)*r,g=basinAt(r);
  return {id:'prophet-boulder-'+i,i,x,z,y:g,w,d:w*.78,h,ry:a*1.7,ground:g};
});
export const towers=[[2.35,205],[4.25,215],[.85,240]].map(([a,r],i)=>{
  const x=basin.x+Math.sin(a)*r,z=basin.z+Math.cos(a)*r,g=basinAt(r);
  // A hyperboloid shell (base r 26, waist r 17 at 62 %, lip r 19) broken down on one side.
  return {id:'prophet-tower-'+i,i,x,z,ground:g,base:26,waist:17,lip:19,height:[78,64,70][i],broken:[.6,2.1,4.0][i]};
});
// The farm's security barrier across the basin gate (dynamic: it drops when the surveillance net is down, 원안 '극지 감시
// 드론 소탕' -> Zone B).
export const farmGate={id:'prophet-farm-gate',...point(487,0),w:2*basin.gate.half+16,d:3,bottom:farmAt(487)-3,h:limits.ceiling+40,
  kind:'farm-gate',dynamic:true};
// The serac wall in the canyon mouth (dynamic: it shatters when the 180 s are up).
export const seracWall={id:'prophet-serac-wall',...point(canyon.from-6,0),w:2*basin.mouth.half+24,d:16,bottom:basin.rim-4,h:limits.ceiling+40,
  kind:'serac-wall',dynamic:true};

// --- Zone C: the canyon --------------------------------------------------------------------------------------------------
export const canyonCliffs=(()=>{
  // S15-POLISH: past the mouth each segment steps back by its own depth (0~10 m, outward only).
  const rand=seeded(15033),back=seeded(15133),out=[];
  for(const side of [-1,1])for(let s=canyon.from-10,k=0;s<canyon.to+60;k++){
    const step=26,mid=s+step/2,cx=canyonX(mid),deep=10*back()**1.4,inner=canyon.half+6*rand()+(k>=2?deep:0),w=46;
    const ahead=canyonX(mid+6)-canyonX(mid-6);
    out.push({id:`prophet-canyon-${side<0?'w':'e'}${k}`,...point(mid,cx+side*(inner+w/2)),w,d:step+6,bottom:canyonAt(mid)-10,
      h:limits.ceiling+20+40*rand(),ry:-Math.atan2(ahead,12),side,kind:'cliff'});
    s+=step;
  }
  out.push({id:'prophet-canyon-end',...point(canyon.to+70,canyonX(canyon.to)),w:220,d:40,bottom:canyon.floor-10,h:limits.ceiling+40,ry:0,side:0,kind:'cliff'});
  return out;
})();
// Seracs (leaning ice blocks) along the canyon floor as cover.
export const seracs=[[1190,.55],[1265,-.5],[1340,.45],[1415,-.6],[1480,.35],[1545,-.45]].map(([s,f],i)=>{
  const cx=canyonX(s),p=point(s,cx+f*canyon.half),g=canyonAt(s);
  return {id:'prophet-serac-'+i,i,x:p.x,z:p.z,y:g,w:14+i%3*3,d:10,h:18+(i%2)*8,ry:.4+i*.7,ground:g};
});
export const exitShelf={...point(canyon.exit,canyonX(canyon.exit)),height:canyon.floor};
export const exitLine=canyon.exit-10;

// --- route points, checkpoints, start -----------------------------------------------------------------------------------
export const start=point(0,0,0);
export const checkpointsAt={
  b:{...point(505,0,farmAt(505)),id:'prophet-b-checkpoint'},
  supply:{...point(470,0,farmAt(470)),id:'prophet-survival-supply-point'},
  escape:{...point(canyon.from+24,canyonX(canyon.from+24),canyonAt(canyon.from+24)),id:'prophet-c-checkpoint'},
};
export const blocks=[...halls,...monoliths,...beacons.map(b=>b.base),farmGate,seracWall];
export const overhangs=[];
