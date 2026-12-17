// S9-A chapter 9 test pilot: the same inputs a player has (no teleport, no forced damage).
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const station=z=>900-z;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const at=(s,x,height)=>({s,x,z:900-s,height});
const deckTop=40.06,hangar=20,shaftS=1651,bridgeTop=70,escortDeckTop=20;
const seaRoute=[at(150,8,46),at(420,-6,46),at(700,8,47),at(866,0,deckTop+6)];

function arkPilotInput(run,state){
  const a=run.actor,v=run.view,s=station(a.z),t=run.time;
  const xrAuto=run.xrHardTracking==='standard'||run.xrHardTracking==='weak';
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.45&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const steer=(p,{boost=true,hover=false}={})=>{
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=p.height-a.y;
    face(yaw,Math.atan2(dy,Math.max(15,d)));
    if(run.hard&&run.target)i.lock=true;
    move(yaw,Math.min(1,d/7));
    i.fly=dy>1.2||hover&&dy>-.5||state.stalled&&d>2;
    if(a.ab&&(d<(state.shortest?29:37)||Math.abs(angle(yaw-v.yaw))>.52||i.fly))i.z=-1;
    if(boost&&d>(state.shortest?55:92)&&a.abPhase==='idle'&&a.en>a.maxEn*(state.shortest?.48:.62)&&!i.fly&&Math.abs(i.lookX)<.045)i.ab=true;
  };
  const fire=(u,boss)=>{
    // MERGE-S9-C2: a boss out of sight for 8 s (it followed the pilot down off the bridge and into the shaft while the
    // pilot hugged the hull at sea level) is chased the way a player would: over its position above the bridge roof,
    // then down onto it. Without this one counter seed stood at the hull for the rest of the 900 s.
    if(boss){
      if(run.visible(a,u)||state.bossSeen==null||state.bossSeen>t)state.bossSeen=t;
      if(t-state.bossSeen>8){
        const over={x:u.x,z:u.z,height:Math.max(u.y,bridgeTop)+4};
        if(range(a,over)>6)steer(over,{boost:false});
        else{face(heading(a,u),-1.2);i.fly=false;}
        return;
      }
    }
    const d=range(a,u),yaw=heading(a,u),velocity=u.travelVelocity??{x:0,y:0,z:0},lead=Math.min(.16,d/590);
    const p={x:u.x+velocity.x*lead,z:u.z+velocity.z*lead};
    face(heading(a,p),Math.atan2(u.y+u.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
    if(a.ab){i.z=-1;return;}
    const fixed=u.spec.speed===0;
    // Empty magazines: close in and use the blade (always fitted on the left hand).
    const dry=[0,2,3].every(k=>!run.frame.weapons[k]?.part||run.mounts[k]?.remaining===0);
    const keep=dry?7:boss?24:fixed?30:22;
    let drift=boss?(Math.sin(t*.7)>0?.77:-.77):fixed?0:.35*Math.sign(Math.sin(t*.5));
    if(boss&&!run.visible(a,u)){state.coverDir??=a.x>=0?1:-1;drift=state.coverDir*.96;}
    else state.coverDir=null;
    const forward=clamp((d-keep)/21,-.5,1);
    let x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,z=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    if(boss){
      if(Math.abs(a.x)>110)x-=Math.sign(a.x)*.64;
      if(s<1610)z-=.55;
      if(s>1805)z+=.55;
    }
    move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
    const dy=u.y+(fixed?u.center*.4:0)-a.y;
    i.fly=(boss?dy>5:dy>3)&&a.en>a.maxEn*(boss?.26:.22)||s>=1641&&s<1662&&a.y<deckTop+2&&station(u.z)>1660||
      s<845&&a.y<20&&a.en>a.maxEn*.1;
    if(state.live&&run.hard&&run.target&&run.target!==u)i.lock=true;
    if(boss)evadeBossFire(run,i,state);
    const attack=u.arkAttack;
    if(boss&&attack&&attack.at-t<(state.dodgeWindow??.26)&&attack.at>=t&&a.en>=run.frame.qb.cost&&!state.noEvade){
      i.x=drift<0?-1:1;i.z=0;i.qb=true;
    }
    const tracked=run.fireControl.engaged&&run.target===u;
    if((tracked||Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,u)){
      if(state.live&&!run.hard&&run.target?.id===u.id)i.lock=true;
      i.fire=[d<143,d<(dry?14:boss?21:28),d<139,d<129];
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
    }
    if(xrAuto&&tracked){if(Math.abs(angle(yaw-v.yaw))>.67)i.lock=true;else i.lookX=i.lookY=0;}
  };
  // Clear of an overhead buoy before climbing (the disks have solid undersides).
  const overhead=run.stage.disks?.find(d=>Math.hypot(a.x-d.x,a.z-d.z)<d.radius+2&&a.y<d.height-d.depth);
  if(overhead&&!run.combatComplete){
    const yaw=Math.atan2(a.x-overhead.x,overhead.z-a.z);
    move(yaw,1);i.fly=false;face(v.yaw,0);return i;
  }
  // A sill or lip that stops a walking hull: hop it, as a player would.
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.cinematic)return i;
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  const boss=run.units.find(u=>u.id==='ark-llama'&&u.hp>0&&!u.departed);
  if(boss){fire(boss,true);return i;}
  const zones=run.zones;
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&run.visible(a,u)&&range(a,u)<(u.spec.speed===0?135:110)&&
    (!u.emplacement||u.emplacement.active||u.type==='EM'&&state.flak!==false)&&
    !(u.type==='EM'&&!zones.has('ark-deck'))&&!(u.type==='pod'&&!zones.has('ark-deck'));
  // The fast routes still clear the squadrons the A and B gates count.
  const gated=!zones.has('ark-a-clear')||zones.has('ark-deck')&&!zones.has('ark-b-clear');
  const squadron=state.fast&&!gated?null:run.units.filter(u=>u.squadron&&usable(u)&&range(a,u)<90)
    .sort((u,w)=>Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a))[0];
  if(squadron&&!(s>=1450)){fire(squadron,false);return i;}
  // MERGE-S9-C2: keep the current target while it stays usable (as the squadron pick does). MISSILE-2's single
  // charge fills on one lock, so a pick that flips each time a pillar hides the nearer turret never launches.
  const field=run.units.filter(u=>!u.squadron&&!u.spec.boss&&usable(u))
    .sort((u,w)=>(u.type==='pod'?0:1)-(w.type==='pod'?0:1)||Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a));
  const target=field[0];
  if(target&&(target.type!=='EM'||zones.has('ark-pods-clear')||range(a,target)<70)){fire(target,false);return i;}
  if(!zones.has('ark-a-clear')){
    const g=run.stage.mission.guide(run);
    if(g){steer({...g,height:Math.max(g.height+4,escortDeckTop)});return i;}
  }
  if(!zones.has('ark-deck')){
    const leg=seaRoute.find(p=>p.s>s+12)??seaRoute.at(-1);
    steer(leg.s===866&&s>820?{...leg,height:deckTop}:leg);
    return i;
  }
  if(!zones.has('ark-pods-clear')){
    const g=run.stage.mission.guide(run);
    if(g)steer({...g,height:deckTop+6});
    return i;
  }
  if(!zones.has('ark-b-clear')){
    const g=run.stage.mission.guide(run);
    if(g){steer({...g,height:Math.max(g.height,deckTop+4)});return i;}
  }
  if(!zones.has('ark-interior')){
    const hole=at(1465,0,hangar);
    if(range(a,hole)>5)steer({...hole,height:deckTop+4},{boost:range(a,hole)>120});
    else{face(v.yaw,-.3);}
    return i;
  }
  if(!zones.has('ark-shutter-down')){
    const g=run.stage.mission.guide(run);
    if(g)steer({...g,height:hangar+3},{boost:false});
    return i;
  }
  const shaft=at(shaftS,0,a.y<deckTop-6?hangar:bridgeTop+4);
  steer(range(a,shaft)>3?{...shaft,height:hangar+1}:shaft,{boost:false,hover:true});
  if(range(a,shaft)<4)i.fly=true;
  return i;
}
// MERGE-S9-C2: the climb button is let go for one frame where the engine needs a fresh press, as a player does:
// after the EN runs dry (awaitFlyRelease), and when stalled on a deck with it still held (a jump starts only on a
// press; holding it on the ground does nothing, which left the pilot standing on a destroyer's superstructure).
export const arkPilot=(run,state,...rest)=>{
  const input=arkPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
