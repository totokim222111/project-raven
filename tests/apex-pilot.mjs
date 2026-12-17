// S11-A chapter 11 test pilot: the same inputs a player has (no teleport, no forced damage).
// Lobby: fight the nearest guard or turret, then the gate. Shaft: climb ledge to ledge (resting on them for EN), hack the
// terminals with the held scan (factory route), dock at the supply ledge, rise through the hatch. Duel: hold a 40~55 m
// ring around Gpi, burst up out of the panel net at the lock, dash sideways off the converged beam, back off the saber.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const station=z=>600-z;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const at=(s,x,height)=>({s,x,z:600-s,height});
// Layout from the stage (stage11.apexLayout) so the same source runs in the page without module imports.
let dome,shaft,lobby,ledges,balconies,terminals,climbOrder,lobbyRoute,hatch;
function layout(run){
  if(dome)return;
  ({dome,shaft,lobby,ledges,balconies,terminals,climbOrder}=run.stage.apexLayout);
  lobbyRoute=[at(120,0,8),at(260,0,10),at(420,0,30),at(500,0,lobby.terrace+4),at(548,0,lobby.terrace+4)];
  hatch={x:dome.x,z:dome.z,height:dome.floor+10};
}
const panelState=run=>run.panelSystems?.['apex-gpi']??{mode:'dock'};
// Ledge tops (stand points a little in from the glass) and the hatch.
const top=l=>({x:l.x-(l.side==='e'?3:l.side==='w'?-3:0),z:l.z+(l.side==='n'?3:l.side==='s'?-3:0),height:l.h});

