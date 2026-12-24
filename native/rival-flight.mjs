// The actor is authoritative for both contact and flight. The renderer follows
// the velocity, stance, hardpoints and boost windows of this same body.
import {aceStep} from './boss-combat.mjs';
import {enemies} from '../content/stages.mjs';
import {bearing,center,clamp,ease,flightCeiling,forSolidsAlong,forSolidsNear,horizontal,moveBody,solidEntry,terrainHeight,wrap} from '../engine/space.mjs';
import {enemySpeed,limitMotion,movementScale} from '../engine/assault-drive.mjs';
export function pilotSpec(name,model,hp,stability,duelProfile,extra={}){
  return {...enemies.drone,name,model,hp,stability,duelProfile,
    boss:{patterns:{},phases:[{at:1,rotation:[]}]},radius:4.3,center:4.2,speed:20,range:43,cycle:3.6,
    ...extra};
}
// Campaign AC use their listed chassis AP. Threat comes from their opening
// distance, boost cycle and attacks rather than the old HP length multipliers.
export function rivalSpec(name,model,hp,stability,profile,extra){
  const {style='line',cooldown=[2.12,1.64],...settings}=extra;
  return pilotSpec(name,model,hp,stability,profile,{...settings,ace:{style,cooldown}});
}
// Machines on a set course (cutters bound for a relay, allied wings on their ring) have no pilot to steer them. The steel
// ahead changes the height they fly at, over it or under it, whichever is nearer; a mast too tall for that turns them aside.
// `hold` slows a machine that would reach the steel before it has reached that height: it waits in front of a wall and rises.
const bends=[0,-.4,.4,-.8,.8,-1.15,1.15];
export function clearWay(run,u,level,{seconds=1.7,aside=true,climb=16}={}){
  const stage=run.stage,v=Math.hypot(u.vx,u.vz),reach=v?Math.max(5,v*seconds):0,pad=u.radius*.64+.5,tall=u.center+.8;
  const from={x:u.x,y:0,z:u.z},to={x:u.x,y:0,z:u.z},top=stage.limits.ceiling-4;
  let y=level,bend=0,cost=Infinity,way=null,hold=1;
  // A beam overhead or underfoot: a change of height that leads through it is the last thing to try.
  const beside=[],here={x:u.x,y:u.y+u.center,z:u.z},there={x:u.x,y:0,z:u.z};
  forSolidsNear(stage,u.x-pad,u.z-pad,u.x+pad,u.z+pad,r=>{beside.push(r);});
  const shaft=at=>{there.y=at+u.center;return beside.some(r=>{const t=solidEntry(here,there,r,pad,tall);return t>0&&t<=1;});};
  for(const turn of aside&&v?bends:[0]){
    const c=Math.cos(turn),s=Math.sin(turn),met=[],levels=[level,u.y];
    if(v){to.x=u.x+(u.vx*c-u.vz*s)/v*reach;to.z=u.z+(u.vx*s+u.vz*c)/v*reach;}
    forSolidsAlong(stage,from,to,pad,r=>{met.push(r);levels.push(r.h+.82,r.bottom-2*u.center-.82);});
    const detour=Math.abs(turn)*7+(turn*(u.aside??0)<0?4:0);
    for(const at of levels){
      let price=detour+Math.abs(at-level);
      if(at<2||at>top||price>=cost)continue;
      from.y=to.y=at+u.center;
      if(met.some(r=>solidEntry(from,to,r,pad,tall)<=1)||shaft(at)&&(price+=90)>=cost)continue;
      cost=price;y=at;bend=turn;way={met,x:to.x,z:to.z};
    }
  }
  u.aside=bend;
  if(v&&way&&Math.abs(y-u.y)>.3){
    from.y=to.y=u.y+u.center;to.x=way.x;to.z=way.z;
    let near=Infinity;
    for(const r of way.met)near=Math.min(near,solidEntry(from,to,r,pad,tall));
    if(near<=1)hold=clamp(near*reach/v/(Math.abs(y-u.y)/climb+.45),0,1);
  }
  return {y,bend,hold};
}
// Trace a short escape with the ordinary hull resolver only when trapped
// under a low span. The probe never changes the live body or weapon LOS.
function leaveSpan(run,u,target){
  const stage=run.stage,flight=u.flight;
  let best=-Infinity;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,dx=Math.sin(a),dz=Math.cos(a);
    const probe={x:u.x,y:u.y,z:u.z,radius:u.radius,center:u.center,grounded:false};
    for(let n=0;n<9;n++)moveBody(probe,dx*2,dz*2,1,stage);
    const travel=horizontal(u,probe),rise=Math.min(56,flightCeiling(probe,stage));
    const score=travel*1.5+rise-horizontal(probe,target)*.55;
    if(score>best){best=score;flight.exitX=dx;flight.exitZ=dz;}
  }
  flight.clearAt=run.time+.85;
}
// When the target is under a bridge or below deck, look for an angle
// from the outside of the span. Only pick sockets the AC fits into.
function arcPoint(run,u,target){
  const {stage}=run,pad=u.radius,probe={radius:pad,center:u.center};
  let best=Infinity,goal=null;
  for(const lift of [37,9,-2]){
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6;
      probe.x=target.x+Math.cos(angle)*18;probe.z=target.z+Math.sin(angle)*18;
      if(Math.abs(probe.x)>stage.limits.x-pad||Math.abs(probe.z)>stage.limits.z-pad)continue;
      probe.y=Math.min(stage.limits.ceiling,target.y+lift);
      const cost=horizontal(u,probe)+Math.abs(probe.y-u.y)*.8;
      if(cost>=best||terrainHeight(probe,stage)>probe.y||flightCeiling(probe,stage)<probe.y||
          !run.visible(probe,target)||!run.visible(u,probe))continue;
      best=cost;goal={...probe};
    }
    if(goal)break;
  }
  return goal;
}
export function trackPilot(run,u,dt,pattern){
  const flight=u.flight,first=u.entryAt??=run.time;
  const t=run.time-first,target=run.actor;
  if(t>=(pattern.intro??1.2))u.sortieReady=true;
  const ace=u.spec.ace;
  if(ace&&u.spec.customDuel&&aceStep(run,u,dt,ace.cooldown[+(u.hp<=u.maxHp*.55)],ace.style))return t;
  const face=bearing(u,target);
  const offset=wrap(face-u.yaw);
  u.yaw=wrap(u.yaw+clamp(offset,-5.15*dt,5.15*dt));
  const aiming=!!u.duelCombat?.attack,exposed=u.bossOpeningUntil>run.time;
  const near=horizontal(u,target),reach=u.spec.range;
  const grounded=u.stagger>0||u.recoil>0;
  const slide=u.sortieReady&&!grounded?(aiming?.34:exposed?.12:1):.11;
  const drift=flight.side*slide*pattern.orbit;
  const closing=clamp((near-reach)/25,-.85,1)*(near>reach+27?1:slide);
  const x=u.x-pattern.x,z=u.z-pattern.z;
  // Reacquire from above the harbour piers. Sample cover at 4 Hz, not per eye.
  if((ace||u.type==='gem')&&u.sortieReady&&run.time>=(flight.lookAt??0)){
    flight.lookAt=run.time+.25;
    if(run.visible(u,target))flight.blindSince=null;
    else flight.blindSince??=run.time;
  }
  const blocked=flight.blindSince!=null&&run.time-flight.blindSince>.46&&!grounded&&!aiming;
  const pullX=clamp((Math.abs(x)-pattern.width*.77)/(pattern.width*.22),0,1)*Math.sign(x);
  const pullZ=clamp((Math.abs(z)-pattern.depth*.77)/(pattern.depth*.22),0,1)*Math.sign(z);
  const speed=u.spec.speed*movementScale*(grounded?.14:1);
  const s=Math.sin(face),c=Math.cos(face);
  // A return to patrol centre alone can orbit the wrong side of a pier
  // forever. Cross its roof on the pilot's flank with normal collision and EN.
  const cross=blocked&&!!ace&&run.time-flight.blindSince>1.25;
  // Under a gantry, back out into the channel before climbing. Keep
  // the escape heading long enough to clear the hull radius at the lip.
  if(!cross)flight.clearAt=0;
  else if(!(flight.clearAt>run.time)&&flightCeiling(u,run.stage)<Math.min(51,run.stage.limits.ceiling))
    leaveSpan(run,u,target);
  if(!cross)flight.arc=null;
  else if(run.time-flight.blindSince>2.5&&!(flight.relayAt>run.time)){
    flight.arc=arcPoint(run,u,target);
    flight.relayAt=run.time+.87;
  }
  const goal=flight.arc??target;
  const clear=cross&&!flight.arc&&run.time<flight.clearAt;
  const flank=cross?Math.max(0,6-(run.time-flight.blindSince-2)*2)*flight.side:0;
  const vx=clear?flight.exitX*speed:cross?clamp((goal.x-u.x+c*flank)*.085,-1.2,1.2)*speed:blocked?clamp(-x*.04+s*.36,-1.35,1.35)*speed:(s*closing+c*drift-pullX*1.63)*speed;
  const vz=clear?flight.exitZ*speed:cross?clamp((goal.z-u.z+s*flank)*.085,-1.2,1.2)*speed:blocked?clamp(-z*.04-c*.36,-1.35,1.35)*speed:(-c*closing+s*drift-pullZ*1.63)*speed;
  u.vx+=(vx-u.vx)*ease(5.8,dt);u.vz+=(vz-u.vz)*ease(5.8,dt);
  const base=terrainHeight(u,run.stage);
  const targetHeight=grounded?base:flight.arc?flight.arc.y:cross?Math.max(base,54,target.y+26):Math.max(base,pattern.height+pattern.amplitude*Math.sin(t*pattern.rate)+
    clamp(.21*(target.y-base),0,10)+(blocked?26:run.time<flight.climbUntil?13:0));
  u.vy+=(clamp((targetHeight-u.y)*2.1,-20,18)*movementScale-u.vy)*ease(6.9,dt);
  limitMotion(u,enemySpeed(u,u.spec.speed*1.6));
  const fromX=u.x,fromZ=u.z;
  moveBody(u,u.vx,u.vz,dt,run.stage);
  const request=Math.hypot(u.vx,u.vz)*dt;
  flight.snag=request>.019&&Math.hypot(u.x-fromX,u.z-fromZ)<request*.21?(flight.snag??0)+dt:0;
  if(flight.snag>.44){
    flight.snag=0;flight.side*=-1;flight.climbUntil=run.time+1.58;
    run.emit('enemyBoost',{id:u.id,pos:center(u),dx:-s,dz:c});
  }
  const deck=terrainHeight(u,run.stage);
  u.y=clamp(u.y+u.vy*dt,deck,flightCeiling(u,run.stage));
  u.grounded=u.y<=deck+.05;
  if(u.grounded&&u.vy<0)u.vy=0;
  return t;
}
