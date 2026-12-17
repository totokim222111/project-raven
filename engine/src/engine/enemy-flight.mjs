import {enemySpeed,limitMotion,movementScale} from './assault-drive.mjs';
import {ballisticPlan,fireEnemyProjectile} from './enemy-projectiles.mjs';
import {bearing,center,clamp,distance,ease,flightCeiling,forSolidsAlong,horizontal,moveBody,solidAt,solidColumn,solidEntry,solidNormal,terrainHeight,unit,wallEntry,worldMeters,wrap} from './space.mjs';
import {volleySlot} from './formation-action.mjs';
import {finishFixedVolley,fixedVolleyAttack,lockFixedVolley,squadronShotSlots,squadronVolley,startFixedVolley} from './emplacement-budget.mjs';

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
  const pad=u.radius*.64+.15;
  forSolidsAlong(stage,start,end,pad,r=>{
    const t=solidEntry(start,end,r,pad);
    if(t<nearest){nearest=t;obstacle=r;}
  });
  if(!obstacle)return;
  const b=obstacle,margin=u.radius+3;
  m.dash=0;
  // COLLIDE-5: a tilted box or a shell. Under it (a vault or a dome roof over the unit) the unit turns away from the
  // face instead of climbing into it; outside it climbs over the face where it met it (not over the whole roof).
  if(b.form){
    const t=Math.min(1,nearest),c=solidColumn(b,start.x+(end.x-start.x)*t,start.z+(end.z-start.z)*t,pad);
    const n=solidNormal(b,u.x,u.z,u.y+(u.center??u.radius)),edge=r=>clamp(r,-1,1);
    const away=(dx,dz)=>{const L=stage.limits;m.detour=[{x:edge((u.x+dx)/(L.x-u.radius-9))*(L.x-u.radius-9),z:edge((u.z+dz)/(L.z-u.radius-9))*(L.z-u.radius-9)}];};
    if(c&&u.y+2*(u.center??u.radius)<=c.lo+.5){away(n.x*24,n.z*24);return;}
    const top=c?c.hi:b.h;
    if(top+1.5<stage.limits.ceiling){m.clearance=top+1.5;m.climb=Math.max(1.65,(m.clearance-u.y)/lift+1.4);return;}
    if(b.form===2){away(-n.z*30,n.x*30);return;}
  }
  if(b.h+1.5<stage.limits.ceiling){
    m.clearance=b.h+1.5;
    m.climb=Math.max(1.65,(m.clearance-u.y)/lift+1.4);
    return;
  }
  // COLLIDE-1: plan the detour in the collider's own frame (turned boxes, cylinders), then turn it back.
  const toWorld=(X,Z)=>({x:b.x+X*b.c+Z*b.s,z:b.z-X*b.s+Z*b.c});
  const dx=(u.x-b.x)*b.c-(u.z-b.z)*b.s,dz=(u.x-b.x)*b.s+(u.z-b.z)*b.c,onX=Math.abs(dx)/b.hx>Math.abs(dz)/b.hz;
  const halfFace=(onX?b.hx:b.hz)+margin,halfSide=(onX?b.hz:b.hx)+margin;
  const normal=Math.sign(onX?dx:dz)||1;
  let best=Infinity;
  for(const sign of [-1,1]){
    const near=onX?toWorld(normal*halfFace,sign*halfSide):toWorld(sign*halfSide,normal*halfFace);
    const far=onX?toWorld(-normal*halfFace,sign*halfSide):toWorld(sign*halfSide,-normal*halfFace);
    const out=p=>Math.abs(p.x)>stage.limits.x-u.radius||Math.abs(p.z)>stage.limits.z-u.radius;
    if(b.legacy?Math.abs(onX?near.z:near.x)>stage.limits[onX?'z':'x']-u.radius:out(near)||out(far))continue;
    const cost=horizontal(u,near)+horizontal(far,run.actor);
    if(cost<best){best=cost;m.detour=[near,far];}
  }
}

