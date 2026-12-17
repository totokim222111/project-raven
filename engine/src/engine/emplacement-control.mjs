import {emplacementRules as rules,emplacements} from '../content/emplacements.mjs';
import {advanceAnnouncement,announceShot,endAnnouncement} from './announced-shots.mjs';
import {ballisticPlan,fireEnemyProjectile,leadPoint,linearIntercept} from './enemy-projectiles.mjs';
import {availableEmplacementBudget,emplacementResting,finishFixedVolley,hasRayAim,volleyDps} from './emplacement-budget.mjs';
import {conditionMet} from './scenario.mjs';
import {bearing,center,clamp,distance,horizontal,terrainHeight,unit,wallEntry,wrap} from './space.mjs';

export {emplacementDpsCap,emplacementResting} from './emplacement-budget.mjs';
const epsilon=1e-8;
const bearingTolerance=.8*Math.PI/180;
const pointVelocity=a=>a.travelVelocity??{x:a.vx,y:a.vy,z:a.vz};
const idOf=u=>'emplacement:'+u.id;
// GLB sockets at LOD0. The shared muzzle is the center of each model's muzzle array.
const modelMuzzles={TA:{height:1.63,pivot:.45,length:1.58},TB:{height:2.16,pivot:0,length:.86},
  TC:{height:2.04,pivot:.30,length:3.95}};

export function emplacementVolley(run,u){
  const s=u.spec,v=s.alternate&&u.emplacement.ammo==='heavy'?s.alternate:s.volley;
  return {...v,damage:v.damage*(run.stage.minorFirepower??1)};
}

export function initEmplacement(run,u){
  const {deployment:d}=u.emplacement;
  if(u.spec.emplacementKind){
    Object.assign(u.emplacement,{baseYaw:0,budgetUntil:0,budgetDps:0,aim:null});
    return;
  }
  u.yaw=d.yaw??0;
  u.emplacement={...u.emplacement,baseYaw:u.yaw,pitch:0,anchor:{x:u.x,y:u.y,z:u.z},
    awakeSince:null,lostSightAt:null,coverOpen:d.cover?Number(matches(run,u,d.cover.openWhen,false)):1,
    budgetUntil:0,budgetDps:0,readyAt:0,active:false};
}

function matches(run,u,condition,fallback=true){
  if(condition==null)return fallback;
  if(typeof condition==='function')return Boolean(condition(run,u));
  if(condition.phase!=null){
    const phase=run.units.find(v=>v.id===condition.boss)?.bossPhase??run.stage.mission?.phase?.(run)??0;
    return phase>=condition.phase;
  }
  return conditionMet(condition,run);
}

function direction(yaw,pitch){return {x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};}

export function emplacementMuzzle(u){
  if(u.spec.emplacementKind)return center(u);
  const {pitch,deployment}=u.emplacement,offset=deployment.muzzle??modelMuzzles[u.spec.model],d=direction(u.yaw,pitch);
  const pivot=offset.pivot??0;
  return {x:u.x+Math.sin(u.yaw)*pivot+d.x*offset.length,y:u.y+offset.height+d.y*offset.length,
    z:u.z-Math.cos(u.yaw)*pivot+d.z*offset.length};
}

function angles(u,target){
  const p=center(u);
  return {yaw:wrap(bearing(p,target)-u.emplacement.baseYaw),pitch:Math.atan2(target.y-p.y,horizontal(p,target))};
}

function inArc(s,{yaw,pitch}){
  return Math.abs(yaw)<=s.yawLimit+epsilon&&pitch>=rules.pitchMin-epsilon&&pitch<=rules.pitchMax+epsilon;
}

function cancel(run,u){
  const e=u.emplacement;
  if(e.aim&&!e.aim.fired)e.budgetUntil=0;
  e.aim=null;
  endAnnouncement(run,idOf(u));
}

export function destroyEmplacement(run,u){
  if(u.spec.emplacementKind){finishFixedVolley(run,u);return;}
  cancel(run,u);
  if(u.emplacement.deployment.optionalReward!=null){
    run.emit('emplacementBonus',{id:u.id,kind:u.type,reward:u.emplacement.deployment.optionalReward,pos:center(u)});
  }
}

