// S20-A chapter 20 combat: C-03 무한 스크롤 리바이어던 (the head route, the three-cycle joint sniping raid, the warned
// burrow strikes, the feed lasers, the barrier and the 5 s core window), the like drones, the four allied wingmen
// (Grok aggro, Deepseek and Qwen barrier breakers, Gpi's orbital cut), the rail mounts and the dopamine vortex.
// Decisions: brief S20-A (AP·ACS recommended: C-03 120,000 / 6,000, the core charges 30 / 35 / 35 %; the strikes warn
// on the existing warning event, cue and direction arc; giant-parts conventions; wingmen.mjs; no new HUD element).
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {bearing,center,clamp,distance,horizontal,moveBody,terrainHeight,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {hurtBody} from './giant-parts.mjs';
import {aggroTarget,defineWingman,wingAlive,wingState} from './wingmen.mjs';
import {gpiModel} from './luna-kit.mjs';
import {breachPath,carrySide,divePath,flat,freshTrail,groundHeight,holes,hullOf,ink,leapPath,limits,mounts,pushHead,
  rimPath,risePath,socketWorld,spineAt,spineFrames,start,swimTo,unitOf,vortex,worm} from './worm-layout.mjs';

export const wormId='worm-c03',grokId='worm-grok',deepId='worm-deepseek',qwenId='worm-qwen',gpiId='worm-gpi';
export const barrierIds=['worm-barrier-1','worm-barrier-2','worm-barrier-3'],coreId='worm-core';
export const partIds=[...barrierIds,coreId];
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s20-t'+String(n).padStart(2,'0'));

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 '좋아요 드론': pink heart bolts in threes.
export const heartVolley=shot(58,66,136,20,{count:3,interval:.15,windup:.5});
const marker={unarmed:true,speed:0,altitude:0,volley:null,flightRole:'fixed'};
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.7,rotation:[]},{at:.35,rotation:[]}]};
// 원안 has no AP or ACS for C-03. Recommendation (brief S20-A): 120,000 AP (C-02's 94,000 x 1.28: the act-4 giant, the
// longest body), ACS 6,000. The three core charges are the 원안 hits: -30 %, -35 % and the last 35 % (so after the second
// hit the body is at 35 %, under half: T-08; one direct hit ends it). The three contamination barriers (원안 '3중 오염
// 방벽', Deepseek and Qwen break them): 16,000 / 18,000 / 20,000. Part AP follows the registry length like C-02's parts.
export const wormAp={body:120000,acs:6000,charges:[.30,.35,.35],barrier:[16000,18000,20000]};
export const floorOf=(u,cycle)=>Math.round(u.maxHp*(1-wormAp.charges.slice(0,cycle).reduce((a,b)=>a+b,0)));
export const wormEnemies={
  drone:frame('drone','좋아요 드론','field-16',1500,360,{center:1.6,radius:2.3,speed:20,cycle:2.3,range:40,volley:heartVolley,damage:58,
    manualPaint:0xff6fa8}),
  worm:frame('spam','C-03 무한 스크롤 리바이어던','worm-c03',wormAp.body,wormAp.acs,{fieldModel:true,giant:true,boss:emptyBoss,speed:0,
    staggerDuration:2.2,center:10,radius:10,markerColor:ink.pink,impactRecovery:320}),
  barrier:frame('spam','C-03 오염 방벽','observatory-relay',wormAp.barrier[0],99999,{...marker,center:1,radius:24,hullScale:.02}),
  core:frame('spam','C-03 스크롤 코어','observatory-relay',wormAp.body,99999,{...marker,center:1,radius:9,hullScale:.02}),
  // Allies (원안 4인): existing frames, faction 'ally' per spawn; Gpi wears the chapter 11 kit (P-18 (b)).
  grok:frame('spam','그록 · 리벨리온 X 4.20 헤비','rebellion',23000,2400,{center:4.2,radius:5.1,speed:50,unarmed:true}),
  deepseek:frame('spam','딥시크 · 청해 루미너스 R1','rival-deepseek',21000,2300,{center:6.3,radius:7.6,hullScale:1.51,speed:44,unarmed:true}),
  qwen:frame('spam','퀜 · 청화 제국 Qwen3.5','rival-qwen',18500,2050,{center:5.1,radius:5.7,hullScale:2.19,speed:46,unarmed:true}),
  gpi:frame('spam','지피 · 옴니 루나',gpiModel,24000,2600,{center:4.6,radius:4.4,hullScale:1.5,speed:48,unarmed:true}),
};
export const partNames={'worm-barrier-1':'C-03 1중 오염 방벽','worm-barrier-2':'C-03 2중 오염 방벽','worm-barrier-3':'C-03 3중 오염 방벽',
  'worm-core':'C-03 스크롤 코어'};
export const wormRules={
  // The burrow strikes (원안 '지중 돌출 경고 원'): the warning ring and the warning cue, then the burst. A body above
  // `height` over the sand clears it. Breach: the worm itself through the sand; spears: its claws from below.
  breach:{name:'지중 돌출',tell:1.6,radius:30,height:64,damage:2600,impact:640,speed:78},
  spears:{name:'굴착 발톱 돌출',tell:1.5,radius:24,height:44,damage:2000,impact:560},
  feed:{name:'무한 스크롤 피드 레이저',tell:.9,count:5,spread:.16,damage:300,impact:100,speed:150,reach:320},
  spit:{name:'좋아요 드론 사출',count:3,cap:7},
  // Head speeds (m/s): the rise, the dive, underground swimming, the rim run, the leap.
  speed:{rise:72,dive:58,swim:110,prowl:20,rim:62,leap:86,breach:78},
  rise:{1:{height:140,radius:46,theta:2.0},2:{height:196,radius:46,theta:2.05},3:{height:245,radius:45,theta:Math.PI}},
  gaps:{hold:3.6,rim:4.4,hang:3.8},
  // Gpi's orbital cut (원안 '궤도 수렴 레이저'): 1.8 s on the beam, then the core is open for 5 s (원안).
  // Cycle 1 voices it (원안 T-06 then T-07): the beam starts with T-07 and the core opens on its second page (3.2 s:
  // '궤도 링크 최대 출력—외피 절개!' then '레이븐, 지금이야—코어 정중앙에 꽂아!'); a held radio never stalls it past 8 s.
  cutSeconds:1.8,firstCut:3.2,cutFallback:8,coreSeconds:5,regen:.35,
  // Cycle 2: the rim run with Grok cut off by a drone ring (원안 '그록이 잠시 피격 위기'), at most 40 s.
  rim:{radius:575,laps:.6,trap:6,most:40},
  // Cycle 3: the dopamine vortex (원안 '전 전장 흡수') charges 42 s over the hanging worm; its burst catches a body within
  // 200 m of the centre below 160 m (the rail mounts stand just outside it). The pull drifts an unmounted body toward the centre (at most 5 m/s).
  vortex:{charge:42,warn:3,radius:200,height:160,damage:1700,impact:600,pull:5,reach:520,core:200},
  // The rail mounts (brief 4): board on the pad (stand on it), any trigger fires the rail along the sight or at the lock.
  rail:{damage:4100,impact:1400,reach:700,cycle:2.4,boarding:1.0,radius:8},
  hunt:{breaches:{2:2,3:1,miss:1}},
  drones:{every:20,count:3,cap:7,first:14},
  thirdShare:{barrier:1,core:0},
  grokFire:{damage:170,impact:60,speed:240,reach:150,cycle:.5,ink:ink.flame,style:'pulse'},
  deepFire:{damage:560,impact:160,speed:200,reach:180,cycle:1.5,ink:ink.azure,style:'pulse'},
  qwenFire:{damage:420,impact:120,speed:220,reach:170,cycle:1.1,ink:ink.violet,style:'beam'},
  gpiFire:{damage:300,impact:90,speed:240,reach:200,cycle:1.3,ink:ink.cyan,style:'beam'},
};
const R=wormRules;

