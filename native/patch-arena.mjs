// S14-D · arena B-07 MiniMax (패치워크 퀸). A 1:1 duel in the ALL-BENCH simulation venue (B) that reuses chapter 14's
// frame (patch-kit through patchEnemies.minimax), its numbers (patch-combat patchRules) and its real-time attribute
// adaptation (learn / liveArmor / hitAttribute / adaptLabel / enterPhase2). The adaptation is hers alone (원안 3.1: her
// armour's mechanic; the pilot's frame learns nothing). Chapter 14's pilot reads the dome, the tower, the curtain and the
// radio, so the arena flies its own pilot (qwen / llama / exaone / mirror way):
//   ① adaptation from the duel clock (the chapter waits for its T-04 line): 3,000 dealt in one attribute (실탄 · 폭발 ·
//     에너지, the shop's own) -> that attribute -70%, the others +25% while one is held; phase 2 (AP 50%) holds two,
//     a third releases the oldest. Shown in the plate colours and the scan label only (no new HUD element).
//   ② the multimodal acoustic shockwave (440, 35 m, two beats, 1.0 s warning): two expanding floor rings, engine ring
//     hazards (drawn and judged by the shared renderer and hazard step); a frame 7 m over the floor or beyond 35 m is safe.
//     A stagger before the first beat withdraws it (no wave from a frozen tell).
//   ③ the patchwork three-colour missiles (230 x 3, 1.8 s guidance, they give up inside 16 m).
// The shared T4 arsenal casts in between (B rank). No other craft (C-25).
import {stageList} from '../content/stages.mjs';
import {bearing,center,clamp,flightCeiling,horizontal,moveBody,terrainHeight,unit,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {adaptLabel,alive,contact,enterPhase2,hitAttribute,holdShared,learn,liveArmor,patchEnemies,patchRules} from './patch-combat.mjs';
import {preparePatchKit} from './patch-kit.mjs';
import {arenaStage,buildArena} from './arena-venue.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal');
// The arena key of this opponent: its own armour, motion and counter rows, apart from chapter 14's `minimax`.
export const arenaMinimaxId='arena-minimax';
const boostCap=43.4,room=110;
// B rank, AI T4 (B-10's tier), two phases, B band 80~120 s. The live values below may be overridden by an arena row's
// `tuning` (measurement only; the shipped row carries none). The S14-D measurement runs are in the report.
export const arenaMinimax={firstShock:6,shockGap:1,firstMissile:3,missileGap:1,phase2Shock:1.5,desired:46,
  enrageSeconds:120,enrageArsenal:2.2,enrageFirepower:1.8};
const tune={...arenaMinimax};
const phaseOf=u=>u.patchPhase2?2:1;
const floor=(r,u)=>terrainHeight(u,r.stage);

function drive(r,u,yaw,speed,rise,dt,margin=8){
  const x=u.x,y=u.y,z=u.z,k=Math.min(1,boostCap/Math.max(1,Math.hypot(speed,rise)));
  moveBody(u,Math.sin(yaw)*speed*k,-Math.cos(yaw)*speed*k,dt,r.stage);
  u.y=clamp(u.y+rise*k*dt,floor(r,u),Math.min(flightCeiling(u,r.stage),r.stage.limits.ceiling-12));
  const d=Math.hypot(u.x,u.z),max=room-margin;
  if(d>max){u.x*=max/d;u.z*=max/d;}
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
}
// The duel clock starts once the countdown and the intro card are over; her armour starts even then.
function startClock(r,u){
  const s=r.patch;
  if(s.duelAt!=null)return true;
  if(r.arenaCountdown||u.intro&&!u.intro.ended)return false;
  s.duelAt=r.time;u.patchLearned=[];u.liveArmor=liveArmor([]);
  r.emit('patchDuel',{id:u.id,pos:center(u)});
  return true;
}
function enrage(r,u){
  const s=r.patch;
  if(s.enraged||r.time-s.duelAt<tune.enrageSeconds||!u.bossBalance)return;
  s.enraged=r.time;u.bossBalance.arsenal=Math.max(u.bossBalance.arsenal??1,tune.enrageArsenal);u.bossBalance.firepower*=tune.enrageFirepower??1;
  r.emit('bossEnrage',{id:u.id,pos:center(u)});
}
// The shared arsenal's phase cut (balance phases) is her phase cue (the receipt's phases); her own phase 2 (two learned
// attributes, quicker waves) is the original's AP 50% (enterPhase2).
function phaseEvent(r,type,e){
  const s=r.patch;
  if(!s||e?.id!==arenaMinimaxId)return;
  if(type==='patchPhase'){s.shockAt=Math.min(s.shockAt??Infinity,r.time+tune.phase2Shock);return;}
  if(type!=='bossArsenalPhase'||e.phase<=(s.phase??1))return;
  s.phase=e.phase;
  const u=contact(r,arenaMinimaxId);
  if(u){u.bossPhase=Math.max(u.bossPhase??1,e.phase);r.emit('bossPhase',{id:u.id,phase:e.phase,pos:center(u)});}
}
const heavyOpen=r=>r.time>=(r.patch.heavyAt??0)&&r.time>=(r.nextBossHeavy??0)&&!r.actor.stagger;
const takeHeavy=(r,until)=>{r.patch.heavyAt=until+patchRules.heavyGap;r.nextBossHeavy=Math.max(r.nextBossHeavy??0,until+1.2);};

