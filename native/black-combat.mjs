// S16 chapter 16 combat: the METR blacksite's sentries and the kill-switch commander.
//   잠입 (원안 '감시 드론을 사일런트 카빈으로 제거하며 은밀 하강'): surveillance drones and kill-switch elites patrol unaware.
//     Each one has a detection radius (drones all round, elites a forward cone and a short rear reach) scaled by the
//     pilot's noise (afterburner, quick boosts and fire are loud; a slow hover is quiet) and needs a line of sight.
//     Suspicion fills in about 0.9 s inside it; a full meter (or a sentry that survives a hit) raises the alarm: every
//     sentry wakes, an alarm squadron presses for 30 s after the last sighting. Shown only in the existing alert slot.
//   EMP (원안 '강제 종료 EMP 캐논 290 + 피격 시 2초간 무기 쿨타임 정지'): the elite's lens cannon charges 0.9 s (the existing
//     warning, the lens glows crimson), a slow orb; a hit freezes every weapon for 2 s inside the existing reload rings
//     (each mount's cool/duration, the arc drains as it always does).
//   부대장 (원안 AP 21,000 · ACS 2,550, 지휘관형): the document shield guards the front (spec guard); after the T-06 orbital scan
//     its armour seams take side and rear hits harder; ① the kill-switch electronic pulse (40 m ring, EN -500 and the same
//     2 s freeze, 1.1 s warned), ② the twin audit railgun (580 x 2, 0.8 s warned), ③ four deletion drones (again at 50 %),
//     the shared AI arsenal between (bossBalance tier).
//   자폭 (원안 120초): the fire front climbs the exhaust duct behind the pilot and warned blasts chain along the walls.
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {commanderModel,eliteModel,eraserModel,watchModel} from './killswitch-kit.mjs';
import {cap,chamber,duct,duelArea,floorAt,point,station} from './black-layout.mjs';

export const commanderId='black-commander';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s16-t'+String(n).padStart(2,'0'));

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
export const watchVolley=shot(90,98,280,30,{count:2,interval:.16,windup:.55});
export const eliteVolley=shot(120,104,300,46,{count:3,interval:.14,windup:.7});
export const eraserVolley=shot(70,110,260,24,{count:2,interval:.14,windup:.5});
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.67,rotation:[]},{at:.33,rotation:[]}]};
export const blackRules={
  // 원안 '보안문이 15초씩 순차 개방': each door opens 15 s in a 36 s cycle, the next one down 6 s later.
  doors:{open:15,period:36,stagger:6},
  // Hacking a drop-order terminal and pulling the protocol from the monolith: hold the scan in range.
  hack:{terminal:3.5,protocol:16,decay:1.5},
  // 원안 '격리실 탈취': the archive's security sends drone squadrons in while the protocol is being pulled.
  archiveSquad:{size:4,interval:11,waves:3},
  stealth:{
    drone:{radius:34,fov:Math.PI,rear:1},elite:{radius:42,fov:1.2,rear:.42},
    rise:1/.9,fall:.45,alarm:30,hurtGrace:.8,hear:38,
    noise:{base:1,ab:2.3,qb:1.9,fire:2.1,quiet:.72,fireHold:.8},
  },
  // 원안 정예기 '강제 종료 EMP 캐논(290 + 피격 시 2초간 무기 쿨타임 정지)'.
  emp:{name:'강제 종료 EMP 캐논',tell:.9,damage:290,impact:120,speed:92,reach:130,freeze:2,cycle:[6.8,5.4],first:2.6,range:90},
  // 원안 부대장 ① '킬스위치 전자 펄스(반경 40m EMP 파동, EN -500)'.
  pulse:{name:'킬스위치 전자 펄스',tell:1.1,damage:180,impact:160,radius:40,speed:40,band:3.6,height:9,en:500,freeze:2,
    cycle:[11,8.4],first:6,castRange:46},
  // 원안 ② '2연장 감사 레일건(580 × 2)'.
  rail:{name:'2연장 감사 레일건',tell:.8,count:2,interval:.28,damage:580,impact:220,speed:340,reach:220,cycle:[7.4,6],first:3.2},
  // 원안 ③ '호위 삭제 드론 4기 전개'; again at half AP.
  escort:{count:4,phase:.5},
  // The document shield (spec guard) and the T-06 seams (side and rear hits).
  shield:{frontCos:.58,upperSlope:.6,damage:.5,impact:.55,seam:1.22},
  heavyGap:2.1,
  hold:{range:46,lift:6},
  // 원안 '자폭 카운트다운(120초)'; the fire front up the duct and the chained wall blasts.
  countdown:120,
  front:{delay:12,speed:9,damage:160,tick:.5},
  blasts:{every:4.4,tell:1,radius:9,damage:300,impact:150,ahead:[18,46]},
};
export const blackEnemies={
  watch:frame('drone','METR 감시 드론',watchModel,2000,460,{center:1.6,radius:2.2,speed:18,cycle:2.6,range:46,volley:watchVolley,damage:90}),
  // 원안 3: AP 7,400 · ACS 1,750, '전면 중장갑' (the engine's frontal guard).
  elite:frame('spam','METR 킬스위치 정예기',eliteModel,7400,1750,{center:2.4,radius:3.1,speed:13,cycle:3,range:44,flightRole:'heavy',altitude:6,
    volley:eliteVolley,damage:120,guard:{frontCos:.6,upperSlope:.34,damage:.45,impact:.5}}),
  eraser:frame('drone','METR 호위 삭제 드론',eraserModel,1200,320,{center:1.4,radius:2,speed:24,cycle:2.2,range:50,volley:eraserVolley,damage:70}),
  // 원안 3: AP 21,000 · ACS 2,550 (the registry length scales the AP budget).
  killswitch:frame('spam','METR 킬스위치 부대장',commanderModel,21000,2550,{boss:emptyBoss,speed:30,staggerDuration:1.3,directMultiplier:1.6,
    impactRecovery:170,center:4.4,radius:4.6,hullScale:1,markerColor:0x38bdf8,
    guard:{frontCos:.58,upperSlope:.6,damage:.5,impact:.55}}),
};
// 원안 '킬스위치 정예기 +9,000 CR'; the drones the recon scale; the commander is the settlement row.
export const blackBounties={watch:2500,elite:9000,eraser:2000,killswitch:0};

