import {castUnit} from '../content/campaign/hulls.mjs';
import {emplacements} from '../content/emplacements.mjs';
import {initEmplacement} from './emplacement-control.mjs';
import {frames,upgradeCap} from '../content/frames.mjs';
import {resupplyMount,restoreMount} from './armament.mjs';
import {captureHarbor,restoreHarbor} from './harbor-props.mjs';
import {advanceGuide} from './flight-guides.mjs';
import {freshTravel,seeded,terrainHeight} from './space.mjs';

const clone=value=>JSON.parse(JSON.stringify(value));
const arrayOfStrings=v=>Array.isArray(v)&&v.every(s=>typeof s==='string');
const amount=n=>Number.isFinite(n)&&n>=0;
export const checkpointKey=stage=>'super-ai-wars.gulf-sortie.checkpoint.v1.'+stage.id;
const signatureCache=new WeakMap();
function checkpointPoint(stage,id,legacy=false){
  const key=legacy?stage.checkpointAliases?.[id]??id:id;
  return stage.checkpoints?.find(p=>p.id===key);
}
export function checkpointSignature(stage){
  if(!signatureCache.has(stage)){
    const geometry=[stage.checkpointVersion??1,stage.seed,stage.waves.map(w=>[w.id,w.units.map(u=>[u.id,u.type])]),
      stage.patrols?.map(p=>[p.id,p.units.map(u=>u.id)]),stage.checkpoints,stage.services];
    let hash=2166136261;
    for(const ch of JSON.stringify(geometry))hash=Math.imul(hash^ch.charCodeAt(0),16777619);
    signatureCache.set(stage,(hash>>>0).toString(36));
  }
  return signatureCache.get(stage);
}

export function initCheckpoints(run,levels){
  run.sortieLevels={...levels};run.checkpointId=null;run.checkpointAnchor=null;run.retryTime=0;
  run.priorDefeats=new Set();run.claimedServices=new Set();run.serviceReceipts=new Map();
  run.nearService=null;run.serviceElapsed=0;
}

function savedUnit(unit){
  const {spec,patrol,tickOrigin,travelVelocity,...state}=unit;
  return {...state,patrolId:patrol?.id};
}

// The relocation point is authored independently of the gate that triggers the save.
export function captureCheckpoint(run,trigger,id){
  const points=run.stage.checkpoints;
  if(!points?.length||run.actor.hp<=0)return;
  const index=points.findIndex(p=>p[trigger]===id);
  if(index<0||index<=points.findIndex(p=>p.id===run.checkpointId))return;
  const point=points[index];
  run.checkpointId=point.id;
  run.checkpointAnchor=clone({id:point.id,time:run.time,engaged:run.engaged,random:run.random.state,
    actor:{hp:run.actor.hp,en:run.actor.en,repair:run.actor.repair,delay:run.actor.delay,enDepleted:run.actor.enDepleted,glide:run.actor.glide},
    mounts:run.mounts,assistReady:run.assistReady,stats:run.stats,shots:run.shots,serial:run.serial,
    ...(run.story&&{story:run.story}),waves:[...run.waves],sector:run.sector?.id??null,waypoint:run.waypoint?.id??null,routeIndex:run.routeIndex,
    tasks:[...run.completedTasks],alerts:[...run.patrolAlerts],services:[...run.claimedServices],
    units:run.units.map(savedUnit)});
  run.emit('checkpoint',{id:point.id,name:point.name,pos:{x:point.x,y:point.height??0,z:point.z}});
}

