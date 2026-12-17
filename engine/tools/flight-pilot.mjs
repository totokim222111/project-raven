import {climbOver} from './obstacle-hop.mjs';
// These pilots issue the same axes, triggers and edge presses available to a player.
function relicApproach(r,state){
  const zone=r.stage.zones?.find(z=>z.id==='relic'),next=r.waypoint;
  if(zone&&r.stage.checklist&&next?.id==='relay'&&r.guide===next&&!r.zones.has('relic'))
    return {name:'정비 선창 우현 진입',x:next.x+19,z:next.z+20,height:14,radius:23};
  const atGate=r.stage.checklist&&r.waves.has(r.stage.waves.at(-1).id);
  if(!zone||r.zones.has(zone.id)||!atGate&&(!next||next.id!==r.stage.waves.at(-1).id||r.guide!==next))return null;
  const road=r.stage.field?.serviceRoads?.find(d=>d.points.some(p=>p[0]===zone.x&&p[1]===zone.z));
  if(!road)return null;
  const lastFix=next?.via?.at(-1)?.at,index=lastFix?road.points.findIndex(p=>p[0]===lastFix[0]&&p[1]===lastFix[1])+1:1;
  state.detour??=index;
  while(state.detour<road.points.length){
    const [x,z]=road.points[state.detour];
    if(x===zone.x&&z===zone.z)return {name:zone.name,x,z,height:2,radius:zone.radius*.8,vertical:7,dock:true};
    if(Math.hypot(r.actor.x-x,r.actor.z-z)>28)return {name:road.name+state.detour,x,z,height:10,radius:26};
    state.detour++;
  }
  return null;
}
// COLLIDE-2: a pilot held up by a solid that used to be a pass-through picture lifts and veers (obstacle-hop.mjs).
export function flightPilot(r,tactic,state={}){return flightPilotInput(r,tactic,state);}
// COLLIDE-3: a pilot who loses sight of the boss behind a building for 0.6 s strafes to the side from which the boss
// shows again (probes 10 m either way), or climbs when neither side sees it. Stick and boost only.
export function regainSight(r,input,state){
  const a=r.actor,b=r.boss;
  if(!b||b.hp<=0||r.visible(a,b)){state.blindSince=null;return false;}
  state.blindSince??=r.time;
  if(r.time-state.blindSince<.6)return false;
  const to=Math.atan2(b.x-a.x,-(b.z-a.z)),first=state.side??1;
  const sees=s=>{const p={...a,x:a.x+Math.cos(to)*s*10,z:a.z+Math.sin(to)*s*10};return r.visible(a,p)&&r.visible(p,b);};
  const s=sees(first)?first:sees(-first)?-first:0;
  if(s){state.side=s;input.x=s;input.z=Math.hypot(a.x-b.x,a.z-b.z)>30?.5:0;}
  else input.fly=a.en>a.maxEn*.2&&!(a.grounded&&a.flyHeld);
  return true;
}
// COLLIDE-3: a player's answer to a boss warning, for test pilots that call it after their own steering. On the
// boss arsenal warning lamp (attackWarningUntil, drawn on the HUD) it quick-boosts square to the boss bearing just
// before the release, against the present sideways drift (the boss leads its aim along that drift), toward the side
// with 12 m of room, and keeps strafing that way. Stick and QB only. (Answering every counter-aim as well spent the
// energy the climb needs and lost more fights: chapter 1 golem 8/22 against 17/22 at the same lead.)
export function warningJuke(r,input,state,lead=.35){
  const a=r.actor,b=r.boss;
  if(!b||b.hp<=0||a.en<r.frame.qb.cost)return false;
  const lamp=(b.attackWarningUntil??0)-r.time;
  if(!(lamp>0&&lamp<lead)||state.juked===b.attackWarningUntil)return false;
  state.juked=b.attackWarningUntil;
  const to=Math.atan2(b.x-a.x,-(b.z-a.z)),lateral=a.vx*Math.cos(to)+a.vz*Math.sin(to);
  const first=Math.abs(lateral)>1?-Math.sign(lateral):-(state.side??1);
  const open=s=>{const y=to+s*Math.PI/2;return r.visible(a,{x:a.x+Math.sin(y)*12,y:a.y,z:a.z-Math.cos(y)*12,center:a.center});};
  const s=open(first)?first:open(-first)?-first:first,y=to+s*Math.PI/2;
  input.x=Math.sin(y-r.view.yaw);input.z=Math.cos(y-r.view.yaw);input.qb=true;state.side=s;
  return true;
}
function flightPilotInput(r,tactic,state={}){
  const a=r.actor,t=r.target, time=r.time;
  const fast=tactic==='fast'||tactic==='double',stationary=tactic==='park'||tactic==='trade';
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:false,lock:!r.hard,cycle:0,repair:a.repair>0&&a.hp<a.maxHp*.5,fire:[true,true,true,true]};
  const localGuards=r.sector?.site&&r.units.some(u=>u.waveId===r.sector.id&&u.hp>0);
  const required=r.units.filter(u=>u.hp>0&&(r.sector?.targets?.includes(u.id)||u.supportWave===r.sector?.id&&u.supportWave));
  const interception=!fast&&r.units.some(u=>u.hp>0&&u.patrolAlert&&Math.hypot(u.x-a.x,u.z-a.z)<230);
  // A bounty sweep revisits the surviving picket even when its wingman already broke contact.
  const missed=tactic==='all'&&!localGuards&&!interception&&r.units.filter(u=>u.hp>0&&u.patrol&&
    u.type!=='courier'&&!u.patrolAlert&&(r.waves.has(u.patrol.leg)||r.patrolAlerts.has(u.patrol.id)))
    .sort((p,q)=>Math.hypot(p.x-a.x,p.z-a.z)-Math.hypot(q.x-a.x,q.z-a.z))[0];
  const search=missed?{x:missed.x,z:missed.z,height:missed.y+13,radius:12,name:missed.id}:null;
  const job=r.task&&(fast||!localGuards)&&!interception?r.task:null;
  const service=!fast&&!localGuards&&!interception&&r.stage.services?.find(p=>(p.afterCheckpoint?r.checkpointId===p.afterCheckpoint:p.afterTask===r.sector?.id)&&r.completedTasks.has(p.afterTask)&&
    !r.claimedServices.has(p.id)&&(a.hp<a.maxHp||r.frame.weapons.some((w,j)=>w.capacity!=null&&r.mounts[j].remaining<w.capacity)));
  const detour=tactic==='double'||tactic==='all'&&r.stage.checklist&&r.checkpointId&&!localGuards&&!interception&&!missed&&!service?relicApproach(r,state):null;
  const work=job||service||(detour?.dock?detour:null);
  const transit=r.waypoint&&!interception&&(fast||!localGuards);
  if(!stationary&&(work||transit||detour)){
    const mark=work||search||detour||r.guide||r.waypoint;
    i.lock=r.hard;i.fire.fill(false);
    const dx=mark.x-a.x,dz=mark.z-a.z,remaining=Math.hypot(dx,dz);
    if(state.mark!==mark.name||remaining<(state.closest??Infinity)-5){
      state.mark=mark.name;state.closest=remaining;state.approachTime=time;
    }
    const stuck=!work&&time-state.approachTime>2&&remaining>(mark.radius??30);
    const course=Math.atan2(dx,-dz),offsets=[0,.50,-.50,.99,-.99,1.49,-1.49,1.90,-1.90];
    const span=Math.min(remaining,13);
    const clear=yaw=>{
      const fx=Math.sin(yaw),fz=-Math.cos(yaw);
      return [-2,0,2].every(n=>{
        const origin={x:a.x+n*fz,y:a.y,z:a.z-n*fx,center:1};
        return r.visible(origin,{...origin,x:origin.x+fx*span,z:origin.z+fz*span});
      });
    };
    const offset=offsets.find(d=>clear(course+d))??0, travel=course+offset;
    const yaw=travel-r.view.yaw,angle=Math.atan2(Math.sin(yaw),Math.cos(yaw));
    i.lookX=Math.abs(angle)>.04?Math.max(-.045,Math.min(.045,angle)):0;
    const thrust=work?Math.max(0,Math.min(1,(remaining-work.radius*.32)/13)):1;
    i.x=Math.sin(yaw)*thrust;i.z=Math.cos(yaw)*thrust;
    if(fast&&job&&remaining<job.radius*.92){
      const inward=Math.max(-1,Math.min(1,(remaining-work.radius*.57)/4));
      const tangent=.83;
      const relative=course-r.view.yaw;
      i.x=Math.sin(relative)*inward+Math.cos(relative)*tangent;
      i.z=Math.cos(relative)*inward-Math.sin(relative)*tangent;
    }
    const cruiseHeight=work?mark.height+Math.min(work.vertical*.35,4.5):Math.max(mark.height??10,stuck?67:offset!==0?32:6);
    const pitch=Math.max(-.34,Math.min(.34,(cruiseHeight-a.y)/42));
    const elevation=pitch-r.view.pitch;
    i.lookY=Math.abs(elevation)>.022?Math.max(-.021,Math.min(.021,elevation)):0;
    if(a.enDepleted||a.en<a.maxEn*.19)state.coast=true;
    if(a.en>a.maxEn*.83)state.coast=false;
    const rising=a.y+a.vy*.34<cruiseHeight-1;
    i.fly=!state.coast&&rising&&(!work||mark.height>0||offset!==0)&&(!a.ab||offset!==0||stuck);
    if(a.grounded&&a.flyHeld&&!a.ab)i.fly=false;
    const spooling=a.abPhase==='charge';
    if((a.ab||spooling)&&(state.coast||work||remaining<30||Math.abs(angle)>.58))i.ab=true;
    else if(!state.coast&&!work&&!a.ab&&!spooling&&!a.abCooldown&&remaining>61&&Math.abs(angle)<.20)i.ab=true;
    return i;
  }
  const isPriority=u=>required.length?required.includes(u):!!u?.spec.boss;
  if(fast&&!required.length&&!r.units.some(u=>u.spec.boss&&!u.spec.fieldBoss)){i.fire.fill(false);i.lock=r.hard;return i;}
  if(!t||fast&&!isPriority(t)){
    const near=(fast&&required.length?required:fast?[r.boss].filter(Boolean):r.units.filter(u=>u.hp>0&&(!u.patrol||u.patrolAlert))).sort((u,v)=>Math.hypot(u.x-a.x,u.z-a.z)-Math.hypot(v.x-a.x,v.z-a.z))[0];
    if(fast&&!near){i.fire.fill(false);i.lock=r.hard;return i;}
    if(near){
      const dx=near.x-a.x,dz=near.z-a.z,err=Math.atan2(dx,-dz)-r.view.yaw;
      const pitch=Math.atan2(near.y+near.center-a.y-a.center,Math.hypot(dx,dz))-r.view.pitch;
      i.lookX=Math.max(-.045,Math.min(.045,Math.atan2(Math.sin(err),Math.cos(err))));
      i.lookY=Math.max(-.025,Math.min(.025,pitch));
    }
    if(a.ab||a.abPhase==='charge')i.ab=true;
    if(fast&&t&&!isPriority(t)){i.fire.fill(false);i.lock=r.hard;i.z=.4;return i;}
  }
  if(stationary){
    i.ab=a.ab;
    i.z=tactic==='trade'&&t&&r.targetDistance>27?.72:time<1.8?1:0;
    return i;
  }
  const distance=t?Math.hypot(a.x-t.x,a.z-t.z):80;
  // COLLIDE-2: on a stage with fitted solids, every 2 s the orbit strafes toward the side with more open room
  // (probes 24 m left and right), as a pilot keeps clear of the buildings around an arena.
  if(r.stage.solids?.length&&t?.spec?.boss&&time>(state.reside??0)){
    const room=sign=>{for(const d of [8,16,24]){if(!r.visible(a,{x:a.x+Math.cos(r.view.yaw)*sign*d,y:a.y,z:a.z+Math.sin(r.view.yaw)*sign*d,center:a.center}))return d;}return 32;};
    const right=room(1),left=room(-1);
    if(right!==left)state.side=right>left?1:-1;
    state.reside=time+2;
  }
  const lateral=state.side??1;
  const wall=(a.x*lateral*Math.cos(r.view.yaw)>r.stage.limits.x-18||a.z*lateral*Math.sin(r.view.yaw)>r.stage.limits.z-22);
  if(wall&&time>(state.flip??0)){state.side=-lateral;state.flip=time+1.1;}
  if(!fast&&t?.spec.boss&&time>(state.nextTarget??0)&&r.units.some(u=>u.hp>0&&!u.spec.boss&&Math.hypot(a.x-u.x,a.z-u.z)<172&&r.visible(a,u))){
    i.cycle=1;state.nextTarget=time+.48;
  }
  const b=r.boss,kind=b?.pattern?.kind;
  const airborne=time%6.3;
  const outOfRangedHands=r.frame.weapons.slice(0,2).every((w,slot)=>['blade','lash','smash'].includes(w.action)||r.mounts[slot].remaining===0);
  const close=outOfRangedHands||r.frame.weapons.filter(w=>['blade','lash','smash'].includes(w.action)).length>=2||r.frame.weapons[1].action==='smash'||t?.stagger>0;
  if(a.en<a.maxEn*.28)state.recharging=true;
  if(a.en>a.maxEn*.65)state.recharging=false;
  i.fire=r.frame.weapons.map((w,slot)=>{
    // The route pilot keeps its formation and pursues optional bounties in order.
    const range=w.family==='melee'?w.driveDistance+w.edgeReach:w.range;
    if(!t||r.targetDistance>range+1)return false;
    if(w.cost&&(state.recharging||a.en<w.cost))return false;
    if(w.finisher&&w.lockTime&&!r.canGuide(w))return false;
    if(w.finisher&&!t.spec.boss&&r.mounts[slot].remaining<=w.projectiles*2)return false;
    return !w.finisher||t.hp>210||t.stagger>0;
  });
  // Avoid committing a lunge or a braced shoulder into the golem's visible counter-beam warning.
  const hands=r.frame.weapons.slice(0,2);
  let saveFooting=Boolean(b?.aim?.volley?.ray);
  if(hands.some(w=>w.family==='melee')&&!(t?.stagger>.37)){
    const flanked=hands.every(w=>w.family==='melee')&&r.units.some(u=>u.supportWave&&u.hp>0);
    const attackCycle=Math.max(hands[0].cycle,hands[1].cycle)+(flanked?1.20:.70);
    saveFooting||=time%attackCycle>(flanked?.23:.32);
  }
  if(saveFooting)for(const [slot,w] of r.frame.weapons.entries()){
    if(w.family==='melee'||w.finisher&&!w.lockTime)i.fire[slot]=false;
  }
  i.fly=airborne<1.40&&!state.recharging||kind==='ring'&&a.y<9&&a.en>8;
  i.x=state.side??1;
  i.z=!t ? .55 : distance>(outOfRangedHands?11:close?21:37)?1:distance<(outOfRangedHands?6:13)?-.72:.14;
  const threat=r.units.some(u=>u.hp>0&&u.aim&&u.aim.left<.19&&Math.hypot(a.x-u.aim.point.x,a.z-u.aim.point.z)<12);
  const nearMark=(kind==='rain'||kind==='mortar'&&a.y<9)&&b.marks.some(m=>Math.hypot(a.x-m.x,a.z-m.z)<b.pattern.radius+3);
  const sweep=kind==='sweep'&&Math.abs((a.x-b.x)*Math.cos(b.castYaw)+(a.z-b.z)*Math.sin(b.castYaw))<13;
  // COLLIDE-2: with solids a rush can stop beside the pilot instead of passing through a building, so on such a
  // stage the pilot also side-steps a charge lane it stands in at the end of the windup.
  const lane=r.stage.solids?.length&&kind==='charge'?b.lanes?.[0]:null;
  const inLane=Boolean(lane)&&(()=>{const dx=lane.to.x-lane.from.x,dz=lane.to.z-lane.from.z,n=dx*dx+dz*dz||1,
    t=Math.max(0,Math.min(1,((a.x-lane.from.x)*dx+(a.z-lane.from.z)*dz)/n));
    return Math.hypot(a.x-lane.from.x-dx*t,a.z-lane.from.z-dz*t)<(lane.radius??6)+a.radius+3;})();
  const imminent=(nearMark||sweep||inLane)&&b.phase>b.pattern.windup-.28;
  i.qb=(imminent||threat)&&time>(state.afterQB??0)&&a.en>=r.frame.qb.cost;
  if(i.qb)state.afterQB=time+1.55;
  // COLLIDE-2: the side-step out of a charge lane goes square to the lane, toward the side with 12 m of room.
  if(inLane&&b.phase>b.pattern.windup-.35&&a.en>=r.frame.qb.cost&&(i.qb||time>(state.afterQB??0))){
    const dx=lane.to.x-lane.from.x,dz=lane.to.z-lane.from.z,n=Math.hypot(dx,dz)||1,px=-dz/n,pz=dx/n;
    const open=sign=>r.visible(a,{x:a.x+px*sign*12,y:a.y,z:a.z+pz*sign*12,center:a.center});
    const offset=(a.x-lane.from.x)*px+(a.z-lane.from.z)*pz,first=Math.sign(offset)||1;
    const sign=open(first)?first:open(-first)?-first:first,yaw=Math.atan2(px*sign,-pz*sign);
    i.x=Math.sin(yaw-r.view.yaw);i.z=Math.cos(yaw-r.view.yaw);i.qb=true;
    state.afterQB=time+1.55;
  }
  if(t&&distance>85&&!a.ab&&a.en>a.maxEn*.65&&time>(state.afterAB??0)){i.ab=true;state.afterAB=time+4;}
  if(a.ab&&distance<45)i.z=-1;
  return i;
}
