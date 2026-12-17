import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import edition from '../dist/src/raven/edition.mjs';
import {ContractSortie,outfit,bossDownHoldSeconds} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {freshMount} from '../dist/src/engine/armament.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord,validCheckpoint} from '../dist/src/engine/checkpoints.mjs';
import {center} from '../dist/src/engine/space.mjs';
import {borderPoint} from '../dist/src/raven/border-layout.mjs';
import {observatoryRun} from './observatory-fixture.mjs';
import {place,damage} from './stage01-fixture.mjs';

// FLOW-FIX A. A fight with several bosses at once leaves a checkpoint after each boss that goes down.
// A shot-down pilot restarts after the latest defeat: the downed bosses stay down, the others keep the
// AP and phase they had at that moment, the pilot is resupplied (flow standard 9 step 5), the takes
// already spoken do not play again and no hostile craft acts for two seconds.
const stages=edition.stages,[,two,,four,,six]=stages;
const tick=(r,n=1,input=idleInput())=>{for(let i=0;i<n;i++)r.step(input,1/60);};
const get=(r,id)=>r.units.find(u=>u.id===id);
const kill=(r,id)=>r.hit(get(r,id),1e7,0,'player',center(get(r,id)),1,'beam');
const wound=(r,id,ap)=>r.hit(get(r,id),ap,0,'player',center(get(r,id)),1,'beam');
const shotDown=r=>{r.hit(r.actor,1e7,0,'enemy',center(r.actor));tick(r);assert.equal(r.status,'lost');return checkpointRecord(r);};
const state=(r,ids)=>Object.fromEntries(ids.map(id=>{const u=get(r,id);return [id,{hp:u.hp,phase:u.bossPhase??null,impact:Math.round(u.impact)}];}));
// The shipped layouts before this change (release 27092048): a save written there must still load.
const shipped={1:'11c15qt',2:'1j6gbqh',4:'7ow4zf',6:'xmy8rl'};
// Receipt for standard_check.py (C-28): what each multi-boss fight did on a boss-down restart.
const receipt={};
function note(chapter,row){
  receipt[chapter]=[...(receipt[chapter]??[]),row];
  const dir=new URL('../out/project-raven-review/latest/',import.meta.url);
  mkdirSync(dir,{recursive:true});writeFileSync(new URL('boss-chain.json',dir),JSON.stringify(receipt,null,1));
}

function sisters(){
  const r=new ContractSortie(two,outfit(freshProfile()));
  const [a,b,c,d]=two.waves;
  for(const w of [a,b]){Object.assign(r.actor,{x:w.site.x,y:w.site.height,z:w.site.z});tick(r,2);for(const id of w.targets)kill(r,id);}
  for(const w of [c,d]){Object.assign(r.actor,{x:w.site.x,y:w.site.height,z:w.site.z});tick(r,2);}
  assert.ok(r.waves.has('sisters'));
  return r;
}
function examiners(){
  const p=Object.assign(freshProfile(),{clearedStages:[1,2,3,4,5]});
  Object.assign(p.assembly,{ra:'cp-01',la:'jb-06',rs:'grn-04',legs:'kv-01',core:'cr-04',generator:'ctx-64k',fcs:'att-l1'});
  const r=new ContractSortie(six,outfit(p));
  for(const [s,x] of [[621,0],[1102,0],[1212,27]]){place(r,borderPoint(s,x,0));tick(r,2);}
  assert.ok(get(r,'mistral')&&get(r,'hyperclova'));
  return r;
}
function duo(){
  const r=observatoryRun(),[,b,c]=four.waves;
  for(const w of [b,c]){place(r,w.site);tick(r,4);}
  assert.ok(get(r,'sd')&&get(r,'midjourney'));
  return r;
}
// Watch a restarted sortie for its first seconds: requested takes, hostile fire and boss introductions.
function resume(stage,record,make){
  const next=make(record);
  const offers=[],fire=[],intros=[];
  next.comms.observeRequest=call=>offers.push(call.takeId);
  const emit=next.emit.bind(next);
  next.emit=(type,data={})=>{
    if(type==='enemyFire'&&next.time<next.resumeHoldUntil)fire.push(data.id);
    if(type==='bossIntro')intros.push(data.id);
    return emit(type,data);
  };
  const start=next.time;
  let projectiles=0;
  for(let i=0;i<Math.round(bossDownHoldSeconds*60)-1;i++){tick(next);projectiles+=next.projectiles.filter(p=>p.owner!=='player').length;}
  assert.ok(next.time-start<bossDownHoldSeconds);
  return {next,offers,fire,intros,projectiles,watch:seconds=>tick(next,Math.round(seconds*60))};
}
function refilled(r){
  assert.equal(r.actor.hp,r.actor.maxHp);assert.equal(r.actor.en,r.actor.maxEn);assert.equal(r.actor.repair,r.frame.repairKits);
  r.mounts.forEach((m,i)=>assert.equal(m.remaining,freshMount(r.frame.weapons[i]).remaining,'slot '+i));
}

