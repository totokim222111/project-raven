// S14 chapter 14 combat: the festival dome's roster (audio remix drones, patchwork guard bots, the four auxiliary METR
// jam relays) and the queen of the stage, MiniMax (AI pilot, T4 shared arsenal between her own casts):
//   ① real-time attribute adaptation (원안 '실시간 탄종 적응 장갑'): the damage she takes is summed per damage attribute
//     (실탄 · 폭발 · 에너지, the shop's own attribute; P-07 (b): melee counts as 실탄); an attribute whose sum reaches 3,000
//     is learned: -70% from then on (her patchwork plates change colour). Phase 1 holds one learned attribute, phase 2
//     (AP 50%) two; learning a new one past the limit releases the oldest. While she holds a learned attribute the others
//     hit her +25% (원안 '속성 역전 취약'). Shown only in the existing trait colours: the boss scan's resist (teal) and
//     weak (amber) chips read the live armour, the scan label names it; no new HUD element.
//   ② the multimodal acoustic shockwave (원안 440, 반경 35 m 리듬 파동): a warned two-beat ring along the stage floor;
//     a frame above it or beyond 35 m is safe.
//   ③ the patchwork three-colour missiles (gold, coral, turquoise), the shared arsenal's lasers between them.
import {enemies} from '../content/stages.mjs';
import {flyEnemy,updateVolley} from '../engine/enemy-flight.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,unit,worldMeters,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {damageAttribute} from './parts.mjs';
import {droneModel,guardModel,minimaxModel} from './patch-kit.mjs';
import {cap,dome,floorY,ink,rOf,station} from './patch-layout.mjs';

export const minimaxId='patch-minimax';
export const alive=u=>u?.hp>0&&!u.departed;
export const contact=(r,id)=>r.units.find(u=>u.id===id);
export const say=(r,n)=>r.radio('s14-t'+String(n).padStart(2,'0'));
const F=floorY;

const frame=(source,name,model,hp,stability,rest)=>({...enemies[source],boss:null,guard:null,fieldBoss:false,name,model,hp,stability,...rest});
const shot=(damage,speed,reach,impact,rest={})=>({windup:.6,count:1,interval:.15,damage,speed,reach:worldMeters(reach),impact,...rest});
// 원안 3 has no numbers for the dome's guards: chapter 13's recon scale (drones) and a heavier ground unit.
export const droneVolley=shot(85,98,300,28,{count:2,interval:.16,windup:.55});
export const guardVolley=shot(190,92,260,70,{count:3,interval:.15,windup:.72});
const marker={unarmed:true,speed:0,altitude:0,volley:null,flightRole:'fixed'};
const emptyBoss={patterns:{},phases:[{at:1,rotation:[]},{at:.67,rotation:[]},{at:.33,rotation:[]}]};
export const patchRules={
  // ① 원안 '누적 피해 3,000 -> -70%', phase 2 holds two; '속성 역전 취약 +25%' on the others while one is held.
  adapt:{threshold:3000,resist:.3,weak:1.25,slots:[1,2],phase:.5},
  // ② 원안 '멀티모달 음향 충격파 440, 반경 35 m 리듬 파동': two beats, 1.0 s warning, along the stage floor.
  shock:{name:'멀티모달 음향 충격파',tell:1,damage:440,impact:210,radius:35,speed:44,band:3.4,height:7,beats:2,interval:.5,
    cycle:[10.5,8],first:7,castRange:44},
  // ③ 원안 '패치워크 3색 미사일·레이저 교차 사격': three homing rounds, one per festival colour.
  missiles:{name:'패치워크 3색 미사일',tell:.6,count:3,interval:.18,damage:230,impact:80,speed:118,reach:220,turnRate:1.40,
    ignition:.12,guidanceSeconds:1.8,terminalDistance:16,trackingRange:145,maxTurnAngle:74,seekerFov:88,cycle:[9.2,7.6],first:3.5},
  // One heavy at a time with the shared arsenal: a gap after each authored cast.
  heavyGap:2.2,
  // The descent onto the stage (T-04): from the tower top to her stage height.
  descent:{from:F+150,to:F+10,rate:30},
};
export const patchEnemies={
  drone:frame('drone','오디오 리믹스 드론',droneModel,1300,360,{center:1.8,radius:2.4,speed:20,cycle:2.5,range:48,volley:droneVolley,damage:85}),
  guard:frame('spam','패치워크 경비 봇',guardModel,3800,980,{center:2.6,radius:2.9,speed:15,cycle:2.9,range:40,flightRole:'heavy',altitude:0,
    volley:guardVolley,damage:190}),
  // Facility target: the field draws the base, mast and emitter; the unit's hit sphere is the emitter over the mast.
  relay:frame('spam','보조 방해 중계기','observatory-relay',4800,99999,{...marker,center:26,radius:3.6,hullScale:.02}),
  // 원안 3.1: AP 24,600 · ACS 2,750 (the registry length scales the AP budget).
  minimax:frame('spam','미니맥스 · 패치워크 퀸',minimaxModel,24600,2750,{boss:emptyBoss,speed:38,staggerDuration:1.2,directMultiplier:1.8,
    impactRecovery:180,center:4.3,radius:4.4,hullScale:1.0,markerColor:ink.magenta}),
};
export const patchBounties={drone:2300,guard:6500,relay:0,minimax:0};