// Route under a raised door while keeping the overhead beam clear.
// Pick the two outside corners of the covering pier, costed in world space.
// A route still uses the ordinary drive limits and body collision checks.
function roundPier(run,u){
  const a=run.actor,m=u.flight,stage=run.stage,pad=u.radius*.64+3.98;
  const from=center(u),target=center(a);
  let cover=null,best=1;
  forSolidsAlong(stage,from,target,0,r=>{
    if(!r.legacy)return;
    const t=solidEntry(from,target,r);
    if(t<best){cover=r.source;best=t;}
  });
  if(!cover)return;
  const x=cover.w*.5+pad,z=cover.d*.5+pad;
  const candidates=[];
  for(const i of [-1,1])for(const j of [-1,1]){
    const X=cover.x+i*x,Z=cover.z+j*z;
    if(Math.abs(X)>=stage.limits.x-u.radius||Math.abs(Z)>=stage.limits.z-u.radius)continue;
    const p={x:X,z:Z,y:Math.max(4,Math.min(from.y,target.y)+1.5)};
    if(!solidAt(stage,p,u.radius*.64))candidates.push(p);
  }
  let cost=Infinity,path;
  const crossing=(p,q)=>wallEntry(p,q,stage)!==Infinity;
  for(const p of candidates){
    if(horizontal(from,p)<1.5||crossing(from,p))continue;
    for(const q of candidates){
      if(crossing(q,target)||p!==q&&crossing(p,q))continue;
      const length=horizontal(from,p)+horizontal(p,q)+horizontal(q,target);
      if(length<cost){cost=length;path=p===q?[p]:[p,q];}
    }
  }
  if(path){
    m.detour=path;m.climb=0;m.clearance=0;
    m.roundUntil=run.time+Math.max(3,cost/Math.max(1,enemySpeed(u))*1.75);
  }
}


// A translated shutter or a truss is a collection of narrow pieces, not
// one rectangular pier. Find a change of altitude on THIS side of cover,
// then traverse a clear lane. The chase still uses the normal integrator.
function roundTruss(run,u){
  const m=u.flight,stage=run.stage,p=center(u),a=center(run.actor);
  const d=horizontal(p,a),h=u.center??u.radius,r=u.radius*.64;
  if(d<.4||run.time-m.covered<1.14)return;
  // At most one expensive replan on a simulation step. Other pilots try
  // on their next visibility sample. Aim and collision remain independent.
  if(run.laneTime===run.time){m.roundAt=run.time+.12;return;}
  run.laneTime=run.time;
  const fx=(a.x-p.x)/d,fz=(a.z-p.z)/d;
  const levels=new Set(),high=stage.limits.ceiling-2;
  const add=y=>{if(y>h+.4&&y<high)levels.add(Math.round(y*2)/2);};
  let hit=1;
  forSolidsAlong(stage,p,a,r,s=>{
    const f=solidEntry(p,a,s,r,h);
    if(f>1)return;
    hit=Math.min(hit,f);
    add(s.h+h+2.8);add(s.bottom-h-2.8);
  });
  if(!levels.size&&hit===1)return;
  for(const step of [8,17,30,48]){add(p.y+step);add(p.y-step);}
  const heights=[...levels].sort((x,y)=>Math.abs(x-p.y)-Math.abs(y-p.y)).slice(0,12);
  const clear=(b,c)=>{
    let ok=true;
    forSolidsAlong(stage,b,c,r,s=>{
      if(solidEntry(b,c,s,Math.max(.12,r-.056),h-.075)<1){ok=false;return false;}
    });
    return ok;
  };
  // A ceiling directly above the body needs a short outward leg first.
  for(const back of [0,7.4,16]){
    const x=p.x-fx*back,z=p.z-fz*back;
    if(Math.abs(x)>stage.limits.x-r-9||Math.abs(z)>stage.limits.z-r-9)continue;
    const foot={x,z,y:p.y};
    if(back&&!clear(p,foot))continue;
    for(const y of heights){
      const lift={x,z,y};
      if(Math.abs(y-p.y)<1||!clear(foot,lift))continue;
      const across=Math.min(d,Math.max(11,d*hit+14));
      const end={x:p.x+fx*across,z:p.z+fz*across,y};
      if(!clear(lift,end))continue;
      // Avoid choosing a passage between two rungs that still hides the target.
      if(wallEntry(end,a,stage)<1)continue;
      m.detour=back?[foot,lift,end]:[lift,end];
      m.crossing=true;m.climb=m.dash=m.clearance=0;
      m.roundUntil=run.time+2.4+(back*2+across+Math.abs(y-p.y))/Math.max(3,enemySpeed(u)) * 1.6;
      return;
    }
  }
}

