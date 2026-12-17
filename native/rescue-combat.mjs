// S17 chapter 17 combat: the METR purge waves against the glass sanctuary, Sonnet's allied frame, the dome's durability and
// the METR PURGE-07 fight (원안 3, brief S17 3·4).
//   Dome durability (brief: 원안에 실패 조건이 없어 정함): 100 % at the start; dome-role drones shoot at the glass, the
//   bombers drop on it, an unbroken deletion beam burns it (20 %). At 0 the mission fails and restarts at that wave's
//   checkpoint. Shown in the existing objective line; no new HUD element.
//   Sonnet (brief): the chapter 10 wingman system with her chapter 3 frame. At 1 AP she withdraws (not a failure); the
//   rescue bonus (원안 'AP 60% 이상 유지 +45,000') is lost.
//   PURGE-07: 5 s charge aimed at the dome -> the pilot breaks it by standing on the beam line (the beam segment against the
//   pilot's frame: the pilot takes the 원안 1,600, the dome 0) -> 4 s overheat, the damage window (outside it the hull
//   takes 34 %). An unbroken beam burns the dome and the enforcer cools 2.4 s. The charge uses the existing turret warning
//   (an announced sniper-class shot: the canopy and edge blink, the aim and lock tones, the boss warning line) and the
//   field draws the beam line and the dome strike ring. Phase 2 adds the 360° deletion pulse ring (380, a 1.0 s tell),
//   phase 3 a second ring and a new station after every overheat; it calls four purge drones back every 45 s.
//   S17-D: the 원안's second way — an EMP-01 hit (part `emp`) while it charges breaks the charge into the same 4 s overheat
//   (empBreak); EMP-01's 3 s METR stop between charges holds the enforcer's clock (advancePurge).
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {advanceAnnouncement,announceShot,endAnnouncement} from '../engine/announced-shots.mjs';
import {bearing,center,clamp,distance,horizontal,moveBody,terrainHeight,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {aggroTarget,defineWingman,supportShot,wingAlive,wingState} from './wingmen.mjs';
import {killswitchEliteModel,muzzleOf,purgeBomberModel,purgeCentre,purgeDroneModel,purgeFrame,purgeRadius,purgeRules} from './purge-kit.mjs';
import {dome,domeAim,capHeight,ink,limits,sonnetPost,stations} from './rescue-layout.mjs';

export const purgeId='rescue-purge-07',sonnetId='rescue-sonnet';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s17-t'+String(n).padStart(2,'0'));
const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 2.1 has no numbers for the purge drones, bombers and elites: chapter 13~15's scale.
export const droneVolley=shot(90,96,300,30,{count:2,interval:.16,windup:.55});
export const eliteVolley=shot(170,120,320,70,{count:3,interval:.14,windup:.62});
export const rescueEnemies={
  drone:frame('drone','METR 삭제 드론',purgeDroneModel,1250,320,{center:1.8,radius:2.4,speed:22,cycle:2.3,range:46,volley:droneVolley,damage:90,flightRole:'interceptor'}),
  bomber:frame('drone','강제 종료 폭격기',purgeBomberModel,4200,900,{center:2.6,radius:5.2,speed:17,cycle:9,range:60,volley:null,damage:0,unarmed:true,flightRole:'heavy'}),
  elite:frame('spam','킬스위치 정예기',killswitchEliteModel,5200,1300,{center:4,radius:4.2,speed:30,cycle:2.5,range:62,volley:eliteVolley,damage:170}),
  purge:purgeFrame(),
  // 원안 3장 소네트 · 아티팩트 비바체 4.5 (her chapter 3 frame, the chapter 10 ally numbers).
  sonnet:frame('spam','소네트 · 아티팩트 비바체 4.5','vivace',14000,1620,{center:4.5,radius:4.1,speed:40,unarmed:true}),
};
// 원안 '삭제 드론 격파 수당 최대 +60,000' is the ceiling (registry).
export const rescueBounties={drone:2000,bomber:3000,elite:4000,purge:0,sonnet:0};
export const domeRules={start:100,droneVolley:.16,bomb:3.0,beam:purgeRules.beam.dome,keep:75,restartFloor:40};
export const sonnetRules={start:.9,keep:.6};
export const bomberRules={altitude:92,drop:30,every:16,fall:1.5,radius:16,loop:250};

// --- the dome ---------------------------------------------------------------------------------------------------------
export function hurtDome(r,amount,pos,cause){
  const s=r.rescue;
  if(!s||s.dome<=0||r.combatComplete)return;
  s.dome=Math.max(0,s.dome-amount);(s.domeLoss??={})[cause]=(s.domeLoss[cause]??0)+amount;
  r.emit('rescueDomeHit',{pos,amount,cause,dome:s.dome});
}
// A point on the main dome's glass facing `from` (a little jitter so the drones' fire spreads over the panes).
export function glassPoint(from,jitter=0){
  const p=domeAim(from);
  if(!jitter)return p;
  const x=p.x+jitter*(Math.sin(from.x*3.1+from.z)*.5),z=p.z+jitter*(Math.cos(from.z*2.7+from.x)*.5),y=capHeight(dome,x,z);
  return Number.isFinite(y)?{x,y,z}:p;
}
const segmentGap=(a,b,p)=>{
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l2=dx*dx+dy*dy+dz*dz;
  const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy+(p.z-a.z)*dz)/Math.max(1e-6,l2),0,1);
  return {gap:Math.hypot(a.x+dx*t-p.x,a.y+dy*t-p.y,a.z+dz*t-p.z),t};
};
// The pilot's frame against a line: the closest point of the frame's axis (feet to head).
export function onLine(a,from,to,radius){
  const best=[0,.5,1].map(f=>segmentGap(from,to,{x:a.x,y:a.y+2*a.center*f,z:a.z})).sort((p,q)=>p.gap-q.gap)[0];
  return best.gap<=radius+(a.radius??2)*.8?best:null;
}

