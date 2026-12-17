// S20-D: A-03 test pilot (the A-04 / B-07 arena pilots' shape): the same inputs a player has.
// Hold 40~50 m off Grok and strafe; fire every weapon in its reach (charged weapons let go at a full charge); on her own
// tells quick-boost across the line no sooner than 0.30 s after the tell starts (the measuring pilots' human delay): the
// rush just before it launches, the gatling as it opens; side-step a Dodge pod that closes inside 16 m and the shared
// arsenal (combat-pilot evadeBossFire). In her 0.8 s turn after a rush it closes to 30 m and keeps firing.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);

function grokArenaInput(run,state){
  const a=run.actor,v=run.view,t=run.time;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:false,interactHeld:false,fire:[false,false,false,false]};
  if(run.combatComplete){i.interactHeld=true;return i;}
  const q=run.units.find(u=>u.id==='arena-grok'&&u.hp>0&&!u.departed);
  if(!q)return i;
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const sidestep=(o,key)=>{
    if(state.noEvade||a.en<run.frame.qb.cost||a.stagger||a.qbLock>0||state.dodged===key)return false;
    const yaw=heading(o,a),side=state.dodgeSide=(state.dodgeSide??1)*-1,escape=yaw+side*Math.PI/2;
    i.x=Math.sin(escape-v.yaw);i.z=Math.cos(escape-v.yaw);i.qb=true;state.dodged=key;
    return true;
  };
  const aim=()=>{
    const d=range(a,q),velocity=q.travelVelocity??{x:0,y:0,z:0},lead=Math.min(.16,d/590);
    const p={x:q.x+velocity.x*lead,z:q.z+velocity.z*lead};
    face(heading(a,p),Math.atan2(q.y+q.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
    if(!run.hard&&run.target?.id===q.id)i.lock=true;
    if(run.hard&&run.target&&run.target.id!==q.id)i.lock=true;
    const tracked=run.fireControl.engaged&&run.target===q;
    if((tracked||Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,q)){
      const reach=Math.hypot(d,q.y+q.center-a.y-2.45);
      i.fire=[reach<150,reach<26,reach<145,reach<135];
      for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
    }
  };
  const at=q.grokAttack;
  if(at&&!state.noEvade&&t-at.start>=.30-1e-8){
    const key=at.kind+'-'+at.start;
    if(at.kind==='rush'&&at.phase==='tell'&&at.at-t<.22&&at.at>=t&&sidestep(q,key)){aim();return i;}
    if(at.kind==='gatling'&&t>=at.at-.12&&sidestep(q,key)){aim();return i;}
  }
  // A Dodge pod closing in: a quick boost across its line.
  if(!state.noEvade&&t>=(state.dogeUntil??0)){
    const d=run.units.find(u=>u.type==='arena-doge'&&u.hp>0&&!u.departed&&Math.hypot(u.x-a.x,u.y-a.y,u.z-a.z)<16);
    if(d){state.dogeUntil=t+1.1;if(sidestep(d,'doge-'+d.id+'-'+Math.floor(t))){aim();return i;}}
  }
  evadeBossFire(run,i,state);
  if(i.qb)return i;
  const d=range(a,q),yaw=heading(q,a),opening=q.bossOpeningUntil>t;
  const keep=opening?30:46,out=clamp((keep-d)/16,-1,1);
  if(Math.sin(t*.23)>.985)state.side=-(state.side??1);
  const tangent=yaw+Math.PI/2*(state.side??1);
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,z=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  const c=Math.hypot(a.x,a.z);
  if(c>100){x-=a.x/c*.9;z-=a.z/c*.9;}
  move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
  aim();
  const want=clamp(q.y-2,4,40),dy=want-a.y;
  i.fly=dy>1&&a.en>a.maxEn*.3;
  return i;
}
export const grokArenaPilot=(run,state,...rest)=>{
  const input=grokArenaInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
