import {bearing,boxEntry,center,clamp,distance,ease,flightCeiling,horizontal,moveBody,terrainHeight,unit,wallEntry,wrap} from './space.mjs';
import {volleySlot} from './formation-action.mjs';

export function makeFlightPlan(u){
  return {side:Math.sin(u.seed)>0?1:-1,leg:0,until:0,level:u.y,range:u.spec.range,
    dash:0,dashX:0,dashZ:0,ready:1.2+u.seed*.3,climb:0,clearance:0,detour:[],stuck:0,exposed:0};
}

// Find the face that stopped the hull. A mech can climb over a low roof.
// A gate taller than the flight ceiling requires going around its nearest open end.
function avoidObstacle(run,u,vx,vz,lift){
  const m=u.flight,stage=run.stage,speed=Math.hypot(vx,vz);
  if(speed<1)return;
  const start={x:u.x,y:u.y+.5,z:u.z},end={x:u.x+vx/speed*9,y:start.y,z:u.z+vz/speed*9};
  let obstacle=null,nearest=Infinity;
  for(const box of stage.blocks){
    const t=boxEntry(start,end,box,u.radius*.64+.15);
    if(t<nearest){nearest=t;obstacle=box;}
  }
  if(!obstacle)return;
  const b=obstacle,margin=u.radius+3;
  m.dash=0;
  if(b.h+1.5<stage.limits.ceiling){
    m.clearance=b.h+1.5;
    m.climb=Math.max(1.65,(m.clearance-u.y)/lift+1.4);
    return;
  }
  const dx=u.x-b.x,dz=u.z-b.z,onX=Math.abs(dx)/(b.w/2)>Math.abs(dz)/(b.d/2);
  const face=onX?'x':'z',side=onX?'z':'x';
  const halfFace=(onX?b.w:b.d)/2+margin,halfSide=(onX?b.d:b.w)/2+margin;
  const normal=Math.sign(u[face]-b[face])||1;
  let best=Infinity;
  for(const sign of [-1,1]){
    const around=b[side]+sign*halfSide;
    if(Math.abs(around)>stage.limits[side]-u.radius)continue;
    const near={[face]:b[face]+normal*halfFace,[side]:around};
    const far={[face]:b[face]-normal*halfFace,[side]:around};
    const cost=horizontal(u,near)+horizontal(far,run.actor);
    if(cost<best){best=cost;m.detour=[near,far];}
  }
}

// A pilot commits to an intercept, an orbit or a breakaway for a few seconds.
// Flight is integrated through the same terrain and collision model as the player's.
export function flyEnemy(run,u,dt){
  const a=run.actor,s=u.spec,m=u.flight,drone=s.flightRole==='interceptor',heavy=s.flightRole==='heavy';
  const path=s.boss?.flight;
  const dist=horizontal(u,a),dir=bearing(u,a),forwardX=Math.sin(dir),forwardZ=-Math.cos(dir);
  const turning=u.pattern?u.castYaw:dir;
  const yawError=wrap(turning-u.yaw),turnLimit=(heavy?1.35:4.6)*dt;
  u.yaw=wrap(u.yaw+clamp(yawError,-turnLimit,turnLimit));
  if(path&&u.pattern){u.vx=0;u.vy=0;u.vz=0;return;}
  m.until-=dt;m.ready-=dt;m.exposed=Math.max(0,m.exposed-dt);
  if(m.until<=0){
    m.leg++;if(m.leg%3!==0)m.side*=-1;
    m.until=(heavy?2.7:1.65)+run.random()*1.35;
    const rank=u.formation?(u.formationSlot%4):0;
    m.range=(s.range+rank*13)*(m.leg%3===1?.60:m.leg%3===2?1.14:.85);
    const offset=(drone?(m.leg%2===0?-9:13):heavy?(m.leg%3===0?11:-10):(m.leg%3===1?9:-11))+rank*4;
    m.level=clamp((drone?Math.max(10,a.y):a.y*.72)+offset,drone?5:0,run.stage.limits.ceiling-2);
    if(path){
      const leg=path[(m.leg-1)%path.length];
      m.action=leg.action;m.until=leg.seconds;m.range=leg.range;m.pace=leg.pace;
      m.level=clamp(a.y+leg.height,heavy?0:2,run.stage.limits.ceiling-2);
    }
  }
  const chasing=dist>m.range+17;
  const willBreak=!u.pattern&&!u.aim&&!m.detour.length&&m.ready<=0&&(u.hurt>0||chasing||dist<m.range*.8);
  if(willBreak){
    const radial=chasing?.85:dist<14?-.8:.10;
    const dash=unit(forwardX*radial-forwardZ*m.side,0,forwardZ*radial+forwardX*m.side);
    m.dashX=dash.x;m.dashZ=dash.z;m.dash=heavy?.44:.34;m.ready=(heavy?4.4:2.6)+run.random()*2.1;
    run.emit('enemyBoost',{id:u.id,pos:center(u),dx:dash.x,dz:dash.z,heavy});
  }
  const radial=clamp((dist-m.range)/15,-1,1);
  const tangent=(m.action==='dive'?.22:chasing?.34:u.aim?.40:1)*m.side;
  let vx=forwardX*radial-forwardZ*tangent,vz=forwardZ*radial+forwardX*tangent;
  if(m.detour.length){
    if(horizontal(u,m.detour[0])<3.5)m.detour.shift();
    if(m.detour.length){
      const next=m.detour[0],len=Math.max(1,horizontal(u,next));
      vx=(next.x-u.x)/len;vz=(next.z-u.z)/len;
    }
  }
  const edgeX=run.stage.limits.x-u.radius-9,edgeZ=run.stage.limits.z-u.radius-9;
  if(Math.abs(u.x)>edgeX&&vx*u.x>0)vx=-Math.sign(u.x)*.8;
  if(Math.abs(u.z)>edgeZ&&vz*u.z>0)vz=-Math.sign(u.z)*.8;
  const speed=s.speed*(m.pace??1)*(u.pattern?0:m.exposed>0?.38:u.aim?.67:1);
  const normal=Math.max(1,Math.hypot(vx,vz));vx=vx/normal*speed;vz=vz/normal*speed;
  if(m.dash>0&&!u.pattern){const v=s.speed*(heavy?3.3:2.8);vx=m.dashX*v;vz=m.dashZ*v;}
  m.dash=Math.max(0,m.dash-dt);
  if(u.pattern){u.vx=0;u.vz=0;u.vy=0;return;}
  const inertia=heavy?3.65:s.model==='spam'?4.35:5.2;
  const filter=ease(m.dash>0?(heavy?10.8:18):inertia,dt);
  u.vx+=(vx-u.vx)*filter;u.vz+=(vz-u.vz)*filter;
  const ox=u.x,oz=u.z;moveBody(u,u.vx,u.vz,dt,run.stage);
  const desired=Math.hypot(u.vx,u.vz)*dt,actual=Math.hypot(u.x-ox,u.z-oz);
  m.stuck=desired>.075&&actual<desired*(chasing?.60:.28)?m.stuck+dt:Math.max(0,m.stuck-dt);
  const lift=m.action==='dive'?32:drone?19:heavy?12:16;
  if(m.stuck>.19){avoidObstacle(run,u,u.vx,u.vz,lift);m.stuck=0;}
  m.climb=Math.max(0,m.climb-dt);
  const goal=m.climb?Math.max(m.level,m.clearance):m.level,floor=terrainHeight(u,run.stage);
  const vy=clamp((goal-u.y)*2.5,-lift,lift);u.vy+=(vy-u.vy)*ease(5,dt);
  const ceiling=flightCeiling(u,run.stage);
  u.y=clamp(u.y+u.vy*dt,floor,ceiling);
  if((u.y===floor&&u.vy<0)||(u.y===ceiling&&u.vy>0))u.vy=0;
}

