import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile,saveKey,arenaAvailable,arenaPurse,settle,loadProfile,purchase,equip,observatoryReport} from '../dist/src/raven/profile.mjs';
import {catalog,fourthShop,frameStats} from '../dist/src/raven/parts.mjs';
import {arenaRoster,contracts} from '../dist/src/raven/script.mjs';
import {archiveList} from '../dist/src/raven/bench.mjs';
import {partList,partSlots} from '../dist/src/raven/parts-bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {freshLock} from '../dist/src/engine/armament.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,terrainHeight,wallEntry} from '../dist/src/engine/space.mjs';
import {checkpointRecord,validCheckpoint} from '../dist/src/engine/checkpoints.mjs';
import {returnInput,tick,place,damage} from './stage01-fixture.mjs';
import {observatory,observatoryRun,duo} from './observatory-fixture.mjs';
import {observatoryPilot} from './observatory-pilot.mjs';
import {retryAfterLoss} from './checkpoint-retry.mjs';
import {observatoryArena} from '../dist/src/raven/stage04.mjs';

const dt=1/60;
const [a,b,c,d]=observatory.waves;
const get=(r,id)=>r.units.find(u=>u.id===id);
const count=(w,type)=>w.units.filter(u=>u.type===type).length;
function reach(r,w){place(r,w.site);tick(r,4);assert.ok(r.waves.has(w.id),w.id);}
function route(r){
  reach(r,b);reach(r,c);
  damage(r,'sd');damage(r,'midjourney');reach(r,d);
}
const save=p=>({getItem:k=>k===saveKey?JSON.stringify(p):null});
const chapter3=()=>Object.assign(freshProfile(),{clearedStages:[1,2,3],arenaCleared:[18,17,16,13,12],credits:1000000,b:219});

test('observatory waves retain the authored unit strengths, ranges, positions and both checkpoint anchors',()=>{
  assert.deepEqual([count(a,'blob'),count(a,'optical'),count(b,'blob'),count(b,'wall'),count(b,'projector')],[8,4,10,2,4]);
  assert.deepEqual(observatory.waves.map(w=>observatory.start.z-w.site.z),[0,500,1100,1550]);
  assert.deepEqual(observatory.disks.map(x=>x.radius*2),[220,280]);
  const e=observatory.enemies;
  assert.deepEqual([e.blob.hp,e.blob.stability,e.blob.volley.damage,e.optical.hp,e.optical.stability,e.optical.volley.damage,e.optical.volley.reach,e.projector.hp],[1150,320,75,1400,450,130,500,1800]);
  assert.deepEqual([e.midjourney.hp,e.midjourney.stability,e.sd.hp,e.sd.stability,e.gem.hp,e.gem.stability],[7600,1280,6900,1180,13800,1950]);
  for(const cp of observatory.checkpoints)assert.ok(Math.abs(terrainHeight({...cp,y:cp.height,radius:2},observatory)-cp.height)<.9);
  const r=observatoryRun();reach(r,b);place(r,d.site);tick(r);assert.ok(!r.waves.has(d.id));
  reach(r,c);assert.equal(r.checkpointId,'observatory-dome');
  let saved=checkpointRecord(r);assert.ok(validCheckpoint(saved,observatory));assert.ok(observatoryRun(false,undefined,saved));
  damage(r,'sd');damage(r,'midjourney');reach(r,d);assert.equal(r.checkpointId,'observatory-deck');
  saved=checkpointRecord(r);assert.ok(validCheckpoint(saved,observatory));assert.ok(observatoryRun(false,undefined,saved));
});

test('scan reveals a passable wall and projector markers, then four destructions clear the range penalty',()=>{
  const r=observatoryRun();reach(r,b);
  const ghost=observatory.venues.find(s=>s.fixture==='illusion'),projector= get(r,'projector-1');
  assert.equal(wallEntry({x:0,y:35,z:ghost.anchor[1]+3},{x:0,y:35,z:ghost.anchor[1]-3},r.stage),Infinity);
  assert.equal(r.stage.mission.fixture(r,ghost).visible,true);
  assert.equal(r.stage.mission.secondaryRange(r),.70);
  assert.equal(r.stage.mission.weatherMask(r),3);
  const secondary=r.stage.mission.marker;
  assert.equal(secondary(projector,r),null);
  tick(r,21,returnInput());assert.equal(r.interaction,null);
  assert.equal(r.stage.mission.fixture(r,ghost).visible,false);assert.ok(secondary(projector,r));
  for(const u of b.targets)damage(r,u);
  assert.equal(r.stage.mission.secondaryRange(r),1);
  assert.equal(r.stage.mission.weatherMask(r),2);
  assert.equal(r.ledger.projectors,24000);
});