// Enemy IDs, relics and service receipts follow the sortie even if a later attempt returns to this anchor.
export function checkpointRecord(run){
  const anchor=run.checkpointAnchor;
  if(!anchor)return null;
  const defeated=new Set(run.priorDefeats);
  for(const u of run.units)if(u.hp<=0&&u.faction!=='ally'&&u.faction!=='neutral')defeated.add(u.id);
  return {version:1,...(run.frame.build&&{build:run.frame.build}),stage:run.stage.id,signature:checkpointSignature(run.stage),runId:run.runId,frame:run.frame.id,levels:run.sortieLevels,anchor,
    ledger:{elapsed:run.time+run.retryTime,stats:{...run.stats},shots:[...run.shots],
      defeated:[...defeated],kills:run.kills,patrolKills:run.patrolKills,bounties:[...run.claimedBounties],bounty:run.bountyEarned,
      zones:[...run.zones],receipts:[...run.serviceReceipts],harbor:captureHarbor(run)}};
}
export function validCheckpoint(record,stage,paid=[]){
  if(!record||record.version!==1||record.stage!==stage.id||typeof record.signature!=='string')return false;
  const legacy=stage.legacyCheckpointLayouts?.includes(record.signature);
  if((record.signature!==checkpointSignature(stage)&&!legacy&&!stage.compatibleCheckpointLayouts?.includes(record.signature))||
     typeof record.runId!=='string'||!record.runId||paid.includes(record.runId)||!Object.hasOwn(frames,record.frame))return false;
  const a=record.anchor,l=record.ledger;
  return !!(a&&l&&checkpointPoint(stage,a.id,legacy)&&record.levels&&
    Object.values(record.levels).every(n=>Number.isInteger(n)&&n>=0&&n<=upgradeCap)&&
    Number.isInteger(a.random)&&amount(a.time)&&amount(a.actor?.hp)&&a.actor.hp>0&&amount(a.actor.en)&&amount(a.actor.repair)&&
    Array.isArray(a.mounts)&&a.mounts.length===4&&a.mounts.every(m=>m&&amount(m.cool)&&(m.remaining===null||amount(m.remaining)))&&
    a.stats&&Array.isArray(a.shots)&&a.shots.length===4&&a.shots.every(amount)&&Array.isArray(a.units)&&
    a.units.every(u=>u&&typeof u.id==='string'&&typeof u.type==='string'&&Number.isFinite(u.x)&&Number.isFinite(u.y)&&Number.isFinite(u.z)&&amount(u.hp)&&amount(u.maxHp)&&u.maxHp>0&&amount(u.impact)&&amount(u.stability)&&u.stability>0&&u.flight)&&
    [a.waves,a.tasks,a.alerts,a.services,l.defeated,l.bounties,l.zones].every(arrayOfStrings)&&
    (l.elapsed===undefined||amount(l.elapsed))&&(!l.stats||Object.values(l.stats).every(amount))&&
    (!l.shots||Array.isArray(l.shots)&&l.shots.length===4&&l.shots.every(amount))&&
    amount(l.kills)&&amount(l.patrolKills)&&amount(l.bounty)&&Array.isArray(l.receipts)&&
    l.receipts.every(r=>Array.isArray(r)&&typeof r[0]==='string'&&amount(r[1]?.healed)&&Array.isArray(r[1].amounts)&&
      r[1].amounts.length===4&&r[1].amounts.every(amount)&&(r[1].kits===undefined||Number.isInteger(r[1].kits)&&r[1].kits>=0&&r[1].kits<=(record.build?4:2))));
}

// Capacities of the two shipped, ten-site layouts. The magazine stays loaded as it was.
const legacyStock={commander:[600,null,9,6],luna:[684,null,27,7],stella:[646,null,32,7],
  opus:[480,null,9,6],rebellion:[896,null,27,6],vivace:[504,null,27,8],abyss:[null,null,10,7],
  elysion:[650,280,8,21],throne:[450,null,9,6]};