// ② The shockwave: two floor rings queued behind the warning (engine ring hazards, negative age = still to come).
function beginShock(r,u){
  const t=r.time,c=patchRules.shock,origin={x:u.x,y:floor(r,u),z:u.z},life=c.radius/c.speed;
  const attack={kind:'shock',start:t,fire:t+c.tell,until:t+c.tell+(c.beats-1)*c.interval+life+.2,origin};
  u.patchAttack=attack;u.patchCharge=true;u.attackWarningUntil=Math.max(u.attackWarningUntil??0,attack.fire);
  takeHeavy(r,attack.fire);holdShared(u,attack.until+.6);
  for(let k=0;k<c.beats;k++)r.hazards.push({id:++r.serial,ownerId:u.id,kind:'ring',patchShock:t,hit:new Set(),pos:{...origin},
    age:-(c.tell+k*c.interval),life,reach:c.radius,width:c.band/2,high:origin.y+c.height,damage:c.damage,impact:c.impact});
  r.emit('warning',{id:u.id,kind:'nova',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage});
  r.emit('patchShockTell',{id:u.id,pos:origin,seconds:c.tell});
  r.patch.shocks=(r.patch.shocks??0)+1;
}
function advanceShock(r,u,attack){
  const t=r.time,c=patchRules.shock;
  while((attack.beat??0)<c.beats&&t>=attack.fire+(attack.beat??0)*c.interval){
    attack.beat=(attack.beat??0)+1;u.patchCharge=attack.beat<c.beats;
    r.emit('enemyFire',{id:u.id,pos:center(u),dir:{x:0,y:0,z:0},action:'nova'});
    r.emit('patchShock',{id:u.id,pos:attack.origin,beat:attack.beat});
  }
  if(t>=attack.until){u.patchAttack=null;u.patchCharge=false;openBoss(r,u,'recovery',.9);}
}
function withdrawShock(r,u){
  const at=u.patchAttack?.start;
  r.hazards=r.hazards.filter(h=>!(h.patchShock===at&&h.age<0));
  u.patchAttack=null;u.patchCharge=false;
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
// Mid range, a little above the pilot, circling inside the venue (the shared AI drives her between her casts).
function queenPilot(r,u,dt){
  const a=r.actor,t=r.time;
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  if(u.patchAttack){u.vx=u.vy=u.vz=0;u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-5*dt,5*dt));return true;}
  const range=horizontal(u,a),face=bearing(u,a);
  const radial=clamp((range-tune.desired)/22,-1,1),side=u.flight.side||1;
  let yaw=face+Math.atan2(side*.9,radial);
  const ahead={x:u.x+Math.sin(yaw)*20,z:u.z-Math.cos(yaw)*20};
  if(Math.hypot(ahead.x,ahead.z)>room-6){u.flight.side=-side;yaw=face+Math.atan2(-side*.9,radial);}
  const lift=clamp((Math.max(floor(r,u)+8,a.y+5)-u.y)*1.2,-10,10);
  drive(r,u,yaw,u.spec.speed*.86,lift,dt);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3*dt,3*dt));
  if(Math.sin(t*.41+u.seed)>.985)u.flight.side=-side;
  return true;
}
function queenUpdate(r){
  const s=r.patch,u=contact(r,arenaMinimaxId),a=r.actor,t=r.time;
  if(!alive(u)||!startClock(r,u))return;
  enrage(r,u);
  enterPhase2(r,u);
  const attack=u.patchAttack;
  if(u.stagger>0){
    if(attack?.kind==='shock'&&t<attack.fire)withdrawShock(r,u);
    return;
  }
  if(attack?.kind==='shock'){advanceShock(r,u,attack);return;}
  if(attack?.kind==='missiles'){
    const c=patchRules.missiles;
    while(attack.index<attack.count&&t>=attack.next){throwMissile(r,u,attack.index);attack.index++;attack.next+=c.interval;}
    if(attack.index>=attack.count&&t>=attack.until){u.patchAttack=null;u.patchAim=false;}
    return;
  }
  const busy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(busy||u.bossOpeningUntil>t||!r.visible(u,a))return;
  s.shockAt??=s.duelAt+tune.firstShock;
  if(t>=s.shockAt&&horizontal(u,a)<patchRules.shock.castRange&&heavyOpen(r)){
    beginShock(r,u);s.shockAt=t+patchRules.shock.cycle[phaseOf(u)-1]*tune.shockGap;
    return;
  }
  s.missileAt??=s.duelAt+tune.firstMissile;
  if(t>=s.missileAt){
    const c=patchRules.missiles;
    u.patchAttack={kind:'missiles',start:t,next:t+c.tell,index:0,count:c.count,until:t+c.tell+c.count*c.interval+.3};
    u.patchAim=true;u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);holdShared(u,t+c.tell+1);
    r.emit('warning',{id:u.id,kind:'barrage',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage});
    s.missileAt=t+c.cycle[phaseOf(u)-1]*tune.missileGap;
  }
}
// The frame spec of the duel: the chapter 14 frame at the row's AP / ACS, no field marker.
function duelSpec(entry){
  const {markerColor,...rest}=patchEnemies.minimax;
  return {...rest,hp:entry.ap,stability:entry.acs,impactRecovery:entry.impactRecovery??rest.impactRecovery,weapons:[{name:patchRules.shock.name}]};
}
// The chapter 14 dressing (patch-kit: the plates take the learned colours) loads under the loading cover.
function venue(s){
  const root=buildArena(s),board=root.userData.prepareEquipment;
  root.userData.prepareEquipment=async (...args)=>{await Promise.all([board?.(...args),preparePatchKit()]);};
  return root;
}
export function minimaxArena(entry,reward){
  Object.assign(tune,arenaMinimax,entry.tuning);
  const stage=arenaStage(entry,{id:'arena-minimax',grade:'B',episode:14,source,reward,spec:duelSpec(entry),
    opponent:{id:arenaMinimaxId,type:arenaMinimaxId,altitude:10},
    mission:{scanner:true,scanPulse:true,pilot:(r,u,dt)=>u.id===arenaMinimaxId?queenPilot(r,u,dt):false,update:queenUpdate,
      event:phaseEvent,
      warning:r=>contact(r,arenaMinimaxId)?.patchAttack?.kind==='shock'?patchRules.shock.name:'',
      // Her armour learns from what reaches it (after the armour of that moment), from the duel clock on.
      damage(r,v,damage,ctx){
        if(ctx.by==='player'&&v.id===arenaMinimaxId&&r.patch?.duelAt!=null&&damage>0)learn(r,v,hitAttribute(r,ctx),damage);
        return damage;
      },
      scanLabel(r){
        const s=r.patch;
        if(!s||r.combatComplete||s.duelAt==null)return null;
        const text=adaptLabel(contact(r,arenaMinimaxId));
        return text?{text,color:'#7fe3d4'}:null;
      },
      init(r){
        r.patch={duelAt:null,dealt:[0,0,0]};
        // The lobby and opening scan describe the adaptive plate before it
        // learns a hit. Do not inherit the campaign variant's fixed defences.
        const boss=contact(r,arenaMinimaxId);
        if(boss)boss.liveArmor=liveArmor([]);
        r.actor.staggerDuration=Math.min(r.actor.staggerDuration,1.2);
      }}});
  return {...stage,buildVenue:venue,bossSpeedCap:boostCap};
}
