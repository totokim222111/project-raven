// S13-A chapter 13 test pilot: the same inputs a player has (no teleport, no forced damage).
// Canyon: fight the nearest awake drone, scan when a forged beacon's call is near and shoot the beacons that show
// (chapter-entry run), keep off the platters and the leaning slabs. Corridor: over the mirror panes, scouts first.
// Basin: shoot the 'Claude' hologram, then GLM at 55~65 m (scan when the decoys split off, the forged lock lets go),
// then climb to Kimi's band and hold 60 m off her; side-step the locked drain line, the cannon and the shared arsenal.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const origin=950,F=60,shelf=110;
const station=z=>origin-z;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const at=(s,x,height)=>({s,x,z:origin-s,height});
// Map knowledge the page can read too (no dist imports: the capture runs this source inline).
const groundAt=s=>s<=40?0:s<=600?55*(s-40)/560:s<=700?55:s<=1300?55+55*(s-700)/600:s<=1352?shelf:s<=1546?shelf-(shelf-F)*(s-1352)/194:F;
const basin={x:0,z:origin-1710,radius:170};
const platters=[[170,-34],[330,36],[480,-26],[580,30]].map(([s,x])=>({x,z:origin-s,r:30}));
// A free lane at station s nearest to x: off the platters (and their read-head pylons) and the slab feet.
function laneAt(s,x){
  let best=0,cost=Infinity;
  const half=s<560?44:s<650?36:52;
  for(let c=-half;c<=half;c+=4){
    const p={x:c,z:origin-s};
    if(platters.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<q.r))continue;
    const k=Math.abs(c-x)+Math.abs(c)*.12;if(k<cost){cost=k;best=c;}
  }
  return best;
}
function mirrorPilotInput(run,state){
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
    if(state.hardLock&&run.hard&&run.target&&run.target!==u&&run.target.type!=='decoy')i.lock=true;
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
  const sidestep=(o,key)=>{
    if(a.en<run.frame.qb.cost||a.stagger||a.qbLock>0)return false;
    const yaw=heading(o,a),side=state.dodgeSide=(state.dodgeSide??1)*-1,escape=yaw+side*Math.PI/2;
    i.x=Math.sin(escape-v.yaw);i.z=Math.cos(escape-v.yaw);i.qb=true;i.ab=false;state.dodged=key;
    return true;
  };
  // The locked drain line: a perpendicular quick boost once per shot.
  const dodgeDrain=()=>{
    const shot=run.shotAnnouncements?.get('mirror-drain');
    if(!shot||t<shot.lockAt-.04||t>shot.fire||state.dodged===shot.start||state.noEvade)return false;
    return sidestep(shot.origin,shot.start);
  };
  // GLM's cannon round (warned): step aside just before it leaves.
  const dodgeCannon=boss=>{
    const at=boss?.mirrorAttack;
    if(!at||at.kind!=='cannon'||at.fired||t<at.fire-.28||state.dodged===at.start||state.noEvade)return false;
    return sidestep({x:boss.x,z:boss.z},at.start);
  };
  // Kimi's shuriken: a quick boost across their path when the first round is close.
  const dodgeShuriken=()=>{
    if(state.noEvade||t<(state.shurikenUntil??0))return false;
    const p=run.projectiles.find(q=>q.mirrorShuriken&&Math.hypot(q.x-a.x,q.y-a.y-a.center,q.z-a.z)<34);
    if(!p)return false;
    state.shurikenUntil=t+1.2;
    return sidestep({x:p.x-p.vx,z:p.z-p.vz},'shuriken-'+p.id);
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.mirror?.rippleAt!=null)return i;
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  if(run.mirror?.duelAt!=null)return duel(run,state,i,{face,move,aim,dodgeDrain,dodgeCannon,dodgeShuriken});
  const usable=u=>u.hp>0&&!u.departed&&!u.untargetable&&u.faction!=='ally'&&run.visible(a,u)&&range(a,u)<(u.spec.speed===0?120:110)&&
    (u.awake||u.squadron||u.type==='beacon')&&(u.type!=='beacon'||!state.fast);
  // A forged beacon's call nearby: scan for it (chapter-entry run; the optional row).
  if(!state.fast&&!z.has('mirror-b')&&run.units.some(u=>u.type==='beacon'&&u.hp>0&&!u.departed&&u.untargetable&&range(u,a)<240))i.interactHeld=true;
  const foes=run.units.filter(usable).sort((u,w)=>Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a));
  if(foes[0]){fight(foes[0]);return i;}
  if(!z.has('mirror-a-clear')&&s<640){
    const g=run.stage.mission.guide(run);
    if(g){const ls=station(g.z),n=Math.min(ls,s+40),lane=laneAt(n,a.x);
      const p=Math.abs(ls-s)>45?at(n,lane,groundAt(n)+12):{...g,height:Math.max(g.height,groundAt(ls)+8)};steer(p);return i;}
  }
  if(s<640){const n=Math.min(660,s+40);steer(at(n,laneAt(n,a.x),groundAt(n)+12));return i;}
  // The corridor: over the panes (they stand 46~58 m), scouts first.
  if(!z.has('mirror-b-clear')){
    const g=run.stage.mission.guide(run);
    if(g){steer({...g,height:Math.max(g.height,groundAt(station(g.z))+64)},{boost:false});return i;}
    const n=Math.min(1320,s+40);steer(at(n,0,groundAt(n)+64),{boost:false});return i;
  }
  // Over the last panes, down to the corridor's middle (the walls narrow into the throat), then through the gate.
  if(s<1262){const n=Math.min(1300,s+40);steer(at(n,clamp(a.x*.6,-20,20),groundAt(n)+64),{boost:false});return i;}
  if(s<1330&&Math.abs(a.x)>12){steer(at(Math.min(1320,s+6),0,groundAt(s)+10),{boost:false});return i;}
  if(!z.has('mirror-gate-open')){steer(at(1330,0,shelf+8),{boost:false});return i;}
  {const n=Math.min(1600,s+30);steer(at(n,0,groundAt(n)+8),{boost:false});}
  return i;
}
// The basin: the hologram, GLM (scan the decoys), then Kimi in her band.
function duel(run,state,i,{face,move,aim,dodgeDrain,dodgeCannon,dodgeShuriken}){
  const a=run.actor,t=run.time,s=run.mirror;
  const live=id=>run.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
  const mimic=live('mirror-mimic'),glm=live('mirror-glm'),kimi=live('mirror-kimi');
  const forged=run.units.some(u=>u.type==='decoy'&&u.hp>0&&!u.departed&&!u.untargetable)&&!(s.identifiedUntil>t);
  // (The capture run waits a moment so the forged lock shows before the scan.)
  if(glm&&forged&&(!state.lateScan||t>(s.flareUntil??0)+1.6))i.interactHeld=true;
  if(dodgeDrain()||dodgeCannon(glm)||dodgeShuriken())return i;
  evadeBossFire(run,i,state);
  if(i.qb)return i;
  const boss=mimic??glm??kimi;
  if(!boss)return i;
  const d=range(a,boss),yaw=heading(boss,a);
  const opening=boss.bossOpeningUntil>t;
  // Kimi stays in her band (+90~+140 m): shoot up at her from a 62 m ground ring (the EN stays for quick boosts).
  const keep=boss===kimi?(opening&&state.close?50:62):boss===mimic?40:(opening&&state.close?40:60);
  const out=clamp((keep-d)/16,-1,1);
  if(Math.sin(t*.23)>.985)state.side=-(state.side??1);
  const tangent=yaw+Math.PI/2*(state.side??1);
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,z=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  const c=Math.hypot(a.x-basin.x,a.z-basin.z);
  if(c>140){x-=(a.x-basin.x)/c*.9;z-=(a.z-basin.z)/c*.9;}
  move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
  aim(boss,true);
  // GLM: near her height; Kimi: from the floor (a hard lock holds the view on her, the pilot's toggle).
  if(boss===kimi&&!run.hard&&run.target===kimi)i.lock=true;
  const want=boss===kimi?F+4:clamp(boss.y-2,F+6,F+70),dy=want-a.y;
  i.fly=dy>1&&a.en>a.maxEn*.3;
  return i;
}
export const mirrorPilot=(run,state,...rest)=>{
  const input=mirrorPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
