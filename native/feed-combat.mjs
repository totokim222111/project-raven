// S19 chapter 19 combat (원안 3, brief S19): the invulnerable Smile Mask, the golden like drones on the run, the like drone
// swarm, the notification badge relays and Qwen's Bao Bits.
//   스마일 가면 (P-05 (a)): invulnerable and not lockable (원안 '본체는 무시해'). It hangs ahead of the pilot over the road and
//     ① drops notification badge bombs (원안 580): a crimson strike ring where the pilot will be 1.25 s from now (clamped),
//     the existing boss warning, then the badge falls down a beam column and bursts (9 m);
//     ② fires the dopamine pulse (원안 '잠시 조준선을 화면 중앙으로 끌어당김', P-09 (a)): a 1.0 s tell, then for 3.0 s the
//     RETICLE is dragged toward the mask (up to 12°, eased in 0.4 s, out 0.5 s). The camera and the view stay the head's
//     and the pilot's (X-1); only where the rounds go and the lock ring on the glass move (rounds follow the dragged
//     reticle, soft or hard lock alike; the lock itself is kept).
//   황금 좋아요 드론 (원안 AP 8,500 / 9,800 / 12,400, ACS 1,500; the boss of the chapter by P-05 (a)): wait at their post, wake
//     when the pilot is near (the card), then run up the road ahead of the pilot (the chapter 5 Grok pursuit: their pace
//     follows the pilot's, they keep a lead that an assault boost closes), zigzagging behind the notification shield
//     (rounds do 35 %, 3호 25 %). Every 8.5 s Qwen's Bao Bits cut their road (원안 '퀜이 바오 비트로 경로를 차단하는 순간'):
//     the drone stops 3.6 s with its shield down (full damage, the opening). The spec-type arsenal (tier 0) fires back.
//   오염 확산 (정함, 원안 '오염 확산을 지연'): a drone left alive 95 s from its wake spreads the feed — the mission fails and
//     restarts at that drone's checkpoint (the existing objective line shows the share, the alert slot the last 20 s).
//   좋아요 드론 (원안 AP 1,100, ACS 250, +1,800 CR): swarms down the road at the pilot; within 26 m one arms (0.75 s, a pink-red
//     ring and the warning), dashes and bursts (300, 8 m). Qwen's Bao Bits shoot them first (원안 '절반 이상 자동 요격').
//   알림 배지 중계기 ×6: bell towers by the road; while one stands it relays three like drones every 11 s to a pilot within
//     340 m and fires slow badge rounds. Each one down pays the 원안 +8,000 (48,000 for six).
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {bearing,center,clamp,distance,horizontal,moveBody,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {defineWingman,wingAlive,wingState} from './wingmen.mjs';
import {feedPoint,feedStation,feedSurface,goldenRuns,heightAt,ink,overpass,overpassLift,overpassSide,relays,ring} from './feed-layout.mjs';
import {goldenCentre,goldenFrame,goldenModel,likeCentre,likeModel,maskCentre,maskFrame,maskSize,relayModel} from './feed-kit.mjs';

export const maskId='feed-smile-mask',qwenId='feed-qwen';
export const goldenIds=goldenRuns.map(g=>g.id);
export const relayIds=relays.map(r=>r.id);
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s19-t'+String(n).padStart(2,'0'));
const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 3 numbers where it has them; the relay rounds on chapter 13~17's scale (no number in 원안).
export const relayVolley=shot(110,84,420,40,{count:3,interval:.18,windup:.7});
export const feedEnemies={
  like:frame('drone','좋아요 드론',likeModel,1100,250,{center:likeCentre,radius:2,speed:30,cycle:9,range:30,volley:null,unarmed:true,flightRole:'interceptor'}),
  relay:frame('spam','알림 배지 중계기',relayModel,4200,99999,{center:3.6,radius:4.5,speed:0,cycle:3.2,range:140,volley:relayVolley,damage:110,flightRole:'fixed',altitude:0}),
  mask:maskFrame(),
  golden1:goldenFrame(1),golden2:goldenFrame(2),golden3:goldenFrame(3),
  // 원안 8장 퀜 · 청화 제국 Qwen3 (her chapter 8 frame, the ally numbers of chapter 10/17).
  qwen:frame('spam','퀜 · 청화 제국 Qwen3','rival-qwen',15200,1980,{center:5.1,radius:5.7,hullScale:2.19,speed:44,unarmed:true}),
};
// 원안 '드론 수당 최대 +80,000' is the bounty ceiling (registry); the like drone pays its 원안 +1,800.
export const feedBounties={like:1800,relay:0,mask:0,golden1:0,golden2:0,golden3:0,qwen:0};
export const maskRules={
  ahead:330,above:150,ringAbove:190,speed:70,descent:{from:430,rate:60},
  bomb:{name:'거대 알림 폭탄',lead:1.25,maxLead:42,radius:9,damage:580,impact:300,every:{a:7,b:4.6,c:4.2},first:3},
  pulse:{name:'도파민 유혹 펄스',tell:1,seconds:3,max:12*Math.PI/180,easeIn:.4,easeOut:.5,every:22,first:8},
  depart:{rate:46,gone:520,clear:3.5,fallback:14},
};
export const likeRules={wake:260,speed:30,arm:26,armSeconds:.75,dash:62,dashSeconds:.6,blast:8,damage:300,impact:260,hit:5};
export const relayRules={every:11,count:3,range:340,first:4};
export const goldenRules={lead:55,maxLead:150,speed:38,minSpeed:6,catchUp:1.6,zig:{amp:17,overpassAmp:7,rate:2.1},hover:[8,15],
  shield:{closed:.35,strong:.25},block:{first:6,every:8.5,seconds:3.6,reach:240},ringHover:12,
  // 원안 '오염 확산을 지연': each drone amplifies the polluted feed from its wake; left alive 95 s it spreads (mission failed,
  // the restart is that drone's checkpoint). The last 20 s are announced in the existing scan label and alert slot.
  spread:{seconds:95,warn:20}};
export const spreadLeft=(r,u)=>u?.golden?.since!=null?goldenRules.spread.seconds-(r.time-u.golden.since):null;
export const swarmRules={every:12,size:8,ahead:300,until:1200,first:6};

// --- the Smile Mask ---------------------------------------------------------------------------------------------------------
const maskEye=u=>({x:u.x,y:u.y+maskCentre,z:u.z});
export {maskEye};
function maskGoal(r){
  const a=r.actor,st=r.feedProgress??feedStation(a.x,a.z),s=r.feed;
  if(s.departing)return null;
  if(st.s>=3400||r.zones.has('feed-c')&&st.s>=3200){
    return {x:ring.x,z:ring.z,y:ring.height+maskRules.ringAbove};
  }
  const p=feedPoint(clamp(st.s+maskRules.ahead,0,3700),0);
  return {x:p.x,z:p.z,y:p.height+maskRules.above};
}
export function maskPilot(r,u,dt){
  const s=r.feed;
  if(!s){u.vx=u.vy=u.vz=0;return true;}
  u.untargetable=true;
  const x=u.x,y=u.y,z=u.z;
  // 3호 down (T-06 '웃음소리가 기괴하게 찢어짐'): it laughs (the rings spin, the smile widens); after the line it sinks under
  // the ring and away to the south desert (원안 '지하 사막으로 잠적').
  if(s.downAt!=null)u.maskLaugh=Math.min(1,(r.time-s.downAt)*.8);
  if(s.departing){
    if(r.time>=s.departing){
      u.y-=maskRules.depart.rate*dt;moveBody(u,0,maskRules.depart.rate*.6,dt,r.stage);
      if(u.y<ring.height-maskRules.depart.gone)u.departed=true;
    }
  }else{
    const g=maskGoal(r);
    if(u.maskDescending){
      // 강림: down out of the clouds onto its hover point (the card waits for the arrival).
      u.y=Math.max(g.y-maskCentre,u.y-maskRules.descent.rate*dt);
      if(u.y<=g.y-maskCentre+.5){u.maskDescending=false;r.emit('feedMaskArrive',{id:u.id,pos:maskEye(u)});}
    }
    const dx=g.x-u.x,dz=g.z-u.z,d=Math.hypot(dx,dz),pace=Math.min(maskRules.speed,d*1.2);
    if(d>.1){u.x+=dx/d*pace*dt;u.z+=dz/d*pace*dt;}
    if(!u.maskDescending)u.y+=clamp(g.y-maskCentre+Math.sin(r.time*.5)*4-u.y,-20*dt,20*dt);
  }
  u.yaw=bearing(u,r.actor);
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
  return true;
}
// ① the badge bombs: where the pilot will be (clamped), the existing warning, a ring on the spot.
export function predictPoint(r,lead=maskRules.bomb.lead){
  const a=r.actor,v=a.travelVelocity??{x:a.vx??0,y:a.vy??0,z:a.vz??0};
  let lx=v.x*lead,lz=v.z*lead,ly=(v.y??0)*lead*.5;
  const len=Math.hypot(lx,lz),max=maskRules.bomb.maxLead;
  if(len>max){lx*=max/len;lz*=max/len;}
  const x=a.x+lx,z=a.z+lz,y0=a.y+ly;
  const deck=feedSurface(x,z,y0+3);
  // On the deck: the strike sits on it; in the air: at the pilot's height (a sphere burst).
  const y=deck!=null&&y0-deck<6?deck:y0;
  return {x,y,z,grounded:deck!=null&&y0-deck<6};
}
export function beginBomb(r,u){
  const s=r.feed,t=r.time,c=maskRules.bomb;
  const point=predictPoint(r,c.lead);
  const bomb={id:'feed-bomb-'+(s.bombSerial=(s.bombSerial??0)+1),at:t,fire:t+c.lead,point,from:maskEye(u),fired:false,hit:false};
  (s.bombs??=[]).push(bomb);
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,bomb.fire);
  r.emit('warning',{id:maskId,kind:'mortar',name:c.name,pos:point,windup:c.lead,announcedDamage:c.damage});
  r.emit('feedBombMark',{id:bomb.id,pos:point,fire:bomb.fire,from:bomb.from});
  return bomb;
}
export function advanceBombs(r){
  const s=r.feed,a=r.actor,t=r.time,c=maskRules.bomb;
  if(!s?.bombs?.length)return;
  s.bombs=s.bombs.filter(k=>t-k.fire<1);
  for(const k of s.bombs){
    if(k.fired||t<k.fire)continue;
    k.fired=true;
    r.emit('feedBomb',{id:k.id,pos:k.point,from:k.from});
    r.emit('blast',{pos:{x:k.point.x,y:k.point.y+1,z:k.point.z},radius:c.radius,size:6,owner:'enemy'});
    const p=center(a),reach=c.radius+(a.radius??2)*.5;
    const dy=k.point.grounded?Math.max(0,a.y-k.point.y-12):Math.abs(p.y-k.point.y)-c.radius;
    if(a.hp>0&&horizontal(k.point,a)<=reach&&dy<=0){
      k.hit=true;s.bombHits=(s.bombHits??0)+1;
      const cast={received:0,at:k.fire,weapon:{kind:'mortar'}};
      r.hit(a,c.damage,c.impact,'enemy',p,1,'blast',{x:k.point.x,y:k.point.y+2,z:k.point.z},{bossAttack:cast},maskId);
    }
  }
}
// ② the dopamine pulse: the tell, then the reticle drag (an envelope 0..1 times the angle toward the mask).
export function beginPulse(r,u){
  const s=r.feed,t=r.time,c=maskRules.pulse;
  s.pulse={n:(s.pulses=(s.pulses??0)+1),at:t,fire:t+c.tell,until:t+c.tell+c.seconds};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,s.pulse.fire);
  r.emit('warning',{id:maskId,kind:'pulse',name:c.name,pos:maskEye(u),windup:c.tell,announcedDamage:0});
  r.emit('feedPulseTell',{id:maskId,pos:maskEye(u),fire:s.pulse.fire});
}
export function pullEnvelope(p,t){
  const c=maskRules.pulse;
  if(!p||t<p.fire||t>=p.until)return 0;
  const age=t-p.fire,left=p.until-t;
  return Math.min(1,age/c.easeIn,left/c.easeOut);
}
// The drag as yaw/pitch offsets from the view (the reticle moves; the view does not).
export function pullOffset(r){
  const s=r.feed,u=contact(r,maskId);
  const k=pullEnvelope(s?.pulse,r.time);
  if(!k||!alive(u))return null;
  const a=r.actor,v=r.view,eye={x:a.x,y:a.y+(r.frame.sightHeight??a.center),z:a.z},m=maskEye(u);
  const yaw=wrap(bearing(a,u)-v.yaw),pitch=Math.atan2(m.y-eye.y,horizontal(a,u))-v.pitch;
  const len=Math.hypot(yaw,pitch),max=maskRules.pulse.max*k;
  const f=len>max?max/len:1;
  return {yaw:yaw*f,pitch:pitch*f,k,angle:Math.min(len,max)};
}
export function advancePulse(r){
  const s=r.feed,t=r.time,p=s?.pulse;
  if(!p)return;
  if(!p.fired&&t>=p.fire){p.fired=true;r.emit('feedPulse',{id:maskId,pos:center(r.actor),n:p.n});}
  const off=pullOffset(r),fc=r.fireControl;
  // The lock ring on the glass is displaced the same way (the existing glass marker lag; the lock is kept).
  if(off&&fc){fc.lagYaw=off.yaw;fc.lagPitch=off.pitch;fc.lagAge=0;}
  if(off)s.pullPeak=Math.max(s.pullPeak??0,off.angle);
  if(t>=p.until+.2)s.pulse=null;
}
// The pilot's rounds follow the dragged reticle while it is pulled: the sight is the view plus the drag, and no lock
// solution steers the round (the lock stays; the camera is untouched).
export function wrapRelease(r){
  if(r.feedReleaseWrapped)return;
  r.feedReleaseWrapped=true;
  const release=r.releaseRound.bind(r);
  r.releaseRound=slot=>{
    const off=pullOffset(r);
    if(!off)return release(slot);
    const held=r.targetId,sight=r.fireSight;
    r.fireSight={yaw:wrap(r.view.yaw+off.yaw),pitch:clamp(r.view.pitch+off.pitch,-1.46,1.46)};
    r.targetId=null;
    try{const out=release(slot);r.feed.pulledShots=(r.feed.pulledShots??0)+1;return out;}
    finally{r.targetId=held;r.fireSight=sight;}
  };
}