function revisedRounds(frame,slot,rounds){
  const previous=legacyStock[frame.id][slot],next=frame.weapons[slot].capacity;
  return previous?Math.min(next,Math.round(next*Math.min(rounds,previous)/previous)):rounds;
}
function rebuildLegacyAnchor(run,saved,point,oldMagazines){
  const waves=run.stage.waves,final=waves.findIndex(w=>w.id===(point.afterTask||point.beforeWave));
  const reached=waves.slice(0,final+(point.afterTask?1:0));
  run.waves=new Set(reached.map(w=>w.id));run.completedTasks=new Set(reached.filter(w=>w.task).map(w=>w.id));
  run.sector=reached.at(-1);run.waypoint=point.beforeWave?waves[final].approach:null;run.routeIndex=run.waypoint?.via?.length??0;
  run.patrolAlerts=new Set();run.units=[];
  // The older crew already cleared the duplicate-signal investigation and never had an interception choice.
  if(!run.zones.has('convoy-cut'))run.zones.add('convoy-delivered');
  const oldById=new Map(saved.units.map(u=>[u.id,u]));
  for(const wave of waves.slice(0,final+1)){
    for(const patrol of run.stage.patrols||[])if(patrol.leg===wave.id)run.spawnFlight(patrol,patrol,false);
    if(run.waves.has(wave.id))run.spawnFlight(wave,null,false);
  }
  for(const unit of run.units){
    const old=oldById.get(unit.id);
    if(old&&old.type===unit.type){
      unit.hp=old.hp>0?Math.max(1,Math.round(unit.maxHp*old.hp/old.maxHp)):0;
      unit.impact=unit.stability*old.impact/old.stability;
    }
  }
  // Both retired checkpoints lay beyond the signal job. Credit the old crew with passage,
  // preserving its actual kill/bounty ledger without charging it for the newly mandatory defenders.
  for(const wave of reached)for(const id of wave.targets||[])run.priorDefeats.add(id);
  if(oldMagazines)for(const [i,m] of run.mounts.entries()){
    if(m.remaining==null)continue;
    m.remaining=revisedRounds(run.frame,i,m.remaining);
    if(m.loaded!=null)m.loaded=Math.min(m.loaded,m.remaining,run.frame.weapons[i].magazine);
  }
  run.checkpointAnchor=clone({...saved,id:point.id,random:run.random.state,units:run.units.map(savedUnit),mounts:run.mounts,
    waves:[...run.waves],tasks:[...run.completedTasks],sector:run.sector.id,waypoint:run.waypoint?.id??null,routeIndex:run.routeIndex,alerts:[]});
}