// --- the doors --------------------------------------------------------------------------------------------------------------
// Door k is open while ((t - start) - 6k) mod 36 < 15. A door never shuts on a frame inside its slab.
export function doorOpen(r,door){
  const s=r.black;
  if(!s||s.doorsAt==null)return false;
  const c=blackRules.doors,phase=((r.time-s.doorsAt-c.stagger*door.index)%c.period+c.period)%c.period;
  return r.time-s.doorsAt>=c.stagger*door.index&&phase<c.open;
}
export function doorLeft(r,door){
  const s=r.black,c=blackRules.doors;
  if(!s||s.doorsAt==null)return null;
  const phase=((r.time-s.doorsAt-c.stagger*door.index)%c.period+c.period)%c.period;
  return phase<c.open?c.open-phase:-(c.period-phase);
}

// --- stealth ------------------------------------------------------------------------------------------------------------
export function noiseOf(r){
  const a=r.actor,n=blackRules.stealth.noise,s=r.black;
  let k=n.base;
  if(a.ab)k=Math.max(k,n.ab);
  if(a.qb>0)k=Math.max(k,n.qb);
  if(s&&r.time-(s.firedAt??-9)<n.fireHold)k=Math.max(k,n.fire);
  if(!a.ab&&!(a.qb>0)&&Math.hypot(a.vx||0,a.vz||0)<14&&!(s&&r.time-(s.firedAt??-9)<n.fireHold))k=Math.min(k,n.quiet);
  return k;
}
export function detectReach(u,a,noise){
  const c=blackRules.stealth[u.type==='elite'?'elite':'drone'];
  const dx=a.x-u.x,dz=a.z-u.z,flat=Math.hypot(dx,dz)||1;
  const ahead=(dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw))/flat;
  const inCone=Math.acos(clamp(ahead,-1,1))<=c.fov;
  return c.radius*noise*(inCone?1:c.rear);
}
export const sentryKinds=new Set(['watch','elite']);
export function raiseAlarm(r,u,cause){
  const s=r.black,t=r.time,first=!(s.alarmUntil>t);
  s.alarmUntil=t+blackRules.stealth.alarm;s.alarms=(s.alarms??0)+(first?1:0);
  for(const v of r.units)if(sentryKinds.has(v.type)&&alive(v)&&!v.awake)v.awake=t;
  if(first)r.emit('blackAlarm',{id:u?.id,pos:u?center(u):center(r.actor),cause});
}
export const alarmed=r=>r.black?.alarmUntil>r.time;
// One sentry's watch over a tick (unaware): suspicion fills inside its reach with a line of sight.
function watchFor(r,u,dt){
  const s=r.black,a=r.actor,c=blackRules.stealth,noise=s.noise??1;
  const p=center(a),reach=detectReach(u,p,noise),d=distance(center(u),p);
  const seen=d<reach&&Math.abs(p.y-u.y)<reach*.9&&r.visible(u,a);
  u.suspicion=clamp((u.suspicion??0)+(seen?c.rise:-c.fall)*dt,0,1);
  if(u.suspicion>=1){u.awake=r.time;raiseAlarm(r,u,'seen');return true;}
  // A sentry that survives a hit for a moment calls it in; a loud hit nearby is heard.
  if(u.hurt>0&&u.hp>0){u.hitAt??=r.time;if(r.time-u.hitAt>=c.hurtGrace){u.awake=r.time;raiseAlarm(r,u,'hit');return true;}}
  return false;
}
// Unaware sentries patrol their beat (a loop of points) at a walk; aware ones fight.
function patrol(r,u,dt){
  const beat=u.beat;
  u.vx=u.vy=u.vz=0;
  if(!beat?.length){u.y=(u.home?.y??u.y)+Math.sin(r.time*1.3+(u.seed??0))*.5;u.yaw=wrap(u.yaw+.35*dt);return;}
  u.beatIndex??=0;
  const goal=beat[u.beatIndex],dx=goal.x-u.x,dz=goal.z-u.z,dist=Math.hypot(dx,dz);
  if(dist<2){u.beatIndex=(u.beatIndex+1)%beat.length;return;}
  const yaw=Math.atan2(dx,-dz),speed=Math.min(u.spec.speed*.38,dist/dt);
  u.yaw=wrap(u.yaw+clamp(wrap(yaw-u.yaw),-1.6*dt,1.6*dt));
  const x=u.x,z=u.z;
  moveBody(u,Math.sin(u.yaw)*speed,-Math.cos(u.yaw)*speed,dt,r.stage);
  u.vx=(u.x-x)/dt;u.vz=(u.z-z)/dt;
  u.y+=((u.home?.y??u.y)-u.y)*Math.min(1,dt*2);
}
export function sentryPilot(r,u,dt){
  if(!u.awake){
    if(!watchFor(r,u,dt)){patrol(r,u,dt);return true;}
  }
  flyEnemy(r,u,dt);
  if(u.type==='elite'){if(!eliteCast(r,u))updateVolley(r,u,dt,eliteVolley);}
  else updateVolley(r,u,dt,u.type==='eraser'?eraserVolley:watchVolley);
  return true;
}