// Walk the air *around* compound dockwork. A hoist can pin both pilots under
// different eaves, leaving neither a straight climb nor a vertical lane.
// Expand a few hull sweeps per simulation tick, shared by the entire patrol.
// A node wins as soon as it has sight. The drive still has to fly every leg.
function skirtDock(run,u){
  const m=u.flight,stage=run.stage,h=u.center,r=u.radius*.64,now=run.time;
  if(!m.intercept||m.detour.length||now-m.covered<3||now<(m.skirtAt??0)){
    m.search=null;return;
  }
  if(run.searchAt===now&&run.searchSteps>=5)return;
  if(run.searchAt!==now){run.searchAt=now;run.searchSteps=0;}
  const from=center(u),target=center(run.actor),L=stage.limits;
  if(!m.search||distance(m.search.origin,from)>6||distance(m.search.target,target)>13){
    const stride=[6.3,4.4,8.6][(m.replans??0)%3];
    const origin={...from,i:0,j:0,k:0,g:0,weight:0};
    m.search={origin,target,stride,open:[origin],seen:new Set([0]),expanded:0};
  }
  const work=m.search,{open,seen,stride,origin}=work;
  // Sweeps leave room for tiny contact tolerances at the starting wall.
  const clear=(p,q)=>{
    let ok=true;
    forSolidsAlong(stage,p,q,r,b=>{
      if(b.h<=Math.min(p.y,q.y)-h+.065||b.bottom>=Math.max(p.y,q.y)+h-.065)return;
      if(solidEntry(p,q,b,r-.07,h-.07)<=1){ok=false;return false;}
    });
    return ok;
  };
  while(open.length&&work.expanded<186&&run.searchSteps<5){
    let best=0;
    for(let i=1;i<open.length;i++)if(open[i].weight<open[best].weight)best=i;
    const p=open[best];open[best]=open[open.length-1];open.pop();
    run.searchSteps++;work.expanded++;
    if(p.prev&&wallEntry(p,target,stage)>=1){
      const route=[];
      for(let v=p;v.prev;v=v.prev){
        if(!route.length||v.dir!==route[route.length-1].dir)route.push({x:v.x,y:v.y,z:v.z,dir:v.dir});
      }
      const first=route[route.length-1];
      if(!clear(from,first))break;
      m.detour=route.reverse();m.crossing=true;m.search=null;
      m.climb=m.dash=m.clearance=0;
      m.roundUntil=now+2.7+p.g/Math.max(3,enemySpeed(u))*1.95+route.length*.56;
      return;
    }
    for(let dir=0;dir<6;dir++){
      const sign=dir%2?-1:1;
      const i=p.i+(dir<2?sign:0),j=p.j+(dir>=4?sign:0),k=p.k+(dir>=2&&dir<4?sign:0);
      const key=i*65536+j*256+k;
      if(seen.has(key))continue;
      const x=origin.x+i*stride,y=Math.max(h,origin.y+j*stride),z=origin.z+k*stride;
      if(Math.abs(x)>L.x-r-.39||z< -L.z+r+.39||z>(L.rear??L.z)-r-.39||y>L.ceiling-1||(dir>=4&&y===p.y))continue;
      const q={x,y,z,i,j,k,dir,prev:p,g:p.g+stride};
      if(!clear(p,q))continue;
      seen.add(key);
      q.weight=q.g+1.22*distance(q,target)+(p.dir!=null&&p.dir!==dir?1.25:0);
      open.push(q);
    }
  }
  if(work.expanded>=186||!open.length||run.searchSteps<5){
    m.search=null;m.replans=(m.replans??0)+1;m.skirtAt=now+.6;
  }
}