test('chapter 2: each sister down is a checkpoint; a restart keeps the fight as it stood with no repeated calls',()=>{
  const r=sisters(),make=record=>new ContractSortie(two,outfit(freshProfile()),record);
  wound(r,'koala',4000);wound(r,'vicuna',1500);r.time=r.nextFork;two.mission.update(r);tick(r,30);
  const forks=r.units.filter(u=>u.type==='fork'&&u.hp>0).map(u=>u.id);
  assert.ok(forks.length>0);
  kill(r,'alpaca');
  assert.equal(r.checkpointId,'dock-sisters-down-1');
  const at=state(r,['koala','vicuna']),speed=get(r,'koala').spec.speed;
  wound(r,'koala',2500);r.actor.repair=0;r.mounts[0].remaining=3;tick(r,30);
  const record=shotDown(r);
  assert.equal(record.anchor.id,'dock-sisters-down-1');
  const {next,offers,fire,intros,projectiles,watch}=resume(two,record,make);
  assert.equal(get(next,'alpaca').hp,0);
  assert.deepEqual(state(next,['koala','vicuna']),at);
  assert.equal(get(next,'koala').spec.speed,speed);
  for(const id of forks)assert.ok(get(next,id),id);
  refilled(next);
  assert.deepEqual([fire,projectiles],[[],0]);
  watch(10);
  for(const key of ['06','07','08','13'])assert.ok(!offers.includes('raven-s02-t'+key),key+' '+offers);
  assert.deepEqual(intros,[]);
  note(2,{anchor:record.anchor.id,down:['alpaca'],kept:at,refilled:true,holdFire:fire.length,repeatedCalls:0,intros:intros.length});
  // The second sister down moves the restart point once more.
  kill(next,'vicuna');assert.equal(next.checkpointId,'dock-sisters-down-2');
  const last=state(next,['koala']);tick(next,30);
  const again=resume(two,shotDown(next),make);
  assert.deepEqual([get(again.next,'alpaca').hp,get(again.next,'vicuna').hp],[0,0]);
  assert.deepEqual(state(again.next,['koala']),last);
  refilled(again.next);
  assert.equal(get(again.next,'koala').spec.speed,two.enemies.koala.speed*1.30);
  again.watch(8);
  for(const key of ['06','07','08','13','14'])assert.ok(!again.offers.includes('raven-s02-t'+key),key);
  note(2,{anchor:'dock-sisters-down-2',down:['alpaca','vicuna'],kept:last,refilled:true,holdFire:again.fire.length,repeatedCalls:0});
  kill(again.next,'koala');tick(again.next);assert.ok(again.next.combatComplete);
});

test('chapter 4: the first of Midjourney and SD down is a checkpoint in either order',()=>{
  for(const [first,other] of [['sd','midjourney'],['midjourney','sd']]){
    const r=duo(),make=record=>observatoryRun(false,freshProfile(),record);
    wound(r,other,1200);tick(r,60*3);
    kill(r,first);assert.equal(r.checkpointId,'observatory-duo-down-1');
    const at=state(r,[other]);wound(r,other,900);tick(r,20);
    const {next,offers,fire,projectiles,intros,watch}=resume(four,shotDown(r),make);
    assert.equal(get(next,first).hp,0);assert.deepEqual(state(next,[other]),at);
    refilled(next);assert.deepEqual([fire,projectiles,intros],[[],0,[]]);
    watch(8);
    for(const key of ['04','05',first==='sd'?'06':'07'])assert.ok(!offers.includes('raven-s04-t'+key),key+' '+offers);
    note(4,{anchor:'observatory-duo-down-1',down:[first],kept:at,refilled:true,holdFire:fire.length,repeatedCalls:0,intros:intros.length});
  }
});

