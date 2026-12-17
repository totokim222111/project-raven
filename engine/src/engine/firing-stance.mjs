import {center,clamp} from './space.mjs';
import {finishMelee} from './armament.mjs';

const stances={
  nova:{windup:.31,recover:.32,impulse:12,strength:.93},
  rail:{windup:.35,recover:.33,impulse:13.5,strength:1},
  beam:{windup:.275,recover:.245,impulse:8.5,strength:.70},
  wave:{windup:.235,recover:.23,impulse:7,strength:.61},
};

export const cannonStance=w=>stances[w.action];
export function reservedEnergy(run){
  let sum=0;
  for(let n=0;n<4;n++){
    if(run.braces[n]?.phase==='windup'||run.swings[n]&&!run.swings[n].released)sum+=run.frame.weapons[n].cost??0;
  }
  return sum;
}
export function brakeForWeapon(a){
  a.ab=false;a.cruise=false;a.qb=0;a.poweredClimb=false;a.jumpCoast=0;
  a.vx*=.38;a.vz*=.38;if(!a.grounded)a.vy*=.44;
}
export function movementAuthority(run){
  let mobility=1;
  for(let n=0;n<4;n++){
    const s=run.braces[n]??run.swings[n];if(!s)continue;
    const free=s.phase==='recover'?clamp((s.phaseT-.38)/.62,0,1):0;
    mobility=Math.min(mobility,free);
  }
  return mobility;
}
export function beginBrace(run,w,slot){
  const profile=stances[w.action],a=run.actor;
  const variant=w.propulsion?{propulsion:w.propulsion}:{};
  const scale=run.frame.braceRecoveryScale??1;
  run.braces[slot]={...profile,...variant,recover:profile.recover*scale,impulse:profile.impulse*scale,action:w.action,slot,age:0,phase:'windup',phaseT:0};
  run.emit('weaponBrace',{slot,action:w.action,windup:profile.windup,grounded:a.grounded,pos:center(a),...variant});
}
export function cancelCommitments(run,reason){
  for(let slot=0;slot<4;slot++){
    const c=run.braces[slot],s=run.swings[slot];
    if(c?.phase==='windup'||s&&!s.released)run.emit('weaponCancel',{slot,action:(c??s).action,reason});
    if(s||run.mounts[slot].chainGrace>0)finishMelee(run.frame.weapons[slot],run.mounts[slot],true);
    run.braces[slot]=null;run.swings[slot]=null;
  }
}
export function advanceBraces(run,dt){
  const a=run.actor;
  if(a.stagger>0||a.recoil>0||a.hp<=0){cancelCommitments(run,'interrupted');return;}
  for(let slot=0;slot<4;slot++){
    const s=run.braces[slot];if(!s)continue;
    s.age+=dt;
    if(s.phase==='windup'){
      s.phaseT=clamp(s.age/s.windup,0,1);if(s.age+1e-9<s.windup)continue;
      const released=run.releaseRound(slot);
      if(!released){run.emit('weaponCancel',{slot,action:s.action,reason:'unavailable'});run.braces[slot]=null;continue;}
      const {origin,dir}=released;
      if(run.frame.noHeavyRecoil){run.braces[slot]=null;continue;}
      a.vx-=dir.x*s.impulse;a.vz-=dir.z*s.impulse;
      if(!a.grounded)a.vy-=dir.y*s.impulse*.34;
      s.phase='recover';
      run.emit('weaponRecoil',{slot,action:s.action,pos:origin,dir,grounded:a.grounded,strength:s.strength,seconds:s.recover,...(s.propulsion&&{propulsion:s.propulsion})});
    }
    s.phaseT=clamp((s.age-s.windup)/s.recover,0,1);
    if(s.phaseT>=1)run.braces[slot]=null;
  }
}
