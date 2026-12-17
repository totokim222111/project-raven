// S13-D · arena B-09 GLM (미러 아티팩트) and B-08 Kimi (문라이트 클론). Two 1:1 duels in the ALL-BENCH simulation venue
// (B) that reuse chapter 13's frames (mirror-kit), its numbers (mirror-combat mirrorRules / mirrorEnemies) and its warned
// EN drain line (startDrain / advanceDrain). Chapter 13's pilots read the sunken basin, the Claude hologram, the radio and
// the pair, so each arena flies its own pilot (qwen / llama / exaone way):
//   B-09 GLM: ① forged-signal decoys x3 every 22 s - the FCS cannot take her while they fly unscanned; a lock that wanted
//     her lands on the decoy nearest the line of sight (the hard toggle stays the pilot's, gaze switching stays, the
//     weapons follow the lock that is shown, the forged lock wobbles its own marker). Scan holds the real signal 12 s;
//     MSL-14's electronic tracking (frame.forgeryImmune) ignores the forgery. ② the mirror cannon (580, 0.8 s tell; the
//     decoys aim with her and throw reflections). The Claude hologram is chapter 13's ambush, not part of the duel.
//   B-08 Kimi: ① she holds a high band over the venue floor and circles, 56 m+ off the pilot. ② the crescent shuriken,
//     five strongly homing rounds (240 each, they give up inside 16 m). ③ the long-context EN drain beam (1.0 s warned
//     line, takes up to 450 EN - never below one quick boost and a half, never the depleted lock - and heals her that much).
// The shared T4 arsenal casts in between (B rank). No other craft than GLM's decoys (boss-skill summons, C-25).
import {stageList} from '../content/stages.mjs';
import {endAnnouncement} from '../engine/announced-shots.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,unit,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {advanceDrain,alive,contact,decoys,drainShotId,draining,holdShared,mirrorEnemies,mirrorRules,retarget,startDrain} from './mirror-combat.mjs';
import {prepareMirrorKit} from './mirror-kit.mjs';
import {arenaStage,buildArena} from './arena-venue.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal');
// The arena keys of these opponents: their own armour, motion and counter rows, apart from chapter 13's `glm` / `kimi`.
export const arenaGlmId='arena-glm',arenaKimiId='arena-kimi';
export const arenaDecoyIds=Array.from({length:60},(_,i)=>'arena-glm-decoy-'+(i+1));
const boostCap=43.4,room=110;
// B rank, AI T4 (B-10's tier), two phases, B band 80~120 s. The live values below may be overridden by an arena row's
// `tuning` (measurement only; the shipped rows carry none). The S13-D measurement runs are in the report.
export const arenaGlm={firstDecoy:4,decoyEvery:mirrorRules.decoy.every,firstCannon:3,cannonGap:1,phase2Decoy:1.2,desired:58,
  enrageSeconds:120,enrageArsenal:2.2,enrageFirepower:1.8};
export const arenaKimi={firstShuriken:3,firstDrain:6,drainCycle:mirrorRules.drain.cycle,shurikenGap:1,phase2Drain:1.5,
  ring:70,keep:mirrorRules.hover.keep,low:mirrorRules.hover.low,high:78,enrageSeconds:120,enrageArsenal:2.2,enrageFirepower:1.8};
const tuneGlm={...arenaGlm},tuneKimi={...arenaKimi};
const phaseOf=u=>u.bossCombatPhase??1;
const floor=(r,u)=>terrainHeight(u,r.stage);

