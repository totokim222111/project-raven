import {movementScale} from './assault-drive.mjs';
import {at,bearing,boxEntry,center,clamp,distance,flightCeiling,forSolidsAlong,horizontal,solidEntry,sphereEntry,terrainHeight,unit,wallEntry} from './space.mjs';
import {facesProjector} from './enemy-flight.mjs';

const direction=(yaw,pitch)=>({x:Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)});
const toward=(a,b)=>unit(b.x-a.x,b.y-a.y,b.z-a.z);
const extend=(p,d,length)=>({x:p.x+d.x*length,y:p.y+d.y*length,z:p.z+d.z*length});
const targetOf=(run,u)=>u.rivalId?run.units.find(other=>other.id===u.rivalId&&other.hp>0&&!other.departed):run.actor;

function predictedPoint(target,actor,seconds,cap=26){
  const scale=Math.min(seconds,cap/Math.max(1,Math.hypot(actor.vx,actor.vy,actor.vz)));
  return {x:target.x+actor.vx*scale,y:Math.max(.4,target.y+actor.vy*scale*.58),z:target.z+actor.vz*scale};
}
function straightLane(stage,origin,direction,length,delay,radius){
  const end=extend(origin,direction,length);
  return {from:origin,to:at(origin,end,Math.min(1,wallEntry(origin,end,stage))),delay,radius};
}

// Cast a box matching the golem's chest, head and waist through the level before displaying its rush.
function chargeLane(stage,u,p,target){
  const from=u.castOrigin,d=toward(from,target),yaw=bearing(from,target);
  const pitch=clamp(Math.asin(d.y),-.54,.55);
  const length=Math.min(p.reach,Math.max(18,distance(from,target)+12));
  const end=extend(from,direction(yaw,pitch),length);
  end.x=clamp(end.x,-stage.limits.x+u.radius,stage.limits.x-u.radius);
  end.z=clamp(end.z,-stage.limits.z+u.radius,stage.limits.z-u.radius);
  end.y=clamp(end.y,u.center,stage.limits.ceiling+u.center);
  let stop=1;
  const pad=u.radius*.64;
  // COLLIDE-1: every collider shape, hull inflated by the body pad and centre height.
  forSolidsAlong(stage,from,end,pad,r=>{
    const contact=solidEntry(from,end,r,pad,u.center-.12);
    if(contact<stop)stop=Math.max(0,contact-.002);
  });
  return {from,to:at(from,end,stop),delay:0,radius:p.radius};
}