// --- field craft ------------------------------------------------------------------------------------------------------
// The ally a hostile is drawn to: Sonnet by the wingman aggro share, or near the dome while she guards it (wave 1).
function allyFor(r,u,wings){
  const ally=aggroTarget(r,wings,u);
  if(ally)return ally;
  const sonnet=contact(r,sonnetId);
  if(r.rescue?.guarding&&wingAlive(sonnet)&&u.rescueRole==='dome'&&horizontal(u,sonnet)<70&&(u.seed%1)<.4)return sonnet;
  return null;
}
function orbitAlly(r,u,ally,dt,volley){
  const t=r.time,a=center(ally),side=Math.sin(t*.8+u.seed)>0?1:-1,yaw=bearing(ally,u);
  const goal={x:ally.x+Math.sin(yaw+side*.6)*28,z:ally.z-Math.cos(yaw+side*.6)*28,y:a.y+Math.sin(t*.9+u.seed)*4};
  const d=unit(goal.x-u.x,0,goal.z-u.z),pace=Math.min(u.spec.speed,Math.hypot(goal.x-u.x,goal.z-u.z)*1.5);
  moveBody(u,d.x*pace,d.z*pace,dt,r.stage);
  u.y=clamp(u.y+clamp(goal.y-u.y,-8*dt,8*dt),terrainHeight(u,r.stage)+1,r.stage.limits.ceiling-4);
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,ally)-u.yaw),-3*dt,3*dt));
  u.cool-=dt;
  if(u.cool>0||distance(center(u),a)>volley.reach||!r.visible(u,ally))return;
  u.cool=u.spec.cycle;
  for(let i=0;i<volley.count;i++){
    const o=center(u),dir=unit(a.x-o.x,a.y-o.y,a.z-o.z);
    const p=r.shot('enemy',o,dir,volley.speed,volley.damage,volley.impact,volley.reach,'enemy',ally.id,0,i*.03);
    Object.assign(p,{ownerId:u.id,abyssTarget:ally});
  }
  r.emit('enemyFire',{id:u.id,pos:center(u),dir:unit(a.x-u.x,a.y-u.y,a.z-u.z),action:'rapid',target:ally.id});
}
// A dome-role drone circles the glass (r 95~125, 30~58 m up) and shoots at it; hurt, it turns on the pilot.
function strafeDome(r,u,dt){
  const t=r.time,s=r.rescue;
  u.domeYaw??=Math.atan2(u.x-dome.x,u.z-dome.z);
  u.domeYaw+=dt*(.16+.05*Math.sin(u.seed*7))*(u.seed%2<1?1:-1);
  const ring=95+30*((u.seed*3.7)%1),goal={x:dome.x+Math.sin(u.domeYaw)*ring,z:dome.z+Math.cos(u.domeYaw)*ring,y:30+28*((u.seed*5.3)%1)};
  const d=unit(goal.x-u.x,0,goal.z-u.z),pace=Math.min(u.spec.speed,Math.hypot(goal.x-u.x,goal.z-u.z)*1.4+4);
  moveBody(u,d.x*pace,d.z*pace,dt,r.stage);
  u.y=clamp(u.y+clamp(goal.y-u.y,-10*dt,10*dt),terrainHeight(u,r.stage)+2,r.stage.limits.ceiling-4);
  u.vx=d.x*pace;u.vz=d.z*pace;
  const target=glassPoint(center(u),18);
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,target)-u.yaw),-3*dt,3*dt));
  u.cool=(u.cool??1.5)-dt;
  if(u.cool>0||distance(center(u),target)>110)return;
  u.cool=u.spec.cycle+.6*((u.seed*9.1)%1);
  const o=center(u),dir=unit(target.x-o.x,target.y-o.y,target.z-o.z),len=distance(o,target);
  // The rounds fly at the glass; a pilot on that line takes them instead (the dome then takes nothing from this volley).
  const shielded=onLine(r.actor,o,target,1.2);
  for(let i=0;i<droneVolley.count;i++){
    const p=r.shot('enemy',o,dir,droneVolley.speed,droneVolley.damage,droneVolley.impact,len+4,'enemy',null,0,i*.03);
    p.ownerId=u.id;
  }
  r.emit('enemyFire',{id:u.id,pos:o,dir,action:'rapid'});
  if(!shielded)(s.domeShots??=[]).push({at:t+len/droneVolley.speed,amount:domeRules.droneVolley,pos:target});
}
export function dronePilot(r,u,dt,wings){
  if(!u.awake){u.awake=r.time;}
  const ally=allyFor(r,u,wings);
  if(ally){orbitAlly(r,u,ally,dt,droneVolley);return;}
  if(u.rescueRole==='dome'&&!(u.hurt>0)&&r.rescue&&!r.rescue.done){strafeDome(r,u,dt);return;}
  flyEnemy(r,u,dt);updateVolley(r,u,dt,droneVolley);
}
export function elitePilot(r,u,dt,wings){
  const ally=aggroTarget(r,wings,u);
  if(ally){orbitAlly(r,u,ally,dt,eliteVolley);return;}
  flyEnemy(r,u,dt);updateVolley(r,u,dt,eliteVolley);
}
// A bomber flies at the dome's crown at 92 m, drops over it (the strike ring shows on the glass for 1.5 s), loops out to
// 250 m and comes back. It carries no gun.
export function bomberPilot(r,u,dt){
  const s=r.rescue,t=r.time;
  u.bomb??={next:t+2,leg:'in'};
  const b=u.bomb,h=horizontal(u,dome);
  let goal;
  if(b.leg==='in'){goal={x:dome.x,z:dome.z};if(h<bomberRules.drop&&t>=b.next){
    const p={x:dome.x+(u.x-dome.x)*.4,z:dome.z+(u.z-dome.z)*.4};p.y=capHeight(dome,p.x,p.z);
    (s.bombs??=[]).push({id:u.id+'-'+(s.bombSerial=(s.bombSerial??0)+1),from:center(u),pos:p,at:t,fire:t+bomberRules.fall});
    r.emit('rescueBombDrop',{id:u.id,pos:center(u),target:p});
    b.next=t+bomberRules.every;b.leg='out';b.out=Math.atan2(u.x-dome.x,u.z-dome.z)+(u.seed%2<1?.9:-.9);}}
  if(b.leg==='out'){goal={x:dome.x+Math.sin(b.out)*bomberRules.loop,z:dome.z+Math.cos(b.out)*bomberRules.loop};
    if(horizontal(u,goal)<30)b.leg='in';}
  const d=unit(goal.x-u.x,0,goal.z-u.z),pace=u.spec.speed;
  u.vx+=(d.x*pace-u.vx)*Math.min(1,dt*1.2);u.vz+=(d.z*pace-u.vz)*Math.min(1,dt*1.2);
  moveBody(u,u.vx,u.vz,dt,r.stage);
  u.y=clamp(u.y+clamp(bomberRules.altitude+6*Math.sin(t*.4+u.seed)-u.y,-8*dt,8*dt),terrainHeight(u,r.stage)+4,limits.ceiling-4);
  u.yaw=wrap(u.yaw+clamp(wrap(Math.atan2(u.vx,-u.vz)-u.yaw),-1.2*dt,1.2*dt));
}
// Every frame: the drones' rounds and the bombs reach the glass.
export function advanceDome(r){
  const s=r.rescue,t=r.time;
  if(!s)return;
  if(s.domeShots?.length){const due=s.domeShots.filter(k=>t>=k.at);s.domeShots=s.domeShots.filter(k=>t<k.at);for(const k of due)hurtDome(r,k.amount,k.pos,'drone');}
  if(s.bombs?.length){
    for(const k of s.bombs)if(!k.done&&t>=k.fire){k.done=true;hurtDome(r,domeRules.bomb,k.pos,'bomb');r.emit('rescueBomb',{id:k.id,pos:k.pos});}
    s.bombs=s.bombs.filter(k=>!k.done||t-k.fire<1.2);
  }
}

