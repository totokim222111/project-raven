// S19 chapter 19 layout (numbers and colliders): the holographic media feed highway (원안 2.1, 4,200 m, three zones).
//   Zone A · 피드 붕괴 외곽선   s 0~1,200     the deck climbs +20 -> +120 m over the night megacity (city overpass)
//   Zone B · 무한 스크롤 경사로 s 1,200~2,900 +120 -> +260 m, the whole deck scrolls back like a conveyor (역방향 컨베이어);
//                               the left elevated road (왼쪽 고가, s 1,850~2,700, +22 m over the deck) is where 2호 runs
//   Zone C · 상공 피드 발신 링   s 2,900~4,200 the last ramp up to +320 m and the broadcast ring (지름 330 m) under the mask
// The road runs from z ≈ +2,100 toward -z (the game heading), curving gently. The deck is a hologram: a frame below it can
// rise through it (support only from above, like the chapter 5 highway); off the deck there is nothing to stand on until
// the city roofs far below, so a frame that falls 70 m under the deck is put back on it (road recovery).
// Colliders: relay pylons, sign gantries and the ring's broadcast pylons (tools/solids_extract.mjs from the drawn field).
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t);};

export const cap=43.4;
// 원안 2.2: pitch-black night #09090B, the mask's fluorescent yellow #FACC15, the notification crimson #EF4444 (danger only:
// the badge bombs, their strike rings, the self-destruct arm), Qwen's imperial gold-orange #F97316; the hologram deck
// cyan-violet.
export const ink={night:0x09090b,violet:0x6d28d9,cyan:0x22d3ee,magenta:0xe879f9,mask:0xfacc15,danger:0xef4444,qwen:0xf97316,
  gold:0xfbbf24,pink:0xf9a8d4,white:0xf4f4f5,teal:0x5eead4};
