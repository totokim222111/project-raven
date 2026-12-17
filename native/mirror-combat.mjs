// S13-A chapter 13 combat: the mirror canyon's roster (mirror jam drones, moonlight scouts, the three forged relay
// beacons), the forged Claude hologram, and the 2:1 ambush — GLM (AI pilot) and Kimi (mobile, high hover):
//   GLM ① forged-signal decoys x3: the FCS lock is forced onto a decoy (soft and hard alike) until the scan tells them
//     apart; the hard lock stays a pilot toggle, gaze switching stays, the weapons follow the lock that is shown, and a
//     forged lock wobbles its own marker (no new HUD element). ② the mirror cannon (580), the decoys aim with her (their
//     rounds are reflections). ③ the first 15 s she is a Claude hologram; the first hit shatters it.
//   Kimi ① hovers at +90~+140 m (원안 altitude; 30~80 m over the sunken basin floor). ② the crescent shuriken, five homing rounds (240 each).
//     ③ the long-context EN drain beam: a warned line; a hit takes up to 450 EN (never below one quick boost, never the
//     depleted lock) and restores her shield.
// Chapter 4's Midjourney decoy flash (echo rings) and chapter 12's echo frames are the base of the decoys.
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {advanceAnnouncement,announceShot,endAnnouncement} from '../engine/announced-shots.mjs';
import {freshLock,lockLostSeconds} from '../engine/armament.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {droneModel,glmModel,kimiModel,scoutModel} from './mirror-kit.mjs';
import {basin,basinRange,cap,floorY,ink,station} from './mirror-layout.mjs';

export const glmId='mirror-glm',kimiId='mirror-kimi',mimicId='mirror-mimic';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s13-t'+String(n).padStart(2,'0'));
const F=floorY;

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 3: the drones' mirror pulse and the scouts' crescent bolts (no numbers in the 원안: chapter 12's recon scale).
export const droneVolley=shot(80,96,300,26,{count:2,interval:.16,windup:.55});
export const scoutVolley=shot(150,110,320,60,{count:3,interval:.12,windup:.62});
const marker={unarmed:true,speed:0,altitude:0,volley:null,flightRole:'fixed'};
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.67,rotation:[]},{at:.33,rotation:[]}]};
export const mirrorRules={
  // GLM ① three decoys; the first follows T-04 (1 s after it ends, so T-05 lands on it: R-12), then every 22 s.
  decoy:{name:'위조 시그널 분신',every:22,first:1,count:3,life:10,hp:600,offset:30,shake:.022},
  // GLM ② the mirror cannon 580 (the decoys aim with her; their rounds are reflections and do nothing).
  cannon:{name:'미러 포격 캐논',tell:.8,damage:580,impact:260,speed:170,reach:200,cycle:[7.4,6.4,5.6],first:5},
  // GLM ③ the forged Claude hologram: 15 s from the duel's start or the first hit.
  disguise:{seconds:15},
  // Kimi ① 원안 '초고도 무한 체공 (고도 +90~+140 m 유지)': the 원안 altitudes, 30~80 m over the sunken basin floor (+60).
  hover:{low:30,high:80,ring:84,keep:56},
  // Kimi ② 원안 '초승달 에너지 수리검 5연사 240 x 5, 유도성 높음': strong guidance for 1.6 s, it gives up inside 16 m.
  shuriken:{name:'초승달 에너지 수리검',tell:.65,count:5,interval:.14,damage:240,impact:80,speed:150,reach:240,turnRate:1.55,ignition:.1,
    guidanceSeconds:1.6,terminalDistance:16,trackingRange:155,maxTurnAngle:82,seekerFov:92,cycle:[8.4,7.4,6.4],first:3},
  // Kimi ③ 원안 '롱 컨텍스트 EN 흡수 빔 (EN -450, 실드 회복)': warned line (1.0 s tell, the line freezes 0.4 s before).
  drain:{name:'롱 컨텍스트 EN 흡수 빔',tell:1,lock:.4,damage:160,impact:90,drain:450,heal:450,reach:260,cycle:12.5,first:2},
  // One heavy at a time across the pair (cannon, drain): a gap after each.
  heavyGap:2.4,
  scanSeconds:12,
  // 원안 '미러 교란 드론': a mirror flash that drops a soft lock for a moment (a hard lock stays, L3).
  jam:{every:8,range:90,block:.8},
  // 원안 보너스 '60초 내 첫 분신 간파 +34,000 CR'.
  seenWithin:60,
};
export const mirrorEnemies={
  drone:frame('drone','미러 교란 드론',droneModel,1250,340,{center:1.8,radius:2.4,speed:19,cycle:2.6,range:46,volley:droneVolley,damage:80}),
  scout:frame('spam','문라이트 정찰기',scoutModel,4800,1250,{center:2.6,radius:3.0,speed:22,cycle:2.8,range:52,flightRole:'interceptor',
    altitude:0,volley:scoutVolley,damage:150}),
  // Facility target: the field draws the mast; the unit's hit sphere is the emitter above the mast top.
  beacon:frame('spam','위조 중계 비콘','observatory-relay',2400,99999,{...marker,center:31.5,radius:3.6,hullScale:.02}),
  // The forged Claude: Claude's own frame (chapter 7's 'opus'), one hit breaks it (no kill, no wreck).
  mimic:frame('spam','클로드 · 아티팩트 오퍼스','opus',1,99999,{center:5.8,radius:4.1,hullScale:1.5,speed:0,unarmed:true,volley:null}),
  // 원안 3.1: GLM AP 17,800 · ACS 2,150; Kimi AP 16,900 · ACS 2,050 (the registry length scales the AP budget).
  glm:frame('spam','지엘엠 · 미러 아티팩트',glmModel,17800,2150,{boss:emptyBoss,speed:40,staggerDuration:1.2,directMultiplier:1.8,
    impactRecovery:180,center:4.4,radius:4.6,hullScale:1.0,markerColor:ink.emerald}),
  kimi:frame('spam','키미 · 문라이트 클론',kimiModel,16900,2050,{boss:emptyBoss,speed:40,staggerDuration:1.15,directMultiplier:1.8,
    impactRecovery:175,center:4.0,radius:4.2,hullScale:1.0,markerColor:ink.lavender}),
  // Decoys: the same frame; the scan marks them (not kills: role projection).
  decoy:frame('spam','지엘엠 · 미러 아티팩트',glmModel,mirrorRules.decoy.hp,99999,{center:4.4,radius:4.6,speed:40,unarmed:true,volley:null}),
};
export const mirrorBounties={drone:2200,scout:7000,beacon:0,mimic:0,glm:0,kimi:0,decoy:0};