function drive(r,u,yaw,speed,rise,dt,margin=8){
  const x=u.x,y=u.y,z=u.z,k=Math.min(1,boostCap/Math.max(1,Math.hypot(speed,rise)));
  moveBody(u,Math.sin(yaw)*speed*k,-Math.cos(yaw)*speed*k,dt,r.stage);
  u.y=clamp(u.y+rise*k*dt,floor(r,u),Math.min(flightCeiling(u,r.stage),r.stage.limits.ceiling-12));
  const d=Math.hypot(u.x,u.z),max=room-margin;
  if(d>max){u.x*=max/d;u.z*=max/d;}
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
}
// The duel clock starts once the countdown and the intro card are over (both arenas).
function startClock(r,u){
  const s=r.mirror;
  if(s.duelAt!=null)return true;
  if(r.arenaCountdown||u.intro&&!u.intro.ended)return false;
  s.duelAt=r.time;r.emit('mirrorDuel',{id:u.id,pos:center(u)});
  return true;
}
function enrage(r,u,tune){
  const s=r.mirror;
  if(s.enraged||r.time-s.duelAt<tune.enrageSeconds||!u.bossBalance)return;
  s.enraged=r.time;u.bossBalance.arsenal=Math.max(u.bossBalance.arsenal??1,tune.enrageArsenal);u.bossBalance.firepower*=tune.enrageFirepower??1;
  r.emit('bossEnrage',{id:u.id,pos:center(u)});
}
// The shared arsenal's phase cut (balance phases) is her phase: the boss phase cue, then her signature soon after.
function phaseEvent(r,type,e,id,after){
  const s=r.mirror;
  if(!s||e?.id!==id||type!=='bossArsenalPhase'||e.phase<=(s.phase??1))return;
  s.phase=e.phase;
  const u=contact(r,id);
  if(u){u.bossPhase=Math.max(u.bossPhase??1,e.phase);r.emit('bossPhase',{id:u.id,phase:e.phase,pos:center(u)});}
  after(s);
}
const heavyOpen=r=>r.time>=(r.mirror.heavyAt??0)&&r.time>=(r.nextBossHeavy??0)&&!r.actor.stagger;
const takeHeavy=(r,until)=>{r.mirror.heavyAt=until+mirrorRules.heavyGap;r.nextBossHeavy=Math.max(r.nextBossHeavy??0,until+1.2);};
function aimPoint(a,lead){const p=center(a),v=a.travelVelocity??{x:a.vx,y:a.vy,z:a.vz};return {x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead};}

// --- B-09 GLM ------------------------------------------------------------------------------------------------------------
const forging=r=>Boolean(r.mirror&&!r.frame.forgeryImmune&&!(r.mirror.identifiedUntil>r.time)&&
  alive(contact(r,arenaGlmId))&&decoys(r).some(u=>!u.untargetable));