export const roadHalf=32,routeStart=-150,routeEnd=3800;
// The deck height along the road (smooth steps between the authored heights, 원안 2.1).
const pitch=[[-150,20],[60,20],[1200,120],[2900,260],[3380,320],[4400,320]];
export function heightAt(s){
  const i=pitch.findIndex(([end])=>end>s);
  if(i<1)return i===0?pitch[0][1]:pitch.at(-1)[1];
  const [a,y]=pitch[i-1],[b,h]=pitch[i];
  const t=(s-a)/(b-a);
  return y+(h-y)*t*t*(3-2*t);
}
// A gentle S between s 300 and 3,500 (the mask stays ahead of the pilot and the road reads as a road, not a corridor).
export const yawAt=s=>.15*Math.sin((s-300)/560)*smooth(300,620,s)*(1-smooth(3200,3560,s));
const stride=10,spineStart=routeStart-40,spineEnd=4400;
const spine=[{x:0,z:2100-spineStart}];
for(let s=spineStart;s<spineEnd;s+=stride){
  const p=spine.at(-1),yaw=yawAt(s+stride/2);
  spine.push({x:p.x+stride*Math.sin(yaw),z:p.z-stride*Math.cos(yaw)});
}
export function feedPoint(s,side=0){
  const t=(clamp(s,spineStart,spineEnd-.001)-spineStart)/stride,i=Math.floor(t),f=t-i;
  const a=spine[i],b=spine[i+1],yaw=yawAt(s);
  return {x:a.x+(b.x-a.x)*f+side*Math.cos(yaw),z:a.z+(b.z-a.z)*f+side*Math.sin(yaw),height:heightAt(s),yaw,s,side};
}
// Project a point onto the road frame (the curve is shallow: the projection stays monotone across the play width).
export function feedStation(x,z){
  let lo=spineStart,hi=spineEnd;
  for(let i=0;i<14;i++){
    const mid=(lo+hi)/2,p=feedPoint(mid);
    if((x-p.x)*Math.sin(p.yaw)-(z-p.z)*Math.cos(p.yaw)>0)lo=mid;else hi=mid;
  }
  const p=feedPoint((lo+hi)/2);
  p.side=(x-p.x)*Math.cos(p.yaw)+(z-p.z)*Math.sin(p.yaw);
  return p;
}
// The broadcast ring at the top (원안 '상공 피드 발신 링', +320 m, directly under the mask): an annular deck round a hologram
// projection dish (8 m lower), so the 3호 chase crosses the bowl instead of falling 300 m.
const ringCentre=feedPoint(3965);
export const ring={x:ringCentre.x,z:ringCentre.z,height:320,inner:135,outer:165,dish:8,s:3965};
// Zone B's left elevated road (원안 T-04 '2호가 왼쪽 고가로 도망친다').
// It branches off the road's left edge: at its start it lies against the road (centre -46, its inner edge on the road edge,
// level with the deck), over the first 110 m it swings out to -80 and climbs 22 m; it rejoins the same way at s 2,700.
export const overpass={from:1850,to:2700,side:-80,half:14,lift:22,join:110};
export const overpassSide=s=>-46+(overpass.side+46)*smooth(overpass.from,overpass.from+overpass.join,s)*(1-smooth(overpass.to-overpass.join,overpass.to,s));
export const overpassLift=s=>overpass.lift*smooth(overpass.from+10,overpass.from+overpass.join,s)*(1-smooth(overpass.to-overpass.join,overpass.to-10,s));
export const zones=[
  {id:'feed-a',name:'Zone A · 피드 붕괴 외곽선',s:0},
  {id:'feed-b',name:'Zone B · 무한 스크롤 경사로',s:1200},
  {id:'feed-c',name:'Zone C · 상공 피드 발신 링',s:2900},
].map(z=>({...feedPoint(z.s),...z}));
// The conveyor (원안 Zone B '바닥 전체가 거대한 컨베이어처럼 뒤로 밀어내는'): the deck and the overpass push back at
// `speed` m/s along the road; a frame within `reach` of the deck surface rides it.
export const conveyor={from:1200,to:2900,speed:9,reach:2.6,ease:40};
export const conveyorSpeedAt=s=>conveyor.speed*smooth(conveyor.from,conveyor.from+conveyor.ease,s)*(1-smooth(conveyor.to-conveyor.ease,conveyor.to,s));
// The deck the frame stands on (top within 1.4 m under the feet): the road, the overpass, the ring.
export function feedSurface(x,z,y){
  let best=null;
  const dr=Math.hypot(x-ring.x,z-ring.z);
  if(dr>=ring.inner&&dr<=ring.outer&&y>=ring.height-1.4)best=ring.height;
  // Inside the rim: the broadcast projection floor (a hologram dish 8 m under the rim deck, the ring's light falls on it).
  else if(dr<ring.inner&&y>=ring.height-ring.dish-1.4)best=ring.height-ring.dish;
  const st=feedStation(x,z);
  if(st.s>=routeStart&&st.s<=routeEnd+20&&Math.abs(st.side)<=roadHalf){
    const top=st.height;
    // The road meets the ring's rim: past the rim only the ring carries the frame.
    const onRoad=st.s<=routeEnd-20||dr>=ring.inner;
    if(onRoad&&y>=top-1.4&&(best==null||top>best))best=top;
  }
  if(st.s>=overpass.from&&st.s<=overpass.to&&Math.abs(st.side-overpassSide(st.s))<=overpass.half){
    const top=st.height+overpassLift(st.s);
    if(y>=top-1.4&&(best==null||top>best))best=top;
  }
  return best;
}
// The deck under (x,z) whatever the height (for spawns, guides and the recovery).
export const deckUnder=(x,z)=>feedSurface(x,z,Infinity);
export const cityFloor=-70;
export const groundHeight=(x,z)=>deckUnder(x,z)??cityFloor;
export function groundEntry(a,b){
  // The deck is supported from above only (a frame below rises through the hologram): a segment enters it where it
  // crosses the top going down.
  const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)/12));
  for(let i=1;i<=n;i++){
    const t=i/n,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,z=a.z+(b.z-a.z)*t;
    const top=feedSurface(x,z,y+3.5);
    if(top!=null&&y<=top-.08&&y>top-4)return t;
  }
  return Infinity;
}
// 70 m under the deck the frame is put back on it (road recovery, the chapter 5 rule: 350 damage).
export const fall={depth:70,damage:350};
export const limits={x:820,z:2420,ceiling:640};
export const start={...feedPoint(0),height:heightAt(0)};
// The six notification badge relays (원안 '알림 배지 중계기 6', two per zone): bell towers on pylons just outside the road
// edge (side ±44), their bells 18 m over the deck. Colliders: the pylon (cyl) and the bell (cyl, drawn).
export const relays=[[460,44],[940,-44],[1560,44],[2240,46],[3140,44],[3560,-44]].map(([s,side],i)=>{
  const p=feedPoint(s,side);return {id:'feed-relay-'+(i+1),i,s,side,x:p.x,z:p.z,deck:p.height,y:p.height+18,zone:s<1200?'feed-a':s<2900?'feed-b':'feed-c'};
});
// Sign gantries over the lanes (piers at ±36, the beam 14 m up): every 380 m in zones A and B.
export const gantries=[260,640,1020,1400,1780,2160,2540,3020,3300].map(s=>({s,...feedPoint(s)}));
// The light-column piers that carry the road: twin columns just outside the deck edges (side ±37), from the city floor up
// to 3 m under the deck, every 160 m (colliders: one cylinder each).
export const piers=Array.from({length:Math.floor((routeEnd-80)/160)},(_,i)=>{const s=80+i*160;return [-37,37].map(side=>({s,side,...feedPoint(s,side)}));}).flat();
// The ring's six broadcast pylons (원안 '방송 링'): masts on the outer rim, 60 m tall, antenna crowns.
export const ringPylons=Array.from({length:6},(_,i)=>{const a=(i+.5)/6*Math.PI*2;
  return {i,x:ring.x+Math.sin(a)*(ring.outer-4),z:ring.z+Math.cos(a)*(ring.outer-4),bottom:ring.height,h:ring.height+60,r:3.2,a};});
// The supply pad before the ring (F-53 boss supply before 3호), on the road at s 3,520.
export const supplyPad={...feedPoint(3520,-14)};
// Checkpoint points (each drone's start: 원안 '드론마다 체크포인트').
export const checkpointsAt={
  b:{...feedPoint(1180,0),id:'feed-b-checkpoint'},
  golden2:{...feedPoint(1980,0),id:'feed-golden2-checkpoint'},
  c:{...feedPoint(2880,0),id:'feed-c-checkpoint'},
  supply:{...feedPoint(3520,-14)},
  ringResume:{...feedPoint(3770,0)},
};
// Where the three golden drones wait (원안 3: 1·2호 in Zone B, 3호 on the ring) and the stretch each may run.
export const goldenRuns=[
  {id:'feed-golden-1',n:1,spawn:1330,from:1260,to:2010,side:0,wake:230},
  {id:'feed-golden-2',n:2,spawn:2120,from:2030,to:2780,side:overpass.side,wake:230,overpass:true},
  {id:'feed-golden-3',n:3,ring:true,wake:330},
];
// No authored blocks: every collider comes from the drawn field (gantries 'arch', pylons and piers 'cyl').
export const blocks=[];
export const overhangs=[];
export const station=p=>feedStation(p.x,p.z).s;
