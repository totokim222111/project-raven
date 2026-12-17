import {quotaReached} from './campaign-events.mjs';
import {bearing,freshTravel,center} from './space.mjs';
import {makeFlightPlan} from './enemy-flight.mjs';

// Conditions are composable. Unit IDs address individual actors and wave IDs address groups.
export function conditionMet(rule,run){
  if(rule.story)return !!run.story?.flags[rule.story];
  if(rule.quota)return quotaReached(run,rule.quota);
  if(rule.all)return rule.all.every(r=>conditionMet(r,run));
  if(rule.any)return rule.any.some(r=>conditionMet(r,run));
  if(rule.start)return true;
  if(rule.after)return run.waves.has(rule.after);
  if(rule.cleared)return run.waves.has(rule.cleared)&&run.units.filter(u=>u.waveId===rule.cleared).every(u=>u.hp<=0);
  if(rule.secured)return conditionMet({cleared:rule.secured},run)&&(!run.stage.waves.find(w=>w.id===rule.secured)?.task||run.completedTasks.has(rule.secured));
  if(rule.taskComplete)return run.completedTasks.has(rule.taskComplete);
  if(rule.allTasksComplete)return run.stage.waves.every(w=>!w.task||run.completedTasks.has(w.id));
  if(rule.defeated)return run.priorDefeats?.has(rule.defeated)||run.units.some(u=>u.id===rule.defeated&&u.hp<=0);
  if(rule.reinforcementsDefeated)return !run.units.some(u=>u.supportWave&&u.hp>0);
  if(rule.zone)return run.zones.has(rule.zone);
  if(rule.kills!==undefined)return run.kills>=rule.kills;
  if(rule.seconds!==undefined)return run.time>=rule.seconds;
  if(rule.engagedSeconds!==undefined)return run.engaged>=rule.engagedSeconds;
  if(rule.allWavesCleared)return run.waves.size===run.stage.waves.length&&run.units.every(u=>u.patrol||u.hp<=0)&&run.stage.waves.every(w=>!w.task||run.completedTasks.has(w.id));
  throw new Error('Unknown scenario condition '+JSON.stringify(rule));
}
export function dispatchReinforcements(run){
  for(const order of run.stage.reinforcements||[]){
    if(!conditionMet(order.when,run))continue;
    const unit=run.units.find(u=>u.id===order.unit);
    if(!unit||unit.hp<=0||unit.supportWave)continue;
    // A surviving pilot changes station with its existing hull, stagger and bounty.
    Object.assign(unit,{x:order.x,y:order.height,z:order.z,...freshTravel(order.x,order.height,order.z),vx:0,vy:0,vz:0,station:null,guardAlert:true,
      supportWave:order.wave,aim:null,pattern:null,bossMotion:null,openAfter:0,recovery:2.5,cool:2.5});
    unit.yaw=bearing(unit,run.actor);
    unit.flight=makeFlightPlan(unit);
    const pos=center(unit);
    run.emit('reinforcement',{id:unit.id,name:unit.spec.name,pos});
    run.emit('enemyBoost',{id:unit.id,pos,dx:0,dz:-1,heavy:true});
    if(order.radio)run.radio(order.radio);
  }
}
export function visitZones(run,dt){
  for(const zone of run.stage.zones||[]){
    if(run.zones.has(zone.id)||zone.after&&!run.waves.has(zone.after)||zone.requires&&!conditionMet(zone.requires,run))continue;
    const inside=Math.hypot(zone.x-run.actor.x,zone.z-run.actor.z)<zone.radius && run.actor.y<(zone.maxAltitude??14);
    if(!inside){if(zone.continuous!==false)run.zoneTimes.set(zone.id,0);continue;}
    const elapsed=(run.zoneTimes.get(zone.id)||0)+dt;run.zoneTimes.set(zone.id,elapsed);
    if(elapsed<(zone.holdSeconds||0))continue;
    run.zones.add(zone.id);run.radio(zone.radio);run.emit('zone',{id:zone.id,name:zone.name,reward:zone.reward??0,pos:{...zone,y:2}});
  }
}