function apexPilotInput(run,state){
  layout(run);
  const a=run.actor,v=run.view,t=run.time,zones=run.zones;
  // A checkpoint restart is a new sortie: forget the timers and the climb of the last attempt.
  if(state.run!==run){state.run=run;state.qbAt=-Infinity;state.evadedUntil=-Infinity;state.route=null;state.track=null;state.stalled=false;state.perch=null;}
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.42&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const steer=(p,{boost=true,look=true}={})=>{
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=p.height-a.y;
    if(look)face(yaw,Math.atan2(dy,Math.max(15,d)));
    if(run.hard&&run.target)i.lock=true;
    move(yaw,Math.min(1,d/7));
    i.fly=dy>1.2||state.stalled&&d>2;
    if(a.ab&&(d<(state.shortest?29:37)||Math.abs(angle(yaw-v.yaw))>.52||i.fly))i.z=-1;
    if(boost&&d>(state.shortest?55:92)&&a.abPhase==='idle'&&a.en>a.maxEn*(state.shortest?.48:.62)&&!i.fly&&Math.abs(i.lookX)<.045)i.ab=true;
  };
  const aim=(u,boss)=>{
    const d=range(a,u),velocity=u.travelVelocity??{x:0,y:0,z:0},lead=Math.min(.16,d/590);
    const p={x:u.x+velocity.x*lead,z:u.z+velocity.z*lead};
    face(heading(a,p),Math.atan2(u.y+u.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
    const tracked=run.fireControl.engaged&&run.target===u;
    if(state.live&&run.hard&&run.target&&run.target!==u)i.lock=true;
    if((tracked||Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,u)){
      if(state.live&&!run.hard&&run.target?.id===u.id)i.lock=true;
      const dry=[0,2,3].every(k=>!run.frame.weapons[k]?.part||run.mounts[k]?.remaining===0);
      const reach=Math.hypot(d,u.y+u.center-a.y-2.45);
      i.fire=[reach<143,reach<(dry?14:boss?26:28),reach<139,reach<129];
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
    }
  };
  const fight=u=>{
    aim(u,false);
    if(a.ab){i.z=-1;return;}
    const d=range(a,u),yaw=heading(a,u),fixed=u.spec.speed===0;
    const keep=fixed?30:26,drift=fixed?0:.4*Math.sign(Math.sin(t*.5));
    const forward=clamp((d-keep)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,z=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
    const dy=u.y+(fixed?u.center*.4:0)-a.y;
    i.fly=dy>3&&a.en>a.maxEn*.22;
  };
  const track=state.track??={x:a.x,y:a.y,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&Math.abs(a.y-track.y)<.25&&a.grounded;state.track={x:a.x,y:a.y,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.cinematic)return i;
  // The supply balcony hangs on the glass: dock only once over it (the climb brings the pilot up beside it first).
  const balcony=ledges[3];
  const onBalcony=a.grounded&&Math.abs(a.y-balcony.h)<.6&&Math.abs(a.x-balcony.x)<balcony.w/2&&Math.abs(a.z-balcony.z)<balcony.d/2;
  if((!zones.has('apex-shaft')||onBalcony)&&dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  const gpi=run.units.find(u=>u.id==='apex-gpi'&&u.hp>0&&!u.departed);
  if(gpi&&run.apex?.duelAt!=null&&run.apex.stopAt==null)return duel(run,state,i,gpi,{face,move,aim});
  if(zones.has('apex-stop')){
    // Hold the floor while Gpi hands over the log and leaves.
    if(a.y>dome.floor+2)i.fly=false;
    if(gpi)face(heading(a,gpi),.1);
    return i;
  }
  if(gpi&&zones.has('apex-dome')){
    // Before the duel: face her and keep the floor near the middle.
    face(heading(a,gpi),Math.atan2(gpi.y+gpi.center-a.y,Math.max(1,range(a,gpi))));
    const goal={x:dome.x+30,z:dome.z-10,height:dome.floor};
    if(range(a,goal)>6){move(heading(a,goal),Math.min(1,range(a,goal)/10));}
    i.fly=a.y<dome.floor+1&&range(a,dome)<45;
    return i;
  }
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&run.visible(a,u)&&range(a,u)<(u.spec.speed===0?140:120)&&
    (!u.emplacement||u.emplacement.active)&&u.type!=='gpi'&&u.type!=='dots'&&(u.awake||u.emplacement||Math.abs(u.y-a.y)<40);
  if(!zones.has('apex-shaft')){
    const foes=run.units.filter(usable).sort((u,w)=>Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a));
    if(foes[0]&&!zones.has('apex-a-clear')){fight(foes[0]);return i;}
    if(!zones.has('apex-a-clear')){const g=run.stage.mission.guide(run);if(g){steer({...g,height:Math.max(g.height??0,8)});return i;}}
    const s=station(a.z),leg=lobbyRoute.find(p=>p.s>s+10)??lobbyRoute.at(-1);
    steer(leg);
    return i;
  }
  return climb(run,state,i,{steer,face,move,aim,usable});
}
// The shaft: ledge to ledge in climb order, resting on each for EN; the terminals on the factory route; the supply
// balcony; the hatch. A ledge is approached from the open side (rise beside it, then step over), never from below.
function climb(run,state,i,{steer,face,move,aim,usable}){
  const a=run.actor,zones=run.zones;
  const route=state.route??=[...climbOrder.map(id=>{
    const l=[...ledges,...balconies].find(q=>q.id===id),q=terminals.find(q=>q.ledge===id);
    return {id,ledge:l,terminal:q?.id??null,supply:id==='apex-ledge-supply',...top(l)};
  }),{id:'hatch',...hatch}];
  // Ledges already below the pilot (a restart on the supply balcony) count as climbed.
  // A terminal more than 25 m below (a restart on the supply balcony) is left alone: no climbing back down for it.
  for(const n of route)if(!n.done&&n.id!=='hatch'&&a.y>n.height+8&&(!n.supply||run.claimedServices?.size||state.skipSupply)&&
    (!n.terminal||state.fast||zones.has(n.terminal)||a.y>n.height+25))n.done=true;
  const node=route.find(n=>!n.done)??route.at(-1);
  const foe=run.units.filter(u=>usable(u)&&u.type==='drone').sort((u,w)=>Math.hypot(u.x-a.x,u.y-a.y,u.z-a.z)-Math.hypot(w.x-a.x,w.y-a.y,w.z-a.z))[0];
  if(node.id==='hatch'){
    // Cross under the slab first, then rise straight up through the hatch (never up into the slab's underside).
    const off=range(a,hatch),under=off>dome.hatch*.55;
    steer(under?{...hatch,height:Math.min(a.y,dome.floor-dome.slab-8)}:hatch,{boost:false,look:!foe});if(foe)aim(foe,false);
    i.fly=under?a.y<dome.floor-dome.slab-14:true;
    return i;
  }
  // Out of EN in the air (a long crossing): drop onto the nearest ledge below, rest, then climb on from there.
  const perches=[...ledges,...balconies];
  if(!a.grounded&&a.en<a.maxEn*.1&&!state.perch){
    state.perch=perches.filter(p=>p.h<a.y-1).sort((p,q)=>Math.hypot(p.x-a.x,p.z-a.z,(p.h-a.y)*.5)-Math.hypot(q.x-a.x,q.z-a.z,(q.h-a.y)*.5))[0]??null;
    // The ledges above the perch are climbed again (their terminals and the supply keep their state).
    if(state.perch)for(const n of route)if(n.id!=='hatch'&&n.height>state.perch.h+1)n.done=false;
  }
  if(state.perch){
    const p=state.perch,on=a.grounded&&Math.abs(a.y-p.h)<.6&&Math.abs(a.x-p.x)<p.w/2&&Math.abs(a.z-p.z)<p.d/2;
    if(on&&a.en>=a.maxEn*.9||a.grounded&&!on&&a.en>=a.maxEn*.9)state.perch=null;
    else if(!on){const g=top(p);steer({...g,height:p.h},{boost:false,look:!foe});if(foe)aim(foe,false);i.fly=false;return i;}
    else{i.x=i.z=0;i.fly=false;if(foe)aim(foe,false);return i;}
  }
  const l=node.ledge,inward=Math.hypot(l.x-shaft.x,l.z-shaft.z)||1;
  const side={x:node.x-(l.x-shaft.x)/inward*17,z:node.z-(l.z-shaft.z)/inward*17,height:l.h+4};
  const onLedge=a.grounded&&Math.abs(a.y-l.h)<.6&&Math.abs(a.x-l.x)<l.w/2&&Math.abs(a.z-l.z)<l.d/2;
  if(onLedge){
    i.x=i.z=0;i.fly=false;
    if(foe)aim(foe,false);else face(heading(a,shaft),0);
    const hacking=node.terminal&&!state.fast&&!zones.has(node.terminal);
    if(hacking)i.interactHeld=true;
    const supplied=!node.supply||run.claimedServices?.size||state.skipSupply;
    const rested=a.en>=a.maxEn*(state.fast?.75:.9);
    if(!hacking&&supplied&&rested)node.done=true;
    return i;
  }
  // Rise beside the ledge until clear above it, then step over and come down onto it (the landing holds while the feet
  // are still near the top; a fall below it starts the approach again).
  if(node.phase!=='land'&&a.y>=l.h+1.5&&range(a,side)<7)node.phase='land';
  else if(node.phase==='land'&&a.y<l.h-2.5)node.phase='rise';
  node.phase??='rise';
  const goal=node.phase==='land'?{x:node.x,z:node.z,height:l.h}:side;
  steer(goal,{boost:false,look:!foe});
  if(foe)aim(foe,false);
  if(node.phase==='land')i.fly=a.y<l.h+.3&&range(a,goal)>3;
  void move;
  return i;
}
// The duel ring: 40~55 m from Gpi, a little above her; the dodges read the tells (a skilled player).
function duel(run,state,i,gpi,{face,move,aim}){
  const a=run.actor,t=run.time,ps=panelState(run),attack=gpi.apexAttack;
  const d=range(a,gpi),yaw=heading(gpi,a);
  const side=state.side??=1;
  if(Math.sin(t*.23)>.985)state.side=-side;
  // S11-POLISH: the ring is 54 m (was 46) for the chapter and accelerated kits. At 46 m the win hung on the exact
  // trajectory (Node, perturbed starts: factory 5~6/10, accelerated 4/8; the browser captures lost 4 of 5). At 54 m:
  // factory 15/16, accelerated 6/8. The light short-booster kit keeps 46 m (7/8 there, 2/8 at 54 m).
  // state.ringKeep lets a capture retry hold another ring.
  const keep=gpi.apexVentUntil>t?14:state.ringKeep??(state.shortest?46:54),out=clamp((keep-d)/18,-1,1);
  const tangent=yaw+Math.PI/2*state.side;
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,z=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  const fromCentre=Math.hypot(a.x-dome.x,a.z-dome.z);
  if(fromCentre>115){x-=(a.x-dome.x)/fromCentre*.9;z-=(a.z-dome.z)/fromCentre*.9;}
  move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
  aim(gpi,true);
  // Keep the feet on the mirror floor between dodges (EN recharges there, so the quick boosts stay ready).
  i.fly=false;
  if(state.noEvade)return i;
  // A shared fast laser on its way gets the next quick boost (evadeBossFire takes it); the other dodges wait.
  const shared=gpi.duelCombat?.attack,laserSoon=shared&&!shared.signature&&shared.weapon.kind==='laser'&&shared.at-t<1.2;
  const qbReady=a.en>=run.frame.qb.cost&&!(state.qbAt>t-.9)&&!a.stagger&&!laserSoon;
  // Panel net: burst straight up just before the shot (the net is flat; no quick boost spent on it).
  if(ps.mode==='aim'&&t>=ps.fireAt-.42&&t<=ps.fireAt+.05)i.fly=true;
  // Converged beam: dash across its line at the lock.
  if(ps.mode==='charge'&&t>=ps.lockAt-.05&&t<=ps.fireAt+.05&&qbReady&&state.convergeAt!==ps.fireAt){
    state.convergeAt=ps.fireAt;i.qb=true;i.x=state.side;i.z=0;state.qbAt=t;}
  // Her rifle and saber: one quick boost across her line 0.3 s after the tell (as the measuring pilot), then slide on.
  if(attack&&t>=attack.start+.3&&state.uniqueAt!==attack.start){
    if(qbReady){state.uniqueAt=attack.start;const across=heading(gpi,a)+Math.PI/2*state.side;
      i.x=Math.sin(across-run.view.yaw);i.z=Math.cos(across-run.view.yaw);i.qb=true;state.qbAt=t;}
  }
  if(attack?.kind==='saber'&&t>=attack.start+.3){
    if(!i.qb){const across=heading(gpi,a)+Math.PI/2*state.side;i.x=Math.sin(across-run.view.yaw);i.z=Math.cos(across-run.view.yaw);}
    i.fly=a.en>a.maxEn*.15;
  }
  evadeBossFire(run,i,state);
  void face;
  return i;
}
export const apexPilot=(run,state,...rest)=>{
  const input=apexPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