function plotCast(run,u,p,remaining=p.windup){
  const a=targetOf(run,u),origin=center(u),target=center(a),limits=run.stage.limits;
  u.castOrigin=origin;u.castYaw=bearing(u,a);u.castPitch=Math.atan2(target.y-origin.y,horizontal(u,a));
  u.castGround=terrainHeight(u,run.stage);
  if(p.planeHeight!=null){origin.y=u.castGround+p.planeHeight;u.castPitch=0;}
  u.lanes=[];u.marks=[];
  if(p.donate)u.channelTargetId=offeringTarget(run,u)?.id;
  if(p.kind==='mortar'||p.kind==='rain'){
    const heading=p.trackHeading&&Math.hypot(a.vx,a.vz)>2?Math.atan2(a.vx,-a.vz):u.castYaw;
    const sn=Math.sin(heading),cs=Math.cos(heading);
    for(let n=0;n<p.count;n++){
      const angle=n*2.39996+u.seed,r=n?Math.sqrt(n)*5.8:0;
      const aim=predictedPoint(target,a,p.lookAhead??(.12+n/Math.max(1,p.count-1)*remaining*.82));
      const point=p.marks?.[n];
      const dx=point?point[0]*cs+point[1]*sn:Math.cos(angle)*r;
      const dz=point?point[0]*sn-point[1]*cs:Math.sin(angle)*r;
      const x=clamp(aim.x+dx,-limits.x,limits.x),z=clamp(aim.z+dz,-limits.z,limits.z);
      const y=terrainHeight({x,z,y:Infinity,radius:0},run.stage);
      u.marks.push({x,y,z});
    }
  }else if(p.kind==='charge'){
    u.lanes=[chargeLane(run.stage,u,p,predictedPoint(target,a,p.windup*.64,17))];
  }else if(p.kind==='laserTrain'){
    for(let n=0;n<p.count;n++){
      const fraction=p.count===1?.5:n/(p.count-1),aim=predictedPoint(target,a,remaining*(.32+fraction*.78));
      const lane=p.lanes?.[n];
      let from=origin;
      if(lane&&(lane[0]||lane[1])){
        const socket={x:origin.x+Math.cos(u.castYaw)*lane[0],y:origin.y+lane[1],z:origin.z+Math.sin(u.castYaw)*lane[0]};
        from=at(origin,socket,Math.min(1,wallEntry(origin,socket,run.stage))*.98);
      }
      const yaw=bearing(from,aim)+(lane?.[2]??(fraction-.5)*p.arc);
      const pitch=Math.atan2(aim.y-from.y,horizontal(from,aim))+(lane?.[3]??0);
      u.lanes.push(straightLane(run.stage,from,direction(yaw,pitch),p.reach,n*p.interval,p.radius));
    }
  }else if(p.kind==='barrage'||p.kind==='missile'){
    const width=p.count/(p.ranks?.length??1);
    for(let n=0;n<p.count;n++){
      const rank=p.ranks?.[Math.floor(n/width)],column=n%width;
      const fraction=width===1 ? .5 : column/(width-1),side=n%2?1:-1;
      const fan=(fraction-.5)*p.arc+(rank?.yaw??0);
      const aim=predictedPoint(target,a,remaining*(.43+fraction*.69));
      const shoulder=extend(origin,{x:Math.cos(u.castYaw)*side,y:.46,z:Math.sin(u.castYaw)*side},2.65);
      const pos=at(origin,shoulder,Math.min(1,wallEntry(origin,shoulder,run.stage))*.97);
      const targetPitch=Math.atan2(aim.y-pos.y,horizontal(pos,aim));
      const lift=rank?.pitch??(p.kind==='missile'||n%2===0 ? .17 : .07);
      const pitch=p.levelShot?0:clamp(targetPitch+lift,-1.35,1.35),delay=(rank?.delay??0)+column*p.interval;
      u.lanes.push(straightLane(run.stage,pos,direction(bearing(pos,aim)+fan,pitch),29,delay,p.blastRadius??.35));
    }
  }
}

function prepareRack(run,u,p){
  const rack=u.spec.boss.rack;
  if(!rack||u.bossPhase<2||run.time-(u.lastRack??-Infinity)<rack.cycle)return null;
  const mainRay=p.kind==='sweep'||p.kind==='laserTrain',mainGround=p.kind==='mortar'||p.kind==='rain';
  if((!mainRay&&!(rack.guided&&mainGround))||p.name===rack.weapon.name)return null;
  const foe=targetOf(run,u),origin=u.castOrigin,target=center(foe);
  // Alternating racks launch from the marked sockets. Guidance ends before
  // impact, allowing a late crossing boost or a change of altitude.
  const count=u.bossPhase===2?Math.max(2,rack.count-2):rack.count,lanes=[],marks=[];
  for(let i=0;i<count;i++){
    const yaw=u.yaw+(i+.5)*Math.PI*2/count,delay=(i%2)*.46+Math.floor(i/2)*.10;
    if(rack.guided){
      const radial=direction(yaw,i%2?.47:.18),socket=extend(origin,radial,u.radius*.77);
      const from=at(origin,socket,Math.min(1,wallEntry(origin,socket,run.stage))*.97);
      lanes.push(straightLane(run.stage,from,radial,19,delay,.33));
    }else{
      const aim=predictedPoint(target,foe,.52,16),across=(i-(count-1)*.5)*11;
      const x=clamp(aim.x+Math.cos(u.castYaw)*across,-run.stage.limits.x,run.stage.limits.x);
      const z=clamp(aim.z+Math.sin(u.castYaw)*across,-run.stage.limits.z,run.stage.limits.z);
      const y=terrainHeight({x,z,y:Infinity,radius:0},run.stage);
      marks.push({x,y,z,high:y+8,delay:.42+i*.18});
    }
  }
  u.lastRack=run.time;return {weapon:rack.weapon,lanes,marks};
}