// --- the worm state --------------------------------------------------------------------------------------------------
export function freshWorm(){
  // Asleep under the basin: the head 260 m north-west of the centre, heading east, the body trailing west underground.
  const head={x:-180,y:worm.depth,z:-190};
  const w={trail:freshTrail(head,{x:1,y:0,z:.2}),side:{x:0,y:0,z:1},legs:[],mode:'prowl',cycle:1,charged:[false,false,false],
    misses:0,firstTry:[true,true,true],strikes:[],strikeLog:[],warnLog:[],casts:0,turn:0,radioDone:0,heard:new Set(),
    vortex:null,rail:{on:null,readyAt:0,shots:0,hits:0,direct:0},drones:0,frames:[],hull:{capsules:[]},barrierBroken:[false,false,false]};
  prowl(w);
  refresh(w);
  return w;
}
export function refresh(w){carrySide(w);spineFrames(w,w.frames);hullOf(w.frames,w.hull);}
const headOf=w=>w.trail.pts[0];
function prowl(w){
  // A slow loop under the basin (the sand ripples over it on the field).
  const out=[],h=headOf(w),a0=Math.atan2(h.x,-h.z);
  for(let k=1;k<=180;k++){const t=a0+k*.035;out.push({x:Math.sin(t)*260,y:worm.depth,z:-Math.cos(t)*260});}
  w.legs=[{pts:out,speed:R.speed.prowl,loop:true}];w.mode='prowl';
}
// Head route legs: {pts, speed, onStart, onEnd} or {wait, onStart, onEnd}.
function runRoute(r,w,dt){
  let budget=dt;
  while(budget>1e-9&&w.legs.length){
    const leg=w.legs[0];
    if(!leg.started){leg.started=true;leg.i=0;leg.left=leg.wait;leg.onStart?.(r,w);}
    if(leg.wait!=null){
      if(leg.left>budget){leg.left-=budget;return;}
      budget-=leg.left;w.legs.shift();leg.onEnd?.(r,w);continue;
    }
    let dist=leg.speed*budget;
    while(dist>1e-9&&leg.i<leg.pts.length){
      const h=headOf(w),p=leg.pts[leg.i],seg=Math.hypot(p.x-h.x,p.y-h.y,p.z-h.z);
      if(seg<=dist){pushHead(w.trail,p);dist-=seg;leg.i++;}
      else{const t=dist/seg;pushHead(w.trail,{x:h.x+(p.x-h.x)*t,y:h.y+(p.y-h.y)*t,z:h.z+(p.z-h.z)*t});dist=0;}
    }
    if(leg.i<leg.pts.length)return;
    budget=dist/leg.speed;w.legs.shift();
    if(leg.loop){prowl(w);continue;}
    leg.onEnd?.(r,w);
  }
}
export const raidOn=r=>r.worm?.duelAt!=null;
export const phaseOf=r=>contact(r,wormId)?.raidPhase??1;
export const windowOpen=r=>r.worm?.mode==='window'&&r.worm.windowEnd>r.time;
export const coreLeft=r=>windowOpen(r)?Math.max(0,r.worm.windowEnd-r.time):null;
export const barrierOf=(r,cycle=r.worm?.cycle??1)=>contact(r,barrierIds[cycle-1]);

