import {boxEntry,horizontal} from './space.mjs';

const plans=new WeakMap();
function catalogue(stage){
  if(!plans.has(stage)){
    const flights=new Map(stage.patrols.map(p=>[p.id,p]));
    plans.set(stage,stage.encounters.map(e=>({...e,x:e.at[0],z:e.at[1],companies:e.squads.map(id=>flights.get(id))})));
  }
  return plans.get(stage);
}

function arenaBoss(run,front){
  const target=run.stage.waves.find(w=>w.id===front.leg)?.allUnits?.[0];
  return target&&run.units.find(u=>u.id===target.id&&u.hp>0&&!u.departed&&!u.barrier);
}

// A winter interception uses the approaching ridge even when the tug holds a different
// shelter. Leave pilots time to see a whole wave crossing into range from one bearing.
function winterPosition(run,front,spec){
  const a=run.actor,dx=front.x-a.x,dz=front.z-a.z,len=Math.hypot(dx,dz);
  if(len<166)return spec;
  const angle=Math.atan2(dx,dz),limits=run.stage.limits;
  for(const turn of [0,.55,-.55,1.1,-1.1,2.1,-2.1,Math.PI]){
    const x=a.x+Math.sin(angle+turn)*131+(spec.x-front.x)*.72;
    const z=a.z+Math.cos(angle+turn)*131+(spec.z-front.z)*.72;
    if(Math.abs(x)>limits.x-7||Math.abs(z)>limits.z-7)continue;
    for(const rise of [0,14,32,52]){
      const y=Math.min(limits.ceiling-5,Math.max(8,a.y+8,spec.altitude)+rise);
      const pos={x,y,z};
      if(run.stage.blocks.every(b=>boxEntry(pos,pos,b,3.6)===Infinity))return {...spec,x,z,altitude:y};
    }
  }
  return spec;
}

function deploy(run,front){
  const s=run.story,existing=new Set(run.units.map(u=>u.id)),before=run.units.length;
  for(const squad of front.companies){
    const units=squad.units.filter(u=>!existing.has(u.id));
    if(units.length)run.spawnFlight({...squad,units:front.seconds==null?units:units.map(u=>winterPosition(run,front,u))},squad);
    s.dispatched[squad.id]=true;
  }
  const fighters=run.units.filter(u=>u.formation===front.id&&u.hp>0&&!u.departed);
  if(!fighters.length){(s.finishedFronts??={})[front.id]=true;return;}
  const x=front.seconds==null?front.x:fighters.reduce((sum,u)=>sum+u.x,0)/fighters.length;
  const z=front.seconds==null?front.z:fighters.reduce((sum,u)=>sum+u.z,0)/fighters.length;
  s.front={id:front.id,x,z,release:front.release,started:run.time};
  if(run.units.length===before)return;
  // Only one detachment calls the approach, even when the whole formation sees the pilot.
  const contact=fighters.reduce((a,b)=>horizontal(a,run.actor)<horizontal(b,run.actor)?a:b);
  run.patrolAlerts.add(front.id);
  for(const u of fighters){
    u.patrolAlert=true;if(u.spec.fieldBoss)u.guardAlert=true;
    u.cool=Math.max(u.cool,1.3+(u.formationSlot%5)*.34);
    u.recovery=Math.max(u.recovery,1.8+(u.formationSlot%5)*.58);
  }
  run.emit('formationStart',{id:front.id,count:fighters.length});
  if(front.shape!=='escort')run.emit('patrolContact',{id:contact.patrol.id,name:contact.patrol.name,pos:{x:contact.x,y:contact.y,z:contact.z}});
}

export function advanceFormations(run){
  if(!run.stage.encounters?.length||run.story.flags.harmless)return;
  const s=run.story,fronts=catalogue(run.stage);
  if(s.front){
    const active=s.front;
    const range=horizontal(run.actor,active);
    const survivors=run.units.some(u=>u.formation===active.id&&u.hp>0&&!u.departed);
    const winter=fronts.find(f=>f.id===active.id)?.seconds;
    const reliefDue=winter!=null&&run.time>=winter+27;
    const skirmish=range>active.release&&range<active.release+100&&run.units.some(u=>u.formation===active.id&&u.hp>0&&!u.departed&&
      u.patrolAlert&&(u.hurt>0||u.aim||run.targetId===u.id)&&horizontal(run.actor,u)<125);
    if(survivors&&!reliefDue&&(range<=active.release||skirmish))return;
    s.front=null;
    if(!survivors||reliefDue){
      (s.finishedFronts??={})[active.id]=true;
      if(!survivors)run.emit('formationClear',{id:active.id});
      else for(const u of run.units)if(u.formation===active.id&&u.hp>0){u.departed=true;u.aim=null;}
    }
  }
  for(const front of fronts){
    if(s.finishedFronts?.[front.id])continue;
    if(front.seconds!=null){
      if(s.dispatched[front.id]||run.time<front.seconds||run.time>=front.seconds+24)continue;
    }else{
      if(horizontal(run.actor,front)>front.radius)continue;
      if(front.shape==='escort'){if(!arenaBoss(run,front))continue;}
      else if(!s.dispatched[front.id]&&!front.branch&&front.leg!==(run.waypoint?.id??run.sector?.id))continue;
    }
    s.dispatched[front.id]=true;deploy(run,front);return;
  }
}

// All bodies move and can take hits. Only a few fire teams acquire a salvo at once.
// The others keep maneuvering. Stagger, death and the end of a burst free its firing lane.
export function volleySlot(run,u){
  if(!u.formation||!u.fireLanes)return true;
  if((u.nextVolleyProbe??0)>run.time)return false;
  u.nextVolleyProbe=run.time+.16+(u.formationSlot%5)*.031;
  const schedule=run.formationSalvos??=new Map();
  if((schedule.get(u.formation)??0)>run.time)return false;
  let firing=0;
  for(const v of run.units)if(v.formation===u.formation&&v.aim&&v.hp>0&&!v.departed&&!v.stagger&&++firing>=u.fireLanes)return false;
  schedule.set(u.formation,run.time+u.salvoSpacing);
  return true;
}