function phaseSpec(spec,u){
  if(spec.phases)return spec.phases[u.bossPhase-1];
  return {rotation:u.angry?spec.enraged??spec.rotation:spec.rotation,recovery:u.angry?.78:1,opening:u.angry?.60:.83};
}
function risePhase(run,u,spec){
  const ratio=u.hp/u.maxHp,old=u.bossPhase;
  if(spec.phases){
    while(u.bossPhase<spec.phases.length&&ratio<=spec.phases[u.bossPhase].at)u.bossPhase++;
  }else if(spec.threshold&&ratio<=spec.threshold)u.bossPhase=Math.max(2,old);
  if(u.bossPhase===old)return;
  u.angry=true;u.phaseOpening=true;u.step=0;u.queuedCasts=null;u.recovery=Math.min(u.recovery,.4);
  for(let phase=old+1;phase<=u.bossPhase;phase++)run.emit('bossPhase',{id:u.id,phase,pos:center(u)});
  if(old===1){if(!u.spec.fieldBoss)run.radio('enrage');run.emit('enrage',{id:u.id,phase:u.bossPhase,pos:center(u)});}
}

function selectPattern(run,u,spec,tier,range){
  if(u.queuedCasts?.length)return spec.patterns[u.queuedCasts.shift()];
  if(spec.heal&&!u.phaseOpening&&u.hp/u.maxHp<(spec.healBelow??.67)&&run.time-u.lastHeal>(spec.healCooldown??26)){
    u.lastHeal=run.time;return spec.patterns[spec.heal];
  }
  if(!u.phaseOpening&&spec.diveWeapon&&u.flight.action==='dive'&&run.time-(u.lastDive??-Infinity)>10){
    const p=spec.patterns[spec.diveWeapon];
    if(range<Math.min(p.maxDistance??Infinity,p.reach*.88)){u.lastDive=run.time;return p;}
  }
  if(!u.phaseOpening&&spec.pressure&&u.openLane>1.45&&run.time-(u.lastPressure??-Infinity)>4.2){
    u.lastPressure=run.time;return spec.pressure;
  }
  // When the pilot circles on the deck for several seconds, sweep the floor and give them a reason to climb.
  const wave=spec.patterns.storm??(spec.pressure&&Object.values(spec.patterns).find(p=>p.kind==='ring'));
  if(!u.phaseOpening&&wave?.kind==='ring'&&u.deckStrafe>2.1&&run.time-(u.lastWaveAt??-Infinity)>9&&
     range<wave.reach*.88&&Math.abs(targetOf(run,u).y-terrainHeight(u,run.stage))<wave.height+1){
    return wave;
  }
  const seq=tier.rotation;
  if(!seq?.length)return null;
  for(let n=0;n<seq.length;n++){
    const p=spec.patterns[seq[u.step++%seq.length]];
    if(!p||p.maxDistance&&range>p.maxDistance)continue;
    u.phaseOpening=false;return p;
  }
  return null;
}

function openCore(u,seconds){
  u.flight.exposed=Math.max(u.flight.exposed,seconds);
  u.counterReady=true;u.cool=0;
}

// Hull-mounted equipment also operates in training arenas without campaign flags.
export function bossArmorDamage(run,u,action,damage,source){
  if(u.spec.model==='rival-minimax'&&action){
    if(u.copied===action)damage*=.30;
    else{u.copied=action;u.flash=.18;}
  }
  if(u.shieldUntil>run.time&&facesProjector(u,source??center(run.actor)))damage*=u.spec.projectorDamage??.32;
  return damage;
}

export function interruptBoss(run,u){
  const pending=h=>h.ownerId===u.id&&h.age<0&&(h.kind==='laser'||h.kind==='launcher'||h.auxiliary);
  if(u.pattern||u.bossMotion||run.hazards.some(pending))run.emit('interrupt',{id:u.id,pos:center(u)});
  for(let i=run.hazards.length-1;i>=0;i--)if(pending(run.hazards[i]))run.hazards.splice(i,1);
  u.pattern=null;u.supportCast=null;u.bossMotion=null;u.openAfter=0;u.queuedCasts=null;u.channelTargetId=null;u.shieldUntil=0;
  // An ACS break already exposes the hull for the entire stagger. A broken healing channel
  // has its own recovery opening even when the attacker did not overwhelm the ACS.
  if(u.stagger>0){u.flight.exposed=0;u.counterReady=true;u.cool=0;u.recovery=.72;}
  else{u.recovery=2.1;openCore(u,1.05);}
}

