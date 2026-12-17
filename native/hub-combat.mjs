// S12-A chapter 12 combat: the neutral hub's roster, the 0.9 s warned rail sniper (the ER emplacement's announced sight
// line, as chapter 7's Claude uses it), the recon drones' laser markers, the research guards' ECM pulses, the four
// jammer towers, and the Exaone duel (AI pilot T4): rail snipes with a 1.1 s recoil stop, the Tri-Wing e-war ring every
// 20 s (the soft lock drops, two afterimages; chapter 4's Midjourney jam and echo flash; the hard lock is never
// released, user rule L3), the 80 m back-boost kite, and the AP 35% ceasefire (원안 '35% 정전 컷신').
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {advanceAnnouncement,announceShot,endAnnouncement} from '../engine/announced-shots.mjs';
import {lockLostSeconds} from '../engine/armament.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {droneModel,exaoneModel,guardModel} from './exaone-kit.mjs';
import {cap,dome,domeRange,floorY,ink,perch,station} from './hub-layout.mjs';

export const exaoneId='hub-exaone',perchId='hub-perch';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s12-t'+String(n).padStart(2,'0'));

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 3.1: recon drone pulse 75, guard e-war pulse gun 165.
export const droneVolley=shot(75,96,300,26,{count:2,interval:.16,windup:.55});
export const guardVolley=shot(165,118,330,70,{count:2,interval:.2,windup:.7});
const marker={unarmed:true,speed:0,altitude:0,volley:null,flightRole:'fixed'};
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.67,rotation:[]},{at:.33,rotation:[]}]};
export const hubRules={
  // 원안 ① 엘리시온 초장거리 레일 스나이퍼 920, 0.9 s sight line, instant hit; ER lock (the line freezes) 0.5 s before.
  sniper:{name:'엘리시온 레일 스나이퍼',tell:.9,lock:.5,damage:920,impact:300,reach:340,recoil:1.1,cycle:[6.2,5.2,4.4],first:6},
  // Zone A: the hub perch fires its warned line at an exposed pilot; a drone's finished marker calls it at once.
  perch:{every:11,first:2,warnMiss:9,reach:900},
  marker:{name:'레이저 마커',charge:1.8,range:160,cool:6},
  // 원안 ② 20 s ring: soft lock off, two afterimages (scan tells them apart).
  // The first ring follows T-04 (1 s after it ends, so T-05 lands on it: R-12), then every 20 s.
  ring:{name:'삼익 전자전 교란 링',every:20,first:1,release:1.4,block:1.6,decoys:2,life:7,hp:600,offset:26},
  // 원안 ③ back-boost kite: at close range, 80 m back and up, then the air snipe.
  kite:{range:46,back:80,rise:20,cooldown:6.5},
  scanSeconds:12,
  ecm:{every:9,range:95,block:1.4},
  jam:{every:5,range:140,block:.8},
  retreat:7980,
};
export const hubEnemies={
  drone:frame('drone','중립 정찰 드론',droneModel,1300,350,{center:1.8,radius:2.4,speed:19,cycle:2.6,range:46,volley:droneVolley,damage:75}),
  guard:frame('spam','연구 경비 이각기',guardModel,5800,1420,{center:3.0,radius:3.4,speed:14,cycle:3.0,range:40,flightRole:'heavy',
    altitude:0,volley:guardVolley,damage:165}),
  // Facility target: the field draws the mast; the unit (its hit sphere is the emitter head above the mast top) carries AP,
  // lock and the HUD row.
  jammer:frame('spam','전자전 재머 타워','observatory-relay',2600,99999,{...marker,center:36,radius:4.2,hullScale:.02}),
  // 원안 3.2: AP 22,800 · ACS 2,550, the duel ends at 35% (7,980 = retreatAP; the registry length scales the band above it).
  exaone:frame('spam','엑사원 · 트라이-윙 엘리시온',exaoneModel,22800,2550,{boss:emptyBoss,retreatAP:hubRules.retreat,speed:40,
    staggerDuration:1.2,directMultiplier:1.8,impactRecovery:190,center:4.3,radius:4.6,hullScale:1.0,markerColor:0xf472b6}),
  // Afterimages: the same frame; the scan marks them (they are not counted as kills: role projection).
  echo:frame('spam','엑사원 · 트라이-윙 엘리시온',exaoneModel,hubRules.ring.hp,99999,{center:4.3,radius:4.6,speed:40,unarmed:true,volley:null}),
  // Zone A: Exaone on the hub's crown, out of lock range; she only fires the warned line.
  perch:frame('spam','엑사원 · 트라이-윙 엘리시온',exaoneModel,22800,99999,{center:4.3,radius:4.6,speed:0,unarmed:true,volley:null}),
};
export const hubBounties={drone:2400,guard:6800,jammer:0,exaone:0,echo:0,perch:0};