export function emplacementArmor(u,source){
  if(u.emplacement.coverOpen<1)return 0;
  if(!source)return 1;
  const middle=center(u),dx=source.x-middle.x,dz=source.z-middle.z,flat=Math.hypot(dx,dz);
  const base=u.emplacement.baseYaw,forward=dx*Math.sin(base)-dz*Math.cos(base);
  return source.y-middle.y>flat*rules.upperSlope||flat>epsilon&&forward<=flat*rules.rearCos?rules.weakMultiplier:1;
}

function prepare(run,u,dt,rest){
  const e=u.emplacement,s=u.spec,d=e.deployment,a=run.actor;
  const socket=d.socket??u.trainSocket,pose=socket?run.stage.mission?.emplacementSocket?.(run,socket,u):e.anchor;
  if(pose){u.x=pose.x;u.y=pose.y;u.z=pose.z;e.baseYaw=pose.yaw??d.yaw??0;}
  u.vx=u.vy=u.vz=0;
  const coverTarget=matches(run,u,d.cover?.openWhen,!d.cover)?1:0;
  const wasOpen=e.coverOpen===1;
  const opening=d.cover?.seconds??0;
  e.coverOpen=opening>0?clamp(e.coverOpen+Math.sign(coverTarget-e.coverOpen)*dt/opening,0,1):coverTarget;
  if(!wasOpen&&e.coverOpen>=1-epsilon)e.coverOpen=1;
  const target=center(a),origin=center(u),range=distance(origin,target),look=angles(u,target);
  const weapons=emplacementVolley(run,u);
  e.active=Boolean(pose&&coverTarget===1&&e.coverOpen===1&&!rest&&matches(run,u,d.activeWhen));
  if(!e.active||range>s.range*rules.wakeRange){
    e.awakeSince=e.lostSightAt=null;cancel(run,u);return null;
  }
  const sight=run.visible(u,a);
  if(sight){e.lostSightAt=null;e.awakeSince??=run.time;}
  else if(e.awakeSince!=null){
    e.lostSightAt??=run.time-dt;
    if(run.time-e.lostSightAt>=rules.sightGrace-epsilon){e.awakeSince=e.lostSightAt=null;cancel(run,u);}
  }
  if(e.awakeSince==null)return null;
  const desired=e.aim?.locked?angles(u,e.aim.point):look;
  if(!sight&&e.aim){
    e.aim.next+=dt;
    e.aim.paused=(e.aim.paused??0)+dt;
    const tell=run.shotAnnouncements?.get(e.aim.announcementId);
    if(tell){tell.fire+=dt;if(tell.lockAt!=null&&!tell.locked)tell.lockAt+=dt;}
    return null;
  }
  const yaw=wrap(u.yaw-e.baseYaw),turn=s.turnRate*dt;
  const withinRotation=clamp(desired.yaw,-s.yawLimit,s.yawLimit);
  const delta=s.yawLimit>=Math.PI?wrap(withinRotation-yaw):withinRotation-yaw;
  u.yaw=wrap(e.baseYaw+yaw+clamp(delta,-turn,turn));
  e.pitch+=clamp(clamp(desired.pitch,rules.pitchMin,rules.pitchMax)-e.pitch,-turn,turn);
  const minRange=d.introRange&&e.firstFiredAt==null?(s.minRange+s.range)/2:s.minRange;
  if(!inArc(s,look)||range<minRange||range>s.range||u.stagger>0||u.recoil>0||u.contactPause>0||
     weapons.weapon?.blindRange>horizontal(origin,target)){
    cancel(run,u);return null;
  }
  if(!sight||run.time+epsilon<e.awakeSince+rules.wakeSeconds)return null;
  const aligned=Math.abs(wrap(u.yaw-e.baseYaw-look.yaw))<=bearingTolerance&&Math.abs(e.pitch-look.pitch)<=bearingTolerance;
  if(!e.aim&&(!aligned||run.time+epsilon<e.readyAt))return null;
  return {u,target,volley:weapons};
}

function shotPlan(run,u,target,v,origin){
  const velocity=pointVelocity(run.actor);
  if(v.weapon?.ballistic)return ballisticPlan(run,origin,target,velocity,v);
  const time=v.ray?v.lockSeconds:linearIntercept(origin,target,velocity,v.speed);
  return time==null?null:{point:leadPoint(target,velocity,time)};
}

