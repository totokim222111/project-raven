// The same berth has two scales and two missing passengers. The ship never
// leaves a pilot behind during a stop at the ticket machine or the old crane.
import {enemies} from '../content/stages.mjs';
import {barrier,flight,hull,station,control,wave,plate,release,delay} from './routing.mjs';
import {sail,ferryMotion,aboard,berthZ,haulGate,outerTrip} from './vessel-support.mjs';
import {pilotSpec,trackPilot} from './rival-flight.mjs';
import {openBoss,readBossPhase} from './boss-combat.mjs';
import {bearing,center,clamp,distance,horizontal,unit,wrap} from '../engine/space.mjs';

const patrolOrbit={x:0,z:-222,width:106,depth:74,orbit:1.18,height:14.5,amplitude:6.0,rate:1.02,intro:.85};
const patrolDive={...patrolOrbit,orbit:1.38,height:11.5,amplitude:6.5,rate:1.36};
const PATTERNS={
  salvo:{name:'방파제 화망 미사일 파상 사격',kind:'barrage',windup:.76,freeze:.28,recovery:1.15,announcedDamage:1700},
  cannon:{name:'중기관포 관통광',kind:'laser',windup:.80,freeze:.28,recovery:1.35,announcedDamage:1850},
  cannon2:{name:'중기관포 관통광 · 연사',kind:'laser',windup:.76,freeze:.28,recovery:1.45,announcedDamage:1850,chain:true},
  flak:{name:'직진 고폭 그레네이드 화망',kind:'proximity',windup:.76,freeze:.28,recovery:1.25,announcedDamage:1450},
  bombCarpet:{name:'공중 융단 폭격',kind:'bomb',windup:.86,freeze:.30,recovery:1.40,announcedDamage:1550},
  sweep:{name:'저공 강습 소사',kind:'sweep',windup:.84,freeze:.28,recovery:1.95,announcedDamage:1700},
};
const phase1Order=['salvo','flak','cannon','salvo','bombCarpet','sweep'];
const phase2Order=['salvo','cannon2','flak','bombCarpet','salvo','sweep'];

function detectBossThreat(r,u){
  const o=center(u);
  for(let i=r.projectiles.length-1;i>=0;i--){
    const p=r.projectiles[i];
    if(p.owner!=='player'||p.life<=0)continue;
    if(!(p.guidance||p.weapon?.blastRadius||p.damage>=250||p.weapon?.part?.kind==='laser'||p.weapon?.part?.kind==='plasma'))continue;
    const dx=o.x-p.x,dy=o.y-p.y,dz=o.z-p.z,v2=p.vx*p.vx+p.vy*p.vy+p.vz*p.vz;
    if(v2<1)continue;
    const eta=(dx*p.vx+dy*p.vy+dz*p.vz)/v2;
    if(eta<.05||eta>.55||eta>p.life)continue;
    const lane=Math.hypot(dx-eta*p.vx,dy-eta*p.vy,dz-eta*p.vz);
    if(p.target===u.id||lane<=u.radius+3.4)return {kind:p.guidance?'missile':'heavy',vx:p.vx,vz:p.vz};
  }
  for(const sw of r.swings){
    if(!sw||!(sw.phase==='drive'||sw.phase==='active'||sw.phase==='windup'))continue;
    if(distance(center(r.actor),o)<(sw.maxTravel??12)+u.radius+12&&r.visible(r.actor,u)){
      const yaw=bearing(r.actor,u);
      if(Math.abs(wrap(yaw-r.actor.yaw))<.68)return {kind:'melee',vx:Math.sin(yaw),vz:-Math.cos(yaw)};
    }
  }
  return null;
}

