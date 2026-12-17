import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {climbOver} from '../engine/tools/obstacle-hop.mjs';
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const angle=t=>Math.atan2(Math.sin(t),Math.cos(t));
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function borderPilotInput(run,state,point){
  const a=run.actor,v=run.view,t=run.time,s=1150-a.z;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:false,lock:false,cycle:0,
    repair:a.repair>0&&a.hp<a.maxHp*.65,interactHeld:false,fire:[false,false,false,false]};
  if(run.combatComplete){i.interactHeld=true;return i;}
  const get=id=>run.units.find(u=>u.id===id&&u.hp>0&&!u.departed&&!u.departing);
  const yawTo=p=>Math.atan2(p.x-a.x,a.z-p.z);
  function face(yaw,pitch=0){
    i.lookX=clamp(angle(yaw-v.yaw),-.18,.18);
    i.lookY=clamp(pitch-v.pitch,-.12,.12);
  }
  function move(yaw,pace){
    i.x=Math.sin(yaw-v.yaw)*pace;
    i.z=Math.cos(yaw-v.yaw)*pace;
  }
  function steer(dest,boost=false){
    const d=length(a,dest),yaw=yawTo(dest),turn=Math.abs(angle(yaw-v.yaw));
    face(yaw);
    move(yaw,Math.min(1,d/7));
    if(boost&&d>75&&a.abPhase==='idle'&&turn<.12&&a.en>a.maxEn*.47)i.ab=true;
    if((d<19||turn>.24)&&a.ab)i.z=-1;
  }
  function fight(u,keep,bounds=null){
    const d=length(a,u),velocity=u.travelVelocity??{},lead=Math.min(.22,d/(run.frame.weapons[0].velocity||500));
    const p={x:u.x+(velocity.x??0)*lead,y:u.y+u.center+(velocity.y??0)*lead,z:u.z+(velocity.z??0)*lead};
    const yaw=yawTo(p),pitch=Math.atan2(p.y-a.y-2.45,Math.max(1,length(a,p)));
    face(yaw,pitch);
    // Checkpoint retries mirror the lateral weave (state.mirror) so the attempt is not a replay.
    const f=clamp((d-keep)/24,-.8,1),lateral=bounds?(Math.sin(t*.76)*.6+.21)*(state.mirror??1):0;
    let dx=Math.sin(yaw)*f+Math.cos(yaw)*lateral,dz=-Math.cos(yaw)*f+Math.sin(yaw)*lateral;
    if(bounds){
      dx+=clamp((bounds.x-a.x)*.045,-.9,.9);
      dz+=clamp((a.z-bounds.z)*.045,-.9,.9);
    }
    move(Math.atan2(dx,-dz),Math.min(1,Math.hypot(dx,dz)));
    if(a.ab){i.z=-1;return;}
    if(u.dashPhase==='warning'&&u.attackAt-t<.17&&d<39){
      i.qb=true;i.x=Math.cos(yaw-v.yaw);i.z=-Math.sin(yaw-v.yaw);
    }
    if(Math.abs(angle(yaw-v.yaw))>.16||Math.abs(pitch-v.pitch)>.13||!run.visible(a,u))return;
    i.fire[0]=true;i.fire[1]=d<38;i.fire[2]=d<146;i.fire[3]=d<114;
    for(const slot of [0,1,2,3]){
      if(!i.fire[slot]||!run.frame.weapons[slot].part?.charged)continue;
      const key='charge'+slot,m=run.mounts[slot];
      i.fire[slot]=!(m.charge>=.74);
      state[key]=m.charge??0;
    }
  }
  if(run.stage.arenaRank){
    const rival=run.units.find(u=>get(u.id));
    if(rival)fight(rival,rival.type==='mistral'?29:35,{x:0,z:0});
    return i;
  }
  if(s<650){
    const first=run.units.find(u=>u.type==='terminal'&&get(u.id));
    if(state.optional&&first){
      const targetStation=1150-first.z;
      if(s<targetStation-43||Math.abs(a.x-first.x)>22)steer(point(targetStation-29,first.x));
      else fight(first,24);
      return i;
    }
    steer(point(660),true);
    return i;
  }
  if(s<1100&&state.optional&&!run.zones.has('border-observed')){
    const guard=run.units.find(u=>u.id.startsWith('pod-spell-')&&get(u.id));
    if(guard){
      if(length(a,guard)>115)steer(point(1150-guard.z-42,guard.x*.72),true);
      else fight(guard,37);
    }else steer(point(820,69));
    return i;
  }
  if(!run.waves.has('border-duo')){
    steer(point(1240,30),true);
    return i;
  }
  const rival=get('mistral')??get('hyperclova');
  if(rival&&!run.zones.has('border-duo-complete')&&(rival.type!=='hyperclova'||!rival.shieldBroken)){
    fight(rival,rival.type==='mistral'?26:36,point(1288,38));
    return i;
  }
  if(!run.escape){
    const lookout=point(1438,61);
    if(!run.borderFilm&&length(a,lookout)>1.5)steer(lookout);
    else face(0);
    return i;
  }
  const guide=run.guide;
  const beam=run.escape.beam;
  const incoming=beam&&beam.s>s-20;
  const leftOpen=![-3,9,24].some(ahead=>{
    const p=point(s+ahead,-9);
    return run.stage.supportHeight({...p,y:p.height})<p.height-18;
  });
  const lane=incoming&&beam.x>=0&&leftOpen?-9:7.5;
  const runway=guide?.id==='border-exit';
  if(runway){
    const yaw=Math.atan2(clamp((lane-a.x)*.115,-.62,.62),1);
    face(0);
    move(yaw,1);
    const shift=incoming&&Math.abs(lane-a.x)>2.4;
    if(shift&&a.ab)i.z=-1;
    if(!shift&&a.abPhase==='idle'&&Math.abs(a.x-lane)<3&&Math.abs(v.yaw)<.08&&a.en>a.maxEn*.48)i.ab=true;
    if(incoming&&!leftOpen&&beam.x>=0&&beam.fire-t<.82&&beam.s-s<54)i.fly=true;
  }else{
    steer(guide,true);
    if(beam&&s<beam.s+18&&Math.abs(beam.x-a.x)<9&&!a.ab)move(Math.atan2(lane-a.x,30),1);
    if(incoming&&s>1550&&beam.s-s<49&&beam.fire-t<.95)i.fly=true;
  }
  return i;
}

// WEAPON-CLASS: guided triggers are held while the pilot wants to fire and released once the salvo is charged.
// COLLIDE-4: the checkpoint booths and customs arches are solid now; held up on the centre line, the pilot lifts and
// veers to the open lane (gulf obstacle-hop), as a player would. Stick and lift only.
export const borderPilot=(run,...rest)=>salvoTrigger(run,climbOver(run,borderPilotInput(run,...rest)));