function launch(run,u,v,origin,plan,aim){
  const attack={kind:v.kind??v.weapon.kind,started:aim.started,launch:run.time,
    told:Boolean(aim.announcementId),warningAt:aim.announcementId?aim.started:null};
  const {point}=plan,d=plan.direction??unit(point.x-origin.x,point.y-origin.y,point.z-origin.z);
  if(v.ray){
    const end=leadPoint(origin,d,v.reach),hit=run.trace(origin,end,[run.actor],.62,'enemy');
    if(hit.body)run.hit(hit.body,v.damage,v.impact,'enemy',hit.pos,1,'beam',origin,{emplacementAttack:attack},u.id);
    run.emit('enemyRay',{pos:origin,end:hit.pos,diameter:1.24});
  }else{
    const shot=fireEnemyProjectile(run,u,origin,point,v,run.actor,plan.direction?plan:null);
    shot.emplacementAttack=attack;
    if(v.weapon.warningFromLaunch)attack.warningAt=run.time;
    if(v.weapon.ignitedSpeed)shot.life=v.weapon.ignition+(v.reach-v.speed*v.weapon.ignition)/v.weapon.ignitedSpeed;
    if(v.weapon.kind==='proximity')run.emit('fuseWarning',{id:u.id,pos:origin,projectileId:shot.id});
  }
  run.emit('enemyFire',{id:u.id,pos:origin,dir:d,action:v.ray?'beam':'rapid',emplacement:u.type});
}

function updateShot(run,{u,target,volley:v},lock){
  const aim=u.emplacement.aim,origin=emplacementMuzzle(u),announcement=run.shotAnnouncements?.get(aim.announcementId);
  const elapsed=run.time-aim.started-(aim.paused??0);
  if(!aim.locked&&v.ray){
    aim.point=leadPoint(target,pointVelocity(run.actor),Math.max(v.lockSeconds,v.windup-elapsed));
    if(elapsed+epsilon>=v.windup-v.lockSeconds){
      if(lock.owner&&lock.owner!==u||!inArc(u.spec,angles(u,aim.point))){cancel(run,u);return;}
      lock.owner=u;
      aim.locked=true;
    }
  }
  if(announcement){
    announcement.origin=origin;announcement.target=aim.point;
    advanceAnnouncement(run,announcement);
  }
  if(run.time+epsilon<aim.next)return;
  const plan=aim.locked?{point:aim.point}:shotPlan(run,u,target,v,origin);
  if(!plan||!inArc(u.spec,angles(u,plan.point))||wallEntry(origin,plan.point,run.stage)!==Infinity){cancel(run,u);return;}
  launch(run,u,v,origin,plan,aim);aim.fired=true;
  u.emplacement.firstFiredAt??=run.time;
  u.emplacement.readyAt=run.time+u.spec.cycle;
  if(--aim.rounds>0){aim.next=run.time+v.interval;return;}
  u.emplacement.readyAt=u.emplacement.budgetUntil=run.time+u.spec.cycle;
  cancel(run,u);
}

function startShot(run,entry,lock){
  const {u,target,volley:v}=entry,origin=emplacementMuzzle(u);
  const plan=shotPlan(run,u,target,v,origin);
  if(!plan||!inArc(u.spec,angles(u,plan.point))||wallEntry(origin,plan.point,run.stage)!==Infinity)return false;
  const aim=u.emplacement.aim={point:plan.point,started:run.time,next:run.time+v.windup,rounds:v.count,locked:false,ray:Boolean(v.ray)};
  u.emplacement.lastStartedAt=run.time;
  u.emplacement.budgetUntil=aim.next+(v.count-1)*v.interval+u.spec.cycle;
  u.emplacement.budgetDps=volleyDps(u,v);
  if(v.windup>0){
    aim.announcementId=idOf(u);
    announceShot(run,aim.announcementId,{sourceId:u.id,kind:v.kind,origin,damage:v.damage,target:plan.point,
      fire:aim.next,lockAt:v.ray?aim.next-v.lockSeconds:null,directionWarning:true,sound:true});
  }
  if(v.windup===0)updateShot(run,entry,lock);
  return true;
}