// --- EMP -------------------------------------------------------------------------------------------------------------------
// The freeze sits inside the existing reload ring: each mount's cool and duration (the arc drains as for a reload).
export function empFreeze(r,seconds,cause){
  if(r.frame.empImmune)return false;
  for(const m of r.mounts){
    if(!m||m.mode==='empty')continue;
    if(m.cool>0){m.cool+=seconds;m.duration=Math.max(m.duration??0,m.cool);}
    else{m.cool=m.duration=seconds;}
  }
  r.black.frozenUntil=r.time+seconds;r.black.freezes=(r.black.freezes??0)+1;
  r.emit('blackEmp',{pos:center(r.actor),seconds,cause});
  return true;
}
// The elite's lens cannon: charge (warned), then a slow orb.
function eliteCast(r,u){
  const s=r.black,t=r.time,c=blackRules.emp,a=r.actor;
  const cast=u.blackCast;
  if(cast){
    if(t>=cast.fire){
      const origin=center(u),p=center(a);
      const dir=unit(p.x-origin.x,p.y-origin.y,p.z-origin.z);
      const round=r.shot('enemy',origin,dir,c.speed,c.damage,c.impact,c.reach,'missile',null,0,0,{kind:'emp',trail:'spark',tracer:true});
      // The cast tag rides on the round: the hit freezes the weapons (stage16 damage hook) and counts in the cast's AP budget.
      Object.assign(round,{ownerId:u.id,blackEmp:true,warned:cast.warned,bossAttack:{received:0,at:t,weapon:{kind:'emp'},blackEmp:true,warned:true,name:c.name}});
      r.emit('enemyFire',{id:u.id,pos:origin,dir,action:'nova'});
      r.emit('blackEmpFire',{id:u.id,pos:origin});
      s.empShots=(s.empShots??0)+1;
      u.blackCast=null;u.blackCharge=false;u.empAt=t+c.cycle[s.duelAt!=null?1:0];
    }
    return true;
  }
  u.empAt??=t+c.first+(u.groupIndex??0)*.7;
  if(t<u.empAt||distance(center(u),center(a))>c.range||!r.visible(u,a)||a.hp<=0)return false;
  u.blackCast={start:t,fire:t+c.tell,warned:true};u.blackCharge=true;
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);
  r.emit('warning',{id:u.id,kind:'pulse',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage});
  s.empWarnings=(s.empWarnings??0)+1;
  return true;
}

