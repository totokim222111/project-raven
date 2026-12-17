import {stageTransmission,waypointTransmission} from './radio-voice.mjs';
import {castUnit} from '../content/campaign/hulls.mjs';
import {campaignStep,onStoryArrival,campaignDamage,campaignPilot,freshStory,friendly,targetable} from './campaign-events.mjs';
import {fittedFrame} from '../content/frames.mjs';
import {defeatFeedback,hitFeedback,staggerFeedback} from './strike-feedback.mjs';
import {isMelee} from '../content/weapons.mjs';
import {advanceSwings,beginSwing} from './melee-sweep.mjs';
import {advanceBraces,beginBrace,brakeForWeapon,cancelCommitments,cannonStance,movementAuthority,reservedEnergy} from './firing-stance.mjs';
import {advanceMount,linkedFire,availableRounds,discharge,freshMount,freshLock,updateFireControl,positionFireControl,fireControlAim} from './armament.mjs';
import {advanceAssault,boostSpeed,cutAssault,freshAssault,limitMotion} from './assault-drive.mjs';
import {partners} from '../content/partners.mjs';
import {CrewRadio} from './crew-radio.mjs';
import {enemies as enemyTypes, firstStage} from '../content/stages.mjs';
import {advanceFieldwork,advanceService,flyCourier,holdStation} from './fieldwork.mjs';
import {advanceGuide,guidePoint} from './flight-guides.mjs';
import {captureCheckpoint,initCheckpoints,restoreCheckpoint} from './checkpoints.mjs';
import {prepareHarbor,strikeTerrain,blastHarbor,ramHarbor} from './harbor-props.mjs';
import {conditionMet,dispatchReinforcements,visitZones} from './scenario.mjs';
import {advanceBoss,advanceBossHazards,bossArmorDamage,canCommitBoss,interruptBoss,releaseBossAttack,steerBossShot,turnProjectile} from './boss-patterns.mjs';
import {flyEnemy,frontalGuard,makeFlightPlan,updateVolley} from './enemy-flight.mjs';
import {emplacementRules,emplacements} from '../content/emplacements.mjs';
import {advanceBossAnnouncements,announcedShots,recordBossAnnouncement} from './announced-shots.mjs';
import {advanceEmplacements,destroyEmplacement,emplacementArmor,emplacementImpactPredictions,emplacementStates,initEmplacement} from './emplacement-control.mjs';
import {emplacementResting,finishFixedVolley,syncFixedVolley} from './emplacement-budget.mjs';
import {at,bearing,center,clamp,distance,ease,insideGroundZone,flightCeiling,freshTravel,horizontal,moveBody,seeded,separateHulls,sphereEntry,terrainHeight,unit,wallEntry,wrap} from './space.mjs';

export const idleInput=()=>({x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:false,lock:false,cycle:0,repair:false,fire:[false,false,false,false]});
export const staggerRatio=body=>body.stagger>0?1:clamp(body.impact/body.stability,0,1);
// A ground jump (even when held through takeoff) is never an in-air tap.
// Count in simulation seconds so a slow XR frame cannot fire multiple toggles.
const hoverTap=.24;
function releaseHover(run,reason){
  const a=run.actor;
  a.hoverPress=null;
  if(!a.hovering)return;
  a.hovering=false;
  run.emit('hoverEnd',{reason,pos:center(a)});
}
function hoverInput(run,fly,press,dt,locked){
  const a=run.actor;
  if(a.grounded||a.launchLift||a.enDepleted||a.awaitFlyRelease||a.hp<=0||locked||a.ab||a.abPhase==='charge'){
    releaseHover(run,a.grounded?'landed':a.enDepleted?'redline':'interrupted');
    return;
  }
  if(press)a.hoverPress=0;
  if(a.hoverPress==null)return;
  if(fly){
    a.hoverPress+=dt;
    if(a.hoverPress>hoverTap)a.hoverPress=null;
    return;
  }
  a.hoverPress=null;
  if(a.hovering){releaseHover(run,'tap');return;}
  if(a.en<=0)return;
  a.hovering=true;a.vy=0;a.jumpCoast=0;a.legJump=false;a.qRise=0;
  run.emit('hoverStart',{pos:center(a)});
}
const jumpCoast=.15; // A short ground press launches on the legs before a held input lights the ascent jets.
const direction=(yaw,pitch=0)=>({x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)});
export function canRicochet(w){
  return Boolean(w&&w.effectiveRange!=null&&w.effectiveRange<w.range&&!w.blastRadius&&
    w.family!=='missile'&&!w.launchInterval&&!w.part?.turnRate&&!isMelee(w.action));
}
export function rangeProfile(w,travel,ricochet=false){
  if(w?.effectiveRange==null||w.effectiveRange>=w.range||travel<=w.effectiveRange)
    return {damage:1,impact:1,ricochet:false};
  if(!ricochet||!canRicochet(w)){
    const f=1-.22*clamp((travel-w.effectiveRange)/(w.range-w.effectiveRange),0,1);
    return {damage:f,impact:f,ricochet:false};
  }
  const grace=Math.min(w.range,w.effectiveRange*1.08);
  if(travel<=grace){
    const t=clamp((travel-w.effectiveRange)/Math.max(.01,grace-w.effectiveRange),0,1);
    return {damage:1-.35*t,impact:1-.42*t,ricochet:false};
  }
  return {damage:.14,impact:.10,ricochet:true};
}
function rangeDamage(w,travel){
  return rangeProfile(w,travel,false).damage;
}
const baseBody=(id,pt,hp,centerHeight,radius)=>({
  id,...pt,y:0,vx:0,vy:0,vz:0,yaw:0,hp,maxHp:hp,center:centerHeight,radius,
  impact:0,stagger:0,recoil:0,recoilGrace:0,hurt:0,flash:0,
  ...freshTravel()
});
const contactHold={blade:.27,lash:.21,smash:.36,charge:.34};

function applyContactRecoil(body,action,guarded){
  if(!contactHold[action]||body.hp<=0||body.stagger>0||body.recoilGrace>0)return 0;
  // A committed boss attack keeps its telegraphed timing until its ACS actually breaks.
  if(body.spec?.boss&&(body.pattern||body.bossMotion))return 0;
  const mass=body.spec?.boss ? .35 : body.spec?.elite ? .55 : 1;
  const duration=contactHold[action]*mass*(guarded ? .45 : 1);
  body.recoil=duration;
  body.recoilGrace=duration+(body.spec?.boss ? .52 : .25);
  return duration;
}
function impactPoint(victim,pos,source){
  const middle=center(victim);
  if(distance(pos,middle)>.15)return {pos,normal:unit(pos.x-middle.x,pos.y-middle.y,pos.z-middle.z)};
  const normal=source&&distance(source,middle)>.15?unit(source.x-middle.x,source.y-middle.y,source.z-middle.z):unit(0,.35,1);
  const r=victim.radius*.82;
  return {pos:{x:middle.x+normal.x*r,y:middle.y+normal.y*r,z:middle.z+normal.z*r},normal};
}
let runSerial=0;

