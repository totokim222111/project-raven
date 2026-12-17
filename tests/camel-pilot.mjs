// S18-A chapter 18 test pilot: the same inputs a player has (no teleport, no forced damage).
// Approach: fight the awake escorts in reach, dock at the depot supply, fly at the fortress. Raid: phase 1 holds a ring
// beside the marked (else the weakest) knee, out of the hull, above the stomp ring, side-steps the mortars; each storm
// it flies into Hyperclova's shield; phase 2 lands on the deck between the domes (hovers over the cryo vents), clears the
// near flak unless fast; phase 3 hovers by the open core and burns it before the 90 s run out.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);

function camelPilotInput(run,state){
  const {deckTop,fortress:F,onDeck,toLocal,toWorld,shieldPoint,stormState,camelRules}=run.stage.mission.pilotKit;
  const a=run.actor,v=run.view,t=run.time;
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
    const keep=fixed?34:24,drift=fixed?.2:.35*Math.sign(Math.sin(t*.5));
    const forward=clamp((d-keep)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,z=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
    const dy=u.y+(fixed?u.center*.6+2:0)-a.y;
    i.fly=dy>3&&a.en>a.maxEn*.22;
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.cinematic)return i;
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  const s=run.camel,f=s.f,boss=run.units.find(u=>u.id==='camel-c02'&&u.hp>0&&!u.departed);
  // The storm: into the shield (stay low under its dome).
  const storm=stormState(run);
  if(storm?.phase==='warn'&&!state.noShield){
    const c=shieldPoint(run),d=range(a,c);
    if(d>camelRules.storm.radius*.55||a.y>c.y+camelRules.storm.height*.6){
      steer({x:c.x,z:c.z,height:c.y+(c.y>10?3:10)},{boost:d>140});
      if(a.y>c.y+camelRules.storm.height*.5)i.fly=false;
      return i;
    }
  }
  if(boss&&s.duelAt!=null)return raid(run,state,i,boss,{face,move,aim,steer});
  if(run.zones.has('camel-down')){i.x=i.z=0;return i;}
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&u.faction!=='ally'&&run.visible(a,u)&&range(a,u)<(u.spec.speed===0?120:110)&&
    !u.giantPart&&u.type!=='camel'&&(u.awake||u.emplacement||u.dropped||u.squadron);
  const foes=run.units.filter(usable).sort((u,w)=>Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a));
  if(foes[0]&&!(state.fast&&run.zones.has('camel-raid'))){fight(foes[0]);return i;}
  // The escort line first (the raid waits for it), then the depot (supply), then the fortress (the raid opens within 430 m).
  if(!run.zones.has('camel-a-clear')&&run.bossSupply&&run.claimedServices?.has(run.bossSupply.id)){
    const g=run.stage.mission.guide(run);
    if(g?.id){steer({x:g.x,z:g.z,height:Math.max(18,g.height??18)});return i;}
  }
  // Route: the depot (supply) first, then the fortress (stop short; the raid opens within 430 m).
  const kit=run.stage.mission.pilotKit;
  if(!state.skipSupply&&!run.zones.has('camel-raid')&&!run.claimedServices?.has('camel-raid-service')){
    const p=kit.depot;steer({x:p.x,z:p.z,height:6});return i;
  }
  const fx=range(a,f);
  if(fx>190){const to=heading(a,f);steer({x:f.x-Math.sin(to)*170,z:f.z+Math.cos(to)*170,height:26});return i;}
  i.x=i.z=0;face(heading(a,f),.1);
  return i;
}
// The raid ring.
function raid(run,state,i,boss,{face,move,aim,steer}){
  const {deckTop,fortress:F,onDeck,toLocal,toWorld,camelRules}=run.stage.mission.pilotKit;
  const a=run.actor,t=run.time,s=run.camel,f=s.f,attack=boss.camelAttack,phase=boss.raidPhase??1,D=deckTop(f);
  const parts=run.units.filter(u=>u.giantPart&&u.hp>0&&!u.departed&&!u.untargetable);
  const core=parts.find(u=>u.id==='camel-core');
  if(phase>=2){
    // Deck work: the target is the core (phase 3), else the nearest live dome; a near active flak cluster first unless fast.
    const domes=parts.filter(u=>u.id.startsWith('camel-hump-')).sort((p,q)=>range(a,p)-range(a,q));
    const guns=run.units.filter(u=>u.emplacement&&u.hp>0&&!u.departed&&u.emplacement.active&&range(a,u)<70);
    const target=core??(!state.fast&&guns.length?guns.sort((p,q)=>range(a,p)-range(a,q))[0]:domes[0])??boss;
    // 원안 recommends the heat blade: stand on the deck 22 m from the target dome (blade reach) between the domes, or
    // hover beside the open core (phase 3).
    const dome=target.id?.startsWith('camel-hump-')?F.humps.find(h=>'camel-hump-'+h.id===target.id):null;
    const spot=phase>=3?{along:F.core.along,across:(state.side??1)*12,up:D+6}:{along:dome?dome.along+(dome.along>0?-22:22):F.core.along,across:0,up:D};
    const w=toWorld(f,spot.along,spot.across);
    const goal={x:w.x,z:w.z,height:spot.up+(phase>=3?0:1.5)};
    const d=range(a,goal),onTop=onDeck(f,a,0)&&a.y>=D-.5;
    // Never under the belly: below the deck inside the footprint, slide out sideways at the same height; beside the hull
    // below the deck, climb first and cross over the edge (the desktop capture once flew in under the kneeling body).
    const lp=toLocal(f,a),outside=Math.abs(lp.across)>F.hull.half+6||lp.along<F.hull.rear-8||lp.along>F.hull.front+30;
    if(a.y<D-1.5&&!outside){
      const side=Math.sign(lp.across)||1,o=toWorld(f,lp.along,side*(F.hull.half+16));
      move(Math.atan2(o.x-a.x,a.z-o.z),1);aim(target,true);i.fly=false;return i;
    }
    if(a.y<D+3&&outside){
      const side=Math.sign(lp.across)||1,o=toWorld(f,lp.along,side*(F.hull.half+12));
      const gap=Math.hypot(o.x-a.x,o.z-a.z);if(gap>4)move(Math.atan2(o.x-a.x,a.z-o.z),Math.min(1,gap/10));else{i.x=i.z=0;}
      aim(target,true);i.fly=a.en>a.maxEn*.06;return i;
    }
    const vent=attack&&(attack.kind==='vent'||attack.kind==='pulse')&&t>=attack.at-.35&&t<=attack.at+2.6;
    if(d>6||!onTop&&phase<3){
      steer({...goal,height:Math.max(goal.height,D+(d>40?10:2))},{boost:d>120,look:false});
      aim(target,true);
      if(!onTop&&a.y<D+4&&!onDeck(f,a,6))i.fly=true;
    }else{
      i.x=i.z=0;aim(target,true);
      i.fly=phase>=3?a.y<spot.up-1:false;
    }
    if(vent&&a.y<D+camelRules.vent.height+3.5&&a.en>a.maxEn*.08)i.fly=true;
    if(phase>=3&&a.y<D+6&&a.en>a.maxEn*.1)i.fly=true;
    if(a.y>Math.max(goal.height,D+camelRules.vent.height+3.5)+3)i.fly=false;
    return i;
  }
  // Phase 1: the marked knee, else the weakest.
  const legs=parts.filter(u=>u.id.startsWith('camel-leg-')).sort((p,q)=>p.hp-q.hp);
  const target=legs.find(u=>u.markedUntil>t)??legs[0]??boss;
  const l=toLocal(f,target),side=Math.sign(l.across)||1;
  // Beside the knee, within blade reach (원안 heat blade): 20 m out from the knee, a little ahead or behind, at knee height.
  const along=l.along+(Math.sin(t*.23)>.0?6:-6),out=Math.abs(l.across)+20;
  const w=toWorld(f,along,side*out);
  const goal={x:w.x,z:w.z,height:clamp(target.y+target.center,14,40)};
  const d=range(a,goal);
  if(d>4){move(heading(a,goal),Math.min(1,d/9));if(d>90&&a.abPhase==='idle'&&a.en>a.maxEn*.6&&Math.abs(angle(heading(a,goal)-run.view.yaw))<.06)i.ab=true;}
  aim(target,true);
  if(a.ab&&d<40)i.z=-1;
  const dy=goal.height-a.y;
  i.fly=dy>1&&a.en>a.maxEn*.2;
  if(attack?.kind==='stomp'&&attack.radius!=null){
    const gap=Math.hypot(a.x-attack.origin.x,a.z-attack.origin.z)-attack.radius;
    if(gap>0&&gap<16&&a.y<7&&a.en>a.maxEn*.06)i.fly=true;
  }
  if(attack?.kind==='mortar'&&t>=attack.at-.15&&t<=attack.at+1.6&&a.en>=run.frame.qb.cost&&!state.noEvade&&!(state.qbAt>t-1)){
    i.qb=true;i.x=(state.side??=1);i.z=0;state.qbAt=t;if(Math.sin(t)>.9)state.side=-state.side;
  }
  return i;
}
export const camelPilot=(run,state,...rest)=>{
  const input=camelPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