function rush(run,u,dt){
  const m=u.bossMotion,from=center(u);
  m.elapsed=Math.min(m.duration,m.elapsed+dt);
  const next=at(m.from,m.to,m.elapsed/m.duration);
  u.x=next.x;u.z=next.z;u.y=clamp(next.y-u.center,terrainHeight(u,run.stage),flightCeiling(u,run.stage));
  const a=targetOf(run,u),end=center(u),t=sphereEntry(from,end,center(a),m.radius+a.radius);
  if(!m.hit&&Number.isFinite(t)&&wallEntry(from,center(a),run.stage)===Infinity){
    m.hit=true;run.hit(a,m.damage,m.impact,u.rivalId?'third':'enemy',center(a),undefined,'charge',at(from,end,t));
  }
  if(m.elapsed>=m.duration){
    u.bossMotion=null;u.vx=u.vy=u.vz=0;u.openAfter=0;openCore(u,u.coreWindow);
  }else{
    u.vx=(end.x-from.x)/dt;u.vy=(end.y-from.y)/dt;u.vz=(end.z-from.z)/dt;
  }
}

// Each boss chooses its own cast; another committed boss owns the warning channel briefly.
export function canCommitBoss(run,u){
  for(const other of run.units){
    if(other===u||other.departed||other.faction==='ally'||other.faction==='neutral'||!other.spec.boss||other.hp<=0||other.spec.fieldBoss&&other.station&&!other.guardAlert)continue;
    if(other.aim?.volley?.ray||other.pattern||other.bossMotion||run.time-(other.lastWarningAt??-Infinity)<1.0)return false;
  }
  return true;
}

export function advanceBoss(run,u,dt){
  const spec=u.spec.boss;
  if(!spec?.patterns||u.hp<=0)return;
  if(u.shieldUntil&&u.shieldUntil<=run.time)u.shieldUntil=0;
  risePhase(run,u,spec);
  const a=targetOf(run,u);
  if(!a){interruptBoss(run,u);return;}
  if(spec.pressure){
    const dx=a.x-u.x,dz=a.z-u.z,r=Math.max(1,Math.hypot(dx,dz));
    const across=Math.abs(a.vx*dz-a.vz*dx)/r,rate=Math.hypot(across,a.vy);
    u.openLane=rate<8.5&&r<135?(u.openLane??0)+dt:Math.max(0,(u.openLane??0)-3.8*dt);
  }
  u.deckStrafe=a.grounded&&Math.hypot(a.vx,a.vz)>12?(u.deckStrafe??0)+dt:0;
  const tier=phaseSpec(spec,u);
  if(u.bossMotion){u.recovery=Math.max(0,u.recovery-dt);rush(run,u,dt);return;}
  if(u.openAfter>0){
    u.openAfter=Math.max(0,u.openAfter-dt);
    if(u.openAfter===0)openCore(u,u.coreWindow);
  }
  if(u.pattern){
    const elapsed=u.phase,p=u.pattern;
    u.phase+=dt;
    if(p.aimFreeze&&elapsed<p.windup-p.aimFreeze&&(u.phase>=u.nextAimAt||u.phase>=p.windup-p.aimFreeze)){
      const remaining=Math.max(p.aimFreeze,p.windup-u.phase);
      plotCast(run,u,p,remaining);u.nextAimAt=u.phase+.08;
    }
    if(u.phase+1e-9>=u.pattern.windup){
      const p=u.pattern;run.executePattern(u);u.pattern=null;
      if(p.links&&u.castPhase===u.bossPhase)u.queuedCasts=p.links.slice();
      const linked=u.queuedCasts?.length>0;
      u.recovery=p.active+(linked?.24:p.recovery*tier.recovery);u.openAfter=linked?0:p.active;u.coreWindow=tier.opening;
    }
    return;
  }
  u.recovery-=dt;
  const range=distance(center(u),center(a));
  if(u.recovery>0||u.aim||range>(spec.engageRange??158))return;
  if(!canCommitBoss(run,u)){u.recovery=.14;return;}
  const p=selectPattern(run,u,spec,tier,range);
  if(!p)return;
  if(p.kind==='ring'){u.lastWaveAt=run.time;u.deckStrafe=0;}
  u.pattern=p;u.castPhase=u.bossPhase;u.phase=0;u.nextAimAt=.08;u.channelDamage=0;u.lastWarningAt=run.time;plotCast(run,u,p);
  u.supportCast=prepareRack(run,u,p);
  run.emit('warning',{id:u.id,kind:p.kind,name:p.name,variant:p.variant,pos:u.castOrigin,windup:p.windup,aimFreeze:p.aimFreeze,phase:u.bossPhase,lanes:u.lanes,marks:u.marks,support:u.supportCast});
}

