// TURRET-VISUAL: the emplacement family TA/TB/TC drawn from the contract (run.emplacements), the AC6-style aim
// warnings (announced shots, impact rings, sniper line), the H3 warning cues, smoke trails, the scan chip, the
// hangar 「포대 시험장」 rows and the night cloud rim. All against the release build (dist).
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from 'three';
import edition from '../dist/src/campaign-edition.mjs';
import {freshProfile,saveKey} from '../dist/src/raven/profile.mjs';
import {Hangar} from '../dist/src/raven/hangar.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {turretRangeChecks,turretRangeRow,turretRangeStage,turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import {launchBriefing} from '../dist/src/raven/hangar-launch.mjs';
import {emplacements} from '../dist/src/content/emplacements.mjs';
import {advanceEmplacements} from '../dist/src/engine/emplacement-control.mjs';
import {emplacementLooks,makeTurretRig,parseTurretGLB,poseTurret,turretFiles,turretLods,turretLook,turretModelId,
  useTurretKit} from '../dist/src/render/turret-models.mjs';
import {impactInner,sniperLineEnd,sniperLineStyle} from '../dist/src/render/turret-warnings.mjs';
import {announcedWarnings,shotLight,shotPower,threatDisplay} from '../dist/src/engine/threats.mjs';
import {apparentScale,trailStyle} from '../dist/src/render/ordnance.mjs';
import {smokeAlpha,smokeWidth} from '../dist/src/render/smoke-ribbons.mjs';
import {bossTraitChips,emplacementArc} from '../dist/src/ui/forward-aux.mjs';
import {warningClips} from '../dist/src/engine/audio.mjs';
import {skyPresets} from '../dist/src/raven/launch-sky.mjs';
import {stages} from '../dist/src/raven/missions.mjs';

