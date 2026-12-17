// COLLIDE-1/2: route pilots get round a solid that now blocks their steering line (structures that
// used to be pass-through pictures). Same inputs a player has: hold lift, and veer to the open side.
export function climbOver(run,i){
  const a=run.actor,v=run.view,pace=Math.hypot(i.x??0,i.z??0);
  if(pace<.2||run.combatComplete||!run.stage.solids?.length)return i;
  // Only when actually held up: slow over ground and the steering line is blocked within 6 m.
  if((a.speedMps??Math.hypot(a.vx??0,a.vz??0))>4)return i;
  const yaw=v.yaw+Math.atan2(i.x,i.z),fx=Math.sin(yaw),fz=-Math.cos(yaw);
  const clear=(ox,oz)=>run.visible({...a,x:a.x+ox,z:a.z+oz},{x:a.x+ox+fx*6,y:a.y,z:a.z+oz+fz*6,center:a.center});
  if(clear(0,0))return i;
  i.fly=true;
  for(const d of [4,8,12])for(const side of [1,-1]){
    const ox=-fz*side*d,oz=fx*side*d;// right of the line is (-fz, fx)
    if(!run.visible(a,{x:a.x+ox,y:a.y,z:a.z+oz,center:a.center})||!clear(ox,oz))continue;
    const turn=yaw+side*.9;
    i.x=Math.sin(turn-v.yaw)*pace;i.z=Math.cos(turn-v.yaw)*pace;
    return i;
  }
  return i;
}
