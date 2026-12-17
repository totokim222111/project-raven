import assert from 'node:assert/strict';
import test from 'node:test';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {archiveRules,stage7} from '../dist/src/raven/stage07.mjs';
import {stage8} from '../dist/src/raven/stage08.mjs';
import {turretTestFromQuery,turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import {hullDesigns} from '../dist/src/content/campaign/hulls.mjs';
import {frames} from '../dist/src/content/frames.mjs';
import {emplacements} from '../dist/src/content/emplacements.mjs';
import {center} from '../dist/src/engine/space.mjs';

const start=stage=>new ContractSortie(stage,outfit(freshProfile()));

test('the range is developer-only, filters each kind, and includes the requested demonstration data',()=>{
  const query=(s)=>new URLSearchParams(s);
  assert.equal(turretTestFromQuery(query('stage=turret-range&stageTest=1')),null);
  assert.equal(turretTestFromQuery(query('stage=turret-range&dev=1')),null);
  const s=turretTestFromQuery(query('stage=turret-range&dev=1&stageTest=1&turrets=ef,EM&extras=1'));
  assert.deepEqual([...new Set(s.waves[0].units.map(u=>u.type))],['EF','EM']);
  assert.deepEqual(s.emplacementGroups['range-salvo'].order,['A','B']);
  assert.ok(s.checkpoints.length&&s.services.length&&s.emplacementRestZones.length);
  assert.ok(s.waves[0].units.some(u=>u.emplacement.cover));
  const r=start(s);
  assert.equal(r.units.length,7);
  assert.equal(r.units.find(u=>u.id==='covered').emplacement.coverOpen,0);
  assert.equal(r.units.find(u=>u.id==='covered').bounty,0);
  assert.deepEqual([...new Set(turretTestStage().waves[0].units.map(u=>u.type))],Object.keys(emplacements));
});

test('an emplacement scan populates the existing scan chip data',()=>{
  const r=start(turretTestStage(['EG']));
  assert.equal(r.bossScanReady,true);
  assert.equal(r.scanBosses(),true);
  const [row]=r.bossScan.rows,[state]=r.emplacements;
  assert.deepEqual(row,{id:state.id,name:emplacements.EG.name,
    emplacement:{kind:'EG',yawRange:state.yawRange,pitchRange:state.pitchRange}});
  assert.ok(r.bossScan.until>r.time);
});

test('archive escape sniper uses the shared queue and keeps its chapter timing and attack',()=>{
  const r=start(stage7);
  const z=1080-1500;
  r.stage.blocks=[];r.stage.overhangs=[];
  Object.assign(r.actor,{x:0,y:-28,z});
  r.spawnFlight({id:'probe',units:[{id:archiveRules.bossId,type:'claude',x:0,z:z+90,altitude:-30}]});
  const boss=r.units.find(u=>u.id===archiveRules.bossId);
  Object.assign(r.archive,{escapeAt:0,nextSniper:3});
  r.time=3;r.stage.mission.update(r,1/60);
  const [first]=r.announcedShots;
  assert.equal(r.shotAnnouncements.get('archive-sniper'),r.archive.sniper);
  assert.equal(first.kind,'sniperFast');
  assert.equal(first.damage,archiveRules.sniperDamage);
  assert.ok(Math.abs(first.remaining-1.18)<1e-8);
  assert.ok(Math.abs(r.archive.sniper.lockAt-first.start-.49)<1e-8);
  assert.deepEqual(first.origin,center(boss));
  const snapshot=r.archive.sniper;
  Object.assign(r.archive,{sniper:null});
  assert.deepEqual(r.announcedShots,[]);
  Object.assign(r.archive,{sniper:snapshot});
  assert.deepEqual(r.announcedShots,[first]);
  r.time=3.48;r.stage.mission.update(r,1/60);
  assert.equal(r.announcedShots[0].locked,false);
  r.time=3.50;r.stage.mission.update(r,1/60);
  assert.equal(r.announcedShots[0].locked,true);
  assert.equal(r.announcedShots[0].blink,true);
  assert.equal(r.events.filter(e=>e.type==='aimWarning'&&e.phase==='lock').length,1);
  r.time=4.18;r.stage.mission.update(r,1/60);
  assert.equal(r.events.filter(e=>e.type==='archiveSniper').length,1);
  assert.equal(r.archive.sniper,null);
  assert.deepEqual(r.announcedShots,[]);
  assert.equal(r.archive.nextSniper,4.18+5.4);
});

test('chapters 7 and 8 keep the turret model id and now draw with the turret part rigs (TURRET-VISUAL)',async()=>{
  const models=[stage7.enemies.guardTurret.model,stage8.enemies.coolant.model];
  assert.deepEqual(models,['turret','turret']);
  assert.equal(hullDesigns.turret,undefined);
  assert.equal(frames.turret,undefined);
  const inert=()=>new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:key==='then'?undefined:inert(),
    apply:()=>inert(),construct:()=>inert(),set:()=>true});
  globalThis.document??=inert();globalThis.window??=globalThis;globalThis.Image??=class{};
  const fetch=globalThis.fetch,warn=console.warn;
  globalThis.fetch=async()=>({ok:false,status:404});console.warn=()=>{};
  let makeRig;
  try{({makeRig}=await import('../dist/src/render/rigs.mjs'));}
  finally{globalThis.fetch=fetch;console.warn=warn;}
  const rig=makeRig(models[0]);
  assert.equal(rig.rotors.length,0);
  assert.equal(makeRig('drone').rotors.length,2);
  assert.equal(rig.legs.length,0);
  // The 'turret' hull id is now a TA part rig; the chapter specs pick their species by render hint.
  assert.equal(rig.turret.species,'TA');
  const {turretLook}=await import('../dist/src/render/turret-models.mjs');
  assert.equal(turretLook(stage7.enemies.guardTurret,'guardTurret').species,'TC');
  assert.equal(turretLook(stage8.enemies.coolant,'coolant').species,'TB');
});