// --- the commander ------------------------------------------------------------------------------------------------------
const phaseOf=u=>u.blackPhase2?2:1;
export function holdShared(u,until){
  const brain=u.duelCombat;
  if(brain){brain.nextAttack=Math.max(brain.nextAttack??0,until);brain.laserAt=Math.max(brain.laserAt??0,until+1.5);}
}
const heavyOpen=r=>r.time>=(r.black.heavyAt??0)&&r.time>=(r.nextBossHeavy??0)&&!r.actor.stagger;
const takeHeavy=(r,until)=>{r.black.heavyAt=until+blackRules.heavyGap;r.nextBossHeavy=Math.max(r.nextBossHeavy??0,until+1.2);};
export function containCommander(u){
  const A=duelArea,s=station(u);
  if(s<A.s0){u.z=point(A.s0).z;}
  if(s>A.s1){u.z=point(A.s1).z;}
  u.x=clamp(u.x,-A.half,A.half);
  u.y=clamp(u.y,A.floor,A.ceil-12);
}
export function drive(r,u,yaw,speed,rise,dt){
  const x=u.x,y=u.y,z=u.z;
  const k=Math.min(1,cap/Math.max(1,Math.hypot(speed,rise)));speed*=k;rise*=k;
  moveBody(u,Math.sin(yaw)*speed,-Math.cos(yaw)*speed,dt,r.stage);
  u.y=clamp(u.y+rise*dt,terrainHeight(u,r.stage),flightCeiling(u,r.stage));
  containCommander(u);
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
}
// ① The electronic pulse: warned, a ring along the chamber floor from where he stands.
function beginPulse(r,u){
  const t=r.time,c=blackRules.pulse;
  const origin={x:u.x,y:Math.max(chamber.floor,terrainHeight(u,r.stage)),z:u.z};
  u.blackAttack={kind:'pulse',start:t,fire:t+c.tell,until:t+c.tell+c.radius/c.speed+.2,origin};
  u.blackCharge=true;u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);
  takeHeavy(r,t+c.tell);holdShared(u,u.blackAttack.until+.6);
  r.emit('warning',{id:u.id,kind:'nova',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage});
  r.emit('blackPulseTell',{id:u.id,pos:origin,seconds:c.tell});
  r.black.pulseWarnings=(r.black.pulseWarnings??0)+1;
}
function advancePulse(r,u,attack){
  const t=r.time,c=blackRules.pulse,s=r.black;
  if(!attack.fired&&t>=attack.fire){
    attack.fired=true;u.blackCharge=false;
    (s.rings??=[]).push({at:t,origin:attack.origin,hit:false,id:u.id,warned:true});
    r.emit('enemyFire',{id:u.id,pos:center(u),dir:{x:0,y:0,z:0},action:'nova'});
    r.emit('blackPulse',{id:u.id,pos:attack.origin});
  }
  if(t>=attack.until){u.blackAttack=null;u.blackCharge=false;openBoss(r,u,'recovery',.9);}
}
// The pulse ring travels out; a frame low enough inside the moving band takes it once: damage, EN -500, the freeze.
export function advanceRings(r){
  const s=r.black,c=blackRules.pulse,a=r.actor,t=r.time;
  if(!s?.rings?.length)return;
  s.rings=s.rings.filter(ring=>t-ring.at<=c.radius/c.speed+.05);
  for(const ring of s.rings){
    if(ring.hit)continue;
    const rad=(t-ring.at)*c.speed,d=horizontal(ring.origin,a);
    if(rad>c.radius+.1)continue;
    if(Math.abs(d-rad)<=c.band/2+(a.radius??2)*.5&&a.y-ring.origin.y<c.height&&a.hp>0){
      ring.hit=true;
      const cast={received:0,at:t,weapon:{kind:'emp'}};
      r.hit(a,c.damage,c.impact,'enemy',center(a),1,'blast',{x:ring.origin.x,y:ring.origin.y+2,z:ring.origin.z},{bossAttack:cast},ring.id);
      if(!r.frame.empImmune){a.en=Math.max(0,a.en-c.en);}
      empFreeze(r,c.freeze,'pulse');
      s.pulseHits=(s.pulseHits??0)+1;
    }
  }
}
// ② The twin audit railgun: aim (warned), two straight fast rounds.
function fireRail(r,u,attack){
  const c=blackRules.rail,origin=center(u),p=attack.point;
  const dir=unit(p.x-origin.x,p.y-origin.y,p.z-origin.z);
  const round=r.shot('enemy',origin,dir,c.speed,c.damage,c.impact,c.reach,'beam',null,attack.index,0,{kind:'rail',tracer:true});
  Object.assign(round,{ownerId:u.id,blackRail:true,bossAttack:{received:0,at:r.time,weapon:{kind:'rail'},warned:true,name:c.name}});
  r.emit('enemyFire',{id:u.id,pos:origin,dir,action:'rail'});
  r.emit('blackRail',{id:u.id,pos:origin,dir,index:attack.index});
}
// The commander while the shared AI is not driving him: hold the chamber between the pilot and the vent, strafe.
export function commanderPilot(r,u,dt){
  const a=r.actor,s=r.black;
  u.blackSeams=Boolean(s?.seams);
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  if(!s?.duelAt){
    // Waiting at the exit (T-05 / T-06): hover in front of the vent, facing the duct.
    const goal=point(chamber.s1-46,0,chamber.floor+14);
    u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-2*dt,2*dt));
    drive(r,u,Math.atan2(goal.x-u.x,u.z-goal.z),Math.min(14,Math.hypot(goal.x-u.x,goal.z-u.z)),clamp((goal.height-u.y)*1.2,-8,8),dt);
    return true;
  }
  if(u.blackAttack){u.vx=u.vy=u.vz=0;u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-4*dt,4*dt));return true;}
  const range=horizontal(u,a),face=bearing(u,a);
  const radial=clamp((range-blackRules.hold.range)/22,-1,1),side=u.flight.side||1;
  const yaw=face+Math.atan2(side*.8,radial);
  const lift=clamp((Math.max(chamber.floor+6,a.y+blackRules.hold.lift)-u.y)*1.1,-9,9);
  drive(r,u,yaw,u.spec.speed*.8,lift,dt);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-2.6*dt,2.6*dt));
  if(Math.sin(r.time*.37+(u.seed??0))>.985)u.flight.side=-side;
  return true;
}
// His own clock: the pulse, the railgun, the escorts at half AP (the shared AI pilot casts in between).
export function commanderDuel(r,u,dt){
  const s=r.black,a=r.actor,t=r.time;
  if(u.stagger>0)return;
  // The document shield: raised toward the pilot unless he is casting or recovering (spec guard handles the cut).
  u.blackGuard=!u.blackAttack&&!(u.bossOpeningUntil>t);
  if(u.blackGuard)u.shieldUntil=t+.2;
  if(!u.blackPhase2&&u.hp<=u.maxHp*blackRules.escort.phase){u.blackPhase2=true;r.emit('blackPhase',{id:u.id,pos:center(u),phase:2});}
  const attack=u.blackAttack;
  if(attack?.kind==='pulse'){advancePulse(r,u,attack);return;}
  if(attack?.kind==='rail'){
    const c=blackRules.rail;
    if(t<attack.lockAt){const p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};attack.point={x:p.x+v.x*.12,y:p.y+v.y*.12,z:p.z+v.z*.12};}
    while(attack.index<c.count&&t>=attack.next){fireRail(r,u,attack);attack.index++;attack.next+=c.interval;}
    if(attack.index>=c.count&&t>=attack.until){u.blackAttack=null;u.blackAim=false;openBoss(r,u,'recovery',.8);}
    return;
  }
  const busy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(busy||u.bossOpeningUntil>t||!r.visible(u,a))return;
  const begun=s.duelAt;
  s.pulseAt??=begun+blackRules.pulse.first;
  if(t>=s.pulseAt&&horizontal(u,a)<blackRules.pulse.castRange&&heavyOpen(r)){
    beginPulse(r,u);s.pulseAt=t+blackRules.pulse.cycle[phaseOf(u)-1];
    return;
  }
  s.railAt??=begun+blackRules.rail.first;
  if(t>=s.railAt&&heavyOpen(r)){
    const c=blackRules.rail;
    u.blackAttack={kind:'rail',start:t,lockAt:t+c.tell*.72,next:t+c.tell,index:0,until:t+c.tell+c.count*c.interval+.25,point:center(a)};
    u.blackAim=true;u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);
    takeHeavy(r,t+c.tell);holdShared(u,t+c.tell+1);
    r.emit('warning',{id:u.id,kind:'laser',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage,aimFreeze:c.tell*.28});
    s.railWarnings=(s.railWarnings??0)+1;
    s.railAt=t+c.cycle[phaseOf(u)-1];
  }
}

