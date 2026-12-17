import {center,clamp,wrap} from './space.mjs';

export const assaultDrive={windup:.70,yawRate:.46,pitchRate:.37,chargeFraction:.34,restart:.58,interrupted:.78,flash:.24};
export const movementScale=.7;
export const boostSpeed=(base,requested=Infinity)=>Math.min(requested,base*2);
export function limitMotion(body,limit,vertical=true){
  const speed=Math.hypot(body.vx,vertical?body.vy:0,body.vz);
  if(speed<=limit)return;
  const ratio=limit/speed;
  body.vx*=ratio;
  body.vz*=ratio;
  if(vertical)body.vy*=ratio;
}
// A weapon-assisted burst shares the displacement budget with motion already applied this tick.
export function propulsionDistance(base,body,origin,axis,dt){
  if(!origin)return boostSpeed(base)*dt;
  const x=body.x-origin.x,y=body.y-origin.y,z=body.z-origin.z;
  const along=x*axis.x+y*axis.y+z*axis.z;
  const room=(boostSpeed(base)*dt)**2-x*x-y*y-z*z+along**2;
  return room>0?Math.max(0,Math.sqrt(room)-along):0;
}
export const enemySpeed=(unit,requested=unit.spec.speed)=>boostSpeed(unit.spec.speed*movementScale,requested*movementScale);
export const freshAssault=()=>({ab:false,abPhase:'idle',abCharge:0,abElapsed:0,abIgnition:0,abOutput:0,abCooldown:0,
  assaultYaw:0,assaultPitch:0,abPressHeld:false});
export function cutAssault(run,reason){
  // The archive counter supplies a separate shove. Only its ACS break can cut thrust.
  if(reason==='refusal')return;
  const a=run.actor,phase=a.abPhase;
  if(phase!=='charge'&&phase!=='burn')return;
  a.ab=false;a.cruise=false;a.abPhase='recover';a.abCharge=0;a.abOutput=0;a.abElapsed=0;a.abIgnition=0;
  a.abCooldown=['stagger','redline'].includes(reason)?assaultDrive.interrupted:assaultDrive.restart;
  run.emit('boostEnd',{kind:'ab',was:phase,reason,pos:center(a)});
}
export function advanceAssault(run,input,dt,locked,quickBoost,lift){
  const a=run.actor,f=run.frame,v=run.view;
  const {windup:authoredWindup=assaultDrive.windup,yawRate=assaultDrive.yawRate,pitchRate=assaultDrive.pitchRate}=f.drive??{};
  const windup=run.quickEntry?authoredWindup*.42:authoredWindup;
  const chargeDrain=f.assaultDrain*assaultDrive.chargeFraction*authoredWindup/windup;
  a.abCooldown=Math.max(0,a.abCooldown-dt);a.abIgnition=Math.max(0,a.abIgnition-dt/assaultDrive.flash);
  if(a.abPhase==='recover'&&a.abCooldown<1e-8)a.abPhase='idle';
  const press=input.ab&&!a.abPressHeld;a.abPressHeld=Boolean(input.ab);
  const reason=a.enDepleted?'redline':quickBoost?'qb':locked?'weapon':input.z<-.55?'reverse':null;
  if(reason){cutAssault(run,reason);return;}
  if(press){
    if(a.abPhase==='charge'||(a.abPhase==='burn'&&!run.boostKick?.())){cutAssault(run,'toggle');return;}
    const chargeCost=chargeDrain*windup;
    if(a.abPhase==='idle'&&a.en>=f.assaultStartCost+chargeCost+f.assaultDrain*dt&&run.spend(f.assaultStartCost)){
      a.abPhase='charge';a.abElapsed=0;a.abCharge=0;a.glide=true;
      a.assaultYaw=run.hard&&run.target?(run.entryHeading??a.yaw):v.yaw;a.assaultPitch=clamp(v.pitch,-1.0,1.0);
      run.emit('boostCharge',{kind:'ab',windup,quickCharge:windup<authoredWindup,pos:center(a)});
    }
  }
  let burnDt=dt;
  if(a.abPhase==='charge'){
    const step=Math.min(dt,Math.max(0,windup-a.abElapsed));burnDt=Math.max(0,dt-step);
    if(!run.spend(chargeDrain*step,true))return;
    a.abElapsed+=step;a.abCharge=Math.min(1,a.abElapsed/windup);
    const trim=clamp(wrap(v.yaw-a.assaultYaw),-.28*step,.28*step);
    a.assaultYaw=wrap(a.assaultYaw+trim);
    if(a.abElapsed<windup-1e-8||a.enDepleted)return;
    a.ab=true;a.abPhase='burn';a.abElapsed=0;a.abCharge=1;a.abIgnition=1;
    if(a.grounded)a.vy=Math.max(a.vy,f.jumpSpeed*.66);
    run.emit('boost',{kind:'ab',pos:center(a),yaw:a.assaultYaw,pitch:a.assaultPitch});
  }
  if(a.abPhase!=='burn')return;
  if(burnDt>0&&!run.spend((f.assaultDrain+(lift?f.flightDrain:0))*burnDt,true))return;
  if(a.abPhase!=='burn')return;
  a.abElapsed+=burnDt;
  // All horizontal/vertical acceleration comes from the nozzle vector. Camera lock
  // and lateral stick requests never insert an instantaneous sideways component.
  const wanted=v.yaw+clamp(input.x,-1,1)*.32;
  a.assaultYaw=wrap(a.assaultYaw+clamp(wrap(wanted-a.assaultYaw),-yawRate*burnDt,yawRate*burnDt));
  let pitch=clamp(v.pitch,-1.08,1.08);
  if(lift)pitch=Math.max(pitch,Math.asin(clamp(f.climbSpeed/(f.ravenFlight?boostSpeed(f.speed,f.assaultSpeed):f.assaultSpeed),0,Math.sin(1.08))));
  a.assaultPitch+=clamp(pitch-a.assaultPitch,-pitchRate*burnDt,pitchRate*burnDt);
  a.poweredClimb=Boolean(lift&&burnDt>1e-8);
}
