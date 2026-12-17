import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
import {climbOver} from '../engine/tools/obstacle-hop.mjs';
const angle=t=>Math.atan2(Math.sin(t),Math.cos(t));
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function highwayPilotInput(run,state,point){
  const a=run.actor,v=run.view,t=run.time;
  const input={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:false,lock:false,cycle:0,
    repair:a.repair>0&&a.hp<a.maxHp*.45,interactHeld:false,fire:[false,false,false,false]};
  if(run.combatComplete){input.interactHeld=true;return input;}
  state.routing=false;state.following=false;
  const p=run.highwayProgress??point(2720);
  const active=u=>u.hp>0&&!u.departed&&!u.departing&&u.faction!=='neutral';
  const unit=id=>run.units.find(u=>u.id===id&&active(u));
  function face(yaw,pitch){
    input.lookX=clamp(angle(yaw-v.yaw),-.16,.16);
    input.lookY=clamp(pitch-v.pitch,-.105,.105);
  }
  function move(yaw,pace){
    input.x=Math.sin(yaw-v.yaw)*pace;input.z=Math.cos(yaw-v.yaw)*pace;
  }
  function steer(dest,allowAB=false){
    state.routing=true;
    const d=length(a,dest),yaw=Math.atan2(dest.x-a.x,a.z-dest.z);
    face(yaw,0);move(yaw,Math.min(1,d/11));
    input.fly=a.y<dest.height-1.7&&a.en>a.maxEn*.22;
    if(allowAB&&d>84&&a.abPhase==='idle'&&a.en>a.maxEn*.25&&Math.abs(angle(yaw-v.yaw))<.08)input.ab=true;
    if((!allowAB||d<50||Math.abs(angle(yaw-v.yaw))>.27)&&a.ab)input.z=-1;
  }
  function fight(target,standoff){
    const dist=length(a,target),lead=Math.min(.23,dist/750),gun=run.frame.weapons[0];
    const motion=target.travelVelocity;
    const aim={x:target.x+(motion?.x??0)*lead,y:target.y+target.center+(motion?.y??0)*lead,z:target.z+(motion?.z??0)*lead};
    const yaw=Math.atan2(aim.x-a.x,a.z-aim.z),pitch=Math.atan2(aim.y-a.y-a.center,Math.max(1,length(a,aim)));
    face(yaw,pitch);
    const near=run.stage.arenaRank?{x:0,z:0,height:0}:point(clamp(p.s,2228,4735),0);
    let moveX=0,moveZ=0;
    const add=(dir,power)=>{moveX+=Math.sin(dir)*power;moveZ-=Math.cos(dir)*power;};
    if(target.type==='engine'){
      state.following=point(p.s,0);
      const follow=point(clamp(run.train.nose-28,3785,4770),-23);
      add(Math.atan2(follow.x-a.x,a.z-follow.z),clamp(length(a,follow)/8,0,1));
    }else{
      add(yaw,clamp((dist-standoff)/23,-.81,1));
      add(yaw+Math.PI*.5,Math.sin(t*1.9)*.28*(state.mirror??1)); // checkpoint retries mirror the weave
      const edge=length(a,near);
      const leash=run.stage.arenaRank?84:21;
      if(edge>leash)add(Math.atan2(near.x-a.x,a.z-near.z),clamp((edge-leash)/20,0,1.4));
    }
    move(Math.atan2(moveX,-moveZ),Math.min(1,Math.hypot(moveX,moveZ)));
    if(a.ab){input.z=-1;return;}
    const safeHeight=target.type==='engine'?point(p.s).height:near.height;
    input.fly=a.y<safeHeight-.9&&a.en>a.maxEn*.22;
    if(target.dashPhase==='run'&&target.dashUntil-t>.42&&dist<83){
      input.qb=true;input.x=Math.cos(yaw-v.yaw);input.z=-Math.sin(yaw-v.yaw);
    }
    evadeBossFire(run,input,state);
    if(!run.visible(a,target)||Math.abs(angle(yaw-v.yaw))>.19||Math.abs(pitch-v.pitch)>.18)return;
    input.fire[0]=dist<gun.range;
    input.fire[1]=dist<32||run.frame.weapons[1].part?.charged&&dist<56;
    input.fire[2]=dist<132;
    input.fire[3]=dist<118;
    for(const slot of [0,1]){
      const w=run.frame.weapons[slot];
      if(!input.fire[slot]||!w.part?.charged)continue;
      const key='charge'+slot;
      state[key]??=t+.78;
      input.fire[slot]=t<state[key];
      if(!input.fire[slot])state[key]=t+.83+w.cycle;
    }
  }
  if(run.stage.arenaRank){
    const foe=run.units.filter(active).sort((u,v)=>length(a,u)-length(a,v))[0];
    if(foe)fight(foe,42);
    return input;
  }
  if(dockForSupply(run,input,state))return input;
  if(state.rest&&!run.zones.has('siri-crossed')){
    if(p.s<271)steer(point(281,18));
    // COLLIDE-3: the rest-area benches (seat and back, drawn on the spur) are solid now; a walker who steps onto one
    // passes the bar above the jump line. The walk keeps to the open strip beside the pillars (side 57.5).
    else if(p.side<40&&p.s<340)steer(point(328,run.stage.solids?.length?57.5:51));
    else{
      steer(point(404,run.stage.solids?.length?57.5:51));
      if(state.rest==='jump'&&p.s>=347&&p.s<366)input.fly=true;
    }
    return input;
  }
  const grok=unit('grok'),engine=unit('socket-engine-core');
  if(state.route==='grok'&&grok&&run.waves.has('highway-d')&&!run.zones.has('grok-subdued')){
    fight(grok,39);
    return input;
  }
  if(engine&&p.s>=dStart-95&&length(a,engine)<260){
    fight(engine,28);
    return input;
  }
  const s=p.s+((p.s>=2150&&p.s<3780)?82:290);
  steer(point(Math.min(s,4780)),p.s<2090||p.s>=3780);
  return input;
}
const dStart=3800;