function detectIncomingThreat(run,u){
  const origin=center(u);
  const rx=origin.x,ry=origin.y,rz=origin.z;
  for(let i=run.projectiles.length-1;i>=0;i--){
    const p=run.projectiles[i];
    if(p.owner!=='player'||p.life<=0)continue;
    const highThreat=Boolean(p.guidance||p.weapon?.blastRadius||p.damage>=240||p.weapon?.part?.kind==='laser'||p.weapon?.part?.kind==='plasma'||p.weapon?.part?.kind==='scatter');
    if(!highThreat)continue;
    const dx=rx-p.x,dy=ry-p.y,dz=rz-p.z;
    const v2=p.vx*p.vx+p.vy*p.vy+p.vz*p.vz;
    if(v2<1)continue;
    const eta=(dx*p.vx+dy*p.vy+dz*p.vz)/v2;
    if(eta<.05||eta>.54||eta>p.life)continue;
    const lane=Math.hypot(dx-eta*p.vx,dy-eta*p.vy,dz-eta*p.vz);
    if(p.target===u.id||lane<=u.radius+3.0){
      return {kind:p.guidance?'missile':'heavy',vx:p.vx,vz:p.vz};
    }
  }
  for(const s of run.swings){
    if(!s||!(s.phase==='drive'||s.phase==='active'||s.phase==='windup'))continue;
    const d=distance(center(run.actor),origin);
    if(d<(s.maxTravel??12)+u.radius+11&&run.visible(run.actor,u)){
      const yaw=bearing(run.actor,u);
      if(Math.abs(wrap(yaw-run.actor.yaw))<.65)return {kind:'melee',vx:Math.sin(yaw),vz:-Math.cos(yaw)};
    }
  }
  return null;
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
  m.evadeReady=Math.max(0,(m.evadeReady??0)-dt);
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
  // After cover breaks sight, commit to an intercept. Orbiting an unseen
  // target can otherwise leave a patrol circling the far side of a pier.
  if(run.stage.sounding&&run.time>=(m.lookAt??0)){
    m.lookAt=run.time+.18;
    if(m.crossing&&(!m.detour.length||run.time>=m.roundUntil)){m.crossing=false;m.detour=[];}
    if(run.visible(u,a)){
      m.covered=null;m.intercept=false;
      if(m.crossing){m.detour=[];m.crossing=false;}
    }
    else{
      m.covered??=run.time;
      m.intercept=run.time-m.covered>.54;
      if(m.intercept&&run.time>=(m.roundAt??0)&&(!m.detour.length||run.time>=m.roundUntil)){
        m.roundAt=run.time+.93;
        roundPier(run,u);
        if(!m.detour.length||run.time>=m.roundUntil)roundTruss(run,u);
      }
    }
  }
  if(run.stage.sounding&&(m.intercept||m.search))skirtDock(run,u);
  const chasing=dist>m.range+17||m.intercept;
  // Active tactical AI (Return Line): reactively quick-boost evade missiles, heavy blasts, and melee rushes,
  // and flank toward the pilot's blind spot instead of sitting passively in front of the reticle.
  let reactiveDash=false;
  if(run.stage.sounding&&!u.pattern&&!u.aim&&!m.detour.length&&m.evadeReady<=0&&m.dash<=0){
    const threat=detectIncomingThreat(run,u);
    if(threat){
      m.side*=-1;
      const tLen=Math.max(1,Math.hypot(threat.vx,threat.vz));
      const perpX=(-threat.vz/tLen)*m.side,perpZ=(threat.vx/tLen)*m.side;
      const away=threat.kind==='melee'?-.72:.15;
      const dash=unit(perpX+forwardX*away,0,perpZ+forwardZ*away);
      m.dashX=dash.x;m.dashZ=dash.z;
      m.dash=heavy?.38:drone?.36:.32;
      m.evadeReady=(heavy?5.6:drone?3.4:4.2)+run.random()*1.1;
      m.ready=Math.max(m.ready,1.6);
      if(drone||threat.kind==='melee'){
        m.climb=.65;
        m.clearance=clamp(u.y+(drone?7:5),5,run.stage.limits.ceiling-3);
      }
      run.emit('enemyBoost',{id:u.id,pos:center(u),dx:dash.x,dz:dash.z,heavy});
      reactiveDash=true;
    }
  }
  const willBreak=!reactiveDash&&!u.pattern&&!u.aim&&!m.detour.length&&m.ready<=0&&(u.hurt>0||chasing||dist<m.range*.8);
  if(willBreak){
    const radial=chasing?.85:dist<14?-.8:.10;
    const dash=unit(forwardX*radial-forwardZ*m.side,0,forwardZ*radial+forwardX*m.side);
    m.dashX=dash.x;m.dashZ=dash.z;m.dash=heavy?.44:.34;m.ready=(heavy?4.4:2.6)+run.random()*2.1;
    run.emit('enemyBoost',{id:u.id,pos:center(u),dx:dash.x,dz:dash.z,heavy});
  }
  // Flanking bias: when standing directly in front of the player's aim cone on Return Line,
  // strafe harder laterally around the pilot's flank to work toward their rear angle.
  const playerForwardDot=run.stage.sounding?(-forwardX*Math.sin(a.yaw)+forwardZ*Math.cos(a.yaw)):0;
  const flankBoost=run.stage.sounding&&!m.intercept&&!u.aim&&playerForwardDot>.58?(heavy?1.15:1.35):1;
  const radial=m.intercept?1:clamp((dist-m.range)/15,-1,1);
  const tangent=(m.intercept?.11:m.action==='dive'?.22:chasing?.34:u.aim?.40:1)*m.side*flankBoost;
  let vx=forwardX*radial-forwardZ*tangent,vz=forwardZ*radial+forwardX*tangent;
  if(m.detour.length){
    const w=m.detour[0];
    if(m.crossing?(horizontal(u,w)<1.86&&Math.abs(u.y+u.center-w.y)<1.43):horizontal(u,w)<3.5)m.detour.shift();
    if(m.detour.length){
      const next=m.detour[0],len=Math.max(m.crossing?5.6:1,horizontal(u,next));
      vx=(next.x-u.x)/len;vz=(next.z-u.z)/len;
    }
  }
  // A committed route to cover at the edge can lie outside the looser
  // steering margin used for an orbit. Preserve the actual hull boundary.
  const edge=m.crossing?u.radius*.64:u.radius+9;
  const edgeX=run.stage.limits.x-edge,edgeZ=run.stage.limits.z-edge;
  if(Math.abs(u.x)>edgeX&&vx*u.x>0)vx=-Math.sign(u.x)*.8;
  if((u.z< -edgeZ||u.z>(run.stage.limits.rear??run.stage.limits.z)-edge)&&vz*u.z>0)vz=-Math.sign(u.z)*.8;
  const reduced=Boolean(run.frame?.ravenFlight||run.stage.ravenLook);
  const speed=(reduced?enemySpeed(u):s.speed)*(m.pace??1)*(u.pattern?0:m.exposed>0?.38:u.aim?.67:1);
  const normal=Math.max(1,Math.hypot(vx,vz));vx=vx/normal*speed;vz=vz/normal*speed;
  if(m.dash>0&&!u.pattern&&!m.intercept){const v=reduced?enemySpeed(u,s.speed*2):s.speed*(heavy?3.3:2.8);vx=m.dashX*v;vz=m.dashZ*v;}
  m.dash=Math.max(0,m.dash-dt);
  if(u.pattern){u.vx=0;u.vz=0;u.vy=0;return;}
  const inertia=heavy?3.65:s.model==='spam'?4.35:5.2;
  const filter=ease(m.dash>0?(heavy?10.8:18):inertia,dt);
  u.vx+=(vx-u.vx)*filter;u.vz+=(vz-u.vz)*filter;
  if(reduced)limitMotion(u,enemySpeed(u,s.speed*2));
  const ox=u.x,oz=u.z;moveBody(u,u.vx,u.vz,dt,run.stage);
  const desired=Math.hypot(u.vx,u.vz)*dt,actual=Math.hypot(u.x-ox,u.z-oz);
  m.stuck=desired>(m.intercept?.025:.075)&&actual<desired*(m.intercept?.86:chasing?.60:.28)?m.stuck+dt:Math.max(0,m.stuck-dt);
  const lift=(m.action==='dive'?32:drone?19:heavy?12:16)*(reduced?movementScale:1);
  if(m.stuck>.19){if(!m.detour.length||!(run.time<m.roundUntil))avoidObstacle(run,u,u.vx,u.vz,lift);m.stuck=0;}
  m.climb=Math.max(0,m.climb-dt);
  const round=m.detour.length&&run.time<m.roundUntil;
  const goal=round?Math.max(0,m.detour[0].y-u.center):m.climb?Math.max(m.level,m.clearance):m.level,floor=terrainHeight(u,run.stage);
  u.vy+=(clamp((goal-u.y)*2.5,-lift,lift)-u.vy)*ease(5,dt);
  if(reduced)u.vy=clamp(u.vy,-Math.sqrt(Math.max(0,enemySpeed(u,s.speed*2)**2-u.vx**2-u.vz**2)),
    Math.sqrt(Math.max(0,enemySpeed(u,s.speed*2)**2-u.vx**2-u.vz**2)));
  const ceiling=flightCeiling(u,run.stage);
  u.y=clamp(u.y+u.vy*dt,floor,ceiling);
  if((u.y===floor&&u.vy<0)||(u.y===ceiling&&u.vy>0))u.vy=0;
}

