import {markPressureFloor} from '../engine/enemy-projectiles.mjs';
import {observedStage} from './season.mjs';
import {recordLoss} from './flight-record.mjs';
import {FirstActGuide} from './primer.mjs';
import {TutorialTracker} from './tutorial.mjs';
import {Sortie} from '../engine/combat.mjs';
import {frames} from '../content/frames.mjs';
import {weapons,isMelee} from '../content/weapons.mjs';
import {facesProjector,flySquadron,frontalGuard,squadronElement} from '../engine/enemy-flight.mjs';
import {familiarBurst,familiarPositions} from './relay-combat.mjs';
import {ContractRadio,priorityRadioEvent} from './radio.mjs';
import {followWave} from '../engine/melee-sweep.mjs';
import {at,bearing,center,clamp,distance,flightCeiling,horizontal,moveBody,terrainHeight,touchSolids,wallEntry,unit,wrap} from '../engine/space.mjs';
import {arcLaunch,arcLoft,damageAttribute,frameStats,missileLockSeconds,salvoChargeSeconds,catalog as parts} from './parts.mjs';
import {launchMode,verticalLaunch} from '../content/weapon-launch.mjs';
import {creditedBounty,repairAmount,repairCapacity,whaleArmorAP} from './profile.mjs';
import {collectThreats,incomingThreat,incomingThreats,warningBearing} from './incoming.mjs';
import {captureCheckpoint,validCheckpoint} from '../engine/checkpoints.mjs';
import {serviceAvailable} from '../engine/field-support.mjs';
import {cancelCommitments,cannonStance} from '../engine/firing-stance.mjs';
import {angles,assistedTarget,availableRounds,defaultFov,discharge,freshLock,freshMount,inView,ravenLockRange,ravenLockReleaseRange,separation} from '../engine/armament.mjs';
import {cutAssault} from '../engine/assault-drive.mjs';
import {targetable} from '../engine/campaign-events.mjs';
import {arenaIntroSeconds,containArena} from './arena-venue.mjs';
import {flow} from './flow-log.mjs';
import {scoreTracks} from '../engine/score-player.mjs';
import {bossArmorFor,bossFirepower,bossGuardImpact,bossShortName,bossTactics,bossTraits,bossWindowDamage,loadBossPhaseMark,openBoss,readBossPhase} from './boss-combat.mjs';
import * as intuition from './intuition.mjs';
import * as metr from './metr-ops.mjs';
import * as tier20 from './tier20-ops.mjs';

const base=frames.commander,unitsEN=2400/base.en;
export const scanHoldSeconds=.35,returnHoldSeconds=.8,bossScanSeconds=6;
// MISSILE-2: a guided trigger released within this many seconds is a tap (single shot at the lock); longer is a hold
// (multi-lock salvo). The scan button uses a 0.35 s hold; a quarter second keeps a deliberate tap short.
export const tapSeconds=.25;
// MISSILE-2: whether the single auto charge keeps filling while the pod is in its cooldown (see autoCharge).
export const autoChargeInCooldown=true;
// ACTION-3c. A scan press reads the resist and weak attributes of every boss in the fight.
const bossScanTarget=(run,u)=>u.spec?.boss&&u.hp>0&&!u.departed&&!u.departing&&!u.untargetable&&!u.spec.untargetable&&
  (!u.spec.fieldBoss||u.guardAlert)&&horizontal(u,run.actor)<=Math.max(185,u.spec.range??0)&&Boolean(bossTraits(u));
const emplacementScanTarget=(run,u)=>u.emplacement&&targetable(u)&&
  horizontal(u,run.actor)<=Math.max(185,u.spec.volley?.reach??u.spec.range??0)&&run.visible(run.actor,u);
const opposingBoss=u=>u.spec.boss&&!['ally','neutral','delivery'].includes(u.faction);
const kick={range:22,damage:420,massBonus:180,referenceMass:50000,impact:650,direct:1.6,cost:220,cooldown:3.5,stagger:.45,shove:24};
const action={plasma:'nova',pile:'smash',lance:'smash',carbine:'burst',rapid:'rapid',scatter:'rapid',blade:'blade',blast:'nova',laser:'beam',missile:'seeker',vertical:'funnel',shield:'shield',orbit:'orbit',linear:'burst',pulseLaser:'pulse',lash:'lash',dualGrenade:'nova',familiar:'familiar',needle:'rail',wave:'pulse'};
const energyScale=(part,stats)=>part.energy||['plasma','laser','vertical','orbit'].includes(part.kind)?stats.energyDamage:1;
const meleeScale=(part,stats)=>['blade','lash','pile','lance'].includes(part.kind)?stats.meleeDamage:1;
// S9-D: OS tuning 'explosiveTuning' (A-06) raises every weapon whose attribute is explosive (parts.mjs damageAttribute).
const explosiveScale=(part,stats)=>damageAttribute(part)===1?stats.explosiveDamage??1:1;
const weaponScale=(part,stats)=>stats.attack*energyScale(part,stats)*meleeScale(part,stats)*explosiveScale(part,stats);
// S11/12-D · HYB-01: a charged shot of a phase-shift rifle hits as energy (attribute, boss resistance, EN damage).
export const phasePart=(part,charged)=>part?.phaseShift&&charged?{...part,energy:true}:part;
// S9-D: blast attacks from a boss (CR-08 mitigation): arsenal fuse rounds and the bosses' own blast/missile casts.
const bossBlastKinds=new Set(['proximity','mortar','bazooka','vls','volley','missile','blast']);
const bossBlastStyles=new Set(['missile','blast','nova','grenade','mortar']);
const energyHits=new Set(['beam','laser','pulse','plasma','wave','sweep','hypnosis']);
const attempted=new Set();
// FLOW-FIX: seconds after a boss-down restart before any hostile craft acts again.
export const bossDownHoldSeconds=2;
// FLOW-FIX B: arenas pay a prize, not bounties; there is no feed there.
function creditFeed(run){
  if(run.stage.arenaRank||typeof run.stage.mission?.earnings!=='function'||typeof run.stage.mission.flags!=='function')return null;
  const limit=creditedBounty(run.stage.episode,Infinity);
  if(!Number.isFinite(limit))return null;
  const feed={limit,bounty:0,bonus:0,parts:[],pop:null,bonusPop:null,checkAt:0,capNoted:false};
  run.credit=feed;run.refreshCredit(true);
  feed.capNoted=feed.bounty>=limit;
  return feed;
}
const wasAttempted=stage=>typeof window!=='undefined'&&attempted.has(stage.id);
function fit(part,stats){
  if(!part)return {id:'vacant',name:'미장착',type:'빈 슬롯',family:'empty',action:'empty',projectiles:0,capacity:0,range:0,cycle:0};
  const id=action[part.kind],w={...weapons[id],id:part.id,action:id,name:part.name,part,type:weapons[id]?.type??part.name,family:weapons[id]?.family??part.kind,
    damage:part.damage*weaponScale(part,stats),impact:part.impact,directHit:part.direct,range:part.maxRange,effectiveRange:part.effectiveRange,projectiles:1,capacity:part.capacity||null,
    cycle:part.cycle,cost:0,magazine:0,reload:0,previousCapacity:part.previousCapacity,velocity:part.velocity??weapons[id]?.velocity??0,finisher:part.kind==='laser'||part.kind==='blast'};
  if(['carbine','rapid','linear'].includes(part.kind))Object.assign(w,{magazine:part.mag,reload:part.reload,burst:part.burst>1?part.burst:0,burstGap:.085});
  if(part.turnRate)Object.assign(w,{turnRate:part.turnRate,ignition:part.ignition,maxTurnAngle:part.maxTurnAngle,seekerFov:part.seekerFov});
  if(part.splash!=null)w.blastRadius=part.splash;
  if(w.family==='missile')Object.assign(w,{projectiles:part.burst,lockTime:missileLockSeconds(part,stats),
    maxLocks:part.maxLocks,launchInterval:part.launchInterval,trackingRange:part.trackingRange,spread:0});
  if(part.kind==='blade'){const light=part.id==='jb-02';
    const driveDistance=Math.min(5,stats.qb*.255);
    Object.assign(w,{cycle:light?.78:frames.luna.weapons[1].cycle,chainMax:part.burst,chainRefill:part.chainRefill,cost:weapons.blade.cost*unitsEN,
      driveDistance,edgeReach:part.maxRange-driveDistance,engageRange:part.maxRange,chaseDistance:0});
  }
  if(part.kind==='pulseLaser')w.heatPerShot=0;
  if(part.heatPerShot)Object.assign(w,{heatPerShot:part.heatPerShot,dissipation:part.dissipation,vent:part.vent*(1-stats.statusResistance)});
  if(part.slashes)Object.assign(w,{chainMax:1,chainRefill:part.cycle,slashes:part.slashes,flatImpact:true});
  // S15-D · JB-11 "선딜 극소화, 고속 추격": a shorter windup (melee-sweep windupScale) and a chase into the cut at the
  // engine's chase speed (raven-sortie.mjs / Gulf frames rule; melee-sweep caps the approach under the speed ceiling).
  if(part.windupScale)w.windupScale=part.windupScale;
  // S18/19-D · JB-13 "돌진 거리 55m": the same chase at a fixed distance (part.chase.distance, world metres).
  if(part.chase){w.chaseSpeed=stats.assaultSpeed*1.28;w.chaseDistance=part.chase.distance??w.chaseSpeed*part.chase.scale;w.engageRange+=w.chaseDistance;}
  if(part.id==='plm-03')w.propulsion='plasma';
  if(part.kind==='scatter')Object.assign(w,{magazine:part.mag,reload:part.reload??0});
  if(part.kind==='lash')Object.assign(w,{edgeReach:part.maxRange-4,driveDistance:4,engageRange:part.maxRange,chainMax:2,chainRefill:part.chainRefill,cost:45,flatImpact:true});
  if(part.kind==='dualGrenade')Object.assign(w,{projectiles:2,velocity:115,gravity:5,spread:.018,propulsion:'rocket',finisher:true});
  // S20-D: FM-03's ramming pods leave the rack at once, so it reloads while they fly (no duration added).
  if(part.kind==='familiar'&&!part.ram)w.cycle+=part.duration;
  if(part.kind==='pile')Object.assign(w,{edgeReach:part.maxRange-4,driveDistance:4,chaseDistance:0,engageRange:part.maxRange,chainMax:1,chainRefill:2.8,cost:95});
  if(part.kind==='lance')Object.assign(w,{edgeReach:17,driveDistance:9,chaseDistance:0,engageRange:26,chainMax:1,chainRefill:1.45,cost:155});
  if(part.kind==='plasma')Object.assign(w,{velocity:part.tier===7?part.velocity:105,gravity:0,propulsion:'plasma'});
  if(part.kind==='blast')Object.assign(w,{velocity:109,gravity:0,propulsion:'rocket'});
  if(part.kind==='blast'&&part.mag)Object.assign(w,{magazine:part.mag,reload:part.reload});
  // WEAPON-CLASS: lobbed rounds (GRN-02, GRN-04, GL-01) fly a parabola that reaches `maxRange` at 45 degrees.
  w.trajectory=part.trajectory;
  if(part.trajectory==='arc')Object.assign(w,{velocity:part.arc.velocity,gravity:part.arc.gravity,arcLoft:arcLoft(part)});
  if(w.family==='missile')w.salvoSeconds=salvoChargeSeconds(part,stats);
  if(part.normalProjectiles)Object.assign(w,{projectiles:part.normalProjectiles,spread:part.kind==='wave'?.014:.004});
  if(part.id==='lr-03')w.velocity=1300;
  if(part.kind==='wave')w.heatPerShot=0;
  if(part.pellets){w.damage/=part.pellets;w.impact/=part.pellets;}
  if(part.kind==='orbit')w.cycle+=part.duration;
  // S18/19-D · CTX-16K "모든 부스트·무기 EN 소비 −18%": the weapons that spend EN (melee strokes) spend less.
  if(stats.enCostScale&&w.cost)w.cost*=stats.enCostScale;
  return w;
}
export function outfit(profile){
  const build={assembly:{...profile.assembly},paint:{...profile.paint},up:{...profile.up}},s=frameStats(build.assembly,build.up);
  const hex=v=>Number.parseInt(v.slice(1),16);
  const electronicScale=profile.unlocks?.electronicResistance&&profile.osTuning?.electronicResistance!==false?.40:1;
  const hypnosisScale=electronicScale*(1-s.statusResistance);
  const opticalResistance=(profile.unlocks?.opticalResistance&&profile.osTuning?.opticalResistance!==false?.50:1)*hypnosisScale;
  const assaultEfficiency=profile.unlocks?.highwayAssaultEfficiency&&profile.osTuning?.highwayAssaultEfficiency!==false?.85:1;
  if(profile.unlocks?.meleeTuning&&profile.osTuning?.meleeTuning!==false)s.meleeDamage*=1.15;
  s.explosiveDamage=profile.unlocks?.explosiveTuning&&profile.osTuning?.explosiveTuning!==false?1.12:1;
  // S11/12-D: OS tuning 'scanTuning' (C-14) - scan reach +35% and the scan cycle 35% quicker.
  if(profile.unlocks?.scanTuning&&profile.osTuning?.scanTuning!==false){s.scanRange*=1.35;s.scanCycle/=1.35;}
  const osPart=parts[build.assembly.os];
  const mounts=['ra','la','rs','ls'].map(k=>fit(parts[build.assembly[k]],s));
  // S13-D: OS tuning 'generatorRecoveryTuning' (B-08) - EN recovery +18%; 'attentionLockTuning' (B-09) - the band a
  // ready lock holds past the capture range is 25% wider (350 m capture stays the limit for acquiring).
  const recovery=profile.unlocks?.generatorRecoveryTuning&&profile.osTuning?.generatorRecoveryTuning!==false?1.18:1;
  const retention=profile.unlocks?.attentionLockTuning&&profile.osTuning?.attentionLockTuning!==false?1.25:1;
  // S14-D: OS tuning 'switchTuning' (B-07, 원안 '다속성 무기 스위칭 보너스 · 무기 교체 3초간 피해 +18%'): firing a weapon
  // of another damage attribute than the last one fired opens 3 s of +18% weapon damage (ContractSortie.noteSwitch).
  const switching=profile.unlocks?.switchTuning&&profile.osTuning?.switchTuning!==false;
  // S18/19-D: OS tuning 'whaleArmor' (A-04, 원안 '고래 장갑 코어 내구도 강화 (최대 AP +1,500 영구 추가)').
  if(profile.unlocks?.whaleArmor&&profile.osTuning?.whaleArmor!==false)s.ap+=whaleArmorAP;
  // S18/19-D: CTX-16K's share on every boost cost (quick boost, flight, assault boost); 1 without it.
  const enCost=s.enCostScale??1;
  // S18/19-D: the cold (chapter 18's absolute-zero storm reads frame.freezeScale): every fitted resistance takes its share
  // off the EN freeze time — LG-11 / CR-13 'freezeResistance' (동결 저항), CR-15 / TPS-16 'coldDrainResistance' (한파 EN 저하).
  const freezeScale=['legs','core','booster','head','arms','generator'].map(k=>parts[build.assembly[k]]?.environment)
    .filter(Boolean).reduce((scale,e)=>scale*(1-(e.freezeResistance??0))*(1-(e.coldDrainResistance??0)),1);
  return {...base,ravenFlight:true,build,stats:s,name:'LEGACY-DUMP',callsign:'RAVEN-00',role:s.tetrapod?'호버링 4각':'표준 중량 이각',tetrapod:s.tetrapod,ap:s.ap,en:s.en,speed:s.speed,stability:s.stability,
    rechargeDelay:s.rechargeDelay,repairKits:repairCapacity(profile),repairAP:repairAmount(profile),impactRecovery:140*s.systemRecovery/100,staggerDuration:150/s.systemRecovery,assaultSpeed:s.assaultSpeed,
    waterLegs:parts[build.assembly.legs]?.environment,waterBooster:parts[build.assembly.booster]?.environment,
    opticalResistance,hypnosisScale,assaultArmor:['os-exp','os-res','os-qt','os-eva','os-sw','os-int','os-def','os-ovl','os-crit','os-syn'].includes(build.assembly.os)?null:parts[build.assembly.os],
    // S15-D: HD-07's shorter enemy sensor detection range; OS-INT's intuition dodge (ContractSortie.noteIntuition).
    ...(s.detectionScale&&{detectionScale:s.detectionScale}),...(osPart?.intuition&&{intuition:osPart.intuition}),
    // S16-D: CR-14's EMP and kill-switch immunity (chapter 16 reads frame.empImmune); OS-DEF's wingman resonance (metr-ops.mjs).
    ...(s.empImmune&&{empImmune:true}),...(osPart?.escort&&{escort:osPart.escort}),
    // S18/19-D: OS-OVL's ACS direct-hit multiplier, OS-CRIT's staggered / exposed-core bonus, the cold share (above).
    ...(osPart?.directBonus&&{directBonus:osPart.directBonus}),...(osPart?.critBonus&&{critBonus:osPart.critBonus}),
    ...(freezeScale<1&&{freezeScale:Math.max(0,freezeScale)}),
    // S20-D: OS-SYN's ally resonance (tier20-ops.mjs synergize: a support action reloads everything, +25% for 8 s).
    ...(osPart?.synergy&&{synergy:osPart.synergy}),
    // S11/12-D: HD-05 shrugs off jamming (hub-combat jamLock), OS-EVA's staggered quick boost.
    ...(parts[build.assembly.head]?.jamImmune&&{jamImmune:true}),...(osPart?.emergencyEscape&&{emergencyEscape:osPart.emergencyEscape}),
    // S13-D: MSL-14's electronic tracking reads the real heat source, so chapter 13's forged signal (mirror-combat
    // forging, frame.forgeryImmune) cannot move the lock; CTX-4096K's shorter recharge delay while airborne.
    ...(mounts.some(w=>w.part?.trueHeat)&&{forgeryImmune:true}),
    ...(s.airRechargeDelayScale&&{airRechargeDelay:s.rechargeDelay*s.airRechargeDelayScale}),
    // S14-D: HD-06's incoming-fire warning lead (seconds added to the threat horizon), the B-07 switch bonus.
    ...(s.warningLead&&{warningLead:s.warningLead}),...(switching&&{switchBonus:{seconds:3,damage:1.18}}),
    treads:parts[build.assembly.legs]?.treads,legModel:parts[build.assembly.legs]?.modelNode==='LG06_Legs'?'lg-06':null,braceRecoveryScale:s.recoilControl?1-s.recoilControl/500:1,
    restartFraction:s.restartFraction??base.restartFraction,quickTurn:osPart?.quickTurn?true:profile.unlocks?.quickTurn&&profile.osTuning?.quickTurn!==false,
    boostKick:profile.unlocks?.boostKick===true&&profile.osTuning?.boostKick!==false,jumpScale:s.jumpScale,drive:s.flight,
    qb:{...base.qb,speed:s.qb,cooldown:s.qbCooldown,duration:s.qbDuration,rise:s.qbRise,cost:base.qb.cost*unitsEN*s.boostCost*s.qbCost*enCost*(profile.unlocks?.tpsOverclock&&profile.osTuning?.tpsOverclock!==false?.88:1)},flightDrain:base.flightDrain*unitsEN*s.boostCost*s.hoverDrain*s.riseDrain*enCost,
    climbSpeed:s.climb,assaultStartCost:base.assaultStartCost*unitsEN*s.assaultDrainScale*s.boostCost*assaultEfficiency*enCost,
    assaultDrain:base.assaultDrain*unitsEN*s.assaultDrainScale*s.boostCost*assaultEfficiency*enCost,recharge:base.recharge*unitsEN*s.efficiency/2100*s.output*recovery,armorReduction:s.mitigation*100,softLockScale:s.tracking/58,
    fireControl:'two-stage',captureRange:ravenLockRange,captureReleaseRange:retention===1?ravenLockReleaseRange:ravenLockRange+(ravenLockReleaseRange-ravenLockRange)*retention,
    missileMultiLock:mounts.some(w=>w.maxLocks>1),ravenWeaponScale:true,
    fcs:s.fcs,noHeavyRecoil:s.noHeavyRecoil,sightFire:true,sightHeight:2.45,armorColor:hex(build.paint.armor),trim:hex(build.paint.trim),sensor:hex(build.paint.light),
    // S12-A: chapter 12's '6장 무인 포드 로그 연동' reads the best chapter 6 record (its neutral pod observation row).
    exaonePodLog:Number(profile.contracts?.[6]?.best?.observation)>0,
    weapons:mounts};
}
// MISSILE-2: automatic pilots and scripted runs play a guided trigger as a practised player would. With a lock the pod
// fills by itself (also through its cooldown), so the pilot waits until the count is full and the pod is ready, then
// taps (one frame down, the next up); `input.salvoFraction[slot]` asks for a share instead (qwen pilot: 80 %). Since
// the count fills through the cooldown, a held lock gives a full volley the moment the pod is ready. Without a lock it
// holds for the multi-lock salvo and lets go once that is fully charged (WEAPON-CLASS). The decision lives on the run
// (`pilotSalvo`), so the copy of this function inlined into browser pages (tools/pilot_source.py) stays self-contained.
export function salvoTrigger(run,input){
  if(!input||input.salvoTriggered)return input; // once per input (a wrapped pilot inside a measuring loop)
  input.salvoTriggered=true;
  for(const [slot,w] of run.frame.weapons.entries()){
    if(!w.salvoSeconds||!input.fire)continue;
    input.fire[slot]=run.pilotSalvo?run.pilotSalvo(slot,Boolean(input.fire[slot]),input.salvoFraction?.[slot]??1):!(input.fire[slot]&&run.mounts[slot].salvo?.full);
  }
  return input;
}
// Fiery or berserk AI pilots (boss-ace-b); everyone else is calm or modern (boss-ace-a).
const fieryPilots=['알파카','비쿠냐','코알라','뮤즈','미드저니','SD','그록','라마'];
export class ContractSortie extends Sortie{
  // Only finite, exhausted hand mounts fall back. An unfitted hand can join
  // the other one, but a live blade, cooling cell or spare magazine prevents it.
  get emptyHands(){
    const [r,l]=this.frame.weapons;
    return (r.capacity>0||l.capacity>0)&&
      (r.action==='empty'||r.capacity>0&&this.mounts[0].remaining===0)&&
      (l.action==='empty'||l.capacity>0&&this.mounts[1].remaining===0)&&
      !this.missileSalvos?.some(s=>s.slot<2)&&!this.braces[0]&&!this.braces[1];
  }

