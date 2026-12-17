// Scripted tutorial student for ONB-2 tests: real inputs only (moving the body into place between
// steps is setup, like the stage01 fixture), so each step is completed by the result it asks for.
import {idleInput} from '../dist/src/engine/combat.mjs';
import {salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {center} from '../dist/src/engine/space.mjs';
import {coachFor} from '../dist/src/raven/tutorial.mjs';
import {defaultBindings} from '../dist/src/engine/bindings.mjs';

const bindings=defaultBindings(true);
export function stepper(r,log=[]){
  const step=(input=idleInput(),n=1)=>{
    for(let k=0;k<n&&r.status==='active';k++){
      r.step(salvoTrigger(r,{...idleInput(),...input,fire:[...(input.fire??[false,false,false,false])]}),1/60);r.drain();
      const c=coachFor(r,'key',bindings);
      const line=c?.text??'';
      if(line!==log.at(-1)?.text)log.push({time:r.time,id:c?.id??null,text:line,z:r.actor.z});
    }
  };
  return step;
}
export const fire=slot=>{const f=[false,false,false,false];f[slot]=true;return f;};
export function face(r,point){
  const a=r.actor,dx=point.x-a.x,dz=point.z-a.z,dy=(point.y??a.y+a.center)-(a.y+a.center);
  r.view.yaw=a.yaw=Math.atan2(dx,-dz);r.view.pitch=Math.atan2(dy,Math.hypot(dx,dz));
}
export function stand(r,x,z,y=0){Object.assign(r.actor,{x,z,y,vx:0,vy:0,vz:0,ab:false});}
export function waitStart(r,step){
  for(let n=0;n<60*30&&(r.tutorial.startAt==null||r.time<r.tutorial.startAt);n++)step();
}
export function lookMove(r,step){
  for(let k=0;k<150;k++)step({z:1,lookX:k%60<30?.022:-.022});
}
export function jumpQb(r,step){
  step({fly:true},70);step({},20);
  for(let k=0;k<2;k++){step({qb:true,x:1});step({},45);}
}
export function drill(r,step){
  const targets=r.stage.harbor.props.filter(p=>r.tutorial.targets.has(p.id));
  const [a,b]=targets;
  stand(r,a.x,a.z+34);face(r,{x:a.x,z:a.z,y:a.h*.5});
  for(let k=0;k<200&&r.tutorial.state.hits[0]<5;k++){step({fire:fire(0)});face(r,{x:a.x,z:a.z,y:a.h*.5});}
  step({},20);
  stand(r,b.x,b.z+40);face(r,{x:b.x,z:b.z,y:b.h*.5});
  // WEAPON-CLASS: hold the guided shoulder until the drill target is locked and the salvo is charged; the stepper lets go.
  for(let k=0;k<240&&r.tutorial.state.hits[2]<1;k++){step({fire:fire(2)});face(r,{x:b.x,z:b.z,y:b.h*.5});}
  stand(r,b.x,b.z+6.5);face(r,{x:b.x,z:b.z,y:b.h*.5});
  for(let k=0;k<120&&r.tutorial.state.hits[1]<1;k++){step({fire:k%30<12?fire(1):undefined});face(r,{x:b.x,z:b.z,y:b.h*.5});}
}
export function guards(r){
  const wave=r.stage.waves[0];
  return wave.targets.map(id=>r.units.find(u=>u.id===id)).filter(u=>u&&u.hp>0);
}
export function softLock(r,step){
  stand(r,0,706);r.hard=false;
  for(let k=0;k<240&&guards(r).length<4;k++){stand(r,0,706);step();}
  const g=guards(r)[0];face(r,center(g));
  // Read the line first: the previous step's brief check may still cover it.
  for(let k=0;k<120&&coachFor(r,'key',bindings)?.id!=='soft-lock';k++){stand(r,0,706);step();face(r,center(g));}
  for(let k=0;k<240&&!r.tutorial.completed.includes('soft-lock');k++){
    const ready=r.fireControl?.phase==='ready'&&r.targetId===g.id;
    step({fire:ready?fire(0):undefined});face(r,center(g));
  }
}
export function hardLock(r,step,{killCurrent=false}={}){
  const g=guards(r);face(r,center(g[0]));
  step({lock:true});step({},40);
  if(killCurrent){
    // The locked target dies: the next target found by steering is not a switch.
    const u=r.units.find(v=>v.id===r.targetId);
    if(u)r.hit(u,1e7,100,'player',center(u),1,'beam',{...center(u),y:u.y+110});
    step({},40);
    const next=guards(r)[0];face(r,center(next));step({lookX:.002},6);step({},30);
    killCurrent.reacquired=r.targetId;killCurrent.switches=r.tutorial.state.switches;
  }
  for(let k=0;k<6&&!r.tutorial.completed.includes('hard-lock');k++){step({cycle:1});step({},24);}
}
export function clearGuardsAndScan(r,step){
  for(const u of guards(r))r.hit(u,1e7,100,'player',center(u),1,'beam',{...center(u),y:u.y+110});
  step({},10);
  const task=r.stage.waves[0].task;
  stand(r,task.x,task.z,task.height??0);step({},5);
  if(r.scanReady>r.time)step({},Math.ceil((r.scanReady-r.time)*60)+1);
  step({interactHeld:true},60);step({},5);
}
export function assault(r,step){
  stand(r,0,600,6);r.view.yaw=r.actor.yaw=Math.atan2(-54,600-389);r.view.pitch=0;
  step({ab:true});
  for(let k=0;k<300&&!r.tutorial.completed.includes('assault');k++)step({z:1});
}