export function releaseBossAttack(run,u){
  const p=u.pattern,pos=u.castOrigin;
  const hazard=values=>run.hazards.push({id:++run.serial,ownerId:u.id,foeId:u.rivalId,hit:new Set(),...values});
  run.emit('bossFire',{id:u.id,kind:p.kind,name:p.variant||p.name,pos,dir:direction(u.castYaw??u.yaw,u.castPitch??0),phase:u.bossPhase});
  if(u.supportCast){
    const {weapon,lanes,marks}=u.supportCast;u.supportCast=null;
    for(const lane of lanes)hazard({kind:'launcher',pos:lane.from,end:lane.to,age:-lane.delay,life:0,weapon});
    for(const mark of marks)hazard({kind:'blast',pos:mark,age:-mark.delay,life:.34,radius:weapon.radius,damage:weapon.damage,
      impact:weapon.impact,high:mark.y+8,auxiliary:true});
  }
  if(p.forkLife&&!u.forked){
    // These two short-lived projections never enter the named kill list or pay a bounty.
    u.forked=true;
    const copies=[];
    for(const sign of [-1,1]){
      const to={x:pos.x+Math.cos(u.castYaw)*sign*9,y:pos.y+3,z:pos.z+Math.sin(u.castYaw)*sign*9};
      if(Math.abs(to.x)>run.stage.limits.x-3||Math.abs(to.z)>run.stage.limits.z-3||wallEntry(pos,to,run.stage)!==Infinity)continue;
      copies.push({id:u.id+'-fork-'+copies.length,type:'파생 라마',x:to.x,z:to.z,altitude:Math.max(0,to.y-2.05),role:'projection',
        faction:'enemy',forkedBy:u.id,forkUntil:run.time+p.forkLife});
    }
    if(copies.length)run.spawnFlight({id:u.waveId,units:copies});
  }
  if(p.kind==='heal'){
    if(p.shieldSeconds){u.shieldUntil=run.time+p.shieldSeconds;return;}
    if(p.donate){
      const other=run.units.find(v=>v.id===u.channelTargetId&&v.hp>0&&!v.departed&&run.visible(u,v));
      if(other){
        other.hp=Math.min(other.maxHp,other.hp+other.maxHp*p.donate);
        run.emit('bossBeam',{id:u.id,pos,end:center(other),width:.6,life:.48});
        run.emit('repair',{id:other.id,pos:center(other)});
      }
      return;
    }
    u.hp=Math.min(u.maxHp,u.hp+u.maxHp*p.restore);run.emit('repair',{id:u.id,pos});return;
  }
  if(p.kind==='mortar'||p.kind==='rain'){
    for(const [n,mark] of u.marks.entries()){
      hazard({kind:'blast',pos:mark,age:-(p.delays?.[n]??n*(p.interval??.105)),life:.4,radius:p.radius,damage:p.damage,
        high:p.kind==='rain'?run.stage.limits.ceiling+run.actor.center+1:mark.y+8,column:p.kind==='rain'});
    }
  }else if(p.kind==='charge'){
    const lane=u.lanes[0],duration=Math.max(.016,distance(lane.from,lane.to)/(p.speed*(run.frame?.ravenFlight?movementScale:1)));
    u.bossMotion={...lane,duration,elapsed:0,hit:false,damage:p.damage,impact:p.impact};
    run.emit('bossDash',{id:u.id,pos:lane.from,end:lane.to,life:duration,radius:p.radius});
  }else if(p.kind==='laserTrain'){
    for(const lane of u.lanes)hazard({kind:'laser',pos:lane.from,end:lane.to,age:-lane.delay,life:p.life,radius:lane.radius,damage:p.damage,impact:p.impact,leech:p.leech});
  }else if(p.kind==='barrage'||p.kind==='missile'){
    for(const lane of u.lanes)hazard({kind:'launcher',pos:lane.from,end:lane.to,age:-lane.delay,life:0,weapon:p});
  }else if(p.kind==='ring'){
    const ring=(low,high,delay)=>hazard({kind:p.kind,pos:{...pos,y:u.castGround+low},age:-delay,life:p.ringLife??p.active,reach:p.reach,damage:p.damage,high:u.castGround+high,width:p.width});
    if(p.bands)for(const band of p.bands)ring(...band);else ring(0,p.height,0);
  }else if(p.kind==='sweep'){
    hazard({kind:p.kind,pos,yaw:u.castYaw,pitch:u.castPitch,age:0,life:p.active,nextTick:0,tickInterval:p.tickInterval,
      sustainDamage:p.sustainDamage,reach:p.reach,damage:p.damage,arc:p.arc,pitchArc:p.pitchArc??0,radius:p.radius});
  }
}