const singleShot={reach:120,windup:.6,count:1,interval:.15,speed:55,impact:50};
// The small escort squadrons fly as individuals but share a projectile budget.
export const squadronType='sortie-squadron';
export {squadronShotSlots,squadronVolley} from './emplacement-budget.mjs';
export function squadronSpec(source){
  return {name:source.name,model:source.model,manualPaint:source.manualPaint,hp:220,stability:220,
    center:source.center??1.4,radius:source.radius,speed:24,altitude:5,range:34,cycle:5.8,
    flightRole:'drone',damage:squadronVolley.damage,volley:squadronVolley};
}
const squadronShapes=[
  [[0,0,0],[-.8,.8,0],[.8,.8,0],[-1.6,1.6,0],[1.6,1.6,0],[0,1.6,1.1]],
  [[-.5,0,0],[.5,0,0],[-1.5,0,0],[1.5,0,0],[-.5,.65,.9],[.5,.65,.9]],
  [[0,0,0],[-.43,1,0],[.36,2,.45],[-.22,3,.1],[.65,2.8,1],[-.47,3.8,.9]],
  [[-.55,0,0],[.55,0,0],[-.55,.45,1],[.55,.45,1],[-.55,1,2],[.55,1,2]],
];

export function squadronElement(run,zone,size,heading,variant,outer,previousCourse){
  const a=run.actor,spec=run.stage.enemies[squadronType],step=spec.radius*3+.6;
  const neighbors=run.units.filter(u=>u.hp>0&&!u.departed&&u.squadron);
  for(const shape of [squadronShapes[variant%4],squadronShapes[3],squadronShapes[0]])
  for(const offset of [0,.22,-.22,.47,-.47,.68,-.68])
  for(const range of zone.ranges??[32,26,39]){
    const course=heading+offset,fx=Math.sin(course),fz=-Math.cos(course);
    if(previousCourse!=null&&Math.abs(wrap(course-previousCourse))<.32)continue;
    const units=shape.slice(0,size).map(([cross,depth,layer],index)=>{
      const side=cross*step,forward=range+depth*step+outer;
      const x=a.x+fx*forward-fz*side,z=a.z+fz*forward+fx*side;
      const lift=4+layer*step+outer*.12;
      const hull={x,z,y:a.y+lift,radius:spec.radius,center:spec.center};
      const y=Math.min(flightCeiling(hull,run.stage)-1,Math.max(hull.y,terrainHeight(hull,run.stage)+2));
      return {id:String(index),type:squadronType,x,z,y,altitude:y,center:spec.center,
        squadron:zone.id,squadronLift:lift,squadronSlot:{fx,fz,side,forward:forward-9,keepFormation:zone.keepFormation,pursuit:zone.pursuit}};
    });
    // COLLIDE-3: a hull whose centre is clear but whose body overlaps a wall (a course boundary) could not move again.
    if(units.every((u,i)=>u.y>=terrainHeight(u,run.stage)+1&&run.visible(a,u)&&!solidAt(run.stage,{x:u.x,y:u.y+spec.center,z:u.z},spec.radius*.64)&&
      Math.abs(u.x)<run.stage.limits.x-3&&Math.abs(u.z)<run.stage.limits.z-3&&
      neighbors.concat(units.slice(0,i)).every(v=>distance(u,v)>=step-1e-6)))return units;
  }
  return null;
}

