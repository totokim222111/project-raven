// S11/12-D: C-14 test pilot (chapter 12's duel pilot without the dome): the same inputs a player has. Hard lock on her,
// hold 55~65 m and strafe, side-step each locked rail line (perpendicular QB once per shot, 0.30 s+ after the tell),
// scan when the afterimages appear, close in on her recoil stop, and the shared arsenal dodge the other pilots use.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);

function exaonePilotInput(run,state){
  const a=run.actor,v=run.view,t=run.time,s=run.hub??{};
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:false,interactHeld:false,fire:[false,false,false,false]};
  if(run.combatComplete){i.interactHeld=true;return i;}
  const boss=run.units.find(u=>u.id==='arena-exaone'&&u.hp>0&&!u.departed);
  if(!boss)return i;
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  if(run.units.some(u=>u.type==='echo'&&u.hp>0&&!u.departed&&!u.untargetable)&&!(s.identifiedUntil>t))i.interactHeld=true;
  // Side-step a locked rail line.
  const shot=run.shotAnnouncements?.get('hub-snipe');
  if(shot&&!shot.miss&&t>=shot.lockAt-.04&&t<=shot.fire&&state.dodged!==shot.start&&!state.noEvade&&
     a.en>=run.frame.qb.cost&&!a.stagger&&a.qbLock<=0&&t-shot.start>=.30-1e-8){
    const yaw=heading(shot.origin,a),side=state.dodgeSide=(state.dodgeSide??1)*-1,escape=yaw+side*Math.PI/2;
    i.x=Math.sin(escape-v.yaw);i.z=Math.cos(escape-v.yaw);i.qb=true;state.dodged=shot.start;
    return i;
  }
  evadeBossFire(run,i,state);
  if(i.qb)return i;
  const d=range(a,boss),yaw=heading(boss,a),opening=boss.bossOpeningUntil>t;
  const keep=opening?38:60,out=clamp((keep-d)/16,-1,1);
  if(Math.sin(t*.23)>.985)state.side=-(state.side??1);
  const tangent=yaw+Math.PI/2*(state.side??1);
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,z=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  const c=Math.hypot(a.x,a.z);
  if(c>100){x-=a.x/c*.9;z-=a.z/c*.9;}
  move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
  // Aim and fire (hard lock on her once the soft lock has her).
  const velocity=boss.travelVelocity??{x:0,y:0,z:0},lead=Math.min(.16,d/590);
  const p={x:boss.x+velocity.x*lead,z:boss.z+velocity.z*lead};
  face(heading(a,p),Math.atan2(boss.y+boss.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
  if(!run.hard&&run.target?.id===boss.id)i.lock=true;
  if(run.hard&&run.target&&run.target.id!==boss.id)i.lock=true;
  const tracked=run.fireControl.engaged&&run.target===boss;
  if((tracked||Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,boss)){
    const reach=Math.hypot(d,boss.y+boss.center-a.y-2.45);
    i.fire=[reach<160,reach<26,reach<150,reach<140];
    for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
  }
  const want=clamp(boss.y-2,6,70),dy=want-a.y;
  i.fly=dy>1&&a.en>a.maxEn*.3;
  return i;
}
export const exaonePilot=(run,state,...rest)=>{
  const input=exaonePilotInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
