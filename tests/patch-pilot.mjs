// S14 chapter 14 test pilot: the same inputs a player has (no teleport, no forced damage).
// Plaza: fight the nearest awake drone or guard bot, otherwise fly the plaza's middle under the arches to the dome gate.
// Ring: around the deck clockwise at 12 m, the relays first (the curtain holds the deck), the crew that closes in.
// Stage: dock at the supply point, drop onto the stage north of the tower, hold 44~52 m off the queen, circle; fire only
// the weapons whose attribute her armour has not learned (what the scan label shows), jump the shockwave, side-step
// the three-colour missiles and the shared arsenal.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
// Map knowledge the page can read too (no dist imports: the capture runs this source inline).
const origin=950,F=40,dome={x:0,z:origin-860,wall:262,deck:205,route:233,arena:150};
const plaza=s=>s<=40?0:s<=200?12*(s-40)/160:s<=300?12:s<=520?12+28*(s-300)/220:F;
const deckH=phi=>{const a=Math.abs(angle(phi));return F+55*clamp((a-.2)/2.7,0,1);};
const rOf=p=>Math.hypot(p.x-dome.x,p.z-dome.z),phiOf=p=>Math.atan2(p.x-dome.x,p.z-dome.z);
const ring=(phi,r,h)=>({x:dome.x+Math.sin(phi)*r,z:dome.z+Math.cos(phi)*r,height:h});
const station=p=>rOf(p)>=272||p.z>dome.z+dome.wall?origin-p.z:rOf(p)<dome.arena?1332+(dome.route-rOf(p)):600+angle(phiOf(p))*dome.route;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
// One damage attribute per weapon (parts.mjs damageAttribute, inlined).
const energyKinds=new Set(['plasma','pulseLaser','laser','wave','orbit','familiar']),explosiveKinds=new Set(['blast','dualGrenade','missile','vertical']);
const attributeOf=part=>part.energy||part.plasmaField||energyKinds.has(part.kind)?2:explosiveKinds.has(part.kind)?1:0;
function patchPilotInput(run,state){
  const a=run.actor,v=run.view,t=run.time,z=run.zones;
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
  const learned=u=>u?.patchLearned??[];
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
      // The queen: hold the weapons whose attribute her armour has learned (unless nothing else is left to fire).
      if(boss&&u.type==='minimax'&&!state.mono){
        const held=learned(u),usable=[0,1,2,3].filter(k=>run.frame.weapons[k]?.part&&run.mounts[k]?.remaining!==0&&!held.includes(attributeOf(run.frame.weapons[k].part)));
        if(usable.some(k=>i.fire[k]))for(const k of [0,1,2,3])if(!usable.includes(k))i.fire[k]=false;
      }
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
    const dy=u.y+(fixed?u.center*.6:2)-a.y;
    i.fly=dy>3&&a.en>a.maxEn*.22;
  };
  const sidestep=(o,key)=>{
    if(a.en<run.frame.qb.cost||a.stagger||a.qbLock>0)return false;
    const yaw=heading(o,a),side=state.dodgeSide=(state.dodgeSide??1)*-1,escape=yaw+side*Math.PI/2;
    i.x=Math.sin(escape-v.yaw);i.z=Math.cos(escape-v.yaw);i.qb=true;i.ab=false;state.dodged=key;
    return true;
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(z.has('patch-queen-down'))return i;
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  if(run.patch?.duelAt!=null)return duel(run,state,i,{face,move,aim,sidestep});
  const s=station(a),inside=rOf(a)<dome.wall&&s>=598;
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&u.faction!=='ally'&&run.visible(a,u)&&range(a,u)<(u.spec.speed===0?150:110)&&
    (u.awake||u.squadron||u.type==='relay');
  const foes=run.units.filter(usable).sort((u,w)=>Number(run.target===w)-Number(run.target===u)||Number(w.type==='relay')-Number(u.type==='relay')||range(u,a)-range(w,a));
  // On the ring the deck curves: a far foe is reached around the deck, not across the curtain.
  const ringFar=u=>inside&&!z.has('patch-relays')&&range(a,u)>64;
  if(foes[0]&&(foes[0].type!=='relay'||inside)&&!ringFar(foes[0])){fight(foes[0]);return i;}
  if(foes[0]&&ringFar(foes[0])){
    const phi=angle(phiOf(a)),goal=angle(phiOf(foes[0])),next=clamp(phi+Math.sign(goal-phi)*Math.min(.22,Math.abs(goal-phi)),.05,3.05);
    steer(ring(next,dome.route,Math.max(deckH(next)+12,Math.min(foes[0].y+4,deckH(next)+40))),{boost:false});aim(foes[0],false);return i;
  }
  if(!inside){
    // The plaza: the middle lane under the arches, then the gate (x within its posts, under its lintel).
    if(s<560){const n=Math.min(570,s+40);steer({x:clamp(a.x*.5,-20,20),z:origin-n,height:plaza(n)+12});return i;}
    steer({x:0,z:origin-Math.min(630,s+30),height:F+12},{boost:false});return i;
  }
  if(!z.has('patch-relays')){
    // Around the ring clockwise, a little ahead; a relay in reach is fought above.
    const phi=angle(phiOf(a)),next=clamp(phi+.22,.05,3.05);
    const g=run.stage.mission.guide(run);
    if(g&&range(a,g)<90){steer({x:g.x,z:g.z,height:Math.max(deckH(phiOf(g))+12,g.height)},{boost:false});return i;}
    steer(ring(next,dome.route,deckH(next)+12),{boost:false});return i;
  }
  // Curtain down: to the supply point (north of the ring), then down onto the stage north of the tower.
  const port=run.stage.services.find(sv=>sv.id==='patch-duel-service');
  if(port&&!state.skipSupply&&!run.zones.has('patch-duel')&&run.checkpointId!=='patch-duel-supply'){
    // Around the deck to it (the seating bowl's pillars and stacks stand across the chord).
    const phi=angle(phiOf(a)),goal=angle(phiOf(port)),gap=angle(goal-phi);
    if(Math.abs(gap)>.1||rOf(a)<dome.deck+6){const next=phi+Math.sign(gap)*Math.min(.2,Math.abs(gap));
      steer(ring(next,dome.route,deckH(next)+12),{boost:false});return i;}
    steer({x:port.x,z:port.z,height:port.height+4},{boost:false});return i;
  }
  const goal=ring(Math.PI,60,F+10),d=range(a,goal);
  steer({...goal,height:d>120?Math.max(F+60,a.y-6):F+10},{boost:false});
  return i;
}
// The stage: the queen at 44~52 m around the tower, attribute-aware fire, the shockwave jumped, missiles side-stepped.
function duel(run,state,i,{face,move,aim,sidestep}){
  const a=run.actor,t=run.time;
  const q=run.units.find(u=>u.id==='patch-minimax'&&u.hp>0&&!u.departed);
  if(!q){const g={x:dome.x,z:dome.z+70};face(heading(a,g));move(heading(a,g),Math.min(1,range(a,g)/20));return i;}
  // The shockwave: during its warning, climb over the floor wave (or step out if far).
  const at=q.patchAttack;
  if(at?.kind==='shock'&&!state.noEvade&&t>=at.start+.15&&t<=at.until){
    const d=range(a,at.origin);
    i.fly=a.en>run.frame.qb.cost*.8&&d<40;
    if(d<40&&a.y-at.origin.y<9&&t>at.fire-.35&&t<at.fire+.1&&state.shockJump!==at.start&&a.en>run.frame.qb.cost){
      // A quick boost straight out from her as the first ring leaves.
      const yaw=heading(at.origin,a);i.x=Math.sin(yaw-run.view.yaw);i.z=Math.cos(yaw-run.view.yaw);i.qb=true;state.shockJump=at.start;
      aim(q,true);return i;
    }
  }
  // The three-colour missiles: a quick boost across their path when the first round is close.
  if(!state.noEvade&&t>=(state.missileUntil??0)){
    const p=run.projectiles.find(m=>m.patchMissile&&Math.hypot(m.x-a.x,m.y-a.y-a.center,m.z-a.z)<34);
    if(p){state.missileUntil=t+1.2;if(sidestep({x:p.x-p.vx,z:p.z-p.vz},'missile-'+p.id))return i;}
  }
  evadeBossFire(run,i,state);
  if(i.qb)return i;
  if(q.descending||q.untargetable){const d=range(a,q),yaw=heading(q,a),out=clamp((50-d)/16,-1,1);
    move(Math.atan2(Math.sin(yaw)*out,-Math.cos(yaw)*out),Math.min(1,Math.abs(out)));face(heading(a,q),.3);return i;}
  const d=range(a,q),yaw=heading(q,a),opening=q.bossOpeningUntil>t;
  const keep=opening&&state.close?40:48;
  const out=clamp((keep-d)/16,-1,1);
  if(Math.sin(t*.23)>.985)state.side=-(state.side??1);
  const tangent=yaw+Math.PI/2*(state.side??1);
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,zz=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  // Keep inside the stage and off the tower (it blocks the line).
  const c=rOf(a);
  if(c>130){x-=(a.x-dome.x)/c*.9;zz-=(a.z-dome.z)/c*.9;}
  if(c<26){x+=(a.x-dome.x)/Math.max(1,c)*.9;zz+=(a.z-dome.z)/Math.max(1,c)*.9;}
  move(Math.atan2(x,-zz),Math.min(1,Math.hypot(x,zz)));
  aim(q,true);
  const want=clamp(q.y-2,F+4,F+40),dy=want-a.y;
  if(!(at?.kind==='shock'))i.fly=dy>1&&a.en>a.maxEn*.3;
  return i;
}
export const patchPilot=(run,state,...rest)=>{
  const input=patchPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