// --- like drones -------------------------------------------------------------------------------------------------------------
export function likePilot(r,u,dt){
  const a=r.actor,t=r.time,s=r.feed;
  const st=feedStation(u.x,u.z),ps=r.feedProgress?.s??feedStation(a.x,a.z).s;
  if(!u.awake){
    if(Math.abs(st.s-ps)<likeRules.wake||u.hurt>0)u.awake=t;
    else{u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);return true;}
  }
  const p=center(a),o=center(u),d=distance(o,p);
  if(u.like?.state==='arm'){
    u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);
    if(t>=u.like.until){
      const dir=unit(p.x-o.x,p.y-o.y,p.z-o.z);
      u.like={state:'dash',until:t+likeRules.dashSeconds,dir};
      r.emit('enemyBoost',{id:u.id,pos:o,dx:dir.x,dz:dir.z});
    }
    return true;
  }
  if(u.like?.state==='dash'){
    const q=u.like.dir,sp=likeRules.dash;
    moveBody(u,q.x*sp,q.z*sp,dt,r.stage);u.y+=q.y*sp*dt;
    u.vx=q.x*sp;u.vy=q.y*sp;u.vz=q.z*sp;
    if(distance(center(u),center(a))<=likeRules.hit||t>=u.like.until)burstLike(r,u);
    return true;
  }
  if(d<=likeRules.arm&&r.visible(u,a)){
    u.like={state:'arm',until:t+likeRules.armSeconds,at:t};
    u.attackWarningUntil=t+likeRules.armSeconds+likeRules.dashSeconds;
    r.emit('feedLikeArm',{id:u.id,pos:o,seconds:likeRules.armSeconds});
    r.emit('incomingPing');
    return true;
  }
  // The swarm pours down the road at the pilot (a loose weave so a stream reads as a stream).
  const yaw=bearing(u,a),weave=Math.sin(t*2.3+(u.seed??0)*7)*.5;
  const sp=likeRules.speed*clamp(d/40,.6,1);
  moveBody(u,Math.sin(yaw+weave*.4)*sp,-Math.cos(yaw+weave*.4)*sp,dt,r.stage);
  u.y+=clamp(p.y-o.y+Math.sin(t*1.7+(u.seed??0))*2,-14*dt,14*dt);
  u.vx=Math.sin(yaw)*sp;u.vz=-Math.cos(yaw)*sp;u.vy=0;u.yaw=yaw;
  return true;
}
function burstLike(r,u){
  if(u.departed)return;
  const a=r.actor,o=center(u);
  u.departed=true;u.hp=0;
  r.emit('blast',{pos:o,radius:likeRules.blast,size:4,owner:'enemy'});
  r.emit('feedLikeBurst',{id:u.id,pos:o});
  if(a.hp>0&&distance(center(a),o)<=likeRules.blast+(a.radius??2)*.5){
    const cast={received:0,at:r.time,weapon:{kind:'proximity'}};
    r.hit(a,likeRules.damage,likeRules.impact,'enemy',center(a),undefined,'nova',o,{bossAttack:cast},u.id);
    r.feed.likeHits=(r.feed.likeHits??0)+1;
  }
}
export function likeGroup(r,key,s0,n,{side=0,spread=40,lift=6}={}){
  const f=r.feed;
  const units=[];
  for(let i=0;i<n;i++){
    const id='feed-like-'+(f.likeSerial=(f.likeSerial??0)+1);
    const p=feedPoint(s0+i*9,clamp(side+(i%2?-1:1)*(6+(i*7)%spread)*.5,-30,30));
    units.push({id,type:'like',x:p.x,z:p.z,y:p.height+lift+(i%3)*3,altitude:p.height+lift+(i%3)*3,home:{x:p.x,y:p.height+lift,z:p.z},dropped:true,groupIndex:i});
  }
  r.spawnFlight({id:'feed-likes-'+key,units});
  return units.map(u=>u.id);
}