// --- lock interference ---------------------------------------------------------------------------------------------
// A jam blocks the FCS second stage; with `release` the soft lock drops for that time. A hard lock is never touched
// (user rule L3); HD-05 style immunity reads frame.jamImmune.
export function jamLock(r,seconds,{release=false}={}){
  if(r.frame.jamImmune||r.hard)return false;
  const d=seconds*(r.frame.opticalResistance??1);
  r.lockBlockedUntil=Math.max(r.lockBlockedUntil??0,r.time+d);
  if(r.fireControl)Object.assign(r.fireControl,{phase:'lost',elapsed:0,progress:0,ring:null,hold:lockLostSeconds*(r.frame.opticalResistance??1)});
  if(release&&r.mirror)r.mirror.softOffUntil=Math.max(r.mirror.softOffUntil??0,r.time+d);
  return true;
}
// GLM's forged signal: while decoys fly and the scan has not told them apart. MSL-14 style electronic tracking can
// ignore it (frame.forgeryImmune, a flag for the 13th shop to set).
export const decoys=r=>r.units.filter(u=>u.type==='decoy'&&alive(u));
export const forging=r=>Boolean(r.mirror&&!r.frame.forgeryImmune&&!(r.mirror.identifiedUntil>r.time)&&
  alive(contact(r,glmId))&&decoys(r).some(u=>!u.untargetable));