export function restoreCheckpoint(run,record,types){
  if(!validCheckpoint(record,run.stage)||run.frame.id!==record.frame)return false;
  const legacy=run.stage.legacyCheckpointLayouts?.includes(record.signature),oldMagazines=['1cvi6lp','3vd1sy'].includes(record.signature);
  const saved=record.anchor,l=record.ledger,point=checkpointPoint(run.stage,saved.id,legacy),a=run.actor;
  if(saved.units.some(u=>!Object.hasOwn(types,u.type)&&!Object.hasOwn(emplacements,u.type)))return false;
  run.runId=record.runId;run.checkpointAnchor=saved;run.checkpointId=point.id;
  if(run.story&&saved.story)run.story=clone(saved.story);
  run.time=saved.time;run.engaged=saved.engaged;run.serial=saved.serial;run.random=seeded(saved.random);
  run.retryTime=Math.max(0,(l.elapsed??saved.time)-saved.time);
  run.stats={...saved.stats,...l.stats};run.shots=[...(l.shots??saved.shots)];run.assistReady=saved.assistReady;
  Object.assign(a,saved.actor,{x:point.x,y:point.height??0,z:point.z,yaw:point.yaw??0});
  a.grounded=a.y<=terrainHeight(a,run.stage)+.04;run.view.yaw=a.yaw;
  run.mounts=saved.mounts.map((m,i)=>restoreMount(run.frame.weapons[i],m));
  run.waves=new Set(saved.waves);run.completedTasks=new Set(saved.tasks);run.patrolAlerts=new Set(saved.alerts);
  run.sector=run.stage.waves.find(w=>w.id===saved.sector)??null;
  run.waypoint=run.stage.waves.find(w=>w.id===saved.waypoint)?.approach??null;
  run.routeIndex=Number.isInteger(saved.routeIndex)?Math.max(0,Math.min(saved.routeIndex,run.waypoint?.via?.length??0)):0;
  run.priorDefeats=new Set(l.defeated);run.zones=new Set(l.zones);
  run.claimedBounties=new Set(l.bounties);run.bountyEarned=l.bounty;run.kills=l.kills;run.patrolKills=l.patrolKills;
  if(legacy)rebuildLegacyAnchor(run,saved,point,oldMagazines);
  else run.units=clone(saved.units).map(({patrolId,...u})=>{
    Object.assign(u,freshTravel());
    if(patrolId){
      u.patrol=run.stage.patrols?.find(p=>p.id===patrolId);
      const post=!u.formation&&u.patrol?.deployment?.encounter&&u.patrol.units.find(m=>m.id===u.id);
      if(post){
        // Earlier saves hold the same pilots in small patrols. Retain AP/ACS ratios and
        // their kill receipts while posting surviving hulls at the new formation station.
        const hp=u.hp/u.maxHp,impact=u.impact/u.stability;
        Object.assign(u,post,{y:post.altitude,aim:null,pattern:null,bossMotion:null,vx:0,vy:0,vz:0,patrolAlert:false,guardAlert:false});
        const s=castUnit(types,u,run.stage.episode,run.frame.id);
        u.maxHp=s.hp;u.hp=hp>0?Math.max(1,Math.round(hp*s.hp)):0;u.stability=s.stability;u.impact=impact*s.stability;
        u.radius=s.radius;u.center=s.center??u.center;u.bounty=u.lineCaptain?360:u.bounty;
        u.impactRecovery=s.impactRecovery??s.stability*.12;u.staggerDuration=s.staggerDuration??(s.boss?2.05:1.02);
        u.flight.detour=[];u.flight.dash=0;u.station={x:u.x,y:u.y,z:u.z,radius:u.patrol.radius,trail:[]};
        if(s.boss){u.lanes=[];u.marks=[];u.bossPhase=1;u.step=0;u.openAfter=0;u.recovery=2.75;}
      }
    }
    u.spec=emplacements[u.type]??castUnit(types,u,run.stage.episode,run.frame.id);
    if(u.spec.emplacementKind){
      u.emplacement={};
      initEmplacement(run,u);
      u.aim=null;
      if(u.abyssAttack)u.abyssAttack=null;
    }else if(u.emplacement){
      const deployment=run.stage.waves.find(w=>w.id===u.waveId)??run.stage.emplacementDeployments?.find(w=>w.id===u.waveId);
      const spawn=deployment?.units.find(s=>s.id===u.id);
      if(spawn?.emplacement)u.emplacement.deployment=spawn.emplacement;
      u.emplacement.aim=u.emplacement.awakeSince=u.emplacement.lostSightAt=null;
      u.emplacement.budgetUntil=u.emplacement.readyAt;
      u.emplacement.budgetDps??=0;
    }
    return u;
  });
  for(const u of run.units)if(run.priorDefeats.has(u.id)){u.hp=0;u.pattern=null;u.aim=null;}
  run.serviceReceipts=new Map(l.receipts.map(([id,receipt])=>[id,oldMagazines?{...receipt,amounts:receipt.amounts.map((n,i)=>revisedRounds(run.frame,i,n))}:receipt]));
  run.claimedServices=new Set(run.serviceReceipts.keys());
  restoreHarbor(run,l.harbor);
  const atAnchor=new Set(saved.services);
  for(const [id,credit] of run.serviceReceipts)if(!atAnchor.has(id)){
    a.hp=Math.min(a.maxHp,a.hp+credit.healed);
    a.repair=Math.min(run.frame.repairKits??2,a.repair+(credit.kits??0));
    credit.amounts.forEach((rounds,i)=>resupplyMount(run.frame.weapons[i],run.mounts[i],rounds));
  }
  if(run.waypoint)advanceGuide(run);
  run.emplacementHoldUntil=run.time+3;
  run.emit('checkpointResume',{id:point.id,name:point.name,pos:{x:a.x,y:a.y,z:a.z}});
  return true;
}

export function loadCheckpoint(storage,stage,paid=[]){
  try{
    const raw=storage.getItem(checkpointKey(stage)),record=raw&&JSON.parse(raw);
    return validCheckpoint(record,stage,paid)?record:null;
  }catch{return null;}
}
export function storeCheckpoint(storage,run,record=checkpointRecord(run)){
  if(!record)return false;
  try{storage.setItem(checkpointKey(run.stage),JSON.stringify(record));return true;}catch{return false;}
}
export function forgetCheckpoint(storage,stage,runId){
  try{
    const key=checkpointKey(stage),raw=storage.getItem(key);
    if(raw&&(!runId||JSON.parse(raw).runId===runId))storage.removeItem(key);
  }catch{}
}
