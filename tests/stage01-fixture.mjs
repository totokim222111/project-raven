import assert from 'node:assert/strict';
import edition from '../dist/src/campaign-edition.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center} from '../dist/src/engine/space.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';

export const [stage]=edition.stages;
export const launch=()=>new ContractSortie(stage,outfit(freshProfile()));
export function place(r,spot){
  Object.assign(r.actor,{x:spot.x,z:spot.z,y:spot.height??0,vx:0,vy:0,vz:0});
}
export function tick(r,n=3,input=idleInput()){
  for(let k=0;k<n;k++)r.step(input,1/60);
}
export const returnInput=()=>({...idleInput(),interactHeld:true});
export function returnFlight(r){
  for(let n=0;n<10800&&r.status==='active';n++)tick(r,1,returnInput());
  assert.equal(r.status,'won');
}
export function damage(r,id,hp=1e7,impact=100){
  const u=r.units.find(x=>x.id===id);
  assert.ok(u,id);
  r.hit(u,hp,impact,'player',center(u),1,'beam',{...center(u),y:u.y+110});
}
export function scan(r,w,trigger=false){
  place(r,w.task);tick(r);
  const i=idleInput();i.scan=!trigger;i.fire[0]=trigger;
  if(r.scanReady>r.time)tick(r,Math.ceil((r.scanReady-r.time)*60)+1);
  tick(r,50,i);
  assert.ok(r.completedTasks.has(w.id),w.id);
  tick(r,1);
}
export function clearCardScreen(r){
  // The two elements arrive on separate beats in the normal input loop.
  for(let frame=0;frame<180&&r.units.filter(u=>u.squadron==='graveyard-gate'&&u.hp>0).length<12;frame++)tick(r,1);
  const wing=r.units.filter(u=>u.squadron==='graveyard-gate'&&u.hp>0);
  assert.equal(wing.length,12);assert.equal(r.boss,null);
  assert.ok(r.zones.has('card-read-interrupted'));assert.ok(!r.completedTasks.has('scan-4'));
  for(const u of wing)damage(r,u.id);
  tick(r);
  assert.ok(r.zones.has('card-screen-cleared'));
}
export function runGates(r,optional=false){
  for(const w of stage.waves.slice(0,3)){
    place(r,w.site);tick(r);assert.ok(r.waves.has(w.id));
    for(const id of w.targets)damage(r,id);
    if(optional&&w.id==='intake'){
      for(const zone of stage.zones){place(r,zone);tick(r);}
      damage(r,'amen-2');
    }
    scan(r,w);
  }
  const [relay,card,arena]=stage.waves.slice(3);
  place(r,relay.site);tick(r);
  assert.equal(r.checkpointId,'drydock');
  place(r,card.site);tick(r,3);
  assert.equal(r.task.name,'모델 카드 #4');
  if(r.scanReady>r.time)tick(r,Math.ceil((r.scanReady-r.time)*60)+1);
  tick(r,3,{...idleInput(),scan:true});
  assert.ok(r.taskElapsed>0);
  assert.equal(r.boss,null);
  tick(r,50);clearCardScreen(r);
  assert.equal(r.sector.id,arena.id);
  assert.equal(r.boss.id,'shrimp');
  return r;
}
export function finish(r){
  damage(r,'shrimp');
  assert.ok(r.completedTasks.has('scan-4'));
  assert.equal(r.callsign,'UNREGISTERED');
  assert.equal(r.status,'active');
  tick(r,1);assert.ok(r.combatComplete);
  returnFlight(r);
  assert.equal(r.callsign,'RAVEN-00');
}