// --- strikes: warned, then resolved once ------------------------------------------------------------------------------
function tell(r,kind,name,windup,pos,damage,extra={}){
  const u=contact(r,wormId);
  if(u)u.attackWarningUntil=Math.max(u.attackWarningUntil??0,r.time+windup);
  r.emit('warning',{id:wormId,kind,name,pos,windup,phase:u?.raidPhase??1,announcedDamage:damage,...extra});
  r.emit('incomingPing');
}
const castBudget=(kind,at)=>({received:0,at,weapon:{kind}});
function allyUnits(r){return [grokId,deepId,qwenId,gpiId].map(id=>contact(r,id)).filter(wingAlive);}
function hurt(r,v,amount,impact,source,cast,action='smash'){
  if(v===r.actor)r.hit(v,amount,impact,'enemy',center(v),1,action,source,{bossAttack:cast},wormId);
  else if(wingAlive(v))r.hit(v,amount,impact,'enemy',center(v),1,action,source,null,wormId);
}
// Where the pilot will be when the strike lands (a short lead, inside the basin).
function strikePoint(r,lead){
  const a=r.actor,v=a.travelVelocity??{x:a.vx??0,z:a.vz??0};
  const x=clamp(a.x+(v.x??0)*lead,-limits.x+40,limits.x-40),z=clamp(a.z+(v.z??0)*lead,-limits.z+40,limits.z-40);
  return {x,z};
}
function planStrike(r,kind,p,extra={}){
  const w=r.worm,spec=R[kind],id=kind+'-'+(w.strikeLog.length+w.strikes.length+1);
  const s={id,kind,x:p.x,z:p.z,y:groundHeight(p.x,p.z),warnAt:r.time,at:r.time+spec.tell,radius:spec.radius,height:spec.height,
    damage:spec.damage,impact:spec.impact,hits:new Set(),cast:castBudget(kind,r.time+spec.tell),...extra};
  w.strikes.push(s);w.warnLog.push({id,kind,at:r.time,lands:s.at,x:s.x,z:s.z});
  tell(r,kind,spec.name,spec.tell,{x:p.x,y:s.y+2,z:p.z},spec.damage,{strike:id});
  r.emit('wormTell',{id,kind,pos:{x:p.x,y:s.y,z:p.z},at:s.at,radius:s.radius});
  return s;
}
function resolveStrikes(r){
  const w=r.worm;
  for(const s of w.strikes){
    if(s.done||r.time<s.at)continue;
    // A breach waits for the head to come through the sand (it rises right after the warning).
    if(s.kind==='breach'&&!s.forced){const h=headOf(w);if(h.y<s.y-2&&r.time<s.at+1.2)continue;}
    s.done=true;s.landed=r.time;
    const victims=[r.actor,...allyUnits(r)];
    for(const v of victims){
      if(!v||v.hp<=0||s.hits.has(v.id))continue;
      const d=Math.hypot(v.x-s.x,v.z-s.z),floor=groundHeight(v.x,v.z);
      if(d<=s.radius+(v.radius??2)*.5&&v.y<floor+s.height){s.hits.add(v.id);hurt(r,v,s.damage,s.impact,{x:s.x,y:s.y+2,z:s.z},s.cast);}
    }
    w.strikeLog.push({id:s.id,kind:s.kind,warnAt:s.warnAt,at:s.at,landed:s.landed,hit:s.hits.has('player')||s.hits.has(r.actor.id),
      warned:w.warnLog.some(e=>e.id===s.id&&s.landed-e.at>=R[s.kind].tell-1e-6)});
    r.emit('wormStrike',{id:s.id,kind:s.kind,pos:{x:s.x,y:s.y,z:s.z},radius:s.radius,hit:s.hits.size>0});
  }
  w.strikes=w.strikes.filter(s=>!s.done||r.time-s.landed<2.5);
}
// The feed lasers: a fan from the mouth at the pilot (or Grok, who draws it), warned.
function feedLaser(r,u,target){
  const w=r.worm,m=socketWorld(w.frames,'mouth'),spec=R.feed;
  if(!m)return false;
  const t=target??r.actor,aim=center(t);
  if(distance(m,aim)>spec.reach)return false;
  w.attack={kind:'feed',at:r.time+spec.tell,target:t.id,cast:castBudget('feed',r.time+spec.tell)};
  tell(r,'feed',spec.name,spec.tell,m,spec.damage*spec.count,{target:t.id});
  return true;
}
function fireFeed(r,u){
  const w=r.worm,a=w.attack,spec=R.feed,m=socketWorld(w.frames,'mouth');
  const t=a.target===r.actor.id||a.target==='player'?r.actor:contact(r,a.target)??r.actor,aim=center(t);
  const base=unitOf(aim.x-m.x,aim.y-m.y,aim.z-m.z);
  for(let i=0;i<spec.count;i++){
    const off=(i/(spec.count-1)-.5)*spec.spread,c=Math.cos(off),s=Math.sin(off);
    const dir=unitOf(base.x*c-base.z*s,base.y,base.x*s+base.z*c);
    const p=r.shot('enemy',m,dir,spec.speed,spec.damage,spec.impact,spec.reach,'enemy',t===r.actor?null:t.id,0,i*.02);
    Object.assign(p,{ownerId:wormId,bossRound:'barrage',bossAttack:a.cast,abyssTarget:t===r.actor?null:t});
  }
  r.emit('enemyFire',{id:wormId,pos:m,dir:base,action:'beam'});
  w.casts++;
}
function spitDrones(r){
  const w=r.worm,m=socketWorld(w.frames,'mouth'),live=liveDrones(r);
  const n=Math.min(R.spit.count,R.spit.cap-live);
  if(n<=0||!m)return false;
  spawnDrones(r,n,{x:m.x,y:Math.max(m.y,groundHeight(m.x,m.z)+12),z:m.z});
  return true;
}
export const droneIds=Array.from({length:120},(_,i)=>'worm-drone-'+(i+1));
const liveDrones=r=>r.units.filter(v=>v.id.startsWith('worm-drone-')&&alive(v)).length;
export function spawnDrones(r,n,at,extra={}){
  const w=r.worm,units=[];
  for(let i=0;i<n;i++){
    const id=droneIds[w.drones]??null;if(!id)break;w.drones++;
    const a=i/n*Math.PI*2,x=at.x+Math.cos(a)*12,z=at.z+Math.sin(a)*12,y=Math.max(at.y,groundHeight(x,z)+8);
    units.push({id,type:'drone',x,z,altitude:y,y,home:{x,y,z},dropped:true,groupIndex:i,...extra});
  }
  if(!units.length)return [];
  r.spawnFlight({id:'worm-drones',units});
  r.emit('wormDrones',{count:units.length,pos:at});
  return units;
}