function lineOffset(r,u){
  const a=r.actor,v=r.view,p=center(u),eye={x:a.x,y:a.y+(r.frame.sightHeight??a.center),z:a.z};
  return Math.hypot(wrap(bearing(a,u)-v.yaw),Math.atan2(p.y-eye.y,horizontal(a,u))-v.pitch);
}
// The lock wrapper: she cannot be acquired while the signal is forged; a lock that wanted her lands on the nearest decoy.
function wrapGlmLock(r){
  const update=r.updateLock.bind(r);
  r.updateLock=(i,dt)=>{
    const g=forging(r)?contact(r,arenaGlmId):null,held=g?.untargetable;
    if(g)g.untargetable=true;
    try{update(i,dt);}finally{if(g)g.untargetable=held;}
    const s=r.mirror;
    if(g){
      if(s.lockedGlm||r.hard&&!r.target||r.targetId===arenaGlmId){
        const pick=decoys(r).filter(u=>!u.untargetable&&r.visible(r.actor,u)&&distance(center(u),center(r.actor))<(r.frame.captureRange??186))
          .sort((p,q)=>lineOffset(r,p)-lineOffset(r,q))[0];
        if(pick&&r.targetId!==pick.id){retarget(r,pick);s.forcedLocks=(s.forcedLocks??0)+1;r.emit('mirrorForgedLock',{id:pick.id,pos:center(pick),hard:Boolean(r.hard)});}
      }
      s.lockedGlm=false;
    }else s.lockedGlm=r.targetId===arenaGlmId;
    const t=r.target,fc=r.fireControl;
    if(t?.type==='decoy'&&!t.untargetable&&fc&&fc.id===t.id){
      const k=mirrorRules.decoy.shake;
      fc.lagYaw=Math.sin(r.time*23.7)*k;fc.lagPitch=Math.cos(r.time*19.3)*k*.8;fc.lagAge=0;
    }
  };
}
function deployDecoys(r,u){
  const s=r.mirror,t=r.time,{decoy}=mirrorRules;
  s.decoyAt??=s.duelAt+tuneGlm.firstDecoy;
  if(t<s.decoyAt||u.mirrorAttack)return false;
  s.decoyAt=t+tuneGlm.decoyEvery;s.deploys=(s.deploys??0)+1;
  u.mirrorFlare=true;s.flareUntil=t+1.1;
  for(const v of decoys(r))v.departed=true;
  const identified=s.identifiedUntil>t,units=[],yaw=bearing(r.actor,u),base=floor(r,u);
  for(let k=0;k<decoy.count;k++){
    const id=arenaDecoyIds[s.serial=(s.serial??0)]??null;if(!id)break;s.serial++;
    const ang=yaw+Math.PI/2+(k-1)*1.05,off=decoy.offset*(k===1?1.25:1);
    const p={x:u.x+Math.cos(ang)*off,z:u.z+Math.sin(ang)*off},d=Math.hypot(p.x,p.z);
    if(d>room-6){p.x*=(room-6)/d;p.z*=(room-6)/d;}
    const y=clamp(u.y+(k-1)*6,base+8,base+70);
    units.push({id,type:'decoy',x:p.x,z:p.z,altitude:y,y,home:{x:p.x,y,z:p.z},decoySlot:k,dropped:true});
  }
  if(units.length)r.spawnFlight({id:'arena-glm-decoys',units});
  for(const e of units){const v=contact(r,e.id);if(v){v.role='projection';v.decoyUntil=t+decoy.life;v.decoySlot=e.decoySlot;v.bounty=0;
    if(identified)v.untargetable=true;}}
  r.flashUntil=t+.85;r.echoes=[...units.map(e=>({x:e.x,y:e.y+u.center,z:e.z})),{x:u.x,y:u.y+u.center,z:u.z}];
  r.emit('mirrorDecoys',{id:u.id,pos:center(u),count:units.length,identified,first:s.deploys===1});
  return true;
}
function decoyPilot(r,u,dt){
  const boss=contact(r,arenaGlmId),t=r.time;
  if(!alive(boss)||t>=(u.decoyUntil??0)){u.departed=true;return true;}
  const yaw=bearing(r.actor,boss),k=u.decoySlot??0,ang=yaw+Math.PI/2+(k-1)*1.05,off=mirrorRules.decoy.offset*(k===1?1.25:1)+4*Math.sin(t*1.6+k);
  const goal={x:boss.x+Math.cos(ang)*off,z:boss.z+Math.sin(ang)*off},d0=Math.hypot(goal.x,goal.z);
  if(d0>room-6){goal.x*=(room-6)/d0;goal.z*=(room-6)/d0;}
  const dx=goal.x-u.x,dz=goal.z-u.z,d=Math.hypot(dx,dz),pace=Math.min(boostCap*.95,d*3),base=floor(r,u);
  const x=u.x,y=u.y,z=u.z;
  if(d>.05)moveBody(u,dx/d*pace,dz/d*pace,dt,r.stage);
  u.y+=(clamp(boss.y+(k-1)*6,base+8,base+80)-u.y)*Math.min(1,dt*3);
  u.yaw=boss.yaw;u.mirrorFlare=boss.mirrorFlare;
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
  return true;
}
function beginCannon(r,u){
  const t=r.time,{tell,name,damage}=mirrorRules.cannon;
  u.mirrorAttack={kind:'cannon',start:t,fire:t+tell,until:t+tell+.5};u.mirrorAim=true;
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+tell);
  takeHeavy(r,t+tell);holdShared(u,t+tell+.8);
  r.emit('warning',{id:u.id,kind:'cannon',name,pos:center(u),windup:tell,announcedDamage:damage});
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
function glmPilot(r,u,dt){
  if(u.type==='decoy')return decoyPilot(r,u,dt);
  const a=r.actor,t=r.time;
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  if(u.mirrorAttack){u.vx=u.vy=u.vz=0;u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-5*dt,5*dt));return true;}
  // Mid range, a little above the pilot, circling inside the venue.
  const range=horizontal(u,a),face=bearing(u,a);
  const radial=clamp((range-tuneGlm.desired)/22,-1,1),side=u.flight.side||1;
  let yaw=face+Math.atan2(side*.9,radial);
  const ahead={x:u.x+Math.sin(yaw)*20,z:u.z-Math.cos(yaw)*20};
  if(Math.hypot(ahead.x,ahead.z)>room-6){u.flight.side=-side;yaw=face+Math.atan2(-side*.9,radial);}
  const lift=clamp((Math.max(floor(r,u)+10,a.y+6)-u.y)*1.2,-10,10);
  drive(r,u,yaw,u.spec.speed*.88,lift,dt);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3*dt,3*dt));
  if(Math.sin(t*.41+u.seed)>.985)u.flight.side=-side;
  return true;
}
function glmUpdate(r){
  const s=r.mirror,u=contact(r,arenaGlmId),t=r.time;
  if(!alive(u)||!startClock(r,u))return;
  enrage(r,u,tuneGlm);
  if(t>(s.flareUntil??0))u.mirrorFlare=false;
  if(u.stagger>0){
    // A stagger breaks the cannon's aim before it fires (no shot from a frozen tell).
    if(u.mirrorAttack?.kind==='cannon'&&!u.mirrorAttack.fired){u.mirrorAttack=null;u.mirrorAim=false;for(const v of decoys(r))v.mirrorAim=false;}
    return;
  }
  const attack=u.mirrorAttack;
  if(attack?.kind==='cannon'){
    if(!attack.fired&&t>=attack.fire){attack.fired=true;fireCannon(r,u);openBoss(r,u,'recovery',.9);}
    if(t>=attack.until)u.mirrorAttack=null;
    return;
  }
  deployDecoys(r,u);
  s.cannonAt??=s.duelAt+tuneGlm.firstCannon;
  const busy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(t>=s.cannonAt&&!busy&&heavyOpen(r)&&r.visible(u,r.actor)&&!(u.bossOpeningUntil>t)){
    beginCannon(r,u);s.cannonAt=t+mirrorRules.cannon.cycle[Math.min(2,phaseOf(u)-1)]*tuneGlm.cannonGap;
  }
}
// Scan (X): the real signal is held 12 s; the decoys show hollow (amber) and cannot be locked.
function scanGlm(r){
  const s=r.mirror,u=contact(r,arenaGlmId);
  if(!s||s.duelAt==null||!alive(u))return false;
  if(distance(center(u),center(r.actor))>(r.frame.stats?.scanRange??260)*1.2)return false;
  s.identifiedUntil=r.time+mirrorRules.scanSeconds;s.scans=(s.scans??0)+1;
  const live=decoys(r);
  for(const v of live)v.untargetable=true;
  if(r.target?.type==='decoy')r.clearTarget();
  r.emit('mirrorScan',{id:u.id,pos:center(u),decoys:live.length});
  return true;
}
// The frame spec of a duel: the chapter 13 frame at the row's AP / ACS, no field marker.
function duelSpec(frame,entry,weapon){
  const {markerColor,...rest}=frame;
  return {...rest,hp:entry.ap,stability:entry.acs,impactRecovery:entry.impactRecovery??frame.impactRecovery,weapons:[{name:weapon}]};
}
// The chapter 13 frames' dressing (mirror-kit) loads under the loading cover, so the traffic template already wears it.
function venue(s){
  const root=buildArena(s),board=root.userData.prepareEquipment;
  root.userData.prepareEquipment=async (...args)=>{await Promise.all([board?.(...args),prepareMirrorKit()]);};
  return root;
}
export function glmArena(entry,reward){
  Object.assign(tuneGlm,arenaGlm,entry.tuning);
  const stage=arenaStage(entry,{id:'arena-glm',grade:'B',episode:13,source,reward,
    spec:duelSpec(mirrorEnemies.glm,entry,mirrorRules.cannon.name),
    opponent:{id:arenaGlmId,type:arenaGlmId,altitude:12},
    extras:{decoy:mirrorEnemies.decoy},
    mission:{scanner:true,scanPulse:true,pilot:glmPilot,update:glmUpdate,
      event:(r,type,e)=>phaseEvent(r,type,e,arenaGlmId,s=>{s.decoyAt=Math.min(s.decoyAt??Infinity,r.time+tuneGlm.phase2Decoy);}),
      warning:r=>contact(r,arenaGlmId)?.mirrorAttack?.kind==='cannon'?mirrorRules.cannon.name:'',
      // A decoy breaks on its first hit (no kill, no wreck; it was never a frame).
      damage(r,v,damage,ctx){
        if(ctx.by!=='player'||v.type!=='decoy')return damage;
        if(!v.departed){v.departed=true;r.mirror.pops=(r.mirror.pops??0)+1;r.emit('mirrorDecoyPop',{id:v.id,pos:center(v)});}
        return 0;
      },
      input(r,i){if(i.scan&&r.mirror?.duelAt!=null)scanGlm(r);},
      interaction:r=>r.mirror?.duelAt!=null&&forging(r)?'scan':null,
      marker:(u,r)=>u.type==='decoy'&&u.untargetable?{color:0xf59e0b}:u.id===arenaGlmId&&r.mirror?.identifiedUntil>r.time?{color:0x2dd4bf}:null,
      scanLabel(r){
        const s=r.mirror;
        if(!s||r.combatComplete||s.duelAt==null)return null;
        if(s.identifiedUntil>r.time)return {text:'본체 신호 고정 · '+Math.ceil(s.identifiedUntil-r.time)+'초',color:'#7fe3d4'};
        if(forging(r))return {text:'위조 락온 · 스캔으로 본체 식별',color:'#f5a35b'};
        return null;
      },
      init(r){
        r.mirror={duelAt:null};
        r.actor.staggerDuration=Math.min(r.actor.staggerDuration,1.2);
        wrapGlmLock(r);
      }}});
  return {...stage,buildVenue:venue,bossSpeedCap:boostCap,
    renderReserves:[{id:'arena-glm-decoys',units:arenaDecoyIds.slice(0,6).map(id=>({id,type:'decoy',x:0,z:0,altitude:0}))}]};
}