// Only the three designated, orbiting heart units offer energy to one another.
function offeringTarget(run,u){
  let best=null;
  for(const other of run.units){
    if(other===u||other.spec.model!==u.spec.model||other.departed||other.hp<=0||
       distance(other,u)>100||!run.visible(u,other))continue;
    if(!best||other.hp/other.maxHp<best.hp/best.maxHp)best=other;
  }
  return best;
}

function launchFlyer(run,h){
  const p=h.weapon,dir=toward(h.pos,h.end);
  if(Math.hypot(dir.x,dir.y,dir.z)<.5)return;
  const shot=run.shot(h.foeId?'third':'enemy',h.pos,dir,p.speed,p.damage,p.impact,p.reach,p.kind,h.foeId??run.actor.id,0,0,p);
  shot.ownerId=h.ownerId;
  run.emit('bossMissile',{id:h.ownerId,pos:h.pos,dir,style:p.kind,radius:p.blastRadius??0});
}

// Cap turning by angle per second, enforce seeker cone, cumulative turn limit & tracking distance, then coast.
export function steerBossShot(p,actor,dt){
  const w=p.weapon,target=center(actor),separation=distance(p,target);
  if(w.ignitedSpeed&&p.age>=w.ignition&&p.speed!==w.ignitedSpeed){
    const scale=w.ignitedSpeed/p.speed;
    p.vx*=scale;p.vy*=scale;p.vz*=scale;p.speed=w.ignitedSpeed;
  }
  const termDist=w.terminalDistance??11;
  const maxSecs=w.guidanceSeconds??2.8;
  const trackLimit=w.trackingRange;
  if(separation<=termDist||p.age>=maxSecs||
     (trackLimit!=null&&p.launchOrigin&&(distance(p.launchOrigin,p)>=trackLimit||(p.traveled??0)>=trackLimit*1.25))){
    p.target=null;return;
  }
  if(p.age<(w.ignition??0))return;
  const deg=Math.PI/180;
  p.bossGuidance??={
    turned:0,
    maxTurn:(w.maxTurnAngle??72)*deg,
    seekerFov:(w.seekerFov??88)*deg
  };
  if(!turnProjectile(p,target,w.turnRate*(p.flightScale??1)*dt,p.bossGuidance))p.target=null;
}

export function turnProjectile(p,target,turn,limits=null){
  const v=unit(p.vx,p.vy,p.vz),d=toward(p,target),dot=clamp(v.x*d.x+v.y*d.y+v.z*d.z,-1,1);
  const angle=Math.acos(dot);
  if(limits){
    if(limits.seekerFov>0&&angle>limits.seekerFov)return false;
    const remaining=limits.maxTurn!=null?Math.max(0,limits.maxTurn-(limits.turned??0)):Infinity;
    if(remaining<=1e-6)return false;
    turn=Math.min(turn,remaining);
  }
  const actual=Math.min(angle,turn);
  let next=d;
  if(angle>turn){
    let side=unit(d.x-v.x*dot,d.y-v.y*dot,d.z-v.z*dot);
    if(Math.hypot(side.x,side.y,side.z)<.5)side=Math.abs(v.y)<.9?unit(-v.z,0,v.x):unit(v.y,-v.x,0);
    next={x:v.x*Math.cos(turn)+side.x*Math.sin(turn),y:v.y*Math.cos(turn)+side.y*Math.sin(turn),z:v.z*Math.cos(turn)+side.z*Math.sin(turn)};
  }
  p.vx=next.x*p.speed;p.vy=next.y*p.speed;p.vz=next.z*p.speed;
  if(limits&&limits.maxTurn!=null){
    limits.turned=(limits.turned??0)+actual;
    if(limits.turned>=limits.maxTurn-1e-6)return false;
  }
  return true;
}