export function flySquadron(run,u,dt){
  if(u.stagger>0||u.recoil>0||u.contactPause>0)return;
  const a=run.actor,{fx,fz,side,forward,keepFormation,pursuit}=u.squadronSlot??{fx:0,fz:-1,side:0,forward:28};
  u.yaw=bearing(u,a);
  const drift=2.4*Math.sin(run.time*.54+fx);
  const dx=a.x+fx*forward-fz*(side+drift)-u.x,dz=a.z+fz*forward+fx*(side+drift)-u.z;
  const travel=Math.min(1.6,12/Math.max(.1,Math.hypot(dx,dz)));
  // Hold the formation through entry, then let individual pilots close or
  // strafe. Shared separation still applies as the formation opens up.
  u.squadronEnteredAt??=run.time;
  const independent=keepFormation?0:clamp((run.time-u.squadronEnteredAt-(pursuit?.releaseAfter??1.5))/.7,0,1);
  const approach=clamp((horizontal(u,a)-(pursuit?.range??27))/16,0,1)*(pursuit?.speed??12);
  const strafe=3*Math.sin(run.time*.7+u.seed);
  const sx=Math.sin(u.yaw),sz=Math.cos(u.yaw);
  u.vx=dx*travel*(1-independent)+(approach*sx+strafe*sz)*independent;
  u.vz=dz*travel*(1-independent)+(-approach*sz+strafe*sx)*independent;
  const floor=terrainHeight(u,run.stage)+2;
  const height=Math.min(flightCeiling(u,run.stage)-1,Math.max(floor,a.y+u.squadronLift));
  const previous={x:u.x,y:u.y,z:u.z};
  u.vy=clamp((height-u.y)*1.5,-9,9);
  u.y=Math.max(floor,u.y+u.vy*dt);
  moveBody(u,u.vx,u.vz,dt,run.stage);
  const blocked=run.units.some(v=>v!==u&&v.hp>0&&!v.departed&&v.squadron&&
    distance(u,v)<(u.radius+v.radius)*1.5&&distance(u,v)<distance(previous,v));
  if(blocked){Object.assign(u,previous);u.vx=u.vy=u.vz=0;}
  if(u.aim||run.units.filter(v=>v.squadron&&v.aim).length+
      run.projectiles.filter(p=>p.squadron).length<squadronShotSlots)updateVolley(run,u,dt,squadronVolley);
}
const specialistTurrets=new Set(['turret','optical','spell','guardTurret']);
export function ravenEnemyVolleyReach(u,v=u.spec.volley||singleShot){
  if(u.spec.boss||u.spec.volleyIgnoresRangeScale||u.emplacement||specialistTurrets.has(u.type)||
     v.weapon?.turnRate||v.weapon?.ballistic)return v.reach;
  const limit=v.pellets?205:v.style==='rail'?490:v.ray?325:315;
  return Math.min(v.reach,worldMeters(limit));
}
export function updateVolley(run,u,dt,v=u.spec.volley||singleShot){
  if(run.frame?.ravenWeaponScale){
    const reach=ravenEnemyVolleyReach(u,v);
    if(reach!==v.reach)v={...v,reach};
  }
  const s=u.spec,origin=center(u);
  const protectedUnit=!v.ray&&run.story&&run.units.find(v=>v.hp>0&&!v.departed&&v.faction==='ally'&&horizontal(u,v)<Math.min(65,horizontal(u,run.actor)*.84));
  const a=protectedUnit||run.actor;
  const fixed=u.spec.emplacementKind;
  u.cool-=dt;
  if(!u.aim){
    if(u.cool>0||u.flight.dash>.04||distance(origin,center(a))>v.reach||!volleySlot(run,u)||!run.visible(u,a))return;
    const target=center(a),lead=Math.min(.52,distance(origin,target)/v.speed)*.70;
    target.x+=a.vx*lead;target.y+=a.vy*lead;target.z+=a.vz*lead;
    if(fixed&&!startFixedVolley(run,u,v,target,{keepStartCue:Boolean(v.ray)}))return;
    u.aim={point:target,left:v.windup,rounds:v.count,volley:v,targetId:a.id};
    if(v.ray)run.emit('counterAim',{id:u.id,pos:origin});
    if(u.squadron)run.emit('squadronAim',{id:u.id,pos:origin,seconds:v.windup});
    return;
  }
  const aim=u.aim;
  if(fixed&&v.ray&&!lockFixedVolley(run,u,dt))return;
  aim.left-=dt;
  if(aim.left>0)return;
  // The warning and every round in the salvo share one world-space aim point.
  const plan=v.weapon?.ballistic?ballisticPlan(run,origin,aim.point,{x:0,y:0,z:0},v):null;
  if((!v.weapon?.ballistic||plan)&&wallEntry(origin,aim.point,run.stage)===Infinity){
    const d=plan?.direction??unit(aim.point.x-origin.x,aim.point.y-origin.y,aim.point.z-origin.z);
    if(v.ray&&!v.bolt){
      const end={x:origin.x+d.x*v.reach,y:origin.y+d.y*v.reach,z:origin.z+d.z*v.reach};
      const radius=.62,h=run.trace(origin,end,[a],radius);
      const attack=fixed?fixedVolleyAttack(run,u):null;
      if(h.body)run.hit(a,v.damage,v.impact,'enemy',h.pos,undefined,'sweep',origin,
        attack?{emplacementAttack:attack}:undefined,fixed?u.id:undefined);
      run.emit('enemyRay',{pos:origin,end:h.pos,diameter:2*radius});
    }else{
      const shot=fireEnemyProjectile(run,u,origin,aim.point,v,a,plan);
      if(fixed){
        shot.emplacementAttack=fixedVolleyAttack(run,u);
        shot.emplacementIncoming=true;
      }
    }
    run.emit('enemyFire',{id:u.id,pos:origin,dir:d,action:v.ray?'beam':u.spec.flightRole==='heavy'?'nova':'rapid'});
  }
  if(--aim.rounds>0)aim.left=v.interval;
  else{
    u.aim=null;
    if(v.ray&&u.spec.boss)u.counterReady=false;
    else u.cool=s.cycle*(.88+(u.squadron?(.5+.5*Math.sin(u.seed+run.time)):run.random())*.25);
    if(fixed)finishFixedVolley(run,u,run.time+u.cool);
  }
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