// --- ① attribute adaptation -------------------------------------------------------------------------------------------
export const attributeNames=['실탄','폭발','에너지'];
const phasePart=(part,charged)=>part?.phaseShift&&charged?{...part,energy:true}:part;
// The attribute of a player hit, as the boss armour reads it (sortie.hit: bossArmorFor(phasePart(part,charged))).
// No weapon part (the kick) is 실탄 (P-07 (b): melee with the rounds).
export function hitAttribute(r,ctx){
  const slot=ctx?.swing?.slot,part=r.frame.weapons[slot]?.part;
  return part?damageAttribute(phasePart(part,r.mounts[slot]?.charged)):0;
}
export function liveArmor(learned){
  const a=patchRules.adapt,held=learned.length>0;
  return [0,1,2].map(i=>learned.includes(i)?a.resist:held?a.weak:1).concat(1);
}
export const slotsOf=u=>u.patchPhase2?patchRules.adapt.slots[1]:patchRules.adapt.slots[0];
// Sum the damage taken per attribute (after the armour of that moment); learn at the threshold.
export function learn(r,u,attribute,damage){
  const s=r.patch;
  if(!s||!alive(u)||damage<=0)return null;
  u.patchLearned??=[];
  if(u.patchLearned.includes(attribute))return null;
  s.dealt[attribute]=(s.dealt[attribute]??0)+damage;
  if(s.dealt[attribute]<patchRules.adapt.threshold)return null;
  s.dealt[attribute]=0;
  u.patchLearned=[...u.patchLearned,attribute];
  let released=null;
  if(u.patchLearned.length>slotsOf(u)){released=u.patchLearned[0];u.patchLearned=u.patchLearned.slice(1);s.dealt[released]=0;}
  u.liveArmor=liveArmor(u.patchLearned);
  s.adaptations=(s.adaptations??0)+1;
  s.flashAt=r.time;s.flashAttr=attribute;
  const first=s.adaptations===1;
  r.emit('patchAdapt',{id:u.id,pos:center(u),attribute,name:attributeNames[attribute],learned:[...u.patchLearned],released,first});
  return {attribute,released,first};
}
// Phase 2 (원안 'AP 50% 이하'): two learned attributes may stand.
export function enterPhase2(r,u){
  if(u.patchPhase2||!alive(u)||u.hp>u.maxHp*patchRules.adapt.phase)return false;
  u.patchPhase2=true;
  r.emit('patchPhase',{id:u.id,pos:center(u),phase:2});
  return true;
}
// The scan label (existing slot): what the armour holds, in the trait colours' words.
export function adaptLabel(u){
  const l=u?.patchLearned??[];
  if(!l.length)return null;
  const weak=[0,1,2].filter(i=>!l.includes(i)).map(i=>attributeNames[i]).join('·');
  return '장갑 학습 · '+l.map(i=>attributeNames[i]).join('·')+' 내성 · '+weak+' 취약';
}

// --- zone A / B: drones, guards, relays ---------------------------------------------------------------------------------
export function dronePilot(r,u,dt){
  const a=r.actor;
  if(!u.awake){
    const near=Math.abs(station(u)-station(a))<(u.wakeRange??190)||u.hurt>0;
    if(!near){u.vx=u.vy=u.vz=0;u.yaw=bearing(u,a);u.y=(u.home?.y??u.y)+Math.sin(r.time*1.4+u.seed)*.6;return;}
    u.awake=r.time;
  }
  flyEnemy(r,u,dt);
  updateVolley(r,u,dt,u.type==='guard'?guardVolley:droneVolley);
}