test('Midjourney brush and echoes disrupt secondary lock while leaving hard camera tracking engaged',()=>{
  const r=observatoryRun();reach(r,b);reach(r,c);
  const painter=get(r,'midjourney');
  place(r,{x:painter.x,z:painter.z+55,height:48});
  r.fireControl=freshLock();r.targetId=null;
  r.centerHardTarget(painter);tick(r,1,{...idleInput(),lock:true,lookX:.001});
  assert.equal(r.targetId,painter.id);assert.equal(r.fireControl.engaged,true);
  assert.ok(r.lockBlockedUntil-r.time>=2.98);
  assert.equal(r.fireControl.phase,'lost');assert.equal(r.echoes.length,4);
  assert.equal(r.hazards.find(h=>h.kind==='sweep').damage,380);
  tick(r,21,returnInput());
  assert.equal(r.fireControl.engaged,true);assert.ok(r.lockBlockedUntil<=r.time);
  const sd=get(r,'sd');assert.equal(r.units.filter(u=>u.id.startsWith('sd-blob')).length,2);
  damage(r,sd.id,Math.ceil(sd.maxHp*.51));
  assert.equal(r.units.filter(u=>u.id.startsWith('sd-blob')).length,4);
});

test('Gem tracks repeated slots, launches three 420-damage orbit strikes and six bits, then retreats intact',()=>{
  const r=observatoryRun();route(r);
  const gem=get(r,'gem');
  place(r,{x:0,z:-710,height:68});tick(r,180);
  assert.deepEqual(r.hazards.filter(h=>h.orbital).map(h=>h.damage),[420,420,420]);
  assert.ok(Math.abs(gem.landingUntil-gem.landingAt-1.2)<1e-8);
  for(const slot of [0,0,0])r.stage.mission.noteSlot(r,slot);
  assert.equal(gem.patternRead,true);
  r.stage.mission.noteSlot(r,2);assert.equal(gem.patternRead,false);
  damage(r,gem.id,Math.ceil(gem.maxHp*.51));tick(r);
  assert.equal(gem.bossPhase,2);assert.equal(r.stellarBits.length,6);
  damage(r,gem.id);assert.equal(gem.hp,1);assert.ok(gem.departing);
  damage(r,gem.id);assert.equal(gem.hp,1);tick(r,110);
  assert.ok(gem.departed&&r.combatComplete);assert.equal(r.status,'active');
  assert.ok(!r.events.some(e=>e.type==='destroy'&&e.id==='gem'));
  const ledger=r.ledger;
  tick(r,30,{...idleInput(),z:1});assert.ok(r.actor.speedMps>3);assert.equal(r.ledger,ledger);
  tick(r,47,returnInput());assert.ok(!r.returnRequested);
  tick(r,1,returnInput());assert.ok(r.returnRequested);
});

test('observatory payout uses 16-minute par, 364,000 gross ceiling and leaves B untouched',()=>{
  const p=chapter3();
  const input={id:'obs-clear',stats:{ap:10000},p:{ap:10000,kits:3},flags:{projectors:4,library:true},bounty:62000,ammoCost:0,time:960,kills:26};
  const r=observatoryReport(input);
  assert.deepEqual([r.base,r.projectors,r.library,r.bounty,r.gross,r.grade],[260000,24000,35000,45000,364000,'S']);
  assert.ok(observatoryReport({...input,time:1500}).score<r.score);
  assert.ok(settle(p,r));assert.equal(p.b,219);assert.equal(settle(p,r),false);
  const app=edition.open(save(p));
  app.hangar.open('brief',5);
  const card=app.hangar.card();
  assert.equal(card.status,'');assert.match(card.message,/HYPER-TRAIN-09/);
  assert.ok(!card.buttons.find(x=>x.action==='confirm').disabled);
  assert.equal(app.contractState(contracts[4]),'출격 가능');
});