// --- the cycle: rise -> hold (barrier) -> cut -> window -> dive -> (hunt / rim / leap) ---------------------------------
function nearestHole(p){return holes.reduce((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)<=Math.hypot(b.x-p.x,b.z-p.z)?a:b);}
const yawTo=(from,to)=>Math.atan2(to.x-from.x,-(to.z-from.z));
export function beginRise(r,hole,{first=false}={}){
  const w=r.worm,c=w.cycle,spec=R.rise[c===3?2:c],h=headOf(w);
  w.hole=hole.id;w.site={id:hole.id,x:hole.x,z:hole.z,free:Boolean(hole.free)};
  // Face the pilot (the core side toward the mounts and the centre).
  const yaw=yawTo(hole,{x:r.actor.x*.5+vortex.x*.5,z:r.actor.z*.5+vortex.z*.5});
  const {swim,up}=risePath(h,hole,spec.height,yaw,{radius:spec.radius,theta:spec.theta});
  w.mode='surface';
  w.legs=[{pts:swim,speed:R.speed.swim},
    {wait:R.breach.tell,onStart:(r2)=>{planStrike(r2,'breach',hole,{rise:true});}},
    {pts:up,speed:R.speed.rise,onStart:()=>{w.mode='rise';},onEnd:(r2)=>reared(r2,first)}];
}
function reared(r,first){
  const w=r.worm;
  w.mode='hold';w.holdAt=r.time;w.next=r.time+(first?4.2:2.2);
  const b=barrierOf(r);
  if(b){b.untargetable=false;b.radius=wormEnemies.barrier.radius;}
  // The card waits until the head is in the pilot's sight (or 6 s): '카드 시점·도착 보류' (18장).
  if(first)w.cardAt=r.time;
  r.emit('wormRear',{cycle:w.cycle,hole:w.hole,pos:socketWorld(w.frames,'head')});
}
function barrierBroken(r){
  const w=r.worm,c=w.cycle,b=barrierOf(r);
  if(w.barrierBroken[c-1])return;
  w.barrierBroken[c-1]=true;w.attack=null;
  if(b){b.untargetable=true;b.radius=.05;}
  const u=contact(r,wormId);
  r.emit('wormBarrierBroken',{id:b?.id,cycle:c,pos:socketWorld(w.frames,'barrier')});
  if(u){u.stagger=Math.max(u.stagger??0,1.2);openBoss(r,u,'acs',1.2);r.emit('stagger',{id:wormId,pos:center(u)});}
  w.mode='cut';w.brokeAt=r.time;w.cutAt=null;
  // Cycle 1 waits for the exchange (T-06, then T-07 starts the beam); later cycles cut at once.
  if(c===1&&!w.heard.has(7)){w.cutAt=null;if(!w.heard.has(6))say(r,6);}
  else startCut(r);
}
export function startCut(r){
  const w=r.worm;
  if(w.mode!=='cut'||w.cutAt!=null)return;
  w.cutAt=r.time;w.cutLength=w.cycle===1&&!w.cutOnce?R.firstCut:R.cutSeconds;w.cutOnce=true;w.coreTheta=coreFacing(r);
  // A held radio (the fallback cut) still gets Gpi's line: it starts the beam's second half when it plays.
  if(w.cycle===1&&!r.comms?.scheduled?.has('raven-s20-t07'))say(r,7);
  r.emit('wormCut',{cycle:w.cycle,at:r.time+w.cutLength,pos:socketWorld(w.frames,'core',w.coreTheta??0)});
}
// Gpi cuts the side of the core segment that faces the pilot (the window turns round the segment to it).
function coreFacing(r){
  const fr=r.worm.frames[1+worm.coreSeg],a=r.actor,dx=a.x-fr.c.x,dy=a.y+a.center-fr.c.y,dz=a.z-fr.c.z;
  const along=dx*fr.f.x+dy*fr.f.y+dz*fr.f.z,px=dx-fr.f.x*along,py=dy-fr.f.y*along,pz=dz-fr.f.z*along;
  return Math.atan2(px*fr.side.x+py*fr.side.y+pz*fr.side.z,px*fr.up.x+py*fr.up.y+pz*fr.up.z);
}
function openWindow(r){
  const w=r.worm;
  w.mode='window';w.windowAt=r.time;w.windowEnd=r.time+R.coreSeconds;w.windows=(w.windows??0)+1;
  r.emit('wormCore',{cycle:w.cycle,pos:socketWorld(w.frames,'core',w.coreTheta??0),until:w.windowEnd});
}
function closeWindow(r,hit){
  const w=r.worm,c=w.cycle,u=contact(r,wormId);
  w.windowEnd=r.time;w.lastWindow={cycle:c,hit,at:r.time};
  if(!hit){
    // A miss: the shell knits back (35 % of the barrier) and the worm dives; the cycle runs again.
    w.misses++;w.firstTry[c-1]=false;
    const b=barrierOf(r);
    if(b){b.hp=Math.max(1,Math.round(b.maxHp*R.regen));b.radius=wormEnemies.barrier.radius;b.untargetable=true;}
    w.barrierBroken[c-1]=false;
    r.emit('wormReseal',{cycle:c,pos:socketWorld(w.frames,'core',w.coreTheta??0)});
    if(c===3){w.mode='hang';w.next=r.time+2;const bb=barrierOf(r);if(bb)bb.untargetable=false;return;}
    dive(r,'miss');
    return;
  }
  w.charged[c-1]=true;
  r.emit('wormChargeBroken',{cycle:c,pos:socketWorld(w.frames,'core',w.coreTheta??0)});
  if(u&&u.hp>0){u.stagger=Math.max(u.stagger??0,2.2);openBoss(r,u,'acs',2.2);r.emit('stagger',{id:wormId,pos:center(u)});}
  if(c<3){
    // The next cycle: the boss phase (checkpoint step), T-08 on the second hit (the body under half).
    u.raidPhase=u.bossPhase=c+1;
    r.emit('bossPhase',{id:wormId,phase:c+1,pos:center(u),cause:'charge'});
    if(c===2)say(r,8);
    w.cycle=c+1;
    dive(r,'hit');
  }
}
function dive(r,why){
  const w=r.worm;
  w.mode='dive';w.attack=null;
  w.legs=[{wait:why==='hit'?1.6:.8},{pts:divePath(w.frames),speed:R.speed.dive,onEnd:(r2)=>afterDive(r2,why)}];
}
function afterDive(r,why){
  const w=r.worm,c=w.cycle;
  if(why==='miss'){hunt(r,R.hunt.breaches.miss,()=>beginRise(r,w.site??holes.find(h=>h.id===w.hole)??nearestHole(r.actor)));return;}
  if(c===2){hunt(r,R.hunt.breaches[2],()=>rimRun(r));return;}
  if(c===3){hunt(r,R.hunt.breaches[3],()=>leap(r));return;}
}
// Hunt: breaches at the pilot (the whole worm through the sand, warned), then `next`.
function hunt(r,count,next){
  const w=r.worm;w.mode='hunt';w.legs=[];
  const queue=n=>{
    if(n<=0){next();return;}
    // The strike point is taken when the worm is under the pilot's area (the approach swim ends there first).
    const h=headOf(w),near=strikePoint(r,0);
    const approach=swimTo(h,{x:near.x*.7+h.x*.3,z:near.z*.7+h.z*.3});
    w.legs.push({pts:approach,speed:R.speed.swim*1.4,onEnd:(r2)=>{
      const hh=headOf(w),p=strikePoint(r2,R.breach.tell+.7),{swim,up}=breachPath(hh,p,92,yawTo(hh,p));
      w.legs.unshift({pts:swim,speed:R.speed.swim*1.4},
        {wait:R.breach.tell,onStart:(r3)=>planStrike(r3,'breach',p)},
        {pts:up,speed:R.speed.breach,onStart:()=>{w.mode='breach';},onEnd:()=>{w.mode='hunt';queue(n-1);}});
    }});
  };
  queue(count);
}
function rimRun(r){
  const w=r.worm;
  w.mode='rim';w.rimAt=r.time;
  w.legs=[{pts:rimPath(headOf(w),R.rim.radius,R.rim.laps),speed:R.speed.rim,onEnd:(r2)=>rimDone(r2)}];
  // Grok cut off by a drone ring (원안 '그록이 잠시 피격 위기'): six drones round her.
  const g=contact(r,grokId);
  if(wingAlive(g)){
    w.trap={at:r.time,ids:spawnDrones(r,R.rim.trap,{x:g.x,y:g.y,z:g.z},{trap:true}).map(u=>u.id),point:{x:g.x,y:Math.max(30,g.y),z:g.z}};
    r.emit('wormTrap',{id:grokId,pos:center(g),count:w.trap.ids.length});
  }
}
const trapOpen=r=>{const t=r.worm?.trap;return Boolean(t&&!t.cleared&&t.ids.some(id=>alive(contact(r,id))));};
function rimDone(r){
  const w=r.worm;
  // The rise waits for Grok's ring to break, at most 40 s into the run (then she breaks out herself).
  if(trapOpen(r)&&r.time<w.rimAt+R.rim.most){w.legs=[{pts:rimPath(headOf(w),R.rim.radius,.25),speed:R.speed.rim,onEnd:(r2)=>rimDone(r2)}];return;}
  if(w.trap&&!w.trap.cleared){w.trap.cleared=r.time;w.trap.freed=!trapOpen(r);}
  const hole=holes.find(h=>h.id==='b');
  beginRise(r,hole);
}
function leap(r){
  const w=r.worm,h=headOf(w),spec=R.rise[3];
  const yaw=yawTo(vortex,r.actor);w.leapYaw=yaw;
  const {swim,up}=leapPath(h,vortex,spec.height,yaw,{radius:spec.radius,theta:spec.theta});
  w.mode='surface';
  w.legs=[{pts:swim,speed:R.speed.swim},
    {wait:R.breach.tell+.4,onStart:(r2)=>planStrike(r2,'breach',vortex,{radius:60,rise:true})},
    {pts:up,speed:R.speed.leap,onStart:(r2)=>{w.mode='leap';w.leapAt=r2.time;r2.emit('wormLeap',{pos:{x:vortex.x,y:0,z:vortex.z}});say(r2,9);},onEnd:(r2)=>hang(r2)}];
}
function hang(r){
  const w=r.worm;
  w.mode='hang';w.hangAt=r.time;w.next=r.time+2.5;
  const b=barrierOf(r);if(b){b.untargetable=false;b.radius=wormEnemies.barrier.radius;}
  w.vortex={chargeAt:r.time,at:r.time+R.vortex.charge,bursts:0,log:[]};
  placeFootholds(r);
  r.emit('wormHang',{pos:socketWorld(w.frames,'core',w.coreTheta??0)});
}
// Grok's Dodge mecha footholds (원안 T-09 '도지 메카로 발판'): four pods in a stair up to the hanging core.
// The stair climbs beside the arch (square to its plane, on the pilot's side), clear of the head hanging 90 m along it.
export function placeFootholds(r){
  const w=r.worm,core=socketWorld(w.frames,'body'),a=r.actor,h=flat(w.leapYaw??0);
  let side={x:-h.z,z:h.x};if(side.x*(a.x-core.x)+side.z*(a.z-core.z)<0)side={x:h.z,z:-h.x};
  const steps=[[150,70,24],[120,118,12],[92,166,22],[70,212,8]];
  r.stage.disks=steps.map(([out,height,lat],i)=>({id:'worm-dodge-'+i,x:core.x+side.x*out-h.x*lat,z:core.z+side.z*out-h.z*lat,
    radius:8,height,depth:2.2,dodge:true}));
  w.footholds=r.time;
  r.emit('wormFootholds',{count:r.stage.disks.length,pos:{x:core.x,y:core.y,z:core.z}});
}
function advanceVortex(r){
  const w=r.worm,v=w.vortex;
  if(!v||w.downAt!=null)return;
  if(!v.warned&&r.time>=v.at-R.vortex.warn){v.warned=true;tell(r,'vortex','도파민 소용돌이 폭발',R.vortex.warn,{x:vortex.x,y:4,z:vortex.z},R.vortex.damage);}
  if(r.time<v.at)return;
  const a=r.actor,d=Math.hypot(a.x-vortex.x,a.z-vortex.z),caught=d<=R.vortex.radius&&a.y<R.vortex.height;
  if(caught)r.hit(a,R.vortex.damage,R.vortex.impact,'enemy',center(a),1,'blast',{x:vortex.x,y:2,z:vortex.z},{bossAttack:castBudget('vortex',r.time)},wormId);
  v.log.push({at:r.time,caught});v.bursts++;
  r.emit('wormVortexBurst',{pos:{x:vortex.x,y:2,z:vortex.z},caught});
  v.at=r.time+R.vortex.charge;v.warned=false;
}
// The pull (beforeMove shove): toward the centre, strongest inside 200 m, none past 520 m; mounted or footholds hold.
export function vortexPull(r){
  const w=r.worm,a=r.actor;
  if(!w?.vortex||w.downAt!=null||w.rail.on||r.combatComplete)return null;
  if(a.grounded&&(r.stage.disks??[]).some(d=>Math.hypot(a.x-d.x,a.z-d.z)<d.radius&&Math.abs(a.y-d.height)<.6))return null;
  const dx=vortex.x-a.x,dz=vortex.z-a.z,d=Math.hypot(dx,dz);
  if(d<6||d>R.vortex.reach)return null;
  const k=R.vortex.pull*clamp((R.vortex.reach-d)/(R.vortex.reach-R.vortex.core),0,1);
  return {x:dx/d*k,z:dz/d*k};
}