// The lock wrapper (stage init): GLM cannot be acquired while the signal is forged; a lock that wanted her lands on the
// decoy nearest the line of sight. The hard toggle is the pilot's; the weapons follow whatever lock is shown.
export function wrapLock(r){
  const update=r.updateLock.bind(r);
  r.updateLock=(i,dt)=>{
    const g=forging(r)?contact(r,glmId):null,held=g?.untargetable;
    if(g)g.untargetable=true;
    try{update(i,dt);}finally{if(g)g.untargetable=held;}
    afterLock(r,g);
  };
}
function lineOffset(r,u){
  const a=r.actor,v=r.view,p=center(u),eye={x:a.x,y:a.y+(r.frame.sightHeight??a.center),z:a.z};
  const yaw=wrap(bearing(a,u)-v.yaw),pitch=Math.atan2(p.y-eye.y,horizontal(a,u))-v.pitch;
  return Math.hypot(yaw,pitch);
}
export function retarget(r,u){
  r.targetId=u.id;r.targetDistance=distance(center(r.actor),center(u));r.aimTime=0;r.occluded=0;
  r.fireControl={...freshLock(),hold:0};
  r.coverLock=null;
}
function afterLock(r,forgedFrom){
  const s=r.mirror;if(!s)return;
  // Mirror drone flash: the soft target stays clear while it lasts.
  if(!r.hard&&s.softOffUntil>r.time&&r.targetId)r.clearTarget();
  if(forgedFrom){
    const wanted=s.lockedGlm||r.hard&&!r.target;
    // The forced fix: a lock that sat on her (or a hard lock left empty by her) goes to the nearest decoy in view.
    if(wanted||r.targetId===glmId){
      const pick=decoys(r).filter(u=>!u.untargetable&&r.visible(r.actor,u)&&distance(center(u),center(r.actor))<(r.frame.captureRange??186))
        .sort((p,q)=>lineOffset(r,p)-lineOffset(r,q))[0];
      if(pick&&r.targetId!==pick.id){retarget(r,pick);s.forcedLocks=(s.forcedLocks??0)+1;r.emit('mirrorForgedLock',{id:pick.id,pos:center(pick),hard:Boolean(r.hard)});}
    }
    s.lockedGlm=false;
  }else s.lockedGlm=r.targetId===glmId;
  // The forged lock wobbles its own marker (the glass ring), the existing tell; nothing new on the HUD.
  const t=r.target,fc=r.fireControl;
  if(t?.type==='decoy'&&!t.untargetable&&fc&&fc.id===t.id){
    const k=mirrorRules.decoy.shake;
    fc.lagYaw=Math.sin(r.time*23.7)*k;fc.lagPitch=Math.cos(r.time*19.3)*k*.8;fc.lagAge=0;
  }
}

// --- warned lines (the drain beam uses the ER sight line system, as chapter 12's rail does) --------------------------
export const drainShotId='mirror-drain';
function aimPoint(a,lead){const p=center(a),v=a.travelVelocity??{x:a.vx,y:a.vy,z:a.vz};return {x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead};}
export const draining=r=>r.shotAnnouncements?.get(drainShotId)??null;
export function startDrain(r,u){
  const t=r.time,{tell,lock,damage,reach}=mirrorRules.drain;
  const shotRecord=announceShot(r,drainShotId,{sourceId:u.id,kind:'sniperFast',fire:t+tell,lockAt:t+tell-lock,origin:center(u),damage,
    directionWarning:true,lineReach:reach,sound:true,legacyStartCue:true,target:aimPoint(r.actor,tell)});
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+tell);u.mirrorAim=true;
  r.emit('counterAim',{id:u.id,pos:center(u)});
  r.emit('warning',{id:u.id,kind:'sniper',name:mirrorRules.drain.name,pos:center(u),windup:tell,announcedDamage:damage,aimFreeze:lock});
  r.emit('mirrorDrainTell',{id:u.id,pos:center(u),seconds:tell});
  return shotRecord;
}
export function advanceDrain(r,u){
  const s=r.shotAnnouncements?.get(drainShotId);
  if(!s||s.sourceId!==u.id)return null;
  const t=r.time,origin=center(u);
  if(t<s.lockAt)s.target=aimPoint(r.actor,s.fire-t);
  s.origin=origin;advanceAnnouncement(r,s);
  if(t+1e-9<s.fire)return null;
  const p=s.target,d=unit(p.x-origin.x,p.y-origin.y,p.z-origin.z),reach=s.lineReach;
  const end={x:origin.x+d.x*reach,y:origin.y+d.y*reach,z:origin.z+d.z*reach};
  const hit=r.trace(origin,end,[r.actor],.8,'enemy');
  const struck=hit.body===r.actor;
  let taken=0;
  if(struck){
    const a=r.actor,cast={received:0,at:t,weapon:{kind:'drain'}};
    r.hit(a,mirrorRules.drain.damage,mirrorRules.drain.impact,'enemy',hit.pos,1,'beam',origin,{bossAttack:cast},u.id);
    // Fairness: never below one quick boost (x1.5) and never the depleted lock; the take returns to her shield.
    const keep=Math.min(a.en,(r.frame.qb?.cost??300)*1.5);
    taken=Math.max(0,Math.min(mirrorRules.drain.drain,a.en-keep));
    a.en-=taken;
    // Her shield takes back what the beam drank (450 AP for a full 450 EN; less when the pilot had less to give).
    if(alive(u)){const heal=mirrorRules.drain.heal*(taken/mirrorRules.drain.drain);u.hp=Math.min(u.maxHp,u.hp+heal);}
    r.mirror.drained=(r.mirror.drained??0)+taken;r.mirror.drainFlowAt=t;
  }
  r.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:struck,dir:d,diameter:1.6});
  r.emit('enemyFire',{id:u.id,pos:origin,dir:d,action:'beam'});
  r.emit('mirrorDrain',{id:u.id,pos:origin,end:hit.pos,hit:struck,en:taken});
  endAnnouncement(r,drainShotId);u.mirrorAim=false;
  return {hit:struck,en:taken};
}