function aimLead(r,u,speed,fraction){
  const a=r.actor,p=center(a),v=a.travelVelocity??{x:0,y:0,z:0};
  const flightTime=speed>0?Math.min(.85,distance(center(u),p)/speed):0;
  const lead=flightTime*fraction;
  return {x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead};
}
function buildCarpetMarks(r,u,point,p2){
  const baseYaw=bearing(center(u),point),rx=Math.cos(baseYaw),rz=Math.sin(baseYaw);
  const fx=Math.sin(baseYaw),fz=-Math.cos(baseYaw);
  const offsets=p2?[-26,-16,-6,6,16,26]:[-22,-11,0,11,22];
  // Leave one clear gap lane so pilots reading the ground/air rings can dash or jump into safety.
  const gapIndex=p2?(Math.floor(r.time)%2===0?2:3):((Math.floor(r.time)%3)+1);
  const marks=[];
  for(let i=0;i<offsets.length;i++){
    if(i===gapIndex&&!p2)continue;
    const lat=offsets[i],depth=(i%2===0?6:-7);
    marks.push({
      x:clamp(point.x+rx*lat+fx*depth,-r.stage.limits.x+8,r.stage.limits.x-8),
      y:Math.max(0.2,r.actor.y),
      z:clamp(point.z+rz*lat+fz*depth,-r.stage.limits.z+8,r.stage.limits.rear-8),
      radius:7.8,
    });
  }
  if(p2){
    // Add one direct trailing bomb behind the player's motion vector.
    marks.push({x:point.x-fx*13,y:Math.max(0.2,r.actor.y),z:point.z-fz*13,radius:7.8});
  }
  return marks;
}
function startPattern(r,u,key,override={}){
  const spec=PATTERNS[key];
  const windup=override.windup??spec.windup,freeze=override.freeze??spec.freeze;
  const point=aimLead(r,u,key==='flak'?78:key==='salvo'?74:key==='bombCarpet'?66:0,key==='cannon'||key==='cannon2'?.32:.48);
  const at=r.time+windup,tracksUntil=at-freeze;
  const phase=(u.hp<=u.maxHp*.55||u.bossCombatPhase>=2)?2:1;
  const fan=key==='flak'?(phase>=2?[-.26,-.13,0,.13,.26]:[-.18,0,.18]):null;
  const marks=key==='bombCarpet'?buildCarpetMarks(r,u,point,phase>=2):null;
  const attack={key,weapon:{name:spec.name,kind:spec.kind},point,yaw:bearing(u,r.actor),at,windup,tracksUntil,
    phase,step:override.step??0,received:0,recovery:spec.recovery,fan,marks};
  u.duelCombat={attack};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,at);
  r.emit('warning',{id:u.id,kind:spec.kind,name:spec.name,pos:center(u),windup,phase,
    announcedDamage:spec.announcedDamage,aimFreeze:freeze,arsenal:true});
  return attack;
}
function emitSalvoWave(r,u,point,phase,waveIndex,attack){
  const origin=center(u),a=r.actor,p2=phase>=2;
  const count=8;
  const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
  const rx=Math.cos(u.yaw),rz=Math.sin(u.yaw);
  // Boss missile turnRate uses rad/s in steerBossShot (50-62 deg/s), with strict angle & tracking range limits.
  const weapon={kind:'barrage',name:attack.weapon.name,turnRate:(p2?62:50)*Math.PI/180,ignition:.16,
    guidanceSeconds:p2?2.4:2.0,terminalDistance:14,trackingRange:p2?117:100,maxTurnAngle:p2?66:54,seekerFov:84};
  for(let i=0;i<count;i++){
    const side=i<4?-1:1,rank=i%4;
    const pod={x:origin.x+side*rx*3.8,y:origin.y+1.6,z:origin.z+side*rz*3.8};
    // Alternating wide horizontal curtain and high arcing curtain leaves a readable dodging lane.
    const spreadYaw=side*(.22+rank*.15+(waveIndex%2)*.07);
    const spreadPitch=(waveIndex%2===0?.18:.06)+(rank%3)*.11;
    const yaw=baseYaw+spreadYaw,pitch=clamp(basePitch+spreadPitch,-.36,.78);
    const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
    const shot=r.shot('enemy',pod,dir,p2?74:68,p2?230:195,82,220,'barrage',a.id,waveIndex*count+i,0,weapon);
    Object.assign(shot,{ownerId:u.id,bossRound:'barrage',bossAttack:attack,smokeTrail:true});
  }
  r.emit('bossMissile',{id:u.id,pos:origin,style:'barrage',count});
}
function fireSuppressiveBurst(r,u,p2){
  const origin=center(u),target=aimLead(r,u,82,.42);
  const baseYaw=bearing(origin,target),flat=Math.max(1,horizontal(origin,target));
  const pitch=Math.atan2(target.y-origin.y,flat);
  const rx=Math.cos(u.yaw),rz=Math.sin(u.yaw);
  const offsets=p2?[-.12,-.04,.04,.12]:[-.09,0,.09];
  for(let i=0;i<offsets.length;i++){
    const side=i%2===0?-1:1;
    const pod={x:origin.x+side*rx*2.8,y:origin.y-.4,z:origin.z+side*rz*2.8};
    const yaw=baseYaw+offsets[i];
    const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
    const shot=r.shot('enemy',pod,dir,80,p2?135:115,38,195,'enemy',null,0,0,{name:'방파제 중기관포'});
    shot.ownerId=u.id;
  }
  r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(target.x-origin.x,target.y-origin.y,target.z-origin.z),action:'rapid'});
}
function releasePattern(r,u,attack){
  const origin=center(u),a=r.actor,p2=attack.phase>=2;
  const {key,point}=attack;
  if(key==='salvo'){
    emitSalvoWave(r,u,point,attack.phase,0,attack);
    // Queue 1 extra wave in P1 (16 total missiles) and 2 extra waves in P2 (24 total missiles) at 0.24s intervals!
    u.chiefState.salvoQueue=[
      {at:r.time+.24,wave:1,phase:attack.phase,attack},
      ...(p2?[{at:r.time+.48,wave:2,phase:attack.phase,attack}]:[]),
    ];
    r.emit('bossArsenalFire',{id:u.id,kind:'barrage',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:p2?24:16});
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='cannon'||key==='cannon2'){
    const dir=unit(point.x-origin.x,point.y-origin.y,point.z-origin.z);
    const end={x:origin.x+dir.x*220,y:origin.y+dir.y*220,z:origin.z+dir.z*220};
    const hit=r.trace(origin,end,[a],1.65,'enemy');
    const dmg=attack.step>0?1700:1900;
    if(hit.body)r.hit(hit.body,dmg,attack.step>0?400:460,'enemy',hit.pos,1,'beam',origin,{bossAttack:attack},u.id);
    r.emit('bossArsenalFire',{id:u.id,kind:'laser',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:1});
    r.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:!!hit.body,dir,diameter:1.85});
    r.emit('enemyFire',{id:u.id,pos:origin,dir,action:'beam'});
    if(key==='cannon2'&&attack.step===0)u.chiefState.followAt=r.time+.32;
    else openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='flak'){
    const baseYaw=bearing(origin,point),basePitch=Math.atan2(point.y-origin.y,Math.max(1,horizontal(origin,point)));
    const weapon={kind:'proximity',name:attack.weapon.name,fuseRadius:4.0,blastRadius:7.6};
    const fan=attack.fan??(p2?[-.26,-.13,0,.13,.26]:[-.18,0,.18]);
    for(const offset of fan){
      const yaw=baseYaw+offset,pitch=basePitch+(offset===0?.01:.025);
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,78,p2?960:860,320,195,'missile',null,0,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'proximity',bossAttack:attack,smokeTrail:true});
    }
    r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(point.x-origin.x,point.y-origin.y,point.z-origin.z),action:'grenade'});
    r.emit('bossArsenalFire',{id:u.id,kind:'proximity',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:fan.length});
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='bombCarpet'){
    const marks=attack.marks??buildCarpetMarks(r,u,point,p2);
    const weapon={kind:'bomb',name:attack.weapon.name,blastRadius:8.0};
    for(const m of marks){
      const dir=unit(m.x-origin.x,m.y-origin.y,m.z-origin.z);
      const shot=r.shot('enemy',origin,dir,68,p2?980:880,310,210,'missile',null,0,0,weapon);
      Object.assign(shot,{ownerId:u.id,bossRound:'bomb',bossAttack:attack,smokeTrail:true});
    }
    r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(point.x-origin.x,point.y-origin.y,point.z-origin.z),action:'grenade'});
    r.emit('bossArsenalFire',{id:u.id,kind:'bomb',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:marks.length});
    openBoss(r,u,'recovery',attack.recovery);
    return;
  }
  if(key==='sweep'){
    const dx=point.x-origin.x,dz=point.z-origin.z,flat=Math.max(1,Math.hypot(dx,dz));
    const dashX=dx/flat,dashZ=dz/flat;
    u.vx=dashX*44;u.vz=dashZ*44;
    u.y=Math.max(4.5,Math.min(u.y,6.5));
    const baseYaw=bearing(origin,point),pitch=Math.atan2(point.y-origin.y,flat);
    for(const offset of [-.16,0,.16]){
      const yaw=baseYaw+offset;
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const end={x:origin.x+dir.x*150,y:origin.y+dir.y*150,z:origin.z+dir.z*150};
      const hit=r.trace(origin,end,[a],1.55,'enemy');
      if(hit.body)r.hit(hit.body,1650,430,'enemy',hit.pos,1,'sweep',origin,{bossAttack:attack},u.id);
      r.emit('enemyRay',{id:u.id,pos:origin,end:hit.pos,hit:!!hit.body,dir,diameter:1.65});
    }
    for(const offset of [-.24,-.12,.12,.24]){
      const yaw=baseYaw+offset;
      const dir={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const shot=r.shot('enemy',origin,dir,84,210,70,180,'enemy',null,0,0,{name:'강습 기관포'});
      shot.ownerId=u.id;
    }
    r.emit('bossDash',{id:u.id,pos:origin,dir:{x:dashX,y:0,z:dashZ}});
    r.emit('bossArsenalFire',{id:u.id,kind:'sweep',name:attack.weapon.name,pos:origin,phase:attack.phase,lanes:3});
    // Generous low-altitude recovery opening so starter JB-01 pulse blade can punish cleanly.
    openBoss(r,u,'recovery',attack.recovery);
  }
}
function pilotChief(r,u,dt){
  if(u.id!=='chief')return false;
  readBossPhase(r,u);
  const p2=u.hp<=u.maxHp*.55||u.bossCombatPhase>=2;
  if(p2&&u.bossCombatPhase<2){u.bossCombatPhase=2;r.emit('bossPhase',{id:u.id,phase:2,name:u.spec.name});}
  const st=u.chiefState??={turn:0,nextCast:r.time+.95,followAt:null,punishAt:0,evadeAt:0,flankAt:r.time+3.8,suppressAt:r.time+1.1,salvoQueue:[]};
  const t=trackPilot(r,u,dt,p2?patrolDive:patrolOrbit);
  if(u.stagger>0||u.recoil>0){
    if(u.duelCombat?.attack){
      u.duelCombat.attack=null;
      r.emit('interrupt',{id:u.id,pos:center(u)});
    }
    st.followAt=null;
    st.salvoQueue.length=0;
    st.nextCast=Math.max(st.nextCast,r.time+.65);
    return true;
  }
  // Fire queued staggered missile barrage waves while hovering/strafing!
  while(st.salvoQueue.length&&r.time>=st.salvoQueue[0].at){
    const q=st.salvoQueue.shift();
    emitSalvoWave(r,u,aimLead(r,u,74,.46),q.phase,q.wave,q.attack);
  }
  const attack=u.duelCombat?.attack;
  if(attack){
    if(r.time<attack.tracksUntil){
      const lead=attack.key==='cannon'||attack.key==='cannon2'?.30:.46;
      Object.assign(attack.point,aimLead(r,u,attack.key==='flak'?78:attack.key==='salvo'?74:0,lead));
      attack.yaw=bearing(u,r.actor);
      if(attack.key==='bombCarpet')attack.marks=buildCarpetMarks(r,u,attack.point,attack.phase>=2);
    }
    if(r.time>=attack.at){
      u.duelCombat.attack=null;
      releasePattern(r,u,attack);
      st.nextCast=r.time+(p2?.92:1.25);
    }
    return true;
  }
  if(st.followAt!=null&&r.time>=st.followAt){
    st.followAt=null;
    startPattern(r,u,'cannon2',{windup:.68,freeze:.26,step:1});
    return true;
  }
  // Continuous aerial suppressive fire between major patterns so the boss never feels like a passive punching bag!
  if(u.sortieReady&&(u.bossOpeningUntil??0)<=r.time&&r.time>=st.suppressAt&&r.visible(u,r.actor)){
    st.suppressAt=r.time+(p2?1.20:1.55);
    fireSuppressiveBurst(r,u,p2);
  }
  // During recovery openings, dip to mid-low altitude so agile pilots can close in for blade staggers.
  if((u.bossOpeningUntil??0)>r.time&&u.y>7.5){
    u.vy=Math.min(u.vy,-9);
  }
  // Reactive aerial thruster evade: dodges homing missiles, heavy shots, and blade rushes when not recovering!
  if(u.sortieReady&&(u.bossOpeningUntil??0)<=r.time&&r.time>=st.evadeAt){
    const threat=detectBossThreat(r,u);
    if(threat){
      st.evadeAt=r.time+(p2?2.5:3.5);
      u.flight.side*=-1;
      const tLen=Math.max(1,Math.hypot(threat.vx,threat.vz));
      const perpX=(-threat.vz/tLen)*u.flight.side,perpZ=(threat.vx/tLen)*u.flight.side;
      const away=unit(u.x-r.actor.x,0,u.z-r.actor.z);
      const backScale=threat.kind==='melee'?.64:.24;
      const dx=perpX+away.x*backScale,dz=perpZ+away.z*backScale;
      const mag=Math.max(1,Math.hypot(dx,dz));
      u.vx=dx/mag*(p2?48:42);u.vz=dz/mag*(p2?48:42);
      u.vy=Math.max(u.vy,threat.kind==='melee'?9:6);
      u.flight.climbUntil=r.time+.95;
      r.emit('enemyBoost',{id:u.id,pos:center(u),dx:dx/mag,dz:dz/mag,heavy:true});
      return true;
    }
  }
  // Active rear-flanking maneuver: if standing directly in front of the pilot's aim cone, jet around their flank!
  if(u.sortieReady&&(u.bossOpeningUntil??0)<=r.time&&r.time>=st.flankAt){
    const toBoss=bearing(r.actor,u);
    const inFront=Math.abs(wrap(toBoss-r.actor.yaw))<.72;
    st.flankAt=r.time+(p2?4.0:5.4);
    if(inFront){
      u.flight.side*=-1;
      const flankAngle=r.actor.yaw+u.flight.side*Math.PI*.62;
      const dx=Math.sin(flankAngle),dz=-Math.cos(flankAngle);
      u.vx=dx*(p2?48:42);u.vz=dz*(p2?48:42);
      u.flight.climbUntil=r.time+1.35;
      r.emit('enemyBoost',{id:u.id,pos:center(u),dx,dz,heavy:true});
    }
  }
  // Honest punish if the novice drains into EN redline or ACS stagger (still gives full 0.78s warning).
  if(u.sortieReady&&(r.actor.enDepleted||r.actor.stagger>0)&&r.time>=st.punishAt&&r.visible(u,r.actor)){
    st.punishAt=r.time+3.0;
    startPattern(r,u,p2?'cannon2':'cannon',{windup:.78,freeze:.28});
    return true;
  }
  if(u.sortieReady&&r.time>=st.nextCast&&r.visible(u,r.actor)){
    const order=p2?phase2Order:phase1Order;
    const dist=horizontal(u,r.actor);
    const chosen=dist<26&&st.turn%2===1?'sweep':order[st.turn%order.length];
    st.turn++;
    startPattern(r,u,chosen);
    return true;
  }
  if(t>=(u.turn??2.4)){
    u.turn=t+(p2?3.2:4.2);
    u.flight.side*=-1;
    const away=unit(u.x-r.actor.x,0,u.z-r.actor.z);
    const side=u.flight.side;
    const dx=side*.74+away.x*.66,dz=(u.z<-222?.34:-.34)+away.z*.66;
    const mag=Math.max(1,Math.hypot(dx,dz));
    u.vx=dx/mag*(p2?40:35);u.vz=dz/mag*(p2?40:35);
    u.flight.climbUntil=r.time+1.45;
    r.emit('enemyBoost',{id:u.id,pos:center(u),dx:dx/mag,dz:dz/mag,heavy:true});
  }
  return true;
}
function chiefDamage(r,v,damage,{by,swing}={}){
  if(v.id!=='chief'||by!=='player')return damage;
  if(swing?.ricochet)return Math.max(1,Math.round(damage*.38));
  if(v.stagger>0)return Math.round(damage*1.75);
  if(v.bossOpeningUntil>r.time)return Math.round(damage*.92);
  return Math.max(1,Math.round(damage*.44));
}
function chiefHudAlert(r){
  const u=r.units.find(e=>e.id==='chief'&&e.hp>0);
  const attack=u?.duelCombat?.attack;
  if(attack&&attack.at>r.time)return attack.weapon.name;
  if(u&&u.stagger>0)return '방파제 수호자 ACS 스태거 — 블레이드 직격!';
  return null;
}