// F-53: a cycle checkpoint starts the cycle again from under the sand (cycle 2: the breaches and the rim run; cycle 3:
// the breach and the leap). The barriers of the cycles still ahead stay whole.
export function restartCycle(r){
  const w=r.worm;
  w.legs=[];w.attack=null;w.strikes=[];w.vortex=null;w.barrierBroken=[false,false,false];w.mode='dive';r.stage.disks=[];
  for(const id of barrierIds){const v=contact(r,id);if(v&&v.hp>0){v.untargetable=true;v.radius=.05;}}
  w.pendingRestart=w.cycle;
}
function startPending(r){
  const w=r.worm,c=w.pendingRestart;w.pendingRestart=null;
  if(c===2)hunt(r,R.hunt.breaches[2],()=>rimRun(r));
  else if(c===3)hunt(r,R.hunt.breaches[3],()=>leap(r));
  else beginRise(r,nearestHole(r.actor));
}
// The held B3 card goes up once the rearing head is within 35 degrees of the sight (6 s at most), with T-05.
function releaseCard(r,u){
  const w=r.worm,a=r.actor,head=socketWorld(w.frames,'head');
  const yaw=r.view?.yaw??a.yaw,pitch=r.view?.pitch??0,d={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
  const to=unitOf(head.x-a.x,head.y-(a.y+a.center),head.z-a.z),seen=to.x*d.x+to.y*d.y+to.z*d.z>=Math.cos(35*Math.PI/180);
  if(!seen&&r.time<w.cardAt+6)return;
  w.cardDone=r.time;w.cardSeen=seen;
  if(u?.intro?.held)r.releaseIntro(u);
  r.emit('wormCard',{pos:head,seen});
  say(r,5);
}
// --- the brain ---------------------------------------------------------------------------------------------------------
export function advanceWorm(r,dt){
  const w=r.worm;
  if(!w)return;
  if(w.downAt!=null){collapse(r,dt);return;}
  if(w.pendingRestart&&contact(r,wormId)&&r.time>=(r.resumeHoldUntil??0))startPending(r);
  const u=contact(r,wormId);
  if(w.cardAt!=null&&!w.cardDone)releaseCard(r,u);
  // Hold the head still while staggered (the trail does not move; the body holds its pose).
  if(!(u?.stagger>0&&(w.mode==='hold'||w.mode==='hang')))runRoute(r,w,dt);
  refresh(w);
  resolveStrikes(r);
  if(!u||!alive(u))return;
  const b=barrierOf(r);
  if((w.mode==='hold'||w.mode==='hang')&&b&&b.hp<=1&&!w.barrierBroken[w.cycle-1])barrierBroken(r);
  if(w.mode==='cut'&&w.cutAt==null&&r.time>=w.brokeAt+R.cutFallback)startCut(r);
  if(w.mode==='cut'&&w.cutAt!=null&&r.time>=w.cutAt+w.cutLength)openWindow(r);
  if(w.mode==='window'){
    if(u.hp<=floorOf(u,w.cycle))closeWindow(r,true);
    else if(r.time>=w.windowEnd)closeWindow(r,false);
  }
  if(w.mode==='hang')advanceVortex(r);
  attack(r,u);
}
function attack(r,u){
  const w=r.worm,t=r.time;
  if(w.duelAt==null||u.stagger>0||r.time<(r.resumeHoldUntil??0))return;
  if(w.attack){
    if(w.attack.kind==='feed'&&t>=w.attack.at){fireFeed(r,u);w.attack=null;}
    return;
  }
  const holding=w.mode==='hold'||w.mode==='hang',rim=w.mode==='rim';
  if(!holding&&!rim)return;
  if(t<(w.next??0))return;
  const turn=w.turn=(w.turn??0)+1,g=contact(r,grokId);
  const seq=rim?['spears','feed','spears','feed']:w.mode==='hang'?['feed','spears','feed','spears','spit']:['spears','feed','spears','feed','spit'];
  const kind=seq[turn%seq.length];
  let done=false;
  if(kind==='spears'){planStrike(r,'spears',strikePoint(r,.9));done=true;}
  else if(kind==='feed'){
    // Grok draws every other fan while she flies the lure (원안 '그록이 어그로').
    const lure=wingAlive(g)&&!trapOpen(r)&&turn%4===1&&w.mode==='hold';
    done=feedLaser(r,u,lure?g:r.actor);
  }else done=spitDrones(r);
  w.next=t+R.gaps[holding?(w.mode==='hang'?'hang':'hold'):'rim']+(done?0:-2.5);
}
// After C-03 falls: the nodes drop and settle on the sand (the field draws the fall; the hull is gone).
function collapse(r,dt){
  const w=r.worm,f=w.fall??={v:0,t:0};
  f.t+=dt;f.v+=24*dt;
  for(const p of w.trail.pts){const floor=groundHeight(p.x,p.z)+6;if(p.y>floor)p.y=Math.max(floor,p.y-f.v*dt*(1+Math.max(0,p.y)/300));}
  refresh(w);w.hull.capsules.length=0;
}

// --- unit placement ----------------------------------------------------------------------------------------------------
export function placeWorm(r){
  const w=r.worm,u=contact(r,wormId);
  if(!u||!w)return;
  const body=socketWorld(w.frames,'body'),core=socketWorld(w.frames,'core',w.coreTheta??0);
  u.x=body.x;u.z=body.z;u.y=body.y-u.spec.center;u.vx=u.vy=u.vz=0;u.travelVelocity??={x:0,y:0,z:0};
  u.untargetable=!raidOn(r)||w.downAt!=null;
  for(const id of partIds){
    const v=contact(r,id);
    if(!v||v.departed)continue;
    if(u.hp<=0||u.departed||w.downAt!=null){if(v.hp>0){v.hp=0;v.departed=true;}continue;}
    v.vx=v.vy=v.vz=0;v.travelVelocity??={x:0,y:0,z:0};
    if(id===coreId){
      v.maxHp=u.maxHp+1;v.hp=u.hp+1;
      const open=windowOpen(r);v.untargetable=!open;
      const p=open?core:body;v.x=p.x;v.z=p.z;v.y=p.y-v.center;
    }else{
      const k=barrierIds.indexOf(id)+1,current=k===w.cycle&&(w.mode==='hold'||w.mode==='hang')&&!w.barrierBroken[k-1];
      v.untargetable=!current;if(!current)v.radius=.05;else v.radius=wormEnemies.barrier.radius;
      v.x=body.x;v.z=body.z;v.y=body.y-v.center;
    }
  }
}
// Barrier AP follows the body's registry length (bossBalance): 16,000 / 18,000 / 20,000 x length.
export function fitParts(r){
  const u=contact(r,wormId);
  if(!u)return;
  const k=u.maxHp/wormAp.body;
  barrierIds.forEach((id,i)=>{
    const v=contact(r,id);
    if(!v||v.giantScale===k)return;
    const max=Math.round(wormAp.barrier[i]*k),ratio=v.maxHp>0?v.hp/v.maxHp:1;
    v.maxHp=max;v.hp=Math.max(1,Math.round(ratio*max));v.giantScale=k;
  });
}

// --- damage: the barrier takes the pilot and the breakers; the core takes the pilot's hits in the window only --------
// A direct hit (원안 '코어에 직격'): the rail mount, a sniper or rail weapon (needle / linear), or any charged shot. It
// takes the rest of the cycle's charge at once; other hits count toward it as they land (capped at the charge).
export function directHit(r,ctx){
  if(ctx?.swing?.rail)return true;
  const slot=ctx?.swing?.slot,w=r.frame?.weapons?.[slot];
  if(!w?.part)return false;
  return ['needle','linear'].includes(w.part.kind)||Boolean(r.mounts?.[slot]?.charged);
}

// --- field craft: the drones -----------------------------------------------------------------------------------------
function orbitAlly(r,u,ally,dt){
  const t=r.time,a=center(ally),side=Math.sin(t*.8+u.seed)>0?1:-1,yaw=bearing(ally,u);
  const goal={x:ally.x+Math.sin(yaw+side*.6)*26,z:ally.z-Math.cos(yaw+side*.6)*26,y:a.y+Math.sin(t*.9+u.seed)*4};
  const d=unit(goal.x-u.x,0,goal.z-u.z),pace=Math.min(u.spec.speed,Math.hypot(goal.x-u.x,goal.z-u.z)*1.5);
  moveBody(u,d.x*pace,d.z*pace,dt,r.stage);
  u.y=clamp(u.y+clamp(goal.y-u.y,-8*dt,8*dt),terrainHeight(u,r.stage)+1,r.stage.limits.ceiling-4);
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,ally)-u.yaw),-3*dt,3*dt));
  u.cool-=dt;
  if(u.cool>0||distance(center(u),a)>heartVolley.reach||!r.visible(u,ally))return;
  u.cool=u.spec.cycle;
  for(let i=0;i<heartVolley.count;i++){
    const o=center(u),dir=unit(a.x-o.x,a.y-o.y,a.z-o.z);
    const p=r.shot('enemy',o,dir,heartVolley.speed,heartVolley.damage,heartVolley.impact,heartVolley.reach,'enemy',ally.id,0,i*.03);
    Object.assign(p,{ownerId:u.id,abyssTarget:ally});
  }
  r.emit('enemyFire',{id:u.id,pos:center(u),dir:unit(a.x-u.x,a.y-u.y,a.z-u.z),action:'rapid',target:ally.id});
}
export function dronePilot(r,u,dt,wings){
  if(!u.awake){
    const near=horizontal(u,r.actor)<(u.wakeRange??300)||u.hurt>0||u.dropped;
    if(!near){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,r.actor);u.y=(u.home?.y??u.y)+Math.sin(r.time*1.3+u.seed)*.6;return;}
    u.awake=r.time;
  }
  // The trap ring stays on Grok until it is broken.
  const g=contact(r,grokId);
  if(u.trap&&wingAlive(g)){orbitAlly(r,u,g,dt);return;}
  const ally=aggroTarget(r,wings,u);
  if(ally){orbitAlly(r,u,ally,dt);return;}
  flyEnemy(r,u,dt);updateVolley(r,u,dt,heartVolley);
}
export function launchDrones(r){
  const w=r.worm,u=contact(r,wormId);
  if(!raidOn(r)||!alive(u)||w.downAt!=null)return;
  w.droneAt??=w.duelAt+R.drones.first;
  if(r.time<w.droneAt)return;
  w.droneAt=r.time+R.drones.every;
  const n=Math.min(R.drones.count,R.drones.cap-liveDrones(r));
  if(n<=0)return;
  const hole=nearestHole({x:r.actor.x,z:r.actor.z});
  spawnDrones(r,n,{x:hole.x,y:groundHeight(hole.x,hole.z)+14,z:hole.z});
}