// --- zone A / B: drones, scouts, beacons -----------------------------------------------------------------------------
export function dronePilot(r,u,dt){
  const a=r.actor;
  if(!u.awake){
    const near=Math.abs(station(u.z)-station(a.z))<(u.wakeRange??190)||u.hurt>0;
    if(!near){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);u.y=(u.home?.y??u.y)+Math.sin(r.time*1.3+u.seed)*.6;return;}
    u.awake=r.time;u.jamAt=r.time+2+(u.groupIndex??0)%4;
  }
  flyEnemy(r,u,dt);
  // The mirror flash (원안 '미러 교란 드론'): a soft lock drops for a moment.
  if(r.time>=(u.jamAt??Infinity)&&distance(center(u),center(a))<mirrorRules.jam.range&&r.visible(u,a)){
    u.jamAt=r.time+mirrorRules.jam.every;
    const jammed=jamLock(r,mirrorRules.jam.block,{release:true});
    r.emit('mirrorJam',{id:u.id,pos:center(u),jammed});
  }
  updateVolley(r,u,dt,droneVolley);
}
export function scoutPilot(r,u,dt){
  const a=r.actor;
  if(!u.awake){
    if(station(a.z)<station(u.z)-200&&!(u.hurt>0)){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);u.y=(u.home?.y??u.y)+Math.sin(r.time+u.seed)*.5;return;}
    u.awake=r.time;
  }
  flyEnemy(r,u,dt);
  updateVolley(r,u,dt,scoutVolley);
}