// --- lock interference ---------------------------------------------------------------------------------------------
// A jam blocks the FCS second-stage lock; with `release` the soft lock drops for that time (the stage wraps updateLock).
// A hard lock is never touched (user rule L3); HD-05 style immunity reads frame.jamImmune.
export function jamLock(r,seconds,{release=false}={}){
  if(r.frame.jamImmune||r.hard)return false;
  const d=seconds*(r.frame.opticalResistance??1);
  r.lockBlockedUntil=Math.max(r.lockBlockedUntil??0,r.time+d);
  if(r.fireControl)Object.assign(r.fireControl,{phase:'lost',elapsed:0,progress:0,ring:null,hold:lockLostSeconds*(r.frame.opticalResistance??1)});
  if(release&&r.hub)r.hub.softOffUntil=Math.max(r.hub.softOffUntil??0,r.time+d);
  return true;
}

// --- the warned rail line (ER emplacement sight line) --------------------------------------------------------------
export const snipeId='hub-snipe';
function aimPoint(a,lead){const p=center(a),v=a.travelVelocity??{x:a.vx,y:a.vy,z:a.vz};return {x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead};}
export function startSnipe(r,u,{miss=0,reach=hubRules.sniper.reach,origin=center(u)}={}){
  const t=r.time,{tell,lock,damage}=hubRules.sniper;
  const target=aimPoint(r.actor,tell);
  const shotRecord=announceShot(r,snipeId,{sourceId:u.id,kind:'sniperFast',fire:t+tell,lockAt:t+tell-lock,origin,damage:miss?0:damage,
    directionWarning:true,lineReach:reach,sound:true,legacyStartCue:true,target,miss});
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+tell);u.hubAim=true;
  r.emit('counterAim',{id:u.id,pos:origin});
  r.emit('warning',{id:u.id,kind:'sniper',name:hubRules.sniper.name,pos:origin,windup:tell,announcedDamage:miss?0:damage,aimFreeze:lock});
  r.emit('hubSnipeTell',{id:u.id,pos:origin,seconds:tell,miss:Boolean(miss)});
  return shotRecord;
}
// Each frame: the line follows the pilot until the lock, then holds; at `fire` the rail hits whatever stands on it.
export function advanceSnipe(r,u,origin=center(u)){
  const s=r.shotAnnouncements?.get(snipeId);
  if(!s||s.sourceId!==u.id)return null;
  const t=r.time;
  if(t<s.lockAt)s.target=aimPoint(r.actor,s.fire-t);
  if(s.miss&&!s.offset){
    // The first warning shot is placed beside the pilot on purpose (원안 T-02 '정중히 거절').
    const yaw=bearing(origin,s.target)+Math.PI/2;s.offset=true;
    s.target={x:s.target.x+Math.sin(yaw)*s.miss,y:s.target.y+2,z:s.target.z-Math.cos(yaw)*s.miss};
  }
  s.origin=origin;advanceAnnouncement(r,s);
  if(t+1e-9<s.fire)return null;
  const p=s.target,d=unit(p.x-origin.x,p.y-origin.y,p.z-origin.z),reach=s.lineReach;
  const end={x:origin.x+d.x*reach,y:origin.y+d.y*reach,z:origin.z+d.z*reach};
  const hit=r.trace(origin,end,s.miss?[]:[r.actor],.7,'enemy');
  const cast={received:0,at:t,weapon:{kind:'sniper'}};
  if(hit.body===r.actor)r.hit(r.actor,hubRules.sniper.damage,hubRules.sniper.impact,'enemy',hit.pos,1,'beam',origin,{bossAttack:cast},u.id);
  r.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:hit.body===r.actor,dir:d,diameter:1.4});
  r.emit('enemyFire',{id:u.id,pos:origin,dir:d,action:'beam'});
  r.emit('hubSnipe',{id:u.id,pos:origin,end:hit.pos,hit:hit.body===r.actor,miss:Boolean(s.miss)});
  endAnnouncement(r,snipeId);u.hubAim=false;
  return {hit:hit.body===r.actor,end:hit.pos};
}
export const sniping=r=>r.shotAnnouncements?.get(snipeId)??null;