  constructor(stage,frame,record=null,{opening=false,retryBuild=null,retry=false,tutorial=null,branch=null,campaignProfile=null}={}){
    if(stage.instantiate)stage=stage.instantiate(stage);
    stage=observedStage(stage,campaignProfile);
    if(record&&!validCheckpoint(record,stage))throw new Error('Invalid checkpoint for '+stage.id);
    // The simulator issues its own frame for this lesson, including on retry.
    // Keep the real pilot's repair allowance and never write the loan to a save.
    if(stage.loaner&&!frame.loaner){
      const trainingFrame=outfit(stage.loaner);
      frame={...trainingFrame,loaner:true};
    }
    super('commander',{},stage,record,{...frame,repairKits:stage.arenaRank?0:frame.repairKits,weapons:frame.weapons.map(w=>({...w}))});
    // MISSILE-2: trigger and lock charges are live input state; a checkpoint restore starts them clear.
    for(const m of this.mounts){delete m.pressed;delete m.auto;delete m.salvo;delete m.salvoRelease;delete m.pilotTap;}
    const initialRadio=this.events.filter(e=>e.type==='radio');
    this.comms=new ContractRadio(this);
    this.opening=opening;
    this.retryBuild=retryBuild;
    this.resumedCheckpoint=Boolean(record);
    // FLOW-FIX: a boss-down anchor (see boss-supply.mjs) refills like the supply anchor before it, skips
    // every boss introduction of that fight and keeps the takes already spoken from playing again.
    const resumePoint=stage.checkpoints?.find(p=>p.id===record?.anchor.id);
    const supplyAnchor=resumePoint&&(resumePoint.afterService||resumePoint.refill)?resumePoint:null;
    this.retryBosses=new Set(supplyAnchor?.bosses);
    // ACT2-FINAL: a boss-step anchor (phase entry or the boss's fall, boss-supply.mjs `steps`) resumes the same way.
    const midFight=Boolean(resumePoint?.bossDown||resumePoint?.bossStep);
    if(midFight){
      for(const key of record.anchor.radioScheduled??[])this.comms.scheduled.add(key);
      this.resumeHoldUntil=this.time+bossDownHoldSeconds;
    }
    this.shortIntro=Boolean(record||retryBuild||retry||wasAttempted(stage));
    if(record)for(const u of this.units){
      if(u.spec.boss)loadBossPhaseMark(this,u);
      if(u.duelCombat){
        u.duelCombat=null;
        u.attackWarningUntil=0;
      }
    }
    if(record&&(retryBuild||supplyAnchor)){
      this.actor.hp=this.actor.maxHp;this.actor.en=this.actor.maxEn;this.actor.repair=this.frame.repairKits;
      this.actor.delay=0;this.actor.enDepleted=false;
      this.mounts=this.frame.weapons.map(freshMount);
    }
    this.squadronGeneration=record?this.priorDefeats.size:0;
    this.exactCycleSlots=this.frame.weapons.flatMap((w,slot)=>w.part?.exactCycle?[slot]:[]);
    this.coverMount=this.frame.weapons.find(w=>w.part?.coverLaunch);
    this.branch=branch;
    this.campaignProfile=campaignProfile;
    stage.mission.init(this,record);
    if(midFight&&record.anchor.mission)stage.mission.resumeState?.(this,record.anchor.mission);
    this.credit=creditFeed(this);
    for(const e of initialRadio)this.comms.event(e,this);
    this.armorSpent=this.zones.has('assault-armor-spent');
    // S14-D · OS-SHD: a module used twice a sortie keeps its first use in the checkpoint zones.
    this.armorUsed=this.armorSpent?this.frame.assaultArmor?.uses??1:Number(this.zones.has('assault-armor-used-1'));
    this.pingAt=0;this.nextThreatCheck=0;
    this.repairPrompts=0;this.scanHold=0;
    if(stage.arenaRank){
      this.arenaIntro=0;this.arenaCountdown=Math.ceil(arenaIntroSeconds);
      const b=stage.benchmark;
      if(b){
        this.benchBrief={key:b.key,elapsed:0};
        this.comms.offer({speaker:'도선',speakerId:'doseon',key:b.key,takeId:b.take??'guide-'+b.key,
          team:'ally',priority:12,captionOnly:!b.take,color:'#bde6dc',text:b.hint});
      }
    }
    this.introduce(this.units);
    // ONB-2: the chapter 1 tutorial observes this sortie (never on a checkpoint resume).
    if(tutorial&&!record&&stage.tutorial)this.tutorial=stage.tutorial.harbor?new FirstActGuide(this):new TutorialTracker(this,tutorial===true?{mode:'always'}:tutorial);
  }
  get bossScanReady(){
    return this.status==='active'&&!this.combatComplete&&!this.arenaCountdown&&
      this.units.some(u=>bossScanTarget(this,u)||emplacementScanTarget(this,u));
  }
  get bossTraitScanReady(){
    return this.status==='active'&&!this.combatComplete&&!this.arenaCountdown&&this.units.some(u=>bossScanTarget(this,u));
  }
  get incomingThreats(){return incomingThreats(this);}
  scanBosses(){
    const rows=this.units.filter(u=>bossScanTarget(this,u)).map(u=>{
      const traits=bossTraits(u);
      return {id:u.id,name:bossShortName(u.spec,this.stage.intro?.[u.id]?.card?.name)||u.id,resist:traits.resist,weak:traits.weak,shield:traits.shield};
    });
    for(const u of this.units.filter(u=>emplacementScanTarget(this,u))){
      const state=this.emplacements.find(e=>e.id===u.id);
      rows.push({id:u.id,name:u.spec.name,emplacement:{kind:state.kind,yawRange:state.yawRange,pitchRange:state.pitchRange}});
    }
    if(!rows.length)return false;
    this.bossScan={at:this.time,until:this.time+bossScanSeconds,rows};
    this.emit('bossScan',{ids:rows.map(row=>row.id),pos:center(this.actor)});
    return true;
  }
  beforeWave(wave){
    if(this.stage.mission.beforeWave?.(this,wave)===false)return false;
    const warning=this.bossWarnings?.get(wave.id);
    if(!warning)return true;
    if(warning.at==null||this.time+1e-8<warning.until)return false;
    this.bossWarnings.delete(wave.id);
    flow('cinematic',{stage:'event',bit:'boss-warning',boundary:'end',lock:'L0',id:warning.id});
    return true;
  }
  get bossIntrusion(){
    const warning=this.bossWarnings?.values().next().value;
    return warning?.at!=null&&this.time-warning.at<=3?warning:null;
  }
  warnIntrusions(){
    if(this.shortIntro||!this.stage.intro)return;
    for(const wave of this.stage.waves){
      if(this.waves.has(wave.id))continue;
      let warning=this.bossWarnings?.get(wave.id);
      if(!warning&&(this.actor.speedMps??0)>=4){
        const entrant=wave.units.find(u=>this.stage.intro[u.id]?.warning?.(this)&&!this.priorDefeats.has(u.id));
        if(!entrant)continue;
        warning={id:entrant.id,pos:{...entrant,y:entrant.altitude??0}};
        (this.bossWarnings??=new Map()).set(wave.id,warning);
      }
      if(!warning||warning.started)continue;
      const cue=this.stage.intro[warning.id];
      // An entrance may wait for the outgoing exchange while the field stays live.
      if(cue.afterRadio&&this.comms.storyPending)continue;
      Object.assign(warning,{started:true,at:this.time,until:this.time+(cue.warningSeconds??1.5)});
      this.emit('bossIntrusion',{id:warning.id,pos:warning.pos});
      flow('cinematic',{stage:'event',bit:'boss-warning',boundary:'start',lock:'L0',id:warning.id});
    }
  }
  // MUSIC-2 (user 12-09): each chapter fights to its own ACID-309 track; arenas use the arena track; a boss takes the
  // giant track (B3) or the ace track by temperament: calm or modern pilots A, fiery or berserk pilots B. A chapter may
  // name a track on the intro cue (`musicTrack`).
  scoreTrack(key){
    if(key==='combat'){
      if(this.stage.arenaRank)return 'arena';
      const id=this.stage.episode?'stage'+String(this.stage.episode).padStart(2,'0'):null;
      return id&&scoreTracks[id]?id:key;
    }
    if(key!=='boss')return key;
    if(this.stage.arenaRank)return 'arena';
    const live=this.units.filter(u=>u.hp>0&&!u.departed&&u.intro?.started&&this.stage.intro?.[u.id]);
    const u=live.find(u=>!u.intro.ended)??live[0];
    const cue=u&&this.stage.intro[u.id];
    if(!cue)return this.stage.mission?.bossTrack?.(this)??'boss-ace-a';
    if(cue.musicTrack&&scoreTracks[cue.musicTrack])return cue.musicTrack;
    if(cue.type==='B3')return 'boss-giant';
    const name=cue.card?.name??'';
    return fieryPilots.some(n=>name.includes(n))?'boss-ace-b':'boss-ace-a';
  }
  get introMusic(){
    // S12-A: a chapter scene may hold the score (chapter 12's blackout ceasefire falls silent).
    const cue=this.stage.mission?.musicCue?.(this);
    if(cue)return cue;
    if(this.arenaCountdown)return 'combat';
    if(this.stage.arenaRank&&(this.combatComplete||this.arenaDefeat!=null))return 'silent';
    const active=this.units.filter(u=>u.hp>0&&!u.departed&&!u.departing&&u.intro);
    // Leave room for the render and audio clocks to hand off within the 500 ms card window.
    if(active.some(u=>u.intro.type==='B3'&&u.intro.started&&this.time<u.intro.start+.35))return 'silent';
    if(active.some(u=>u.intro.started&&u.intro.music==='boss'&&(targetable(u)||!u.intro.ended)))return 'boss';
    if(active.some(u=>u.intro.started&&u.intro.music==='combat'&&!u.intro.ended))return 'combat';
    return null;
  }
  introduce(units){
    if(!this.comms?.run||this.arenaCountdown||!this.stage.intro)return;
    const entries=Object.keys(this.stage.intro).filter(id=>!this.retryBosses.has(id))
      .map(id=>units.find(u=>u.id===id&&u.hp>0)).filter(Boolean);
    const group=entries.length>1,spacing=this.shortIntro&&entries.length>2?.30:.60;
    const fillAt=this.time+(group?spacing:0);
    const seal=entries.find(u=>this.stage.intro[u.id].seal&&!this.stage.intro[u.id].gateId);
    if(seal&&!this.shortIntro)this.sealEncounter(entries,seal);
    for(const [index,u] of entries.entries()){
      const cue=this.stage.intro[u.id],short=this.shortIntro;
      // A chapter may hold a card until its entrant arrives (`held`, released by releaseIntro): S17 PURGE-07's descent.
      const held=Boolean(typeof cue.held==='function'?cue.held(this,u):cue.held);
      const start=held?Infinity:this.time+index*spacing,seconds=short?Math.min(cue.seconds,group?.9:1.5):cue.seconds;
      u.intro={...cue,index,columns:entries.length,start,end:start+seconds,fillAt:held?Infinity:fillAt,fillSeconds:cue.type==='B3'?.8:cue.type==='B1'?.4:.6,
        short,held,heldSeconds:seconds};
    }
    this.advanceIntros();
  }
  releaseIntro(u){
    const card=u?.intro;
    if(!card?.held||card.started||card.start!==Infinity)return;
    Object.assign(card,{start:this.time,end:this.time+card.heldSeconds,fillAt:this.time});
    this.advanceIntros();
  }
  sealEncounter(entries,foe){
    const a=this.actor,front=bearing(a,foe),alongZ=Math.abs(Math.cos(front))>=Math.abs(Math.sin(front));
    const x=a.x-Math.sin(front)*13,z=a.z+Math.cos(front)*13;
    const bottom=terrainHeight({x,y:a.y,z},this.stage),top=Math.max(a.y+5,bottom+10);
    this.stage={...this.stage,blocks:[...this.stage.blocks]};
    this.bossSeal={ids:entries.map(u=>u.id),start:this.time,
      block:{id:'boss-encounter-seal',x,z,w:alongZ?27:1.25,d:alongZ?1.25:27,bottom,h:top}};
    this.emit('bossSeal',{id:foe.id,pos:{x,y:bottom,z}});
  }
  advanceIntros(){
    const seal=this.bossSeal;
    if(seal){
      if(!this.units.some(u=>seal.ids.includes(u.id)&&u.hp>0&&!u.departed&&!u.departing)){
        this.stage.blocks=this.stage.blocks.filter(b=>b!==seal.block);
        this.bossSeal=null;
      }else if(!seal.closed&&this.time-seal.start>=1.2){
        // Allow a pilot already crossing the doorway to finish the crossing.
        const {block:b}=seal,a=this.actor;
        if(Math.abs(a.x-b.x)>b.w/2+a.radius||Math.abs(a.z-b.z)>b.d/2+a.radius||a.y>b.h){
          seal.closed=true;this.stage.blocks.push(b);touchSolids(this.stage);
        }
      }
    }
    for(const u of this.units){
      const card=u.intro;
      if(!card)continue;
      if(!card.started&&this.time+1e-8>=card.start){
        card.started=true;
        this.emit('bossIntro',{id:u.id,pos:center(u),kind:card.type,music:card.music});
        flow('cinematic',{stage:'event',bit:'boss-intro',boundary:'start',lock:'L0',id:u.id,type:card.type,seconds:card.end-card.start,retry:card.short});
      }
      if(card.started&&!card.ended&&this.time+1e-8>=card.end){
        card.ended=true;
        flow('cinematic',{stage:'event',bit:'boss-intro',boundary:'end',lock:'L0',id:u.id,type:card.type});
      }
    }
  }
  advanceSquadrons(){
    const layout=this.stage.squadrons;
    if(!layout||this.stage.arenaRank)return;
    const zone=layout.find(z=>z.active(this));
    const active=this.units.filter(u=>u.squadron&&u.hp>0&&!u.departed);
    for(const u of active){
      if(u.squadron!==zone?.id||horizontal(u,this.actor)>155){
        u.departed=true;u.aim=null;
        for(const shot of this.projectiles)if(shot.ownerId===u.id)shot.life=0;
      }
    }
    if(!zone)return;
    const state=(this.squadrons??=new Map());
    if(!state.has(zone.id))state.set(zone.id,{serial:0,next:this.time});
    const current=state.get(zone.id);
    const alive=active.filter(u=>!u.departed).length;
    if(current.pending&&zone.screen&&!alive&&horizontal(this.actor,current.pending.origin)>155)current.pending=null;
    if(current.serial&&zone.screen&&!alive&&!current.pending){this.zones.add(zone.screen);return;}
    if(current.pending){
      const {heading,side,count,id,at,variant,first,course}=current.pending;
      if(this.time<at)return;
      const placement=squadronElement(this,zone,count,heading-side*.54,variant+1,2,course);
      if(!placement){current.pending.at=this.time+.18;return;}
      this.addSquadron(zone,id,placement,first);
      current.pending=null;
      return;
    }
    const size=Math.min(zone.size,16-alive);
    if(current.serial>=(zone.waves??5)||this.time+1e-8<current.next||size<6)return;
    const a=this.actor,point=zone.ahead?.(this)??this.guide;
    const yaw=point&&horizontal(a,point)>12?bearing(a,point):this.view.yaw;
    const first=Math.ceil(size/2),side=current.serial%2===0?1:-1,variant=current.serial%4;
    const placement=squadronElement(this,zone,first,yaw+side*.54,variant,0);
    if(!placement){current.next=this.time+.18;return;}
    current.serial++;
    const id='squadron-'+zone.id+'-'+(this.squadronGeneration?this.squadronGeneration+'-':'')+current.serial;
    this.addSquadron(zone,id,placement,0);
    const {fx,fz}=placement[0].squadronSlot;
    current.pending={heading:yaw,side,count:size-first,id,at:this.time+(zone.elementGap??.65+current.serial%3*.17),variant,first,course:Math.atan2(fx,-fz),
      origin:{x:a.x,z:a.z}};
    current.next=this.time+zone.interval;
    this.emit('squadronWave',{id,zone:zone.id,size,interval:zone.interval});
  }
  addSquadron(zone,id,units,offset){
    for(const [index,u] of units.entries())u.id=id+'-'+(offset+index);
    this.spawnFlight({id,units});
    if(zone.screen&&this.sector)this.sector={...this.sector,targets:this.units.filter(u=>u.squadron===zone.id&&!u.departed&&u.hp>0).map(u=>u.id)};
    this.emit('squadronElement',{id,zone:zone.id,size:units.length,course:Math.atan2(units[0].squadronSlot.fx,-units[0].squadronSlot.fz)});
  }
  assistPower(){} // LEGACY-DUMP has the standard generator and no copilot assist.
  spawnFlight(flight,patrol,announce){
    const first=this.units.length;
    super.spawnFlight(this.stage.mission?.formation?.(this,flight)??flight,patrol,announce);
    const newUnits=this.units.slice(first);
    for(const u of newUnits)loadBossPhaseMark(this,u);
    this.stage.mission?.receiveFlight?.(this,newUnits);
    if(announce!==false&&this.shortIntro!=null)this.introduce(newUnits);
  }
  emit(type,data={}){
    // The training waypoints have visual markers and no spoken route brief.
    if(this.stage.trainingId&&type==='waypoint')return;
    if(type==='end'&&data.status==='lost'&&this.stage.arenaRank&&this.arenaDefeat==null){
      this.arenaDefeat=0;
      this.status='active';
      this.projectiles.length=this.hazards.length=0;
      cancelCommitments(this,'missionEnd');cutAssault(this,'missionEnd');
      return;
    }
    if(type==='end'&&typeof window!=='undefined')attempted.add(this.stage.id);
    if(type==='checkpoint'||type==='checkpointResume')this.checkpointCue={id:data.id,at:this.time};
    if(type==='destroy'&&this.stage.mission.deferDefeat?.(this,data))return;
    // Chapter 6 draws the cannon's true impact circle on the deck. Keep the
    // shared flash compact so a close blast cannot fill both cockpit views.
    const courtCannon=this.stage.episode===6&&type==='blast'&&!data.proximity&&data.ownerId==='hyperclova';
    if(type==='radio'&&this.eventRadio) data={...data,urgent:this.eventRadio};
    super.emit(type,courtCannon?{...data,size:3.1,radius:0}:data);
    this.tutorial?.observe(type,data);
    const saved=this.eventRadio;
    this.eventRadio=saved||priorityRadioEvent(type,data);
    try{this.stage.mission.event?.(this,type,data);}
    finally{this.eventRadio=saved;}
    if(this.stage.bossChains&&(type==='destroy'||type==='shieldBreak'))this.bossChainDown(data.id);
    // ACT2-FINAL: boss steps are saved at the end of the tick, after the mission has played the phase change or the fall.
    if(this.stage.bossSteps&&!this.combatComplete)for(const step of this.stage.bossSteps){
      if(!step.bosses.includes(data.id))continue;
      if(type==='bossPhase'&&step.phases.includes(data.phase))(this.pendingSteps??=[]).push(step.id+':phase'+data.phase);
      if(type==='destroy'&&step.down)(this.pendingSteps??=[]).push(step.id+':down');
    }
    if(type==='bounty')this.creditBounty(data);
    // S20-D · OS-SYN: an allied support action (tier20-ops.mjs allySupportEvents).
    if(this.frame.synergy)tier20.synergize(this,type,data);
    // TURRET-VISUAL: a chapter's optional emplacement reward pops in the credit HUD language (+N CR · name).
    if(type==='emplacementBonus'&&data.reward>0&&this.credit){
      const name=this.units.find(u=>u.id===data.id)?.spec?.name??'포대';
      this.credit.bonusPop={amount:data.reward,name,at:this.time,until:this.time+2.4};
    }
    if(type==='stagger'&&this.units.some(u=>u.id===data.id&&opposingBoss(u)))this.bossStaggers=(this.bossStaggers??0)+1;
    if(type==='hurt'&&data.damage>0&&!this.combatComplete){
      const a=center(this.actor),p=data.source;
      const vector=p&&distance(p,a)>.15?{x:p.x-a.x,y:p.y-a.y,z:p.z-a.z}:data.normal;
      const hits=this.directionalHits??(this.directionalHits=[]);
      hits.push({vector,damage:data.damage,time:this.time,grade:data.feedback?.grade});
      if(hits.length>5)hits.shift();
    }
    if(type==='enemyFire'){
      const u=this.firingUnit??this.units?.find(u=>u.id===data.id);
      if(u&&(!u.aim?.targetId||u.aim.targetId===this.actor.id))u.pilotAttackUntil=this.time+.6;
    }
  }
  radio(key,urgent=false){
    if(this.opening==null||!urgent)return super.radio(key);
    const saved=this.eventRadio;
    this.eventRadio='next';
    try{return super.radio(key);}
    finally{this.eventRadio=saved;}
  }
  // FLOW-FIX: count boss defeats of a multi-boss fight and save a checkpoint after each one but the last.
  bossChainDown(id){
    for(const chain of this.stage.bossChains){
      if(!chain.bosses.includes(id))continue;
      const down=chain.bosses.filter(b=>{
        const u=this.units.find(v=>v.id===b);
        return this.priorDefeats.has(b)||Boolean(u&&(u.hp<=0||chain.down?.(this,u)));
      }).length;
      if(down<1||down>=chain.bosses.length)continue;
      this.midFightCheckpoint('bossDown',chain.id+':'+down);
    }
  }
  midFightCheckpoint(trigger,key){
    const before=this.checkpointId;
    captureCheckpoint(this,trigger,key);
    if(this.checkpointId===before||!this.checkpointAnchor)return;
    // The takes already offered stay spoken; the mission adds its own fight state (rage, forks, calls).
    this.checkpointAnchor.radioScheduled=[...this.comms.scheduled];
    const state=this.stage.mission.checkpointState?.(this);
    if(state)this.checkpointAnchor.mission=JSON.parse(JSON.stringify(state));
  }
  saveBossSteps(){
    const keys=this.pendingSteps;
    if(!keys?.length)return;
    this.pendingSteps=null;
    if(this.status!=='active'||this.combatComplete)return;
    for(const key of keys)this.midFightCheckpoint('bossStep',key);
  }
  // FLOW-FIX B: the bounty actually credited (after the chapter ceiling) and the optional-goal bonus as it
  // is earned. Both come from the settlement's own functions (creditedBounty, mission.earnings).
  creditBounty(e){
    const feed=this.credit;
    if(!feed)return;
    const before=creditedBounty(this.stage.episode,e.total-e.amount),after=creditedBounty(this.stage.episode,e.total);
    feed.bounty=after;
    const credited=after-before;
    if(credited<=0)return;
    const t=this.time,merge=feed.pop&&t-feed.pop.last<=.35;
    const capped=after>=feed.limit&&!feed.capNoted;
    feed.pop={amount:(merge?feed.pop.amount:0)+credited,at:merge?feed.pop.at:t,last:t,until:t+1.8,capped:capped||Boolean(merge&&feed.pop.capped)};
    if(capped)feed.capNoted=true;
  }
  refreshCredit(force=false){
    const feed=this.credit,mission=this.stage.mission;
    if(!feed||(!force&&this.time<feed.checkAt))return;
    feed.checkAt=this.time+.25;
    // Fixtures may swap in a bare mission after launch; with nothing to settle there is nothing to show.
    if(typeof mission?.earnings!=='function'||typeof mission.flags!=='function')return;
    const ledger=this.ledger,detail=this.stage.mission.bonusDetail?.(ledger);
    feed.bounty=ledger.bounty;feed.bonus=ledger.bonus;
    if(!detail)return;
    const [names,...amounts]=detail,labels=String(names).split(' · ');
    amounts.forEach((value,i)=>{
      const prior=feed.parts[i]??0;
      if(!force&&value>prior)feed.bonusPop={amount:value-prior,name:labels[i]??'',at:this.time,until:this.time+2.4};
      feed.parts[i]=value;
    });
  }
  get ledger(){
    if(this.completedLedger)return this.completedLedger;
    let emplacementBounty=0;
    for(const {units} of this.stage.emplacementDeployments??[]){
      for(const u of units)if(this.claimedBounties.has(u.id))emplacementBounty+=u.emplacement.optionalReward;
    }
    return this.stage.mission.earnings({id:this.runId,stats:{ap:this.actor.maxHp,repairKits:this.frame.repairKits},
      p:{ap:this.actor.hp,kits:this.actor.repair},flags:this.stage.mission.flags(this),
      bounty:this.bountyEarned,emplacementBounty,ammoCost:this.stats.ammunition??0,time:this.time+this.retryTime,kills:this.kills});
  }
  get payout(){const r=this.ledger;return {base:r.base,bounty:r.bounty,relic:r.bonus,total:r.net};}
  get callsign(){return this.stage.mission.callsign?.(this)??this.frame.callsign;}
  get cardMarker(){return this.stage.mission.cardMarker?.(this);}
  get cinematic(){return this.stage.mission.cinematic?.(this)??null;}
  get clearPresentationReady(){return this.combatComplete&&(this.stage.mission.clearPresentationReady?.(this)??true);}
  get bossSupply(){
    if(this.combatComplete||this.stage.arenaRank)return null;
    return this.stage.services.find(port=>port.checkpoint&&horizontal(this.actor,port)<(port.signalRange??95)&&
      Math.abs(this.actor.y-port.height)<38&&serviceAvailable(this,port));
  }
  visible(a,b){
    // An outer bearing on the far side of the furnace is hidden by its
    // body. It is still destructible by blast and by shots from the flank.
    if(a===this.actor&&b?.type==='c01Leg'){
      const furnace=this.units.find(v=>v.type==='c01Boss'&&v.hp>0&&!v.departed);
      if(furnace){
        const x=b.x-a.x,y=(b.y+b.center-a.y-a.center)*1.45,z=b.z-a.z;
        const dx=furnace.x-a.x,dy=(furnace.y+furnace.center-a.y-a.center)*1.45,dz=furnace.z-a.z;
        const t=(x*dx+y*dy+z*dz)/Math.max(.001,x*x+y*y+z*z);
        if(t>0&&t<1&&Math.hypot(x*t-dx,y*t-dy,z*t-dz)<19)return false;
      }
    }
    return super.visible(a,b);
  }
  get guide(){return this.combatComplete||this.stage.arenaRank?null:this.stage.mission.guide?.(this)??super.guide;}
  get scanLabel(){
    const terminal=this.terminalUntil-this.time;
    if(terminal>0)return {text:'터미널 아머 · '+Math.ceil(terminal)+'초',color:'#85d8d3'};
    // S17-D · OS-THM: the unlimited EN countdown in the same label (no new HUD element).
    const thermal=this.thermalUntil-this.time;
    if(thermal>0)return {text:'써멀 익스팬션 · EN 무한 '+Math.ceil(thermal)+'초',color:'#fb923c'};
    const notice=this.stage.mission.scanLabel?.(this);
    if(notice&&this.archive?.hypnosisUntil>this.time&&this.frame.hypnosisScale<1)
      return {...notice,text:notice.text.replace(/−(\d+)%/,(_,rate)=>'−'+Math.round(rate*this.frame.hypnosisScale)+'%')};
    return notice??(this.pulseShield>0?{text:'펄스 아머 '+Math.ceil(this.pulseShield),color:'#85d8d3'}:null);
  }
  get interaction(){
    if(this.combatComplete){
      if(this.stage.trainingId)return null;
      if(!this.returnRequested)return {action:'return',seconds:returnHoldSeconds,progress:this.returnHold/returnHoldSeconds,held:this.returnHold>0};
      return null;
    }
    if(this.stage.mission.inspection){
      const pin=this.stage.mission.inspection(this);
      if(pin?.linked){
        const seconds=pin.site.seconds??.48;
        return {action:'scan',seconds,progress:this.route.read/seconds,held:this.route.read>0,physical:true};
      }
    }
    if(this.servicePrompt)return {action:'supply',seconds:scanHoldSeconds,progress:this.scanHold/scanHoldSeconds,held:this.scanHold>0};
    const scan=this.stage.mission.interaction?.(this)==='scan';
    if(scan)return {action:'scan',seconds:scanHoldSeconds,progress:this.scanHold/scanHoldSeconds,held:this.scanHold>0,pulse:this.stage.mission.scanPulse};
    if(this.repairPrompt)return {action:'repair'};
    if(this.armorReady)return {action:'assaultArmor',seconds:scanHoldSeconds,progress:this.scanHold/scanHoldSeconds,held:this.scanHold>0};
    return null;
  }
  progress(dt){if(!this.combatComplete)super.progress(dt);}
  win(){
    const ledger=this.ledger;
    if(this.resumedCheckpoint&&ledger.grade==='S')ledger.grade='A';
    this.completedLedger=Object.freeze(ledger);
    this.completedAP=this.actor.hp;
    this.combatComplete=true;this.flightTime=this.time;this.returnHold=0;
    this.reward=this.payout.total;
    cancelCommitments(this,'missionEnd');
    Object.assign(this.actor,{stagger:0,recoil:0,impact:0});
    for(const u of this.units)if(u.hp>0)u.departed=true;
    this.projectiles.length=this.hazards.length=0;
    for(const field of ['soupFields','echoes','museFamiliars','playerFamiliars','stellarBits','dogePods'])if(this[field])this[field].length=0;
    this.flashUntil=0;
    this.incoming=this.threats=null;this.directionalHits=[];this.waypoint=null;
    this.comms.finishCombat();
    for(const key of this.stage.mission.closingRadio??['clear'])this.radio(key);
    this.emit('missionComplete');
    if(this.stage.arenaRank||this.stage.trainingId)this.arenaFinish=0;
  }
  requestReturn(){
    if(this.combatComplete)this.returnRequested=true;
  }
  explore(input,dt){
    if(this.stage.arenaRank||this.stage.trainingId){
      this.arenaFinish+=dt;
      if(this.arenaFinish+1e-8>=1.5){this.returnRequested=true;this.status='won';this.emit('end',{status:this.status});}
      return;
    }
    this.returnHold=input.accessHeld||input.interactHeld?Math.min(returnHoldSeconds,this.returnHold+dt):0;
    if(this.returnHold>=returnHoldSeconds-1e-8)this.requestReturn();
    if(this.clearPresentationReady&&!this.comms.closingPending){
      this.returnQuietAt??=this.comms.closingEndedAt??this.comms.time;
      // Leave time to build and submit the result panel within the six-second deadline.
      if(this.returnRequested||this.comms.time-this.returnQuietAt>=5.80){
        this.status='won';this.emit('end',{status:this.status});return;
      }
    }
    const a=this.actor,start={x:a.x,y:a.y,z:a.z},time=this.time;
    this.time=this.flightTime+=dt;
    try{
      this.entryHeading=a.yaw;
      this.lockStep=dt;
      this.updateLock(input,dt);
      this.movePlayer({...input,fire:[false,false,false,false]},dt);
      const travelled=distance(a,start),maxTravel=43.4*dt;
      if(travelled>maxTravel)Object.assign(a,at(start,a,maxTravel/travelled));
      const v=a.travelVelocity;
      v.x=(a.x-start.x)/dt;v.y=(a.y-start.y)/dt;v.z=(a.z-start.z)/dt;
      a.speedMps=Math.hypot(v.x,v.y,v.z);
    }finally{this.time=time;}
  }
  step(input,dt){
    this.actionClock=(this.actionClock??0)+dt;
    if(!this.comms.play)this.comms.advance(dt);
    if(this.status!=='active')return;
    if(this.arenaDefeat!=null){
      this.arenaDefeat+=dt;
      if(this.arenaDefeat+1e-8>=1.5){this.status='lost';this.emit('end',{status:this.status});}
      return;
    }
    if(this.benchBrief){
      const brief=this.benchBrief;
      brief.elapsed+=dt;
      // Stop both pilots and the match clock while the recording loads/plays.
      const waiting=this.comms.active?.key===brief.key||this.comms.queue.some(x=>x.key===brief.key);
      if(waiting&&brief.elapsed<this.stage.benchmark.seconds+6)return;
      if(waiting)this.comms.skip(brief.key);
      this.benchBrief=null;
    }
    if(this.arenaCountdown){
      this.arenaIntro=Math.min(arenaIntroSeconds,this.arenaIntro+dt);
      this.arenaCountdown=Math.max(0,Math.ceil(arenaIntroSeconds-this.arenaIntro-1e-8));
      if(!this.arenaCountdown)this.introduce(this.units);
      return;
    }
    if(this.combatComplete){this.explore(input,dt);return;}
    if(this.stage.mission.stepCinematic?.(this,input,dt)){this.advanceIntros();return;}
    this.warnIntrusions();
    const i={...input,fire:[...input.fire]},kits=this.actor.repair;
    // Latch manual intent before charge/salvo processing consumes the held bits.
    if(i.touchAuto&&input.fire.some(Boolean))i.touchAuto=false;
    if(this.stage.arenaRank)i.repair=false;
    if(this.terminalUntil>this.time)i.repair=false;
    if('interactHeld' in input){
      const previous=this.scanHold;
      this.scanHold=input.interactHeld?Math.min(scanHoldSeconds,previous+dt):0;
      i.scan=previous<scanHoldSeconds-1e-8&&this.scanHold>=scanHoldSeconds-1e-8;
      if(!input.xrInput){
        if(i.scan)this.scanGuard=.15;
        if((this.scanGuard??0)>0){
          i.repair=false;
          if(!input.interactHeld)this.scanGuard-=dt;
        }
      }
    }
    if(input.scan||i.scan)this.scanBosses();
    this.interactPressed=Boolean(i.scan);
    const holdScan=i.scan;
    const pulse=input.xrInput&&this.stage.mission.scanPulse;
    if(pulse)i.scan=Boolean(input.scan);
    if(!this.servicePrompt)this.stage.mission.input?.(this,i,input,dt);
    if(pulse)i.scan=holdScan;
    if(i.scan&&!this.servicePrompt&&this.armorReady){
      this.useAssaultArmor();this.interactPressed=false;i.scan=false;
    }
    const fists=this.emptyHands;
    if(fists){
      // A fresh press after the last round prevents a held trigger from
      // unexpectedly driving the chassis forward. Then hold to keep boxing.
      for(let slot=0;slot<2;slot++){
        const m=this.mounts[slot];
        m.charge=m.queued=m.pressed=0;m.charged=false;m.salvo=null;
        if(!i.fire[slot])this.releaseHands&=~(1<<slot);
        if(this.releaseHands&(1<<slot))i.fire[slot]=false;
      }
      if(i.fire[0]&&i.fire[1])i.fire[this.lastPunch??1]=false;
    }else{
      this.lastPunch=null;
      this.releaseHands=(i.fire[0]?1:0)|(i.fire[1]?2:0);
    }
    for(const [slot,w] of this.frame.weapons.entries()){
      if(!w.part?.charged||fists&&slot<2)continue;
      const m=this.mounts[slot],held=i.fire[slot];i.fire[slot]=false;
      if(m.cool||this.swings[slot]||this.braces[slot]||this.actor.stagger){m.charge=0;continue;}
      if(held)m.charge=Math.min(1.1,(m.charge??0)+dt);
      else if(m.charge){m.charged=m.charge>=.7;m.charge=0;
        // S9-D: a charged JB-09 runs its continuous cut instead of a swing.
        if(m.charged&&w.part.saw&&this.startSaw(slot))continue;
        this.prepareCharge(w,m,m.charged);
        i.fire[slot]=true;}
    }
    this.chargeSalvos(i,dt,fists);
    const precise=this.exactCycleSlots.length?this.exactCycleSlots.map(slot=>[slot,this.mounts[slot].cool,this.shots[slot]]):null;
    this.lockStep=dt;
    this.fillThermal();
    super.step(i,dt);
    this.actor.bareHands=this.emptyHands;
    this.fillThermal();
    for(const m of this.mounts)m.salvoRelease=null;
    if(this.saw)this.advanceSaw();
    if(this.frame.intuition)intuition.advance(this);
    // MISSILE-2: the single charge reads this frame's lock (updated inside the step).
    const busy=this.actor.stagger>0||this.actor.recoil>0;
    for(const [slot,w] of this.frame.weapons.entries())if(w.salvoSeconds)this.autoCharge(slot,w,this.mounts[slot],busy,dt);
    if(this.arenaDefeat!=null)return;
    if(this.stage.arena){
      containArena(this.actor);
      for(const unit of this.units)if(unit.hp>0)containArena(unit);
    }
    for(const [slot,previous,shots] of precise??[]){
      const mount=this.mounts[slot];
      if(previous>0&&this.shots[slot]>shots&&mount.mode==='cycle')mount.cool=Math.max(0,mount.cool-Math.max(0,dt-previous));
    }
    if(this.status==='active'&&!this.combatComplete){
      if(this.stage.episode&&this.units.some(u=>opposingBoss(u)&&targetable(u)&&(!u.spec.fieldBoss||u.guardAlert)&&horizontal(u,this.actor)<=175))
        this.bossEngaged=(this.bossEngaged??0)+dt;
      this.stage.mission.update?.(this,dt);
      if(this.stage.squadrons&&!this.stage.arenaRank){
        if(this.bosses.some(u=>u.hp>0&&!u.departing&&!u.spec.fieldBoss)){
          for(const u of this.units)if(u.squadron&&!u.departed){u.departed=true;u.aim=null;}
          for(const shot of this.projectiles)if(shot.squadron)shot.life=0;
        }else this.advanceSquadrons();
      }
    }
    this.saveBossSteps();
    this.refreshCredit();
    if(this.combatComplete)return;
    this.advanceIntros();
    this.tutorial?.tick();
    if(this.actor.hp<=this.actor.maxHp*.35&&this.actor.repair>0){
      if(!this.lowRepair){this.lowRepair=true;this.repairPrompt=this.repairPrompts<2;if(this.repairPrompt)this.repairPrompts++;}
      if(input.repair&&this.actor.repair!==kits)this.repairPrompt=false;
    }else this.lowRepair=this.repairPrompt=false;
    if(this.status!=='active'){this.incoming=this.threats=null;return;}
    if(this.time>=this.nextThreatCheck){
      this.nextThreatCheck=this.time+1/24;
      this.threats=collectThreats(this);
      if(this.directionalHits)this.directionalHits=this.directionalHits.filter(hit=>this.time-hit.time<.50);
      const threat=incomingThreat(this);
      if(threat){
        const a=this.actor,{yaw,pitch}=this.view,dx=threat.x-a.x,dy=threat.y-a.y-a.center,dz=threat.z-a.z;
        const forward=dx*Math.sin(yaw)-dz*Math.cos(yaw);
        Object.assign(threat,warningBearing(dx*Math.cos(yaw)+dz*Math.sin(yaw),dy*Math.cos(pitch)-forward*Math.sin(pitch),forward*Math.cos(pitch)+dy*Math.sin(pitch)));
        if(this.time>=this.pingAt){this.emit('incomingPing');this.pingAt=this.time+threat.period;}
        else this.pingAt=Math.min(this.pingAt,this.time+threat.period);
      }else this.pingAt=this.time;
      this.incoming=threat;
    }
  }
  updateLock(input,dt){
    // The chapter's hypnosis wrapper passes a reduced lock time step.
    const elapsed=this.archive?.hypnosisUntil>this.time&&dt>0&&dt<this.lockStep?this.lockStep:dt;
    if(elapsed!==dt)dt=elapsed-(elapsed-dt)*this.frame.hypnosisScale;
    const switched=this.stage.mission.switched,previous=switched&&this.hard?this.target:null;
    super.updateLock(input,dt,elapsed);
    if(dt>0)this.touchFireMask=input.touchPilot&&input.touchAuto&&!input.xrInput?this.touchVolley(input):0;
    if(previous&&this.hard&&this.target&&previous!==this.target)switched(this,previous,this.target);
    if(!this.coverMount)return;
    if(this.canGuide(this.coverMount))this.coverLock={target:this.target,until:this.time+1.3};
    else if(this.coverLock?.target!==this.target)this.coverLock=null;
  }
  prepareCharge(w,m,charged){
    m.charged=charged;
    w.damage=(m.charged?w.part.charged:w.part.damage)*weaponScale(phasePart(w.part,m.charged),this.frame.stats)/(w.part.pellets??1);
    if(w.part.chargedImpact)w.impact=m.charged?w.part.chargedImpact:w.part.impact;
    if(w.part.chargedVelocity)w.velocity=m.charged?w.part.chargedVelocity:w.part.velocity;
    if(w.part.chargedEffectiveRange){
      w.range=m.charged?w.part.chargedRange:w.part.maxRange;
      w.effectiveRange=m.charged?w.part.chargedEffectiveRange:w.part.effectiveRange;
    }
    if(w.part.normalProjectiles)w.projectiles=m.charged?w.part.chargedProjectiles:w.part.normalProjectiles;
    if(w.part.chargedDrive){w.driveDistance=m.charged?w.part.chargedDrive:9;w.engageRange=w.driveDistance+w.edgeReach;}
    if(w.part.chargedSlashes)w.slashes=m.charged?w.part.chargedSlashes:w.part.slashes;
    // S20-D · JB-14: the charged stroke dashes into the target first (melee-sweep chase at the engine's chase speed).
    if(w.part.chargedChase){w.chaseSpeed=this.frame.stats.assaultSpeed*1.28;w.chaseDistance=m.charged?w.chaseSpeed*w.part.chargedChase.scale:0;
      w.engageRange=w.part.maxRange+w.chaseDistance;}
  }
  // Assignment is independent of transient lock, cooldown and reload state.
  // Use the same rule for the touch HUD and automatic trigger.
  canAutoFire(slot){
    const w=this.frame.weapons[slot],m=this.mounts[slot];
    return !!w?.part&&!!m&&m.remaining!==0&&m.mode!=='empty'&&
      !(slot<2&&this.emptyHands)&&!isMelee(w.action)&&!cannonStance(w)&&w.action!=='shield';
  }
  // The current tick's lock has settled. A manual pull or release always wins.
  touchVolley(input){
    const t=assistedTarget(this,input);
    if(!t||input.fire.some(Boolean)||input.repair||this.actor.recoil>0||this.actor.qb>0||
       this.saw||this.swings.some(Boolean)||this.braces.some(Boolean)||
       t.faction==='ally'||t.faction==='neutral')return 0;
    let mask=0;
    for(const [slot,w] of this.frame.weapons.entries()){
      const m=this.mounts[slot];
      if(!this.canAutoFire(slot)||
         m.cool>0||m.queued||m.charge||m.pressed||m.salvo||m.salvoRelease||!availableRounds(w,m)||
         this.targetDistance>Math.min(w.range,w.effectiveRange||w.range))continue;
      if(w.salvoSeconds){
        if(!m.auto?.full||m.auto.id!==t.id||this.autoTarget(w)!==t)continue;
        m.salvoRelease=Array(Math.min(m.auto.n,this.autoRounds(w,m))).fill(t.id);
        m.auto=null;
      }
      if(w.part.charged)this.prepareCharge(w,m,false);
      input.fire[slot]=true;
      mask|=1<<slot;
    }
    return mask;
  }
  clearTarget(){
    this.targetId=null;this.targetDistance=this.aimTime=this.occluded=0;
    this.fireControl=freshLock();this.coverLock=null;
  }
  depleteGenerator(){
    if(!this.actor.enDepleted)this.redlines=(this.redlines??0)+1;
    super.depleteGenerator();
  }
  movePlayer(i,dt){
    const a=this.actor;
    let shove=null;
    if(dt>0&&this.archive?.shove?.until>this.time){
      const {x,z}=a;
      // The archive script moves the body and masks thrust inputs during the shove.
      // Fold only its displacement into the regular flight step and speed budget.
      this.stage.mission.beforeMove(this,{...i},dt);
      shove={x:a.x-x,z:a.z-z};a.x=x;a.z=z;
    }else this.stage.mission.beforeMove?.(this,i,dt);
    // S11/12-D · OS-EVA: once per cooldown a QB press breaks the stagger and the quick boost goes out as usual.
    const escape=this.frame.emergencyEscape;
    if(escape&&i.qb&&a.stagger>0&&a.hp>0&&this.time>=(this.escapeReady??0)&&a.qbLock<=0&&!a.enDepleted&&a.en>=this.frame.qb.cost){
      a.stagger=0;this.escapeReady=this.time+escape.cooldown;
      this.emit('emergencyEscape',{id:a.id,pos:center(a),cooldown:escape.cooldown});
    }
    if(this.frame.quickTurn&&i.qb&&i.z<-.7&&Math.abs(i.x)<.35&&!(this.hard&&this.target)&&!this.actor.qbLock&&!this.actor.stagger&&
      !this.actor.enDepleted&&this.actor.en>=this.frame.qb.cost){
      this.view.yaw=wrap(this.view.yaw+Math.PI);
      this.actor.yaw=this.view.yaw;
      i={...i,z:-i.z};
    }
    const saw=this.saw,from={x:a.x,y:a.y,z:a.z};
    // S15-D · OS-INT: the danger is read on the course before the quick boost; a boost that starts now arms the check.
    const boosts=this.stats.boosts,danger=this.frame.intuition&&i.qb&&!saw?intuition.dangerAhead(this):null;
    super.movePlayer(saw?{...i,x:0,z:0,qb:false,ab:false}:i,dt,shove);
    if(danger&&this.stats.boosts>boosts)intuition.noteQuickBoost(this,danger);
    if(saw)this.driveSaw(saw,from,dt);
    if(!this.combatComplete)this.stage.mission.afterMove?.(this,dt);
  }
  // S9-D · JB-09. The charged cut lasts `seconds`; it closes on the target at `drive` m/s (inside `engage`) and
  // deals one tick every `tick` while the blade is in contact. Total = charged damage when every tick connects.
  startSaw(slot){
    const w=this.frame.weapons[slot],part=w.part,a=this.actor,m=this.mounts[slot];
    if(this.saw||a.stagger||a.recoil>0||m.cool>0)return false;
    const spec=part.saw,ticks=Math.round(spec.seconds/spec.tick);
    const target=[this.target,...this.units].find(u=>u&&u.hp>0&&!u.departed&&!u.untargetable&&targetable(u)&&!['ally','neutral','delivery'].includes(u.faction)&&
      distance(center(u),center(a))<=spec.engage+u.radius)??null;
    this.saw={slot,start:this.time,until:this.time+spec.seconds,next:this.time+spec.tick,ticks:0,total:ticks,contacts:0,
      target:target?.id??null,damage:part.charged/ticks,impact:(part.chargedImpact??part.impact)/ticks,firstContact:null};
    m.cool=m.duration=spec.seconds;m.mode='cycle';
    this.emit('sawStart',{slot,id:target?.id??null,pos:center(a),seconds:spec.seconds});
    this.emit('fire',{slot,action:w.action,frameId:this.frame.id,pos:center(a),dir:{x:Math.sin(a.yaw),y:0,z:-Math.cos(a.yaw)},count:1});
    return true;
  }
  sawTarget(){
    const id=this.saw?.target;
    return id?this.units.find(u=>u.id===id&&u.hp>0&&!u.departed&&!u.untargetable)??null:null;
  }
  driveSaw(saw,from,dt){
    const a=this.actor,u=this.sawTarget(),spec=this.frame.weapons[saw.slot].part.saw;
    if(u&&!a.stagger){
      const gap=horizontal(a,u)-(u.radius+a.radius+spec.reach*.5);
      const yaw=bearing(a,u),step=Math.min(spec.drive*dt,Math.max(0,gap));
      if(step>0)moveBody(a,Math.sin(yaw)*step/dt,-Math.cos(yaw)*step/dt,dt,this.stage);
      const lift=clamp(u.y-a.y,-spec.drive*dt*.5,spec.drive*dt*.5);
      a.y=clamp(a.y+lift,terrainHeight(a,this.stage),flightCeiling(a,this.stage));
      this.view.yaw=wrap(this.view.yaw+clamp(wrap(yaw-this.view.yaw),-6*dt,6*dt));
    }
    // Every motion of the cut stays under the 43.40 m/s boost ceiling.
    const moved=distance(a,from),limit=43.4*dt;
    if(moved>limit+1e-9)Object.assign(a,at(from,a,limit/moved));
  }
  advanceSaw(){
    const saw=this.saw,a=this.actor,spec=this.frame.weapons[saw.slot].part.saw;
    if(a.stagger||a.hp<=0){this.endSaw('interrupted');return;}
    if(this.stage.sounding||this.stage.trainingId||this.stage.arenaRank){
      const u=this.sawTarget(),side=saw.slot%2?-1:1;
      const yaw=u?bearing(a,u):this.view.yaw;
      const dir={x:Math.sin(yaw),z:-Math.cos(yaw)};
      const origin={x:a.x-dir.z*side*1.17,y:a.y+2.2,z:a.z+dir.x*side*1.17};
      const toward=u?center(u):{x:origin.x+dir.x*spec.reach,y:origin.y,z:origin.z+dir.z*spec.reach};
      const range=Math.max(.01,distance(origin,toward));
      const t=Math.min(1,(spec.reach+a.radius)/range,wallEntry(origin,toward,this.stage));
      const tip=at(origin,toward,t);
      tip.blocked=t<1&&t*range<spec.reach+a.radius-.001;
      a.sawEdge={installed:true,partId:'jb-09',slot:saw.slot,action:'blade',phase:'active',
        phaseT:.5+.025*Math.sin((this.time-saw.start)*17),current:[origin,tip],
        stop:u&&range<=spec.reach+a.radius+u.radius&&this.visible(a,u)?.12:0};
    }
    while(saw.ticks<saw.total&&this.time+1e-8>=saw.next){
      saw.ticks++;saw.next+=spec.tick;
      const u=this.sawTarget();
      if(!u)continue;
      const contact=distance(center(a),center(u))<=u.radius+a.radius+spec.reach;
      if(!contact||!this.visible(a,u))continue;
      saw.contacts++;saw.firstContact??=this.time-saw.start;
      this.hit(u,saw.damage*weaponScale(this.frame.weapons[saw.slot].part,this.frame.stats),saw.impact,'player',center(u),1,'saw',center(a),{slot:saw.slot,heavy:true});
      this.emit('sawTick',{slot:saw.slot,id:u.id,pos:center(u),tick:saw.ticks});
    }
    if(saw.ticks>=saw.total||this.time+1e-8>=saw.until)this.endSaw('done');
  }
  endSaw(reason){
    const saw=this.saw;
    this.saw=null;this.actor.sawEdge=null;
    this.emit('sawEnd',{slot:saw.slot,reason,ticks:saw.ticks,contacts:saw.contacts,firstContact:saw.firstContact});
  }
  commitRound(slot){
    const n=super.commitRound(slot);
    if(n)this.stage.mission.noteSlot?.(this,slot);
    this.stats.ammunition=(this.stats.ammunition??0)+n*(this.frame.weapons[slot].part?.fee??0);
    return n;
  }
  useWeapon(slot){
    const a=this.actor,w=this.frame.weapons[slot];
    if(slot<2&&this.emptyHands){
      if(this.swings[0]||this.swings[1])return false;
      const stats=this.frame.stats;
      this.knuckle??={id:'fist',part:{id:'fist',kind:'fist'},action:'smash',family:'melee',bare:true,
        cycle:.51,windupScale:.46,edgeReach:3.4,driveDistance:3.15,range:6.55,
        damage:245*stats.attack*stats.meleeDamage,impact:340,directHit:1.45};
      if(!super.useWeapon(slot,this.knuckle))return false;
      this.lastPunch=slot;
      return true;
    }
    if(this.swings[slot]?.bare)return false;
    if(!this.frame.treads||!w||!cannonStance(w)){
      const used=super.useWeapon(slot);
      // S14-D · switchTuning: a melee swing switches attribute when it starts (rounds go through releaseRound).
      if(used&&this.frame.switchBonus&&this.swings?.[slot])this.noteSwitch(slot);
      return used;
    }
    if(this.status!=='active'||a.hp<=0||a.stagger||a.recoil>0)return false;
    return Boolean(this.releaseRound(slot));
  }
  // S9-D · MSL-16: each round of a salvo leaves its own cell of the 4 x 4 deck (stage09-shop MSL16_Cell_00..15,
  // rows front to back, columns -X to +X) at the pod's fitted scale; other pods keep the engine's tube spread.
  launchMissile(salvo){
    const part=salvo.weapon.part;
    if(!part?.cells)return super.launchMissile(salvo);
    const a=this.actor,side=salvo.slot%2===0?1:-1,scale=(this.frame.mountScale??1),pod=part.size*.55*scale;
    const cell=salvo.index%part.cells,col=cell%4,row=Math.floor(cell/4);
    const right=side*.82*scale+(-.399+col*.266)*pod,forward=-(.344-row*.266)*pod,c=Math.cos(a.yaw),sn=Math.sin(a.yaw);
    const shift={x:c*right+sn*forward,z:sn*right-c*forward};
    const x=a.x,z=a.z,yaw=a.yaw,tubeShift=(salvo.index-(salvo.weapon.projectiles-1)/2)*.22*scale;
    // The engine places the round at side*1.2 + tube along the actor's right; move the actor so it lands on the cell.
    a.x=x+shift.x-c*(side*1.2*scale+tubeShift);a.z=z+shift.z-sn*(side*1.2*scale+tubeShift);
    try{return super.launchMissile(salvo);}
    finally{a.x=x;a.z=z;a.yaw=yaw;}
  }
  releaseRound(slot){
    if(this.combatComplete)return null;
    const w=this.frame.weapons[slot],m=this.mounts[slot],p=w.part;
    if(p?.kind==='shield'||p?.kind==='orbit'||p?.kind==='familiar'){
      if(!this.commitRound(slot))return null;
      // S14-D · ECM-S3: the blackout (data `screen`) runs on its own clock and leaves a raised guard as it is.
      if(p.kind==='shield'&&p.guard?.screen)this.screenUntil=this.time+p.screen.seconds;
      else if(p.kind==='shield'){
        this.playerGuard=p.guard;
        this.guardUntil=this.time+(p.guard?.seconds??.84);
      }
      else if(p.kind==='orbit'){m.orbitUntil=this.time+p.duration;m.nextShot=this.time;}
      // S20-D · FM-03: the pods leave the rack and ram (tier20-ops.mjs); they carry the release-time damage scale.
      else if(p.ram)tier20.launchRams(this,slot,w,(this.stage.mission.playerDamage?.(this,w)??1)*intuition.damageScale(this)*metr.escortAttack(this)*
        tier20.synergyScale(this));
      else {m.familiarUntil=this.time+p.duration;m.familiarShot=this.time;}
      this.emit('assist',{gain:0,pos:center(this.actor)});return {origin:center(this.actor),dir:{x:0,y:0,z:-1}};
    }
    if(p?.kind==='laser')w.damage=(m.charged?p.charged:p.damage)*this.frame.stats.attack*this.frame.stats.energyDamage;
    const velocity=w.velocity,damage=w.damage,mission=this.stage.mission;
    // S14-D · switchTuning: the round that switches attribute and every round of the next 3 s carry +18%.
    // S15-D · OS-INT: rounds released inside the 1.5 s after a successful intuition dodge carry +20%.
    // S16-D · OS-DEF: rounds released while an allied wingman is inside the resonance carry +10%.
    // S20-D · OS-SYN: rounds released inside the 8 s after an allied support action carry +25%.
    const velocityScale=mission.playerVelocity?.(this,w)??1,damageScale=(mission.playerDamage?.(this,w)??1)*this.switchScale(slot)*intuition.damageScale(this)*
      metr.escortAttack(this)*tier20.synergyScale(this);
    if(velocityScale===1&&damageScale===1)return this.noteSwitch(slot,this.releaseFittedRound(slot,w,p));
    w.velocity=velocity*velocityScale;w.damage=damage*damageScale;
    try{return this.noteSwitch(slot,this.releaseFittedRound(slot,w,p));}
    finally{w.velocity=velocity;w.damage=damage;}
  }
  // S14-D · OS tuning 'switchTuning' (B-07): the damage attribute of a fired weapon (shields and deployed drones do not
  // count); firing another attribute than the last one opens frame.switchBonus (3 s, +18%). No HUD element: the OS
  // tuning row names it.
  switchAttribute(slot){
    const p=this.frame.weapons[slot]?.part;
    if(!this.frame.switchBonus||!p||['shield','orbit','familiar'].includes(p.kind))return null;
    return damageAttribute(phasePart(p,this.mounts[slot]?.charged));
  }
  switchScale(slot){
    const k=this.switchAttribute(slot);
    if(k==null)return 1;
    return this.switchAttr!=null&&k!==this.switchAttr||this.time<(this.switchUntil??-Infinity)?this.frame.switchBonus.damage:1;
  }
  noteSwitch(slot,fired=true){
    const k=fired?this.switchAttribute(slot):null;
    if(k==null)return fired;
    if(this.switchAttr!=null&&k!==this.switchAttr){
      this.switchUntil=this.time+this.frame.switchBonus.seconds;this.switches=(this.switches??0)+1;
      this.emit('weaponSwitch',{slot,attribute:k,until:this.switchUntil,pos:center(this.actor)});
    }
    this.switchAttr=k;
    return fired;
  }
  releaseFittedRound(slot,w,p){
    this.tube=0;
    const cover=p?.coverLaunch&&this.coverLock;
    if(cover&&cover.target===this.target&&this.time<=cover.until&&targetable(cover.target)&&!this.visible(this.actor,cover.target)&&
      distance(center(this.actor),center(cover.target))<=w.range){
      this.mounts[slot].salvoRelease=null;
      const count=this.commitRound(slot);
      if(!count)return null;
      return this.beginMissileSalvo(slot,w,count,{x:0,y:1,z:0},[cover.target.id],true);
    }
    if(p?.kind==='wave'){
      const shot=super.releaseRound(slot);
      if(shot)followWave(this,w,slot,shot.dir,this.mounts[slot].charged);
      return shot;
    }
    if(w.trajectory==='arc')return this.releaseArcRound(slot,w);
    if(w.salvoSeconds)return this.releaseSalvo(slot,w);
    return super.releaseRound(slot);
  }
  // WEAPON-CLASS · ARC. With a ready lock the launch angle reaches the target's predicted point at the moment of
  // firing; without one the round leaves `arcLoft` above the sight line. Either way it stops at the maximum reach.
  mountOrigin(slot){
    const a=this.actor,side=slot%2===0?1:-1,scale=this.frame.mountScale??1;
    return {x:a.x+Math.cos(a.yaw)*side*1.2*scale,y:a.y+(slot<2?2.65:3.75)*scale,z:a.z+Math.sin(a.yaw)*side*1.2*scale};
  }
  arcPlan(origin,w){
    const lock=this.fireControl,body=this.target;
    if(!body||!lock||lock.id!==body.id||lock.phase!=='ready'||lock.missing)return null;
    const v=body.travelVelocity??{x:0,y:0,z:0},start=center(body);
    let point=start,arc=null;
    for(let n=0;n<6;n++){
      arc=arcLaunch(origin,point,w.velocity,w.gravity);
      if(!arc)return null;
      point={x:start.x+v.x*arc.seconds,y:start.y+v.y*arc.seconds,z:start.z+v.z*arc.seconds};
    }
    arc=arcLaunch(origin,point,w.velocity,w.gravity);
    if(!arc||Math.hypot(point.x-origin.x,point.z-origin.z)>w.range)return null;
    return {...arc,point,ground:{x:point.x,y:point.y-body.center,z:point.z}};
  }
  releaseArcRound(slot,w){
    const count=this.commitRound(slot);
    if(!count)return null;
    const origin=this.mountOrigin(slot),plan=this.arcPlan(origin,w);
    const yaw=this.fireSight?.yaw??this.view.yaw,lift=Math.min(1.3,(this.fireSight?.pitch??this.view.pitch)+w.arcLoft);
    const d=plan?.direction??{x:Math.sin(yaw)*Math.cos(lift),y:Math.sin(lift),z:-Math.cos(yaw)*Math.cos(lift)};
    const flat=Math.max(.05,Math.hypot(d.x,d.z));
    this.emit('fire',{slot,action:w.action,frameId:this.frame.id,pos:origin,dir:d,count,...(w.propulsion&&{propulsion:w.propulsion})});
    for(let n=0;n<count;n++){
      const spread=count>1?(n/(count-1)-.5)*w.spread:0;
      const shot=this.shot('player',origin,d,w.velocity,w.damage,w.impact,w.range,w.action,null,slot,spread,w);
      shot.life=w.range/(w.velocity*flat);
      if(plan)shot.arcImpact={ground:plan.ground,radius:w.blastRadius,seconds:plan.seconds,launched:this.time};
    }
    // The brace recoil keeps the horizontal part of the launch only (a lob adds no vertical kick, so the A-03 speed cap holds).
    return {origin,dir:{x:d.x,y:0,z:d.z}};
  }
  // The ring the glass draws for a locked arc round: the predicted ground point and its blast radius.
  get playerArcImpacts(){
    return this.projectiles.filter(p=>p.arcImpact).map(p=>({id:p.id,...p.arcImpact,
      remaining:Math.max(0,p.arcImpact.seconds-(this.time-p.arcImpact.launched))}));
  }
  // WEAPON-CLASS · SALVO (AC6 multi-lock). Holding a guided weapon's trigger charges its salvo: one round every
  // salvoSeconds/burst, dealt to the hostiles in view and within its tracking range, nearest the
  // aim point first, up to maxLocks distinct targets, the rest round-robin from the front. Releasing fires what was
  // dealt; a release with nothing dealt does not fire and spends nothing.
  salvoTargets(w){
    const a=this.actor,eye={x:a.x,y:a.y+(this.frame.sightHeight??a.center),z:a.z};
    // Addendum B: hostiles in view within the weapon's own tracking range (390-465 m on the glass), not the FCS lock limit.
    const limit=w.trackingRange??w.range,fov=this.lockFov??defaultFov;
    const rows=[];
    for(const u of this.units){
      if(!targetable(u)||u.departing)continue;
      const p=center(u),d=distance(eye,p);
      if(d>limit)continue;
      const los=angles(eye,p);
      if(!inView(this.view,los,fov)||!this.visible(a,u))continue;
      // The contact the sight holds (soft or hard lock) is the aim point's own; it leads the order.
      rows.push({id:u.id,offset:u===this.target?-1:separation(this.view,los)});
    }
    // The chapter 1 weapon drill: its static targets take salvo locks while that step is open (the rounds fly the sight).
    if(this.tutorial?.pending?.('fire-static'))for(const prop of this.stage.harbor?.props??[]){
      if(!this.tutorial.targets.has(prop.id))continue;
      const p={x:prop.x,y:(prop.y??0)+(prop.h??4)*.5,z:prop.z},d=distance(eye,p),los=angles(eye,p);
      if(d<=limit&&inView(this.view,los,fov))rows.push({id:prop.id,offset:separation(this.view,los)});
    }
    return rows.sort((l,r)=>l.offset-r.offset).slice(0,Math.max(1,w.maxLocks??1)).map(row=>row.id);
  }
  salvoDeal(w,m,time){
    const rounds=Math.min(w.projectiles,availableRounds(w,m)),charged=Math.min(rounds,Math.floor(time/w.salvoSeconds*w.projectiles+1e-9));
    const ids=charged?this.salvoTargets(w):[];
    return ids.length?Array.from({length:charged},(_,k)=>ids[k%ids.length]):[];
  }
  // MISSILE-2 · SINGLE AUTO CHARGE. While the frame holds a lock (soft or hard) on a contact within the weapon's
  // tracking range, every guided weapon fills toward that contact without a press, at the salvo rate (0.25 s a round,
  // 1-3 s in all), up to the rounds its next launch can fire. The count keeps filling during the pod's cooldown (the
  // lock is the sensor's, the cooldown the launcher's; the orange ring shows the latter). A new lock contact starts
  // over; no lock returns it to 0; an occluded contact or a stagger pauses it.
  autoTarget(w){
    const t=this.target;
    if(!t||t.departing||!targetable(t))return null;
    const a=this.actor,eye={x:a.x,y:a.y+(this.frame.sightHeight??a.center),z:a.z};
    return distance(eye,center(t))<=(w.trackingRange??w.range)?t:null;
  }
  autoRounds(w,m){
    if(m.mode==='empty'||m.remaining===0)return 0;
    return Math.min(w.projectiles,m.remaining??Infinity,m.loaded??Infinity);
  }
  autoCharge(slot,w,m,busy,dt){
    const t=this.autoTarget(w);
    if(!t){m.auto=null;return;}
    if(m.auto?.id!==t.id)m.auto={id:t.id,time:0,n:0,full:false};
    const s=m.auto;
    const loading=!autoChargeInCooldown&&(m.cool>0||m.mode==='empty');
    if(!busy&&!loading&&!this.occluded&&this.visible(this.actor,t))s.time=Math.min(w.salvoSeconds,s.time+dt);
    const cap=this.autoRounds(w,m);
    s.n=Math.min(cap,Math.floor(s.time/w.salvoSeconds*w.projectiles+1e-9));
    const full=cap>0&&s.n>=cap;
    if(full&&!s.full)this.emit('salvoFull',{slot,count:s.n,feedback:{pitch:.84}});
    s.full=full;
  }
  // MISSILE-2 · TAP / HOLD. A press released within `tapSeconds` is a tap: it fires the rounds charged so far at the
  // lock contact (a lock with nothing charged yet fires one round; no lock fires nothing and spends nothing). A longer
  // press switches to the WEAPON-CLASS multi-lock salvo, carrying the rounds already charged, and fires on release.
  // Each slot reads its own trigger, so both shoulders (and guided hands) tap or hold apart, at the same time too.
  chargeSalvos(i,dt,fists=false){
    for(const [slot,w] of this.frame.weapons.entries()){
      if(!w.salvoSeconds||fists&&slot<2)continue;
      const m=this.mounts[slot],held=Boolean(i.fire[slot]);i.fire[slot]=false;
      // A stagger or contact recoil pauses every charge and holds back a release until the frame recovers.
      const ready=!m.cool&&m.mode!=='empty'&&availableRounds(w,m)>0,busy=this.actor.stagger>0||this.actor.recoil>0;
      if(held){
        m.pressed=(m.pressed??0)+dt;
        if(!m.salvo&&m.pressed<=tapSeconds+1e-9)continue;
        // The multi-lock charge starts once the pod is ready (not during its cooldown), from the single count.
        if(!ready){m.salvo=null;continue;}
        const s=m.salvo??={time:m.auto?.time??0,deal:[],full:false,from:m.auto?.n??0};
        const before=s.deal.length;
        if(!busy)s.time=Math.min(w.salvoSeconds,s.time+dt);
        s.deal=this.salvoDeal(w,m,s.time);
        if(s.deal.length>before&&s.deal.length>s.from)this.emit('salvoLock',{slot,count:s.deal.length,feedback:{pitch:1+.035*Math.min(12,s.deal.length)}});
        const full=s.time>=w.salvoSeconds-1e-9&&s.deal.length>0;
        if(full&&!s.full)this.emit('salvoFull',{slot,count:s.deal.length,feedback:{pitch:.84}});
        s.full=full;
        continue;
      }
      const pressed=m.pressed??0,s=m.salvo;
      if(!s&&!pressed)continue;
      if(busy&&ready)continue; // released during a stagger: fires on recovery
      m.pressed=0;m.salvo=null;
      if(s){
        if(s.deal.length&&ready){m.salvoRelease=s.deal;m.auto=null;i.fire[slot]=true;}
        else this.emit('salvoDry',{slot});
        continue;
      }
      if(!ready)continue; // a tap during the cooldown does nothing (the orange ring is still filling)
      const t=this.autoTarget(w);
      if(!t){this.emit('salvoDry',{slot});continue;}
      const count=Math.max(1,Math.min(m.auto?.id===t.id?m.auto.n:0,availableRounds(w,m)));
      m.salvoRelease=Array(count).fill(t.id);m.auto=null;i.fire[slot]=true;
    }
  }
  // The automatic pilots' trigger (see salvoTrigger): `want` is whether the pilot means to fire this slot now.
  // `fraction`: the share of the launch's rounds the pilot waits for (1: full; above 1: always the multi-lock hold).
  pilotSalvo(slot,want,fraction=1){
    const w=this.frame.weapons[slot],m=this.mounts[slot];
    if(!want){m.pilotTap=false;return false;}
    if(m.salvo)return !m.salvo.full; // a multi-lock charge in progress: hold until full, then let go
    if(fraction>1)return true; // a pilot that always plays the multi-lock salvo (hold, let go when full)
    if(m.pilotTap){m.pilotTap=false;return false;} // the frame after a tap press: let go
    const locked=this.autoTarget(w),cap=this.autoRounds(w,m);
    const charged=Boolean(m.auto?.full||cap>0&&m.auto?.n>=Math.max(1,Math.ceil(fraction*cap)));
    // A press begun without a lock carries on into the multi-lock salvo (which then also deals to the lock), unless a
    // lock with enough rounds charged shows up inside the tap window: then letting go is a tap on it.
    if((m.pressed??0)>0)return !(locked&&m.pressed<=tapSeconds&&charged);
    if(locked){
      const ready=!m.cool&&m.mode!=='empty'&&availableRounds(w,m)>0;
      if(ready&&charged){m.pilotTap=true;return true;}
      return false; // locked: let the single charge fill
    }
    return true; // no lock: hold for the multi-lock salvo
  }
  releaseSalvo(slot,w){
    const m=this.mounts[slot];
    let order=m.salvoRelease;m.salvoRelease=null;
    // A direct call (scripts and tests) without a charge stands on the current lock, as the pods always did.
    if(!order&&this.canGuide(w)){
      const locks=this.missileLocks?.slots[slot],ids=[this.target.id,...Array.from(locks??[]).filter(([,t])=>t>=w.lockTime).map(([id])=>id)];
      order=Array.from({length:Math.min(w.projectiles,availableRounds(w,m))},(_,k)=>ids[k%ids.length]);
    }
    if(!order?.length){this.emit('salvoDry',{slot});return null;}
    const count=Math.min(order.length,availableRounds(w,m));
    if(!count||w.cost&&!this.spend(w.cost))return null;
    discharge(w,m,count);this.shots[slot]++;
    this.stage.mission.noteSlot?.(this,slot);
    this.stats.ammunition=(this.stats.ammunition??0)+count*(w.part?.fee??0);
    const sight={x:Math.sin(this.fireSight?.yaw??this.view.yaw)*Math.cos(this.fireSight?.pitch??this.view.pitch),
      y:Math.sin(this.fireSight?.pitch??this.view.pitch),z:-Math.cos(this.fireSight?.yaw??this.view.yaw)*Math.cos(this.fireSight?.pitch??this.view.pitch)};
    // MISSILE-2: a vertical launcher keeps guiding onto a dealt contact that slipped behind cover (it comes down from above).
    return this.beginMissileSalvo(slot,w,count,sight,order.slice(0,count),launchMode(w.part,slot)==='vertical');
  }
  // Glass marks while a salvo charges: one per dealt target, the rounds of every charging weapon added up.
  // MISSILE-2: the single auto charge draws the same mark on the lock contact (its rounds added to the others').
  get salvoMarks(){
    const marks=new Map();
    const add=(id,n,progress,done)=>{
      const mark=marks.get(id)??{id,n:0,progress:1,done:true};
      mark.n+=n;mark.progress=Math.min(mark.progress,progress);mark.done=mark.done&&done;
      marks.set(id,mark);
    };
    for(const [slot,m] of this.mounts.entries()){
      const s=m.salvo,w=this.frame.weapons[slot];
      if(!w?.salvoSeconds)continue;
      if(s){
        const progress=Math.min(1,s.time/w.salvoSeconds);
        for(const id of s.deal)add(id,1,progress,s.full);
      }else if(m.auto?.n>0)add(m.auto.id,m.auto.n,Math.min(1,m.auto.time/w.salvoSeconds),m.auto.full);
    }
    return [...marks.values()];
  }
  get salvoCharging(){return this.mounts.some(m=>m.salvo);}
  get armorReady(){
    if(this.frame.assaultArmor?.terminalSeconds)return false;
    if(this.frame.assaultArmor?.shield)return !this.armorSpent&&this.actor.hp>0;
    // S17-D · OS-THM: the thermal expansion is ready whenever it is unspent (no target needed).
    if(this.frame.assaultArmor?.thermal)return !this.armorSpent&&this.actor.hp>0&&!(this.thermalUntil>this.time);
    return Boolean(this.frame.assaultArmor&&!this.armorSpent&&this.actor.hp>0&&!this.actor.stagger&&!this.actor.recoil&&
      this.units.some(u=>this.isThreat(u)&&distance(center(this.actor),center(u))<=this.frame.assaultArmor.radius&&this.visible(this.actor,u)));
  }
  useAssaultArmor(){
    const {radius,damage,impact,shield,thermal,uses=1}=this.frame.assaultArmor,pos=center(this.actor);
    this.armorUsed=(this.armorUsed??0)+1;
    if(this.armorUsed>=uses){this.armorSpent=true;this.zones.add('assault-armor-spent');}
    else this.zones.add('assault-armor-used-'+this.armorUsed);
    this.emit('assaultArmor',{pos});
    // S17-D · OS-THM '발동 시 반경 50m 고열 파동(주변 아군·자신 동결 즉시 해제 + 10초간 EN 무한)': 10 s of unlimited EN
    // (ContractSortie.step); the wave's thaw goes to the chapter (`thaw` hook) — no chapter freezes yet.
    if(thermal){
      this.thermalUntil=this.time+thermal.seconds;this.fillThermal();
      this.emit('thermalWave',{pos,radius:thermal.radius,seconds:thermal.seconds});
      this.stage.mission.thaw?.(this,{pos,radius:thermal.radius,source:'os-thm'});
      return;
    }
    if(shield){
      this.pulseShield=shield;
      Object.assign(this.actor,{impact:0,stagger:0,recoil:0,recoilGrace:0});
      this.emit('repair',{id:this.actor.id,pos});
      return;
    }
    this.emit('blast',{pos,radius,size:8,owner:'player'});
    for(const u of this.units)if(this.isThreat(u)&&distance(pos,center(u))<=radius&&this.visible(this.actor,u))
      this.hit(u,damage,impact,'player',center(u),1,'nova',pos);
  }
  // S17-D · OS-THM: while the expansion runs the EN stays full and never runs dry.
  fillThermal(){
    if(!(this.thermalUntil>this.time))return;
    const a=this.actor;a.en=a.maxEn;a.enDepleted=false;a.delay=0;
  }
  boostKick(){
    const a=this.actor;
    if(!this.frame.boostKick||this.time+1e-8<(this.kickReady??0)||a.en<kick.cost)return false;
    const origin=center(a);
    let target=null,nearest=kick.range;
    for(const u of this.units){
      if(!this.isThreat(u))continue;
      const range=distance(origin,center(u));
      if(range<=nearest&&this.visible(a,u)){target=u;nearest=range;}
    }
    if(!target||!this.spend(kick.cost))return false;
    this.kickReady=this.time+kick.cooldown;
    const pos=center(target),damage=kick.damage+kick.massBonus*Math.min(1,this.frame.stats.mass/kick.referenceMass);
    const shove=Math.hypot(pos.x-origin.x,pos.z-origin.z)>.01?
      unit(pos.x-origin.x,0,pos.z-origin.z):{x:Math.sin(a.assaultYaw),z:-Math.cos(a.assaultYaw)};
    this.emit('slash',{action:'blade',slot:0,side:'right',pos:origin,timed:true,hit:true});
    this.hit(target,damage,kick.impact,'player',pos,kick.direct,'blade',origin);
    if(target.hp>0){
      target.stagger=Math.max(target.stagger,kick.stagger);
      target.kickShove={x:shove.x*kick.shove,z:shove.z*kick.shove,left:kick.stagger};
      target.aim=null;target.flight.dash=0;
    }
    return true;
  }
  enemy(u,dt){
    // FLOW-FIX: for two seconds after a boss-down restart no hostile craft acts (and none fires).
    if(this.resumeHoldUntil>this.time&&u.faction!=='ally'&&u.faction!=='neutral')return;
    // S16-D · EMP-01: a jammed METR craft neither moves nor fires (metr-ops.mjs noteJam).
    if(u.jamUntil>this.time){u.vx=u.vy=u.vz=0;return;}
    if(u.inbound&&this.stage.mission?.approach?.(this,u,dt))return;
    if(u.squadron){flySquadron(this,u,dt);return;}
    if(u.kickShove){
      const shove=u.kickShove,step=Math.min(dt,shove.left),decay=(shove.left-step*.5)/kick.stagger;
      moveBody(u,shove.x*decay,shove.z*decay,step,this.stage);
      u.vx=u.vy=u.vz=0;
      shove.left-=step;if(shove.left<1e-8)u.kickShove=null;
      return;
    }
    this.firingUnit=u;
    markPressureFloor(this,u);
    const shove=this.archive?.shove,qb=this.actor.qb;
    const exposed=u.flight.exposed;
    const pilot=this.stage.mission.pilot;
    if(this.stage.trainingId)pilot(this,u,dt);
    else if(!bossTactics(this,u,dt)&&!pilot?.(this,u,dt))super.enemy(u,dt);
    if(u.spec.boss&&u.flight.exposed>exposed&&u.flight.exposed>=.55)openBoss(this,u,'recovery',u.flight.exposed);
    if(this.archive?.shove!==shove&&this.actor.hp>0&&!this.actor.stagger)this.actor.qb=qb;
    this.firingUnit=null;
  }
  hit(v,damage,impact,...args){
    if(this.combatComplete||v.departing)return;
    const part=args[5]?.bare?this.knuckle.part:this.frame.weapons[args[5]?.slot]?.part;
    // S9-D · RG-01: armour penetration gives back that share of a boss resistance below 1 and of a frontal guard.
    const pierce=args[0]==='player'?part?.armorPenetration??0:0;
    // S14-D · switchTuning: a swing inside the switch window (rounds carry it from releaseRound).
    if(args[0]==='player'&&v!==this.actor&&this.frame.switchBonus&&this.swings?.[args[5]?.slot]&&this.time<(this.switchUntil??-Infinity))
      damage*=this.frame.switchBonus.damage;
    // S15-D · OS-INT: a swing inside the intuition window (rounds carry it from releaseRound); a heavy hit on the pilot
    // while the dodge is being checked fails it.
    if(this.frame.intuition){
      if(args[0]==='player'&&v!==this.actor&&this.swings?.[args[5]?.slot])damage*=intuition.damageScale(this);
      if(v===this.actor&&args[0]!=='player')intuition.noteHit(this,damage);
    }
    // S16-D · OS-DEF: a swing inside the resonance (rounds carry it from releaseRound) and an allied wingman's support shot;
    // the ally inside it, and any ally under the raised SH-07 barrier, takes less. EMP-01: a jammed METR craft takes more.
    if(this.frame.escort){
      if(args[0]==='player'&&v!==this.actor&&this.swings?.[args[5]?.slot])damage*=metr.escortAttack(this);
      if(args[0]==='third'&&args[6]!=null&&metr.escortAlly(this,this.units.find(u=>u.id===args[6])))damage*=this.frame.escort.attack;
      if(v.faction==='ally'&&args[0]!=='player'&&metr.escortAlly(this,v))damage*=this.frame.escort.guard;
    }
    // S20-D · OS-SYN: a swing inside the synergy window (rounds and pods carry it from their release).
    if(this.frame.synergy&&args[0]==='player'&&v!==this.actor&&this.swings?.[args[5]?.slot])damage*=tier20.synergyScale(this);
    if(v.faction==='ally'&&args[0]!=='player')damage*=metr.barrierShare(this,v);
    if(v!==this.actor&&args[0]!=='enemy')damage*=metr.jamScale(this,v);
    if(args[0]==='player'&&v.spec?.boss){
      const armor=bossArmorFor(v,phasePart(part,this.mounts[args[5]?.slot]?.charged));
      if(armor){damage*=pierce&&armor.damage<1?armor.damage+(1-armor.damage)*pierce:armor.damage;impact*=armor.impact;}
    }
    if(this.stage.mission.damage){
      // Mission hooks return AP damage. Carry ACS adjustment separately in the same hit context.
      const hit={by:args[0],action:args[3],source:args[4],swing:args[5],part,impact};
      damage=this.stage.mission.damage(this,v,damage,hit)??damage;
      impact=hit.impact;
    }
    if(damage<=0&&v!==this.actor&&this.stage.mission.damage)return;
    if(v.spec?.boss&&args[0]==='player'){
      const before=damage;
      damage=bossWindowDamage(this,v,damage,args[4]);
      if(pierce&&v.duelGuard&&damage<before)damage=before*(damage/before+(1-damage/before)*pierce);
      impact=bossGuardImpact(this,v,impact,args[4]);
    }
    if(part?.interference&&(v.shieldUntil>this.time||frontalGuard(v,args[4]??center(this.actor)))){
      impact+=part.interference;v.shieldUntil=0;v.flight.exposed=Math.max(v.flight.exposed,.6);
    }
    const penetration=part?.chargedPenetration&&this.mounts[args[5].slot].charged?part.chargedPenetration:pierce;
    if(v!==this.actor&&args[0]==='player'&&penetration){
      const origin=args[4]??center(this.actor),guard=v.spec?.guard;
      const shield=v.shieldUntil>this.time;
      const armor=frontalGuard(v,origin)?guard.damage:v.stagger<=0&&!shield&&v.flight.exposed<=0&&
        v.pattern?.kind!=='heal'?guard?.weakDamage??1:1;
      const projector=shield&&v.spec.boss&&facesProjector(v,origin)?v.spec.projectorDamage??.32:1;
      const remaining=armor*projector;
      damage*=1+(1/remaining-1)*penetration;
    }
    let shooter;
    if(v===this.actor){
      if(this.terminalUntil>this.time)return;
      const attack=args[5]?.bossAttack;
      shooter=args[0]==='enemy'&&(args[6]!=null?this.units.find(u=>u.id===args[6]):this.firingUnit);
      const armor=1-this.frame.armorReduction/100;
      if(attack){
        // All pellets and explosions in one cast share the same damage budget.
        const staggerEnd=this.time+v.stagger;
        if(v.stagger>0&&Math.abs(staggerEnd-(v.arsenalStagger?.end??0))>.03)
          v.arsenalStagger={end:staggerEnd,received:0};
        const allowed=Math.min(v.maxHp*.30-(attack.received??0),
          v.stagger>0?v.maxHp*.30-v.arsenalStagger.received:Infinity);
        if(allowed<1)return;
        damage=Math.min(damage,Math.floor(allowed)/armor);
        args[2]=1;
      }else if(shooter?.bossBalance){
        damage=Math.min(damage*clamp(Math.sqrt(bossFirepower(shooter)),.56,1.55),
          Math.floor(v.maxHp*.30)/(armor*(v.stagger>0?(args[2]??1.52):1)));
      }
      if(this.guardUntil>this.time&&this.playerGuard?.allDamage!=null){
        const g=this.playerGuard,just=this.guardUntil-this.time>g.seconds-g.initial;
        // S10-D: SH-05 just guard (the first `initial` seconds) takes `justDamage` and returns `justEnergy` once.
        damage*=just&&g.justDamage!=null?g.justDamage:g.allDamage;
        if(just)impact*=g.initialImpact;
        if(just&&g.justEnergy&&this.justGuardPaid!==this.guardUntil){
          this.justGuardPaid=this.guardUntil;v.en=Math.min(v.maxEn,v.en+g.justEnergy);
        }
      }else if(this.guardUntil>this.time&&this.playerGuard?.attributeDamage){
        // S20-D · SH-08: the guard's share by attribute (실탄 · 폭발 · 에너지), damage and impact alike.
        const kind=energyHits.has(args[3])?2:(attack?bossBlastKinds.has(attack.weapon?.kind):bossBlastStyles.has(args[3])||args[3]==='blast')?1:0;
        const share=this.playerGuard.attributeDamage[kind];
        damage*=share;impact*=share;if(share<1)this.compositeGuarded=(this.compositeGuarded??0)+1;
      }else if(this.guardUntil>this.time&&this.playerGuard?.adaptive){
        // S14-D · SH-06: the guard learns the attribute it is hit by (실탄 · 폭발 · 에너지); each further hit of the same
        // attribute takes less, down to `max` (88% less); another attribute starts the count again.
        const g=this.playerGuard.adaptive,kind=energyHits.has(args[3])?2:
          (attack?bossBlastKinds.has(attack.weapon?.kind):bossBlastStyles.has(args[3])||args[3]==='blast')?1:0;
        if(this.guardLearn?.attribute!==kind)this.guardLearn={attribute:kind,count:0};
        const share=Math.max(g.max,g.start-g.step*this.guardLearn.count);
        damage*=share;impact*=share;this.guardLearn.count++;
      }else if(this.guardUntil>this.time&&this.playerGuard?.energyDamage!=null){
        if(energyHits.has(args[3]))damage*=this.playerGuard.energyDamage;
      }else if(this.guardUntil>this.time){
        const g=this.playerGuard,source=args[4];
        const dx=(source?.x??v.x)-v.x,dz=(source?.z??v.z)-v.z;
        const forward=dx*Math.sin(v.yaw)-dz*Math.cos(v.yaw);
        if(!g||forward>0&&forward>=Math.hypot(dx,dz)*g.frontCos){
          const guard=this.guardUntil-this.time>(g?g.seconds-g.initial:.60)?g?.initialDamage??.22:g?.damage??.55;
          damage*=guard;impact*=guard;
        }
      }
      if(['rapid','enemy','burst','rail','blast','missile','ring','nova','smash'].includes(args[3]))damage*=1-this.frame.stats.kineticMitigation;
      // S14-D · CR-12: the energy share of a balanced mitigation.
      if(this.frame.stats.energyMitigation&&energyHits.has(args[3]))damage*=1-this.frame.stats.energyMitigation;
      // S16-D · OS-DEF: −10% while an allied wingman is inside the resonance.
      damage*=metr.escortGuard(this);
      // S9-D · CR-08 (S-2 b): a boss's blast attacks (fuse rounds, mortars, bazooka and missile casts) do 15% less.
      if(this.frame.stats.explosiveMitigation&&(attack?bossBlastKinds.has(attack.weapon?.kind):shooter?.spec?.boss&&bossBlastStyles.has(args[3])))
        damage*=1-this.frame.stats.explosiveMitigation;
      if(this.pulseShield>0&&damage>0){
        const absorbed=Math.min(damage,this.pulseShield);
        this.pulseShield-=absorbed;impact*=(damage-absorbed)/damage;damage-=absorbed;
        if(damage===0)return;
      }
      const terminal=this.frame.assaultArmor?.terminalSeconds;
      if(terminal&&damage>0&&!this.zones.has('terminal-armor-spent')&&v.hp>0){
        const scale=(1-this.frame.armorReduction/100)*(v.stagger>0?(args[2]??1.52):1);
        if(Math.round(damage*scale)>=v.hp-1){
          damage=(v.hp-1)/scale;
          this.terminalUntil=this.time+terminal;
          this.zones.add('terminal-armor-spent');
          this.emit('assaultArmor',{pos:center(v),terminal:true});
        }
      }
    }
    if(v.spec?.directMultiplier)args[2]=v.spec.directMultiplier;
    // S18/19-D · OS-OVL: the pilot's ACS direct-hit multiplier ×1.15 (on the target's own multiplier when it has one).
    // OS-CRIT: a hit on a staggered boss takes +20% (the exposed giant core: giant-parts giantDamage).
    if(args[0]==='player'&&v!==this.actor&&v.stagger>0){
      if(this.frame.directBonus)args[2]=(args[2]??1.52)*this.frame.directBonus;
      if(this.frame.critBonus&&v.spec?.boss)damage*=this.frame.critBonus;
    }
    const before=v.hp,stagger=v.stagger;
    const result=super.hit(v,damage,impact,...args);
    if(v===this.actor&&v.hp<before){
      recordLoss(this,before-v.hp,shooter,args[3],stagger>0,args[4]);
      const read=args[5]?.bossAttack?.readAction;
      if(read&&args[6]==='doseon-prime'){
        const tape=this.lossTape;
        if(tape)tape.forecast={type:read,at:this.time,loss:before-v.hp};
      }
    }
    if(args[5]?.bossAttack&&v===this.actor){
      const attack=args[5].bossAttack;
      attack.received=(attack.received??0)+before-v.hp;
      if(stagger>0)v.arsenalStagger.received+=before-v.hp;
      if(before>v.hp&&['laser','proximity','barrage'].includes(attack.weapon?.kind)){
        const damage=this.arsenalDamage??={},kind=attack.weapon.kind;
        damage[kind]=(damage[kind]??0)+before-v.hp;
        this.stage.mission.arsenalHit?.(this,attack);
      }
    }
    this.stage.mission.afterHit?.(this,v,before,{by:args[0],pos:args[1],action:args[3],source:args[4],part,staggerBefore:stagger});
    // S16-D · EMP-01: a damaging hit jams a METR craft.
    if(part?.jam&&args[0]==='player'&&v!==this.actor)metr.noteJam(this,v,part,before);
    // S13-D · SHU-01: a hit that does damage gives EN back (up to the generator's capacity; never while depleted).
    if(part?.enOnHit&&args[0]==='player'&&v!==this.actor&&v.hp<before&&!this.actor.enDepleted)
      this.actor.en=Math.min(this.actor.maxEn,this.actor.en+part.enOnHit);
    if(v.spec?.boss&&args[0]==='player'&&v.hp<before){
      readBossPhase(this,v);
      if(!stagger&&v.stagger>0)openBoss(this,v,'acs',v.stagger);
    }
    return result;
  }
  trace(a,b,bodies,pad,owner){
    if(owner==='player'){
      const t=this.stage.mission.projectileBlock?.(this,a,b);
      if(t!=null&&t<1){
        const hit=super.trace(a,at(a,b,t),bodies,pad,owner);
        return {...hit,contact:true};
      }
    }
    return super.trace(a,b,bodies,pad,owner);
  }
  projectileTargets(projectile){
    if(projectile.guardTarget&&projectile.owner==='enemy'){
      const guard=this.units.find(u=>u.id===projectile.guardTarget&&u.hp>0&&!u.departed);
      return guard?[this.actor,guard]:[this.actor];
    }
    const target=projectile.abyssTarget;
    if(target)return target.hp>0&&!target.departed&&!target.departing?[target]:[];
    // S10-A: the pilot's rounds pass through allied wingmen (only chapters with stage.wingmen field them).
    if(projectile.owner==='player'&&this.stage.wingmen)return super.projectileTargets(projectile).filter(u=>u.faction!=='ally');
    return super.projectileTargets(projectile);
  }
  shot(owner,from,d,speed,damage,impact,range,style,target,slot,spread=0,w=null){
    const scatter=w?.fuseRadius||w?.kind==='barrage'?0:this.firingUnit?.aim?.volley?.pellets;
    if(owner==='enemy'&&scatter){
      for(let n=1;n<scatter;n++)super.shot(owner,from,d,speed,damage,impact,range,style,target,slot,(n%2?1:-1)*Math.ceil(n/2)*.045,w).ownerId=this.firingUnit.id;
    }
    if(owner==='player'&&w?.part?.pellets){
      // Scatter guns and the BZ-08 pellet blast share the golden-angle cone (BZ-08 uses its own spread).
      let last;for(let i=0;i<w.part.pellets;i++){
        const a=i*2.39996,r=(w.part.kind==='blast'?w.part.spread:.052)*Math.sqrt(i/(w.part.pellets-1)),x=Math.cos(a)*r;
        last=super.shot(owner,from,unit(d.x+x*Math.cos(this.view.yaw),d.y+Math.sin(a)*r,d.z+x*Math.sin(this.view.yaw)),speed,damage,impact,range,style,null,slot,0,w);
      }return last;
    }
    if(owner==='player'&&w?.part?.kind==='dualGrenade'){
      this.tube??=0;
      const n=((this.tube++%w.projectiles)-(w.projectiles-1)/2)*.22;
      from={x:from.x+Math.cos(this.view.yaw)*n,y:from.y,z:from.z+Math.sin(this.view.yaw)*n};
    }
    if(owner==='player'&&target&&w?.part?.turnRate){
      const point=center(this.units.find(u=>u.id===target));
      d=unit(point.x-from.x,point.y-from.y,point.z-from.z);
    }
    // MISSILE-2: a vertical launch leaves (nearly) straight up, leaning a little toward where it will go.
    const launch=w?.part?launchMode(w.part,owner==='player'?slot:null):null;
    const sight=d;
    if(launch==='vertical'){
      const flat=Math.hypot(d.x,d.z)||1;
      // S10-D: MSL-12 (`crossLean`) tips each climb alternately to the left and right of the line to the target,
      // so the salvo turns over from both sides.
      const side=w.part.crossLean?(this.crossSide=-(this.crossSide??-1))*w.part.crossLean:0;
      d=unit(d.x/flat*verticalLaunch.lean-d.z/flat*side,1,d.z/flat*verticalLaunch.lean+d.x/flat*side);
    }
    const shot=super.shot(owner,from,d,speed,damage,impact,range,style,target,slot,spread,w);
    if(launch==='vertical')this.beginVerticalLaunch(shot,from,sight);
    if(w?.part?.kind==='plasma')shot.plasma=this.mounts[slot].charged;
    return shot;
  }
  // MISSILE-2 · VLS. Climb `verticalLaunch.rise` above the launch point, then turn over within `verticalLaunch.turn`
  // onto the line to the target (or, without one, to a point down the launch sight line) and hand over to the
  // weapon's own guidance, which is not touched: during the climb and turn the homing is held (player rounds) or the
  // target is set aside (enemy rounds, steered by the boss code), and given back unchanged at the end of the turn.
  beginVerticalLaunch(p,from,sight){
    const reach=Math.min(p.speed*p.life,150);
    p.vls={phase:'climb',top:from.y+verticalLaunch.rise,turn:0,from:null,
      point:{x:from.x+sight.x*reach,y:from.y+sight.y*reach,z:from.z+sight.z*reach}};
    if(p.guidance){p.vls.ignition=p.guidance.ignition;p.guidance.ignition=Infinity;}
    if(p.owner!=='player'&&p.target!=null){p.vls.target=p.target;p.target=null;}
  }
  steerVerticalLaunch(p,dt){
    const v=p.vls;
    if(v.phase==='climb'){
      if(p.y<v.top)return;
      v.phase='turn';v.from=unit(p.vx,p.vy,p.vz);
    }
    const id=v.target??p.target;
    const body=id==null?null:id===this.actor.id?this.actor:this.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
    const aim=body?center(body):v.point,to=unit(aim.x-p.x,aim.y-p.y,aim.z-p.z);
    v.turn+=dt;
    const t=Math.min(1,v.turn/verticalLaunch.turn),e=t*t*(3-2*t);
    const cos=Math.max(-1,Math.min(1,v.from.x*to.x+v.from.y*to.y+v.from.z*to.z)),angle=Math.acos(cos);
    let d;
    if(angle<1e-4)d=to;
    else{const s=Math.sin(angle),a=Math.sin((1-e)*angle)/s,b=Math.sin(e*angle)/s;
      d=unit(v.from.x*a+to.x*b,v.from.y*a+to.y*b,v.from.z*a+to.z*b);}
    p.vx=d.x*p.speed;p.vy=d.y*p.speed;p.vz=d.z*p.speed;
    if(t<1)return;
    if(p.guidance)p.guidance.ignition=Math.min(v.ignition??0,p.age);
    if(v.target!=null)p.target=v.target;
    p.vls=null;
  }
  detonate(p,hit){
    super.detonate(p,hit);
    const field=p.plasma?{duration:3,damage:55,impact:20}:p.weapon?.part?.plasmaField;
    if(field)(this.plasmaFields??=[]).push({...field,radius:p.weapon.blastRadius,pos:hit.pos,next:this.time+.5,end:this.time+field.duration,slot:p.slot});
    // S16-D · FLK-04: the drones inside a flak burst are destroyed.
    if(p.owner==='player'&&p.weapon?.part?.flak)metr.flakSweep(this,p,hit.pos);
  }
  flyShots(dt){
    if(this.plasmaFields?.length){
      this.plasmaFields=this.plasmaFields.filter(f=>f.end>=this.time);
      for(const f of this.plasmaFields)if(this.time>=f.next){
        f.next+=.5;
        this.emit('blast',{pos:f.pos,radius:f.radius,size:2.5,owner:'player'});
        for(const u of this.units)if(u.hp>0&&distance(center(u),f.pos)<=f.radius+u.radius&&wallEntry(f.pos,center(u),this.stage)===Infinity)
          this.hit(u,f.damage*this.frame.stats.attack*this.frame.stats.energyDamage,f.impact,'player',center(u),1,'plasma',f.pos,{slot:f.slot});
      }
    }
    for(const p of this.projectiles)if(p.vls)this.steerVerticalLaunch(p,Math.min(dt,p.life));
    // S16-D · FLK-04: proximity fuses burst before the rounds move.
    metr.flakFuses(this,dt);
    if(this.playerFamiliars)this.playerFamiliars.length=0;
    // S20-D · FM-03: the ramming pods fly and burst before the rounds move.
    tier20.advanceRams(this,dt);
    for(const [slot,m] of this.mounts.entries()){
      if(m.familiarUntil>this.time){
        const w=this.frame.weapons[slot],a=this.actor,poses=familiarPositions(a,this.time,slot,w.part.count===6?16:10,w.part.count);
        if(w.id==='fm-02')for(const [cell,pose] of poses.entries())Object.assign(pose,{baoSlot:slot,cell});
        (this.playerFamiliars??=[]).push(...poses);
        if(m.familiarShot<=this.time){
          if(this.target)familiarBurst(this,poses,[this.target],w,this.target,slot);
          m.familiarShot=this.time+.64;
        }
      }
      if(!(m.orbitUntil>this.time&&m.nextShot<=this.time))continue;
      const w=this.frame.weapons[slot],a=this.actor;
      const t=this.target;
      if(!t||distance(center(t),center(a))>=w.range||!this.visible(a,t))continue;m.nextShot=this.time+.4;
      const p={x:a.x+2*Math.cos(this.time*3),y:a.y+a.center+2,z:a.z+2*Math.sin(this.time*3)},end=center(t);
      if(distance(p,end)<=w.range)this.shot('player',p,unit(end.x-p.x,end.y-p.y,end.z-p.z),w.velocity,w.damage,w.impact,w.range,'rapid',t.id,slot,0,w);
    }
    super.flyShots(dt);
  }
}