export function advanceBossHazards(run,dt){
  for(let k=run.hazards.length-1;k>=0;k--){
    const h=run.hazards[k],last=h.age;h.age+=dt;
    const a=h.foeId?run.units.find(u=>u.id===h.foeId&&u.hp>0&&!u.departed):run.actor;
    if(!a){run.hazards.splice(k,1);continue;}
    if(h.age<0)continue;
    if(h.kind==='launcher'){launchFlyer(run,h);run.hazards.splice(k,1);continue;}
    if(!h.fired&&(h.kind==='blast'||h.kind==='laser')){
      h.fired=true;
      if(h.kind==='blast')run.emit('blast',{id:h.ownerId,ownerId:h.ownerId,owner:'enemy',pos:{...h.pos,y:h.pos.y+1},size:h.radius,radius:h.radius,high:h.high});
      else run.emit('bossBeam',{id:h.ownerId,pos:h.pos,end:h.end,width:h.radius,life:h.life});
    }
    const t=clamp(h.age/h.life,0,1);
    if(h.kind==='sweep'){
      const d=direction(h.yaw+(t-.50)*h.arc,h.pitch+(t-.50)*(h.pitchArc??0)),end=extend(h.pos,d,h.reach);
      h.end=at(h.pos,end,Math.min(1,wallEntry(h.pos,end,run.stage)));
    }
    const sustained=(h.kind==='sweep'||h.pressure==='zone')&&h.tickInterval&&h.age>=h.nextTick;
    if(a.hp>0&&(!h.hit.has(a.id)||sustained)){
      const point=center(a),range=horizontal(a,h.pos);
      let struck=false;
      if(h.kind==='blast'){
        const vertical=a.y+a.center>=h.pos.y&&a.y<h.high;
        const beside=range<h.radius+a.radius*.4;
        const origin=h.column?{x:point.x,y:h.high,z:point.z}:{...h.pos,y:h.pos.y+.18};
        struck=beside&&vertical&&wallEntry(origin,point,run.stage)===Infinity;
      }else if(h.kind==='ring'){
        const inner=Math.max(0,last/h.life)*h.reach,outer=t*h.reach;
        struck=range>=inner-h.width-a.radius*.5&&range<=outer+h.width+a.radius*.5&&a.y<h.high&&a.y+a.center>=h.pos.y&&
          wallEntry({...h.pos,y:h.pos.y+.28},point,run.stage)===Infinity;
      }else if(h.kind==='sweep'||h.kind==='laser'){
        struck=Number.isFinite(sphereEntry(h.pos,h.end,point,a.radius+h.radius))&&wallEntry(h.pos,point,run.stage)===Infinity;
      }
      if(struck){
        if(h.pressure==='zone'&&h.hit.has(a.id))
          run.emit('blast',{id:h.ownerId,ownerId:h.ownerId,owner:'enemy',pos:h.pos,size:h.radius*.45,radius:h.radius,high:h.high});
        const damage=h.hit.has(a.id)?h.sustainDamage:h.damage;
        h.hit.add(a.id);if(h.tickInterval)h.nextTick=h.age+h.tickInterval;
        const before=a.hp;
        run.hit(a,damage,h.impact??damage*.25,h.foeId?'third':'enemy',point,undefined,h.kind,h.pos,null,h.ownerId);
        if(h.leech&&a.hp<before){
          const owner=run.units.find(u=>u.id===h.ownerId&&u.hp>0&&!u.departed);
          if(owner){owner.hp=Math.min(owner.maxHp,owner.hp+(before-a.hp)*h.leech);run.emit('repair',{id:owner.id,pos:center(owner)});}
        }
      }
    }
    if(h.age>=h.life)run.hazards.splice(k,1);
  }
}
