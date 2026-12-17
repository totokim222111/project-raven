import {defaultWarningLead as horizon,incomingThreats,warningPeriod} from '../engine/src/engine/incoming-threats.mjs';
export {collectThreats} from '../engine/src/engine/threats.mjs';
export {incomingThreats,warningPeriod};

export function incomingThreat(run,rings=[]){
  const a=run.actor,cy=a.y+a.center,velocity=a.travelVelocity;
  let first=null;
  // S14-D: HD-06 warns earlier (frame.warningLead seconds on the threat horizon).
  const lead=horizon+(run.frame?.warningLead??0);
  function consider(s,eta){
    if(eta>lead||first&&first.eta<=eta)return;
    first={x:s.x,y:s.y,z:s.z,eta,period:warningPeriod(eta,lead),damage:s.damage};
  }
  first=incomingThreats(run).find(s=>s.started)??null;
  for(const r of rings){
    if(r.crossed||r.damage<500||cy>r.y+14)continue;
    const dx=a.x-r.x,dz=a.z-r.z,d=Math.hypot(dx,dz),remaining=d-r.radius;
    const closing=105-(dx*velocity.x+dz*velocity.z)/Math.max(1,d);
    const eta=remaining/closing;
    if(remaining>=0&&closing>0&&eta<=r.life&&cy+velocity.y*eta<=r.y+14)consider(r,eta);
  }
  const sniper=run.shotAnnouncements?.get('archive-sniper');
  if(sniper?.origin&&sniper.fire>=run.time){
    consider({...sniper.origin,damage:sniper.damage},sniper.fire-run.time);
  }
  return first;
}
// Screen-space direction, including an explicit rear hemisphere for attacks on the pilot's six.
export function warningBearing(right,up,forward){
  const rear=forward<0;
  const angle=Math.hypot(right,up)<Math.abs(forward)*.06?(rear?Math.PI/2:-Math.PI/2):Math.atan2(-up,right);
  return {angle,rear};
}
