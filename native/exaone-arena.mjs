// S11/12-D · arena C-14 Exaone (트라이-윙 엘리시온). A 1:1 duel in the ALL-BENCH simulation venue that reuses chapter 12's
// Exaone: the same frame (exaone-kit), the same warned rail line (hub-combat startSnipe/advanceSnipe: 0.9 s sight line,
// 920, the 1.1 s recoil stop), the Tri-Wing ring every 20 s (soft lock off through jamLock, two afterimages; scan holds the
// real signal), the 80 m back-boost kite and the shared T5 arsenal. Chapter 12's pilot reads the dome, the hub doors and
// the ceasefire, so the arena flies its own pilot (qwen-arena / llama-arena way). No retreat line, no ceasefire, no other
// craft than her own afterimages (C-25).
import {stageList} from '../content/stages.mjs';
import {endAnnouncement} from '../engine/announced-shots.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,wrap} from '../engine/space.mjs';
import {openBoss} from './boss-combat.mjs';
import {advanceSnipe,alive,contact,holdShared,hubEnemies,hubRules,jamLock,snipeId,sniping,startSnipe} from './hub-combat.mjs';
import {prepareExaoneKit} from './exaone-kit.mjs';
import {arenaStage,buildArena} from './arena-venue.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal');
// The arena key of this opponent: its own armour, motion and counter rows, apart from chapter 12's `exaone`.
export const arenaExaoneId='arena-exaone';
export const arenaEchoIds=Array.from({length:40},(_,i)=>'arena-exaone-echo-'+(i+1));
const boostCap=43.4,room=110;
// C rank, AI T5 (S-6): the rail line a little less often than in the dome (the shared T5 arsenal gets room between
// shots), the first ring early (the arena has no T-04 exchange to wait for), a ring right after the phase 2 cut, and an
// enrage at 72 s (C band 60~90 s): the arsenal presses harder, the rail line comes round sooner and may overlap a
// barrage, so a long fight turns against the pilot (S11/12-D measurement: runs t1~t22 in the report).
export const arenaExaone={firstSnipe:3.2,snipeGap:1.4,firstRing:7,phase2Ring:1.2,enrageSeconds:72,enrageArsenal:2.2,enrageFirepower:1,enrageSnipeGap:.6,enrageOverlap:true,desired:72};
// The live values (an arena row may carry 	uning overrides for measurement; the shipped row carries none).
const tune={...arenaExaone};
const phaseOf=u=>u.bossCombatPhase??1;

