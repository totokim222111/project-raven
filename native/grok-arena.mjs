// S20-D · arena A-03 Grok (리벨리온 X 4.20 헤비). A 1:1 duel in the ALL-BENCH simulation venue (A) that reuses Grok's frame
// definitions: chapter 20's `wormEnemies.grok` (the X 4.20 heavy name, the Gulf `rebellion` hull at chapter 5's centre and
// radius) and chapter 5's attacks (stage05: the full-throttle rush, 680 / 950 on contact, the 0.76 s
// tell and the 0.8 s turn; the twin gatling, 44 x 12; the two Dodge mecha that chase and burst, 320 each; the hype that
// rises while the pilot only boosts). Chapter 5's pilot reads the highway, the train and the retreat line and chapter 20's
// Grok is an unarmed ally, so the arena flies its own pilot (qwen / llama / minimax / deepseek way).
// 원안 (design/stage_20 3, 30_vr.html A-03 '폭주 부스터·고화력 돌진', stage_05 4.3): AP 29,800 · ACS 3,300.
//   ① 풀 스로틀 어설트 돌진: a telegraphed straight rush at the shared speed ceiling (43.40 m/s; chapter 5's 145 x 0.7
//      predates the ceiling, so the dash runs longer instead), then the 0.8 s turn (the opening the 원안 공략 names).
//   ② 쌍수 고속 머신건: twelve gatling rounds from two muzzles (sixteen, both at once, in the last phase).
//   ③ 파밀리어 도지 메카 2기 사출: two Dodge pods that chase the pilot and burst within 5.3 m (they can be shot down).
//   ④ 도발 리액션: the pilot's boosts without firing raise her hype; hype shortens the gaps between her attacks.
// Phase 3 (the shared arsenal's last cut): the 폭주 부스터 overdrive — the rush comes twice in a row. The shared T5 arsenal
// casts in between (A rank). Her Dodge pods are her own boss-skill summons (C-25, like C-14's afterimages).
import {enemies,stageList} from '../content/stages.mjs';
import {bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,unit,wrap} from '../engine/space.mjs';
import {enemySpeed} from '../engine/assault-drive.mjs';
import {openBoss} from './boss-combat.mjs';
import {readPlayer} from './abyss-combat.mjs';
import {wormEnemies} from './worm-combat.mjs';
import {arenaStage} from './arena-venue.mjs';

const source=stageList.find(stage=>stage.setting?.style==='tidal');
// The arena key of this opponent: its own armour, motion and counter rows, apart from chapter 5's `grok` and chapter 20's
// ally `grok`.
export const arenaGrokId='arena-grok';
export const arenaDogeType='arena-doge';
const boostCap=43.4,room=112,boostCost=13;
const alive=u=>u?.hp>0&&!u.departed;
const contact=(r,id)=>r.units.find(u=>u.id===id);
// Her attacks: chapter 5's numbers (stage05 grokPilot / types.grok volley / doge).
export const grokRules={
  rush:{name:'풀 스로틀 어설트 돌진',tell:.76,dash:1.25,speed:boostCap,damage:680,impact:950,turn:.8,recovery:[1.2,1.3,1.4],overdriveTell:.5},
  gatling:{name:'리벨리온 · 2연장 개틀링',tell:.42,count:12,overdriveCount:16,interval:.072,damage:44,impact:34,speed:195,reach:170},
  doge:{name:'도지 메카 사출',tell:.6,count:2,every:18,hp:420,acs:145,speed:72,fuse:5.3,damage:320,impact:280,blast:9,life:9},
  heavyGap:2.2,
};
// A rank (T5), three phases, A band 100~150 s. The live values below may be overridden by an arena row's `tuning`
// (measurement only; the shipped row carries none). The S20-D measurement runs are in the report.
export const arenaGrok={firstAttack:2.4,gap:[2.4,2.1,1.7],desired:38,hypeGap:.9,enrageSeconds:140,enrageArsenal:1.8,enrageFirepower:1.3};
const tune={...arenaGrok};
const floor=(r,u)=>terrainHeight(u,r.stage);
const phaseOf=u=>Math.min(3,u.bossPhase??1);
const aiming=(p,v,lead)=>({x:p.x+v.x*lead,y:p.y+v.y*lead,z:p.z+v.z*lead});