// --- relays -------------------------------------------------------------------------------------------------------------------
export function relayPilot(r,u,dt){
  const a=r.actor,t=r.time,def=relays.find(d=>d.id===u.id);
  u.vx=u.vy=u.vz=0;
  if(def){u.x=def.x;u.z=def.z;u.y=def.y-3.6;}
  const ps=r.feedProgress?.s??feedStation(a.x,a.z).s;
  if(def&&Math.abs(def.s-ps)<relayRules.range&&!r.combatComplete&&!r.feed?.done){
    u.relayNext??=t+relayRules.first+(def.i%2)*3;
    if(t>=u.relayNext&&r.units.filter(v=>v.type==='like'&&alive(v)).length<18){
      u.relayNext=t+relayRules.every;
      likeGroup(r,'relay-'+def.i,def.s+8,relayRules.count,{side:clamp(def.side*.6,-26,26),spread:20,lift:18});
      r.emit('feedRelayCast',{id:u.id,pos:center(u)});
    }
  }
  u.yaw=bearing(u,a);
  updateVolley(r,u,dt,relayVolley);
  return true;
}

// --- golden like drones ---------------------------------------------------------------------------------------------------
export const goldenRun=u=>goldenRuns.find(g=>g.id===u.id);
export const goldenType=n=>'golden'+n;
export const isGolden=u=>/^golden\d$/.test(u?.type??'');
export const goldenBusy=u=>u?.golden?.state==='blocked';
// Where the drone sits: on the road frame (s, side) or on the ring (angle).
function placeGolden(r,u,g,s,side,hover){
  if(g.ring){
    const ang=u.golden.ang,rr=(ring.inner+ring.outer)/2;
    u.x=ring.x+Math.sin(ang)*rr;u.z=ring.z+Math.cos(ang)*rr;u.y=ring.height+goldenRules.ringHover+Math.sin(r.time*1.6)*2-goldenCentre;
    return;
  }
  const p=feedPoint(s,side),deck=g.overpass&&s>=overpass.from&&s<=overpass.to?p.height+overpassLift(s):p.height;
  u.x=p.x;u.z=p.z;u.y=deck+hover-goldenCentre;
}
export function goldenPilot(r,u,dt){
  const g=goldenRun(u),a=r.actor,t=r.time;
  if(!g){u.vx=u.vy=u.vz=0;return true;}
  const st=u.golden??={state:'wait',s:g.spawn??0,side:g.side??0,ang:Math.PI,phase:(g.n??1)*1.3,nextBlock:null,blocks:0};
  const x=u.x,y=u.y,z=u.z,ps=r.feedProgress?.s??feedStation(a.x,a.z).s;
  if(st.state==='wait'){
    // 3호 wakes as the pilot reaches the ring (on its deck or within the wake range of it).
    const onRing=Math.hypot(a.x-ring.x,a.z-ring.z)<ring.outer+12&&a.y>ring.height-30;
    const near=g.ring?onRing||horizontal(a,u)<g.wake:ps>st.s-g.wake||u.hurt>0;
    if(near){
      st.state='flee';st.since=t;st.nextBlock=t+goldenRules.block.first;
      r.emit('feedGoldenWake',{id:u.id,n:g.n,pos:center(u)});
    }
  }else if(st.state==='blocked'){
    if(t>=st.until){st.state='flee';st.nextBlock=t+goldenRules.block.every;r.emit('feedBlockEnd',{id:u.id,pos:center(u)});}
  }else{
    // Qwen cuts its road (her Bao Bits) every 8.5 s while she is with the pilot and in reach.
    const q=contact(r,qwenId);
    if(t>=st.nextBlock){
      if(wingAlive(q)&&wingState(r).joined&&distance(center(q),center(u))<goldenRules.block.reach){
        st.state='blocked';st.until=t+goldenRules.block.seconds;st.blocks++;
        r.feed.blocks=(r.feed.blocks??0)+1;
        openBoss(r,u,'block',goldenRules.block.seconds);
        r.emit('feedBlock',{id:u.id,by:qwenId,pos:center(u),from:center(q),seconds:goldenRules.block.seconds});
        r.emit('wingAbility',{id:qwenId,ability:'block',pos:center(q)});
      }else st.nextBlock=t+1;
    }
    if(st.state==='flee'){
      st.phase+=dt*goldenRules.zig.rate;
      if(g.ring){
        // 3호 circles the ring ahead of the pilot (the same lead along the arc).
        const rr=(ring.inner+ring.outer)/2,pa=Math.atan2(a.x-ring.x,a.z-ring.z);
        const gap=wrap(st.ang-pa)*rr,want=goldenRules.lead;
        const pv=a.travelVelocity??{x:a.vx??0,z:a.vz??0};
        const tang={x:Math.cos(pa),z:-Math.sin(pa)};
        const along=(pv.x*tang.x+pv.z*tang.z);
        const speed=clamp(along+goldenRules.catchUp*(want-Math.abs(gap)),0,goldenRules.speed);
        const dir=Math.sign(gap||1);
        st.ang=wrap(st.ang+dir*speed*dt/rr);
      }else{
        const pv=a.travelVelocity??{x:a.vx??0,z:a.vz??0},road=feedPoint(ps);
        const along=pv.x*Math.sin(road.yaw)-pv.z*Math.cos(road.yaw);
        const gap=st.s-ps;
        // Far ahead of a slow pilot it holds (it baits, it does not escape); close it runs (up to 38 m/s).
        let speed=clamp(along+goldenRules.catchUp*(goldenRules.lead-gap),0,goldenRules.speed);
        if(gap>goldenRules.maxLead)speed=0;
        st.s=Math.min(g.to,st.s+speed*dt);
        // 2호 runs the overpass (its centre line, a narrow weave), then off its end back over the road.
        const base=g.overpass?(st.s<=overpass.to?overpassSide(st.s):0):g.side;
        const amp=g.overpass&&st.s<overpass.to?goldenRules.zig.overpassAmp:goldenRules.zig.amp;
        st.side=base+amp*Math.sin(st.phase);
      }
    }
  }
  placeGolden(r,u,g,st.s,st.side,goldenRules.hover[0]+(goldenRules.hover[1]-goldenRules.hover[0])*(.5+.5*Math.sin(st.phase*.7)));
  u.yaw=bearing(u,a);
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
  u.travelVelocity={x:u.vx,y:u.vy,z:u.vz};
  u.feedShield=st.state!=='blocked';
  return true;
}
// The notification shield: rounds do 35 % (3호 25 %) outside the block; in the block the full damage.
export function goldenDamage(r,u,damage){
  const st=u.golden;
  if(!st||st.state==='wait')return damage*goldenRules.shield.closed;
  if(st.state==='blocked')return damage;
  return damage*(u.type==='golden3'?goldenRules.shield.strong:goldenRules.shield.closed);
}
// The shared arsenal fires only while the drone runs (not waiting, not cut off).
export const goldenFire=(r,u)=>u.golden?.state==='flee';