// --- zone A: the perch and the drones' markers ----------------------------------------------------------------------
export function perchOrigin(){return {x:perch.x,y:perch.height+4.3+1.2,z:perch.z-4};}
// The hub's line reaches a pilot it can see (rock pillars and the canyon floor break it).
export function perchSees(r){
  const o=perchOrigin(),a=center(r.actor);
  return distance(o,a)<hubRules.perch.reach&&r.visible({...o,y:o.y-4.3,center:4.3,radius:1},r.actor);
}
export function dronePilot(r,u,dt){
  const s=r.hub,a=r.actor;
  if(!u.awake){
    const near=Math.abs(station(u.z)-station(a.z))<(u.wakeRange??190)||u.hurt>0;
    if(!near){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);u.y=(u.home?.y??u.y)+Math.sin(r.time*1.3+u.seed)*.6;return;}
    u.awake=r.time;u.markCool=r.time+1.5+(u.groupIndex??0)%3;
  }
  flyEnemy(r,u,dt);
  // The marker: a steady laser from the drone onto the pilot; when it completes, the hub fires (if no line is out).
  const d=distance(center(u),center(a)),sees=d<hubRules.marker.range&&r.visible(u,a);
  if(u.marking!=null){
    if(!sees||s.ceaseAt!=null){u.marking=null;u.markCool=r.time+2;}
    else if(r.time-u.marking>=hubRules.marker.charge){
      u.marking=null;u.markCool=r.time+hubRules.marker.cool;s.markedUntil=r.time+1.2;
      r.emit('hubMarked',{id:u.id,pos:center(a)});
    }
  }else if(sees&&r.time>=(u.markCool??0)&&!r.units.some(v=>v!==u&&v.marking!=null&&alive(v))){
    u.marking=r.time;
    r.emit('hubMarker',{id:u.id,pos:center(u),seconds:hubRules.marker.charge});
  }
  if(u.marking==null)updateVolley(r,u,dt,droneVolley);
}
// --- zone B: guards and jammers -------------------------------------------------------------------------------------
export function guardPilot(r,u,dt){
  const a=r.actor;
  if(!u.awake){
    if(station(a.z)<station(u.z)-210&&!(u.hurt>0)){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);return;}
    u.awake=r.time;u.ecmAt=r.time+3+(u.groupIndex??0)*1.3;
  }
  flyEnemy(r,u,dt);
  // Ground walkers: never above 3 m off the hall floor.
  u.y=Math.min(u.y,terrainHeight(u,r.stage)+3);
  // ECM pulse (원안 'ECM 교란탄'): a ring from the gun that drops a soft lock for a moment.
  if(r.time>=(u.ecmAt??Infinity)&&distance(center(u),center(a))<hubRules.ecm.range&&r.visible(u,a)){
    u.ecmAt=r.time+hubRules.ecm.every;
    const jammed=jamLock(r,hubRules.ecm.block,{release:true});
    r.emit('hubEcm',{id:u.id,pos:center(u),jammed});
  }
  updateVolley(r,u,dt,guardVolley);
}
export function jammerPulse(r,u){
  const a=r.actor;
  if(r.time<(u.jamAt??(u.jamAt=r.time+2+(u.groupIndex??0))))return;
  u.jamAt=r.time+hubRules.jam.every;
  const top={x:u.x,y:u.y+u.center,z:u.z};
  if(distance(top,center(a))>hubRules.jam.range)return;
  const jammed=jamLock(r,hubRules.jam.block,{release:true});
  r.emit('hubJam',{id:u.id,pos:top,jammed});
}