const drive=(r,u,yaw,speed,rise,dt)=>{
  const x=u.x,y=u.y,z=u.z,k=Math.min(1,boostCap/Math.max(1,Math.hypot(speed,rise)));
  moveBody(u,Math.sin(yaw)*speed*k,-Math.cos(yaw)*speed*k,dt,r.stage);
  u.y=clamp(u.y+rise*k*dt,terrainHeight(u,r.stage),Math.min(flightCeiling(u,r.stage),r.stage.limits.ceiling-12));
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
};
function beginSnipe(r,u){
  const shotRecord=startSnipe(r,u);
  u.hubAttack={kind:'snipe',start:r.time,fire:shotRecord.fire,until:shotRecord.fire+hubRules.sniper.recoil};
  // Enraged, the shared arsenal no longer waits out her recoil stop (the rail line and a barrage can overlap).
  holdShared(u,r.hub?.enraged&&tune.enrageOverlap?shotRecord.fire:u.hubAttack.until+.3);
}
function beginKite(r,u){
  const away=bearing(r.actor,u);
  // Back-boost toward the most open side of the venue (the hex fence stops a straight 80 m retreat near the edge).
  let best=away,score=-Infinity;
  for(const off of [0,.5,-.5,1,-1,1.5,-1.5]){
    const yaw=away+off,end={x:u.x+Math.sin(yaw)*hubRules.kite.back,z:u.z-Math.cos(yaw)*hubRules.kite.back};
    const left=room-Math.hypot(end.x,end.z)-Math.abs(off)*6;if(left>score){score=left;best=yaw;}
  }
  u.hubAttack={kind:'kite',start:r.time,yaw:best,until:r.time+hubRules.kite.back/boostCap+.15};
  u.kiteReady=r.time+hubRules.kite.cooldown;
  holdShared(u,u.hubAttack.until+.6);
  r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(best),dz:-Math.cos(best)});
  r.emit('hubKite',{id:u.id,pos:center(u)});
}
function pilot(r,u,dt){
  if(u.type==='echo')return echoPilot(r,u,dt);
  const a=r.actor,t=r.time;
  if(u.stagger>0||u.recoil>0){u.vx=u.vy=u.vz=0;return true;}
  const attack=u.hubAttack;
  if(attack?.kind==='kite'){
    const left=attack.until-t;
    drive(r,u,attack.yaw,boostCap*.98,left>.35?hubRules.kite.rise/(attack.until-attack.start):0,dt);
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
  // Default flight while the shared AI rests: hold the sniper band above the pilot and circle (inside the venue).
  const range=horizontal(u,a),face=bearing(u,a);
  const radial=clamp((range-tune.desired)/24,-1,1),side=u.flight.side||1;
  let yaw=face+Math.atan2(side*.9,radial);
  const ahead={x:u.x+Math.sin(yaw)*20,z:u.z-Math.cos(yaw)*20};
  if(Math.hypot(ahead.x,ahead.z)>room){u.flight.side=-side;yaw=face+Math.atan2(-side*.9,radial);}
  const lift=clamp((Math.max(14,a.y+10)-u.y)*1.2,-10,10);
  drive(r,u,yaw,u.spec.speed*.9,lift,dt);
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3*dt,3*dt));
  if(Math.sin(t*.37+u.seed)>.985)u.flight.side=-side;
  return true;
}
// Duel clock (stage update, every frame): the rail line, the kite trigger.
function duel(r,u){
  const s=r.hub,a=r.actor,t=r.time,attack=u.hubAttack;
  if(u.stagger>0){
    // A stagger breaks her aim: the line is withdrawn (no shot from a frozen tell).
    if(attack?.kind==='snipe'&&t<attack.fire){endAnnouncement(r,snipeId);u.hubAttack=null;u.hubAim=false;}
    return;
  }
  if(attack?.kind==='snipe'){
    const done=advanceSnipe(r,u);
    if(done){openBoss(r,u,'recovery',hubRules.sniper.recoil);r.emit('hubRecoil',{id:u.id,pos:center(u),seconds:hubRules.sniper.recoil});}
    if(t>=attack.until&&!sniping(r))u.hubAttack=null;
    return;
  }
  if(attack)return;
  if(horizontal(u,a)<hubRules.kite.range&&t>=(u.kiteReady??0)&&!(u.bossOpeningUntil>t)){beginKite(r,u);return;}
  s.snipeAt??=s.duelAt+tune.firstSnipe;
  const brainBusy=!(s.enraged&&tune.enrageOverlap)&&u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(t>=s.snipeAt&&!brainBusy&&!sniping(r)&&r.visible(u,a)&&!(u.bossOpeningUntil>t)){
    beginSnipe(r,u);s.snipeAt=t+hubRules.sniper.cycle[Math.min(2,phaseOf(u)-1)]*(s.enraged?tune.enrageSnipeGap:tune.snipeGap);
  }
}
// 원안 ② the Tri-Wing ring: soft lock off (unless the scan holds the real signal), two afterimages beside her.
function ring(r,u){
  const s=r.hub,t=r.time,rule=hubRules.ring;
  s.ringAt??=s.duelAt+tune.firstRing;
  if(t<s.ringAt)return false;
  s.ringAt=t+rule.every;s.rings=(s.rings??0)+1;
  u.hubRing=true;s.ringFlashUntil=t+.9;
  const identified=s.identifiedUntil>t;
  const released=!identified&&jamLock(r,rule.release,{release:true});
  for(const v of r.units)if(v.type==='echo'&&alive(v))v.departed=true;
  const units=[],yaw=bearing(r.actor,u);
  for(const side of [-1,1]){
    const id=arenaEchoIds[s.echoes=(s.echoes??0)]??null;if(!id)break;s.echoes++;
    const p={x:u.x+Math.cos(yaw)*side*rule.offset,z:u.z+Math.sin(yaw)*side*rule.offset},d=Math.hypot(p.x,p.z);
    if(d>room-4){p.x*=(room-4)/d;p.z*=(room-4)/d;}
    units.push({id,type:'echo',x:p.x,z:p.z,altitude:u.y,y:u.y,home:{x:p.x,y:u.y,z:p.z},echoSide:side,dropped:true});
  }
  if(units.length)r.spawnFlight({id:'arena-exaone-echoes',units});
  for(const e of units){const v=contact(r,e.id);if(v){v.role='projection';v.echoUntil=t+rule.life;v.echoSide=e.echoSide;v.bounty=0;
    if(identified)v.untargetable=true;}}
  r.flashUntil=t+.85;r.echoes=units.map(e=>({x:e.x,y:e.y+u.center,z:e.z}));
  r.emit('hubRing',{id:u.id,pos:center(u),released,identified,first:s.rings===1});
  return true;
}
function echoPilot(r,u,dt){
  const boss=contact(r,arenaExaoneId),t=r.time;
  if(!alive(boss)||t>=(u.echoUntil??0)){u.departed=true;return true;}
  const yaw=bearing(r.actor,boss),side=u.echoSide??1,off=hubRules.ring.offset+4*Math.sin(t*1.7+side);
  const goal={x:boss.x+Math.cos(yaw)*side*off,z:boss.z+Math.sin(yaw)*side*off};
  const dx=goal.x-u.x,dz=goal.z-u.z,d=Math.hypot(dx,dz),pace=Math.min(boostCap*.95,d*3);
  const x=u.x,y=u.y,z=u.z;
  if(d>.05)moveBody(u,dx/d*pace,dz/d*pace,dt,r.stage);
  u.y+=(boss.y-u.y)*Math.min(1,dt*3);
  u.yaw=boss.yaw;u.hubAim=boss.hubAim;u.hubRing=boss.hubRing;
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
  return true;
}
// Scan (X): the real signal is held for 12 s; the afterimages show hollow (amber) and cannot be locked.
function scan(r){
  const s=r.hub,u=contact(r,arenaExaoneId);
  if(!s||s.duelAt==null||!alive(u))return false;
  if(distance(center(u),center(r.actor))>(r.frame.stats?.scanRange??260)*1.2)return false;
  s.identifiedUntil=r.time+hubRules.scanSeconds;s.scans=(s.scans??0)+1;
  for(const v of r.units)if(v.type==='echo'&&alive(v))v.untargetable=true;
  if(r.target?.type==='echo')r.clearTarget();
  r.emit('hubScan',{id:u.id,pos:center(u)});
  return true;
}
function update(r){
  const s=r.hub,t=r.time,u=contact(r,arenaExaoneId);
  if(!alive(u))return;
  if(s.duelAt==null){
    if(r.arenaCountdown||u.intro&&!u.intro.ended)return;
    s.duelAt=t;u.en=u.maxEn=100;r.emit('hubDuel',{id:u.id,pos:center(u)});
  }
  if(!s.enraged&&t-s.duelAt>=tune.enrageSeconds&&u.bossBalance){
    s.enraged=t;u.bossBalance.arsenal=Math.max(u.bossBalance.arsenal??1,tune.enrageArsenal);u.bossBalance.firepower*=tune.enrageFirepower;r.emit('bossEnrage',{id:u.id,pos:center(u)});
  }
  duel(r,u);
  ring(r,u);
  if(u.hubRing&&t>(s.ringFlashUntil??0))u.hubRing=false;
}
function event(r,type,e){
  const s=r.hub;
  if(!s||e?.id!==arenaExaoneId)return;
  // The shared arsenal's phase cut (balance phases) is her phase: the boss phase cue and a ring straight after it.
  if(type==='bossArsenalPhase'&&e.phase>(s.phase??1)){
    s.phase=e.phase;
    const u=contact(r,arenaExaoneId);
    if(u){u.bossPhase=Math.max(u.bossPhase??1,e.phase);r.emit('bossPhase',{id:u.id,phase:e.phase,pos:center(u)});}
    s.ringAt=Math.min(s.ringAt??Infinity,r.time+tune.phase2Ring);
  }
}
export function exaoneArena(entry,reward){
  Object.assign(tune,arenaExaone,entry.tuning);
  const {retreatAP,markerColor,...frame}=hubEnemies.exaone;
  const spec={...frame,hp:entry.ap,stability:entry.acs,impactRecovery:entry.impactRecovery??frame.impactRecovery,
    weapons:[{name:hubRules.sniper.name}]};
  const stage=arenaStage(entry,{id:'arena-exaone',grade:'C',episode:12,source,reward,spec,
    opponent:{id:arenaExaoneId,type:arenaExaoneId,altitude:14},
    extras:{echo:hubEnemies.echo},
    mission:{scanner:true,scanPulse:true,pilot,update,event,
      warning:r=>sniping(r)?hubRules.sniper.name:'',
      // An afterimage breaks on the first hit (no kill, no wreck).
      damage(r,v,damage,ctx){
        if(ctx.by!=='player'||v.type!=='echo')return damage;
        if(!v.departed){v.departed=true;r.emit('hubEchoPop',{id:v.id,pos:center(v)});}
        return 0;
      },
      input(r,i){if(i.scan&&r.hub?.duelAt!=null)scan(r);},
      interaction:r=>r.hub?.duelAt!=null&&r.units.some(u=>u.type==='echo'&&alive(u)&&!u.untargetable)?'scan':null,
      marker:(u,r)=>u.type==='echo'&&u.untargetable?{color:0xf59e0b}:u.id===arenaExaoneId&&r.hub?.identifiedUntil>r.time?{color:0x7dd3fc}:null,
      scanLabel(r){
        const s=r.hub;
        if(!s||r.combatComplete||s.duelAt==null)return null;
        if(s.identifiedUntil>r.time)return {text:'본체 신호 고정 · '+Math.ceil(s.identifiedUntil-r.time)+'초',color:'#7fe3d4'};
        if(r.units.some(u=>u.type==='echo'&&alive(u)))return {text:'잔상 2기 · 스캔으로 본체 식별',color:'#f5a35b'};
        return null;
      },
      init(r){
        r.hub={duelAt:null};
        r.actor.staggerDuration=Math.min(r.actor.staggerDuration,1.2);
        // Soft lock release (the ring): the soft target stays clear while the jam lasts; a hard lock stays (L3).
        const updateLock=r.updateLock.bind(r);
        r.updateLock=(i,dt)=>{updateLock(i,dt);if(!r.hard&&r.hub.softOffUntil>r.time&&r.targetId)r.clearTarget();};
      }}});
  // Exaone's frame dressing (exaone-kit) loads under the loading cover, so the traffic template already wears it.
  const buildVenue=s=>{
    const root=buildArena(s),board=root.userData.prepareEquipment;
    root.userData.prepareEquipment=async (...args)=>{await Promise.all([board?.(...args),prepareExaoneKit()]);};
    return root;
  };
  return {...stage,buildVenue,bossSpeedCap:boostCap,
    renderReserves:[{id:'arena-exaone-echoes',units:arenaEchoIds.slice(0,4).map(id=>({id,type:'echo',x:0,z:0,altitude:0}))}]};
}