// WEAPON-CLASS: guided triggers are held while the pilot wants to fire and released once the salvo is charged.
// COLLIDE-3: the rest-area deck (benches, pillars, canopy beams, end wall) is solid now. On the way (not in a fight),
// a pilot held up by it lifts and veers to the open side (obstacle-hop); one that makes no headway for 1 s (caught
// under a canopy beam on a pillar top, where the centre line looks clear) side-steps for 0.8 s, alternating sides.
function unstick(run,input,state){
  const a=run.actor,t=run.time;
  if(!run.stage.solids?.length||!state.routing&&!state.following){state.unstickMark=null;return input;}
  if(t<(state.unstickUntil??0)){
    if(state.unstickYaw==null){input.x=state.unstickSide;input.z=-.25;return input;}
    const v=run.view;input.x=Math.sin(state.unstickYaw-v.yaw);input.z=Math.cos(state.unstickYaw-v.yaw);return input;
  }
  const mark=state.unstickMark;
  if(Math.hypot(input.x??0,input.z??0)<.5||!mark||Math.hypot(a.x-mark.x,a.z-mark.z)>1){state.unstickMark={x:a.x,z:a.z,t};return input;}
  if(t-mark.t>1){
    state.unstickSide=-(state.unstickSide??-1);state.unstickUntil=t+.8;state.unstickMark=null;state.unstickYaw=null;
    // MERGE-P-C3: in the core-engine follow the view faces the train, not the way the pilot is pushing, so the side-step
    // is taken square to the pushed direction in the world: first toward the road centre, then alternating. The
    // follow line (side -23) runs into sign-gantry legs and boost-ring segments; the body hooks on a box corner the
    // centre line clears, and with the COLLIDE-2 booster cap (combat.mjs) shifting the earlier fights' timing the
    // pilot stood there until the 300 s limit or until AP ran out.
    if(state.following){
      const v=run.view,push=v.yaw+Math.atan2(input.x,input.z),c=state.following;
      const centre=Math.cos(push)*(c.x-a.x)+Math.sin(push)*(c.z-a.z)>=0?1:-1;// right of the push is (cos, sin)
      state.unstickTurn=(state.unstickTurn??0)+1;
      const side=state.unstickTurn%2?centre:-centre;
      state.unstickYaw=push+side*Math.PI/2;
    }
  }
  return input;
}
export const highwayPilot=(run,state,...rest)=>salvoTrigger(run,unstick(run,climbOver(run,highwayPilotInput(run,state,...rest)),state));