// --- the duel ----------------------------------------------------------------------------------------------------------
const phaseOf=u=>u.patchPhase2?2:1;
export function holdShared(u,until){
  const brain=u.duelCombat;
  if(brain){brain.nextAttack=Math.max(brain.nextAttack??0,until);brain.laserAt=Math.max(brain.laserAt??0,until+1.5);}
}
const heavyOpen=r=>r.time>=(r.patch.heavyAt??0)&&r.time>=(r.nextBossHeavy??0)&&!r.actor.stagger;
const takeHeavy=(r,until)=>{r.patch.heavyAt=until+patchRules.heavyGap;r.nextBossHeavy=Math.max(r.nextBossHeavy??0,until+1.2);};
// Move on the stage (the ward holds; this keeps her off the tower and the rim).
export function drive(r,u,yaw,speed,rise,dt,margin=14){
  const x=u.x,y=u.y,z=u.z;
  const k=Math.min(1,cap/Math.max(1,Math.hypot(speed,rise)));speed*=k;rise*=k;
  moveBody(u,Math.sin(yaw)*speed,-Math.cos(yaw)*speed,dt,r.stage);
  u.y=clamp(u.y+rise*dt,terrainHeight(u,r.stage),flightCeiling(u,r.stage));
  const d=rOf(u),max=dome.arena-margin;
  if(d>max){u.x=dome.x+(u.x-dome.x)*max/d;u.z=dome.z+(u.z-dome.z)*max/d;}
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
}
// ② The shockwave: warned, then two rings along the floor from where she stands.
function beginShock(r,u){
  const t=r.time,c=patchRules.shock;
  const origin={x:u.x,y:Math.max(F,terrainHeight(u,r.stage)),z:u.z};
  u.patchAttack={kind:'shock',start:t,fire:t+c.tell,until:t+c.tell+(c.beats-1)*c.interval+c.radius/c.speed+.2,origin,beat:0};
  u.patchCharge=true;u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);
  takeHeavy(r,t+c.tell);holdShared(u,u.patchAttack.until+.6);
  r.emit('warning',{id:u.id,kind:'nova',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage});
  r.emit('patchShockTell',{id:u.id,pos:origin,seconds:c.tell});
}
function advanceShock(r,u,attack){
  const t=r.time,c=patchRules.shock,a=r.actor,s=r.patch;
  while(attack.beat<c.beats&&t>=attack.fire+attack.beat*c.interval){
    const ring={at:attack.fire+attack.beat*c.interval,origin:attack.origin,hit:false,id:u.id};
    (s.rings??=[]).push(ring);attack.beat++;u.patchCharge=attack.beat<c.beats;
    r.emit('enemyFire',{id:u.id,pos:center(u),dir:{x:0,y:0,z:0},action:'nova'});
    r.emit('patchShock',{id:u.id,pos:attack.origin,beat:attack.beat});
  }
  if(t>=attack.until){u.patchAttack=null;u.patchCharge=false;openBoss(r,u,'recovery',.9);}
}
// Rings travel outward; a frame on the floor inside the moving band takes the beat once.
export function advanceRings(r){
  const s=r.patch,c=patchRules.shock,a=r.actor,t=r.time;
  if(!s?.rings?.length)return;
  s.rings=s.rings.filter(ring=>t-ring.at<=c.radius/c.speed+.05);
  for(const ring of s.rings){
    if(ring.hit)continue;
    const rad=(t-ring.at)*c.speed,d=horizontal(ring.origin,a);
    if(rad>c.radius+.1)continue;
    if(Math.abs(d-rad)<=c.band/2+(a.radius??2)*.5&&a.y-ring.origin.y<c.height&&a.hp>0){
      ring.hit=true;
      const cast={received:0,at:t,weapon:{kind:'shockwave'}};
      r.hit(a,c.damage,c.impact,'enemy',center(a),1,'blast',{x:ring.origin.x,y:ring.origin.y+2,z:ring.origin.z},{bossAttack:cast},ring.id);
      s.shockHits=(s.shockHits??0)+1;
    }
  }
}
// ③ Three homing rounds, one per festival colour.
const missileWeapon={kind:'missile',turnRate:patchRules.missiles.turnRate,ignition:patchRules.missiles.ignition,
  guidanceSeconds:patchRules.missiles.guidanceSeconds,terminalDistance:patchRules.missiles.terminalDistance,
  trackingRange:patchRules.missiles.trackingRange,maxTurnAngle:patchRules.missiles.maxTurnAngle,
  seekerFov:patchRules.missiles.seekerFov,trail:'spark',tracer:true};