// The shared speed ceiling holds whatever the cover and the floor add to a step (a solid's push-out, a rising floor).
function ceilingHold(u,x,y,z,dt){
  const moved=Math.hypot(u.x-x,u.y-y,u.z-z),limit=boostCap*dt;
  if(moved>limit){const k=limit/moved;u.x=x+(u.x-x)*k;u.y=y+(u.y-y)*k;u.z=z+(u.z-z)*k;}
  u.vx=(u.x-x)/dt;u.vy=(u.y-y)/dt;u.vz=(u.z-z)/dt;
}
function drive(r,u,yaw,speed,rise,dt,margin=10){
  const x=u.x,y=u.y,z=u.z,k=Math.min(1,boostCap/Math.max(1,Math.hypot(speed,rise)));
  moveBody(u,Math.sin(yaw)*speed*k,-Math.cos(yaw)*speed*k,dt,r.stage);
  u.y=clamp(u.y+rise*k*dt,floor(r,u),Math.min(flightCeiling(u,r.stage),r.stage.limits.ceiling-12));
  const d=Math.hypot(u.x,u.z),max=room-margin;
  if(d>max){u.x*=max/d;u.z*=max/d;}
  ceilingHold(u,x,y,z,dt);
}
function boost(r,u,yaw,kind,cue){
  if(r.time<(u.qbAt??0)||u.en<boostCost)return false;
  u.en-=boostCost;
  const cooldown=1.15+r.random()*.45;
  u.qbAt=r.time+cooldown;
  u.qb={yaw,until:r.time+.42};
  r.emit('enemyBoost',{id:u.id,pos:center(u),dx:Math.sin(yaw),dz:-Math.cos(yaw)});
  r.emit('abyssEvade',{id:u.id,kind,delay:cue&&r.time-cue.start,cooldown,en:u.en});
  return true;
}
// The duel clock starts once the countdown and the intro card are over.
function startClock(r,u){
  const s=r.grok;
  if(s.duelAt!=null)return true;
  if(r.arenaCountdown||u.intro&&!u.intro.ended)return false;
  s.duelAt=r.time;s.nextAttack=r.time+tune.firstAttack;s.dogeAt=r.time+tune.firstAttack+5;u.en=u.maxEn=100;
  r.emit('grokDuel',{id:u.id,pos:center(u)});
  return true;
}
function enrage(r,u){
  const s=r.grok;
  if(s.enraged||r.time-s.duelAt<tune.enrageSeconds||!u.bossBalance)return;
  s.enraged=r.time;u.bossBalance.arsenal=Math.max(u.bossBalance.arsenal??1,tune.enrageArsenal);u.bossBalance.firepower*=tune.enrageFirepower??1;
  r.emit('bossEnrage',{id:u.id,pos:center(u)});
}
// The shared arsenal's phase cuts (balance phases 3) are her phases (the receipt's phases).
function phaseEvent(r,type,e){
  const s=r.grok;
  if(!s||e?.id!==arenaGrokId||type!=='bossArsenalPhase'||e.phase<=(s.phase??1))return;
  s.phase=e.phase;
  const u=contact(r,arenaGrokId);
  if(u){u.bossPhase=Math.max(u.bossPhase??1,e.phase);r.emit('bossPhase',{id:u.id,phase:e.phase,pos:center(u)});}
}
// 원안 ④: boosts without firing raise her hype (chapter 5's rule); hype shortens her gaps.
function hype(r,u,dt){
  const s=r.grok,boosts=r.stats.boosts-(s.lastBoosts??r.stats.boosts);
  s.lastBoosts=r.stats.boosts;
  const quiet=r.time-(r.lastPlayerShot??-10)>=2.6;
  u.hype=clamp((u.hype??0)-dt*.13+(quiet?boosts*.45+(r.actor.ab?dt*.23:0):0),0,1);
}
const heavyOpen=r=>r.time>=(r.grok.heavyAt??0)&&r.time>=(r.nextBossHeavy??0)&&!r.actor.stagger;
const takeHeavy=(r,until)=>{r.grok.heavyAt=until+grokRules.heavyGap;r.nextBossHeavy=Math.max(r.nextBossHeavy??0,until+1.2);};
function holdShared(u,until){
  const brain=u.duelCombat;
  if(brain){brain.nextAttack=Math.max(brain.nextAttack??0,until);brain.laserAt=Math.max(brain.laserAt??0,until+1.5);
    brain.nextEvade=Math.max(brain.nextEvade??0,until);brain.nextReposition=Math.max(brain.nextReposition??0,until);brain.boost=null;}
}
function tell(r,u,kind,seconds,name,damage,extra={}){
  const a=r.actor,t=r.time;
  u.grokAttack={kind,start:t,at:t+seconds,index:0,point:center(a),...extra};
  u.attackWarningUntil=Math.max(u.attackWarningUntil??0,t+seconds);
  holdShared(u,t+seconds+1);
  if(name)r.emit('warning',{id:u.id,kind:kind==='rush'?'charge':kind==='doge'?'summon':'burst',name,pos:center(u),windup:seconds,announcedDamage:damage});
  r.emit('counterAim',{id:u.id,pos:center(u)});
  r.emit('incomingPing');
  r.emit('grokTell',{id:u.id,kind,seconds,target:a.id,pos:center(u)});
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
function launchDoges(r,u){
  const c=grokRules.doge,yaw=bearing(u,r.actor),units=[];
  for(const side of [-1,1]){
    const id='arena-doge-'+(r.grok.doges=(r.grok.doges??0)+1);
    const p={x:u.x+Math.cos(yaw)*side*8,z:u.z+Math.sin(yaw)*side*8};
    units.push({id,type:arenaDogeType,x:p.x,z:p.z,altitude:u.y+4,y:u.y+4,home:{x:p.x,y:u.y+4,z:p.z},dropped:true});
  }
  r.spawnFlight({id:'arena-grok-doges',units},undefined,false);
  for(const e of units){const v=contact(r,e.id);if(v){v.role='familiar';v.bounty=0;v.dogeUntil=r.time+c.life;}}
  r.emit('grokDoge',{id:u.id,count:units.length,pos:center(u)});
}
function release(r,u,attack,dt){
  const a=r.actor,c=grokRules,origin=center(u),phase=phaseOf(u);
  if(attack.kind==='gatling'){
    commit(r,u,attack,c.gatling.speed);
    if(r.time<attack.at)return;
    const yaw=bearing(u,a),sides=phase>=3?[-2.6,2.6]:[attack.index%2?2.6:-2.6];
    for(const side of sides){
      const muzzle={x:origin.x+Math.cos(yaw)*side,y:origin.y+.4,z:origin.z+Math.sin(yaw)*side};
      const spread=(r.random()-.5)*.046,d0=unit(attack.point.x-muzzle.x,attack.point.y-muzzle.y,attack.point.z-muzzle.z);
      const d=unit(d0.x+Math.cos(yaw)*spread,d0.y,d0.z+Math.sin(yaw)*spread);
      const shot=r.shot('enemy',muzzle,d,c.gatling.speed,c.gatling.damage,c.gatling.impact,c.gatling.reach,'rapid',a.id,0);
      shot.ownerId=u.id;shot.color=0xffb276;
    }
    if(attack.index===0)r.emit('enemyFire',{id:u.id,pos:origin,dir:unit(attack.point.x-origin.x,attack.point.y-origin.y,attack.point.z-origin.z),action:'rapid'});
    const count=phase>=3?c.gatling.overdriveCount:c.gatling.count;
    if(++attack.index<count){attack.at+=c.gatling.interval;return;}
    u.grokAttack=null;return;
  }
  if(attack.kind==='doge'){
    if(r.time<attack.at)return;
    launchDoges(r,u);u.grokAttack=null;return;
  }
  if(attack.kind==='rush'){
    if(attack.phase==='tell'){
      commit(r,u,attack,Infinity);
      if(r.time<attack.at)return;
      const p=center(u),q=attack.point;
      attack.phase='run';attack.until=r.time+c.rush.dash;attack.dir=unit(q.x-p.x,q.y-p.y,q.z-p.z);attack.hit=false;
      u.dashPhase='run';
      r.emit('enemyBoost',{id:u.id,pos:p,dx:attack.dir.x,dz:attack.dir.z});
      r.emit('grokRush',{id:u.id,pos:p,overdrive:Boolean(attack.overdrive)});
      return;
    }
    if(attack.phase==='run'){
      const p=center(u),d=attack.dir,speed=c.rush.speed;
      const end={x:p.x+d.x*speed*dt,y:p.y+d.y*speed*dt,z:p.z+d.z*speed*dt};
      const hit=r.trace(p,end,[a],u.radius*.75);
      if(hit.body&&!attack.hit){attack.hit=true;r.hit(a,c.rush.damage,c.rush.impact,'enemy',hit.pos,undefined,'smash',p,null,u.id);}
      const blocked=!hit.body&&hit.pos!==end&&distance(hit.pos,end)>.01,x=u.x,y=u.y,z=u.z;
      moveBody(u,d.x*speed,d.z*speed,dt,r.stage);
      u.y=clamp(u.y+d.y*speed*dt,floor(r,u)+1,r.stage.limits.ceiling-12);
      const dd=Math.hypot(u.x,u.z),max=room-4;
      if(dd>max){u.x*=max/dd;u.z*=max/dd;}
      ceilingHold(u,x,y,z,dt);
      if(blocked||r.time>=attack.until||dd>max){
        attack.phase='turn';attack.until=r.time+c.rush.turn;u.dashPhase='turn';u.vx=u.vy=u.vz=0;
        // The 원안 opening: she turns around for 0.8 s (the shared recovery window, a little longer at higher phases).
        openBoss(r,u,'recovery',c.rush.recovery[phase-1]);
      }
      return;
    }
    if(attack.phase==='turn'){
      u.vx=u.vy=u.vz=0;
      if(r.time<attack.until)return;
      u.dashPhase=null;u.grokAttack=null;
      // 폭주 부스터 (phase 3): the rush comes again at once, on a shorter tell.
      if(phase>=3&&!attack.overdrive&&!u.stagger){
        tell(r,u,'rush',c.rush.overdriveTell,c.rush.name,c.rush.damage,{phase:'tell',overdrive:true});
        takeHeavy(r,r.time+c.rush.overdriveTell+c.rush.dash+c.rush.turn);
      }
    }
  }
}
// Assault range (about 38 m), a little above the pilot, circling inside the venue; boosts back into her band when
// outside it for 0.6 s and dodges on the evade cue (readPlayer: the pilot's fire while she is in the sight).
function grokPilot(r,u,dt){
  const a=r.actor,t=r.time,s=r.grok;
  if(u.type===arenaDogeType)return dogePilot(r,u,dt);
  if(!s||s.duelAt==null){u.vx=u.vy=u.vz=0;return true;}
  u.en=Math.min(u.maxEn??100,(u.en??100)+17*dt);
  const face=bearing(u,a),range=horizontal(u,a);
  if(u.grokAttack?.kind==='rush'&&u.grokAttack.phase!=='tell')return true;
  u.yaw=wrap(u.yaw+clamp(wrap(face-u.yaw),-3.4*dt,3.4*dt));
  if(u.stagger>0||u.recoil>0){u.qb=null;u.vx=u.vy=u.vz=0;return true;}
  const cue=u.evadeCue;
  if(cue&&t>cue.start+.30)u.evadeCue=null;
  else if(cue&&t>=cue.at&&!u.grokAttack){boost(r,u,face+cue.side*Math.PI/2,cue.kind,cue);u.evadeCue=null;}
  if(u.qb?.until>t){drive(r,u,u.qb.yaw,boostCap,0,dt);return true;}
  if(u.grokAttack?.kind==='rush'){u.vx=u.vy=u.vz=0;return true;}
  const near=22,far=72;
  if(range<near||range>far){
    u.outsideAt??=t;
    if(t-u.outsideAt>=.6&&boost(r,u,face+(range<near?Math.PI:0),'range')){u.outsideAt=null;return true;}
  }else u.outsideAt=null;
  const radial=clamp((range-tune.desired)/18,-1,1),side=u.flight?.side||1;
  let yaw=face+Math.atan2(side*.9,radial);
  const ahead={x:u.x+Math.sin(yaw)*20,z:u.z-Math.cos(yaw)*20};
  if(Math.hypot(ahead.x,ahead.z)>room-8){if(u.flight)u.flight.side=-side;yaw=face+Math.atan2(-side*.9,radial);}
  const lift=clamp((Math.max(floor(r,u)+5,a.y+3+Math.sin(t*.81+u.seed)*5)-u.y)*1.1,-10,10);
  drive(r,u,yaw,u.spec.speed*(.84+.16*(u.hype??0)),lift,dt);
  if(u.flight&&Math.sin(t*.41+u.seed)>.985)u.flight.side=-side;
  return true;
}
// 원안 ③ (chapter 5's doge): chase the pilot and burst within 5.3 m; a doge that outlives its flight time falls away.
function dogePilot(r,u,dt){
  const a=r.actor,c=grokRules.doge,t=r.time,boss=contact(r,arenaGrokId);
  if(!alive(boss)||t>=(u.dogeUntil??Infinity)){u.departed=true;return true;}
  if(u.stagger>0){u.vx=u.vy=u.vz=0;return true;}
  const range=distance(center(u),center(a));
  if(range<c.fuse){
    const p=center(u);u.departed=true;
    r.emit('blast',{pos:p,radius:c.blast,size:5,owner:'enemy'});
    r.hit(a,c.damage,c.impact,'enemy',center(a),undefined,'nova',p,null,boss.id);
    r.emit('grokDogeBurst',{id:u.id,pos:p});
    return true;
  }
  const yaw=bearing(u,a),speed=Math.min(boostCap,enemySpeed(u,c.speed));
  u.yaw=yaw;
  const x=u.x,y=u.y,z=u.z;
  moveBody(u,Math.sin(yaw)*speed,-Math.cos(yaw)*speed,dt,r.stage);
  u.y=clamp(u.y+(a.y+1-u.y)*Math.min(1,4.4*dt),floor(r,u)+1,r.stage.limits.ceiling-6);
  ceilingHold(u,x,y,z,dt);
  return true;
}
function chooseAttack(r,u){
  const s=r.grok,phase=phaseOf(u),t=r.time,turn=s.turn=(s.turn??0)+1;
  const dogesOut=r.units.some(v=>v.type===arenaDogeType&&alive(v));
  if(t>=s.dogeAt&&!dogesOut){s.dogeAt=t+grokRules.doge.every;return 'doge';}
  if(phase>=2)return ['rush','gatling','gatling'][turn%3];
  return ['gatling','rush','gatling','gatling'][turn%4];
}
function grokUpdate(r,dt){
  const s=r.grok,u=contact(r,arenaGrokId),a=r.actor,t=r.time;
  if(!alive(u)||!startClock(r,u))return;
  enrage(r,u);hype(r,u,dt);
  const attack=u.grokAttack;
  if(u.stagger>0||u.recoil>0){
    // A tell that has not fired yet is withdrawn (no round from a frozen tell); a rush or a burst in flight stops.
    if(attack){u.grokAttack=null;u.dashPhase=null;}
    return;
  }
  if(attack){release(r,u,attack,dt);return;}
  const busy=u.duelCombat?.attack&&u.duelCombat.attack.at>t;
  if(busy||u.bossOpeningUntil>t||t<s.nextAttack||!r.visible(u,a)||distance(center(u),center(a))>150)return;
  const c=grokRules,kind=chooseAttack(r,u);
  if(kind==='rush'&&(!heavyOpen(r)||horizontal(u,a)<16)){s.nextAttack=t+.4;s.turn--;return;}
  if(kind==='doge')tell(r,u,'doge',c.doge.tell,c.doge.name,c.doge.damage*c.doge.count);
  else if(kind==='gatling')tell(r,u,'gatling',c.gatling.tell,c.gatling.name,c.gatling.damage*c.gatling.count);
  else{tell(r,u,'rush',c.rush.tell,c.rush.name,c.rush.damage,{phase:'tell'});takeHeavy(r,t+c.rush.tell+c.rush.dash+c.rush.turn);}
  s.attacks=(s.attacks??0)+1;(s.kinds??={})[kind]=(s.kinds[kind]??0)+1;
  s.nextAttack=t+tune.gap[phaseOf(u)-1]-tune.hypeGap*(u.hype??0);
}
// The frame spec of the duel: chapter 20's X 4.20 heavy (chapter 5's hull) at the row's AP / ACS, armed, no field marker.
function duelSpec(entry){
  const {unarmed,markerColor,...rest}=wormEnemies.grok;
  return {...rest,boss:{patterns:{},phases:[{at:1,rotation:[]}]},hp:entry.ap,stability:entry.acs,speed:boostCap,
    impactRecovery:entry.impactRecovery??rest.impactRecovery,weapons:[{name:grokRules.rush.name}]};
}
const dogeSpec={...enemies.drone,name:'도지 메카',model:'drone',hp:grokRules.doge.hp,stability:grokRules.doge.acs,radius:1.35,center:1.25,
  speed:grokRules.doge.speed,boss:null,guard:null,fieldBoss:false,volley:null};
export function grokArena(entry,reward){
  Object.assign(tune,arenaGrok,entry.tuning);
  const stage=arenaStage(entry,{id:'arena-grok',grade:'A',episode:5,source,reward,spec:duelSpec(entry),
    opponent:{id:arenaGrokId,type:arenaGrokId,altitude:6},extras:{[arenaDogeType]:dogeSpec},
    mission:{scanner:true,scanPulse:true,pilot:(r,u,dt)=>u.id===arenaGrokId||u.type===arenaDogeType?grokPilot(r,u,dt):false,update:grokUpdate,
      event(r,type,e){readPlayer(r,type,e);phaseEvent(r,type,e);},
      warning(r){
        const at=contact(r,arenaGrokId)?.grokAttack;
        return at?{rush:grokRules.rush.name,gatling:grokRules.gatling.name,doge:grokRules.doge.name}[at.kind]??'':'';
      },
      init(r){
        r.grok={duelAt:null};r.abyss={};
        Object.assign(r.units[0],{en:100,maxEn:100});
        r.actor.staggerDuration=Math.min(r.actor.staggerDuration,1.2);
      }}});
  return {...stage,bossSpeedCap:boostCap};
}
