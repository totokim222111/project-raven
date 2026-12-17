export function dockForSupply(run,input,state){
  const port=run.bossSupply,a=run.actor;
  if(!port||state.skipSupply||run.cinematic||run.combatComplete)return false;
  const distance=Math.hypot(a.x-port.x,a.z-port.z);
  if(distance>48||Math.abs(a.y-port.height)>22)return false;
  if(run.nearService===port.id){
    input.x=input.z=0;input.interactHeld=true;return true;
  }
  const yaw=Math.atan2(port.x-a.x,a.z-port.z)-run.view.yaw;
  const pace=Math.min(1,Math.max(0,(distance-2)/12));
  input.x=Math.sin(yaw)*pace;input.z=a.ab?-1:Math.cos(yaw)*pace;
  input.fly=a.y<port.height-2&&a.en>=run.frame.qb.cost;
  return true;
}

export function evadeBossFire(run,input,state){
  if(state.noEvade)return;
  const a=run.actor,t=run.time;
  if(a.ab||a.qbLock>0||a.stagger||a.en<run.frame.qb.cost||state.evadedUntil>t)return;
  for(const u of run.bosses){
    const attack=u.duelCombat?.attack;
    if(!attack||attack.signature||attack.weapon.kind==='barrage')continue;
    const since=t-(attack.at-attack.weapon.windup);
    if(since<.30||since>attack.weapon.windup||!run.visible(a,u))continue;
    const yaw=Math.atan2(attack.point.x-u.x,u.z-attack.point.z);
    const offset=(a.x-attack.point.x)*Math.cos(yaw)+(a.z-attack.point.z)*Math.sin(yaw);
    const side=Math.sign(offset||input.x||(a.x>0?-1:1));
    const origin={x:a.x,y:a.y+a.center,z:a.z,center:0};
    for(const direction of [side,-side]){
      const escape=yaw+direction*Math.PI/2;
      const end={x:a.x+Math.sin(escape)*10,y:origin.y,z:a.z-Math.cos(escape)*10,center:0};
      if(Math.abs(end.x)>run.stage.limits.x-4||Math.abs(end.z)>run.stage.limits.z-4||!run.visible(origin,end))continue;
      state.evadedUntil=attack.at+.14;
      input.x=Math.sin(escape-run.view.yaw);input.z=Math.cos(escape-run.view.yaw);
      input.qb=true;input.ab=false;
      return;
    }
  }
}
