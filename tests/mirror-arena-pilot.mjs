// S13-D: B-09 / B-08 test pilot (chapter 13's basin pilot without the basin): the same inputs a player has.
// GLM: hard lock on her, hold 55~65 m and strafe, scan when the decoys split off (the forged lock lets go), side-step the
// warned cannon round. Kimi: hold a 62 m ring under her band and shoot up (the hard lock holds the view on her), side-step
// the locked drain line and the shuriken fan. Both: the shared arsenal dodge the other pilots use.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);

function mirrorArenaInput(run,state){
  const a=run.actor,v=run.view,t=run.time,s=run.mirror??{};
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:false,interactHeld:false,fire:[false,false,false,false]};
  if(run.combatComplete){i.interactHeld=true;return i;}
  const boss=run.units.find(u=>(u.id==='arena-glm'||u.id==='arena-kimi')&&u.hp>0&&!u.departed);
  if(!boss)return i;
  const kimi=boss.id==='arena-kimi';
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const sidestep=(o,key)=>{
    if(state.noEvade||a.en<run.frame.qb.cost||a.stagger||a.qbLock>0)return false;
    const yaw=heading(o,a),side=state.dodgeSide=(state.dodgeSide??1)*-1,escape=yaw+side*Math.PI/2;
    i.x=Math.sin(escape-v.yaw);i.z=Math.cos(escape-v.yaw);i.qb=true;state.dodged=key;
    return true;
  };
  // GLM: the decoys up and unscanned - scan.
  if(!kimi&&run.units.some(u=>u.type==='decoy'&&u.hp>0&&!u.departed&&!u.untargetable)&&!(s.identifiedUntil>t))i.interactHeld=true;
  // The locked drain line (0.30 s+ after its tell starts), GLM's cannon round, Kimi's shuriken fan.
  const shot=run.shotAnnouncements?.get('mirror-drain');
  if(shot&&t>=shot.lockAt-.04&&t<=shot.fire&&state.dodged!==shot.start&&t-shot.start>=.30-1e-8&&sidestep(shot.origin,shot.start))return i;
  const at=boss.mirrorAttack;
  if(at?.kind==='cannon'&&!at.fired&&t>=at.fire-.28&&state.dodged!==at.start&&sidestep({x:boss.x,z:boss.z},at.start))return i;
  if(kimi&&t>=(state.shurikenUntil??0)){
    const p=run.projectiles.find(q=>q.mirrorShuriken&&Math.hypot(q.x-a.x,q.y-a.y-a.center,q.z-a.z)<34);
    if(p){state.shurikenUntil=t+1.2;if(sidestep({x:p.x-p.vx,z:p.z-p.vz},'shuriken-'+p.id))return i;}
  }
  evadeBossFire(run,i,state);
  if(i.qb)return i;
  const d=range(a,boss),yaw=heading(boss,a),opening=boss.bossOpeningUntil>t;
  const keep=kimi?(opening?50:62):(opening?40:60),out=clamp((keep-d)/16,-1,1);
  if(Math.sin(t*.23)>.985)state.side=-(state.side??1);
  const tangent=yaw+Math.PI/2*(state.side??1);
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,z=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  const c=Math.hypot(a.x,a.z);
  if(c>100){x-=a.x/c*.9;z-=a.z/c*.9;}
  move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
  // Aim and fire (hard lock on her once the soft lock has her; a forged lock on a decoy is let go and taken again).
  const velocity=boss.travelVelocity??{x:0,y:0,z:0},lead=Math.min(.16,d/590);
  const p={x:boss.x+velocity.x*lead,z:boss.z+velocity.z*lead};
  face(heading(a,p),Math.atan2(boss.y+boss.center+velocity.y*lead-a.y-2.45,Math.max(1,range(a,p))));
  if(!run.hard&&run.target?.id===boss.id)i.lock=true;
  if(run.hard&&run.target&&run.target.id!==boss.id&&run.target.type!=='decoy')i.lock=true;
  const tracked=run.fireControl.engaged&&run.target===boss;
  if((tracked||Math.abs(i.lookX)<.12&&Math.abs(i.lookY)<.12)&&run.visible(a,boss)){
    const reach=Math.hypot(d,boss.y+boss.center-a.y-2.45);
    i.fire=[reach<160,reach<26,reach<150,reach<140];
    for(const slot of [0,1,2,3])if(i.fire[slot]&&run.frame.weapons[slot].part?.charged)i.fire[slot]=(run.mounts[slot].charge??0)<.76;
  }
  const want=kimi?4:clamp(boss.y-2,6,70),dy=want-a.y;
  i.fly=dy>1&&a.en>a.maxEn*.3;
  return i;
}
export const mirrorArenaPilot=(run,state,...rest)=>{
  const input=mirrorArenaInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