// --- Qwen (the chapter 10 wingman system, her chapter 8 frame) ------------------------------------------------------------
export const qwenFire={damage:1150,impact:300,speed:260,reach:190,cycle:.45,ink:ink.qwen,style:'pulse'};
// Her Bao Bits shoot the like drones first (원안 '자잘한 드론은 내 바오 비트가 막을 테니'): the one nearest the pilot.
export function qwenPick(r,def,u){
  const a=r.actor;
  const pool=r.units.filter(v=>v.type==='like'&&alive(v)&&!v.untargetable&&distance(center(v),center(u))<qwenFire.reach&&r.visible(u,v));
  pool.sort((p,q)=>distance(p,a)-distance(q,a));
  // No like drone in reach: she holds (false, not null: the wingman fallback would pick any hostile).
  return pool[0]??false;
}
export const qwenPost={...feedPoint(150,24)};
export const wingmen=[
  defineWingman({id:qwenId,type:'qwen',post:{x:qwenPost.x,z:qwenPost.z,height:qwenPost.height+10},slot:{side:26,up:9,back:-4},damageTaken:.3,
    fire:qwenFire,aggro:{range:90,share:.2},speed:62,abilities:[]}),
];
export const qwenShare=r=>{const u=contact(r,qwenId);return u&&!wingState(r).retreated.has(qwenId)&&!u.departing&&!u.departed?u.hp/u.maxHp:0;};