const dist=new URL('../dist/',import.meta.url),manifest=JSON.parse(await readFile(new URL('../art-source/turrets/manifest.json',import.meta.url),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function kit(){
  const out={};
  for(const species of ['TA','TB','TC']){
    const entry={species,materials:{live:new T.MeshStandardMaterial({name:'live'}),wreck:new T.MeshStandardMaterial({name:'wreck'})},parts:{base:[],yaw:[],pitch:[]}};
    for(const part of ['base','yaw','pitch'])for(const lod of turretLods[species]){
      const bytes=await readFile(new URL(`assets/models/turrets/${species}_${part}_LOD${lod}.glb`,dist));
      entry.parts[part][lod]=parseTurretGLB(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
    }
    out[species]=entry;
  }
  return out;
}
const turretKit=await kit();useTurretKit(turretKit);

test('the release ships the turret parts unchanged: LOD0-1 for TA/TB, LOD0-2 for TC, one atlas pair per species',async()=>{
  const names=(await readdir(new URL('assets/models/turrets/',dist))).sort();
  assert.deepEqual(names,turretFiles().sort());
  assert.equal(names.length,27);
  for(const name of names){
    const bytes=await readFile(new URL('assets/models/turrets/'+name,dist));
    const known=manifest.parts[name]?.sha256??Object.values(manifest.species).flatMap(s=>Object.values(s.atlas)).find(a=>a?.file?.endsWith(name))?.sha256;
    assert.equal(sha(bytes),known,name);
  }
  const files=[];
  async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=new URL(e.name+(e.isDirectory()?'/':''),dir);if(e.isDirectory())await walk(p);else files.push(p);}}
  await walk(dist);
  assert.ok(files.length<=2000,'release '+files.length+' files'); // COMMON-0 P-01 guard
});

test('each emplacement kind has its model: guns and fuse rounds TA, missiles and mortars TB, laser and sniper TC',()=>{
  const table=Object.fromEntries(Object.keys(emplacements).map(kind=>[kind,turretLook(emplacements[kind],kind).species]));
  assert.deepEqual(table,{EG:'TA',EF:'TA',ES:'TB',EM:'TB',EL:'TC',ER:'TC'});
  for(const kind of Object.keys(emplacements))assert.equal(table[kind],emplacements[kind].model,kind);
  // Laser and sniper share TC and read apart by lens and muzzle light.
  assert.notEqual(emplacementLooks.EL.lens,emplacementLooks.ER.lens);
  assert.notEqual(emplacementLooks.EL.muzzle,emplacementLooks.ER.muzzle);
  assert.equal(turretModelId(emplacements.EM,'EM'),'turret:TB');
  // Chapter 2 crane, chapter 5 train sockets, chapter 7 and 8 turret hulls use the same family (render hints).
  const spec=(n,type)=>stages.find(s=>s.episode===n).enemies[type];
  assert.deepEqual([spec(2,'turret'),spec(5,'turret'),spec(7,'guardTurret'),spec(8,'coolant')].map((s,i)=>turretLook(s,['turret','turret','guardTurret','coolant'][i]).species),
    ['TA','TA','TC','TB']);
  assert.equal(turretLook({model:'drone'},'drone'),null);
});

test('a turret rig carries every part at its authored LOD with the GLB empties (muzzles, lamps, mounts)',()=>{
  for(const [species,muzzles] of [['TA',2],['TB',6],['TC',1]]){
    const rig=makeTurretRig({species,scale:1});
    assert.equal(rig.turret.lods.length,turretLods[species].length,species);
    assert.equal(rig.turret.muzzles.length,muzzles,species);
    assert.equal(rig.turret.lamps.length,2);
    const tris=rig.turret.lods.map(level=>level.reduce((n,m)=>n+(m.geometry.index?m.geometry.index.count:m.geometry.attributes.position.count)/3,0));
    for(const [i,lod] of turretLods[species].entries())assert.equal(tris[i],manifest.species[species].trianglesPerLod[lod],species+' LOD'+lod);
    assert.deepEqual(rig.turret.yaw.position.toArray(),manifest.species[species].mounts_glTF.yawOnBase.map(v=>Math.fround(v)));
    assert.equal(rig.legs.length+rig.arms.length+rig.exhaustPorts.length,0);
  }
});

test('the contract row drives yaw, pitch, cover, LOD, lamps and the scorched wreck',()=>{
  const rig=makeTurretRig({species:'TC',scale:1,muzzle:0xfff1dc,lens:0xffe2c4});
  const body={x:10,y:0,z:-5,hp:1100};
  const row={baseYaw:.4,yaw:.9,pitch:.3,coverOpen:1,awake:false,aiming:false,destroyed:false,lodHint:{max:2,distances:[160,420]}};
  for(let i=0;i<60;i++)poseTurret(rig,body,i/60,1/60,row,null);
  assert.ok(Math.abs(rig.root.rotation.y+.4)<1e-9);
  assert.ok(Math.abs(rig.turret.yaw.rotation.y+.5)<1e-9);
  assert.ok(Math.abs(rig.turret.pitch.rotation.x-.3)<1e-3);
  assert.equal(rig.turret.lamp,null,'dormant: lamps off');
  poseTurret(rig,body,1,1/60,{...row,awake:true},null);
  assert.equal(rig.turret.lamp.color,0xffa63a,'awake: amber');
  assert.equal(rig.turret.lamp.danger,false);
  const shot={kind:'sniperFast',start:.5,remaining:.4,locked:true,blink:true,grade:'critical'};
  poseTurret(rig,body,1,1/60,{...row,awake:true,aiming:true},shot);
  assert.equal(rig.turret.lamp.color,0xff3b30,'a telegraphed shot: red');
  assert.equal(rig.turret.lamp.power,1);
  poseTurret(rig,body,1,1/60,{...row,awake:true,aiming:true},{...shot,blink:false});
  assert.ok(rig.turret.lamp.power<.2,'6 Hz off phase');
  assert.ok(rig.turret.charge,'sniper scope glint');
  poseTurret(rig,body,1,1/60,{...row,awake:true,coverOpen:0},null);
  assert.ok(rig.turret.yaw.position.y<rig.turret.mountY-1,'cover closed: the housing sinks into the ring');
  assert.equal(rig.turret.lamp,null);
  rig.turretDistance=200;poseTurret(rig,body,1,1/60,row,null);assert.equal(rig.turret.lod,1);
  rig.turretDistance=500;poseTurret(rig,body,1,1/60,row,null);assert.equal(rig.turret.lod,2);
  rig.turretDistance=500;poseTurret(rig,body,1,1/60,{...row,lodHint:{max:1,distances:[160]}},null);assert.equal(rig.turret.lod,1,'max LOD from the hint');
  poseTurret(rig,{...body,hp:0},2,1/60,{...row,destroyed:true},null);
  assert.equal(rig.turret.wrecked,true);
  assert.ok(rig.turret.lods.flat().every(m=>m.material===rig.turret.wreck));
  assert.equal(rig.turret.lamp,null);
});

test('the laser charge light swells through the EL wind-up',()=>{
  const rig=makeTurretRig({species:'TC',scale:1,muzzle:0x86f3ff,lens:0x7fe9ff});
  const row={baseYaw:0,yaw:0,pitch:0,coverOpen:1,awake:true,aiming:true,destroyed:false,lodHint:{max:1,distances:[160]}};
  const sizes=[.1,.5,.9].map(t=>{poseTurret(rig,{x:0,y:0,z:0,hp:1},t,1/60,row,{kind:'laser',start:0,remaining:1-t,locked:t>.65,blink:true,grade:'light'});return rig.turret.charge.size;});
  assert.ok(sizes[0]<sizes[1]&&sizes[1]<sizes[2],sizes.join());
});

function rangeRun(kinds,unit){
  const stage=turretTestStage(kinds);
  if(unit)stage.waves[0].units=[unit];
  const run=new ContractSortie(stage,outfit(freshProfile()));
  run.view.yaw=run.actor.yaw=0;run.view.pitch=0;
  return run;
}
test('announced shots become AC6 aim warnings: on-glass double chevrons, off-glass side or rear arrows and canopy zones',()=>{
  // An ER fast round from straight behind: the frame faces -Z, the ER sits at +Z facing it.
  const run=rangeRun(['ER'],{type:'ER',id:'proof',x:0,z:Math.round((emplacements.ER.minRange+emplacements.ER.range)/2),altitude:0,emplacement:{yaw:0}});
  for(let i=1;i<=50;i++){run.time=i/60;advanceEmplacements(run,1/60);}
  assert.equal(run.announcedShots.length,1);
  const [warning]=announcedWarnings(run);
  assert.equal(warning.rear,true);assert.equal(warning.onScreen,false);assert.equal(warning.grade,'critical');
  run.threats={arrows:[],locks:[]};run.status='active';
  const display=threatDisplay(run,'all',()=>false);
  assert.equal(display.shots.length,1);
  assert.ok(display.shotLamps.has('rear'),'canopy rear zone');
  assert.ok(display.shotEdges.has('bottom'),'flat bottom edge');
  // The same shot on the glass draws the bore double chevron and lights no zone.
  const ahead=threatDisplay(run,'all',()=>true);
  assert.equal(ahead.shots[0].onScreen,false,'a rear source is never on the glass');
  // Grade sets only strength; the 6 Hz off phase keeps a faint trace.
  assert.deepEqual(['light','heavy','critical'].map(shotPower),[.62,.82,1]);
  assert.ok(shotLight({power:1,blink:false})<shotLight({power:1,blink:true}));
});

test('the ER fast round draws a thin aiming laser that thickens once locked and stops short of the pilot',()=>{
  const line={start:{x:0,y:2,z:-200},end:{x:0,y:2,z:20},locked:false};
  const end=sniperLineEnd(line,{x:0,y:2,z:0});
  assert.ok(Math.abs(end.z+6)<1e-9,'6 m short of the pilot');
  const thin=sniperLineStyle(line,true),thick=sniperLineStyle({...line,locked:true},true),off=sniperLineStyle({...line,locked:true},false);
  assert.ok(thick.width>thin.width*3);assert.ok(off.strength<thick.strength*.3,'blinks once locked');
  assert.equal(impactInner(9,1,2),4.5);assert.equal(impactInner(9,0,2),0);assert.equal(impactInner(9,2,2),9);
});

test('mortar impacts expose a ground ring with a radius and an air-burst sphere from the contract',()=>{
  const run=rangeRun(['EM'],{type:'EM',id:'proof',x:0,z:-Math.round((emplacements.EM.minRange+emplacements.EM.range)/2),altitude:0,emplacement:{yaw:Math.PI}});
  let impacts=[];
  for(let i=1;i<=900&&!impacts.length;i++){run.time=i/60;advanceEmplacements(run,1/60);run.stepProjectiles?.(1/60);impacts=run.emplacementImpacts;}
  assert.ok(impacts.length,'an EM round in flight');
  assert.ok(impacts[0].radius>0&&impacts[0].ground&&impacts[0].remaining>0);
});

test('turret rounds and player missiles leave smoke; the boss and plasma rounds keep their wakes',()=>{
  const hinted={owner:'enemy',weapon:{emplacementRound:true,trail:'smoke',tracer:true,minAngularDegrees:.25}};
  assert.equal(trailStyle(hinted),'smoke');
  assert.equal(trailStyle({owner:'player',style:'missile',weapon:{family:'missile',lockTime:.4}}),'smoke');
  assert.equal(trailStyle({owner:'player',style:'funnel',weapon:{family:'missile'}}),'plasma');
  assert.equal(trailStyle({owner:'enemy',style:'missile',weapon:{family:'missile'}}),'plasma');
  assert.equal(apparentScale(1.6,100,.25),1);
  assert.ok(Math.abs(apparentScale(1.6,800,.25)*1.6-2*800*Math.tan(.125*Math.PI/180))<1e-9,'0.25° floor far away');
  assert.ok(smokeWidth(1)>smokeWidth(0)*4,'the ribbon spreads with age');
  assert.equal(smokeAlpha(1),0);assert.ok(smokeAlpha(.1)>smokeAlpha(.8));
});

test('the scan chip names the emplacement and its traverse and elevation from the contract',()=>{
  const row={id:'range-ES',name:'미사일 포대',emplacement:{kind:'ES',yawRange:[-Math.PI,Math.PI],pitchRange:[-5*Math.PI/180,60*Math.PI/180]}};
  assert.equal(emplacementArc(row.emplacement),'선회 360° · 부앙 -5~60°');
  assert.deepEqual(bossTraitChips(row).map(c=>c[1]),['선회 360° · 부앙 -5~60°']);
  assert.equal(emplacementArc({yawRange:[-75*Math.PI/180,75*Math.PI/180],pitchRange:[-5*Math.PI/180,60*Math.PI/180]}),'선회 ±75° · 부앙 -5~60°');
  // TURRET-PLACE: the headset keeps the traverse only; a converted fixed enemy with no limits reads "사각 없음".
  assert.equal(emplacementArc({yawRange:[-75*Math.PI/180,75*Math.PI/180],pitchRange:[-5*Math.PI/180,60*Math.PI/180]},true),'선회 ±75°');
  assert.deepEqual(bossTraitChips(row,true).map(c=>c[1]),['선회 360°']);
  assert.equal(emplacementArc({yawRange:[-Math.PI,Math.PI],pitchRange:[-Math.PI/2,Math.PI/2]}),'사각 없음');
  assert.equal(emplacementArc({yawRange:[-Math.PI,Math.PI],pitchRange:[-Math.PI/2,Math.PI/2]},true),'사각 없음');
});

test('an optional emplacement reward pops in the credit HUD as +N CR with the turret name',()=>{
  const stage=stages.find(s=>s.episode===2);
  const run=new ContractSortie(stage,outfit(freshProfile()));
  assert.ok(run.credit,'chapter 2 has the credit feed');
  run.units.push({id:'proof-turret',hp:0,spec:{name:'기관포 포대'}});
  run.emit('emplacementBonus',{id:'proof-turret',kind:'EG',reward:5000,pos:{x:0,y:0,z:0}});
  assert.equal(run.credit.bonusPop.amount,5000);assert.equal(run.credit.bonusPop.name,'기관포 포대');
});

test('the hangar lists one 「포대 시험장」 row under training; its card cycles all six kinds, then each kind',()=>{
  const p=freshProfile();p.clearedStages=[1];
  const h=new Hangar(()=>p,index=>index===1,()=>true,()=>true,()=>true);
  h.unified=true;
  const state=h.restoreTab('operations');state.act='training';state.page=0;
  const rows=h.card().console.list.lines.filter(r=>r.turretRange);
  assert.deepEqual(rows.map(r=>[r.action,r.label,r.turretRange]),[['turret-range','포대 시험장','all']]);
  assert.equal(turretRangeRow('ER').value,'고속탄 · 중탄 · 200~1200 m');
  state.row=h.card().console.list.lines.findIndex(r=>r.turretRange);
  let card=h.card();
  assert.equal(card.turretRange,'all');assert.equal(card.kicker,'포대 시험장');
  assert.deepEqual(card.trainingChecks,turretRangeChecks('all'));
  assert.deepEqual(card.buttons.map(b=>b.action),['turret-kind','adjust','confirm']);
  let time=0;const env={xr:false,now:()=>time+=.5,reduced:()=>false,busy:()=>false,cue(){},draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
  const seen=[];
  for(let i=0;i<7;i++){h.submit({action:'turret-kind'},env);card=h.card();seen.push(card.turretRange);}
  assert.deepEqual(seen,['EG','EF','ES','EM','EL','ER','all']);
  for(let i=0;i<4;i++)h.submit({action:'turret-kind'},env);
  card=h.card();assert.equal(card.turretRange,'EM');
  assert.deepEqual(card.trainingChecks,turretRangeChecks('EM'));
  assert.equal(h.card().console.list.lines.find(r=>r.turretRange).value,'EM 유탄 포대');
  assert.equal(card.buttons.find(b=>b.action==='confirm').disabled,false);
  // Locked before chapter 1 like the training subjects.
  const fresh=new Hangar(()=>freshProfile(),()=>false,()=>true,()=>true,()=>true);fresh.unified=true;
  const s2=fresh.restoreTab('operations');s2.act='training';
  assert.ok(fresh.card().console.list.lines.filter(r=>r.turretRange).every(r=>r.disabled));
  // Returning from the range lands back on the row with the same kind.
  h.begin(true,'turret-range/EL');
  assert.equal(h.card().turretRange,'EL');
  // The stage is the existing range data with only the chosen kinds (ER: fast and heavy rounds).
  assert.deepEqual(turretRangeStage('ER').waves[0].units.map(u=>u.type),['ER','ER']);
  assert.equal(turretRangeStage('all').waves[0].units.length,7);
  assert.equal(turretRangeStage('all').checkpoints.length,0);
  assert.equal(launchBriefing(turretRangeStage('EG')).objective,'포대 EG');
});

test('the edition enters the range from the hangar row and reports it without pay',()=>{
  const db=new Map(),store={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,String(v)),removeItem:k=>db.delete(k)};
  const p=freshProfile();p.clearedStages=[1];db.set(saveKey,JSON.stringify(p));
  let selected=null;
  const app=edition.open(store,false,stage=>{selected=stage;});
  assert.equal(app.hangar.chooseTurretRange('EF'),true);
  const stage=typeof selected==='number'?null:selected;
  assert.ok(stage?.emplacementTest,'selected the range stage');
  assert.deepEqual(stage.waves[0].units.map(u=>u.type),['EF']);
  assert.equal(app.hangar.chooseTurretRange('XX'),false);
  const card=app.loadingCard('sortie',stage);
  assert.match(card.caption,/포대 시험장/);
  const run=app.sortie(stage);
  const report={summary:[],details:[],steps:[]};app.report(report,run);
  assert.equal(report.trainingId,'turret-range/EF');assert.equal(report.summary.at(-1).value,'0 CR');
});

test('the five cockpit warning cues are H3 clips in their own atlas; the synthetic patches stay only as fallback',async()=>{
  assert.deepEqual(Object.keys(warningClips).sort(),['counterAim','fuseWarning','laserCharge','threatLock','warning']);
  const index=JSON.parse(await readFile(new URL('assets/audio/h3-warning.json',dist),'utf8'));
  for(const id of Object.values(warningClips)){
    const clip=index.clips[id];assert.ok(clip&&clip.duration>.05&&clip.duration<.8,id);
  }
  assert.ok((await readFile(new URL('assets/audio/h3-warning.mp3',dist))).length>10000);
});

test('the night launch clouds get a faint moonlit rim; dawn, day and dusk stay rim-free',()=>{
  assert.ok(skyPresets.night.rim>0&&skyPresets.night.rim<.4,'faint, not a bright grey-white edge');
  for(const key of ['dawn','day','dusk'])assert.equal(skyPresets[key].rim,undefined,key);
  assert.equal(skyPresets.night.soft,1,'the soft night edges are kept');
});
