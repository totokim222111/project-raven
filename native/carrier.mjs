// An arriving service craft is a moving physical object. Its feed head is the
// contact target. The saved receipt is issued exactly once at full insertion.
import {gap,station} from './routing.mjs';
import {completeService} from '../engine/fieldwork.mjs';
export const approachSeconds=2.72,transferSeconds=1.87;
// The supply craft has the same path in the rig, physics and replays.
// The flying body is solid. The mating socket is a hand interaction target.
export function tenderPose(h,time,out){
  if(!h||h.release!=null&&time-h.release>=5.23)return false;
  const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
  const climb=h.release==null?0:time-h.release;
  const flight=1-smooth((time-h.since)/2.29),ascend=smooth((climb-.56)/4.58);
  out.x=flight*29+ascend*32;
  out.y=6.631+flight*28+ascend*39+Math.sin(time*1.9)*.091;
  out.z=-2.73-flight*14-ascend*19;
  out.rx=-.04*flight-.14*ascend;
  out.ry=.09*flight+.29*ascend;
  out.rz=.109*flight-.132*ascend+Math.sin(time*2.56)*.016;
  return true;
}
export function carrier(x,z,y=2.62,yaw=0,id='sherpa'){
  return {...station(id,'셰리파','보급 연결',x,z,y,yaw),carrier:true,nonsolid:true,
    reach:10.92,seconds:.58,repair:1,hands:1,shoulders:1,kits:4,checkpoint:true};
}
export function carrierSave(o,x=o.x,z=o.z+8,yaw=0){
  return {id:'anchor-'+o.id,afterService:o.id,x,z,yaw,height:o.y-2.62,name:'셰리파'};
}
export function rendezvous(site,line){
  return {kind:'service',site,label:site.verb,line,start(run,s){
    s.haul={site,since:run.time,insert:null,release:null,cut:false};
    run.emit('carrier',{action:'approach',id:site.id});
  },perform(run,s){
    const h=s.haul;
    if(!h||h.insert!=null||h.release!=null||gap(run.actor,site)>site.reach)return false;
    h.insert=run.time;h.dock={x:run.actor.x,y:run.actor.y,z:run.actor.z,yaw:run.actor.yaw};h.cut=false;
    run.emit('carrier',{action:'clamp',id:site.id,hand:s.hand});
    return false;
  }};
}
// Only assigned to a long leg ahead of a second engagement. The check is
// made once at the junction and includes the current magazine in remaining.
export function needsTender(run){
  const a=run.actor;
  if(a.hp<a.maxHp*.51||a.repair===0&&a.hp<a.maxHp*.78)return true;
  return run.frame.weapons.some((w,i)=>w.capacity>0&&run.mounts[i].remaining<=w.capacity*(i<2?.445:.26));
}
export function reserveTender(site,line){
  return {...rendezvous(site,line),skip:run=>!needsTender(run)};
}
export function serviceStatus(s){
  const h=s?.haul;
  if(!h||h.release!=null||s.step?.kind!=='service')return null;
  if(h.insert!=null)return 'transfer';
  return s.elapsed<approachSeconds?'approach':'ready';
}
export function dockTask(run,s){
  const h=s.haul,a=run.actor;
  if(!h||h.insert==null||h.release!=null)return false;
  if(gap(a,h.dock)>2.8||Math.abs(a.y-h.dock.y)>2.75||a.ab||a.qb>0||a.stagger>0){
    h.cut=true;h.cutAt=run.time;h.insert=null;
    s.flash={text:'접속 해제',until:run.time+1.45};
    run.emit('carrier',{action:'release',id:h.site.id});
    return false;
  }
  if(run.time-h.insert<transferSeconds)return false;
  h.release=run.time;
  return true;
}
export function deliver(run,s){
  const h=s.haul;
  if(!h||h.release==null)return;
  const receipt=completeService(run,h.site);
  if(receipt)run.emit('carrier',{action:'depart',id:h.site.id});
}
export function serviceMessage(s,t){
  if(s?.step?.kind==='service'&&s.haul?.cut&&s.consumed)return {text:'버튼을 뗐다 다시 연결',color:'#f8d392'};
  switch(serviceStatus(s)){
    case 'approach':return {text:'셰리파 접근 중',color:'#b6d8df'};
    case 'transfer':return {text:'보급 중　'+Math.floor(Math.min(1,(t-s.haul.insert)/transferSeconds)*100)+'%',color:'#a9e0c6'};
    default:return null;
  }
}