// --- the duel ----------------------------------------------------------------------------------------------------------
const phaseOf=u=>u.bossCombatPhase??1;
export function holdShared(u,until){
  const brain=u.duelCombat;
  if(brain){brain.nextAttack=Math.max(brain.nextAttack??0,until);brain.laserAt=Math.max(brain.laserAt??0,until+1.5);}
}
const heavyOpen=r=>r.time>=(r.mirror.heavyAt??0)&&r.time>=(r.nextBossHeavy??0)&&!r.actor.stagger;
const takeHeavy=(r,until)=>{r.mirror.heavyAt=until+mirrorRules.heavyGap;r.nextBossHeavy=Math.max(r.nextBossHeavy??0,until+1.2);};
// Move inside the basin (the crater holds; this keeps the frames off the wall).
export function drive(r,u,yaw,speed,rise,dt,margin=14){
  const x=u.x,y=u.y,z=u.z;
  const k=Math.min(1,cap/Math.max(1,Math.hypot(speed,rise)));speed*=k;rise*=k;
  moveBody(u,Math.sin(yaw)*speed,-Math.cos(yaw)*speed,dt,r.stage);
  u.y=clamp(u.y+rise*dt,terrainHeight(u,r.stage),flightCeiling(u,r.stage));
  const d=basinRange(u),max=basin.radius-margin;
  if(d>max){u.x=basin.x+(u.x-basin.x)*max/d;u.z=basin.z+(u.z-basin.z)*max/d;}
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
}
// GLM's mirror cannon: one real round (580, warned), every decoy aims with her and throws a reflection.
function beginCannon(r,u){
  const t=r.time,{tell,name}=mirrorRules.cannon;
  u.mirrorAttack={kind:'cannon',start:t,fire:t+tell,until:t+tell+.5};u.mirrorAim=true;
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+tell);
  takeHeavy(r,t+tell);holdShared(u,t+tell+.8);
  r.emit('warning',{id:u.id,kind:'cannon',name,pos:center(u),windup:tell,announcedDamage:mirrorRules.cannon.damage});
  for(const v of decoys(r))v.mirrorAim=true;
  r.emit('mirrorCannonTell',{id:u.id,pos:center(u),decoys:decoys(r).length});
}
function fireCannon(r,u){
  const a=r.actor,c=mirrorRules.cannon,origin=center(u),lead=distance(origin,center(a))/(c.speed*.42);
  const p=aimPoint(a,Math.min(1.2,lead*.85)),dir=unit(p.x-origin.x,p.y-origin.y,p.z-origin.z);
  const round=r.shot('enemy',origin,dir,c.speed,c.damage,c.impact,c.reach,'enemy',null,0);
  round.ownerId=u.id;round.mirrorCannon=true;
  r.emit('enemyFire',{id:u.id,pos:origin,dir,action:'rapid'});
  // The decoys' reflections: a flash and a tracer line only (they are holograms).
  const ghosts=decoys(r).map(v=>{v.mirrorAim=false;const o=center(v);return {from:o,dir:unit(p.x-o.x,p.y-o.y,p.z-o.z)};});
  r.mirror.reflections=[...(r.mirror.reflections??[]).filter(g=>r.time-g.at<.5),...ghosts.map(g=>({...g,at:r.time}))];
  r.emit('mirrorCannon',{id:u.id,pos:origin,ghosts:ghosts.length});
  u.mirrorAim=false;
}
// 원안 ① three decoys split off her (chapter 4's flash rings), the lock is forced onto one of them.
export const decoyIds=Array.from({length:90},(_,i)=>'mirror-decoy-'+(i+1));
export function deployDecoys(r,u){
  const s=r.mirror,t=r.time,{decoy}=mirrorRules;
  if(s.decoyAt==null){if(s.t04Done==null)return false;s.decoyAt=Math.max(s.t04Done,s.duelAt)+decoy.first;}
  if(t<s.decoyAt||u.mirrorAttack)return false;
  s.decoyAt=t+decoy.every;s.deploys=(s.deploys??0)+1;
  u.mirrorFlare=true;s.flareUntil=t+1.1;
  for(const v of decoys(r))v.departed=true;
  const identified=s.identifiedUntil>t,units=[],yaw=bearing(r.actor,u);
  for(let k=0;k<decoy.count;k++){
    const id=decoyIds[s.serial=(s.serial??0)]??null;if(!id)break;s.serial++;
    const ang=yaw+Math.PI/2+(k-1)*1.05,off=decoy.offset*(k===1?1.25:1);
    const p={x:u.x+Math.cos(ang)*off,z:u.z+Math.sin(ang)*off};
    const d=basinRange(p),max=basin.radius-16;if(d>max){p.x=basin.x+(p.x-basin.x)*max/d;p.z=basin.z+(p.z-basin.z)*max/d;}
    const y=clamp(u.y+(k-1)*6,F+8,F+70);
    units.push({id,type:'decoy',x:p.x,z:p.z,altitude:y,y,home:{x:p.x,y,z:p.z},decoySlot:k,dropped:true});
  }
  if(units.length)r.spawnFlight({id:'mirror-decoys',units});
  for(const e of units){const v=contact(r,e.id);if(v){v.role='projection';v.decoyUntil=t+decoy.life;v.decoySlot=e.decoySlot;v.bounty=0;
    if(identified)v.untargetable=true;}}
  r.flashUntil=t+.85;r.echoes=[...units.map(e=>({x:e.x,y:e.y+u.center,z:e.z})),{x:u.x,y:u.y+u.center,z:u.z}];
  r.emit('mirrorDecoys',{id:u.id,pos:center(u),count:units.length,identified,first:s.deploys===1});
  return true;
}
export function decoyPilot(r,u,dt){
  const boss=contact(r,glmId),t=r.time;
  if(!alive(boss)||t>=(u.decoyUntil??0)){u.departed=true;return true;}
  // Hold a triangle around her across the pilot's line of sight, drifting so the four read as separate frames.
  const yaw=bearing(r.actor,boss),k=u.decoySlot??0,ang=yaw+Math.PI/2+(k-1)*1.05,off=mirrorRules.decoy.offset*(k===1?1.25:1)+4*Math.sin(t*1.6+k);
  const goal={x:boss.x+Math.cos(ang)*off,z:boss.z+Math.sin(ang)*off};
  const d0=basinRange(goal),max=basin.radius-16;if(d0>max){goal.x=basin.x+(goal.x-basin.x)*max/d0;goal.z=basin.z+(goal.z-basin.z)*max/d0;}
  const dx=goal.x-u.x,dz=goal.z-u.z,d=Math.hypot(dx,dz),pace=Math.min(cap*.95,d*3);
  const x=u.x,y=u.y,z=u.z;
  if(d>.05)moveBody(u,dx/d*pace,dz/d*pace,dt,r.stage);
  u.y+=(clamp(boss.y+(k-1)*6,F+8,F+80)-u.y)*Math.min(1,dt*3);
  u.yaw=boss.yaw;u.mirrorFlare=boss.mirrorFlare;
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
  return true;
}
// Scan (X / interact) during the duel: the real signal is held 12 s, the decoys show hollow (amber) and cannot be locked.
export function scanDuel(r){
  const s=r.mirror,u=contact(r,glmId);
  if(!s||s.duelAt==null||!alive(u))return false;
  if(distance(center(u),center(r.actor))>(r.frame.stats?.scanRange??260)*1.2)return false;
  s.identifiedUntil=r.time+mirrorRules.scanSeconds;s.scans=(s.scans??0)+1;
  const live=decoys(r);
  for(const v of live)v.untargetable=true;
  if(r.target?.type==='decoy')r.clearTarget();
  // 원안 '60초 내 첫 분신 간파': decoys up and seen through within 60 s of the duel.
  if(live.length&&s.seenAt==null&&r.time-s.duelAt<=mirrorRules.seenWithin){s.seenAt=r.time;r.zones.add('mirror-seen');}
  r.emit('mirrorScan',{id:u.id,pos:center(u),decoys:live.length});
  return true;
}
export function glmPilot(r,u,dt){
  const a=r.actor,t=r.time;
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  const attack=u.mirrorAttack;
  if(attack){u.vx=u.vy=u.vz=0;u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-5*dt,5*dt));return true;}
  // Mid range, a little above the pilot, circling; she stays on the far side of the basin from Kimi when she can.
  const range=horizontal(u,a),desired=58,face=bearing(u,a);
  const radial=clamp((range-desired)/22,-1,1),side=u.flight.side||1;
  const yaw=face+Math.atan2(side*.9,radial);
  const lift=clamp((Math.max(F+10,a.y+6)-u.y)*1.2,-10,10);
  drive(r,u,yaw,u.spec.speed*.88,lift,dt);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3*dt,3*dt));
  if(Math.sin(t*.41+u.seed)>.985)u.flight.side=-side;
  return true;
}
// GLM's own clock: the cannon cycle and the decoys (the shared AI pilot casts in between).
export function glmDuel(r,u,dt){
  const s=r.mirror,a=r.actor,t=r.time;
  if(u.stagger>0)return;
  if(t>(s.flareUntil??0))u.mirrorFlare=false;
  const attack=u.mirrorAttack;
  if(attack?.kind==='cannon'){
    if(!attack.fired&&t>=attack.fire){attack.fired=true;fireCannon(r,u);openBoss(r,u,'recovery',.9);}
    if(t>=attack.until)u.mirrorAttack=null;
    return;
  }
  if(deployDecoys(r,u)&&s.deploys===1)s.t05=true;
  s.cannonAt??=(s.unmaskAt??s.duelAt)+mirrorRules.cannon.first;
  const busy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(t>=s.cannonAt&&!busy&&heavyOpen(r)&&r.visible(u,a)&&!(u.bossOpeningUntil>t)){
    beginCannon(r,u);s.cannonAt=t+mirrorRules.cannon.cycle[phaseOf(u)-1];
  }
}
export function kimiPilot(r,u,dt){
  const a=r.actor,t=r.time,s=r.mirror;
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  // The descent (T-04): from high over the rim down into her band.
  if(u.descending){
    const goal=F+mirrorRules.hover.high;
    u.vx=u.vz=0;u.y=Math.max(goal,u.y-34*dt);u.vy=-34;
    if(u.y<=goal+.01){u.descending=false;u.vy=0;r.emit('mirrorKimiLanded',{id:u.id,pos:center(u)});}
    u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-3*dt,3*dt));
    return true;
  }
  const attack=u.mirrorAttack;
  if(attack){u.vx=u.vy=u.vz=0;u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-5*dt,5*dt));return true;}
  // Circle the basin centre on her ring, opposite GLM, keeping her distance from the pilot; bob in her band.
  const h=mirrorRules.hover,glm=contact(r,glmId);
  const around=Math.atan2(u.x-basin.x,u.z-basin.z),dir=u.flight.side||1;
  let goalAng=around+dir*.35;
  if(alive(glm)){const opp=Math.atan2(glm.x-basin.x,glm.z-basin.z)+Math.PI;goalAng+=clamp(wrap(opp-goalAng),-.25,.25);}
  const goal={x:basin.x+Math.sin(goalAng)*h.ring,z:basin.z+Math.cos(goalAng)*h.ring};
  // Not over the pilot: push out to `keep` metres.
  const off=horizontal(goal,a);
  if(off<h.keep){const away=bearing(a,goal);goal.x=a.x+Math.sin(away)*h.keep;goal.z=a.z-Math.cos(away)*h.keep;}
  // With GLM down she keeps to the low half of her band (+90~+115 m): alone, she presses the duel from closer.
  const span=alive(glm)?h.high-h.low:(h.high-h.low)*.5;
  const band=F+h.low+span*(.5+.5*Math.sin(t*.27+u.seed));
  const dx=goal.x-u.x,dz=goal.z-u.z,d=Math.hypot(dx,dz);
  drive(r,u,Math.atan2(dx,-dz),Math.min(u.spec.speed*.9,d*1.4),clamp((band-u.y)*1.1,-12,12),dt,18);
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-3*dt,3*dt));
  if(Math.sin(t*.33+u.seed)>.99)u.flight.side=-dir;
  return true;
}
// Kimi's clock: the shuriken volley and the drain beam (first drain after T-05, so T-06 lands on it: R-12).
export function kimiDuel(r,u,dt){
  const s=r.mirror,a=r.actor,t=r.time;
  if(u.stagger>0||u.descending)return;
  // Her band holds even when the shared AI's boosts move her.
  const low=F+mirrorRules.hover.low,high=F+mirrorRules.hover.high;
  if(u.y<low-4)u.y=Math.min(low,u.y+18*dt);
  else if(u.y>high+4)u.y=Math.max(high,u.y-18*dt);
  const attack=u.mirrorAttack;
  if(attack?.kind==='drain'){
    const done=advanceDrain(r,u);
    if(done){openBoss(r,u,'recovery',1.0);if(!s.firstDrain){s.firstDrain=t;r.zones.add('mirror-drain');}}
    if(t>=attack.until&&!draining(r))u.mirrorAttack=null;
    return;
  }
  if(attack?.kind==='shuriken'){
    while(attack.index<attack.count&&t>=attack.next){throwShuriken(r,u,attack.index);attack.index++;attack.next+=mirrorRules.shuriken.interval;}
    if(attack.index>=attack.count&&t>=attack.until){u.mirrorAttack=null;u.mirrorThrow=false;}
    return;
  }
  const busy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(busy||u.bossOpeningUntil>t||!r.visible(u,a))return;
  s.drainAt??=null;
  if(s.drainAt==null&&(s.radioDone??0)>=5)s.drainAt=t+mirrorRules.drain.first;
  if(s.drainAt!=null&&t>=s.drainAt&&heavyOpen(r)&&!draining(r)){
    const shotRecord=startDrain(r,u);
    u.mirrorAttack={kind:'drain',start:t,until:shotRecord.fire+.6};
    takeHeavy(r,shotRecord.fire);holdShared(u,shotRecord.fire+.8);
    s.drainAt=t+mirrorRules.drain.cycle;
    return;
  }
  s.shurikenAt??=s.kimiAt+mirrorRules.shuriken.first;
  if(t>=s.shurikenAt){
    const c=mirrorRules.shuriken;
    u.mirrorAttack={kind:'shuriken',start:t,next:t+c.tell,index:0,count:c.count,until:t+c.tell+c.count*c.interval+.3};
    u.mirrorThrow=true;u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);holdShared(u,t+c.tell+1);
    r.emit('warning',{id:u.id,kind:'barrage',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage});
    s.shurikenAt=t+c.cycle[phaseOf(u)-1];
  }
}
const shurikenWeapon={kind:'missile',turnRate:mirrorRules.shuriken.turnRate,ignition:mirrorRules.shuriken.ignition,
  guidanceSeconds:mirrorRules.shuriken.guidanceSeconds,terminalDistance:mirrorRules.shuriken.terminalDistance,
  trackingRange:mirrorRules.shuriken.trackingRange,maxTurnAngle:mirrorRules.shuriken.maxTurnAngle,
  seekerFov:mirrorRules.shuriken.seekerFov,trail:'spark',tracer:true};
