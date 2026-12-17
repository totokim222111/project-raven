// ACT2-FINAL · F-53 (checkpoints at most 240 s apart): the long single-boss fights of chapters 10 and 11 leave a
// checkpoint as the boss enters phase 2 and phase 3 (and, in chapter 10, once C-01 falls before the wreck scan).
// A restart there refills the pilot inside the arena, keeps the boss as it was at that moment and wins with inputs only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stage10} from '../dist/src/raven/stage10.mjs';
import {stage11} from '../dist/src/raven/stage11.mjs';
import {c01Id} from '../dist/src/raven/plaza-combat.mjs';
import {plaza} from '../dist/src/raven/plaza-layout.mjs';
import {gpiId} from '../dist/src/raven/apex-combat.mjs';
import {dome,domeRange,hatchLeaves} from '../dist/src/raven/apex-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord,checkpointSignature,validCheckpoint} from '../dist/src/engine/checkpoints.mjs';
import {plazaPilot} from './plaza-pilot.mjs';
import {apexPilot} from './apex-pilot.mjs';

const dt=1/60;
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const launch=(stage,assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly);return new ContractSortie(stage,outfit(p),record);};
const unit=(r,id)=>r.units.find(u=>u.id===id);

// Fly the chapter with its test pilot until `anchor` is the live checkpoint; return the saved record and the boss then.
function reach(stage,kit,pilot,anchor,boss){
  const r=launch(stage,kit),state={fast:false,shortest:false,live:true};
  for(let n=0;n<60*900&&r.status==='active';n++){
    r.step(pilot(r,state),dt);
    if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;// test setup: reach the anchor without a loss
    if(r.checkpointId===anchor){const u=unit(r,boss);return {r,record:checkpointRecord(r),boss:{hp:u.hp,maxHp:u.maxHp}};}
  }
  assert.fail(anchor+' never captured ('+r.status+' at '+r.time.toFixed(1)+')');
}
function finish(r,pilot,limit=600){
  const state={fast:false,shortest:false,live:true};
  for(let n=0;n<60*limit&&r.status==='active';n++)r.step(pilot(r,state),dt);
  return r;
}
function refilled(r){
  assert.equal(r.actor.hp,r.actor.maxHp);assert.equal(r.actor.en,r.actor.maxEn);
  assert.equal(r.actor.repair,r.frame.repairKits);
  for(const [i,m] of r.mounts.entries()){const w=r.frame.weapons[i];if(w.capacity!=null)assert.equal(m.remaining,w.capacity,'slot '+i+' full');}
}

test('chapters 10 and 11 list the step anchors after the supply and keep earlier saves valid',()=>{
  assert.deepEqual(stage10.checkpoints.map(p=>p.id),['plaza-b-checkpoint','plaza-c01-supply','plaza-c01-phase2','plaza-c01-phase3','plaza-c01-down']);
  assert.deepEqual(stage11.checkpoints.map(p=>p.id),['apex-shaft-checkpoint','apex-gpi-supply','apex-gpi-phase2','apex-gpi-phase3']);
  for(const [stage,ring] of [[stage10,p=>Math.hypot(p.x-plaza.x,p.z-plaza.z)<plaza.duel],[stage11,p=>domeRange(p)<138&&p.height===dome.floor]])
    for(const p of stage.checkpoints.filter(p=>p.bossStep)){assert.ok(p.refill&&ring(p),p.id+' resumes inside the arena');}
  // A save written on the release layout (supply anchors only) still loads.
  for(const stage of [stage10,stage11]){
    const before={...stage,checkpoints:stage.checkpoints.filter(p=>!p.bossStep)};
    assert.ok(stage.compatibleCheckpointLayouts.includes(checkpointSignature(before)));
    assert.notEqual(checkpointSignature(before),checkpointSignature(stage));
  }
});

test('chapter 10: a restart at phase 3 keeps C-01 as it was, refills the pilot at the plaza entry and wins',()=>{
  const kit=kits.campaign['10'],{record,boss}=reach(stage10,kit,plazaPilot,'plaza-c01-phase3',c01Id);
  assert.ok(validCheckpoint(record,stage10));
  const again=launch(stage10,kit,record),u=unit(again,c01Id);
  refilled(again);
  assert.deepEqual([u.hp,u.maxHp,u.raidPhase],[boss.hp,boss.maxHp,3]);
  assert.ok(again.plaza.duelAt!=null&&again.plaza.phase2At!=null&&again.plaza.phase3At!=null,'raid clock carried');
  assert.ok(again.zones.has('plaza-duel')&&again.wing.joined,'the raid and the allies stay on');
  assert.ok(again.plaza.radioDone>=8,'T-08 already heard');
  assert.ok(Math.hypot(again.actor.x-plaza.x,again.actor.z-plaza.z)<plaza.duel,'inside the duel ring');
  // Two seconds of quiet after the restart: C-01 holds its fire.
  const shots=again.projectiles.length;for(let i=0;i<60;i++)again.step(idleInput(),dt);
  assert.equal(again.projectiles.filter(p=>p.owner!=='player').length,shots);
  finish(again,plazaPilot);
  assert.equal(again.status,'won',String(again.time));
});

test('chapter 10: a restart after C-01 falls goes straight to the wreck scan and wins',()=>{
  const kit=kits.campaign['10'],{record}=reach(stage10,kit,plazaPilot,'plaza-c01-down',c01Id);
  const again=launch(stage10,kit,record);
  refilled(again);
  assert.equal(unit(again,c01Id).hp,0);assert.ok(again.zones.has('plaza-c01-down')&&again.plaza.wreck,'wreck kept');
  assert.ok(again.plaza.radioDone>=9,'T-09 already heard: the scan opens');
  finish(again,plazaPilot,200);
  assert.equal(again.status,'won',String(again.time));
});

test('chapter 11: a restart at phase 2 keeps Gpi and her panels, shuts the hatch under the pilot and wins',()=>{
  const kit=kits.campaign['11'],{record,boss}=reach(stage11,kit,apexPilot,'apex-gpi-phase2',gpiId);
  assert.ok(validCheckpoint(record,stage11));
  const again=launch(stage11,kit,record),u=unit(again,gpiId);
  refilled(again);
  assert.deepEqual([u.hp,u.maxHp,u.bossPhase],[boss.hp,boss.maxHp,2]);
  assert.ok(again.apex.duelAt!=null&&again.apex.phase2At!=null,'duel clock carried');
  assert.ok(again.apex.leaves?.length===hatchLeaves.length&&again.stage.blocks.some(b=>b===again.apex.leaves[0]),'hatch shut');
  assert.ok(again.panelSystems,'panel state carried');
  finish(again,apexPilot);
  assert.equal(again.status,'won',String(again.time));
});
