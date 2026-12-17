// S20-D: the twentieth shop tier's engine abilities (design/stage_20 3). Read by ContractSortie (sortie.mjs); no new HUD.
//   FM-03 도지 메카 어설트 포드 — three ramming familiars. Launched from the shoulder pod they chase the target at the pod
//     speed; the middle pod flies at the target, the two outer pods at the points a side-step would take (원안 '적의 회피
//     경로를 몸으로 막아'), closing in as they near. A pod bursts on contact: the pod body is the fuse (drawn radius =
//     contact radius, models.mjs), one hit of the part's damage and impact on the body it touches; a wall stops it (no
//     damage). Unspent pods fizzle at the end of their flight time.
//   OS-SYN 컨텍스트 공명 증폭 — an allied support action (a wingman ability, Gpi's orbital cut, Grok's footholds) reloads
//     every weapon at once (cooldowns, magazines, heat and melee chains; no ammunition is added) and gives +25% weapon
//     damage for 8 s. A new support action inside the window starts the 8 s again.
//   SH-08 제국-심해 복합 배리어 — the raised guard takes 90% off rounds and beams (explosive blasts pass as they are: the
//     원안 names 실탄·에너지·중력파); see sortie.mjs hit (attributeDamage).
import {bearing,center,clamp,distance,unit,wallEntry} from '../engine/space.mjs';
import {targetable} from '../engine/campaign-events.mjs';

// --- FM-03 ---------------------------------------------------------------------------------------------------------------
const lanes=[0,-1,1];
// The pods of every FM-03 mount in flight (models.mjs draws them; reset with the mission's other familiar lists).
export const dogePods=r=>r.dogePods??=[];
function hostiles(r){
  return r.units.filter(u=>targetable(u)&&u.faction!=='ally'&&u.faction!=='neutral'&&u.faction!=='delivery');
}
function acquire(r,pod,w){
  const held=pod.target&&r.units.find(u=>u.id===pod.target);
  if(held&&targetable(held))return held;
  const reach=w.range,from={x:pod.x,y:pod.y,z:pod.z};
  const lock=r.target&&targetable(r.target)&&distance(from,center(r.target))<=reach?r.target:null;
  const pick=lock??hostiles(r).filter(u=>distance(from,center(u))<=reach).sort((a,b)=>distance(from,center(a))-distance(from,center(b)))[0];
  pod.target=pick?.id??null;
  return pick??null;
}
// `scale` carries the release-time damage scale (the mission's player damage, OS-INT, OS-DEF, OS-SYN), as rounds do.
export function launchRams(r,slot,w,scale=1){
  const a=r.actor,part=w.part,side=slot%2===0?1:-1,size=r.frame.mountScale??1,yaw=a.yaw;
  const origin={x:a.x+Math.cos(yaw)*side*1.2*size,y:a.y+3.75*size,z:a.z+Math.sin(yaw)*side*1.2*size};
  const target=r.target&&targetable(r.target)?r.target:null;
  const pods=dogePods(r);
  for(let i=0;i<part.count;i++){
    const lane=lanes[i%lanes.length],kick=lane*1.4;
    // Out of the pod: up and a little outward, then the chase turns them.
    const out={x:Math.cos(yaw)*(side*.6+kick*.5),y:1,z:Math.sin(yaw)*(side*.6+kick*.5)},d=unit(out.x,out.y,out.z);
    pods.push({slot,lane,x:origin.x+Math.cos(yaw)*kick,y:origin.y,z:origin.z+Math.sin(yaw)*kick,
      vx:d.x*part.velocity*.35,vy:d.y*part.velocity*.35,vz:d.z*part.velocity*.35,born:r.time,until:r.time+part.duration,
      target:target?.id??null,damage:w.damage*scale,impact:w.impact,origin});
  }
  r.dogeLaunches=(r.dogeLaunches??0)+1;
  r.emit('dogeLaunch',{slot,count:part.count,target:target?.id??null,pos:origin});
}
function burst(r,pod,w,body,pos){
  pod.done=true;
  r.emit('blast',{pos,radius:w.part.ram.radius,size:3.4,owner:'player'});
  if(!body){r.emit('dogeFizzle',{slot:pod.slot,pos});return;}
  r.dogeHits=(r.dogeHits??0)+1;
  r.hit(body,pod.damage,pod.impact,'player',pos,w.part.direct,'blast',pod.origin,{slot:pod.slot,ram:true});
  r.emit('dogeBurst',{slot:pod.slot,id:body.id,lane:pod.lane,pos});
}
// The aim point: the target's centre led by its travel over the time to reach it; the outer pods add a lane offset
// square to the line of approach (a side-step's landing point), shrinking to nothing inside the last 10 m.
function aimPoint(pod,t,part){
  const c=center(t),v=t.travelVelocity??{x:t.vx??0,y:t.vy??0,z:t.vz??0};
  const range=distance(pod,c),lead=Math.min(1.2,range/Math.max(1,part.velocity));
  const p={x:c.x+(v.x??0)*lead,y:c.y+(v.y??0)*lead,z:c.z+(v.z??0)*lead};
  if(pod.lane){
    const dx=p.x-pod.x,dz=p.z-pod.z,h=Math.hypot(dx,dz)||1,k=clamp((range-10)/50,0,1)*part.ram.lane*pod.lane;
    p.x+=-dz/h*k;p.z+=dx/h*k;
  }
  return p;
}
export function advanceRams(r,dt){
  const pods=r.dogePods;
  if(!pods?.length)return;
  for(const pod of pods){
    if(pod.done)continue;
    const w=r.frame.weapons[pod.slot],part=w?.part;
    if(!part?.ram||r.combatComplete){pod.done=true;continue;}
    if(r.time>=pod.until){burst(r,pod,w,null,{x:pod.x,y:pod.y,z:pod.z});continue;}
    const t=acquire(r,pod,w),speed=Math.hypot(pod.vx,pod.vy,pod.vz);
    let goal;
    if(t)goal=aimPoint(pod,t,part);
    else{
      // No target in reach: hold a slow ring over the pilot until one appears or the flight time ends.
      const a=r.actor,angle=r.time*1.6+pod.lane*2.1+pod.slot;
      goal={x:a.x+Math.sin(angle)*9,y:a.y+a.center+5,z:a.z+Math.cos(angle)*9};
    }
    const want=unit(goal.x-pod.x,goal.y-pod.y,goal.z-pod.z),have=speed>1e-6?unit(pod.vx,pod.vy,pod.vz):want;
    const turn=Math.min(1,part.turnRate*dt);
    const dir=unit(have.x+(want.x-have.x)*turn,have.y+(want.y-have.y)*turn,have.z+(want.z-have.z)*turn);
    const pace=t?Math.min(part.velocity,speed+part.velocity*2.2*dt):Math.min(part.velocity*.4,Math.max(speed*.96,8));
    pod.vx=dir.x*pace;pod.vy=dir.y*pace;pod.vz=dir.z*pace;
    const from={x:pod.x,y:pod.y,z:pod.z},to={x:pod.x+pod.vx*dt,y:pod.y+pod.vy*dt,z:pod.z+pod.vz*dt};
    // Contact: any hostile body the pod reaches this step (the target first); the pod radius is its drawn radius.
    const bodies=t?[t,...hostiles(r).filter(u=>u!==t)]:hostiles(r);
    const touched=bodies.find(u=>segmentGap(from,to,center(u))<=u.radius+part.ram.radius);
    if(touched){burst(r,pod,w,touched,to);continue;}
    const wall=wallEntry(from,to,r.stage);
    if(wall!==Infinity&&wall<=1){const k=clamp(wall,0,1);burst(r,pod,w,null,{x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k,z:from.z+(to.z-from.z)*k});continue;}
    Object.assign(pod,to);
    pod.yaw=Math.atan2(pod.vx,-pod.vz);pod.age=r.time-pod.born;
  }
  r.dogePods=pods.filter(p=>!p.done);
}
// Closest distance from point c to the segment a-b.
function segmentGap(a,b,c){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=dx*dx+dy*dy+dz*dz;
  const k=l>0?clamp(((c.x-a.x)*dx+(c.y-a.y)*dy+(c.z-a.z)*dz)/l,0,1):0;
  return Math.hypot(a.x+dx*k-c.x,a.y+dy*k-c.y,a.z+dz*k-c.z);
}

