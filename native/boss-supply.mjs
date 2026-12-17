import {checkpointSignature} from '../engine/checkpoints.mjs';

// The stock and retry anchor are awarded together, even if the machine is already full.
// FLOW-FIX: a site with `chain` holds several bosses at once. Each boss that goes down leaves a
// checkpoint keyed by how many have gone down (not by which one), at the site's resume point. A shot-down
// pilot restarts after the latest boss defeat, resupplied as at the supply anchor.
export function installBossSupplies(stage,sites){
  const oldLayout=checkpointSignature(stage);
  const checkpoints=[...stage.checkpoints];
  const ports=[...stage.services];
  const chains=[];
  for(const {id,point,resume=point,after,replace,available,signalRange,bosses} of sites){
    const serviceId=replace??id+'-service';
    const {x,z,height,yaw=0}=point;
    const port={id:serviceId,name:'보급 지점',x,z,height,radius:11,vertical:8,seconds:.68,dockSpeed:6,
      manual:true,hands:1,shoulders:1,kits:4,checkpoint:true,available,signalRange};
    const index=ports.findIndex(p=>p.id===replace);
    if(index===-1)ports.push(port);
    else ports[index]=port;
    const anchor={id:id+'-supply',name:port.name,x:resume.x,z:resume.z,height:resume.height,yaw:resume.yaw??yaw,
      afterService:port.id,bosses};
    const preceding=checkpoints.findIndex(p=>p.id===after);
    checkpoints.splice(preceding+1,0,anchor);
  }
  const supplied={...stage,services:ports,checkpoints:[...checkpoints]};
  // Saves written before the chain anchors existed stay valid: both earlier layouts are accepted.
  const layouts=[oldLayout,checkpointSignature(supplied)];
  for(const {id,point,resume=point,bosses:fight,chain} of sites){
    if(!chain)continue;
    // A field fight may list its escorts as targets; `chain.bosses` names the bosses that count.
    const bosses=chain.bosses??fight;
    const supply=checkpoints.findIndex(p=>p.id===id+'-supply');
    const downs=Array.from({length:bosses.length-1},(_,i)=>({id:id+'-down-'+(i+1),name:'보스 '+(i+1)+'기 격파',
      x:resume.x,z:resume.z,height:resume.height,yaw:resume.yaw??point.yaw??0,bossDown:id+':'+(i+1),bosses:fight,refill:true}));
    checkpoints.splice(supply+1,0,...downs);
    chains.push({id,bosses,down:chain===true?null:chain.down??null});
  }
  // ACT2-FINAL (F-53, checkpoints at most 240 s apart): a long single-boss fight with `steps` also leaves a checkpoint as
  // the boss enters each listed phase, and (`down`) once it falls while the chapter goes on (10장 wreck scan). Saved like a
  // boss-down anchor of a chain: the boss keeps the AP, phase and parts of that moment, the pilot restarts full at the
  // `resume` point inside the arena, the takes already spoken stay spoken and nothing hostile acts for two seconds.
  const steps=[],beforeSteps=[...checkpoints];
  for(const {id,point,resume=point,bosses:fight,steps:plan} of sites){
    if(!plan)continue;
    const at=plan.resume??resume,after=checkpoints.map(p=>p.id).findLastIndex(p=>p===id+'-supply'||p.startsWith(id+'-down-'));
    const rows=[...(plan.phases??[]).map(n=>({key:'phase'+n,name:'보스 '+n+'국면'})),...(plan.down?[{key:'down',name:'보스 격파'}]:[])]
      .map(({key,name})=>({id:id+'-'+key,name,x:at.x,z:at.z,height:at.height,yaw:at.yaw??0,bossStep:id+':'+key,bosses:fight,refill:true}));
    checkpoints.splice(after+1,0,...rows);
    steps.push({id,bosses:plan.bosses??fight,phases:plan.phases??[],down:Boolean(plan.down)});
  }
  // Saves written before the step anchors existed (supply and chain layouts) stay valid.
  if(steps.length)layouts.push(checkpointSignature({...stage,services:ports,checkpoints:beforeSteps}));
  const extra=steps.length?{bossSteps:steps}:{};
  if(!chains.length)return {...stage,services:ports,checkpoints,compatibleCheckpointLayouts:steps.length?layouts:[oldLayout],...extra};
  return {...stage,services:ports,checkpoints,bossChains:chains,compatibleCheckpointLayouts:layouts,...extra};
}
