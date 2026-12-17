// S20-A chapter 20 test pilot: the same inputs a player has (no teleport, no forced damage).
// Opening: fight the awake like drones in reach, dock at the joint supply pad, fly toward the basin centre. Raid: every
// warned strike ring that holds the pilot is left at once (a quick boost when it is about to land); the feed lasers get a
// side step. While the barrier stands the pilot holds a spot 95 m off it toward itself (inside the 350 m lock) and fires;
// cycle 2's drone ring round Grok comes first; cycle 3 climbs Grok's footholds to the top one. The core window: aim and
// fire (the sniper and rail hands make a direct hit). With `mount` (or a kit without sniper or rail hands) it boards the
// nearest rail mount before the cut and fires the mount at the open core instead. `seed` shifts the pilot's swing and
// waiting spot (the five-seed runs).
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const sniperKinds=['needle','linear'];

function wormPilotInput(run,state){
  state.phase??=state.seed?((Math.imul(state.seed,2654435761)>>>0)/4294967296)*Math.PI*2:0;
  const K=run.stage.mission.pilotKit,a=run.actor,v=run.view,t=run.time;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.42&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const eyeY=()=>a.y+(run.frame.sightHeight??2.45);
  const steer=(p,{boost=true,look=true}={})=>{
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=p.height-a.y;
    if(look)face(yaw,Math.atan2(dy,Math.max(15,d)));
    move(yaw,Math.min(1,d/7));
    i.fly=dy>1.2||state.stalled&&d>2;
    if(a.ab&&(d<(state.shortest?29:37)||Math.abs(angle(yaw-v.yaw))>.52||i.fly))i.z=-1;
    if(boost&&d>(state.shortest?55:92)&&a.abPhase==='idle'&&a.en>a.maxEn*(state.shortest?.48:.62)&&!i.fly&&Math.abs(i.lookX)<.045)i.ab=true;
  };
  const aim=(u,fire=true)=>{
    const c={x:u.x,y:u.y+u.center,z:u.z},d=range(a,c),velocity=u.travelVelocity??{x:0,y:0,z:0},lead=Math.min(.16,d/590);
    const p={x:c.x+velocity.x*lead,z:c.z+velocity.z*lead};
    face(heading(a,p),Math.atan2(c.y+velocity.y*lead-eyeY(),Math.max(1,range(a,p))));
    const tracked=run.fireControl.engaged&&run.target===u;
    if(state.live&&run.hard&&run.target&&run.target!==u)i.lock=true;
    if(fire&&(tracked||Math.abs(i.lookX)<.1&&Math.abs(i.lookY)<.1)&&run.visible(a,u)){
      if(state.live&&!run.hard&&run.target?.id===u.id)i.lock=true;
      const reach=Math.hypot(d,c.y-eyeY());
      i.fire=run.frame.weapons.map(w=>Boolean(w.part)&&reach<(w.range??w.part.maxRange??150)*.97);
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
    }
  };
  const fight=u=>{
    aim(u);
    if(a.ab){i.z=-1;return;}
    const d=range(a,u),yaw=heading(a,u);
    const keep=40,drift=.35*Math.sign(Math.sin(t*.5));
    const forward=clamp((d-keep)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,z=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
    const dy=u.y+2-a.y;
    i.fly=dy>3&&a.en>a.maxEn*.22;
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.cinematic)return i;
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  const w=run.worm,boss=run.units.find(u=>u.id==='worm-c03'&&u.hp>0&&!u.departed);
  // Strikes: leave every warned ring that holds the pilot (outward; a quick boost close to the landing).
  // A pilot working the rail mount through the cut and the window takes the hit rather than lose the shot.
  const holdMount=w?.rail?.on&&(w.mode==='window'||w.mode==='cut');
  if(!state.noEvade&&w&&!holdMount){
    for(const s of w.strikes){
      if(s.done)continue;
      const d=range(a,s);
      if(d>s.radius+9||a.y>s.y+s.height+3)continue;
      const out=d>.5?heading(s,a):v.yaw+Math.PI/2;
      move(out,1);i.ab=false;
      if(s.at-t<1.1&&a.en>=run.frame.qb.cost&&!(state.qbAt>t-.6)){i.qb=true;state.qbAt=t;}
      if(a.ab)i.z=-1;
      // Keep shooting what the pilot was shooting while it slides out.
      const target=run.target&&!run.target.untargetable&&run.target.hp>0?run.target:null;
      if(target){const save={x:i.x,z:i.z,qb:i.qb};aim(target);Object.assign(i,save);}
      return i;
    }
    if(w.attack?.kind==='feed'&&t>=w.attack.at-.25&&t<=w.attack.at+.2&&a.en>=run.frame.qb.cost&&!(state.qbAt>t-1)){
      i.qb=true;i.x=(state.side??=1);i.z=0;state.qbAt=t;if(Math.sin(t*1.7)>.6)state.side=-state.side;return i;
    }
  }
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&u.faction!=='ally'&&run.visible(a,u)&&range(a,u)<110&&!u.giantPart&&u.type==='drone';
  // The first rise: look at the rearing head until its card is done (the card goes up when it is in the sight).
  if(w&&w.cardAt!=null&&(!w.cardDone||boss?.intro&&!boss.intro.ended)){const h=w.frames[0].c;i.x=i.z=0;face(heading(a,h),Math.atan2(h.y-a.y-2.45,Math.max(1,range(a,h))));return i;}
  if(boss&&w.duelAt!=null)return raid(run,state,i,boss,{face,move,aim,steer,fight,usable});
  if(run.zones.has('worm-down')){i.x=i.z=0;return i;}
  const foes=run.units.filter(usable).sort((u,q)=>Number(run.target===q)-Number(run.target===u)||range(u,a)-range(q,a));
  if(foes[0]){fight(foes[0]);return i;}
  // Opening drones not yet in reach: the guide; then the pad; then hold near the centre for the rise.
  const g=run.stage.mission.guide(run);
  if(g?.id){steer({x:g.x,z:g.z,height:Math.max(20,g.height??20)});return i;}
  if(!state.skipSupply&&!run.zones.has('worm-raid')&&!run.claimedServices?.has('worm-raid-service')){steer({x:K.supply.x,z:K.supply.z,height:4});return i;}
  const hold={x:0,z:220,height:24};
  if(range(a,hold)>30){steer(hold);return i;}
  i.x=i.z=0;face(v.yaw,.1);
  return i;
}
function sniperKit(run){return run.frame.weapons.slice(0,2).some(w=>sniperKinds.includes(w.part?.kind));}
function raid(run,state,i,boss,{face,move,aim,steer,fight,usable}){
  const K=run.stage.mission.pilotKit,a=run.actor,t=run.time,w=run.worm,v=run.view;
  const unit=id=>run.units.find(u=>u.id===id);
  const core=unit('worm-core'),barrier=unit('worm-barrier-'+w.cycle);
  const useMount=state.mount||!sniperKit(run);
  // The mount paired with the hole the worm rose from (cycles 1 and 2), the nearest one under the cycle-3 arch.
  const mountOf=()=>(w.cycle<3&&K.mounts.find(m=>m.hole===w.hole))||K.mounts.reduce((p,q)=>range(a,p)<=range(a,q)?p:q);
  const onMount=Boolean(w.rail.on);
  // On the mount the sight is free: a hard lock on something else (a drone) is dropped first.
  if(onMount&&run.hard&&run.target&&run.target.id!=='worm-core')i.lock=true;
  // The window: fire at the open core (the mount, or the hands).
  if(core&&!core.untargetable){
    if(onMount){const c={x:core.x,y:core.y+core.center,z:core.z};face(heading(a,c),Math.atan2(c.y-(a.y+(run.frame.sightHeight??2.45)),range(a,c)));
      if(Math.abs(i.lookX)<.03&&Math.abs(i.lookY)<.03)i.fire=[true,false,false,false];return i;}
    aim(core);
    const c={x:core.x,z:core.z,height:core.y+core.center},d=Math.hypot(range(a,c),c.height-a.y);
    if(d>100){steer({...c,height:c.height-8},{boost:false,look:false});aim(core);}
    else{i.x=i.z=0;i.fly=a.y<c.height-14&&a.en>a.maxEn*.1;}
    return i;
  }
  // The mount plan: on the pad for the whole barrier (the slug breaks it too) and the cut; off only to dodge.
  const live=barrier&&!barrier.untargetable&&barrier.hp>1;
  if(useMount&&((w.mode==='hold'||w.mode==='hang')&&live||w.mode==='cut')){
    const m=mountOf();
    if(onMount){
      i.x=i.z=0;const c=w.mode==='cut'?(core??boss):barrier,p={x:c.x,y:c.y+c.center,z:c.z};
      face(heading(a,p),Math.atan2(p.y-(a.y+(run.frame.sightHeight??2.45)),range(a,p)));
      if(w.mode!=='cut'&&Math.abs(i.lookX)<.03&&Math.abs(i.lookY)<.03)i.fire=[true,false,false,false];
      return i;
    }
    const d=range(a,m);
    steer({x:m.x,z:m.z,height:m.top},{boost:d>90});
    if(d<14){i.fly=a.y<m.top+.5&&d>3;if(a.y>m.top+.4)i.fly=false;}
    return i;
  }
  if(w.mode==='cut'){
    // Hold the spot the core will face (it turns to the pilot at the cut).
    i.x=i.z=0;const c=core??boss;face(heading(a,c),Math.atan2(c.y+c.center-a.y,range(a,c)));return i;
  }
  // Cycle 2's drone ring round Grok, then any drone close by while the worm is under the sand.
  const trap=run.units.filter(u=>u.trap&&u.hp>0&&!u.departed);
  if(trap.length){const u=trap.sort((p,q)=>range(a,p)-range(a,q))[0];if(range(a,u)>100){steer({x:u.x,z:u.z,height:u.y});aim(u,false);return i;}fight(u);return i;}
  const holding=(w.mode==='hold'||w.mode==='hang')&&barrier&&!barrier.untargetable&&barrier.hp>1;
  if(!holding){
    const near=run.units.filter(usable).sort((p,q)=>range(a,p)-range(a,q))[0];
    if(near){fight(near);return i;}
    // Wait for the next rise at a spot off its hole (cycle 2: hole B; cycle 3: the vortex), keep moving.
    const next=w.cycle===2?K.holes.find(h=>h.id==='b'):w.cycle===3?K.vortex:K.holes.find(h=>h.id===w.hole)??K.holes[0];
    const toward=Math.atan2(a.x-next.x,next.z-a.z),off=130;
    const spot={x:next.x+Math.sin(toward+Math.sin(t*.2+state.phase)*.6)*off,z:next.z-Math.cos(toward+Math.sin(t*.2+state.phase)*.6)*off,height:30};
    steer(spot,{boost:range(a,spot)>140});
    return i;
  }
  // Cycle 3: up Grok's footholds (rest on each until the EN is back), the top one is the sniping perch.
  const disks=run.stage.disks??[];
  if(w.mode==='hang'&&disks.length&&!useMount){
    const stand=disks.find(d=>Math.hypot(a.x-d.x,a.z-d.z)<d.radius-.5&&Math.abs(a.y-d.height)<.6&&a.grounded);
    const idx=stand?disks.indexOf(stand):-1;
    // The next step up once the EN is back (each hop is about 50 m of climb); on the top step, stay and shoot.
    const top=idx===disks.length-1;
    if(stand&&(top||a.en<a.maxEn*.55)){i.x=i.z=0;aim(barrier,top);return i;}
    // The hop target holds until the pilot stands on it (or falls well below it: then the step under it).
    if(idx>=0)state.hop=idx+1;
    let hop=state.hop??0;
    if(hop>0&&a.y<disks[hop-1].height-12)hop=state.hop=disks.findLastIndex(d=>d.height<a.y+4)+1;
    const target=disks[Math.min(hop,disks.length-1)];
    // On the sand under the stair with low EN: wait for it before the first hop.
    if(!stand&&a.grounded&&a.y<target.height-30&&a.en<a.maxEn*.85){i.x=i.z=0;aim(barrier,false);
      const g=range(a,target);if(g>40)move(heading(a,target),Math.min(1,(g-30)/8));return i;}
    const d=range(a,target),dy=target.height-a.y;
    if(state.log&&Math.floor(t*2)!==state.logAt){state.logAt=Math.floor(t*2);state.log.push([t.toFixed(1),idx,disks.indexOf(target),d.toFixed(1),dy.toFixed(1),a.grounded,Math.round(a.en),a.enDepleted]);}
    // Climb beside the rim to 2 m over the top, slide over and drop onto it.
    aim(barrier,false);
    if(a.y>target.height-.2&&d<target.radius-1){move(heading(a,target),Math.min(.5,d/6));i.fly=false;i.boost=false;return i;}
    if(a.y>target.height+1.5){move(heading(a,target),Math.min(1,d/5));i.fly=false;return i;}
    if(d<target.radius+3){move(heading(target,a),d<target.radius+1.5?.7:0);}
    else move(heading(a,target),Math.min(1,(d-target.radius-2)/5));
    i.fly=a.en>a.maxEn*.04||dy>0;
    return i;
  }
  // The barrier: hold 95 m off it toward the pilot (inside the lock), at its height, and fire.
  const b={x:barrier.x,z:barrier.z,y:barrier.y+barrier.center},away=Math.atan2(a.x-b.x,b.z-a.z);
  // 40 m under the barrier, 85 m out: inside the lock, the EN lasts (below a fifth the pilot sinks to recover it).
  const swing=Math.sin(t*.3+state.phase)*.25;
  const spot={x:b.x+Math.sin(away+swing)*85,z:b.z-Math.cos(away+swing)*85,height:clamp(b.y-40,14,280)};
  const d=range(a,spot);
  if(d>8){steer(spot,{boost:d>130,look:false});}
  else{i.x=i.z=0;}
  aim(barrier);
  const dy=spot.height-a.y;i.fly=dy>1&&a.en>a.maxEn*(state.sinking?.45:.2);
  state.sinking=a.en<a.maxEn*.2||state.sinking&&a.en<a.maxEn*.45;
  return i;
}
export const wormPilot=(run,state,...rest)=>{
  const input=wormPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
