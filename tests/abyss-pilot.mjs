import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const station=z=>1200-z;
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const point=(s,x=0,height=15-135*clamp((s-600)/650,0,1))=>({s,x,z:1200-s,height});

function abyssPilotInput(run,state){
  const a=run.actor,v=run.view,s=station(a.z),t=run.time;
  const xrAuto=run.xrHardTracking==='standard'||run.xrHardTracking==='weak';
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.45&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  const face=(yaw,pitch=0)=>{
    i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);
    i.lookY=clamp(pitch-v.pitch,-.14,.14);
  };
  const move=(yaw,pace)=>{
    i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;
  };
  const steer=(p,allowBoost=true)=>{
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=p.height-a.y;
    face(yaw,Math.atan2(dy,Math.max(15,d)));
    if(run.hard&&run.target)i.lock=true;
    move(yaw,Math.min(1,d/7));i.fly=dy>1.2;
    if(a.ab&&(d<(state.shortest?29:37)||Math.abs(angle(yaw-v.yaw))>.52||i.fly))i.z=-1;
    if(allowBoost&&d>(state.shortest?55:92)&&a.abPhase==='idle'&&a.en>a.maxEn*(state.shortest?.48:.66)&&!i.fly&&Math.abs(i.lookX)<.045)i.ab=true;
  };
  const fire=(u,boss)=>{
    const d=range(a,u),yaw=heading(a,u);
    const velocity=u.travelVelocity,lead=Math.min(.16,d/590);
    const p={x:u.x+velocity.x*lead,z:u.z+velocity.z*lead};
    face(heading(a,p),Math.atan2(u.y+u.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
    if(a.ab){i.z=-1;return;}
    const starter=run.frame.build.assembly.la==="jb-01";
    const keep=starter?(boss&&xrAuto?22:boss&&u.id==='abyss-qwen'?22:boss?11:17):boss?22:42;
    const interceptSolo=state.fast&&!state.shortest&&u.id==='abyss-qwen'&&run.abyss.solo!=null;
    let drift=boss?(Math.sin(t*.7)>0?.77:-.77):0;
    if(boss&&!run.visible(a,u)){
      state.coverDir??=a.x>=0?1:-1;
      drift=state.coverDir*.96;i.fly=a.y<-86&&a.en>a.maxEn*.24;
    }else {
      state.coverDir=null;
      if(boss)i.fly=u.y>a.y+(starter?3:7)&&(starter||t%5.5<2.85)&&a.en>a.maxEn*.29;
    }
    if(state.fast&&u.allrangeUsed&&d>37){
      drift*=.33;
      if(run.visible(a,u))i.fly=u.y>a.y+4&&a.en>a.maxEn*.25;
    }
    // Close straight after the retreat while the solo target is visible.
    if(interceptSolo&&run.visible(a,u))drift=0;
    const forward=clamp((d-keep)/(state.fast&&u.allrangeUsed?11:21),-.5,1);
    let x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,z=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    if(boss){
      if(s<1972)z-=.55;
      if(s>2212)z+=.55;
      if(Math.abs(a.x)>98)x-=Math.sign(a.x)*.64;
    }
    if(!boss&&Math.abs(a.x)>32)x-=Math.sign(a.x)*.48;
    move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
    if(!boss)i.fly=u.y>a.y+(starter?3:8)&&a.en>a.maxEn*.27;
    const imminent=attack=>attack?.target===a&&attack.at-t<(xrAuto?.27:state.dodgeWindow??.24)&&attack.at>=t&&
      (['core','allrange','torpedo'].includes(attack.kind)||xrAuto&&['rifle','bits'].includes(attack.kind));
    if(boss&&(xrAuto?run.bosses.some(foe=>imminent(foe.abyssAttack)):imminent(u.abyssAttack))){
      i.x=drift<0?-1:1;i.qb=true;
    }
    if(boss)evadeBossFire(run,i,state);
    if(state.live&&run.hard&&run.target&&run.target!==u)i.lock=true;
    const tracked=run.fireControl.engaged&&run.target===u;
    if((tracked||Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,u)){
      if(state.live&&!run.hard&&run.target?.id===u.id)i.lock=true;
      const bladeReach=interceptSolo&&u.allrangeUsed?30:starter?34:boss?21:30;
      i.fire=[starter?d<(boss&&u.id==='abyss-qwen'?56:47)&&d>(boss&&u.id==='abyss-qwen'?18:20)&&(boss||t%2.3<.58):d<143,d<bladeReach,d<(starter?90:139),d<129];
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
    }
    // MISSILE-2: keep the dodge alive. A blade swing or a braced cannon locks thrust (no quick boost) for its stroke,
    // so the pilot does not start one while a boss shot at it lands within that time; it keeps firing everything else.
    const soon=attack=>attack?.target===a&&attack.at>=t&&attack.at-t<.75&&['core','allrange','torpedo'].includes(attack.kind);
    if(boss&&(i.qb||run.bosses.some(foe=>soon(foe.abyssAttack))))
      for(const slot of [0,1,2,3]){const w=run.frame.weapons[slot];if(w.edgeReach!=null||['nova','rail','beam','wave'].includes(w.action))i.fire[slot]=false;}
    if(xrAuto&&run.fireControl.engaged&&run.target===u){
      if(Math.abs(angle(yaw-v.yaw))>.67)i.lock=true;
      else i.lookX=i.lookY=0;
    }
  };
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(run.cinematic){i.skipCinematic=Boolean(state.fast);return i;}
  if(dockForSupply(run,i,state))return i;
  const q=run.units.find(u=>u.id==='abyss-qwen'),deep=run.units.find(u=>u.id==='abyss-deepseek');
  if(q){
    if(deep?.hp>7360&&!deep.departed&&!deep.departing){
      fire(deep,true);
      if(deep.hp<12500){i.fire[1]=i.fire[2]=i.fire[3]=false;}
      // During the rivalry route, leave the retreating hull alive while its
      // fire still strips the rival's armor, then resume the attack.
      if(state.waitForRival&&deep.hp<13500&&(q.rivalDamage??0)<q.maxHp*.153&&t-run.abyss.duelAt<90)i.fire.fill(false);
    }else{
      fire(q,true);
      // Leave time for the first all-range attack before the fast route spends its finisher.
      if((!q.allrangeUsed||state.fast&&t-run.abyss.solo<15)&&q.hp<q.maxHp*(state.fast?(run.abyss.solo!=null?.36:.66):.32)){
        i.fire[0]=i.fire[2]=i.fire[3]=false;
        if(q.hp<q.maxHp*.27)i.fire[1]=false;
      }
      // Save close-range finishers until the all-range warning has played and the attack has fired.
      if(run.abyss.radioDone<10&&q.hp<q.maxHp*.56)i.fire.fill(false);
    }
    return i;
  }
  // REVIEW-20: in the headset the route line pins the frame against the turbine column under its 45° flange
  // (x -26, z 287, flange at y -46). If it has not moved 1.5 m in 3 s (and is not scanning), slide toward the shaft
  // centre and a little back for 2 s, then take up the route again.
  // Under that flange the frame cannot move at all (found in the headset runs), so keep out of it: inside 15 m of the
  // column below -40 m, head for the shaft centre line first. (Game issue reported in REVIEW-20: the flange traps a frame.)
  if(a.y<-40&&range(a,{x:-33,z:279})<15){move(heading(a,{x:0,z:a.z-8}),1);return i;}
  const stall=state.stall??={t,x:a.x,z:a.z};
  if(Math.hypot(a.x-stall.x,a.z-stall.z)>1.5)Object.assign(stall,{t,x:a.x,z:a.z});
  else if(t-stall.t>3&&!run.interaction){state.unstickUntil=t+2;Object.assign(stall,{t,x:a.x,z:a.z});}
  if(state.unstickUntil>t){move(heading(a,{x:0,z:a.z+6}),1);return i;}
  // REVIEW-20: in the B shaft the frame can wedge between the turbine column and a thin pillar (x -26, z 287) while it
  // fights a squadron. Sight is centre to centre, but the right-hand muzzle sits behind the pillar, so every rifle round
  // hits it, the magazine runs dry and the squadron branch (rifle only) never ends. If no squadron fighter has fallen for
  // 8 s and the frame has not moved 4 m, break off for 12 s and let the route and field logic (every weapon) take over.
  const fighters=run.units.reduce((n,u)=>n+(u.squadron&&u.hp>0&&!u.departed?1:0),0);
  const watch=state.squadWatch??={t,x:a.x,z:a.z,n:fighters};
  if(fighters<watch.n||Math.hypot(a.x-watch.x,a.z-watch.z)>4)Object.assign(watch,{t,x:a.x,z:a.z,n:fighters});
  else if(t-watch.t>8){state.squadBreak=t;Object.assign(watch,{t,x:a.x,z:a.z,n:fighters});}
  if(fighters>watch.n)watch.n=fighters;// a new wave arrived: count kills from here
  const breakOff=state.squadBreak!=null&&t-state.squadBreak<12;
  const squadron=state.fast||breakOff?null:run.units.filter(u=>u.squadron&&u.hp>0&&!u.departed&&range(a,u)<100&&run.visible(a,u))
    .sort((u,v)=>Number(run.target===v)-Number(run.target===u)||range(u,a)-range(v,a))[0];
  if(squadron){
    const d=range(a,squadron),lead=d/run.frame.weapons[0].velocity;
    const target={x:squadron.x+squadron.vx*lead,z:squadron.z+squadron.vz*lead};
    const yaw=heading(a,target),height=squadron.y+squadron.center+squadron.vy*lead-a.y-run.frame.sightHeight;
    face(yaw,Math.atan2(height,range(a,target)));
    if(run.hard&&run.target!==squadron){i.lock=true;return i;}
    if(a.abPhase==='charge'||a.ab)i.ab=!a.abPressHeld;
    move(v.yaw,clamp((d-15)/24,-.5,.6));
    i.fly=a.y+a.vy*.2<squadron.y-4&&a.en>a.maxEn*.2;
    if(Math.abs(i.lookX)<.06&&Math.abs(i.lookY)<.07){
      i.fire[0]=true;i.fire[1]=d<18&&Math.abs(squadron.y-a.y)<8;
    }
    return i;
  }
  const wave=s<600?'abyss-a':s<1250?'abyss-b':'abyss-c';
  const field=run.units.filter(u=>u.waveId===wave&&u.hp>0&&!u.departed)
    .sort((u,v)=>range(u,a)-range(v,a));
  const near=field.find(u=>range(u,a)<156&&run.visible(a,u));
  const valve=run.interaction?.action==='scan'&&s>=600&&s<1250;
  const scan=run.stage.mission.guide(run);
  const approachingValve=scan?.id?.startsWith('abyss-valve-')&&state.valves!==false&&range(a,scan)<(state.fast?35:75);
  if(near&&!valve&&!approachingValve){fire(near,false);return i;}
  if(scan?.id==='abyss-stall'&&state.supply!==false||scan?.id?.startsWith('abyss-valve-')&&state.valves!==false){
    // REVIEW-20: standing on a valve housing (its top is 9.25 m over the scan height; the scan needs under 9 m) the
    // scan never starts. Step off beside it at floor height, then come back to it.
    if(scan.id.startsWith('abyss-valve-')&&range(a,scan)<6&&a.y-scan.height>7.5&&run.interaction?.action!=='scan'){
      steer({x:scan.x+(scan.x>=0?-10:10),z:scan.z,height:scan.height+1},false);
      return i;
    }
    steer(scan,false);
    if(run.interaction?.action==='scan')i.interactHeld=true;
    return i;
  }
  // ACT2-FIX: turning back for a passed foe, fly back down the shaft the way it came (10 m over the
  // descending floor) instead of climbing straight to the foe's altitude: that line rises into the
  // coolant-plant decks over the shaft and stalls on their 5 m risers, out of sight of the turret.
  // Once turned back, keep at it until the foe is down (no dithering on the 55 m line), and close the
  // last stretch at the foe's own height so a turret hidden behind the turbine housings comes into view.
  const chased=state.chase&&field.find(u=>u.id===state.chase);
  if(chased||field.length&&s>station(field[0].z)+55){
    const foe=chased||field[0],d=range(a,foe);
    state.chase=foe.id;
    steer({...foe,height:d<45?foe.y+4:point(s).height+10},d>60);
    return i;
  }
  state.chase=null;
  const next=s<610?point(639):s<1253?point(1290):s<1774?point(1850):point(1990);
  steer(next);
  return i;
}

// WEAPON-CLASS: guided triggers are held while the pilot wants to fire and released once the salvo is charged.
export const abyssPilot=(run,...rest)=>salvoTrigger(run,abyssPilotInput(run,...rest));
