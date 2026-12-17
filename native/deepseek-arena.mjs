// S18/19-D · arena A-04 DeepSeek (청해 루미너스 R1). A 1:1 duel in the ALL-BENCH simulation venue (A) that reuses chapter 8's
// DeepSeek: the same whale housing (stage08 abyssEnemies.deepseek, Gulf `rival-deepseek`), the same weapons (the core beam,
// the torpedo fan, the twin rifle, the feint) and her evade reading (abyss-combat readPlayer). Chapter 8's pilot reads the
// abyss dome, its cover columns and the three-way duel, so the arena flies its own pilot (qwen / llama / minimax way).
// 원안 (design/30_vr.html, stage_18 3): '저EN 고화력 MoE 연사. 고래 장갑 기반 코어 내구도(HP) 대폭 강화', AP 27,500 · ACS 3,100.
//   ① MoE 익스퍼트 연사: eight beam rounds from two muzzles (the low-EN rapid fire: she spends no EN on it).
//   ② 심해 압축 코어 빔: a piercing beam after a 0.95 s tell (a narrow side beam joins it from phase 2), then a recovery window.
//   ③ 심해 어뢰 일제: eight homing torpedoes in a fan (chapter 8's numbers), then a recovery window.
//   ④ the feint (chapter 8): a tell that she cancels with a quick boost.
// Phase 3 (the shared arsenal's last cut): the 'full expert' burst — both muzzles at once, quicker turns.
// The shared T5 arsenal casts in between (A rank). No other craft (C-25).
import {stageList} from '../content/stages.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,sphereEntry,terrainHeight,unit,wallEntry,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {readPlayer} from './abyss-combat.mjs';
import {abyssEnemies} from './stage08.mjs';
import {arenaStage} from './arena-venue.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal');
// The arena key of this opponent: its own armour, motion and counter rows, apart from chapter 8's `deepseek`.
export const arenaDeepseekId='arena-deepseek';
const boostCap=43.4,room=112,boostCost=13;
const alive=u=>u?.hp>0&&!u.departed;
const contact=(r,id)=>r.units.find(u=>u.id===id);
// Her attacks (chapter 8 abyss-combat numbers for the core beam, the torpedoes and the rifle; the MoE burst is new).
export const deepseekRules={
  moe:{name:'MoE 익스퍼트 연사',tell:.55,count:8,interval:.11,damage:150,impact:70,speed:420,reach:190},
  core:{name:'심해 압축 코어 빔',tell:.95,damage:650,impact:640,width:1.7,side:{damage:220,impact:110,width:.8},recovery:[1.35,1.5,1.65],reach:182},
  torpedo:{name:'심해 어뢰 일제',tell:.7,count:8,interval:.115,damage:190,impact:119,speed:112,reach:220,turnRate:.91,ignition:.12,recovery:1.35},
  feint:{tell:.3},
  heavyGap:2.2,
};
// A rank (T5), three phases, A band 100~150 s. The live values below may be overridden by an arena row's `tuning`
// (measurement only; the shipped row carries none). The S18/19-D measurement runs are in the report.
export const arenaDeepseek={firstAttack:2.6,gap:[2.3,2.0,1.6],desired:56,enrageSeconds:140,enrageArsenal:1.8,enrageFirepower:1.3};
const tune={...arenaDeepseek};
const floor=(r,u)=>terrainHeight(u,r.stage);
const phaseOf=u=>Math.min(3,u.bossPhase??1);
const aiming=(p,v,lead)=>({x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead});

