import {resupplyMount} from './armament.mjs';
import {captureCheckpoint} from './checkpoints.mjs';
import {serviceAvailable} from './field-support.mjs';
import {bearing,clamp,distance,ease,flightCeiling,horizontal,moveBody,terrainHeight,wrap} from './space.mjs';
export {advanceGuide,guidePoint} from './flight-guides.mjs';

export function advanceFieldwork(run,dt){
  const chase=run.stage.chase;
  if(chase&&!run.zones.has('convoy-cut')&&!run.zones.has('convoy-delivered')){
    const courier=run.courier||run.units.find(u=>u.id===chase.unit);
    if(courier){
      run.courier=courier;
      if(courier.hp<=0){run.zones.add('convoy-cut');run.radio(run.waves.has(chase.dock)?'convoyCutLate':'convoyCut');}
      else if(!run.zones.has('convoy-away')){run.zones.add('convoy-away');run.radio('convoyEscape');}
    }
  }
  const wave=run.sector;
  if(!wave?.task||run.completedTasks.has(wave.id))return;
  if(!run.task){
    if((wave.task.requiredGuards||!run.stage.engagement?.optionalGuards)&&run.units.some(u=>u.waveId===wave.id&&u.hp>0))return;
    run.task=wave.task;
    run.emit('fieldReady',{id:wave.id,kind:run.task.kind,name:run.task.name,height:run.task.height,vertical:run.task.vertical,announced:wave.taskAnnounced===true});
  }
  if(wave.id===chase?.work&&run.zones.has('convoy-cut')&&run.task.seconds>run.task.cutSeconds){
    run.task={...run.task,seconds:run.task.cutSeconds};
  }
  const task=run.task;
  const a=run.actor;
  const inReach=(!task.trigger||run.scanWaveId===wave.id)&&horizontal(a,task)<=task.radius&&Math.abs(a.y-task.height)<=task.vertical;
  run.taskElapsed=inReach&&a.stagger<=0?run.taskElapsed+dt:0;
  if(run.taskElapsed+1e-7<task.seconds)return;
  run.completedTasks.add(wave.id);
  run.task=null;run.taskElapsed=0;
  if(task.supply&&!run.claimedServices.has('task/'+wave.id)){
    const receipt=supply(run,task.supply);
    run.claimedServices.add('task/'+wave.id);run.serviceReceipts.set('task/'+wave.id,receipt);
    run.emit('resupply',{id:wave.id,...receipt});
  }
  run.emit('fieldDone',{id:wave.id,kind:task.kind,name:task.name,text:task.done,pos:{x:task.x,y:task.height+2,z:task.z}});
  captureCheckpoint(run,'afterTask',wave.id);
}

// The runner is a normal, damageable body. Its plotted flight continues while the player fights.
export function flyCourier(run,u,dt){
  const chase=run.stage.chase;
  if(!chase||u.id!==chase.unit)return false;
  if(run.zones.has('convoy-delivered')){
    if(!u.courierDocked){
      const [x,z,y]=chase.path.at(-1);
      Object.assign(u,{x,y,z,vx:0,vy:0,vz:0,courierDocked:true});
      u.station={x,y,z,radius:85,trail:[]};u.guardAlert=false;u.patrolAlert=false;
    }
    return false;
  }
  if(u.stagger||u.recoil){u.vx=u.vy=u.vz=0;return true;}
  const index=u.courierIndex??0,[x,z,y]=chase.path[index],dx=x-u.x,dy=y-u.y,dz=z-u.z;
  const distance=Math.hypot(dx,dy,dz),speed=Math.min(chase.speed,distance/Math.max(dt,1e-6)),rate=speed/Math.max(distance,.001);
  u.vx=dx*rate;u.vy=dy*rate;u.vz=dz*rate;u.patrolAlert=false;
  u.yaw=wrap(u.yaw+wrap(bearing(u,{x,z})-u.yaw)*ease(5,dt));
  u.y=clamp(u.y+u.vy*dt,terrainHeight(u,run.stage),flightCeiling(u,run.stage));
  moveBody(u,u.vx,u.vz,dt,run.stage);
  if(Math.hypot(x-u.x,y-u.y,z-u.z)>2)return true;
  if(index+1<chase.path.length)u.courierIndex=index+1;
  else{run.zones.add('convoy-delivered');run.radio('convoyDelivered');}
  return true;
}

function supply(run,port){
  const a=run.actor,healed=Math.min(a.maxHp-a.hp,Math.round(a.maxHp*(port.repair??0)));
  const kits=Math.max(0,Math.min((run.frame.repairKits??2)-a.repair,port.kits??0));
  a.hp+=healed;a.repair+=kits;
  const amounts=run.frame.weapons.map((w,i)=>resupplyMount(w,run.mounts[i],
    i<2?Math.ceil((w.capacity??0)*(port.hands??0)):port.shoulders?Math.ceil((w.capacity??0)*port.shoulders):w.projectiles*(port.shoulderVolleys??0)));
  return {healed,amounts,...(kits&&{kits})};
}