export function advanceEmplacements(run,dt,rest=emplacementResting(run)){
  const units=run.units.filter(u=>u.emplacement&&!u.spec.emplacementKind&&u.hp>0&&!u.departed);
  if(!units.length)return;
  const ready=units.map(u=>prepare(run,u,dt,rest)).filter(Boolean);
  const lock={owner:units.find(u=>u.emplacement.aim?.locked)};
  for(const e of ready)if(e.u.emplacement.aim){e.continuing=true;updateShot(run,e,lock);}
  const groupState=run.emplacementGroupSlots??=new Map();
  const candidates=ready.filter(e=>!e.continuing)
    .sort((a,b)=>(a.u.emplacement.lastStartedAt??-1)-(b.u.emplacement.lastStartedAt??-1));
  function start(entries){
    const cost=entries.reduce((sum,{u,volley})=>sum+volleyDps(u,volley),0);
    if(cost>availableEmplacementBudget(run)+epsilon)return false;
    let started=false;
    for(const e of entries){
      if(e.volley.ray&&run.units.some(hasRayAim))continue;
      if(startShot(run,e,lock))started=true;
    }
    return started;
  }
  for(const [id,g] of Object.entries(run.stage.emplacementGroups??{})){
    if(!g.order.length||g.interval<=0)continue;
    if(!groupState.has(id))groupState.set(id,{index:0,next:g.start??0});
    const slot=groupState.get(id);
    if(run.time+epsilon<slot.next)continue;
    const members=candidates.filter(({u})=>u.emplacement.deployment.group?.id===id&&
      u.emplacement.deployment.group.team===g.order[slot.index]);
    if((members.length&&start(members))||run.time+epsilon>=slot.next+g.interval){
      slot.index=(slot.index+1)%g.order.length;
      slot.next=run.time+g.interval;
    }
  }
  for(const e of candidates)if(!e.u.emplacement.deployment.group)start([e]);
}

export function emplacementStates(run){
  return run.units.filter(u=>u.emplacement).map(u=>{
    const {baseYaw,pitch,awakeSince,coverOpen,aim}=u.emplacement,kind=u.spec.emplacementKind??u.type;
    const s=emplacements[kind],destroyed=u.hp<=0;
    const active=run.status==='active'&&!run.combatComplete&&!destroyed&&!u.departed;
    if(u.spec.emplacementKind){
      const look=angles(u,aim?.point??center(run.actor));
      return {id:u.id,kind,position:{x:u.x,y:u.y,z:u.z},baseYaw,yaw:u.yaw,
        pitch:clamp(look.pitch,rules.pitchMin,rules.pitchMax),awake:active&&!emplacementResting(run)&&
          (Boolean(aim)||distance(center(u),center(run.actor))<=u.spec.volley.reach),
        aiming:active&&Boolean(aim),coverOpen:1,destroyed,muzzle:emplacementMuzzle(u),
        modelId:u.spec.turretModel??u.spec.model,yawRange:[-Math.PI,Math.PI],pitchRange:[-Math.PI/2,Math.PI/2],
        lodHint:{max:1,distances:[160]}};
    }
    return {id:u.id,kind,position:{x:u.x,y:u.y,z:u.z},baseYaw,yaw:u.yaw,pitch,awake:active&&awakeSince!=null,
      aiming:active&&Boolean(aim),coverOpen,destroyed,muzzle:emplacementMuzzle(u),modelId:s.model,
      yawRange:[-s.yawLimit,s.yawLimit],pitchRange:[rules.pitchMin,rules.pitchMax],
      lodHint:s.model==='TC'&&u.type==='ER'?{max:2,distances:[160,420]}:{max:1,distances:[160]}};
  });
}

export function emplacementKills(run,ids=null){
  const waves=[...run.stage.waves,...run.stage.emplacementDeployments??[]];
  const dead=new Set([...run.priorDefeats??[]].filter(id=>waves.some(w=>w.units.some(u=>u.id===id&&emplacements[u.type]))));
  for(const u of run.units)if(u.emplacement&&!u.spec.emplacementKind&&u.hp<=0)dead.add(u.id);
  return ids?ids.filter(id=>dead.has(id)).length:dead.size;
}

export function emplacementImpactPredictions(run){
  return run.projectiles.filter(p=>p.impactPrediction).map(p=>({id:p.id,...p.impactPrediction,remaining:p.life}));
}

export function projectileDisplayHints(p){
  const w=p.weapon;
  return {trail:w?.trail??null,tracer:Boolean(w?.tracer),minAngularDegrees:w?.minAngularDegrees??null};
}