function drive(r,u,yaw,speed,rise,dt,margin=10){
  const x=u.x,y=u.y,z=u.z,k=Math.min(1,boostCap/Math.max(1,Math.hypot(speed,rise)));
  moveBody(u,Math.sin(yaw)*speed*k,-Math.cos(yaw)*speed*k,dt,r.stage);
  u.y=clamp(u.y+rise*k*dt,floor(r,u),Math.min(flightCeiling(u,r.stage),r.stage.limits.ceiling-12));
  const d=Math.hypot(u.x,u.z),max=room-margin;
  if(d>max){u.x*=max/d;u.z*=max/d;}
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
}
function boost(r,u,yaw,kind,cue){
  if(r.time<(u.qbAt??0)||u.en<boostCost)return false;
  u.en-=boostCost;
  const cooldown=1.23+r.random()*.48;
  u.qbAt=r.time+cooldown;
  u.qb={yaw,until:r.time+.42};
  r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(yaw),dz:-Math.cos(yaw)});
  r.emit('abyssEvade',{id:u.id,kind,delay:cue&&r.time-cue.start,cooldown,en:u.en});
  return true;
}
// The duel clock starts once the countdown and the intro card are over.
function startClock(r,u){
  const s=r.deep;
  if(s.duelAt!=null)return true;
  if(r.arenaCountdown||u.intro&&!u.intro.ended)return false;
  s.duelAt=r.time;s.nextAttack=r.time+tune.firstAttack;u.en=u.maxEn=100;
  r.emit('deepDuel',{id:u.id,pos:center(u)});
  return true;
}
function enrage(r,u){
  const s=r.deep;
  if(s.enraged||r.time-s.duelAt<tune.enrageSeconds||!u.bossBalance)return;
  s.enraged=r.time;u.bossBalance.arsenal=Math.max(u.bossBalance.arsenal??1,tune.enrageArsenal);u.bossBalance.firepower*=tune.enrageFirepower??1;
  r.emit('bossEnrage',{id:u.id,pos:center(u)});
}
// The shared arsenal's phase cuts (balance phases 3) are her phases (the receipt's phases).
function phaseEvent(r,type,e){
  const s=r.deep;
  if(!s||e?.id!==arenaDeepseekId||type!=='bossArsenalPhase'||e.phase<=(s.phase??1))return;
  s.phase=e.phase;
  const u=contact(r,arenaDeepseekId);
  if(u){u.bossPhase=Math.max(u.bossPhase??1,e.phase);r.emit('bossPhase',{id:u.id,phase:e.phase,pos:center(u)});}
}
const heavyOpen=r=>r.time>=(r.deep.heavyAt??0)&&r.time>=(r.nextBossHeavy??0)&&!r.actor.stagger;
const takeHeavy=(r,until)=>{r.deep.heavyAt=until+deepseekRules.heavyGap;r.nextBossHeavy=Math.max(r.nextBossHeavy??0,until+1.2);};
function holdShared(u,until){
  const brain=u.duelCombat;
  if(brain){brain.nextAttack=Math.max(brain.nextAttack??0,until);brain.laserAt=Math.max(brain.laserAt??0,until+1.5);}
}
function tell(r,u,kind,seconds,name,damage){
  const a=r.actor,t=r.time;
  u.deepAttack={kind,start:t,at:t+seconds,index:0,point:aiming(center(a),a.travelVelocity??{x:0,y:0,z:0},seconds*.4)};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+seconds);
  holdShared(u,t+seconds+1);
  if(name)r.emit('warning',{id:u.id,kind:kind==='torpedo'?'barrage':kind==='core'?'beam':'burst',name,pos:center(u),windup:seconds,announcedDamage:damage});
  r.emit('counterAim',{id:u.id,pos:center(u)});
  r.emit('incomingPing');
  r.emit('abyssTell',{id:u.id,kind,seconds,target:a.id,pos:center(u)});
}
// The aim point is taken 0.1 s before each release (a pilot who moves on the tell is not where the round goes).
function commit(r,u,attack,speed){
  if(attack.committed===attack.index)return;
  const windup=attack.at-r.time;
  if(windup>.1)return;
  attack.committed=attack.index;
  const a=r.actor,body=center(a),v={x:a.vx??0,y:a.vy??0,z:a.vz??0};
  let aim=body;
  for(let i=0;i<3;i++){const time=Math.max(0,windup)+(speed===Infinity?0:distance(center(u),aim)/speed);aim=aiming(body,v,time);}
  attack.point=aim;
}
function beam(r,u,origin,aim,stats,width){
  const a=r.actor,d=unit(aim.x-origin.x,aim.y-origin.y,aim.z-origin.z);
  const end=aiming(origin,d,deepseekRules.core.reach),wall=Math.min(1,wallEntry(origin,end,r.stage));
  let stop=wall,hit=false;
  const at=sphereEntry(origin,end,center(a),a.radius+width);
  if(at<wall&&a.hp>0){r.hit(a,stats.damage,stats.impact,'enemy',aiming(origin,d,at*deepseekRules.core.reach),1,'beam',origin,null,u.id);hit=true;}
  r.emit('enemyRay',{id:u.id,pos:origin,end:aiming(origin,d,stop*deepseekRules.core.reach),diameter:width*2,color:0x62f1fb,contact:hit,action:'beam'});
}
function release(r,u,attack){
  const a=r.actor,c=deepseekRules,origin=center(u),yaw=bearing(u,a),phase=phaseOf(u);
  if(attack.kind==='feint'){
    const turned=boost(r,u,yaw+(u.seed>3?1:-1)*1.57,'feint');
    r.emit('abyssFeint',{id:u.id,cancelled:turned,delay:turned?0:.55});
    if(turned){u.deepAttack=null;return;}
    // Not enough EN to cancel: the feint turns into a core beam (its own tell).
    u.deepAttack=null;tell(r,u,'core',.55,c.core.name,c.core.damage);return;
  }
  if(attack.kind==='moe'){
    commit(r,u,attack,c.moe.speed);
    if(r.time<attack.at)return;
    const sides=phase>=3?[-3.7,3.7]:[attack.index%2?3.7:-3.7];
    for(const side of sides){
      const muzzle={x:origin.x+Math.cos(yaw)*side,y:origin.y+.6,z:origin.z+Math.sin(yaw)*side};
      const d=unit(attack.point.x-muzzle.x,attack.point.y-muzzle.y,attack.point.z-muzzle.z);
      const shot=r.shot('enemy',muzzle,d,c.moe.speed,c.moe.damage,c.moe.impact,c.moe.reach,'beam',a.id,0);
      shot.ownerId=u.id;shot.color=0x7fe9ff;
    }
    if(attack.index===0)r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(attack.point.x-origin.x,attack.point.y-origin.y,attack.point.z-origin.z),action:'beam'});
    if(++attack.index<c.moe.count){attack.at+=c.moe.interval;return;}
    u.deepAttack=null;return;
  }
  if(attack.kind==='core'){
    commit(r,u,attack,Infinity);
    if(r.time<attack.at)return;
    beam(r,u,origin,attack.point,c.core,c.core.width);
    if(phase>=2){
      const across={x:Math.cos(yaw),z:Math.sin(yaw)},muzzle={x:origin.x+across.x*5,y:origin.y+2,z:origin.z+across.z*5};
      if(wallEntry(origin,muzzle,r.stage)===Infinity)beam(r,u,muzzle,{x:attack.point.x-across.x*6,y:attack.point.y,z:attack.point.z-across.z*6},c.core.side,c.core.side.width);
    }
    r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(attack.point.x-origin.x,attack.point.y-origin.y,attack.point.z-origin.z),action:'beam'});
    u.deepAttack=null;u.duelWeakSide=phase===1?-1:1;
    openBoss(r,u,'recovery',c.core.recovery[phase-1]);
    return;
  }
  if(attack.kind==='torpedo'){
    commit(r,u,attack,c.torpedo.speed);
    if(r.time<attack.at)return;
    const side=(attack.index-(c.torpedo.count-1)/2)*2.05,p=attack.point;
    const tube={x:origin.x+Math.cos(yaw)*side,y:origin.y-3,z:origin.z+Math.sin(yaw)*side};
    const aim={x:p.x+Math.cos(yaw)*side*.55,y:Math.max(p.y-1.1,floor(r,{x:p.x,z:p.z})+1.4),z:p.z+Math.sin(yaw)*side*.55};
    const d=unit(aim.x-tube.x,aim.y-tube.y,aim.z-tube.z);
    const round=r.shot('enemy',tube,d,c.torpedo.speed,c.torpedo.damage,c.torpedo.impact,c.torpedo.reach,'missile',a.id,0,0,
      {kind:'missile',turnRate:c.torpedo.turnRate,ignition:c.torpedo.ignition});
    round.ownerId=u.id;round.deepTorpedo=true;
    if(attack.index===0)r.emit('enemyFire',{id:u.id,pos:tube,dir:d,action:'missile'});
    if(++attack.index<c.torpedo.count){attack.at+=c.torpedo.interval;return;}
    u.deepAttack=null;
    openBoss(r,u,'recovery',c.torpedo.recovery);
  }
}
// Mid range (about 56 m), a little above the pilot, strafing inside the venue; boosts back into her band when outside it
// for 0.65 s and dodges on the evade cue (readPlayer: the pilot's fire while she is in the sight).
function whalePilot(r,u,dt){
  const a=r.actor,t=r.time,s=r.deep;
  if(!s||s.duelAt==null){u.vx=u.vy=u.vz=0;return true;}
  u.en=Math.min(u.maxEn??100,(u.en??100)+16*dt);
  const face=bearing(u,a),range=horizontal(u,a);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3*dt,3*dt));
  if(u.stagger>0||u.recoil>0){u.qb=null;u.vx=u.vy=u.vz=0;return true;}
  const cue=u.evadeCue;
  if(cue&&t>cue.start+.30)u.evadeCue=null;
  else if(cue&&t>=cue.at){boost(r,u,face+cue.side*Math.PI/2,cue.kind,cue);u.evadeCue=null;}
  if(u.qb?.until>t){drive(r,u,u.qb.yaw,boostCap,0,dt);return true;}
  if(u.deepAttack?.kind==='core'&&t<u.deepAttack.at){u.vx=u.vy=u.vz=0;return true;}
  const near=36,far=88;
  if(range<near||range>far){
    u.outsideAt??=t;
    if(t-u.outsideAt>=.65&&boost(r,u,face+(range<near?Math.PI:0),'range')){u.outsideAt=null;return true;}
  }else u.outsideAt=null;
  const radial=clamp((range-tune.desired)/22,-1,1),side=u.flight?.side||1;
  let yaw=face+Math.atan2(side*.85,radial);
  const ahead={x:u.x+Math.sin(yaw)*20,z:u.z-Math.cos(yaw)*20};
  if(Math.hypot(ahead.x,ahead.z)>room-8){if(u.flight)u.flight.side=-side;yaw=face+Math.atan2(-side*.85,radial);}
  const lift=clamp((Math.max(floor(r,u)+6,a.y+4+Math.sin(t*.73+u.seed)*6)-u.y)*1.1,-10,10);
  drive(r,u,yaw,u.spec.speed*.82,lift,dt);
  if(u.flight&&Math.sin(t*.37+u.seed)>.985)u.flight.side=-side;
  return true;
}
function chooseAttack(r,u){
  const s=r.deep,phase=phaseOf(u),turn=s.turn=(s.turn??0)+1;
  if(turn%5===3)return 'feint';
  if(phase>=3)return ['moe','core','moe','torpedo'][turn%4];
  if(phase===2)return ['moe','torpedo','core'][turn%3];
  return ['moe','core','moe','torpedo'][turn%4];
}
function whaleUpdate(r){
  const s=r.deep,u=contact(r,arenaDeepseekId),a=r.actor,t=r.time;
  if(!alive(u)||!startClock(r,u))return;
  enrage(r,u);
  const attack=u.deepAttack;
  if(u.stagger>0||u.recoil>0){
    // A tell that has not fired yet is withdrawn (no round from a frozen tell); a burst in flight stops.
    if(attack)u.deepAttack=null;
    return;
  }
  if(attack){release(r,u,attack);return;}
  const busy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(busy||u.bossOpeningUntil>t||t<s.nextAttack||!r.visible(u,a)||distance(center(u),center(a))>150)return;
  const c=deepseekRules,kind=chooseAttack(r,u);
  if((kind==='core'||kind==='torpedo')&&!heavyOpen(r)){s.nextAttack=t+.4;s.turn--;return;}
  if(kind==='feint')tell(r,u,'feint',c.feint.tell,'',0);
  else if(kind==='moe')tell(r,u,'moe',c.moe.tell,c.moe.name,c.moe.damage*c.moe.count);
  else if(kind==='core'){tell(r,u,'core',c.core.tell,c.core.name,c.core.damage);takeHeavy(r,t+c.core.tell);}
  else{tell(r,u,'torpedo',c.torpedo.tell,c.torpedo.name,c.torpedo.damage*c.torpedo.count);takeHeavy(r,t+c.torpedo.tell+c.torpedo.count*c.torpedo.interval);}
  s.attacks=(s.attacks??0)+1;(s.kinds??={})[kind]=(s.kinds[kind]??0)+1;
  s.nextAttack=t+tune.gap[phaseOf(u)-1];
}
// The frame spec of the duel: the chapter 8 whale housing at the row's AP / ACS, no field marker.
function duelSpec(entry){
  const {markerColor,...rest}=abyssEnemies.deepseek;
  return {...rest,hp:entry.ap,stability:entry.acs,speed:boostCap,impactRecovery:entry.impactRecovery??rest.impactRecovery,
    weapons:[{name:deepseekRules.core.name}]};
}
export function deepseekArena(entry,reward){
  Object.assign(tune,arenaDeepseek,entry.tuning);
  const stage=arenaStage(entry,{id:'arena-deepseek',grade:'A',episode:8,source,reward,spec:duelSpec(entry),
    opponent:{id:arenaDeepseekId,type:arenaDeepseekId,altitude:8},
    mission:{scanner:true,scanPulse:true,pilot:(r,u,dt)=>u.id===arenaDeepseekId?whalePilot(r,u,dt):false,update:whaleUpdate,
      event(r,type,e){readPlayer(r,type,e);phaseEvent(r,type,e);},
      warning(r){
        const at=contact(r,arenaDeepseekId)?.deepAttack;
        return at?{moe:deepseekRules.moe.name,core:deepseekRules.core.name,torpedo:deepseekRules.torpedo.name}[at.kind]??'':'';
      },
      init(r){
        r.deep={duelAt:null};r.abyss={};
        Object.assign(r.units[0],{en:100,maxEn:100});
        r.actor.staggerDuration=Math.min(r.actor.staggerDuration,1.2);
      }}});
  return {...stage,bossSpeedCap:boostCap};
}
