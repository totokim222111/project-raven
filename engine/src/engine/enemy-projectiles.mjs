import {center,clamp,distance,terrainHeight,unit,wallEntry} from './space.mjs';

export function ballisticArc(origin,target,speed,gravity){
  const dx=target.x-origin.x,dz=target.z-origin.z,dy=target.y-origin.y;
  const span=Math.hypot(dx,dz),v2=speed*speed;
  const discriminant=v2*v2-gravity*(gravity*span*span+2*dy*v2);
  if(span<1e-6||gravity<=0||speed<=0||discriminant<0)return null;
  const pitch=Math.atan2(v2+Math.sqrt(discriminant),gravity*span);
  const flat=Math.cos(pitch);
  return {direction:{x:dx/span*flat,y:Math.sin(pitch),z:dz/span*flat},seconds:span/(speed*flat)};
}

export function linearIntercept(origin,target,velocity,speed){
  const x=target.x-origin.x,y=target.y-origin.y,z=target.z-origin.z;
  const v2=velocity.x**2+velocity.y**2+velocity.z**2-speed**2;
  const dot=x*velocity.x+y*velocity.y+z*velocity.z;
  const r2=x*x+y*y+z*z,det=dot*dot-v2*r2;
  if(det<0)return null;
  const divisor=Math.sqrt(det)-dot;
  return divisor>1e-8?r2/divisor:null;
}

export const leadPoint=(p,v,t)=>({x:p.x+v.x*t,y:p.y+v.y*t,z:p.z+v.z*t});

export function ballisticPlan(run,origin,target,velocity,volley){
  const w=volley.weapon,blind=w.blindRange??0;
  const inReach=p=>distance(origin,p)<=volley.reach&&Math.hypot(p.x-origin.x,p.z-origin.z)>=blind;
  if(!inReach(target))return null;
  const airborne=target.y>(terrainHeight(target,run.stage)+run.actor.center+.15);
  let point=target,arc=null;
  // Iterate the flight time against the same inertial target trace used by the linear weapons.
  for(let i=0;i<7;i++){
    if(!inReach(point))return null;
    arc=ballisticArc(origin,point,volley.speed,w.gravity);
    if(!arc)return null;
    if(i===6)break;
    point=leadPoint(target,velocity,arc.seconds);
    const ground=terrainHeight(point,run.stage);
    point.y=airborne?Math.max(ground,point.y):ground;
  }
  const ground=terrainHeight(point,run.stage);
  return {point,...arc,impactPrediction:{ground:{x:point.x,y:ground,z:point.z},radius:w.blastRadius,
    air:airborne?{center:point,radius:w.blastRadius}:null}};
}

// Return Line pressure is budgeted by a full burst, not by a single tracer.
// Light shots can keep reading a pilot until release. They never turn in flight.
export function patrolBurst(run,u,origin,volley,target){
  const fan=u.type==='spam',speed=fan?122:158;
  const point=center(target),eta=Math.min(.72,distance(origin,point)/speed);
  const lead=eta*(fan?.87:.96);
  point.x+=target.vx*lead;point.z+=target.vz*lead;point.y+=target.vy*lead;
  const range=distance(point,origin),d=unit(point.x-origin.x,point.y-origin.y,point.z-origin.z);
  const yaw=Math.atan2(d.x,-d.z),lateral=clamp(3.8/Math.max(1,range),.028,.15);
  const damage=clamp(Math.round((volley.damage??u.spec.damage)*(fan?.18:.36)),fan?46:78,fan?72:122);
  const emit=(offset,multiplier)=>{
    const dir=offset?unit(d.x+Math.cos(yaw)*offset,d.y,d.z+Math.sin(yaw)*offset):d;
    const shot=run.shot('enemy',origin,dir,speed,Math.round(damage*multiplier),fan?22:36,volley.reach,'enemy',null,0);
    shot.ownerId=u.id;shot.pressure=fan?'screen':'tap';return shot;
  };
  const main=emit(0,1);
  if(fan){emit(-lateral,.68);emit(lateral,.68);}
  return main;
}

