// S12-A chapter 12 test pilot: the same inputs a player has (no teleport, no forced damage).
// Canyon: fight the nearest awake drone (a marking drone first), weave between the basalt pillars, side-step the hub's
// locked sight line. Hall: guards (and the jammer towers in the chapter-entry run). Dome: hold 55~70 m off Exaone,
// strafe, side-step each locked rail line, scan when the afterimages appear, shoot in her recoil stop.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const origin=760,F=180;
const station=z=>origin-z;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const at=(s,x,height)=>({s,x,z:origin-s,height});
// Map knowledge the page can read too (no dist imports: the capture runs this source inline): the canyon floor, the dome,
// and the basalt pillars from the stage's own colliders.
const groundAt=s=>s<=40?50:s>=660?F:50+(F-50)*(s-40)/620;
const dome={x:0,z:origin-1600,radius:145};
let pillars=[];
// A free lane through the pillars at station s, nearest to x.
function laneAt(s,x){
  let best=0,cost=Infinity;
  for(let c=-66;c<=66;c+=6){
    const p={x:c,z:origin-s};
    if(pillars.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<q.r+9))continue;
    const k=Math.abs(c-x)+Math.abs(c)*.15;if(k<cost){cost=k;best=c;}
  }
  return best;
}
function hubPilotInput(run,state){
  if(state.pillars!==run.stage.solids){state.pillars=run.stage.solids;pillars=(run.stage.solids??[]).filter(q=>q.family==='hub-basalt');}
  const a=run.actor,v=run.view,s=station(a.z),t=run.time,z=run.zones;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.42&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const steer=(p,{boost=true}={})=>{
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=p.height-a.y;
    face(yaw,Math.atan2(dy,Math.max(15,d)));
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
    if(state.hardLock&&run.hard&&run.target&&run.target!==u)i.lock=true;
    if((tracked||Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,u)){
      if(state.hardLock&&!run.hard&&run.target?.id===u.id)i.lock=true;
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
    const keep=fixed?30:24,drift=fixed?0:.35*Math.sign(Math.sin(t*.5));
    const forward=clamp((d-keep)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,zz=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-zz),Math.min(1,Math.hypot(x,zz)));
    const dy=u.y+(fixed?u.center*.5:2)-a.y;
    i.fly=dy>3&&a.en>a.maxEn*.22;
  };
  // Side-step a locked rail line (perpendicular quick boost), once per shot.
  const dodge=()=>{
    const shot=run.shotAnnouncements?.get('hub-snipe');
    if(!shot||shot.miss||t<shot.lockAt-.04||t>shot.fire||state.dodged===shot.start||state.noEvade)return false;
    if(a.en<run.frame.qb.cost||a.stagger||a.qbLock>0)return false;
    const o=shot.origin,yaw=heading(o,a),side=state.dodgeSide=(state.dodgeSide??1)*-1;
    const escape=yaw+side*Math.PI/2;
    i.x=Math.sin(escape-v.yaw);i.z=Math.cos(escape-v.yaw);i.qb=true;i.ab=false;state.dodged=shot.start;
    return true;
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.hub?.ceaseAt!=null)return i;
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  const boss=run.units.find(u=>u.id==='hub-exaone'&&u.hp>0&&!u.departed);
  if(boss&&run.hub?.duelAt!=null)return duel(run,state,i,boss,{face,move,aim,dodge});
  if(dodge())return i;
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&u.faction!=='ally'&&run.visible(a,u)&&range(a,u)<(u.spec.speed===0?120:110)&&
    u.type!=='perch'&&u.type!=='echo'&&(u.awake||u.squadron||u.type==='jammer')&&(u.type!=='jammer'||!state.fast);
  const foes=run.units.filter(usable).sort((u,w)=>Number(w.marking!=null)-Number(u.marking!=null)||Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a));
  if(foes[0]){fight(foes[0]);return i;}
  if(!z.has('hub-a-clear')){
    const g=run.stage.mission.guide(run);
    if(g){const ls=station(g.z),lane=laneAt(Math.min(ls,s+40),a.x);
      const p=Math.abs(ls-s)>45?at(s+40,lane,groundAt(s+40)+14):{...g,height:Math.max(g.height,groundAt(ls)+8)};steer(p);return i;}
  }
  if(s<650){const n=Math.min(684,s+40);steer(at(n,laneAt(n,a.x),groundAt(n)+14));return i;}
  if(!z.has('hub-door-open')){steer(at(684,0,F+4),{boost:false});return i;}
  if(s<775){steer(at(Math.min(800,s+30),0,F+5),{boost:false});return i;}
  // The chapter-entry run takes the four jammer towers too (optional row), walking up to each mast.
  const jammer=!state.fast&&z.has('hub-b')&&run.units.filter(u=>u.type==='jammer'&&u.hp>0&&!u.departed).sort((u,w)=>range(u,a)-range(w,a))[0];
  if(jammer){steer({x:jammer.x+(jammer.x<0?24:-24),z:jammer.z,height:F+18},{boost:false});aim(jammer,false);return i;}
  if(!z.has('hub-b-clear')){
    const g=run.stage.mission.guide(run);
    steer(g?{...g,height:F+8}:at(Math.min(1360,s+40),0,F+8),{boost:false});return i;
  }
  if(!z.has('hub-gate-open')){steer(at(1362,0,F+5),{boost:false});return i;}
  steer(at(Math.min(1505,s+30),0,F+6),{boost:false});
  return i;
}
// Duel ring: 55~70 m off Exaone, strafing, inside the dome; scan the afterimages; side-step locked lines.
function duel(run,state,i,boss,{face,move,aim,dodge}){
  const a=run.actor,t=run.time,s=run.hub;
  if(run.units.some(u=>u.type==='echo'&&u.hp>0&&!u.departed&&!u.untargetable)&&!(s.identifiedUntil>t))i.interactHeld=true;
  if(dodge())return i;
  // The shared arsenal's warned rounds (laser, fuse): the same side-step the other chapter pilots use.
  evadeBossFire(run,i,state);
  if(i.qb)return i;
  const d=range(a,boss),yaw=heading(boss,a);
  const opening=boss.bossOpeningUntil>t;
  const keep=opening&&state.close?40:62,out=clamp((keep-d)/16,-1,1);
  if(Math.sin(t*.23)>.985)state.side=-(state.side??1);
  const tangent=yaw+Math.PI/2*(state.side??1);
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,z=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  const c=Math.hypot(a.x-dome.x,a.z-dome.z);
  if(c>118){x-=(a.x-dome.x)/c*.9;z-=(a.z-dome.z)/c*.9;}
  move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
  aim(boss,true);
  const want=clamp(boss.y-2,F+6,F+60),dy=want-a.y;
  i.fly=dy>1&&a.en>a.maxEn*.3;
  return i;
}
export const hubPilot=(run,state,...rest)=>{
  const input=hubPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