// --- the Exaone duel ------------------------------------------------------------------------------------------------
const drive=(r,u,yaw,speed,rise,dt)=>{
  const x=u.x,y=u.y,z=u.z;
  const k=Math.min(1,cap/Math.max(1,Math.hypot(speed,rise)));speed*=k;rise*=k;
  moveBody(u,Math.sin(yaw)*speed,-Math.cos(yaw)*speed,dt,r.stage);
  u.y=clamp(u.y+rise*dt,terrainHeight(u,r.stage),flightCeiling(u,r.stage));
  // Inside the dome drum.
  const d=domeRange(u),max=dome.radius-12;
  if(d>max){u.x=dome.x+(u.x-dome.x)*max/d;u.z=dome.z+(u.z-dome.z)*max/d;}
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
};
export function holdShared(u,until){
  const brain=u.duelCombat;
  if(brain){brain.nextAttack=Math.max(brain.nextAttack??0,until);brain.laserAt=Math.max(brain.laserAt??0,until+1.5);}
}
const phaseOf=u=>u.bossCombatPhase??1;
// One of her own moves runs at a time (u.hubAttack): aim -> recoil, or the kite.
function beginSnipe(r,u){
  const shotRecord=startSnipe(r,u);
  u.hubAttack={kind:'snipe',start:r.time,fire:shotRecord.fire,until:shotRecord.fire+hubRules.sniper.recoil};
  holdShared(u,u.hubAttack.until+.3);
}
function beginKite(r,u){
  const a=r.actor,away=bearing(a,u);
  // Turn the back-boost off the wall: the candidate heading with the most room inside the drum.
  let best=away,room=-Infinity;
  for(const off of [0,.5,-.5,1,-1]){
    const yaw=away+off,end={x:u.x+Math.sin(yaw)*hubRules.kite.back,z:u.z-Math.cos(yaw)*hubRules.kite.back};
    const left=dome.radius-12-domeRange(end);if(left>room){room=left;best=yaw;}
  }
  u.hubAttack={kind:'kite',start:r.time,yaw:best,until:r.time+hubRules.kite.back/cap+.15,from:{x:u.x,z:u.z}};
  u.kiteReady=r.time+hubRules.kite.cooldown;
  holdShared(u,u.hubAttack.until+.6);
  r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(best),dz:-Math.cos(best)});
  r.emit('hubKite',{id:u.id,pos:center(u)});
}
export function exaonePilot(r,u,dt){
  const s=r.hub,a=r.actor,t=r.time;
  if(u.hubCease){
    // Ceasefire: she lowers the rail and faces the pilot; at T-09 she climbs out through the broken vault.
    u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-1.5*dt,1.5*dt));
    // She rises under the vault and leaves in her own e-war flash (the afterimage rings), not through the shell.
    if(u.departing){u.vy=Math.min(9,(u.vy??0)+6*dt);u.y=Math.min(flightCeiling(u,r.stage)-1,u.y+u.vy*dt);u.vx=u.vz=0;
      if(t>=u.departing){u.departed=true;r.flashUntil=t+.85;r.echoes=[-9,0,9].map(k=>({x:u.x+k,y:u.y+u.center,z:u.z}));
        r.emit('hubExaoneGone',{id:u.id,pos:center(u)});}}
    else{u.vx=u.vy=u.vz=0;u.y+=(Math.max(floorY+14,u.y)-u.y)*Math.min(1,dt*1.5);}
    return true;
  }
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  const attack=u.hubAttack;
  if(attack?.kind==='kite'){
    const left=attack.until-t;
    drive(r,u,attack.yaw,cap*.98,left>.35?hubRules.kite.rise/(attack.until-attack.start):0,dt);
    u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-6*dt,6*dt));
    if(t>=attack.until){u.hubAttack=null;
      // The air snipe straight after the kite (원안 '후방 80m 이탈 후 공중 저격').
      if(!sniping(r)&&r.visible(u,a))beginSnipe(r,u);}
    return true;
  }
  if(attack?.kind==='snipe'){
    // Aiming and the recoil stop: she holds still (원안 '저격 사격 직후의 1.1초 반동 정지').
    u.vx=u.vy=u.vz=0;u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-5*dt,5*dt));
    return true;
  }
  // Default flight (the shared AI pilot moves her while it casts): keep the sniper range, above the pilot, circling.
  const range=horizontal(u,a),desired=84,face=bearing(u,a);
  const radial=clamp((range-desired)/24,-1,1),side=u.flight.side||1;
  const yaw=face+Math.atan2(side*.9,radial);
  const lift=clamp((Math.max(floorY+18,a.y+12)-u.y)*1.2,-10,10);
  drive(r,u,yaw,u.spec.speed*.9,lift,dt);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3*dt,3*dt));
  if(Math.sin(t*.37+u.seed)>.985)u.flight.side=-side;
  return true;
}
// Duel clock (runs in the stage update every frame, whoever drives the hull this frame).
export function exaoneDuel(r,u,dt){
  const s=r.hub,a=r.actor,t=r.time;
  if(u.hubCease||u.stagger>0)return;
  const attack=u.hubAttack;
  if(attack?.kind==='snipe'){
    const done=advanceSnipe(r,u);
    if(done){
      openBoss(r,u,'recovery',hubRules.sniper.recoil);
      r.emit('hubRecoil',{id:u.id,pos:center(u),seconds:hubRules.sniper.recoil});
    }
    if(t>=attack.until&&!sniping(r))u.hubAttack=null;
    return;
  }
  if(attack)return;
  const range=horizontal(u,a);
  // The kite answers a pilot inside 46 m (not during her own recoil window).
  if(range<hubRules.kite.range&&t>=(u.kiteReady??0)&&!(u.bossOpeningUntil>t)){beginKite(r,u);return;}
  s.snipeAt??=s.duelAt+hubRules.sniper.first;
  const brainBusy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(t>=s.snipeAt&&!brainBusy&&!sniping(r)&&r.visible(u,a)&&!(u.bossOpeningUntil>t)){
    beginSnipe(r,u);s.snipeAt=t+hubRules.sniper.cycle[phaseOf(u)-1];
  }
}
// 원안 ② the Tri-Wing ring: soft lock off (unless the scan holds the real signal), two afterimages beside her.
export const echoIds=Array.from({length:60},(_,i)=>'hub-echo-'+(i+1));
export function triWingRing(r,u){
  const s=r.hub,t=r.time,{ring}=hubRules;
  if(s.ringAt==null){if(s.t04Done==null)return false;s.ringAt=Math.max(s.t04Done,s.duelAt)+ring.first;}
  if(t<s.ringAt||u.hubCease)return false;
  s.ringAt=t+ring.every;s.rings=(s.rings??0)+1;
  u.hubRing=true;s.ringFlashUntil=t+.9;
  const identified=s.identifiedUntil>t;
  const released=!identified&&jamLock(r,ring.release,{release:true});
  // Old afterimages fade; two new ones split off her, mirrored left and right.
  for(const v of r.units)if(v.type==='echo'&&alive(v))v.departed=true;
  const units=[],yaw=bearing(r.actor,u);
  for(const side of [-1,1]){
    const id=echoIds[s.echoes=(s.echoes??0)]??null;if(!id)break;s.echoes++;
    const p={x:u.x+Math.cos(yaw)*side*ring.offset,z:u.z+Math.sin(yaw)*side*ring.offset};
    const d=domeRange(p),max=dome.radius-14;if(d>max){p.x=dome.x+(p.x-dome.x)*max/d;p.z=dome.z+(p.z-dome.z)*max/d;}
    units.push({id,type:'echo',x:p.x,z:p.z,altitude:u.y,y:u.y,home:{x:p.x,y:u.y,z:p.z},echoSide:side,dropped:true});
  }
  if(units.length)r.spawnFlight({id:'hub-echoes',units});
  for(const e of units){const v=contact(r,e.id);if(v){v.role='projection';v.echoUntil=t+ring.life;v.echoSide=e.echoSide;v.bounty=0;
    if(identified)v.untargetable=true;}}
  // The flash (chapter 4's echo rings) at both afterimages and at her halo.
  r.flashUntil=t+.85;r.echoes=units.map(e=>({x:e.x,y:e.y+u.center,z:e.z}));
  r.emit('hubRing',{id:u.id,pos:center(u),released,identified,first:s.rings===1});
  return true;
}
export function echoPilot(r,u,dt){
  const boss=contact(r,exaoneId),t=r.time;
  if(!alive(boss)||boss.hubCease||t>=(u.echoUntil??0)){u.departed=true;return true;}
  // Mirror her: same height, offset across the pilot's line of sight, a slow drift so the two read as separate frames.
  const yaw=bearing(r.actor,boss),side=u.echoSide??1,off=hubRules.ring.offset+4*Math.sin(t*1.7+side);
  const goal={x:boss.x+Math.cos(yaw)*side*off,z:boss.z+Math.sin(yaw)*side*off};
  const dx=goal.x-u.x,dz=goal.z-u.z,d=Math.hypot(dx,dz),pace=Math.min(cap*.95,d*3);
  const x=u.x,y=u.y,z=u.z;
  if(d>.05)moveBody(u,dx/d*pace,dz/d*pace,dt,r.stage);
  u.y+=(boss.y-u.y)*Math.min(1,dt*3);
  u.yaw=boss.yaw;u.hubAim=boss.hubAim;u.hubRing=boss.hubRing;
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
  return true;
}
// Scan (X / interact): the real signal is held for 12 s; the afterimages show as hollow (amber) and cannot be locked.
export function scanDuel(r){
  const s=r.hub,u=contact(r,exaoneId);
  if(!s||s.duelAt==null||!alive(u)||u.hubCease)return false;
  if(distance(center(u),center(r.actor))>(r.frame.stats?.scanRange??260)*1.2)return false;
  s.identifiedUntil=r.time+hubRules.scanSeconds;s.scans=(s.scans??0)+1;
  for(const v of r.units)if(v.type==='echo'&&alive(v))v.untargetable=true;
  if(r.target?.type==='echo')r.clearTarget();
  r.emit('hubScan',{id:u.id,pos:center(u)});
  return true;
}
// The duel ends at AP 35% (the retreat line clamps the crossing hit): the ceasefire scene starts the same frame.
export function beginCeasefire(r,u){
  const s=r.hub,t=r.time;
  if(s.ceaseAt!=null)return false;
  s.ceaseAt=t;
  Object.assign(u,{hubCease:true,untargetable:true,hubAttack:null,hubAim:false,hubRing:false,stagger:0,recoil:0,aim:null});
  if(u.duelCombat)u.duelCombat.attack=u.duelCombat.boost=null;
  endAnnouncement(r,snipeId);
  // (The crossing hit may land inside the shot loop: expire the hostile rounds, never splice the array.)
  for(const p of r.projectiles)if(p.owner!=='player')p.life=0;
  r.hazards=r.hazards.filter(h=>h.ownerId==null||h.ownerId===r.actor.id);
  for(const v of r.units)if(v!==u&&v.hp>0&&!v.departed&&v.faction!=='ally')v.departed=true;
  r.clearTarget();
  // The stray rail shot that breaks the seal (원안 '빗나간 포격이 중앙 봉인 패널을 부수며').
  s.sealShot={from:center(u),to:{x:dome.x,y:floorY,z:dome.z},at:t};
  s.sealBreakAt=t+.3;s.monolithAt=t+1.1;
  r.emit('enemyRay',{id:u.id,pos:center(u),end:{x:dome.x,y:floorY,z:dome.z},hit:false,dir:unit(dome.x-u.x,floorY-u.y,dome.z-u.z),diameter:1.4});
  r.emit('hubCease',{id:u.id,pos:center(u)});
  return true;
}
export const rimInk=ink;
