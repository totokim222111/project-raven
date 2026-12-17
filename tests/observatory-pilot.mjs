import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
import {climbOver} from '../engine/tools/obstacle-hop.mjs';
import {warningJuke} from '../engine/tools/flight-pilot.mjs';

const dt=1/60;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const wrap=n=>Math.atan2(Math.sin(n),Math.cos(n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function observatoryInput(run,state){
  const a=run.actor,v=run.view,t=run.time,units=run.units;
  const input={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:false,lock:false,cycle:0,
    repair:a.repair>0&&a.hp<a.maxHp*.60,interactHeld:false,fire:[false,false,false,false]};
  if(run.combatComplete){input.interactHeld=true;return input;}
  state.routing=false;
  function steer(p,top=p.y??p.height){
    state.routing=true;
    const length=distance(a,p),yaw=Math.atan2(p.x-a.x,a.z-p.z),delta=wrap(yaw-v.yaw),pace=Math.min(1,length/12);
    input.x=Math.sin(delta)*pace;input.z=Math.cos(delta)*pace;
    input.lookX=clamp(delta,-.11,.11);input.lookY=clamp(-v.pitch,-.06,.06);
    input.fly=a.y<top-1.25&&a.en>a.maxEn*.21;
  }
  const covered=u=>run.visible(a,u);
  const active=u=>u.hp>0&&!u.departed&&!u.departing;
  const fight=(target,radius=55)=>{
    const range=distance(a,target),lead=Math.min(.28,range/650);
    const aim={x:target.x+target.vx*lead,z:target.z+target.vz*lead,y:target.y+target.center+target.vy*lead};
    const yaw=Math.atan2(aim.x-a.x,a.z-aim.z),dy=wrap(yaw-v.yaw);
    const pitch=Math.atan2(aim.y-a.y-a.center,Math.max(1,distance(a,aim)));
    const open=covered(target),toward=clamp((range-radius)/29,-.65,.88);
    const dome=run.waves.has('dome');
    const anchor=run.stage.arenaRank?{x:0,z:0,y:6}:run.waves.has('deck')?{x:0,z:-775,y:68}:dome?{x:0,z:-325,y:48}:{x:0,z:a.z,y:30};
    const drift=dome&&target.type!=='projector'?.61:.09,edge=clamp((distance(a,anchor)-78)/21,0,1);
    input.lookX=clamp(dy,-.125,.125);
    input.lookY=clamp(pitch-v.pitch,-.082,.082);
    const home=wrap(Math.atan2(anchor.x-a.x,a.z-anchor.z)-v.yaw);
    // COLLIDE-4: in the solid dome a strafe that would carry the frame behind cover (a gallery wall, the drum) turns
    // the other way while that side keeps the line (held 1.2 s), as a player strafes along open ground.
    if(dome&&open&&target.type!=='projector'&&run.stage.solids?.length&&t>=(state.strafeHold??0)){
      const rx=Math.cos(yaw),rz=Math.sin(yaw),k=Math.sign(drift*(state.mirror??1))||1;
      const side=s=>run.visible({...a,x:a.x+rx*s*10,z:a.z+rz*s*10},target);
      if(!side(k)&&side(-k)){state.mirror=-(state.mirror??1);state.strafeHold=t+1.2;}
    }
    // A checkpoint retry mirrors the strafe (state.mirror) so the attempt is not a replay.
    const strafe=drift*(state.mirror??1);
    // COLLIDE-4: the armillary sphere in the middle of the dome (radius ~31 m, deck +4..+19 m) is solid now: a player
    // circles it instead of hovering in its rings. Inside 40 m of the middle, below its top, the stick leans outward.
    const armillary=dome&&!run.stage.arenaRank&&run.stage.solids?.length&&a.y<anchor.y+22?clamp((40-distance(a,anchor))/12,0,1):0;
    input.x=Math.sin(dy)*toward+Math.cos(dy)*strafe+Math.sin(home)*(edge-armillary);
    input.z=Math.cos(dy)*toward-Math.sin(dy)*strafe+Math.cos(home)*(edge-armillary);
    const orbital=run.hazards.some(h=>h.orbital&&h.age<.25&&distance(h.pos,a)<h.radius+6);
    // COLLIDE-3: the dome drum (deck +23 m) and its gallery walls are solid now. Outside the drum ring the pilot
    // climbs over it (deck +31 m, between the ribs) on its way back to the middle instead of pressing into it.
    const outside=dome&&!run.stage.arenaRank&&!run.waves.has('deck')&&distance(a,anchor)>94&&run.stage.solids?.length;
    input.fly=a.en>a.maxEn*.22&&(a.y<anchor.y-.65||orbital&&a.y<anchor.y+13||!open&&a.y<anchor.y+16||outside&&a.y<anchor.y+31);
    input.interactHeld=run.interaction?.action==='scan';
    if(!open&&dome&&target.type!=='projector')regainSight(run,input,state,target);
    if(!open||Math.abs(dy)>.20||Math.abs(pitch-v.pitch)>.16)return;
    const gun=run.frame.weapons[0];
    if(gun.part?.charged){
      state.charge??=t+.82;
      input.fire[0]=t<state.charge;
      if(!input.fire[0])state.charge=t+dt+gun.cycle+.82;
    }else input.fire[0]=range<gun.range;
    input.fire[1]=range<34;
    // WEAPON-CLASS: a guided pod is held (salvoTrigger lets go when the charge is full) and a grenade launcher is held
    // through its cooldown; other shoulders as before.
    const pod=run.frame.weapons[2];
    input.fire[2]=range<105&&(pod.salvoSeconds||pod.trajectory==='arc'?true:!run.mounts[2].cool&&(!pod.lockTime||run.canGuide(pod)));
    input.fire[3]=range<170;
  };
  const wave=run.stage.waves;
  if(run.stage.arenaRank||run.waves.has('dome')){
    const foe=['sd','midjourney','gem'].map(id=>units.find(u=>u.id===id&&active(u))).find(Boolean);
    if(foe){fight(foe,foe.id==='sd'?47:58);return input;}
    if(!run.stage.arenaRank&&!run.waves.has('deck')){
      const dest=run.stage.mission.contact(run);
      if(dest)steer(dest);
    }
    return input;
  }
  if(!run.waves.has('gallery')){steer({...wave[1].site,z:wave[1].site.z-15},30);return input;}
  input.interactHeld=run.interaction?.action==='scan';
  if(!run.zones.has('library')){
    if(a.z>262)steer({x:30,y:30,z:239});
    else if(a.x<66)steer({x:74,y:48,z:170});
    else steer({x:79,y:50,z:150},52.3);
    return input;
  }
  const projector=units.filter(u=>u.type==='projector'&&active(u)).sort((l,r)=>distance(a,l)-distance(a,r))[0];
  if(a.x>56&&a.y>=45&&!state.leftLibrary){
    if(a.z<220)steer({x:76,y:50,z:250});
    else state.leftLibrary=true;
    return input;
  }
  if(projector){
    if(covered(projector)){fight(projector,47);return input;}
    const beyond=projector.z<a.z?-1:1;
    steer({x:0,y:30,z:projector.z-beyond*15});
    return input;
  }
  steer({...wave[2].site,z:wave[2].site.z-13},48);
  return input;
}
// COLLIDE-3: the gallery statues and the dome drum are solid now. A body caught on a corner while its centre line is
// clear (obstacle-hop sees nothing) makes no headway: on the way to a contact (not in a fight), after 1 s under 1 m of
// travel the pilot side-steps for 0.8 s (alternating sides) while lifting, as a player backs off a corner. Stick and lift only.
function unstick(run,input,state){
  const a=run.actor,t=run.time;
  if(!run.stage.solids?.length||run.combatComplete)return input;
  if(!state.routing){state.unstickMark=null;state.unstickUntil=0;return input;}
  if(t<(state.unstickUntil??0)){
    input.x=state.unstickSide;input.z=-.25;input.fly=a.en>a.maxEn*.12;
    return input;
  }
  const pace=Math.hypot(input.x??0,input.z??0),mark=state.unstickMark;
  if(pace<.5||!mark||Math.hypot(a.x-mark.x,a.z-mark.z)>1){state.unstickMark={x:a.x,z:a.z,t};return input;}
  if(t-mark.t>1){
    state.unstickSide=-(state.unstickSide??-1);state.unstickUntil=t+.8;state.unstickMark=null;
  }
  return input;
}
// COLLIDE-4: the dome drum, the armillary sphere and the ribs hide the duo now (the before-collision fight had a clear
// line almost always; with the solids the pilot lost sight 35-70 % of the fight). A contact hidden for 0.4 s is found
// again as a player would: the nearest spot (side-step 12 m, climb 10 m, close in 15 m, or a mix) that sees it and can
// be reached in a straight line, held for 0.8 s. Stick and lift only.
function regainSight(run,input,state,target){
  const a=run.actor,t=run.time,v=run.view;
  state.hiddenSince??=t;
  if(t-state.hiddenSince<.4)return;
  if(!state.peek||t>state.peekUntil||state.peekId!==target.id){
    const to=Math.atan2(target.x-a.x,a.z-target.z),fx=Math.sin(to),fz=-Math.cos(to),rx=Math.cos(to),rz=Math.sin(to);
    const first=state.peekSide??1;state.peek=null;
    for(const [side,up,fwd] of [[first,0,0],[-first,0,0],[0,1,0],[first,1,0],[-first,1,0],[0,0,1],[first,0,1],[-first,0,1],[0,1,1],[first*2,0,0],[-first*2,0,0],[0,2,0]]){
      const p={...a,x:a.x+rx*side*12+fx*fwd*15,y:a.y+up*10,z:a.z+rz*side*12+fz*fwd*15};
      if(p.y>run.stage.limits.ceiling-6||Math.hypot(p.x,p.z+325)<38&&p.y<70||!run.visible(a,p)||!run.visible(p,target))continue;
      state.peek=p;state.peekSide=side?Math.sign(side):first;break;
    }
    state.peekUntil=t+.8;state.peekId=target.id;
  }
  const p=state.peek;
  if(!p){input.fly=a.en>a.maxEn*.2;return;}
  const delta=Math.atan2(p.x-a.x,a.z-p.z)-v.yaw,pace=Math.min(1,Math.hypot(p.x-a.x,p.z-a.z)/6);
  input.x=Math.sin(delta)*pace;input.z=Math.cos(delta)*pace;
  input.fly=p.y>a.y+1&&a.en>a.maxEn*.15;
}
function observatoryPilotInput(run,state={}){
  const idle={fire:[false,false,false,false]};
  if(dockForSupply(run,idle,state))return idle;
  // COLLIDE-3: held up by the solid dome drum on the way to a contact, lift and veer to the open side (obstacle-hop).
  const input=unstick(run,climbOver(run,observatoryInput(run,state)),state);
  const foe=run.stage.solids?.length&&run.waves.has('dome')?['sd','midjourney','gem'].map(id=>run.units.find(u=>u.id===id&&u.hp>0&&!u.departed)).find(Boolean):null;
  if(foe&&run.visible(run.actor,foe))state.hiddenSince=null;
  evadeBossFire(run,input,state);
  // COLLIDE-4: a boss warning lamp in the dome is answered with a square quick boost (flight-pilot warningJuke).
  if(foe&&!input.qb)warningJuke(run,input,state);
  // COLLIDE-4: Midjourney's gold sweep is a level beam drawn at the frame's height 0.88 s before it turns; a player
  // climbs out of its plane (the drum and ribs now give it more time on target: 3.7 k of a lost fight's damage).
  if(foe){
    const a=run.actor;
    for(const h of run.hazards)if(h.kind==='sweep'&&h.ownerId==='midjourney'&&h.age<h.life*.8&&Math.abs(a.y+a.center-h.pos.y)<4.6&&a.en>run.frame.qb.cost){input.fly=true;break;}
  }
  return input;
}

// WEAPON-CLASS: guided triggers are held while the pilot wants to fire and released once the salvo is charged.
export const observatoryPilot=(run,...rest)=>salvoTrigger(run,observatoryPilotInput(run,...rest));