const singleShot={reach:120,windup:.6,count:1,interval:.15,speed:55,impact:50};
export function updateVolley(run,u,dt,v=u.spec.volley||singleShot){
  const s=u.spec,origin=center(u);
  const protectedUnit=!v.ray&&run.story&&run.units.find(v=>v.hp>0&&!v.departed&&v.faction==='ally'&&horizontal(u,v)<Math.min(65,horizontal(u,run.actor)*.84));
  const a=protectedUnit||run.actor;
  u.cool-=dt;
  if(!u.aim){
    if(u.cool>0||u.flight.dash>.04||distance(origin,center(a))>v.reach||!volleySlot(run,u)||!run.visible(u,a))return;
    const target=center(a),lead=Math.min(.52,distance(origin,target)/v.speed)*.70;
    target.x+=a.vx*lead;target.y+=a.vy*lead;target.z+=a.vz*lead;
    u.aim={point:target,left:v.windup,rounds:v.count,volley:v};
    if(v.ray)run.emit('counterAim',{id:u.id,pos:origin});
    return;
  }
  const aim=u.aim;aim.left-=dt;
  if(aim.left>0)return;
  // The warning and every round in the salvo share one world-space aim point.
  if(wallEntry(origin,aim.point,run.stage)===Infinity){
    const d=unit(aim.point.x-origin.x,aim.point.y-origin.y,aim.point.z-origin.z);
    if(v.ray&&!v.bolt){
      const end={x:origin.x+d.x*v.reach,y:origin.y+d.y*v.reach,z:origin.z+d.z*v.reach};
      const radius=.62,h=run.trace(origin,end,[a],radius);
      if(h.body)run.hit(a,v.damage,v.impact,'enemy',h.pos,undefined,'sweep',origin);
      run.emit('enemyRay',{pos:origin,end:h.pos,diameter:2*radius});
    }else{
      const shot=run.shot('enemy',origin,d,v.speed,v.damage??s.damage,v.impact,v.reach,'enemy',null,0);
      shot.ownerId=u.id;
    }
    run.emit('enemyFire',{id:u.id,pos:origin,dir:d,action:v.ray?'beam':u.spec.flightRole==='heavy'?'nova':'rapid'});
  }
  if(--aim.rounds>0)aim.left=v.interval;
  else{u.aim=null;if(v.ray&&u.spec.boss)u.counterReady=false;else u.cool=s.cycle*(.88+run.random()*.25);}
}

export function facesProjector(u,origin){
  const p=center(u),dx=origin.x-p.x,dz=origin.z-p.z,span=Math.max(.01,Math.hypot(dx,dz));
  return u.stagger<=0&&dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw)>span*.48&&Math.abs(origin.y-p.y)<span*.64;
}

export function frontalGuard(u,origin){
  const guard=u.spec?.guard;
  if(!guard||!origin||u.stagger>0||u.flight.exposed>0||u.pattern?.kind==='heal')return false;
  const p=center(u),dx=origin.x-p.x,dy=origin.y-p.y,dz=origin.z-p.z;
  const flat=Math.hypot(dx,dz);
  return flat>.01&&dy<flat*guard.upperSlope&&(dx*Math.sin(u.yaw)-dz*Math.cos(u.yaw))>flat*guard.frontCos;
}