test('D-15 opens with chapter 4 and pays first victory, D completion, archive and selectable resistance once',()=>{
  const p=chapter3();
  assert.ok(!arenaAvailable(p,15));
  p.clearedStages.push(4);
  assert.ok(arenaAvailable(p,15));assert.ok(!arenaAvailable(p,2));
  assert.equal(arenaPurse(p,duo),70000);
  const wallet=p.credits;
  assert.ok(settle(p,{id:'duo-first',arenaRank:15}));
  assert.equal(p.credits-wallet,70000);assert.equal(p.b,270);
  assert.ok(!settle(p,{id:'duo-first',arenaRank:15}));
  assert.ok(settle(p,{id:'duo-repeat',arenaRank:15}));
  assert.equal(p.credits-wallet,70000);assert.equal(arenaPurse(p,duo),0);
  const old=loadProfile(save(p));
  assert.deepEqual(old.arenaCleared,[18,17,16,13,12,15]);
  assert.ok(old.unlocks.dRankComplete);
  assert.deepEqual(archiveList(old).find(x=>x.id===15).pages,['본문 준비 중']);
  assert.equal(outfit(old).opticalResistance,.5);
  old.osTuning.opticalResistance=false;
  assert.equal(outfit(loadProfile(save(old))).opticalResistance,1);
  const early=loadProfile(save(chapter3()));
  early.clearedStages.push(4);early.arenaCleared=[18,17];
  settle(early,{id:'duo-early',arenaRank:15});assert.equal(early.credits,1040000);
  settle(early,{id:'duo-late',arenaRank:16});assert.equal(early.credits,1105000);
  assert.ok(early.unlocks.dRankComplete);
});

test('fourth shop gates, fits and applies new stat and weapon behavior in a live sortie',()=>{
  const p=loadProfile(save(chapter3()));
  assert.equal(fourthShop.length,10);assert.equal(purchase(p,'gt-01'),false);
  p.clearedStages.push(4);
  const offered=new Set(partSlots(p,'shop').flatMap(slot=>partList(p,'shop',slot.id)).map(row=>row.id));
  assert.ok(fourthShop.every(part=>offered.has(part.id)));
  assert.equal(fourthShop.length,10);
  assert.ok(!purchase(p,'os-aa'));settle(p,{id:'os-unlock',arenaRank:15});
  p.credits=3000000;
  for(const [id,slot] of [['gt-01','ra'],['nd-01','rs'],['jb-05','la'],['ar-02','arms'],['lg-03','legs'],['tps-06','booster'],['ctx-256k','generator'],['os-aa','os']]){
    assert.ok(purchase(p,id),id);assert.ok(equip(p,slot,id),id);
  }
  const fitted=frameStats(p.assembly);
  assert.deepEqual([fitted.ap,fitted.speed,fitted.assaultSpeed,fitted.en,fitted.efficiency,fitted.tracking,fitted.meleeDamage],[11500,28,56,3900,2950,78.88,1.12]);
  assert.ok(Math.abs(fitted.qbCooldown-.52*.82)<1e-9);
  const frame=outfit(loadProfile(save(p)));
  assert.equal(frame.weapons[2].velocity,735);assert.equal(frame.weapons[2].impact,840);
  assert.ok(frame.braceRecoveryScale<1);
  const r=new ContractSortie(observatory,frame);
  tick(r,60,{...idleInput(),fire:[true,false,false,false]});assert.ok(r.shots[0]>=19&&r.shots[0]<=20);
  tick(r,170,{...idleInput(),fire:[true,false,false,false]});assert.equal(r.mounts[0].mode,'vent');
  const blob=r.units.find(u=>u.type==='blob');
  place(r,{x:blob.x,z:blob.z+8,height:blob.y});
  assert.equal(r.interaction.action,'assaultArmor');tick(r,21,returnInput());
  assert.ok(r.armorSpent);assert.equal(blob.hp,0);
  r.actor.stagger=0;assert.ok(!r.armorReady);
  for(const part of fourthShop.filter(x=>x.kind)){
    assert.equal(part.modelStatus,'placeholder');
    assert.ok(readFileSync(new URL('../dist/assets/models/raven/'+part.model+'.glb',import.meta.url)).length);
  }
  assert.equal(catalog['plm-03'].splash,15);assert.equal(catalog['sg-03'].direct,1.95);
});