// --- OS-SYN --------------------------------------------------------------------------------------------------------------
// Allied support actions: the wingman system's abilities (chapters 10·17·18·19 …) and chapter 20's Gpi cut and Grok
// footholds (worm-combat events). 'allySupport' is the generic name a later chapter may emit.
export const allySupportEvents=new Set(['wingAbility','wormCut','wormFootholds','allySupport']);
export function synergize(r,type,data){
  const s=r.frame.synergy;
  if(!s||!allySupportEvents.has(type)||r.combatComplete||r.actor.hp<=0)return false;
  if(s.reload)for(const [slot,w] of r.frame.weapons.entries()){
    const m=r.mounts[slot];
    if(!m||!w.part)continue;
    if(m.remaining===0&&w.capacity!=null)continue;
    if(w.magazine)m.loaded=Math.min(w.magazine,m.remaining??w.magazine);
    if(w.chainMax){m.chainLeft=w.chainMax;m.chainGrace=0;}
    m.heat=0;m.queued=0;
    if(['cycle','reload','vent','chainReset'].includes(m.mode)||m.cool>0){m.cool=m.duration=0;m.mode='ready';}
  }
  r.synergyUntil=r.time+s.seconds;r.synergies=(r.synergies??0)+1;
  r.emit('synergy',{source:type,ally:data?.id??null,until:r.synergyUntil,pos:center(r.actor)});
  return true;
}
export const synergyScale=r=>r.frame.synergy&&r.time<(r.synergyUntil??-Infinity)?r.frame.synergy.attack:1;