// --- Sonnet -------------------------------------------------------------------------------------------------------------
export const sonnetFire={damage:260,impact:90,speed:150,reach:120,cycle:1.15,ink:ink.amber,style:'pulse'};
// Wave 1 she holds the dome front (원안 '연구소 앞에서 분전 중'); from T-03 she covers the pilot's back (원안 T-03 '레이븐 씨
// 뒤쪽은 제가 엄호할게요'): her picks prefer hostiles behind the pilot.
export function sonnetPick(r,def,u){
  const a=r.actor,yaw=r.view?.yaw??a.yaw,fx=Math.sin(yaw),fz=-Math.cos(yaw);
  const cover=r.rescue?.cover;
  const pool=r.units.filter(v=>v.hp>0&&!v.departed&&v.faction!=='ally'&&!v.untargetable&&v.id!==purgeId&&distance(center(v),center(u))<sonnetFire.reach&&r.visible(u,v));
  const behind=v=>((v.x-a.x)*fx+(v.z-a.z)*fz)<0;
  pool.sort((p,q)=>(cover?Number(behind(q))-Number(behind(p)):0)||distance(p,u)-distance(q,u));
  return pool[0]??null;
}
export function sonnetRepair(r,sonnet){
  const a=r.actor;
  a.hp=Math.min(a.maxHp,a.hp+2000);
  r.emit('wingRepair',{id:sonnet.id,amount:2000,pos:center(a)});
}
export const wingmen=[
  defineWingman({id:sonnetId,type:'sonnet',post:sonnetPost,slot:{side:30,up:8,back:-16},damageTaken:.35,fire:sonnetFire,
    aggro:{range:80,share:.22},
    hold:r=>r.rescue?.guarding?{x:sonnetPost.x+Math.sin(r.time*.4)*14,y:sonnetPost.height,z:sonnetPost.z}:null,
    abilities:[{id:'repair',limit:1,when:r=>r.actor.hp<=r.actor.maxHp*.4,act:(r,u)=>sonnetRepair(r,u)}]}),
];
export const sonnetShare=r=>{const u=contact(r,sonnetId);return u&&!wingState(r).retreated.has(sonnetId)&&!u.departing&&!u.departed?u.hp/u.maxHp:0;};