// One patch at a time for the entire encounter. It is fixed to the visible
// floor when warned. Leaving it or climbing clears every subsequent pulse.
export function markPressureFloor(run,u){
  const a=run.actor,now=run.time;
  if(!run.stage.sounding||run.stage.episode<2||run.combatComplete||run.cinematic||a.hp<=0||
     u.hp<=0||u.inbound||u.departed||u.departing||u.faction!=='enemy'||u.stagger>0||
     u.intro&&!u.intro.ended||u.duelCombat?.attack||u.aim||u.bossOpeningUntil>now||
     (run.pressureReady??0)>now)return;
  // On the rescue bridge the moving train itself is the escape corridor.
  // Introduce area pressure first on fixed patrols, then on later aces.
  if(!['bulwark','battery','track'].includes(u.type)&&(run.stage.episode<9||(!u.spec.ace&&!u.spec.customDuel)))return;
  if(u.fieldReady==null){u.fieldReady=now+(u.spec.boss?5.6:3.8);return;}
  if(now<u.fieldReady)return;
  u.fieldReady=now+.35;
  const origin=center(u),point=center(a);
  if(distance(origin,point)>105||wallEntry(origin,point,run.stage)!==Infinity)return;
  const floor=terrainHeight(a,run.stage);
  if(!Number.isFinite(floor)||a.y-floor>8||a.y<floor-1)return;
  const boss=!!(u.spec.ace||u.spec.customDuel),radius=boss?14:11;
  const pos={x:a.x,y:floor+.05,z:a.z},high=pos.y+9;
  const damage=boss?410:305;
  run.pressureReady=now+(boss?10.8:13.4);u.fieldReady=run.pressureReady;
  run.hazards.push({id:++run.serial,ownerId:u.id,kind:'blast',pressure:'zone',age:boss?-.86:-1.12,
    life:1.22,radius,pos,high,impact:72,damage,sustainDamage:damage,tickInterval:.48,nextTick:0,hit:new Set()});
  run.emit('warning',{id:u.id,kind:'blast',name:'집중 포화',pos,windup:boss?.86:1.12,announcedDamage:damage*3});
}
export function pressureAlert(r){
  const a=r.actor;
  for(const h of r.hazards??[]){
    if(h.pressure==='zone'&&a.y<h.high&&Math.hypot(a.x-h.pos.x,a.z-h.pos.z)<h.radius+a.radius*.4)
      return {text:'집중 포화　·　범위 이탈',danger:true};
  }
  return null;
}

export function fireEnemyProjectile(run,u,origin,point,volley,target,plan=null){
  const w=volley.weapon;
  const d=plan?.direction??unit(point.x-origin.x,point.y-origin.y,point.z-origin.z);
  const soundingFan=Boolean(run.stage?.sounding&&!u.emplacement&&!u.spec?.boss&&!plan&&!w?.turnRate);
  if(soundingFan&&!w&&!u.squadron&&target===run.actor&&(u.type==='spam'||u.type==='drone'))
    return patrolBurst(run,u,origin,volley,target);
  if(soundingFan&&u.type==='bulwark'){
    const baseYaw=Math.atan2(d.x,-d.z),pitch=Math.asin(Math.max(-1,Math.min(1,d.y)));
    const baseDmg=Math.round((volley.damage??u.spec.damage)*.58),baseImp=Math.round((volley.impact??120)*.62);
    let centerShot=null;
    for(const offset of [-.12,0,.12]){
      const yaw=baseYaw+offset;
      const fd={x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
      const s=run.shot('enemy',origin,fd,Math.max(58,volley.speed*.80),baseDmg,baseImp,volley.reach,'barrage',null,0,0,w);
      s.ownerId=u.id;s.smokeTrail=true;
      if(offset===0)centerShot=s;
    }
    return centerShot;
  }
  const speed=soundingFan?Math.max(58,volley.speed*.84):volley.speed;
  const shot=run.shot('enemy',origin,d,speed,volley.damage??u.spec.damage,volley.impact,volley.reach,
    'enemy',w?.turnRate?target.id:null,0,0,w);
  shot.ownerId=u.id;
  if(soundingFan&&(u.type==='spam'||u.type==='drone')){
    const baseYaw=Math.atan2(d.x,-d.z),pitch=Math.asin(Math.max(-1,Math.min(1,d.y)));
    const wingYaw=baseYaw+((u.aim?.rounds??0)%2===0?.075:-.075);
    const wd={x:Math.sin(wingYaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(wingYaw)*Math.cos(pitch)};
    const wing=run.shot('enemy',origin,wd,speed,Math.round((volley.damage??u.spec.damage)*.45),Math.round((volley.impact??95)*.45),volley.reach,'enemy',null,0,0,w);
    wing.ownerId=u.id;
  }
  if(plan){
    shot.life=plan.seconds;
    shot.timedBlast=Boolean(plan.impactPrediction?.air);
    if(plan.impactPrediction)shot.impactPrediction=plan.impactPrediction;
  }
  if(u.squadron)shot.squadron=true;
  return shot;
}