// Docking uses the same physical volume and dwell for controller, touch and tracked VR hands.
export function advanceService(run,dt){
  if(!run.stage.services?.length)return;
  run.servicePrompt=false;
  const a=run.actor;
  const port=run.stage.services.find(s=>serviceAvailable(run,s)&&
    horizontal(a,s)<=s.radius&&Math.abs(a.y-(s.height??0))<=s.vertical);
  if(!port||a.stagger>0||a.hp<=0||port.dockSpeed!=null&&(a.ab||Math.hypot(a.vx,a.vy,a.vz)>port.dockSpeed)){run.nearService=null;run.serviceElapsed=0;run.serviceAccepted=false;return;}
  if(run.nearService!==port.id){run.nearService=port.id;run.serviceElapsed=0;run.serviceAccepted=false;}
  const needsRepair=port.repair>0&&a.hp<a.maxHp;
  const needsAmmo=run.frame.weapons.some((w,i)=>w.capacity!=null&&run.mounts[i].remaining<w.capacity&&(i<2?port.hands:port.shoulders||port.shoulderVolleys)>0);
  if(!port.checkpoint&&!needsRepair&&!needsAmmo&&!(port.kits&&a.repair<(run.frame.repairKits??2))){run.serviceElapsed=0;return;}
  if(port.manual&&!run.serviceAccepted){
    if(!run.interactPressed){run.servicePrompt=true;return;}
    run.serviceAccepted=true;
  }
  run.serviceElapsed+=dt;
  if(run.serviceElapsed+1e-7<port.seconds)return;
  completeService(run,port);
}

// The same transaction is shared by legacy ports and physical couplers.
// The caller is responsible for the latch animation and clearance check.
export function completeService(run,port){
  if(run.claimedServices.has(port.id)||run.actor.hp<=0)return null;
  const receipt=supply(run,port);
  run.claimedServices.add(port.id);run.serviceReceipts.set(port.id,receipt);
  run.nearService=null;run.serviceElapsed=0;
  run.emit('service',{id:port.id,name:port.name,pos:{x:port.x,y:port.height??0,z:port.z},...receipt});
  if(port.checkpoint)captureCheckpoint(run,'afterService',port.id);
  return receipt;
}

// Keep the return flight on ground and air the defender actually crossed, including passages below decks.
function rememberFlight(u){
  const home=u.station,trail=home.trail;
  if(distance(u,trail.at(-1)||home)<8)return;
  if(distance(u,home)<9){trail.length=0;return;}
  const previous=trail.findIndex(p=>distance(u,p)<8);
  if(previous>=0){trail.length=previous+1;return;}
  if(trail.length===120)trail.splice(1,1);
  trail.push({x:u.x,y:u.y,z:u.z});
}

function returnToStation(run,u,dt,playerRange){
  const home=u.station,trail=home.trail;
  while(trail.length&&distance(u,trail.at(-1))<2.6)trail.pop();
  const phase=run.time*.16+u.seed;
  const atRest=!trail.length&&distance(u,home)<24;
  if(atRest&&playerRange>550){
    u.vx=u.vy=u.vz=0;
    return;
  }
  const post=atRest?{x:home.x+Math.cos(phase)*18,z:home.z+Math.sin(phase)*14,y:home.y+(u.spec.model==='drone'?3*Math.sin(phase):0)}:home;
  const goal=trail.at(-1)||post;
  const dx=goal.x-u.x,dz=goal.z-u.z,n=Math.max(1,Math.hypot(dx,dz)),speed=Math.min(n*1.6,u.spec.speed*.82);
  u.vx=dx/n*speed;u.vz=dz/n*speed;u.vy=clamp((goal.y-u.y)*2,-15,15);
  u.y=clamp(u.y+u.vy*dt,terrainHeight(u,run.stage),flightCeiling(u,run.stage));
  moveBody(u,u.vx,u.vz,dt,run.stage);
  if(n>1)u.yaw=wrap(u.yaw+wrap(bearing(u,goal)-u.yaw)*ease(3,dt));
}

// Leaving the local perimeter breaks pursuit. A surviving wing can be engaged again on a later visit.
export function holdStation(run,u,dt){
  const p=u.patrol,home=u.station,alert=p?'patrolAlert':'guardAlert';
  const playerRange=horizontal(run.actor,home),unitRange=horizontal(u,home),leash=home.radius+65;
  if(u.lookout&&!u[alert]&&u.hurt<=0&&!(run.targetId===u.id&&run.hard&&run.aimTime>.7)){
    if(playerRange<240)returnToStation(run,u,dt,playerRange);
    return true;
  }
  if(u[alert]){
    if(playerRange<=leash&&unitRange<=leash){rememberFlight(u);return false;}
    u[alert]=false;u.aim=null;u.flight.dash=0;u.flight.detour.length=0;
    if(p&&u.spec.fieldBoss)u.guardAlert=false;
  }
  if(playerRange<=home.radius&&unitRange<=home.radius+12&&
     (u.hurt>0||horizontal(u,run.actor)<=home.radius&&run.visible(u,run.actor))){
    u[alert]=true;u.cool=Math.min(.55,u.cool);
    if(p&&u.spec.fieldBoss)u.guardAlert=true;
    const call=p?.deployment?.encounter??p?.id;
    if(p&&!run.patrolAlerts.has(call)){
      run.patrolAlerts.add(call);
      run.emit('patrolContact',{id:p.id,name:p.name,pos:{x:u.x,y:u.y+u.center,z:u.z}});
    }
    return false;
  }
  if(u.stagger>0){u.vx=u.vy=u.vz=0;return true;}
  returnToStation(run,u,dt,playerRange);
  return true;
}