// --- the self-destruct --------------------------------------------------------------------------------------------------
export const countdownLeft=r=>r.black?.alarmAt!=null?blackRules.countdown-(r.time-r.black.alarmAt):null;
// The fire front's station (it starts at the archive's exhaust door, climbs the duct, stops at the chamber seal).
export function frontAt(r){
  const s=r.black,c=blackRules.front;
  if(s?.alarmAt==null)return null;
  const run=r.time-s.alarmAt-c.delay;
  if(run<0)return null;
  return Math.min(chamber.s0+2,duct.s0-6+run*c.speed);
}
export function advanceFront(r,dt){
  const s=r.black,a=r.actor,c=blackRules.front,f=frontAt(r);
  if(f==null||a.hp<=0||r.combatComplete)return;
  if(station(a)<f&&!(s.sealed&&station(a)>chamber.s0)){
    s.burnAt??=r.time;
    if(r.time-s.burnAt>=c.tick){s.burnAt=r.time;s.burns=(s.burns??0)+1;
      const cast={received:0,at:r.time,weapon:{kind:'fire'}};
      r.hit(a,c.damage*c.tick,30,'enemy',center(a),1,'blast',{x:a.x,y:a.y,z:a.z+8},{bossAttack:cast},null);}
  }else s.burnAt=null;
}
// Chained wall blasts ahead of the pilot in the duct: a warned red ring, then the blast.
export function advanceBlasts(r){
  const s=r.black,a=r.actor,c=blackRules.blasts,t=r.time;
  if(s?.alarmAt==null||s.sealed||r.combatComplete)return;
  const st=station(a);
  s.blasts=(s.blasts??[]).filter(b=>t-b.fire<1.2);
  if(st>duct.s0&&st<chamber.s0-30&&t>=(s.blastAt??s.alarmAt+6)){
    s.blastAt=t+c.every;
    const k=(s.blastSerial=(s.blastSerial??0)+1),ahead=c.ahead[0]+(k*13)%(c.ahead[1]-c.ahead[0]);
    const bs=Math.min(chamber.s0-12,st+ahead),side=k%2?1:-1,p=point(bs,side*(duct.half-6));
    const b={id:k,pos:{x:p.x,y:floorAt(bs)+2,z:p.z},at:t,fire:t+c.tell,hit:false};
    s.blasts.push(b);
    r.emit('warning',{id:'black-blast-'+k,kind:'mortar',name:'연쇄 폭발',pos:b.pos,windup:c.tell,announcedDamage:c.damage});
    r.emit('blackBlastTell',{pos:b.pos,seconds:c.tell});
  }
  for(const b of s.blasts){
    if(b.hit||t<b.fire)continue;
    b.hit=true;
    r.emit('blackBlast',{pos:b.pos});
    if(distance(center(a),b.pos)<c.radius+(a.radius??2)*.5){
      const cast={received:0,at:t,weapon:{kind:'blast'}};
      r.hit(a,c.damage,c.impact,'enemy',center(a),1,'blast',b.pos,{bossAttack:cast},null);
      s.blastHits=(s.blastHits??0)+1;
    }
  }
}