// --- B-08 Kimi -----------------------------------------------------------------------------------------------------------
function kimiPilot(r,u,dt){
  const a=r.actor,t=r.time;
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  if(u.mirrorAttack){u.vx=u.vy=u.vz=0;u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-5*dt,5*dt));return true;}
  // Circle the venue centre on her ring, keeping her distance from the pilot; bob in her band (원안 '초고도 무한 체공').
  const around=Math.atan2(u.x,u.z),dir=u.flight.side||1;
  const goal={x:Math.sin(around+dir*.35)*tuneKimi.ring,z:Math.cos(around+dir*.35)*tuneKimi.ring};
  const off=horizontal(goal,a);
  if(off<tuneKimi.keep){const away=bearing(a,goal);goal.x=a.x+Math.sin(away)*tuneKimi.keep;goal.z=a.z-Math.cos(away)*tuneKimi.keep;}
  const base=floor(r,u),band=base+tuneKimi.low+(tuneKimi.high-tuneKimi.low)*(.5+.5*Math.sin(t*.27+u.seed));
  const dx=goal.x-u.x,dz=goal.z-u.z,d=Math.hypot(dx,dz);
  drive(r,u,Math.atan2(dx,-dz),Math.min(u.spec.speed*.9,d*1.4),clamp((band-u.y)*1.1,-12,12),dt,10);
  u.yaw=wrap(u.yaw+clamp(wrap(bearing(u,a)-u.yaw),-3*dt,3*dt));
  if(Math.sin(t*.33+u.seed)>.99)u.flight.side=-dir;
  return true;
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
function kimiUpdate(r,dt){
  const s=r.mirror,u=contact(r,arenaKimiId),a=r.actor,t=r.time;
  if(!alive(u)||!startClock(r,u))return;
  enrage(r,u,tuneKimi);
  if(u.stagger>0){
    // A stagger breaks her aim: the drain line is withdrawn (no shot from a frozen tell).
    if(u.mirrorAttack?.kind==='drain'&&draining(r)&&t<draining(r).fire){endAnnouncement(r,drainShotId);u.mirrorAttack=null;u.mirrorAim=false;}
    return;
  }
  // Her band holds even when the shared AI's boosts move her.
  const base=floor(r,u),low=base+tuneKimi.low,high=base+tuneKimi.high;
  if(u.y<low-4)u.y=Math.min(low,u.y+18*(dt??1/60));
  else if(u.y>high+4)u.y=Math.max(high,u.y-18*(dt??1/60));
  const attack=u.mirrorAttack;
  if(attack?.kind==='drain'){
    const done=advanceDrain(r,u);
    if(done){openBoss(r,u,'recovery',1.0);s.drains=(s.drains??0)+1;}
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
  s.drainAt??=s.duelAt+tuneKimi.firstDrain;
  if(t>=s.drainAt&&heavyOpen(r)&&!draining(r)){
    const shotRecord=startDrain(r,u);
    u.mirrorAttack={kind:'drain',start:t,until:shotRecord.fire+.6};
    takeHeavy(r,shotRecord.fire);holdShared(u,shotRecord.fire+.8);
    s.drainAt=t+tuneKimi.drainCycle;
    return;
  }
  s.shurikenAt??=s.duelAt+tuneKimi.firstShuriken;
  if(t>=s.shurikenAt){
    const c=mirrorRules.shuriken;
    u.mirrorAttack={kind:'shuriken',start:t,next:t+c.tell,index:0,count:c.count,until:t+c.tell+c.count*c.interval+.3};
    u.mirrorThrow=true;u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+c.tell);holdShared(u,t+c.tell+1);
    r.emit('warning',{id:u.id,kind:'barrage',name:c.name,pos:center(u),windup:c.tell,announcedDamage:c.damage});
    s.shurikenAt=t+c.cycle[Math.min(2,phaseOf(u)-1)]*tuneKimi.shurikenGap;
  }
}
export function kimiArena(entry,reward){
  Object.assign(tuneKimi,arenaKimi,entry.tuning);
  const stage=arenaStage(entry,{id:'arena-kimi',grade:'B',episode:13,source,reward,
    spec:duelSpec(mirrorEnemies.kimi,entry,mirrorRules.drain.name),
    opponent:{id:arenaKimiId,type:arenaKimiId,altitude:arenaKimi.low+12},
    mission:{scanner:true,pilot:kimiPilot,update:kimiUpdate,
      event:(r,type,e)=>phaseEvent(r,type,e,arenaKimiId,s=>{s.drainAt=Math.min(s.drainAt??Infinity,r.time+tuneKimi.phase2Drain);}),
      warning:r=>draining(r)?mirrorRules.drain.name:'',
      init(r){
        r.mirror={duelAt:null};
        r.actor.staggerDuration=Math.min(r.actor.staggerDuration,1.2);
      }}});
  return {...stage,buildVenue:venue,bossSpeedCap:boostCap};
}
