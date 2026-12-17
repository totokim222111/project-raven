// S17 chapter 17 test pilot: the same inputs a player has (no teleport, no forced damage).
// Waves: bombers first (they burn the dome), then the drones strafing the glass, then whatever is nearest; dock at the pad
// in the supply gap. PURGE-07: as a charge starts, fly onto the beam line (the point of the line nearest the frame, kept
// between the muzzle and the glass) and hold there until it breaks; in the overheat close in and fire everything; between
// charges fight the escorts round the dome, leave the pulse ring's plane (climb over or drop under it), quick-boost off
// the arsenal's warned lasers and fuses; it holds fire on the armoured hull outside the overheat (ammunition for the window).
// S17-D: with an EMP part fitted (EMP-01, `emp`) it also shoots the charging enforcer with that weapon on the way to the
// line (the 원안's second way, 'EMP로 끊기'; state.noEmp keeps it to the body); with OS-THM fitted it holds scan once
// when the EN runs low (a practised player's use of the expansion).
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const purgeId='rescue-purge-07',beamRadius=2.4;
function nearestOnLine(from,to,p,lo=.3,hi=.85){
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,l2=dx*dx+dy*dy+dz*dz;
  const t=clamp(((p.x-from.x)*dx+(p.y-from.y)*dy+(p.z-from.z)*dz)/Math.max(1e-6,l2),lo,hi);
  return {x:from.x+dx*t,y:from.y+dy*t,z:from.z+dz*t,t};
}
function rescuePilotInput(run,state){
  const a=run.actor,v=run.view,t=run.time,z=run.zones,s=run.rescue;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.42&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const steer=(p,{boost=true,look=true}={})=>{
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=p.height-a.y;
    if(look)face(yaw,Math.atan2(dy,Math.max(15,d)));
    move(yaw,Math.min(1,d/7));
    i.fly=dy>1.2||state.stalled&&d>2;
    if(a.ab&&(d<37||Math.abs(angle(yaw-v.yaw))>.52||i.fly))i.z=-1;
    if(boost&&d>92&&a.abPhase==='idle'&&a.en>a.maxEn*.62&&!i.fly&&Math.abs(i.lookX)<.045)i.ab=true;
  };
  const aim=u=>{
    const d=range(a,u),velocity=u.travelVelocity??{x:u.vx??0,y:u.vy??0,z:u.vz??0},lead=Math.min(.16,d/590);
    const p={x:u.x+velocity.x*lead,z:u.z+velocity.z*lead};
    face(heading(a,p),Math.atan2(u.y+u.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
    if((Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,u)){
      const reach=Math.hypot(d,u.y+u.center-a.y-2.45);
      i.fire=[reach<143,reach<28,reach<139,reach<129];
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
    }
  };
  const fight=(u,keep=26)=>{
    aim(u);
    if(a.ab){i.z=-1;return;}
    const d=range(a,u),yaw=heading(a,u),drift=.35*Math.sign(Math.sin(t*.5));
    const forward=clamp((d-keep)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,zz=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-zz),Math.min(1,Math.hypot(x,zz)));
    i.fly=u.y+u.center-a.y-2>2&&a.en>a.maxEn*.18;
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(!s)return i;
  if(run.frame.assaultArmor?.thermal&&run.interaction?.action==='assaultArmor'&&a.en<a.maxEn*.3)i.interactHeld=true;
  const u=run.units.find(w=>w.id===purgeId&&w.hp>0&&!w.departed),p=u?.purge;
  const emp=state.noEmp?[]:run.frame.weapons.flatMap((w,slot)=>w.part?.emp?[slot]:[]);
  const empOnly=()=>{if(emp.length&&p.state==='charge'){i.fire=i.fire.map((on,slot)=>on&&emp.includes(slot));}else i.fire=[false,false,false,false];};
  // The beam: onto the line and hold.
  if(p&&(p.state==='charge'||p.state==='fire')&&!state.noBlock){
    const q=nearestOnLine(p.from,p.to,{x:a.x,y:a.y+a.center,z:a.z});
    const gap=Math.hypot(a.x-q.x,a.y+a.center-q.y,a.z-q.z);
    if(gap>beamRadius*.6){steer({x:q.x,z:q.z,height:q.y-a.center},{look:false});aim(u);empOnly();
      if(gap<10){i.ab=false;if(a.ab)i.z=-1;}}
    else{i.x=i.z=0;i.fly=a.y+a.center<q.y-.4;aim(u);empOnly();}
    return i;
  }
  // Overheat: close in and pour it on.
  if(p?.state==='overheat'){fight(u,46);return i;}
  // The pulse ring: leave its plane.
  const ring=(s.rings??[]).find(r=>!r.hit&&t>r.at-1.1&&(t<r.at||(t-r.at)*46<range(a,r)+8));
  if(ring&&!state.noEvade&&Math.abs(a.y+a.center-ring.y)<11){
    const above=a.y+a.center>ring.y-2;i.fly=above&&a.en>run.frame.qb.cost*.4;
    if(u)aim(u);return i;
  }
  if(u)evadeBossFire(run,i,state);
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  if(z.has('rescue-w2-clear')&&!z.has('rescue-w3-open')&&!s.supplied&&!state.skipSupply){
    const port=run.stage.services.find(sv=>sv.id==='rescue-purge-service');
    if(port){steer({x:port.x,z:port.z,height:port.height+3},{boost:range(a,port)>140});return i;}
  }
  // state.spareBombers (the screenshot run only): leave the bombers until one has dropped, so the strike on the glass is seen.
  const spare=w=>state.spareBombers&&w.type==='bomber'&&!(s.bombSerial>0);
  const usable=w=>w.hp>0&&!w.departed&&!w.untargetable&&w.faction!=='ally'&&w.id!==purgeId&&!spare(w)&&run.visible(a,w);
  const rank=w=>(w.type==='bomber'?0:w.rescueRole==='dome'&&!(w.hurt>0)?1:2)*400+range(w,a)+Math.abs(w.y-a.y)*.5;
  const foes=run.units.filter(usable).sort((w,q)=>Number(run.target===q)-Number(run.target===w)||rank(w)-rank(q));
  if(foes[0]){fight(foes[0],foes[0].type==='bomber'?30:24);return i;}
  // Nothing in sight: hold near the dome front (the waves come to it); face the enforcer when it is there, holding fire
  // for its overheat (the armoured hull takes a third: rounds are kept for the window).
  if(u&&p?.state!=='descend'){fight(u,90);if(!(u.stagger>0))i.fire=[false,false,false,false];return i;}
  steer({x:0,z:110,height:30},{boost:false});
  return i;
}
// Glass clearance: off the main dome's lower slope (a frame pressed against the glass leaves the chase camera no room).
const domeR=65.38,domeCy=-13.38,domeBase=64;
function clearGlass(run,i){
  const a=run.actor,p=run.units.find(w=>w.id===purgeId&&w.hp>0)?.purge;
  if(!i||run.combatComplete||p&&(p.state==='charge'||p.state==='fire'))return;
  const d=Math.hypot(a.x,a.z);if(d>domeBase+12)return;
  const top=d<domeBase?domeCy+Math.sqrt(domeR*domeR-d*d):0;if(a.y>top+9)return;
  const yaw=Math.atan2(a.x,-a.z)-run.view.yaw;i.x=Math.sin(yaw);i.z=Math.cos(yaw);i.fly=true;i.ab=false;
}
export const rescuePilot=(run,state,...rest)=>{
  const input=rescuePilotInput(run,state,...rest),a=run.actor;
  clearGlass(run,input);
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