// --- rail mounts (brief 4: the turret system reused: board by standing on the pad, any trigger fires) -----------------
export function mountUnder(r){
  const a=r.actor;
  if(!a.grounded)return null;
  for(const m of mounts){if(Math.hypot(a.x-m.x,a.z-m.z)<=R.rail.radius&&Math.abs(a.y-m.top)<.8)return m;}
  return null;
}
export function railInput(r,i){
  const w=r.worm;
  if(!w||r.combatComplete)return;
  const m=mountUnder(r),rail=w.rail;
  if(!m){if(rail.on){r.emit('wormRailOff',{id:rail.on});rail.on=null;}return;}
  if(rail.on!==m.id){rail.on=m.id;rail.boardedAt=r.time;rail.readyAt=Math.max(rail.readyAt,r.time+R.rail.boarding);r.emit('wormRailOn',{id:m.id,pos:{x:m.x,y:m.top,z:m.z}});}
  const pressed=i.fire.some(Boolean);
  // The frame's own weapons stay quiet while it works the mount.
  i.fire=i.fire.map(()=>false);
  if(pressed&&r.time>=rail.readyAt)fireRail(r,m);
}
export function railAim(r,m){
  const origin={x:m.x,y:m.top+5.6,z:m.z},a=r.actor,t=r.target;
  if(t&&t.hp>0&&!t.untargetable&&r.visible(a,t))return {origin,aim:center(t)};
  const yaw=r.fireSight?.yaw??r.view.yaw,pitch=r.fireSight?.pitch??r.view.pitch;
  const eye={x:a.x,y:a.y+(r.frame.sightHeight??a.center),z:a.z};
  const d={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
  // The mount's sight assist: the open core, else the live barrier, inside 8 degrees of the sight is taken (beyond the
  // 350 m lock: the rail reaches 700 m).
  for(const id of [coreId,...barrierIds]){
    const v=contact(r,id);if(!v||v.untargetable||v.hp<=1)continue;
    const c=center(v),to=unitOf(c.x-eye.x,c.y-eye.y,c.z-eye.z);
    if(to.x*d.x+to.y*d.y+to.z*d.z>=Math.cos(8*Math.PI/180))return {origin,aim:c};
  }
  return {origin,aim:{x:eye.x+d.x*R.rail.reach,y:eye.y+d.y*R.rail.reach,z:eye.z+d.z*R.rail.reach}};
}
export function fireRail(r,m){
  const w=r.worm,{origin,aim}=railAim(r,m),d=unitOf(aim.x-origin.x,aim.y-origin.y,aim.z-origin.z);
  const end={x:origin.x+d.x*R.rail.reach,y:origin.y+d.y*R.rail.reach,z:origin.z+d.z*R.rail.reach};
  // The slug passes through up to four craft (drones in the line do not stop it); the drawn worm body, the dunes and the
  // rock stop it.
  let bodies=r.units.filter(v=>v.faction!=='ally'),h=null;const hits=[];
  for(let n=0;n<4;n++){h=r.trace(origin,end,bodies,.9,'player');if(!h.body)break;hits.push(h);bodies=bodies.filter(b=>b!==h.body);}
  w.rail.readyAt=r.time+R.rail.cycle;w.rail.shots++;w.rail.aim={yaw:Math.atan2(d.x,-d.z),pitch:Math.asin(clamp(d.y,-1,1)),at:r.time};
  r.emit('beam',{pos:origin,end:h.pos,diameter:1.8,contact:h.contact||hits.length>0,heavy:true,action:'rail'});
  r.emit('enemyFire',{id:m.id,pos:origin,dir:d,action:'rail',ally:true});
  for(const x of hits)if(x.body.hp>0)r.hit(x.body,R.rail.damage,R.rail.impact,'player',x.pos,1.52,'rail',origin,{slot:0,rail:true});
  if(hits.length)w.rail.hits++;
  r.emit('wormRail',{id:m.id,pos:origin,end:h.pos,hit:hits.map(x=>x.body.id).find(id=>partIds.includes(id))??hits[0]?.body.id??null});
  return h;
}

// --- wingmen ------------------------------------------------------------------------------------------------------------
const lurePoint=r=>{
  const w=r.worm;if(!w||!['rise','hold','surface'].includes(w.mode))return null;
  const head=socketWorld(w.frames,'head'),f=w.frames[0].f,t=r.time;
  const fx=unitOf(f.x,0,f.z),side={x:-fx.z,z:fx.x},swing=Math.sin(t*.9)*46;
  return {x:head.x+fx.x*80+side.x*swing,y:clamp(head.y-14+Math.sin(t*1.7)*8,24,limits.ceiling-20),z:head.z+fx.z*80+side.z*swing};
};
function grokHold(r){
  const w=r.worm;
  if(!w||w.downAt!=null)return null;
  if(trapOpen(r))return w.trap.point;
  if(w.mode==='hang'){const c=socketWorld(w.frames,'core',w.coreTheta??0);return {x:c.x-60,y:clamp(c.y-30,30,limits.ceiling-20),z:c.z+40};}
  return lurePoint(r);
}
const flank=(r,side)=>{
  const w=r.worm;if(!w||w.downAt!=null||!['hold','cut','window','hang','rise'].includes(w.mode))return null;
  const b=socketWorld(w.frames,'barrier'),toPilot=unitOf(r.actor.x-b.x,0,r.actor.z-b.z),lat={x:-toPilot.z*side,z:toPilot.x*side};
  return {x:b.x+toPilot.x*70+lat.x*110,y:clamp(b.y+8,20,limits.ceiling-20),z:b.z+toPilot.z*70+lat.z*110};
};
function gpiHold(r){
  const w=r.worm;
  if(!w||w.downAt!=null||w.duelAt==null)return null;
  const c=socketWorld(w.frames,'core',w.coreTheta??0);
  return {x:c.x+30,y:clamp(c.y+150,60,limits.ceiling-6),z:c.z-30};
}
function pickFor(r,def,u){
  const w=r.worm,boss=contact(r,wormId),raid=alive(boss)&&w?.duelAt!=null;
  if(raid&&w.downAt==null){
    const b=barrierOf(r);
    const breaker=def.id===deepId||def.id===qwenId||w.mode==='hang'&&def.id===grokId;
    if(breaker&&b&&!b.untargetable&&b.hp>1)return b;
  }
  if(trapOpen(r)&&def.id!==grokId){const d=r.units.filter(v=>v.trap&&alive(v)).sort((a,b)=>horizontal(a,u)-horizontal(b,u))[0];if(d)return d;}
  const reach=def.fire.reach;
  return r.units.filter(v=>v.type==='drone'&&alive(v)&&distance(center(v),center(u))<reach&&r.visible(u,v))
    .sort((a,b)=>horizontal(a,r.actor)-horizontal(b,r.actor))[0]??null;
}
export const wingPick=(r,def,u)=>pickFor(r,def,u);
export const grokPost={x:-46,z:start.z+10,height:14},deepPost={x:-80,z:start.z+30,height:16},qwenPost={x:80,z:start.z+30,height:16},
  gpiPost={x:30,z:start.z+40,height:60};
export const wingmen=[
  defineWingman({id:grokId,type:'grok',post:grokPost,slot:{side:-36,up:10,back:-8},damageTaken:.55,fire:R.grokFire,speed:56,
    aggro:{range:90,share:.35},hold:r=>grokHold(r),abilities:[]}),
  defineWingman({id:deepId,type:'deepseek',post:deepPost,slot:{side:-48,up:14,back:10},damageTaken:.45,fire:R.deepFire,speed:46,
    aggro:{range:70,share:.15},hold:r=>flank(r,-1),abilities:[]}),
  defineWingman({id:qwenId,type:'qwen',post:qwenPost,slot:{side:46,up:12,back:8},damageTaken:.45,fire:R.qwenFire,speed:50,
    aggro:{range:70,share:.15},hold:r=>flank(r,1),abilities:[]}),
  defineWingman({id:gpiId,type:'gpi',post:gpiPost,slot:{side:20,up:60,back:20},damageTaken:.35,fire:R.gpiFire,speed:52,
    aggro:{range:60,share:.1},hold:r=>gpiHold(r),abilities:[]}),
];
export const wormBounties={drone:2500,worm:0,barrier:0,core:0,grok:0,deepseek:0,qwen:0,gpi:0,...Object.fromEntries(partIds.map(id=>[id,0]))};
export {wingState,trapOpen};