export class Sortie {
  constructor(frameId='commander',levels={},stage=firstStage,checkpoint=null,outfit=null){
    this.stage=prepareHarbor(this,stage);this.frame=outfit??fittedFrame(frameId,levels);
    this.actionFeedback=Boolean(this.frame.build?.assembly);
    // Arena duels use the same quick hard-lock, AB ignition and acceleration as the campaign (ACTION-3d).
    // Chapter 6 keeps the authored timing: its runway escape beams and the input-clear test are timed to it.
    this.quickEntry=this.actionFeedback&&(Boolean(stage.arenaRank)||stage.episode!==6);
    this.runId=Date.now().toString(36)+'-'+(++runSerial)+'-'+Math.random().toString(36).slice(2,8);
    this.random=seeded(stage.seed);this.status='active';this.reason='';this.time=0;this.engaged=0;this.kills=0;this.reward=0;
    const f=this.frame;
    this.actor=baseBody('player',stage.start,f.ap,2.45,2.0);
    this.actor.y=stage.launchAltitude??0;
    Object.assign(this.actor,{en:f.en,maxEn:f.en,delay:0,enDepleted:false,poweredClimb:false,hovering:false,hoverPress:null,flyHeld:false,awaitFlyRelease:false,jumpCoast:0,
      qb:0,qbLock:0,...freshAssault(),cruise:false,glide:true,grounded:true,repair:f.repairKits??2,
      stability:f.stability,impactRecovery:f.impactRecovery,staggerDuration:f.staggerDuration});
    this.partner=partners[frameId];this.comms=new CrewRadio(this.partner);this.assistReady=0;
    this.view={yaw:0,pitch:0};this.hard=false;this.targetId=null;this.occluded=0;this.aimTime=0;this.targetDistance=0;this.levelAfterLoss=false;
    if(f.fireControl==='two-stage')this.fireControl=freshLock();
    this.units=[];this.projectiles=[];this.hazards=[];this.events=[];this.waves=new Set();this.zones=new Set();this.zoneTimes=new Map();
    this.mounts=this.frame.weapons.map(freshMount);this.shots=[0,0,0,0];this.stats={damage:0,received:0,stagger:0,boosts:0,assists:0,ricochets:0,playerHits:0,qbRedlines:0};this.serial=0;this.swingSequence=0;
    this.swings=[null,null,null,null];this.actor.swings=this.swings;
    this.braces=[null,null,null,null];this.actor.braces=this.braces;
    this.waypoint=null;this.sector=null;this.routeIndex=0;
    this.bountyEarned=0;this.claimedBounties=new Set();
    this.completedTasks=new Set();this.task=null;this.taskElapsed=0;this.patrolKills=0;this.patrolAlerts=new Set();
    this.story=stage.scheduled?freshStory():null;
    initCheckpoints(this,levels);
    if(!checkpoint||!restoreCheckpoint(this,checkpoint,stage.enemies||enemyTypes))this.progress();
  }
  emit(type,data={}){
    recordBossAnnouncement(this,type,data);
    if(type==='destroy'&&data.feedback)this.markAction(data.feedback);
    const e={type,...data};this.events.push(e);this.comms.event(e,this);if(this.events.length>220)this.events.shift();}
  drain(){return this.events.splice(0);}
  get cool(){return this.mounts.map(m=>m.cool);}
  get announcedShots(){return announcedShots(this);}
  get emplacements(){return emplacementStates(this);}
  get emplacementImpacts(){return emplacementImpactPredictions(this);}
  get rounds(){return this.mounts.map(m=>m.loaded??m.remaining);}
  get guide(){return guidePoint(this);}
  get bosses(){
    return this.units.filter(u=>targetable(u)&&u.spec.boss&&(!this.story||horizontal(u,this.actor)<240)&&(!u.spec.fieldBoss||!u.station||u.guardAlert)).sort((a,b)=>Number(!!a.spec.fieldBoss)-Number(!!b.spec.fieldBoss)||horizontal(a,this.actor)-horizontal(b,this.actor));
  }
  get boss(){return this.bosses[0]??this.units.findLast(u=>u.spec.boss&&!u.spec.fieldBoss&&u.hp<=0)??null;}
  get requiredKills(){
    const targets=this.stage.engagement?.requiredTargets;
    return targets?this.units.filter(u=>u.hp<=0&&(targets.includes(u.id)||u.supportWave)).length:this.kills-this.patrolKills;
  }
  get payout(){
    const base=this.stage.reward??0,bounty=this.bountyEarned;
    const relic=(this.stage.zones||[]).reduce((sum,z)=>sum+(this.zones.has(z.id)?z.reward||0:0),this.story?.flags['grok-joined']?600:0);
    return {base,bounty,relic,total:base+bounty+relic};
  }
  isThreat(u){return targetable(u)&&(!u.emplacement?.deployment?.optionalReward||u.emplacement.active&&u.emplacement.awakeSince!=null)&&
    (!u.station||(u.patrol?u.patrolAlert:u.guardAlert));}
  get target(){return this.units.find(e=>e.id===this.targetId && targetable(e))||null;}
  radio(key){const message=stageTransmission(this.stage,key);if(message)this.emit('radio',message);}
  progress(dt=0){
    if(this.status!=='active')return;
    if(this.actor.hp>0){
      visitZones(this,dt);advanceFieldwork(this,dt);advanceService(this,dt);
      if(this.story)campaignStep(this,dt);
    }
    for(const wave of this.stage.waves){
      if(this.waves.has(wave.id))continue;
      if(!conditionMet(wave.when,this))continue;
      if(wave.approach){
        const next=wave.approach;
        if(this.waypoint&&this.waypoint!==next)continue;
        if(this.waypoint!==next){
          this.waypoint=next;this.routeIndex=0;
          for(const patrol of this.stage.patrols||[])if(patrol.leg===wave.id&&!patrol.deployment)this.spawnFlight(patrol,patrol);
          this.emit('waypoint',waypointTransmission(this.stage,wave));
        }
        if(!advanceGuide(this)||this.beforeWave?.(wave)===false)continue;
        captureCheckpoint(this,'beforeWave',wave.id);
        this.waypoint=null;this.actor.cruise=false;this.emit('arrival',{id:wave.id,name:next.name,pos:{x:next.x,y:next.height,z:next.z}});
      }else{
        if(this.beforeWave?.(wave)===false)continue;
        captureCheckpoint(this,'beforeWave',wave.id);
      }
      if(wave.site)this.sector=wave;
      this.waves.add(wave.id);
      this.spawnFlight(wave);
      if(this.story)onStoryArrival(this,wave);
      this.radio(wave.radio);
      if(wave.task&&this.actor.hp>0)advanceFieldwork(this,0);
    }
    if(this.actor.hp>0){
      for(const deployment of this.stage.emplacementDeployments??[]){
        if(!conditionMet(deployment.when,this))continue;
        const units=deployment.units.filter(s=>!this.priorDefeats.has(s.id)&&!this.units.some(u=>u.id===s.id));
        if(units.length)this.spawnFlight({...deployment,units});
      }
      dispatchReinforcements(this);
    }
    if(this.actor.hp<=0){
      this.status='lost';this.reason='공동 기체 AP 소진';
    }else if(this.story?.failure){
      this.status='lost';this.reason=this.story.failure;
    }else if(this.stage.fail && conditionMet(this.stage.fail,this)){
      this.status='lost';this.reason=this.stage.failMessage||'임무 조건 미달';
    }else if(conditionMet(this.stage.win,this)){
      this.win();
    }
    if(this.status==='won'&&this.story)this.story.ending=this.stage.episode===15?'return':'cleared';
    if(this.status!=='active')this.emit('end',{status:this.status});
  }
  win(){this.status='won';this.reward=this.payout.total;this.radio('clear');}
  spawnFlight(flight,patrol=null,announce=true){
    for(const sp of flight.units){
      const spec=emplacements[sp.type]??castUnit(this.stage.enemies||enemyTypes,sp,this.stage.episode,this.frame.id);
      const u=baseBody(sp.id,sp,spec.hp,spec.center??(spec.boss?5.1:spec.model==='drone'?1.4:2.05),spec.radius);
      u.waveId=flight.id;
      const random=sp.squadron||sp.emplacement?.optionalReward!=null?
        seeded(sp.id.split('').reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),533)):this.random;
      Object.assign(u,{spec,stability:spec.stability,y:sp.altitude??spec.altitude,seed:random()*6.28,cool:2+random()*1.7,phase:0,pattern:null,step:0,recovery:2.2,lastHeal:-60,angry:false});
      u.bounty=sp.squadron?0:sp.lineCaptain?360:this.stage.bounties?.[sp.type]??0;
      if(patrol||flight.site&&this.stage.engagement?.optionalGuards&&(!spec.boss||spec.fieldBoss)){
        u.station={x:u.x,z:u.z,y:u.y,radius:patrol?.radius??this.stage.engagement?.guardRadius??155,trail:[]};
        if(patrol){u.patrol=patrol;u.patrolAlert=false;}else u.guardAlert=!u.lookout;
      }
      u.flight=makeFlightPlan(u);if(spec.boss?.counter){u.counterReady=true;u.cool=0;}u.yaw=bearing(u,this.actor);u.aim=null;
      if(spec.grade==='emplacement'){
        u.emplacement={deployment:sp.emplacement??{},ammo:sp.emplacement?.ammo};
        initEmplacement(this,u);
        u.bounty=this.stage.emplacementTest?0:this.stage.bounties?.medium??this.stage.bounties?.turret??emplacementRules.bounty;
      }else if(spec.emplacementKind){
        u.emplacement={};
        initEmplacement(this,u);
      }
      if(this.story){u.faction=sp.faction??'enemy';if(friendly(u)||u.track||u.barrier)u.station=null;}
      u.impactRecovery=spec.impactRecovery??spec.stability*.12;
      u.staggerDuration=spec.staggerDuration??(spec.boss?2.05:1.02);
      if(spec.boss){u.bossPhase=1;u.lanes=[];u.marks=[];u.openAfter=0;u.bossMotion=null;
        if(spec.model==='rival-heart')u.step=sp.groupIndex===3?3:sp.groupIndex-1;
      }
      if(flight.id===this.stage.chase?.dock&&spec.boss&&this.zones.has('convoy-cut')){u.recovery=6.4;u.cool=6.4;u.counterReady=false;}
      this.units.push(u);
      if(this.priorDefeats.has(u.id)){u.hp=0;continue;}
      if(announce)this.emit('spawn',{id:u.id,pos:center(u),boss:!!spec.boss});
    }
  }
  visible(a,b){return wallEntry(center(a),center(b),this.stage)===Infinity;}
  updateLock(i,dt,elapsed=dt){
    if(this.fireControl)return updateFireControl(this,i,dt,elapsed);
    const a=this.actor,v=this.view;
    if(i.lock)this.hard=!this.hard;
    const old=this.target;
    if(this.targetId&&!old)this.levelAfterLoss=true;
    if(!this.hard||i.lookY)this.levelAfterLoss=false;
    if(this.levelAfterLoss)v.pitch-=v.pitch*ease(3,dt);
    if(!this.hard||!old){
      const yaw=a.ab?clamp(i.lookX*.47,-1.14*dt,1.14*dt):i.lookX;
      const pitch=a.ab?clamp(i.lookY*.54,-.79*dt,.79*dt):i.lookY;
      v.yaw=wrap(v.yaw+yaw);v.pitch=clamp(v.pitch+pitch,-1.46,1.46);
    }
    const eye=center(a),candidates=[];
    if(this.frame.sightHeight!=null)eye.y=a.y+this.frame.sightHeight;
    for(const e of this.units){
      if(!targetable(e))continue;
      const p=center(e),d=distance(eye,p),yaw=wrap(bearing(a,e)-v.yaw),pitch=Math.atan2(p.y-eye.y,horizontal(a,e))-v.pitch;
      if(d>186||!this.visible(a,e))continue;
      candidates.push({e,d,yaw,pitch,score:Math.hypot(yaw,pitch*1.15)+d*.00125});
    }
    const focused=()=>candidates.filter(c=>Math.abs(c.yaw)<.75 && Math.abs(c.pitch)<.57).sort((l,r)=>l.score-r.score)[0]?.e||null;
    let target=old;
    if(!this.hard){
      this.occluded=0;
      // Acquire around the hull boresight. An intentional stick pull always wins over magnetism.
      const cone=c=>Math.hypot(c.yaw/.38,c.pitch/.30)/(this.frame.softLockScale??1);
      const inside=candidates.filter(c=>cone(c)<(c.e===old?1.12:1));
      inside.sort((l,r)=>(l.score-(l.e===old?.05:0))-(r.score-(r.e===old?.05:0)));
      const c=inside[0];target=c?.e??null;
      if(c){
        const steering=Math.hypot(i.lookX,i.lookY)/Math.max(dt,.001);
        const weight=Math.max(0,1-steering/1.25)*clamp(1.3-cone(c)*.8,.22,1);
        const gain=ease(a.ab?3.4:6.3,dt)*weight;
        v.yaw=wrap(v.yaw+c.yaw*gain);v.pitch=clamp(v.pitch+c.pitch*gain,-1.46,1.46);
      }
    }
    else {
      if(old){
        this.occluded=candidates.some(c=>c.e===old)?0:this.occluded+dt;
        if(this.occluded>.82||horizontal(a,old)>197)target=null;
      }
      if(i.cycle&&i.cycleAxis==='pitch'){
        const anchor=candidates.find(c=>c.e===old),basePitch=anchor?.pitch||0,baseYaw=anchor?.yaw||0;
        const choices=candidates.filter(c=>c.e!==old&&(c.pitch-basePitch)*Math.sign(i.cycle)>.025&&Math.abs(wrap(c.yaw-baseYaw))<1.55);
        const score=c=>Math.abs(c.pitch-basePitch)+Math.abs(wrap(c.yaw-baseYaw))*1.7;
        choices.sort((l,r)=>score(l)-score(r));target=choices[0]?.e||target;
      }else if(i.cycle && candidates.length){
        const side=candidates.filter(c=>c.e!==old).map(c=>({...c,angle:(c.yaw*Math.sign(i.cycle)+Math.PI*2)%(Math.PI*2)}));
        side.sort((l,r)=>l.angle-r.angle);target=side[0]?.e||target;
      }
      if(!target)target=focused();
      if(target){
        this.centerHardTarget(target);
      }
    }
    if(target?.id!==this.targetId){this.aimTime=0;this.occluded=0;}
    if(this.hard&&this.targetId&&!target&&!i.lookY)this.levelAfterLoss=true;
    if(target)this.levelAfterLoss=false;
    this.targetId=target?.id||null;this.targetDistance=target?distance(eye,center(target)):0;
    if(target&&!this.occluded)this.aimTime+=dt;else this.aimTime=0;
    const acquired=!!(this.hard&&target&&!this.occluded);
    if(i.lock)this.emit('lock',{hard:this.hard,acquired});
    if(acquired&&(i.lock||target!==old))this.emit('sightConfirm',{id:target.id});
  }
  centerHardTarget(target){
    const a=this.actor;
    this.view.yaw=bearing(a,target);
    this.view.pitch=Math.atan2(target.y+target.center-a.y-(this.frame.sightHeight??a.center),horizontal(a,target));
    if(!a.ab&&a.abPhase!=='charge')a.yaw=this.view.yaw;
  }
  step(i,dt){
    if(this.status!=='active')return;
    this.storyInput=!!i.fire[0];
    if(this.story?.flags.harmless)i={...i,fire:[false,false,false,false]};
    this.time+=dt;if(this.kills || this.shots.some(Number) || this.actor.hurt>0)this.engaged+=dt;
    const bodies=[this.actor,...this.units];
    for(const b of bodies){
      const origin=b.tickOrigin;origin.x=b.x;origin.y=b.y;origin.z=b.z;
      b.flash=Math.max(0,b.flash-dt);b.hurt=Math.max(0,b.hurt-dt);b.stagger=Math.max(0,b.stagger-dt);
      if(b.contactPause>0)b.contactPause=Math.max(0,b.contactPause-dt);
      if(b.recoil>0)b.recoil=Math.max(0,b.recoil-dt);
      if(b.recoilGrace>0)b.recoilGrace=Math.max(0,b.recoilGrace-dt);
      if(!b.hurt&&!b.stagger)b.impact=Math.max(0,b.impact-dt*b.impactRecovery);
    }
    this.entryHeading=this.actor.yaw;this.updateLock(i,dt);
    this.linkedHandsMask=i.linkHands?linkedFire(this,i):0;
    for(let s=0;s<4;s++){
      const w=this.frame.weapons[s],mount=this.mounts[s];advanceMount(w,mount,dt);
      if(w.chainMax){
        const held=Boolean(i.fire[s]),tap=held&&!mount.chainHeld;mount.chainHeld=held;
        if(this.actor.stagger||this.actor.recoil>0){mount.chainBuffered=false;continue;}
        const swing=this.swings[s];
        if(swing){
          if(tap&&swing.chainStep<w.chainMax)mount.chainBuffered=true;
        }else if((held||mount.chainBuffered)&&mount.mode!=='chainReset'&&this.useWeapon(s))mount.chainBuffered=false;
      }else if(this.actor.stagger||this.actor.recoil>0)mount.queued=0;
      else if(i.fire[s]&&(cannonStance(w)||isMelee(w.action)))this.useWeapon(s);
    }
    this.movePlayer(i,dt);
    for(let s=0;s<4;s++){
      const w=this.frame.weapons[s],mount=this.mounts[s];
      if(!cannonStance(w)&&!isMelee(w.action)&&(i.fire[s]||mount.queued))this.useWeapon(s);
    }
    this.advanceMissileSalvos();
    advanceBraces(this,dt);advanceSwings(this,dt);
    this.assistPower();
    const emplacementRest=emplacementResting(this);
    for(const u of this.units){
      if(u.hp<=0||u.departed||u.emplacement&&!u.spec.emplacementKind)continue;
      if(u.spec.emplacementKind&&emplacementRest){
        u.aim=null;
        if(u.abyssAttack)u.abyssAttack=null;
        finishFixedVolley(this,u);
        continue;
      }
      if(!(u.contactPause>0))this.enemy(u,dt);
      if(u.spec.emplacementKind)syncFixedVolley(this,u);
    }
    advanceEmplacements(this,dt,emplacementRest);
    advanceBossAnnouncements(this);
    if(emplacementRest)this.projectiles=this.projectiles.filter(p=>!p.emplacementAttack);
    this.flyShots(dt);this.tickHazards(dt);this.progress(dt);
    const a=this.actor,origin=a.tickOrigin,limit=this.stage.pilotSpeedCap;
    if(limit){
      const travelled=distance(a,origin),allowed=limit*dt;
      if(travelled>allowed+1e-8)Object.assign(a,at(origin,a,allowed/travelled));
    }
    // Measure the completed motion, including cover, slides, lunges and separation. New arrivals start at rest.
    const rate=dt>0?1/dt:0;
    for(const body of bodies){
      const origin=body.tickOrigin,v=body.travelVelocity;
      if(body.spec?.boss&&this.stage.bossSpeedCap){
        const travelled=distance(body,origin),allowed=this.stage.bossSpeedCap*dt;
        if(travelled>allowed+1e-8)Object.assign(body,at(origin,body,allowed/travelled));
      }
      v.x=(body.x-origin.x)*rate;v.y=(body.y-origin.y)*rate;v.z=(body.z-origin.z)*rate;
    }
    const v=this.actor.travelVelocity;this.actor.speedMps=Math.hypot(v.x,v.y,v.z);
    if(this.status!=='active'){cancelCommitments(this,'missionEnd');cutAssault(this,'missionEnd');}
    if(this.fireControl){
      if(this.fireControl.id&&!this.target)this.updateLock(idleInput(),0);
      positionFireControl(this);
    }else if(this.hard&&this.target)this.centerHardTarget(this.target);
    this.comms.tick(this.time,this.status==='active'&&!this.story?.front&&!this.target&&!this.actor.hurt&&!this.boss?.pattern);
  }
  depleteGenerator(){
    const a=this.actor;
    releaseHover(this,'redline');cutAssault(this,'redline');a.en=0;a.enDepleted=true;a.delay=this.frame.depletedDelay;a.ab=false;a.cruise=false;
    if(a.flyHeld)a.awaitFlyRelease=true;
  }
  spend(amount,continuous=false){
    const a=this.actor,f=this.frame;
    if(a.enDepleted)return false;
    const paid=a.en+1e-8>=amount;
    // A running thruster consumes its remaining fraction. A dash or a shot must pay its full impulse.
    if(!paid&&!continuous)return false;
    a.en=Math.max(0,a.en-amount);
    if(a.en<1e-8)this.depleteGenerator();
    // Raven S13-D: a generator may restart recovery sooner while airborne (frame.airRechargeDelay, CTX-4096K).
    else a.delay=f.airRechargeDelay!=null&&!a.grounded?f.airRechargeDelay:f.rechargeDelay;
    return paid;
  }
  movePlayer(i,dt,shove=null){
    const a=this.actor,f=this.frame,v=this.view,oldX=a.x,oldY=a.y,oldZ=a.z;
    const mobility=movementAuthority(this),braced=mobility<1;
    const immobilized=a.stagger>0,thrustLocked=immobilized||braced;
    if(a.en<=0&&!a.enDepleted)this.depleteGenerator();
    const rechargeTime=Math.max(0,dt-a.delay);
    a.qbLock=Math.max(0,a.qbLock-dt);a.delay=Math.max(0,a.delay-dt);
    const floor=terrainHeight(a,this.stage);a.abFloor=floor;a.grounded=a.y<=floor+.07&&a.vy<=.5;
    const jumpPressed=i.fly&&(!a.flyHeld||a.bracedLift&&!braced);
    if(f.tetrapod)hoverInput(this,i.fly,i.fly&&!a.flyHeld,dt,thrustLocked);
    a.bracedLift=i.fly&&braced;a.flyHeld=i.fly;a.poweredClimb=false;
    if(!i.fly)a.awaitFlyRelease=false;
    else if(a.enDepleted)a.awaitFlyRelease=true;
    a.jumpCoast=i.fly?Math.max(0,a.jumpCoast-dt):0;
    if(i.repair && a.repair>0 && a.hp>0 && a.hp<a.maxHp){a.repair--;a.hp=Math.min(a.maxHp,a.hp+(this.frame.repairAP??a.maxHp*.37));this.emit('repair',{id:a.id,pos:center(a)});}
    if(i.boost){a.glide=!a.glide;this.emit('boostToggle',{on:a.glide,pos:center(a)});}
    const c=Math.cos(v.yaw),s=Math.sin(v.yaw),norm=Math.max(1,Math.hypot(i.x,i.z));
    const dx=(c*i.x+s*i.z)/norm,dz=(s*i.x-c*i.z)/norm;
    if(a.qbChain>0&&this.time-(a.qbChainAt??-9)>1.25)a.qbChain=0;
    if(i.qb && !thrustLocked && a.qbLock<=0){
      const chainActive=Boolean(this.stage?.sounding)&&this.time-(a.qbChainAt??-9)<=1.25;
      const chain=chainActive?Math.min(3,(a.qbChain??0)+1):0;
      const qbCost=f.qb.cost*(1+chain*.38);
      const paid=this.spend(qbCost);
      const redlineDrain=!paid&&chain>=2&&!a.enDepleted&&a.en>0;
      if(redlineDrain){this.spend(a.en,true);this.stats.qbRedlines=(this.stats.qbRedlines??0)+1;}
      if(paid||redlineDrain){
        a.qbChain=chain;a.qbChainAt=this.time;
        const n=Math.hypot(dx,dz);
        cutAssault(this,'qb');
        a.qRise=a.hovering?0:f.qb.rise??(!a.grounded&&i.fly ? .38 : 0);
        a.qx=n>.08?dx/n:s;a.qz=n>.08?dz/n:-c;a.qb=f.qb.duration??.20;a.qbLock=f.qb.cooldown;a.glide=true;
        this.stats.boosts++;this.emit('boost',{kind:'qb',pos:center(a),side:c*a.qx+s*a.qz,chain,redline:redlineDrain});
      }
    }
    const quickBoost=a.qb>0;
    const lift=i.fly&&!a.awaitFlyRelease&&!thrustLocked&&(!a.hovering||a.hoverPress==null);
    advanceAssault(this,i,dt,thrustLocked,quickBoost,lift);
    const capped=f.ravenFlight||this.stage.ravenLook;
    const abSpeed=capped?boostSpeed(f.speed,f.assaultSpeed):f.assaultSpeed;
    const qbSpeed=capped?boostSpeed(f.speed,f.qb.speed):f.qb.speed;
    if(a.hovering&&(a.ab||a.abPhase==='charge'))releaseHover(this,'assault');
    let speed=f.speed*(a.glide||a.hovering?1:.39),vx=dx*speed,vz=dz*speed;
    const abThrust=a.ab,charging=a.abPhase==='charge',jumpScale=f.jumpScale??1;
    if(a.grounded||quickBoost||abThrust||charging||thrustLocked)a.legJump=false;
    const acceleration=(f.drive?.acceleration??6)+(this.quickEntry?4:0);
    if(abThrust){
      speed=abSpeed;
      const d=direction(a.assaultYaw,a.assaultPitch);
      vx=d.x*speed;vz=d.z*speed;a.vy+=(d.y*speed-a.vy)*ease(this.quickEntry?acceleration:f.drive?.acceleration??7,dt);
    }else if(charging){
      vx*=.37;vz*=.37;a.vy=Math.max(-25,a.vy-15*dt);
    }else{
      if(braced&&!immobilized){
        if(!a.grounded)a.vy+=(-4.4-a.vy)*ease(9,dt);
      }else if(jumpPressed&&a.grounded&&!thrustLocked&&!quickBoost){
        a.vy=f.jumpSpeed*jumpScale;a.jumpCoast=jumpCoast;a.legJump=jumpScale!==1;
        this.emit('jumpBoost',{pos:center(a),leg:a.legJump});
      }else if(a.hovering&&(!lift||quickBoost)&&this.spend(f.flightDrain*.72*dt,true)){
        // Holding altitude is cheaper than ascent. The stock generator, legs,
        // core and booster still determine endurance, even during lateral QB.
        a.vy=0;
      }else if(lift&&!a.launchLift&&!quickBoost&&a.jumpCoast<=1e-8&&!a.grounded&&this.spend(f.flightDrain*dt,true)){
        a.legJump=false;a.poweredClimb=true;a.vy+=(f.climbSpeed-a.vy)*ease(6,dt);
      }else{
        const scale=a.legJump?jumpScale:1;
        a.vy=Math.max(-35*scale,a.vy-36*scale*dt);
      }
    }
    if(a.legJump){vx*=jumpScale;vz*=jumpScale;}
    a.cruise=Boolean(a.ab&&this.waypoint&&!this.units.some(u=>this.isThreat(u))&&!i.fire.some(Boolean)&&!this.mounts.some(m=>m.queued>0));
    if(quickBoost){vx=a.qx*qbSpeed;vz=a.qz*qbSpeed;a.vx=vx;a.vz=vz;if(a.qRise)a.vy=Math.max(a.vy,qbSpeed*a.qRise);a.qb=a.qb<=dt+1e-9?0:a.qb-dt;}
    if(immobilized){vx=0;vz=0;}else if(braced){vx*=mobility;vz*=mobility;}
    const response=ease(braced?19:abThrust?acceleration:f.drive?.glideAcceleration??12,dt);
    a.vx+=(vx-a.vx)*response;a.vz+=(vz-a.vz)*response;
    const powered=abThrust||quickBoost||a.poweredClimb||a.hovering||charging;
    if(!capped&&abThrust)limitMotion(a,abSpeed);
    if(a.launchLift)a.vy=a.launchLift;
    const thrustLimit=abThrust?abSpeed:quickBoost?qbSpeed:powered||a.legJump?boostSpeed(f.speed):f.speed;
    if(capped)limitMotion(a,thrustLimit,powered);
    const ceiling=flightCeiling(a,this.stage);
    a.y=clamp(a.y+a.vy*dt,floor,ceiling);
    if(a.y===ceiling&&a.vy>0)a.vy=0;
    if(a.y<=floor+.01){a.vy=0;a.grounded=true;}else a.grounded=false;
    ramHarbor(this,a,dt,abThrust||quickBoost);
    if(shove){
      // Add the scripted shove once, without feeding it back into nozzle velocity.
      const motion={vx:a.vx+shove.x/dt,vy:a.vy,vz:a.vz+shove.z/dt};
      limitMotion(motion,Math.sqrt(Math.max(0,thrustLimit**2-(powered?a.vy**2:0))),false);
      moveBody(a,motion.vx,motion.vz,dt,this.stage);
    }else moveBody(a,a.vx,a.vz,dt,this.stage);
    if(this.stage.sounding&&a.grounded){
      // The support under the foot changes during the horizontal part of the
      // tick. Follow continuous slopes in either direction before capping
      // travel. A drop past the lip of a bridge still gets a free fall.
      const support=terrainHeight(a,this.stage);
      if(support>=a.y-.30)a.y=support;
      else a.grounded=false;
    }else if(this.stage.ramps&&a.grounded)a.y=Math.max(a.y,terrainHeight(a,this.stage));
    if(a.hovering&&a.y<=terrainHeight(a,this.stage)+.07)releaseHover(this,'landed');
    const dxWorld=a.x-oldX,dyWorld=a.y-oldY,dzWorld=a.z-oldZ;
    let moved=Math.hypot(dxWorld,dyWorld,dzWorld);
    // MERGE-S9-C2: COLLIDE-2 solids add the same kind of rise (stepping onto a low solid, standing up out of one, being
    // eased out of one), up to 2 m in a tick, airborne too; a powered tick is held to the thrust limit the same way, so
    // the climb spreads over the following ticks instead of one 60-100 m/s jump (A-03).
    if(capped&&powered&&(a.grounded&&this.stage.ramps||this.stage.solids?.length)&&moved>thrustLimit*dt){
      // The support surface can add rise after the nozzle vector has already been limited.
      const displacement={vx:dxWorld,vy:dyWorld,vz:dzWorld};
      limitMotion(displacement,thrustLimit*dt);
      a.x=oldX+displacement.vx;a.y=oldY+displacement.vy;a.z=oldZ+displacement.vz;
      moved=thrustLimit*dt;
    }
    const actual=moved/Math.max(dt,.001);
    a.abOutput=abThrust?clamp((actual-f.speed*.54)/Math.max(.01,abSpeed-f.speed*.54),0,1):0;
    if(a.delay<=0&&!abThrust&&!charging&&!quickBoost&&!a.poweredClimb&&!a.hovering){
      if(a.enDepleted){a.en=a.maxEn*f.restartFraction;a.enDepleted=false;}
      const dry=a.grounded&&(floor>.1||!this.stage.weakGround?.some(poly=>insideGroundZone(a.x,a.z,poly)));
      a.en=Math.min(a.maxEn,a.en+rechargeTime*f.recharge*(dry?1:f.airRechargeFactor));
    }
    a.yaw=abThrust||charging?a.assaultYaw:v.yaw;
  }
  hit(victim,damage,impact,by,pos,directHit=1.52,action='',source=null,swing=null,sourceId=null){
    if(this.status!=='active'||victim.hp<=0)return;
    if(victim.emplacement&&!victim.spec.emplacementKind){
      const armor=emplacementArmor(victim,source??(by==='player'?center(this.actor):null));
      if(!armor)return;
      damage*=armor;
    }
    if(this.story&&victim!==this.actor){damage=campaignDamage(this,victim,by,damage);if(!damage)return;}
    if(victim.spec?.boss&&by==='player')damage=bossArmorDamage(this,victim,action,damage,source);
    const direct=victim.stagger>0;
    const ricochet=by==='player'&&Boolean(swing?.ricochet);
    const guarded=by==='player'&&frontalGuard(victim,source??center(this.actor));
    let armorFactor=victim===this.actor?1-this.frame.armorReduction/100:guarded?victim.spec.guard.damage:1;
    if(by==='player'&&!guarded&&!direct&&victim.spec?.guard?.weakDamage&&victim.flight.exposed<=0&&
       victim.pattern?.kind!=='heal'&&!(victim.shieldUntil>this.time))armorFactor=victim.spec.guard.weakDamage;
    if(guarded)impact*=victim.spec.guard.impact;
    damage=Math.round(damage*armorFactor*(direct&&!ricochet?directHit:1));
    const overkill=victim.spec?.retreatAP?Math.max(0,damage-(victim.hp-victim.spec.retreatAP)):0;
    damage-=overkill;
    victim.hp=Math.max(0,victim.hp-damage);
    const melee=Object.hasOwn(contactHold,action);
    const recoilSeconds=melee?applyContactRecoil(victim,action,guarded):0;
    const ownHit=by==='player', hurt=victim===this.actor, lethal=victim.hp<=0;
    const weapon=ownHit?this.frame.weapons[swing?.slot]:null;
    const feedback=this.actionFeedback&&(ownHit||hurt)?hitFeedback({
      action,melee,ricochet,charged:ownHit&&this.mounts[swing?.slot]?.charged,heavy:ownHit&&!ricochet&&Boolean(weapon?.blastRadius||swing?.heavy),
      lethal,first:swing?.swingHold!==0,hurt,damage,maxHp:victim.maxHp,
      weak:ownHit&&!ricochet&&victim.spec?.boss&&victim.staggerDuration>=4&&victim.flight?.exposed>0
    }):null;
    victim.hurt=2.0;victim.flash=feedback?.flash??(melee?.21:.13);
    if(feedback?.stop>0&&!hurt&&!victim.spec?.boss)victim.contactPause=Math.max(victim.contactPause??0,feedback.stop);
    // Melee keeps its full ACS impact on the pilot during AB.
    const assaultImpactReduction=victim.ab&&(victim!==this.actor||!melee);
    if(!direct)victim.impact+=impact*(assaultImpactReduction ? .72 : 1);
    if(by==='player'||victim===this.actor){
      const contact=impactPoint(victim,pos,source||(by==='player'?center(this.actor):null));
      const breaker=!ricochet&&(direct||melee||action==='rail'||action==='nova'||impact>=190);
      const event={...contact,source,id:victim.id,damage,direct:direct&&!ricochet,guarded,ricochet,breaker,action,melee,recoilSeconds,
        ...(victim===this.actor?{side:contact.normal.x*Math.cos(this.view.yaw)+contact.normal.z*Math.sin(this.view.yaw)}:{}),
        ...(victim.spec?.retreatAP&&{overkill}),impactClass:victim.spec?.impactClass??null,force:clamp(impact/240,.16,1.4)};
      if(swing?.emplacementAttack)Object.assign(event,{ownerId:sourceId,emplacementAttack:swing.emplacementAttack});
      if(swing){event.slot=swing.slot;event.frameId=this.frame.id;if(swing.swingId!=null){
        event.swingId=swing.swingId;event.tangent=swing.tangent;event.hitStopSeconds=swing.hitStopSeconds;event.swingHold=swing.swingHold;
        event.chainStep=swing.chainStep;event.chainMax=swing.chainMax;event.finisher=swing.finisher;
      }}
      if(feedback){
        event.feedback=feedback;event.hitStopSeconds=feedback.stop;
        if(event.swingHold>0)event.swingHold=feedback.stop;
        if(ownHit&&!lethal)this.markAction(feedback);
      }
      if(ownHit){
        this.stats.damage+=damage;this.stats.playerHits=(this.stats.playerHits??0)+1;
        if(ricochet)this.stats.ricochets=(this.stats.ricochets??0)+1;
        this.emit('hit',event);
      }
      if(victim===this.actor){this.stats.received+=damage;this.emit('hurt',event);}
    }
    if(victim.pattern?.kind==='heal' && by==='player'){
      victim.channelDamage+=damage;if(victim.channelDamage>=victim.pattern.breakDamage)this.cancelPattern(victim);
    }
    if(victim.impact>=victim.stability && !direct){
      victim.impact=0;victim.stagger=victim.staggerDuration;
      if(victim===this.actor){cutAssault(this,'stagger');victim.ab=false;victim.cruise=false;victim.qb=0;this.taskElapsed=0;}
      if(victim.flight){victim.aim=null;victim.flight.dash=0;victim.cool=Math.max(.55,victim.cool);}
      if(victim.spec?.boss)this.cancelPattern(victim);
      if(by==='player')this.stats.stagger++;
      const focus=this.actionFeedback&&ownHit&&victim.spec?.boss&&!lethal?staggerFeedback:null;
      if(focus)this.markAction(focus);
      this.emit('stagger',{id:victim.id,pos:center(victim),...(focus&&{feedback:focus})});
    }
    if(victim===this.actor&&(victim.stagger>0||victim.hp<=0))releaseHover(this,'interrupted');
    if(victim===this.actor&&(victim.stagger>0||recoilSeconds||victim.hp<=0))cancelCommitments(this,victim.hp<=0?'destroyed':victim.stagger>0?'stagger':'interrupted');
    if(victim.hp<=0){
      if(victim.emplacement)destroyEmplacement(this,victim);
      if(victim===this.actor){cutAssault(this,'destroyed');victim.qb=0;victim.poweredClimb=false;}
      const spec=victim.spec,model=spec?.model??this.frame.id;
      let finish=null;
      if(this.actionFeedback&&ownHit&&spec){
        const chain=!spec.boss&&this.time-(this.lastMinorDefeat??-Infinity)<=1.35?(this.defeatChain??0)+1:1;
        if(!spec.boss){this.lastMinorDefeat=this.time;this.defeatChain=chain;}
        finish=defeatFeedback(victim,chain,melee,feedback?.stop??0);
      }
      this.emit(victim.identity==='pico'&&victim.role!=='neutral'?'shellShed':'destroy',{id:victim.id,pos:center(victim),boss:!!spec?.boss,model,heavy:spec?.flightRole==='heavy'||spec?.model==='spam',
        floor:terrainHeight(victim,this.stage),height:victim.y,yaw:victim.yaw,velocity:{x:victim.vx,y:victim.vy,z:victim.vz},
        radius:victim.radius,impactClass:spec?.impactClass,sourceAction:action,slot:swing?.slot,
        ...(finish&&{feedback:finish}),...(victim.squadron&&{squadron:true})});
      if(victim.spec&&(!this.story||by==='player'&&!friendly(victim)&&victim.role!=='projection'&&victim.role!=='continuation')){
        this.kills++;if(victim.patrol)this.patrolKills++;
        if(victim.bounty>0&&!this.claimedBounties.has(victim.id)){
          this.claimedBounties.add(victim.id);this.bountyEarned+=victim.bounty;
          this.emit('bounty',{id:victim.id,name:victim.spec.name,amount:victim.bounty,total:this.bountyEarned});
        }
      }
      if(victim.spec?.boss){
        this.cancelPattern(victim);
        if(!victim.spec.fieldBoss&&!this.bosses.length)this.radio('bossDown');
      }
    }
  }
  markAction(feedback){
    if(!feedback.mark)return;
    const priority=feedback.chain?3:feedback.mark==='hit'?1:2;
    const now=this.actionClock??this.time;
    if(this.actionMark?.until>now&&this.actionMark.priority>priority)return;
    this.actionMark={...feedback,at:now,until:now+feedback.markSeconds,priority};
  }
  shot(owner,a,d,speed,damage,impact,range,style,target,slot,spread=0,weapon=null){
    const c=Math.cos(spread),s=Math.sin(spread);
    const flightScale=owner==='enemy'&&this.stage.ravenLook&&!weapon?.emplacementRound&&
      (damage>=500||weapon?.turnRate) ? (weapon?.flightScale??.42) : 1;
    speed*=flightScale;
    const projectile={id:++this.serial,owner,x:a.x,y:a.y,z:a.z,vx:(d.x*c-d.z*s)*speed,
      vy:d.y*speed,vz:(d.x*s+d.z*c)*speed,speed,damage,impact,age:0,life:range/speed,style,target,slot,weapon,flightScale};
    if(owner==='player'&&target&&weapon?.part?.turnRate){
      const part=weapon.part;
      projectile.guidance={
        rate:part.turnRate*Math.PI/180,
        ignition:part.ignition??0,
        maxTurn:part.maxTurnAngle!=null?part.maxTurnAngle*Math.PI/180:null,
        seekerFov:part.seekerFov!=null?part.seekerFov*Math.PI/180:null,
        trackingRange:weapon.trackingRange??part.trackingRange??null,
        turned:0
      };
    }
    if((owner==='player'&&(weapon?.effectiveRange!=null||weapon?.trackingRange!=null||weapon?.part?.turnRate))||
       (owner!=='player'&&(weapon?.turnRate||weapon?.trackingRange!=null))){
      projectile.launchOrigin={x:a.x,y:a.y,z:a.z};
      projectile.traveled=0;
    }
    this.projectiles.push(projectile);return projectile;
  }
  canGuide(w){
    if(this.fireControl&&(this.fireControl.phase!=='ready'||this.fireControl.id!==this.targetId||this.fireControl.missing))return false;
    return !!w.lockTime&&!!this.target&&this.aimTime>=w.lockTime&&this.targetDistance<=(w.trackingRange??w.range)&&this.visible(this.actor,this.target);
  }
  useWeapon(slot,w=this.frame.weapons[slot]){
    const m=this.mounts[slot],a=this.actor;
    if(!w||this.status!=='active'||a.hp<=0||a.stagger||a.recoil>0||this.swings[slot]||this.braces[slot])return false;
    if(!w.bare&&!availableRounds(w,m)||w.cost&&(a.enDepleted||a.en-reservedEnergy(this)+1e-8<w.cost))return false;
    if(!cannonStance(w)&&!isMelee(w.action))return Boolean(this.releaseRound(slot));
    const mobile=movementAuthority(this)===1;
    if(isMelee(w.action)){
      const impact=w.impact*(a.ab&&w.cycle<1?1.22:1);
      beginSwing(this,w,slot,direction(this.view.yaw,this.view.pitch),impact);
    }else beginBrace(this,w,slot);
    if(mobile)brakeForWeapon(a);
    return true;
  }
  commitRound(slot){
    const w=this.frame.weapons[slot],m=this.mounts[slot],count=availableRounds(w,m);
    if(!count||w.cost&&!this.spend(w.cost))return 0;
    discharge(w,m,count);this.shots[slot]++;return count;
  }
  beginMissileSalvo(slot,w,count,dir,targets,verticalCover=false){
    const salvo={slot,weapon:{...w},count,dir,targets,verticalCover,start:this.time,index:0};
    const origin=this.launchMissile(salvo);
    if(salvo.index<count)(this.missileSalvos??=[]).push(salvo);
    return {origin,dir};
  }
  launchMissile(salvo){
    const {slot,weapon:w,count,targets,dir,verticalCover}=salvo,a=this.actor;
    const theta=a.yaw,side=slot%2===0?1:-1,scale=this.frame.mountScale??1;
    const tube=(salvo.index-(w.projectiles-1)/2)*.22;
    const x=(side*1.2+tube)*scale;
    const origin={x:a.x+Math.cos(theta)*x,y:a.y+3.75*scale,z:a.z+Math.sin(theta)*x};
    const id=targets.length?targets[salvo.index%targets.length]:null;
    const contact=id==null?null:this.units.find(u=>u.id===id&&targetable(u));
    const guided=contact&&distance(origin,center(contact))<=w.trackingRange&&(verticalCover||this.visible(a,contact));
    const heading=salvo.index===0&&!verticalCover||guided?dir:direction(this.fireSight?.yaw??this.view.yaw,this.fireSight?.pitch??this.view.pitch);
    this.emit('fire',{slot,action:w.action,frameId:this.frame.id,pos:origin,dir:heading,count:1,
      salvoIndex:salvo.index,salvoCount:count,...(w.propulsion&&{propulsion:w.propulsion})});
    this.shot('player',origin,heading,w.velocity,w.damage,w.impact,w.range,w.action,guided?id:null,slot,0,w);
    salvo.index++;
    return origin;
  }
  advanceMissileSalvos(){
    if(!this.missileSalvos?.length)return;
    for(const salvo of this.missileSalvos){
      while(salvo.index<salvo.count&&this.time+1e-8>=salvo.start+salvo.index*salvo.weapon.launchInterval)this.launchMissile(salvo);
    }
    this.missileSalvos=this.missileSalvos.filter(s=>s.index<s.count);
  }
  releaseRound(slot){
    const w=this.frame.weapons[slot],a=this.actor,e=this.target,count=this.commitRound(slot);
    if(!count)return null;
    const theta=a.yaw,side=slot%2===0?1:-1;
    const scale=this.frame.mountScale??1;
    const origin={x:a.x+Math.cos(theta)*side*1.2*scale,y:a.y+(slot<2?2.65:3.75)*scale,z:a.z+Math.sin(theta)*side*1.2*scale};
    const guided=this.canGuide(w);
    const sight=direction(this.fireSight?.yaw??this.view.yaw,this.fireSight?.pitch??this.view.pitch);
    if(w.launchInterval){
      const locks=this.missileLocks?.slots[slot];
      const targets=guided?[e.id,...Array.from(locks??[]).filter(([,seconds])=>seconds>=w.lockTime).map(([id])=>id)]:[];
      return this.beginMissileSalvo(slot,w,count,sight,targets);
    }
    let aim=e&&(!w.lockTime||guided)?center(e):null;
    const solution=this.fireControl&&fireControlAim(this,origin,w);
    if(guided&&w.part?.turnRate)aim=center(e);
    else if(solution)aim=solution;
    else if(this.frame.sightFire){
      const eye={x:a.x,y:a.y+this.frame.sightHeight,z:a.z};
      const end={x:eye.x+sight.x*w.range,y:eye.y+sight.y*w.range,z:eye.z+sight.z*w.range};
      aim=this.trace(eye,end,this.units,0).pos;
    }else if(aim&&w.velocity){
      const flightTime=distance(origin,aim)/w.velocity;
      if(this.aimTime>(this.hard?.32:.19)){
        const lead=Math.min(.65,flightTime);aim.x+=e.vx*lead;aim.y+=e.vy*lead;aim.z+=e.vz*lead;
      }
      if(w.gravity)aim.y+=.5*w.gravity*flightTime*flightTime;
    }
    const d=aim?unit(aim.x-origin.x,aim.y-origin.y,aim.z-origin.z):sight;
    const impact=w.impact*(a.ab&&w.cycle<1?1.22:1);
    this.emit('fire',{slot,action:w.action,frameId:this.frame.id,pos:origin,dir:d,count,...(w.propulsion&&{propulsion:w.propulsion})});
    if(!w.velocity){
      const end={x:origin.x+d.x*w.range,y:origin.y+d.y*w.range,z:origin.z+d.z*w.range};
      let bodies=this.units,h;
      const radius=w.beamWidth??.43;
      for(let n=0;n<(w.penetration||1);n++){
        h=this.trace(origin,end,bodies,radius,'player');
        if(!h.body)break;
        const outcome=rangeProfile(w,distance(origin,h.pos),Boolean(this.stage?.sounding||this.stage?.ricochet));
        this.hit(h.body,w.damage*outcome.damage,impact*outcome.impact,'player',h.pos,w.directHit,w.action,origin,{slot,ricochet:outcome.ricochet});
        if(w.penetration)bodies=bodies.filter(b=>b!==h.body);
      }
      if(h.contact&&!h.body)strikeTerrain(this,{from:origin,to:h.pos,damage:w.damage,action:w.action,sourceId:'player'});
      this.emit('beam',{pos:origin,end:h.pos,diameter:2*radius,contact:h.contact,heavy:w.finisher,action:w.action});
    }else{
      for(let n=0;n<count;n++){
        const spread=count>1?(n/(count-1)-.5)*w.spread:0;
        const launch=w.lockTime&&!this.frame.sightFire?unit(d.x,d.y+(guided ? .23 : .03),d.z):d;
        this.shot('player',origin,launch,w.velocity,w.damage,impact,w.range,w.action,guided?e.id:null,slot,spread,w);
      }
    }
    return {origin,dir:d};
  }
  trace(a,b,bodies,pad,owner){
    let t=Math.min(1,wallEntry(a,b,this.stage)),body=null;
    for(const v of bodies){
      if(v.hp<=0||v.departed)continue;
      const entry=sphereEntry(a,b,center(v),v.radius+pad);
      if(entry<t){t=entry;body=v;}
    }
    return {body,pos:at(a,b,t),contact:!!body||t<1};
  }
  flyShots(dt){
    for(let j=this.projectiles.length-1;j>=0;j--){
      const p=this.projectiles[j],start={x:p.x,y:p.y,z:p.z},step=Math.min(dt,p.life),w=p.weapon;
      p.age+=step;p.life=Math.max(0,p.life-step);
      if(p.owner==='enemy'&&w?.turnRate&&p.target){
        const target=p.target===this.actor.id?this.actor:this.units.find(u=>u.id===p.target&&u.hp>0&&!u.departed);
        if(target)steerBossShot(p,target,step);else p.target=null;
      }
      if(p.owner==='third'&&p.target&&w?.turnRate){
        const rival=this.units.find(u=>u.id===p.target&&u.hp>0&&!u.departed);
        if(rival)steerBossShot(p,rival,step);else p.target=null;
      }
      const tgt=p.owner==='player'&&p.target&&this.units.find(u=>u.id===p.target&&u.hp>0&&!u.departed);
      if(p.guidance){
        if(!tgt)p.target=null;
        else{
          const activeDt=Math.min(step,Math.max(0,p.age-p.guidance.ignition));
          if(activeDt>0&&!turnProjectile(p,center(tgt),p.guidance.rate*activeDt,p.guidance)){
            p.guidance=null;p.target=null;
          }
        }
      }else if(tgt&&p.age>=(w?.ignition||0)){
        const q=center(tgt),d=unit(q.x-p.x,q.y-p.y,q.z-p.z),k=ease(w?.steering??6,step);
        p.vx+=(d.x*p.speed-p.vx)*k;p.vy+=(d.y*p.speed-p.vy)*k;p.vz+=(d.z*p.speed-p.vz)*k;
      }
      const gravity=w?.gravity||0;
      p.x+=p.vx*step;p.y+=p.vy*step-.5*gravity*step*step;p.z+=p.vz*step;p.vy-=gravity*step;
      if(p.launchOrigin)p.traveled=(p.traveled??0)+Math.hypot(p.x-start.x,p.y-start.y,p.z-start.z);
      const trackLimit=p.guidance?.trackingRange??w?.trackingRange;
      if(p.target&&p.launchOrigin&&trackLimit!=null&&(distance(p.launchOrigin,p)>=trackLimit||(p.traveled??0)>=trackLimit*1.25)){
        p.guidance=null;p.target=null;
      }
      // Authored height fields are intersected by trace(), including ground below sea level.
      const ground=!this.stage.groundEntry&&p.y<=0,endpoint=ground&&start.y>0?at(start,p,start.y/(start.y-p.y)):p;
      const targets=this.projectileTargets(p);
      const hit=this.trace(start,endpoint,p.impactPrediction?[]:targets,w?.blastRadius ? .8 : .35,p.owner);
      const fuseTarget=w?.emplacementRound&&p.target?targets.find(u=>u.id===p.target)??this.actor:this.actor;
      const fuse=w?.fuseRadius&&fuseTarget.hp>0?sphereEntry(start,hit.pos,center(fuseTarget),w.fuseRadius):Infinity;
      if(fuse<Infinity){
        const point=at(start,hit.pos,fuse);
        if(wallEntry(point,center(fuseTarget),this.stage)===Infinity){
          this.detonate(p,{pos:point});
          this.projectiles.splice(j,1);
          continue;
        }
      }
      let ricochet=false;
      if(p.launchOrigin&&(hit.contact||ground||p.life<=0)){
        const outcome=rangeProfile(w,distance(p.launchOrigin,hit.pos),Boolean(this.stage?.sounding||this.stage?.ricochet));
        p.damage*=outcome.damage;p.impact*=outcome.impact;ricochet=outcome.ricochet;
      }
      if(hit.body)this.hit(hit.body,p.damage,p.impact,p.owner,hit.pos,w?.directHit,p.style,start,
        p.owner==='player'?{slot:p.slot,heavy:!!w?.blastRadius,ricochet}:p.bossAttack?{bossAttack:p.bossAttack}:
        p.emplacementAttack?{emplacementAttack:p.emplacementAttack}:null,p.ownerId);
      if(hit.contact&&!hit.body)hit.propId=strikeTerrain(this,{from:start,to:hit.pos,damage:p.damage,action:p.style,sourceId:p.owner});
      if(!(hit.contact||ground||p.life<=0))continue;
      if(w?.blastRadius&&(!w.launchInterval||hit.contact||ground))this.detonate(p,hit);
      else if(!hit.body&&(hit.contact||ground||p.guidance)){
        const incoming=unit(p.vx,p.vy,p.vz),normal=ground?{x:0,y:1,z:0}:unit(-incoming.x,Math.max(.09,-incoming.y),-incoming.z);
        this.emit('projectileImpact',{pos:hit.pos,normal,owner:p.owner,propId:hit.propId,action:p.style,force:clamp(p.impact/220,.2,1.6)});
      }
      this.projectiles.splice(j,1);
    }
  }
  detonate(p,hit){
    const w=p.weapon,travel=unit(p.vx,p.vy,p.vz);
    // A segment can begin exactly on the wall. Start visibility rays just outside its impact face.
    const floor=this.stage.groundHeight?.(hit.pos.x,hit.pos.z)??0;
    const origin={x:hit.pos.x-travel.x*.035,y:Math.max(floor+.05,hit.pos.y-travel.y*.035),z:hit.pos.z-travel.z*.035};
    const targets=this.projectileTargets(p);
    for(const foe of targets){
      if(foe===hit.body||foe.hp<=0)continue;
      const point=center(foe),dist=distance(hit.pos,point);
      if(dist>=w.blastRadius||wallEntry(origin,point,this.stage)!==Infinity)continue;
      const scale=1-dist/w.blastRadius*.55;
      this.hit(foe,p.damage*(w.emplacementRound?1:.8)*scale,p.impact*scale,p.owner,point,w.directHit,p.style,origin,
        p.owner==='player'?(w.part?.tier===3||this.stage.trainingId?{slot:p.slot,heavy:true}:this.actionFeedback?{heavy:true}:null):
        p.bossAttack?{bossAttack:p.bossAttack}:p.emplacementAttack?{emplacementAttack:p.emplacementAttack}:null,p.ownerId);
    }
    blastHarbor(this,origin,w.blastRadius,p.damage*.8,p.owner,hit.propId);
    this.emit('blast',{pos:hit.pos,size:w.blastRadius*.55,radius:w.blastRadius,owner:p.owner,ownerId:p.ownerId??p.owner,
      ...(w.propulsion&&{propulsion:w.propulsion}),...(w.fuseRadius&&{proximity:true})});
  }
  projectileTargets(p){
    if(!this.story)return p.owner==='enemy'?[this.actor]:this.units;
    if(p.owner==='enemy')return [this.actor,...this.units.filter(u=>friendly(u)&&!u.departed)];
    if(p.owner==='ally'||p.owner==='third')return this.units.filter(u=>targetable(u)&&u.id!==p.ownerId&&u.faction!=='third');
    return this.units;
  }
  assistPower(){
    const a=this.actor;
    if(this.time<this.assistReady||a.stagger||a.enDepleted||a.delay>0||a.ab||a.qb>0||a.poweredClimb||!this.target||this.aimTime<.8||a.en>a.maxEn*.58)return;
    const gain=a.maxEn*.18;
    a.en+=gain;this.assistReady=this.time+12;this.stats.assists++;
    this.emit('assist',{gain,pos:center(a)});
  }
  enemy(u,dt){
    if(this.story&&campaignPilot(this,u,dt))return;
    if(this.story&&horizontal(u,this.actor)>260&&!u.guardAlert&&!u.patrolAlert&&!u.track)return;
    if(u.type==='courier'&&flyCourier(this,u,dt))return;
    if(u.recoil>0){u.vx=u.vy=u.vz=0;return;}
    if(u.station){
      const engaged=u.guardAlert;
      if(holdStation(this,u,dt)){
        if(engaged&&u.spec.fieldBoss&&!u.guardAlert){this.cancelPattern(u);u.aim=null;u.flight.exposed=0;}
        return;
      }
    }
    if(u.stagger>0){u.vx=u.vy=u.vz=0;return;}
    if(u.bossMotion){this.updateBoss(u,dt);separateHulls(this.actor,u,this.stage);return;}
    flyEnemy(this,u,dt);
    separateHulls(this.actor,u,this.stage);
    if(!u.spec.boss){updateVolley(this,u,dt);return;}
    this.updateBoss(u,dt);
    const counter=u.spec.boss.counter;
    if(counter&&!u.pattern&&!u.bossMotion&&u.openAfter<=0&&u.flight.exposed<=0&&
       (u.aim||u.counterReady&&frontalGuard(u,center(this.actor))&&canCommitBoss(this,u)))updateVolley(this,u,dt,counter);
  }
  updateBoss(u,dt){advanceBoss(this,u,dt);}
  cancelPattern(u){interruptBoss(this,u);}
  executePattern(u){releaseBossAttack(this,u);}
  tickHazards(dt){advanceBossHazards(this,dt);}
}
