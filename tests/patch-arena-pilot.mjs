// S14-D: B-07 test pilot (chapter 14's stage pilot without the dome): the same inputs a player has.
// Hold 44~52 m off the queen and strafe; fire only the weapons whose attribute her armour has not learned (what the scan
// label shows; all of them when nothing else is left); during the shockwave's warning climb over the floor rings or
// quick-boost out of them; side-step the three-colour missiles and the shared arsenal.
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {evadeBossFire} from './combat-pilot.mjs';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const heading=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z);
// One damage attribute per weapon (parts.mjs damageAttribute, inlined: the capture runs this source inline).
const energyKinds=new Set(['plasma','pulseLaser','laser','wave','orbit','familiar']),explosiveKinds=new Set(['blast','dualGrenade','missile','vertical']);
const attributeOf=part=>part.energy||part.plasmaField||energyKinds.has(part.kind)?2:explosiveKinds.has(part.kind)?1:0;

function patchArenaInput(run,state){
  const a=run.actor,v=run.view,t=run.time;
  const i={x:0,z:0,lookX:0,lookY:0,fly:false,qb:false,ab:false,boost:!a.glide&&!a.ab,
    lock:false,cycle:0,repair:false,interactHeld:false,fire:[false,false,false,false]};
  if(run.combatComplete){i.interactHeld=true;return i;}
  const q=run.units.find(u=>u.id==='arena-minimax'&&u.hp>0&&!u.departed);
  if(!q)return i;
  const face=(yaw,pitch=0)=>{i.lookX=clamp(angle(yaw-v.yaw),-.16,.16);i.lookY=clamp(pitch-v.pitch,-.14,.14);};
  const move=(yaw,pace)=>{i.x=Math.sin(yaw-v.yaw)*pace;i.z=Math.cos(yaw-v.yaw)*pace;};
  const sidestep=(o,key)=>{
    if(state.noEvade||a.en<run.frame.qb.cost||a.stagger||a.qbLock>0)return false;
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
      // Hold the weapons whose attribute her armour has learned (unless nothing else is left to fire).
      const held=q.patchLearned??[];
      const usable=[0,1,2,3].filter(k=>run.frame.weapons[k]?.part&&run.mounts[k]?.remaining!==0&&!held.includes(attributeOf(run.frame.weapons[k].part)));
      if(usable.some(k=>i.fire[k]))for(const k of [0,1,2,3])if(!usable.includes(k))i.fire[k]=false;
    }
  };
  // The shockwave: during its warning, climb over the floor rings; inside them as the first beat leaves, quick boost out.
  const at=q.patchAttack;
  if(at?.kind==='shock'&&!state.noEvade&&t>=at.start+.15&&t<=at.until){
    const d=range(a,at.origin);
    i.fly=a.en>run.frame.qb.cost*.8&&d<40;
    if(d<40&&a.y-at.origin.y<9&&t>at.fire-.35&&t<at.fire+.1&&state.shockJump!==at.start&&a.en>run.frame.qb.cost){
      const yaw=heading(at.origin,a);i.x=Math.sin(yaw-v.yaw);i.z=Math.cos(yaw-v.yaw);i.qb=true;state.shockJump=at.start;
      aim();return i;
    }
  }
  // The three-colour missiles: a quick boost across their path when the first round is close.
  if(!state.noEvade&&t>=(state.missileUntil??0)){
    const p=run.projectiles.find(m=>m.patchMissile&&Math.hypot(m.x-a.x,m.y-a.y-a.center,m.z-a.z)<34);
    if(p){state.missileUntil=t+1.2;if(sidestep({x:p.x-p.vx,z:p.z-p.vz},'missile-'+p.id))return i;}
  }
  evadeBossFire(run,i,state);
  if(i.qb)return i;
  const d=range(a,q),yaw=heading(q,a),opening=q.bossOpeningUntil>t;
  const keep=opening?40:48,out=clamp((keep-d)/16,-1,1);
  if(Math.sin(t*.23)>.985)state.side=-(state.side??1);
  const tangent=yaw+Math.PI/2*(state.side??1);
  let x=Math.sin(yaw)*out+Math.sin(tangent)*.7,z=-Math.cos(yaw)*out-Math.cos(tangent)*.7;
  const c=Math.hypot(a.x,a.z);
  if(c>100){x-=a.x/c*.9;z-=a.z/c*.9;}
  move(Math.atan2(x,-z),Math.min(1,Math.hypot(x,z)));
  aim();
  const want=clamp(q.y-2,4,40),dy=want-a.y;
  if(!(at?.kind==='shock'))i.fly=dy>1&&a.en>a.maxEn*.3;
  return i;
}
export const patchArenaPilot=(run,state,...rest)=>{
  const input=patchArenaInput(run,state,...rest),a=run.actor;
  if(input&&(a.awaitFlyRelease||a.grounded&&a.flyHeld))input.fly=false;
  return salvoTrigger(run,input);
};
