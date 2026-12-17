// S10-A chapter 10 test pilot: the same inputs a player has (no teleport, no forced damage).
// Avenue and crossing: fight the nearest awake drone or battery, else follow the route. Raid: hold a
// 40~70 m ring around C-01, aim at the marked joint, the open core or the weakest joint, jump the floor
// wave, climb over the rotating beam (or put a high-rise between), strafe the mortars, burn the core in the storm.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const station=z=>820-z;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const at=(s,x,height)=>({s,x,z:820-s,height});
const plaza={x:0,z:-505};
const route=[at(140,0,16),at(330,0,18),at(520,0,18),at(700,0,16),at(905,0,8),at(1095,0,24)];

function plazaPilotInput(run,state){
  const a=run.actor,v=run.view,s=station(a.z),t=run.time;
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
    const keep=fixed?30:22,drift=fixed?0:.35*Math.sign(Math.sin(t*.5));
    const forward=clamp((d-keep)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,z=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
    const dy=u.y+(fixed?u.center*.4:0)-a.y;
    i.fly=dy>3&&a.en>a.maxEn*.22;
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.cinematic)return i;
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  const zones=run.zones;
  const boss=run.units.find(u=>u.id==='raid-c01'&&u.hp>0&&!u.departed);
  if(boss&&run.plaza?.duelAt!=null)return raid(run,state,i,boss,{face,move,aim});
  if(zones.has('plaza-c01-down')){
    const w=run.plaza.wreck;
    // Hover over the burnt armour (inside the scan radius, clear of the collapsed body), facing it, until the scan completes.
    if(w){const d=range(a,w),over={x:w.x+32,z:w.z+24};const e=range(a,over);steer({...over,height:w.y+30},{boost:e>120});if(e<4){i.x=i.z=0;i.fly=a.y<w.y+28;face(heading(a,w),Math.atan2(w.y+14-a.y,Math.max(1,d)));}}
    return i;
  }
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&u.faction!=='ally'&&run.visible(a,u)&&range(a,u)<(u.spec.speed===0?120:110)&&
    (!u.emplacement||u.emplacement.active)&&!u.giantPart&&u.type!=='spider'&&(u.awake||u.emplacement||u.dropped||u.squadron);
  const foes=run.units.filter(usable).sort((u,w)=>Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a));
  const skip=state.fast&&zones.has('plaza-allies');
  if(foes[0]&&!skip){fight(foes[0]);return i;}
  if(!zones.has('plaza-allies')&&(s>650||!zones.has('plaza-a-clear')&&s>560)){
    const g=run.stage.mission.guide(run);
    if(g){steer({...g,height:Math.max(g.height??0,12)});return i;}
  }
  const leg=route.find(p=>p.s>s+14)??route.at(-1);
  if(!zones.has('plaza-allies')&&leg.s>905){steer(at(905,0,10),{boost:false});return i;}
  steer(leg);
  return i;
}
// Raid ring: keep 40~70 m from the aim part, above the wave, over the beam, strafing.
function raid(run,state,i,boss,{face,move,aim}){
  const a=run.actor,t=run.time,attack=boss.raidAttack;
  const parts=run.units.filter(u=>u.giantPart&&u.hp>0&&!u.departed&&!u.untargetable);
  const marked=parts.find(u=>u.markedUntil>t);
  const core=parts.find(u=>u.id==='raid-c01-core');
  const joints=parts.filter(u=>u.id!=='raid-c01-core').sort((p,q)=>p.hp-q.hp);
  const storm=attack?.kind==='storm';
  const target=storm&&core?core:marked??core??joints[0]??boss;
  const head=run.stage.plazaHead?.(boss)??{y:28-(boss.crouch??0)*.9};
  // Altitude band: above the floor wave, level with the parts; over the head when the beam turns.
  const beam=attack?.kind==='beam';
  const want=beam?head.y+9:target===core?target.y+target.center+8:Math.max(9,Math.min(target.y+target.center-6,46));
  const side=state.side??=1;
  if(Math.sin(t*.21)>.98)state.side=-side;
  const d=range(a,target),yaw=heading(target,a);
  const keep=target===core?54:58,out=clamp((keep-d)/18,-1,1);
  const tangent=yaw+Math.PI/2*state.side;
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.75,z=-Math.cos(yaw)*out-Math.cos(tangent)*.75;
  // Stay inside the duel ring.
  const center=Math.hypot(a.x-plaza.x,a.z-plaza.z);
  if(center>205){x-=(a.x-plaza.x)/center*.8;z-=(a.z-plaza.z)/center*.8;}
  move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
  aim(target,true);
  const dy=want-a.y;
  i.fly=dy>1&&a.en>a.maxEn*(beam?.05:.24);
  if(attack?.kind==='wave'&&attack.radius!=null){
    const gap=range(a,boss)-attack.radius;
    if(gap>0&&gap<14&&a.y<6&&a.en>a.maxEn*.08)i.fly=true;
  }
  if(attack?.kind==='mortar'&&t>=attack.at-.15&&t<=attack.at+1.4&&a.en>=run.frame.qb.cost&&!state.noEvade&&!(state.qbAt>t-1)){
    i.qb=true;i.x=state.side;i.z=0;state.qbAt=t;
  }
  return i;
}
export const plazaPilot=(run,state,...rest)=>{
  const input=plazaPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