// --- PURGE-07 -----------------------------------------------------------------------------------------------------------
const R=purgeRules;
export const beamShotId='rescue-purge-beam';
export const purgePhase=u=>u.hp<=u.maxHp*.33?3:u.hp<=u.maxHp*.67?2:1;
export const purgeBusy=u=>Boolean(u?.purge&&['charge','fire','overheat'].includes(u.purge.state));
const stationGoal=(u,i)=>{const st=stations[i];return {x:st.x,z:st.z};};
// It comes straight down over the dome (원안 '상공 직하 강습'), then hovers 78~96 m up at its stations 165~180 m from the dome centre.
export function purgePilot(r,u,dt){
  const s=r.rescue,t=r.time,a=r.actor;
  if(!s){u.vx=u.vy=u.vz=0;return true;}
  const p=u.purge??={state:'descend',station:0,at:t,charges:0,pulses:0};
  if(!u.purgeUp){u.purgeUp=true;if(!s.resumed){u.y=R.descent.from;p.state='descend';}else{u.y=R.hover.high;p.state='idle';p.at=t;}}
  const x=u.x,y=u.y,z=u.z;
  // Faces the dome while it charges and fires, otherwise the pilot.
  const target=['charge','fire'].includes(p.state)?{x:dome.x,z:dome.z}:a;
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,target)-u.yaw),-.8*dt,.8*dt));
  if(p.state==='descend'){
    const goal=R.hover.high;u.y=Math.max(goal,u.y-R.descent.rate*dt);u.vx=u.vz=0;u.vy=-R.descent.rate;
    if(u.y<=goal+.01){p.state='idle';p.at=t;u.descending=false;r.emit('purgeArrive',{id:u.id,pos:center(u)});}
    else u.descending=true;
    return true;
  }
  // Holds still while charging and firing (the line the pilot reads stays put); else drifts toward its station.
  if(!['charge','fire'].includes(p.state)){
    const goal=stationGoal(u,p.station),d=horizontal(u,goal),pace=Math.min(purgePhase(u)>=3?R.hover.fast:R.hover.speed,d*.8);
    if(d>.5){u.x+=(goal.x-u.x)/d*pace*dt;u.z+=(goal.z-u.z)/d*pace*dt;}
    const lift=R.hover.low+(R.hover.high-R.hover.low)*(.5+.5*Math.sin(t*.23+u.seed));
    u.y+=clamp(lift-u.y,-5*dt,5*dt);
  }
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
  return true;
}
// The fight's clock (called from the chapter each frame once the duel is open).
export function advancePurge(r,u,dt){
  const s=r.rescue,t=r.time,p=u?.purge;
  if(!p||!alive(u)||p.state==='descend'||u.stagger>0&&p.state!=='overheat')return;
  // S17-D · EMP-01 jam (metr-ops noteJam, 'METR 계열 적기 3초간 행동 정지'): between charges the enforcer's clock holds — no
  // new charge, no pulse; a ring still in its tell is dropped (a fresh, warned ring follows), rings already out keep going.
  // A charge never sees a jam: the same EMP-01 hit breaks it first (empBreak -> overheat, whose 4 s run as 원안).
  if(u.jamUntil>t&&(p.state==='idle'||p.state==='cool')){
    if(p.jamSeen!==u.jamUntil){p.jamSeen=u.jamUntil;if(s.rings)s.rings=s.rings.filter(ring=>ring.fired);s.jams=(s.jams??0)+1;}
    if(p.next!=null)p.next+=dt;
    if(p.pulseAt!=null)p.pulseAt+=dt;
    if(p.state==='cool')p.at+=dt;
    advanceRings(r,u);
    return;
  }
  const phase=purgePhase(u);
  if(phase>(s.phase??1)){s.phase=phase;r.emit('bossPhase',{id:u.id,phase,pos:center(u)});}
  switch(p.state){
    case 'idle':{
      p.next??=t+(p.charges?R.cycle[phase-1]:2.2);
      if(t>=p.next&&s.allowCharge&&(horizontal(u,stationGoal(u,p.station))<8||t>=p.next+R.hover.settle))beginCharge(r,u);
      else advancePulse(r,u,phase);
      break;
    }
    case 'charge':{
      const shotRecord=r.shotAnnouncements?.get(beamShotId);
      if(shotRecord){shotRecord.origin=p.from;advanceAnnouncement(r,shotRecord);}
      u.purgeCharge=clamp((t-p.at)/R.beam.charge,0,1);
      // T-05: the first time the pilot steps into the line of a charging beam.
      if(onLine(r.actor,p.from,p.to,R.beam.radius)&&!s.stepped){s.stepped=t;r.emit('purgeStep',{id:u.id,pos:center(r.actor)});}
      if(t>=p.at+R.beam.charge){p.state='fire';p.fireAt=t;r.emit('purgeFire',{id:u.id,pos:p.from,end:p.to});endAnnouncement(r,beamShotId);
        r.emit('enemyFire',{id:u.id,pos:p.from,dir:unit(p.to.x-p.from.x,p.to.y-p.from.y,p.to.z-p.from.z),action:'beam'});}
      break;
    }
    case 'fire':{
      u.purgeCharge=1;
      const a=r.actor,hit=a.hp>0&&onLine(a,p.from,p.to,R.beam.radius);
      if(hit){
        // Body-blocked (원안 '몸으로 막아내면'): the pilot takes the beam (원안 1,600, 75 % off: '실드 전개 시 피해 75% 경감'), the dome nothing.
        const at={x:p.from.x+(p.to.x-p.from.x)*hit.t,y:p.from.y+(p.to.y-p.from.y)*hit.t,z:p.from.z+(p.to.z-p.from.z)*hit.t};
        const cast={received:0,at:p.at+R.beam.charge,weapon:{kind:'sniper'}};
        r.hit(a,R.beam.damage*R.beam.blocked,R.beam.impact,'enemy',at,1,'beam',p.from,{bossAttack:cast},u.id);
        p.blockedAt=t;p.end=at;s.blocks=(s.blocks??0)+1;
        r.emit('purgeBlocked',{id:u.id,pos:at,from:p.from});
        overheat(r,u,'block');
      }else if(t>=p.fireAt+R.beam.fire){
        hurtDome(r,R.beam.dome,p.to,'beam');s.beamHits=(s.beamHits??0)+1;
        r.emit('purgeDomeBurn',{id:u.id,pos:p.to,from:p.from});
        p.state='cool';p.at=t;u.purgeCharge=0;
      }
      break;
    }
    case 'overheat':{
      u.purgeHot=true;
      if(t>=p.at+R.overheat.seconds){u.purgeHot=false;p.state='idle';p.at=t;p.next=t+R.cycle[phase-1];
        // Phase 3: a new station after every overheat.
        if(phase>=3)p.station=(p.station+1)%stations.length;}
      break;
    }
    case 'cool':{
      if(t>=p.at+R.cool){p.state='idle';p.at=t;p.next=t+R.cycle[phase-1]*.6;if(phase>=2)p.station=(p.station+1)%stations.length;}
      break;
    }
  }
  advanceRings(r,u);
}
function beginCharge(r,u){
  const s=r.rescue,t=r.time,p=u.purge;
  // Face the dome first: the muzzle points at it when the line is set.
  u.yaw=bearing(u,dome);
  const from=muzzleOf(u),to=domeAim(from);
  Object.assign(p,{state:'charge',at:t,from,to,charges:p.charges+1});
  u.purgeCharge=0;
  const len=distance(from,to);
  announceShot(r,beamShotId,{sourceId:u.id,kind:'sniperFast',fire:t+R.beam.charge,lockAt:t+R.beam.charge-R.beam.lock,origin:from,
    damage:R.beam.damage*R.beam.blocked,directionWarning:true,lineReach:len,sound:true,legacyStartCue:true,target:to});
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+R.beam.charge);
  r.emit('warning',{id:u.id,kind:'sniper',name:R.beam.name,pos:from,windup:R.beam.charge,announcedDamage:R.beam.damage*R.beam.blocked,aimFreeze:R.beam.lock});
  r.emit('incomingPing');
  r.emit('purgeCharge',{id:u.id,pos:from,end:to,seconds:R.beam.charge,n:p.charges});
  s.charges=(s.charges??0)+1;
}
// Body or EMP: the charge is broken and the vents open for four seconds (the damage window).
export function overheat(r,u,cause){
  const p=u.purge,t=r.time;
  endAnnouncement(r,beamShotId);
  p.state='overheat';p.at=t;p.cause=cause;u.purgeCharge=0;u.purgeHot=true;
  openBoss(r,u,'recovery',R.overheat.seconds);
  r.emit('purgeOverheat',{id:u.id,pos:center(u),cause,seconds:R.overheat.seconds});
}
// EMP (brief S17 4, S17-D): a hit from a part marked `emp` (EMP-01 역해킹 재밍 캐논) while it charges breaks the charge —
// the 원안's second way ('EMP-01 재밍 캐논으로 차지를 끊으면'); the body block stays the first. Any landed hit counts (the
// jam's 5 s lockout is EMP-01's own rule for the stop, not for the break).
export function empBreak(r,u,part){
  if(!R.emp.interrupt||!part?.emp||u.purge?.state!=='charge')return false;
  r.rescue.empBreaks=(r.rescue.empBreaks??0)+1;
  overheat(r,u,'emp');return true;
}
// ② the 360° deletion pulse ring (phase 2: one every 9 s, phase 3: a pair every 7 s), only between charges.
function advancePulse(r,u,phase){
  const s=r.rescue,t=r.time,p=u.purge,every=R.pulse.every[phase-1];
  if(!every)return;
  p.pulseAt??=t+3;
  if(t<p.pulseAt)return;
  // Never on top of the next charge: the ring and the beam's tell do not overlap.
  if(p.next!=null&&p.next-t<R.pulse.tell+.6)return;
  p.pulseAt=t+every;
  const count=phase>=3?2:1;
  for(let k=0;k<count;k++){
    const ring={id:u.id+'-ring-'+(s.ringSerial=(s.ringSerial??0)+1),at:t+R.pulse.tell+k*R.pulse.double,x:u.x,y:u.y+purgeCentre,z:u.z,hit:false};
    (s.rings??=[]).push(ring);
  }
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+R.pulse.tell);
  r.emit('warning',{id:u.id,kind:'ring',name:R.pulse.name,pos:center(u),windup:R.pulse.tell,announcedDamage:R.pulse.damage});
  r.emit('purgePulseTell',{id:u.id,pos:center(u),count});
  s.pulses=(s.pulses??0)+count;
}
// A ring expands at 46 m/s from the hull to 150 m in a 5 m band at the hull's height; it hits a frame it crosses once.
function advanceRings(r,u){
  const s=r.rescue,t=r.time,a=r.actor;
  if(!s.rings?.length)return;
  for(const ring of s.rings){
    if(t<ring.at)continue;
    if(!ring.fired){ring.fired=true;r.emit('purgePulse',{id:ring.id,pos:{x:ring.x,y:ring.y,z:ring.z}});r.emit('enemyFire',{id:u.id,pos:{x:ring.x,y:ring.y,z:ring.z},dir:{x:0,y:0,z:-1},action:'ring'});}
    const radius=(t-ring.at)*R.pulse.speed,prev=Math.max(0,radius-R.pulse.speed*(1/30));
    ring.radius=radius;
    const d=Math.hypot(a.x-ring.x,a.z-ring.z),dy=Math.abs(a.y+a.center-ring.y);
    if(!ring.hit&&a.hp>0&&radius<=R.pulse.reach&&d<=radius+(a.radius??2)&&d>=prev-(a.radius??2)-1&&dy<R.pulse.height+(a.center??2)){
      ring.hit=true;
      const cast={received:0,at:ring.at,weapon:{kind:'ring'}};
      r.hit(a,R.pulse.damage,R.pulse.impact,'enemy',center(a),1,'ring',{x:ring.x,y:ring.y,z:ring.z},{bossAttack:cast},u.id);
      s.ringHits=(s.ringHits??0)+1;
    }
  }
  s.rings=s.rings.filter(ring=>t<ring.at||(t-ring.at)*R.pulse.speed<R.pulse.reach+4);
}
// ③ four purge drones called back every 45 s while fewer than four of them fly.
export function advanceSummons(r,u,spawn){
  const s=r.rescue,t=r.time;
  s.summonAt??=s.duelAt+R.summon.first;
  if(t<s.summonAt||u.stagger>0)return;
  s.summonAt=t+R.summon.every;
  const live=r.units.filter(v=>v.id.startsWith('rescue-call-')&&alive(v)).length;
  const n=Math.min(R.summon.count,R.summon.cap-live);
  if(n>0)spawn(n);
}
// Damage the enforcer takes from the pilot: the armoured hull outside the overheat, full inside it.
export function purgeDamage(r,u,damage,ctx){
  if(ctx.by!=='player')return 0;
  const part=r.frame.weapons[ctx.swing?.slot]?.part;
  empBreak(r,u,part);
  return damage*(u.purge?.state==='overheat'?R.armor.open:R.armor.closed);
}
export {purgeRadius,purgeCentre,muzzleOf};