export function firstBerth(){
  const ticket=station('ticket','승선권 발매기','승선권 받기',3.05,2.1,2.09);
  const scale={id:'scale',name:'계근대 58',x:-31.6,z:-37,w:13.2,d:20.8,y:.08,height:.08};
  const heel=station('mooring','계류기 17','계류 해제',-6.41,4.69,2.16,-Math.PI*.228);
  const lost=station('receipt','화물 인수증','인수증 회수',-38.86,-69.41,2.24,Math.PI*.25);
  const mirror={id:'counterweight',name:'계근대 59',x:37,z:-51.64,w:11.8,d:14.48,y:22.39,height:22.39,scale:true};
  const hoist={...station('hoist','권양기','권양기 기동',-52.8,-92.9,31.62,Math.PI*.5),legend:'인양',readout:'수로',kind:'wheel',seconds:.72};
  const departure={id:'onboard',x:2.63,y:8.51,z:-18-outerTrip,w:14,d:27,passive:true,name:'회송선'};
  const tide={id:'channel',x:0,y:7,z:berthZ-outerTrip,passive:true,name:'외항'};
  const end={...station('manifest','출입국 관리소','하선 명부 확인',0,-251.22,2.1),legend:'하선',readout:'00'};
  const light=[-1,1].map(j=>({...station(j<0?'port':'starboard',j<0?'서편 유도등':'동편 유도등','도착 신호 전송',j*48.5,-192.73,17.02,-j*Math.PI*.5),legend:'도착',readout:'K17',kind:'wheel'}));
  const oil={id:'weight',x:0,y:0,z:-121,passive:true};
  return {
    // Leg counts in saves from the shorter crossing, including the result reel.
    checkpointVersion:2,savedRoutes:{'1y4l7p':[0,1,2,3,4,8,9,10,11,12,14]},
    start:{x:0,z:49},limits:{x:77,z:265,rear:99,ceiling:92},outer:true,
    decks:[hull(0,43,82,86),hull(-49.5,-14,65,172),hull(53,-9,69,168),
      hull(-14.93,-91,4.16,22),hull(15.7,-91,5.63,22),
      hull(-48,-197,58,135),hull(48,-197,58,135),hull(0,-252.37,38,24.3)],
    blocks:[
      barrier('yard-office',-23,34.9,14.4,12.8,6.32),barrier('ticket-office',28,31,14,17.6,12),
      barrier('warehouse',-55,-39,17,60,15.2),barrier('crane-room',58,-35,21,19,9.82),
      barrier('collector',36,-17,10,15,7.72),barrier('customs',37,-53,17,22,22.3),
      barrier('rope',-33,6,8.4,11,3.79),barrier('weight-bay',-56,44,21,9.48,12.31),
      barrier('waiting',-30,-87,25,14,7),barrier('office-2',34,-88,26,14,5.8),
      ...[-1,1].flatMap(j=>[
        barrier('shed-a'+j,j*58,-145,26,22,7.14),barrier('shed-b'+j,j*61.6,-225,20,49,21.54),
        barrier('signal'+j,j*45,-192,22,22,14.8)])
    ],
    enemies:{
      drone:{...enemies.drone,hp:532,stability:303,name:'갈매기'},
      spam:{...enemies.spam,hp:925,stability:418,name:'부두 순찰기'},
      bulwark:{...enemies.bulwark,hp:3760,stability:806,name:'세관 대행기'},
      breakwater:pilotSpec('방파제 수호자','rival-breakwater',33500,2000,[1,1,1,2,1],{
        customDuel:true,speed:23.5,range:94,radius:5.4,center:5.2,staggerDuration:3.0,
        impactClass:'warden',flightRole:'heavy',
        boss:{patterns:{},phases:[{at:1,rotation:[]},{at:.55,rotation:[]}]},
      })
    },
    bounties:{breakwater:16400},
    checkpoints:[
      {id:'customs',beforeWave:'ballast',x:0,z:-24,height:.2,yaw:0,name:'부두 중앙'},
      {id:'moored',beforeWave:'horizon',x:-26,z:-126,height:.2,yaw:.15,name:'외항 수문'},
      {id:'breakwater',beforeWave:'boarding',x:-26,z:-186,height:.2,yaw:.32,name:'외항 방파제'}
    ],
    pilot:pilotChief,damage:chiefDamage,hudAlert:chiefHudAlert,
    tick:sail,sites:[ticket,heel,lost,scale,mirror,hoist,departure,tide,...light,end],optional:lost,
    atStart:'a',
    steps:[
      control(ticket,'b'),
      {...delay(1.8,'승선권 확인','c'),beforeIntercept:true},
      wave('quarantine',[flight('gull-1','drone',-22,-45,13),flight('gull-2','drone',18,-52,10),flight('walker-1','spam',-27,-17)],'항만 경비 격파','d'),
      wave('ballast',[flight('weigher','bulwark',-11,-61,8),flight('loader','spam',20,14),
        flight('tug-a','drone',-42,-14,23),flight('tug-b','drone',55,-72,24)],'세관 대행기와 호위기 격파','m'),
      plate(scale,'58번 계근대에 착지','e'),
      release(scale,'58번 계근대 밖으로 이동','f'),
      plate(mirror,'세관 옥상 · 59번 계근대에 착지','h'),
      {...control(hoist,'i'),perform(r,s){s.holdHull=false;s.castOff=r.time;r.zones.add('boarded');}},
      wave('horizon',[flight('escort-a','spam',-30,-173),flight('escort-b','drone',19,-194,23),
        flight('escort-c','drone',-36,-211,30),flight('escort-d','bulwark',4,-159,9)],'외항 검문선 돌파','n'),
      delay(3.2,'방파제 수호자 출현 경보','o'),
      wave('boarding',[flight('chief','breakwater',-8,-226,15),flight('aileron-l','drone',-28,-214,19),
        flight('aileron-r','drone',28,-218,18)],'방파제 수호자 격파','p'),
      {...delay(3.6,'작전 완료 · 외항 돌파','q'),observe:true,radioWait:true},
      {kind:'stamp',site:departure,label:'회송선 갑판에 착지',line:'j',
        test(r,s,dt){
          s.siteAge=aboard(r)&&ferryMotion(r,s).arrived?s.siteAge+dt:0;
          return s.siteAge>=1.2&&!r.comms.storyPending;
        }},
      {...delay(3.2,'항만 입항 확인','k'),observe:true,radioWait:true}
    ],
    init(r,s,record){
      if(!record)return;
      if(r.zones.has('boarded')||s.used.hoist!=null){
        s.used.hoist??=r.time-36;
        s.castOff=r.time-(r.zones.has('leg-'+s.steps.findIndex(st=>st.id==='horizon'))?50:12);
      }
      sail(r,s);
    },
    syncMoving(r,s,parts){
      if(parts['sea-gate'])parts['sea-gate'].origin.y=haulGate(s,r.time);
    },
    hint(r,s){
      if(s.step?.kind==='release')return {text:'58　/　하중 1　·　계근대 밖으로 이동',color:'#ffc57a'};
      if(s.step?.kind==='stamp'&&s.siteAge>0)return {text:'승선권 대조 중',color:'#b5e0ef'};
      if((s.step?.kind==='weigh'||s.step?.kind==='stamp')&&r.actor.hovering)
        return {text:'상승 짧게 눌러 호버 해제',color:'#b5e0ef'};
      if(s.step?.kind==='weigh'&&s.step.site===mirror&&s.siteAge>0)return {text:'감량　'+Math.ceil(100*(1-s.siteAge/1.48))+'%',color:'#f8d392'};
      if(s.step?.site===tide)return {text:'접안　'+Math.ceil(3*(outerTrip+ferryMotion(r,s).z))+' m',color:'#f8d392'};
      return null;
    }
  };
}