// ACTION-3d: LN-01 was cut, so the chapter run takes the failure menu's checkpoint restart (at most three, as the
// browser verification does) and the harder D-15 duel is proven with its counter assembly (tools/counter-loadouts.json).
const d15Kit=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8')).arena['15'];
const d15Run=(profile=freshProfile())=>{Object.assign(profile.assembly,d15Kit);profile.up.atk=profile.up.hp=1;
  return new ContractSortie(observatoryArena(duo,70000),outfit(profile));};
for(const arena of [false,true])test('input alone clears '+(arena?'both phases of the D-15 duel':'all four observatory zones and finds the library'),()=>{
  let r=arena?d15Run():observatoryRun(arena);
  const pilot={},receipt=[];
  for(let n=0;n<4*21600&&(r.status==='active'||r.status==='lost');n++){
    if(r.status==='lost'){
      r=retryAfterLoss(r,record=>arena?d15Run():observatoryRun(false,freshProfile(),record),receipt,pilot);
      if(!r)break;
    }
    r.step(observatoryPilot(r,pilot),dt);
  }
  assert.ok(r,JSON.stringify(receipt));
  assert.equal(r.status,'won',JSON.stringify({time:r.time,waves:[...r.waves],pose:[r.actor.x,r.actor.y,r.actor.z],boss:r.boss?.hp,receipt}));
  if(arena)assert.equal(receipt.length,0,'the counter assembly clears D-15 without a restart');
  if(arena){
    assert.equal(r.ledger.net,70000);
    assert.deepEqual(r.units.map(u=>[u.id,u.hp,u.bossPhase]),[['midjourney',0,2]]);
  }
  else{
    assert.deepEqual([...r.waves],observatory.waves.map(w=>w.id));
    assert.equal(r.ledger.library,35000);assert.equal(r.ledger.projectors,24000);
    assert.equal(get(r,'perplexity').faction,'neutral');assert.equal(get(r,'gem').hp,1);
  }
});

test('release file limit and consistent resource cache keys',()=>{
  const root=new URL('../dist/',import.meta.url);
  assert.ok(readdirSync(root,{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).length<=2000); // COMMON-0 P-01 guard
  const html=readFileSync(new URL('index.html',root),'utf8');
  assert.equal(html.match(/src=".\/src\/main\.mjs\?v=(\w+)"/)[1],html.match(/href=".\/style\.css\?v=(\w+)"/)[1]);
});

test('charged Stella sword performs two full sweeps and the plasma rack leaves 15m fields',()=>{
  const p=freshProfile();
  Object.assign(p.assembly,{ra:'sg-03',la:'jb-05',rs:'plm-03'});
  const r=new ContractSortie(observatory,outfit(p));
  const charged={...idleInput(),fire:[false,true,false,false]};
  tick(r,47,charged);tick(r,1);
  assert.equal(r.swings[1].arc,Math.PI);
  assert.equal(r.swings[1].slashes,2);
  assert.equal(r.frame.weapons[1].damage,1650);
  tick(r,155);
  assert.equal(r.shots[1],1);
  tick(r,1,charged);tick(r,1);
  assert.equal(r.frame.weapons[1].damage,920);
  const setting=r.frame.weapons[2];
  assert.deepEqual([setting.damage,setting.projectiles,setting.blastRadius,setting.cycle],[210,3,15,3.8]);
  // WEAPON-CLASS: the guided rack fires the salvo its charge dealt (three rounds, as if fully charged).
  r.mounts[2].salvoRelease=Array(3).fill('charged-contact');r.releaseRound(2);
  tick(r,1,{...idleInput(),fire:[true,false,false,false]});
  assert.equal(r.mounts[0].mode,'reload');
  assert.ok(Math.abs(r.mounts[0].cool-1.5)<1e-8);
  assert.equal(r.mounts[2].remaining,213);
  assert.equal(r.projectiles.filter(p=>p.weapon?.id===setting.id).length,1);
  const salvo=r.missileSalvos.find(s=>s.slot===2);
  assert.equal(salvo.count,3);assert.equal(salvo.index,1);
  for(let n=0;n<290&&!r.plasmaFields?.length;n++)tick(r,1);
  assert.ok(r.plasmaFields?.some(field=>field.radius===15&&field.damage===35));
});
