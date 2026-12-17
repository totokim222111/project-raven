// S16 chapter 16 test pilot: the same inputs a player has (no teleport, no forced damage).
// Shaft: over the middle, hold above each hatch until Gem's twist opens it, then drop through; fight a drone that is awake
// and in reach (the alarm is allowed). Gallery: wait at the IR line until the outer gate opens, then through it.
// Vault: the three terminals (scan in range; the chapter-entry run takes the optional row), the patrols that wake, then
// the vault door on its window. Archive: the guard, the supply point, the monolith (scan).
// Escape: through the exhaust door and up the duct's middle at a boost, into the chamber; the commander at 40~50 m with a
// slow circle, out of the pulse ring (quick boost away or climb over it), a side step as the railgun fires, the shared
// arsenal evaded; then up the vent to daylight.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
// Map knowledge the page can read too (no dist imports: the capture runs this source inline).
const origin=1000,F=15,deck=47;
const shaft={s:110,half:40,levels:[140,100,62]},gallery={s0:150,s1:258,gate:252,ir:205},vault={s0:258,s1:690,door:686};
const archive={s:772,r:72},duct={s0:852,s1:1110},chamber={s0:1110,s1:1298,floor:110,ceil:175},vent={s0:1298,s1:1358,exitY:185};
const terminalsAt=[[346,-33,F],[474,72,deck],[626,0,F]];
const floorAt=s=>s<70?175:s<860?F:s<1100?F+95*((t=>t*t*(3-2*t))(clamp((s-860)/240,0,1))):110;
const point=(s,x=0,height=0)=>({x,z:origin-s,height});
// The roofs over each stretch (a fight never climbs into them).
const ceilAt=s=>s<150?215:s<258?58:s<690?110:s<852?112:s<1110?floorAt(s)+46:175;
const station=p=>origin-p.z;
const period=36,openFor=15;
const doorLeft=(s,t,k)=>s.doorsAt==null?0:openFor-(((t-s.doorsAt-6*k)%period+period)%period);
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
function blackPilotInput(run,state){
  const a=run.actor,v=run.view,t=run.time,z=run.zones,s=run.black;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.42&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const steer=(goal,{boost=false,hold=1.2}={})=>{
    // The monolith stands in the archive's middle: a goal across it goes round its side.
    let p=goal;const sa=station(a),sg=station(goal);
    if(Math.min(sa,sg)<archive.s+8&&Math.max(sa,sg)>archive.s-8&&sa>archive.s-archive.r&&sa<archive.s+archive.r&&
      Math.abs(a.x+(goal.x-a.x)*((archive.s-sa)/((sg-sa)||1e-6)))<12&&(sa-archive.s)*(sg-archive.s)<0)
      p={...point(archive.s,a.x<0?-24:24),height:goal.height};
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=p.height-a.y;
    face(yaw,Math.atan2(dy,Math.max(15,d)));
    if(run.hard&&run.target)i.lock=true;
    move(yaw,Math.min(1,d/7));
    i.fly=dy>hold||state.stalled&&d>2;
    if(a.ab&&(d<37||Math.abs(angle(yaw-v.yaw))>.52||i.fly))i.z=-1;
    if(boost&&d>(state.shortest?50:80)&&a.abPhase==='idle'&&a.en>a.maxEn*(state.shortest?.45:.6)&&!i.fly&&Math.abs(i.lookX)<.045)i.ab=true;
  };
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
      i.fire=[reach<143,reach<(dry?14:boss?24:28),reach<139,reach<129];
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
    }
  };
  const fight=u=>{
    aim(u,false);
    if(a.ab){i.z=-1;return;}
    const d=range(a,u),yaw=heading(a,u);
    // Out of rounds: close in for the blade.
    const dry=[0,2,3].every(k=>!run.frame.weapons[k]?.part||run.mounts[k]?.remaining===0);
    const keep=dry?8:u.type==='elite'?30:24,drift=dry?0:.35*Math.sign(Math.sin(t*.5));
    const forward=clamp((d-keep)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,zz=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-zz),Math.min(1,Math.hypot(x,zz)));
    const dy=u.y+2-a.y;
    i.fly=dy>3&&a.en>a.maxEn*.22&&a.y<ceilAt(station(a))-16;
  };
  const sidestep=(o,key)=>{
    if(a.en<run.frame.qb.cost||a.stagger||a.qbLock>0)return false;
    const yaw=heading(o,a),side=state.dodgeSide=(state.dodgeSide??1)*-1,escape=yaw+side*Math.PI/2;
    i.x=Math.sin(escape-v.yaw);i.z=Math.cos(escape-v.yaw);i.qb=true;i.ab=false;state.dodged=key;
    return true;
  };
  const track=state.track??={x:a.x,z:a.z,y:a.y,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,y:a.y,t};}
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(!s)return i;
  const st=station(a);
  // Elite EMP charges at us: step out of its line (the orb is slow).
  if(!state.noEvade&&t>=(state.empUntil??0)){
    const orb=run.projectiles.find(p=>p.blackEmp&&Math.hypot(p.x-a.x,p.y-a.y-a.center,p.z-a.z)<26);
    if(orb){state.empUntil=t+1;if(sidestep({x:orb.x-orb.vx,z:orb.z-orb.vz},'emp-'+orb.id))return i;}
  }
  if(z.has('black-alarm'))return escape(run,state,i,{face,move,aim,steer,sidestep});
  // Supply in the archive, then the protocol.
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  // Awake foes in reach (the patrols that woke, the archive guard, the alarm squadron).
  const foes=run.units.filter(u=>u.hp>0&&!u.departed&&!u.untargetable&&u.faction!=='ally'&&(u.awake||u.squadron||u.emplacement||
      z.has('black-c')&&u.id.startsWith('black-c-'))&&run.visible(a,u)&&range(a,u)<100&&Math.abs(u.y-a.y)<(z.has('black-c')?100:60))
    .sort((u,w)=>Number(run.target===w)-Number(run.target===u)||range(u,a)-range(w,a));
  if(foes[0]&&!(st<shaft.s+40&&a.y>60&&foes[0].y<a.y-30)){fight(foes[0]);return i;}
  const doors=s.doors??[];
  if(!z.has('black-b')){
    // The shaft: hatch by hatch.
    if(st<gallery.s0-4){
      const next=shaft.levels.findIndex(y=>a.y>y-4);
      const c=point(shaft.s,0);
      if(next>=0){
        const open=doors[next]?.open,left=open?doorLeft(s,t,next):0;
        if(st<70||range(a,c)>6){steer({...c,height:Math.max(a.y,shaft.levels[next]+8)});i.fly=a.y<shaft.levels[next]+6;return i;}
        if(open&&left>2.2){steer({...c,height:shaft.levels[next]-12},{hold:99});i.fly=false;return i;}
        steer({...c,height:shaft.levels[next]+8});return i;
      }
      steer(point(gallery.s0+20,0,F+10));return i;
    }
    // The gallery: wait before the IR line until the gate opens, then through.
    const gate=doors[3],open=gate?.open,left=open?doorLeft(s,t,3):0;
    if(!open||left<3.5){if(st<gallery.ir-6)steer(point(gallery.ir-10,0,F+10));else steer(point(gallery.s1+20,0,F+10));return i;}
    steer(point(gallery.s1+24,0,F+10));return i;
  }
  if(!z.has('black-c')){
    // The terminals (chapter-entry run), then the vault door on its window.
    if(!state.fast)for(const [ts,tx,tg] of terminalsAt){
      const id='black-terminal-'+(terminalsAt.findIndex(q=>q[0]===ts)+1);
      if(s.terminals?.has(id))continue;
      const p=point(ts,tx,tg);
      const d=range(a,p);
      // The deck terminal: up the near deck edge first (over the rail), then along the deck.
      if(tg>F){const onDeck=a.y>deck-1;if(!onDeck&&d>10){steer({...point(ts,58),height:deck+8});return i;}}
      if(d>12){steer({...p,height:tg+6});return i;}
      steer({...p,height:tg+4});i.interactHeld=true;return i;
    }
    const door=doors[4],open=door?.open,left=open?doorLeft(s,t,4):0;
    if(st<vault.door-30){steer(point(vault.door-24,0,F+10),{boost:false});return i;}
    if(!open||left<3){steer(point(vault.door-14,0,F+8));return i;}
    steer(point(vault.s1+22,0,F+8));return i;
  }
  // The archive: the guard is fought above; the supply (dock helper); the monolith.
  const port=run.stage.services.find(sv=>sv.id==='black-duel-service');
  if(port&&!state.skipSupply&&!s.supplied&&z.has('black-c-clear')&&run.checkpointId!=='black-duel-supply'&&!s.resumed){
    steer({x:port.x,z:port.z,height:port.height+4});return i;
  }
  // Guards still standing out of sight (the monolith hides them): circle it.
  const guards=run.units.filter(u=>u.hp>0&&!u.departed&&(u.id.startsWith('black-c-')));
  const security=guards.some(u=>u.id.startsWith('black-c-security-'));
  if(guards.length&&(!z.has('black-c-clear')||security)){
    const c=point(archive.s,0),ang=Math.atan2(a.x-c.x,a.z-c.z)+.6;
    steer({x:c.x+Math.sin(ang)*42,z:c.z+Math.cos(ang)*42,height:F+16});return i;
  }
  if(!z.has('black-protocol')){
    // In front of the monolith (never into it), then hold the scan.
    const m=point(archive.s-22,0,F+8),d=range(a,m);
    if(d>5){steer({...m,height:F+8});return i;}
    face(heading(a,point(archive.s,0)),.05);i.interactHeld=true;return i;
  }
  face(v.yaw);return i;
}
// The self-destruct: through the exhaust door, up the duct, the duel, the vent.
function escape(run,state,i,{face,move,aim,steer,sidestep}){
  const a=run.actor,t=run.time,z=run.zones,s=run.black,st=station(a);
  if(z.has('black-commander-down')){
    // Straight up the vent to daylight (the leftover escorts are left behind; the hard lock let go).
    const c=point((vent.s0+vent.s1)/2,0);
    // In front of the vent opening first (its frame stands 30 m each side of the middle), then in and up.
    if(st<vent.s0-2&&Math.abs(a.x)>18){steer({...point(vent.s0-16,0),height:chamber.floor+10});return i;}
    if(st<vent.s0+6||range(a,c)>8){steer({...c,height:Math.max(a.y,chamber.floor+10)});return i;}
    steer({...c,height:vent.exitY+20},{hold:.5});i.fly=true;return i;
  }
  if(st<chamber.s0+30){
    if(!s.exhaust?.open){face(Math.PI);return i;}
    // Round the monolith in the archive, then the exhaust door's middle.
    if(st<archive.s+14&&st>archive.s-30&&Math.abs(a.x)<16){steer({...point(st+8,a.x<0?-22:22),height:F+12});return i;}
    if(st<archive.s+archive.r){const s1=archive.s+archive.r+12;steer({...point(s1,0),height:F+12},{boost:false});return i;}
    const s1=Math.min(chamber.s0+40,st+40);
    steer({...point(s1,0),height:floorAt(s1)+14},{boost:st>duct.s0+10&&st<duct.s1-60});
    // Chained blasts ahead: step to the other wall.
    for(const b of s.blasts??[])if(!b.hit&&b.fire-t<.6&&Math.hypot(b.pos.x-a.x,b.pos.z-a.z)<14){move(Math.atan2(-Math.sign(b.pos.x),0)+0,1);}
    return i;
  }
  const u=run.units.find(v=>v.id==='black-commander'&&v.hp>0&&!v.departed);
  if(!u){steer(point(chamber.s1-30,0,chamber.floor+10));return i;}
  // The pulse: climb over its ring or boost out of it.
  const at=u.blackAttack;
  if(at?.kind==='pulse'&&!state.noEvade&&!at.fired){
    const d=range(a,at.origin);
    if(d<44){
      if(a.en>run.frame.qb.cost*1.2&&t>at.fire-.4&&state.pulseJump!==at.start){
        const yaw=heading(at.origin,a);i.x=Math.sin(yaw-run.view.yaw);i.z=Math.cos(yaw-run.view.yaw);i.qb=true;state.pulseJump=at.start;aim(u,true);return i;}
      i.fly=a.en>run.frame.qb.cost*.6;aim(u,true);
      const yaw=heading(at.origin,a);move(yaw,1);return i;
    }
  }
  if(at?.kind==='rail'&&!state.noEvade&&t>=at.next-.18&&t<at.next&&state.railStep!==at.start){state.railStep=at.start;if(sidestep(u,'rail'))return i;}
  evadeBossFire(run,i,state);
  if(i.qb)return i;
  // Escorts close in: clear the nearest one first when it is near.
  const escort=run.units.filter(v=>v.type==='eraser'&&v.hp>0&&!v.departed&&range(a,v)<30&&run.visible(a,v)).sort((p,q)=>range(a,p)-range(a,q))[0];
  const target=escort&&!state.bossOnly?escort:u;
  const d=range(a,u),yaw=heading(u,a),keep=44;
  const out=clamp((keep-d)/16,-1,1);
  if(Math.sin(t*.23)>.985)state.side=-(state.side??1);
  const tangent=yaw+Math.PI/2*(state.side??1);
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,zz=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  // Inside the chamber.
  const cs=(chamber.s0+chamber.s1)/2,cz=origin-cs;
  if(Math.abs(a.x)>56)x-=Math.sign(a.x)*.9;
  if(st<chamber.s0+26)zz-=.9;if(st>chamber.s1-24)zz+=.9;void cz;
  move(Math.atan2(x,-zz),Math.min(1,Math.hypot(x,zz)));
  aim(target,target===u);
  const want=clamp(u.y-2,chamber.floor+4,chamber.ceil-20),dy=want-a.y;
  i.fly=dy>1&&a.en>a.maxEn*.3;
  return i;
}
export const blackPilot=(run,state,...rest)=>{
  const input=blackPilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