function throwMissile(r,u,index){
  const c=patchRules.missiles,a=r.actor,origin=center(u),yaw=bearing(u,a);
  const spread=(index-(c.count-1)/2)*.3,p=center(a);
  const aim={x:p.x+Math.cos(yaw)*spread*28,y:p.y+10,z:p.z+Math.sin(yaw)*spread*28};
  const dir=unit(aim.x-origin.x,aim.y-origin.y,aim.z-origin.z);
  const round=r.shot('enemy',origin,dir,c.speed,c.damage,c.impact,c.reach,'missile',a.id,0,0,missileWeapon);
  Object.assign(round,{ownerId:u.id,patchMissile:true,patchColor:index%3});
  if(index===0)r.emit('enemyFire',{id:u.id,pos:origin,dir,action:'missile'});
  r.emit('patchMissile',{id:u.id,pos:origin,index});
}
// The queen while the shared AI is not driving her (her own casts, the descent).
export function queenPilot(r,u,dt){
  const a=r.actor;
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  if(u.descending){
    const goal=patchRules.descent.to;
    u.vx=u.vz=0;u.y=Math.max(goal,u.y-patchRules.descent.rate*dt);u.vy=-patchRules.descent.rate;
    if(u.y<=goal+.01){u.descending=false;u.vy=0;r.emit('patchQueenLanded',{id:u.id,pos:center(u)});}
    u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-3*dt,3*dt));
    return true;
  }
  if(u.patchAttack){u.vx=u.vy=u.vz=0;u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-5*dt,5*dt));return true;}
  // Mid range, a little above the pilot, circling the stage around the tower.
  const range=horizontal(u,a),desired=46,face=bearing(u,a);
  const radial=clamp((range-desired)/22,-1,1),side=u.flight.side||1;
  const yaw=face+Math.atan2(side*.9,radial);
  const lift=clamp((Math.max(F+8,a.y+5)-u.y)*1.2,-10,10);
  drive(r,u,yaw,u.spec.speed*.86,lift,dt);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3*dt,3*dt));
  if(Math.sin(r.time*.41+u.seed)>.985)u.flight.side=-side;
  return true;
}
// Her own clock: the shockwave and the missiles (the shared AI pilot casts in between).
export function queenDuel(r,u,dt){
  const s=r.patch,a=r.actor,t=r.time;
  if(u.stagger>0||u.descending)return;
  enterPhase2(r,u);
  const attack=u.patchAttack;
  if(attack?.kind==='shock'){advanceShock(r,u,attack);return;}
  if(attack?.kind==='missiles'){
    const c=patchRules.missiles;
    while(attack.index<attack.count&&t>=attack.next){throwMissile(r,u,attack.index);attack.index++;attack.next+=c.interval;}
    if(attack.index>=attack.count&&t>=attack.until){u.patchAttack=null;u.patchAim=false;}
    return;
  }
  const busy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(busy||u.bossOpeningUntil>t||!r.visible(u,a))return;
  const begun=s.landedAt??s.duelAt;
  s.shockAt??=begun+patchRules.shock.first;
  if(t>=s.shockAt&&horizontal(u,a)<patchRules.shock.castRange&&heavyOpen(r)){
    beginShock(r,u);s.shockAt=t+patchRules.shock.cycle[phaseOf(u)-1];
    return;
  }
  s.missileAt??=begun+patchRules.missiles.first;
  if(t>=s.missileAt){
    const c=patchRules.missiles;
    u.patchAttack={kind:'missiles',start:t,next:t+c.tell,index:0,count:c.count,until:t+c.tell+c.count*c.interval+.3};
    u.patchAim=true;u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);holdShared(u,t+c.tell+1);
    r.emit('warning',{id:u.id,kind:'barrage',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage});
    s.missileAt=t+c.cycle[phaseOf(u)-1];
  }
}
// A frame the wave just stood up: the descent from the tower top (not on a resume).
export function standUp(r,u){
  if(u.patchUp)return;
  u.patchUp=true;u.yaw=bearing(u,r.actor);u.patchLearned=[];u.liveArmor=liveArmor([]);
  if(!r.patch.resumed){u.descending=true;u.y=Math.max(u.y,patchRules.descent.from);}
}
export const queenInk=ink;