function throwShuriken(r,u,index){
  const c=mirrorRules.shuriken,a=r.actor,origin=center(u),yaw=bearing(u,a);
  // A fan that the guidance then pulls in: each round leaves a little wider than the last.
  const spread=(index-(c.count-1)/2)*.22,p=center(a);
  const aim={x:p.x+Math.cos(yaw)*spread*30,y:p.y+6,z:p.z+Math.sin(yaw)*spread*30};
  const dir=unit(aim.x-origin.x,aim.y-origin.y,aim.z-origin.z);
  const round=r.shot('enemy',origin,dir,c.speed,c.damage,c.impact,c.reach,'missile',a.id,0,0,shurikenWeapon);
  Object.assign(round,{ownerId:u.id,mirrorShuriken:true});
  if(index===0)r.emit('enemyFire',{id:u.id,pos:origin,dir,action:'missile'});
  r.emit('mirrorShuriken',{id:u.id,pos:origin,index});
}
// The forged Claude: the first hit (or 15 s) shatters the hologram; GLM stands where it stood (the stage's wave on the
// 'mirror-unmask' zone spawns her at the basin centre, the hologram's place; the hit carries on to her AP there).
export function unmask(r,reason){
  const s=r.mirror,m=contact(r,mimicId);
  if(s.unmaskAt!=null)return false;
  s.unmaskAt=r.time;
  const p=m?{x:m.x,y:m.y,z:m.z}:{x:basin.x,y:F+6,z:basin.z};
  if(m)m.departed=true;
  s.shards={x:p.x,y:p.y+5.8,z:p.z,at:r.time};
  r.flashUntil=r.time+.85;r.echoes=[{x:p.x,y:p.y+5.8,z:p.z}];
  r.emit('mirrorUnmask',{id:glmId,pos:{x:p.x,y:p.y+5.8,z:p.z},reason});
  return true;
}
// Kimi drops out of the night sky (T-04): the stage's wave on the 'mirror-kimi' zone spawns her high over the far rim.
export function dropKimi(r){
  const s=r.mirror;
  if(s.kimiAt!=null)return false;
  s.kimiAt=r.time;
  r.emit('mirrorKimiDrop',{id:kimiId,pos:{x:basin.x,y:F+186,z:basin.z-mirrorRules.hover.ring}});
  return true;
}
// A frame the waves just stood up: GLM takes the hologram's hit, Kimi starts her descent (not on a resume).
export function standUp(r,u){
  if(u.mirrorUp)return;
  u.mirrorUp=true;u.yaw=bearing(u,r.actor);
  const s=r.mirror;
  if(u.id===glmId&&s.unmaskDamage&&!s.resumeDown){u.hp=Math.max(1,u.hp-s.unmaskDamage);s.unmaskDamage=0;}
  if(u.id===kimiId&&!s.resumeDown)u.descending=true;
}
export const rimInk=ink;