test('chapter 6: Mistral down or the shield broken is a checkpoint; the restart keeps the other examiner as she stood',()=>{
  const make=record=>{
    const p=Object.assign(freshProfile(),{clearedStages:[1,2,3,4,5]});
    Object.assign(p.assembly,{ra:'cp-01',la:'jb-06',rs:'grn-04',legs:'kv-01',core:'cr-04',generator:'ctx-64k',fcs:'att-l1'});
    return new ContractSortie(six,outfit(p),record);
  };
  {
    const r=examiners();wound(r,'hyperclova',2000);tick(r,30);
    kill(r,'mistral');assert.equal(r.checkpointId,'border-examiners-down-1');
    const at=state(r,['hyperclova']);tick(r,20);
    const {next,fire,projectiles,offers,watch}=resume(six,shotDown(r),make);
    assert.equal(get(next,'mistral').hp,0);assert.deepEqual(state(next,['hyperclova']),at);
    refilled(next);assert.deepEqual([fire,projectiles],[[],0]);
    watch(6);for(const key of ['04','05','06','07','08'])assert.ok(!offers.includes('raven-s06-t'+key),key);
    note(6,{anchor:'border-examiners-down-1',down:['mistral'],kept:at,refilled:true,holdFire:fire.length,repeatedCalls:0});
  }
  {
    const r=examiners(),h=get(r,'hyperclova');
    damage(r,'hyperclova',h.hp-six.enemies.hyperclova.retreatAP+1);tick(r);
    assert.ok(get(r,'hyperclova').shieldBroken);assert.equal(r.checkpointId,'border-examiners-down-1');
    const at=state(r,['mistral']);tick(r,20);
    const {next}=resume(six,shotDown(r),make);
    assert.ok(get(next,'hyperclova').shieldBroken&&get(next,'hyperclova').untargetable);
    assert.deepEqual(state(next,['mistral']),at);refilled(next);
    note(6,{anchor:'border-examiners-down-1',down:['hyperclova (shield)'],kept:at,refilled:true});
  }
});

test('chapter 1: the first spillway bulwark down is a checkpoint; the other keeps its AP',async()=>{
  const {stage,launch:launch1,place:put,tick:step,damage:hit,scan}=await import('./stage01-fixture.mjs');
  const r=launch1(),[,,spillway]=stage.waves,make=record=>new ContractSortie(stage,outfit(freshProfile()),record);
  for(const w of stage.waves.slice(0,2)){put(r,w.site);step(r);for(const id of w.targets)hit(r,id);scan(r,w);}
  put(r,spillway.site);step(r);
  hit(r,'drain-bank');hit(r,'drain-scout');hit(r,'wall-east',3000,0);
  hit(r,'condensate-screen');
  assert.equal(r.checkpointId,'spillway-wall-down-1');
  const at=state(r,['wall-east']);hit(r,'wall-east',1500,0);step(r,20);
  const {next,fire,projectiles}=resume(stage,shotDown(r),make);
  assert.equal(get(next,'condensate-screen').hp,0);assert.deepEqual(state(next,['wall-east']),at);
  refilled(next);assert.deepEqual([fire,projectiles],[[],0]);
  note(1,{anchor:'spillway-wall-down-1',down:['condensate-screen'],kept:at,refilled:true,holdFire:fire.length});
});

test('saves written before the boss-down checkpoints still load',()=>{
  for(const [stage,make,id] of [[two,sisters,'dock-sisters-supply'],[four,duo,'observatory-duo-supply'],[six,examiners,'border-examiners-supply']]){
    const r=make(),record=checkpointRecord(r);
    // Rewrite a current record as the shipped release would have written it at the boss supply anchor.
    const old={...record,signature:shipped[stage.episode],anchor:{...record.anchor,id}};
    assert.ok(stage.compatibleCheckpointLayouts.includes(shipped[stage.episode]),stage.id);
    assert.ok(validCheckpoint(old,stage),stage.id);
    note(stage.episode,{oldSave:shipped[stage.episode],loads:true});
  }
});
