// S19 chapter 19 test pilot: the same inputs a player has (no teleport, no forced damage).
// Up the feed highway against the flow: run the road (assault boost on the long stretches), shoot the like drones that
// close in (an armed one first, or quick-boost off its burst), take a relay that lies on the way (the optional bonus),
// side-step the badge bombs' strike rings, dock at the supply pad before the ring. A golden drone: close the gap with the
// assault boost, sit 20~40 m behind it and pour everything on it, most of all while Qwen's Bao Bits hold it with its shield
// down; during the dopamine pulse it holds fire (the reticle is dragged; rounds would go astray), except the blade.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
// The road's geometry comes with the stage (stage19.feedLayout): the page runs this source without imports.
let deckUnder,feedPoint,feedStation,overpass,overpassLift,overpassSide,ring;
const useLayout=run=>({deckUnder,feedPoint,feedStation,overpass,overpassLift,overpassSide,ring}=run.stage.feedLayout);
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
const melee=new Set(['blade','lance','lash','wave','pile']);
const goldenIds=['feed-golden-1','feed-golden-2','feed-golden-3'];
function feedPilotInput(run,state){
  useLayout(run);
  const a=run.actor,v=run.view,t=run.time,s=run.feed;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:a.hp<a.maxHp*.42&&a.repair>0,interactHeld:false,fire:[false,false,false,false]};
  if(run.combatComplete){i.interactHeld=true;return i;}
  if(!s)return i;
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const st=run.feedProgress??feedStation(a.x,a.z);
  const pulled=s.pulse&&t>=s.pulse.fire&&t<s.pulse.until;
  const steer=(p,{boost=true,look=true,height=p.height}={})=>{
    const d=range(a,p),yaw=d<.2?v.yaw:heading(a,p),dy=height-a.y;
    if(look)face(yaw,Math.atan2(dy,Math.max(15,d)));
    move(yaw,Math.min(1,d/7));
    i.fly=dy>1.2&&a.en>a.maxEn*.15||state.stalled&&d>2;
    if(a.ab&&(d<37||Math.abs(angle(yaw-v.yaw))>.52||i.fly))i.z=-1;
    if(boost&&d>92&&a.abPhase==='idle'&&a.en>a.maxEn*.62&&!i.fly&&Math.abs(i.lookX)<.045)i.ab=true;
  };
  // Ammunition (13.4.6 ④): the heavy mounts (both shoulders) are kept for a golden drone's block (shield down); the
  // right hand and the blade work the rest; the missiles also take the like drones.
  const aim=(u,{hold=false,slots=[0,1,2,3]}={})=>{
    const d=range(a,u),velocity=u.travelVelocity??{x:u.vx??0,y:u.vy??0,z:u.vz??0},lead=Math.min(.18,d/560);
    const p={x:u.x+velocity.x*lead,z:u.z+velocity.z*lead};
    face(heading(a,p),Math.atan2(u.y+u.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
    if(hold)return;
    if((Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,u)){
      const reach=Math.hypot(d,u.y+u.center-a.y-2.45);
      for(const [slot,w] of run.frame.weapons.entries()){
        const blade=melee.has(w.part?.kind);
        const limit=blade?26:Math.min(140,(w.range??140)*.92);
        if(pulled&&!blade||!slots.includes(slot))continue;
        i.fire[slot]=reach<limit;
        if(i.fire[slot]&&w.part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
      }
    }
  };
  const fight=(u,keep=26,slots)=>{
    aim(u,{slots});
    if(a.ab){i.z=-1;return;}
    // A seeded weave (the cohort's seeds fly different lines; the test sorties use seed 0).
    const sd=state.seed??0,d=range(a,u),yaw=heading(a,u),drift=.35*Math.sign(Math.sin(t*(.5+sd*.07)+sd*1.9));
    const forward=clamp((d-keep-sd*2)/21,-.5,1);
    const x=Math.sin(yaw)*forward+Math.cos(yaw)*drift,zz=-Math.cos(yaw)*forward+Math.sin(yaw)*drift;
    move(Math.atan2(x,-zz),Math.min(1,Math.hypot(x,zz)));
    i.fly=u.y+u.center-a.y-2>2&&a.en>a.maxEn*.18;
  };
  const track=state.track??={x:a.x,z:a.z,t};
  if(t-track.t>=.5){state.stalled=Math.hypot(a.x-track.x,a.z-track.z)<.25&&a.grounded;state.track={x:a.x,z:a.z,t};}
  // The badge bombs: off the strike ring before it closes (a quick boost across the road).
  if(!state.noEvade&&!a.ab&&a.qbLock<=0&&a.en>=run.frame.qb.cost&&!(state.evadedUntil>t)){
    const k=(s.bombs??[]).find(b=>!b.fired&&b.fire-t<.85&&b.fire-t>.05&&range(b.point,a)<12+(a.radius??2));
    if(k){
      const road=feedPoint(st.s),side=Math.sign((a.x-k.point.x)*Math.cos(road.yaw)+(a.z-k.point.z)*Math.sin(road.yaw))||(st.side>0?-1:1);
      const yaw=road.yaw+side*Math.PI/2;
      state.evadedUntil=k.fire+.1;
      i.x=Math.sin(yaw-v.yaw);i.z=Math.cos(yaw-v.yaw);i.qb=true;i.ab=false;
      return i;
    }
    // An armed like drone: shoot it if it is in the sight, else quick-boost off its burst.
    const armed=run.units.find(u=>u.type==='like'&&u.hp>0&&!u.departed&&u.like?.state==='arm'&&Math.hypot(a.x-u.x,a.y-u.y,a.z-u.z)<24);
    if(armed&&armed.like.until-t<.32){
      const yaw=heading(armed,a)+Math.PI/2;
      state.evadedUntil=t+.5;
      i.x=Math.sin(yaw-v.yaw);i.z=Math.cos(yaw-v.yaw);i.qb=true;i.ab=false;
      return i;
    }
  }
  const live=id=>run.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
  const golden=goldenIds.map(live).find(u=>u&&u.golden&&u.golden.state!=='wait');
  state.wantOver=false;
  if(golden)evadeBossFire(run,i,state);
  if(i.qb)return i;
  if(dockForSupply(run,i,state)){if(state.stalled&&run.nearService==null)i.fly=true;return i;}
  // The supply pad before the ring (F-53 boss supply before 3호).
  if(run.zones.has('feed-c')&&!s.supplied&&!state.skipSupply&&!run.zones.has('feed-golden3-down')){
    const port=run.stage.services.find(sv=>sv.id==='feed-ring-service');
    if(port&&(!golden||golden.id!=='feed-golden-3')){steer({x:port.x,z:port.z,height:port.height+3},{boost:range(a,port)>140});return i;}
  }
  // A golden drone on the run: close in, sit behind it, fire (all of it in the block).
  if(golden){
    const d=range(a,golden),dy=golden.y+golden.center-a.y-a.center;
    if(d>70&&!golden.golden.state.startsWith('block')){
      // Run the deck it runs on (the road, the left overpass, the ring rim), 30 m behind it: the frame stands and boosts
      // instead of hanging in the air beside the overpass.
      const gs=feedStation(golden.x,golden.z);
      let chase;
      if(golden.golden.ang!=null&&golden.type==='golden3'){const k=(ring.inner+ring.outer)/2/Math.max(1,Math.hypot(golden.x-ring.x,golden.z-ring.z));
        chase={x:ring.x+(golden.x-ring.x)*k,z:ring.z+(golden.z-ring.z)*k,height:ring.height+2};}
      else if(golden.type==='golden2'&&gs.s<overpass.to-20&&!onOverpass(a)){
        // 2호 on the left overpass: get up onto it (a little ahead, its centre line), then run it.
        const ps=st.s+25,q=feedPoint(ps,overpassSide(ps));chase={...q,height:q.height+overpassLift(ps)+2};state.wantOver=true;
      }else{const q=feedPoint(gs.s-30,gs.side);chase={...q,height:(deckUnder(q.x,q.z)??q.height)+2};}
      steer(chase,{boost:true,look:false});aim(golden,{hold:d>135});
      if(d>90&&a.abPhase==='idle'&&a.en>a.maxEn*.45&&Math.abs(angle(heading(a,golden)-v.yaw))<.1)i.ab=true;
      i.fly=dy>2&&a.en>a.maxEn*.15;
      return i;
    }
    fight(golden,golden.golden.state==='blocked'?16:30,golden.golden.state==='blocked'?[0,1,2,3]:[0,1]);
    return i;
  }
  // Like drones close in: shoot the nearest one ahead or near.
  const likes=run.units.filter(u=>u.type==='like'&&u.hp>0&&!u.departed&&run.visible(a,u)&&Math.hypot(a.x-u.x,a.y-u.y,a.z-u.z)<75)
    .sort((p,q)=>range(p,a)-range(q,a));
  if(likes[0]&&!state.ignoreLikes){fight(likes[0],34,[0,1,2]);return i;}
  // A relay on the way (the optional bonus): within 150 m along the road.
  if(!state.skipRelays){
    const relay=run.units.find(u=>u.type==='relay'&&u.hp>0&&!u.departed&&range(a,u)<150&&run.visible(a,u));
    if(relay){fight(relay,60,[0,2]);return i;}
  }
  // Nothing in reach: run the road (toward the ring at the top), a little up off the scrolling deck in zone B.
  const ahead=st.s>3700||run.zones.has('feed-c')&&st.s>3500?{x:ring.x,z:ring.z+ring.outer-12,height:ring.height+3}:
    (()=>{const p=feedPoint(clamp(st.s+90,0,3790),clamp(st.side*.6,-12,12));return {...p,height:p.height+(st.s>1200&&st.s<2900?6:3)};})();
  steer(ahead,{boost:true});
  return i;
}
// Over the open air between the decks (off the road or the overpass), get back over the nearest deck and keep flying:
// a pilot does not let the frame drop 70 m to the road recovery for want of a fly press.
const onOverpass=a=>{const st=feedStation(a.x,a.z);return st.s>overpass.from&&st.s<overpass.to&&Math.abs(st.side-overpassSide(st.s))<=overpass.half+1&&a.y>=st.height+overpassLift(st.s)-3;};
function deckGuard(run,i,state){
  const a=run.actor;
  if(!i||run.combatComplete||i.qb||deckUnder(a.x,a.z)!=null)return;
  const st=feedStation(a.x,a.z);
  const dr=Math.hypot(a.x-ring.x,a.z-ring.z);
  let target;
  if(st.s>3700&&dr<ring.outer+120){const k=Math.min(1,(ring.inner+ring.outer)/2/Math.max(1,dr));target={x:ring.x+(a.x-ring.x)*k,z:ring.z+(a.z-ring.z)*k,height:ring.height};}
  else{
    const road={...feedPoint(st.s,clamp(st.side,-26,26))};
    const oc=overpassSide(st.s),over=st.s>overpass.from&&st.s<overpass.to?{...feedPoint(st.s,clamp(st.side,oc-10,oc+10))}:null;
    if(over)over.height+=overpassLift(st.s);
    target=over&&(state?.wantOver||Math.abs(st.side-over.side)<Math.abs(st.side-road.side))?over:road;
  }
  const yaw=Math.atan2(target.x-a.x,a.z-target.z)-run.view.yaw,d=Math.hypot(target.x-a.x,target.z-a.z);
  const pull=Math.min(1,d/10);
  i.x=i.x*(1-pull)+Math.sin(yaw)*pull;i.z=i.z*(1-pull)+Math.cos(yaw)*pull;
  if(a.y<target.height+3&&a.en>0)i.fly=true;
  if(a.ab)i.ab=false;
}
export const feedPilot=(run,state,...rest)=>{
  const input=feedPilotInput(run,state,...rest),a=run.actor;
  deckGuard(run,input,state);
  if(input&&(a.awaitFlyRelease||state?.stalled&&a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
