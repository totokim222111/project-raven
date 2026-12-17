import test from 'node:test';
import {bossBalance} from '../dist/src/raven/boss-combat.mjs';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import edition from '../dist/src/raven/edition.mjs';
import {stage5,highwayArena,trainCruiseSpeed,terminalSeconds} from '../dist/src/raven/stage05.mjs';
import {boostRings,highwayPoint,highwayStation,highwaySurface,onTrain,trainHeight,trainLayout,trainWorld}
  from '../dist/src/raven/highway-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {arenaAvailable,arenaPurse,freshProfile,highwayChallenge,highwayReport,loadProfile,purchase,equip,saveKey,settle}
  from '../dist/src/raven/profile.mjs';
import {catalog,fifthShop,frameStats} from '../dist/src/raven/parts.mjs';
import {archiveList} from '../dist/src/raven/bench.mjs';
import {partList} from '../dist/src/raven/parts-bench.mjs';
import {arenaRoster,contracts,radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,terrainHeight} from '../dist/src/engine/space.mjs';
import {checkpointRecord,validCheckpoint} from '../dist/src/engine/checkpoints.mjs';
import {returnFlight,returnInput,tick,place,damage} from './stage01-fixture.mjs';
import {highwayPilot} from './highway-pilot.mjs';

const dt=1/60,entry=arenaRoster.find(e=>e.rank===highwayChallenge);
const get=(r,id)=>r.units.find(u=>u.id===id);
const arrived=(r,s,side=0)=>{place(r,highwayPoint(s,side));tick(r,2);};
const profile=()=>Object.assign(freshProfile(),{clearedStages:[1,2,3,4],arenaCleared:[18,17,16,15,13,12],b:270,credits:750000});
const fitted=()=>{
  const p=profile();
  Object.assign(p.assembly,{ra:'ln-01',la:'jb-05',rs:'nd-01',ls:'grn-02',legs:'kv-01',fcs:'att-l1'});
  p.up.atk=p.up.hp=1;
  return outfit(p);
};
const run=(frame=fitted(),saved=null)=>new ContractSortie(stage5,frame,saved);
function reachTerminal(r){
  for(const s of [201,803,2202,3802])arrived(r,s);
  return r;
}
function fly(r,state,ready=()=>r.combatComplete,limit=18000){
  for(let n=0;n<limit&&!ready()&&r.status==='active';n++)r.step(highwayPilot(r,state,highwayPoint),dt);
  assert.ok(ready(),JSON.stringify({time:r.time,ap:r.actor.hp,s:r.highwayProgress,shots:r.shots,reason:r.reason}));
  return r;
}

test('highway route spans 4.8 km and the four waves activate at their authored stations',()=>{
  const r=run();
  assert.equal(edition.stages[4],stage5);
  assert.deepEqual(stage5.waves.map(w=>w.site.s),[0,800,2200,3800]);
  assert.deepEqual([0,700,2200,2480,3170,4800].map(s=>highwayPoint(s).height),[60,60,110,80,160,121]);
  assert.ok(Math.abs(highwaySurface(highwayPoint(1250,41).x,highwayPoint(1250,41).z,95)-highwayPoint(1250).height+18)<.01);
  for(const s of [50,800,2200,3100,3790,4799]){
    const p=highwayPoint(s,25);
    assert.ok(Math.abs(highwayStation(p.x,p.z).s-s)<.65);
  }
  assert.equal(r.units.length,1);
  arrived(r,201);
  assert.equal(r.units.filter(u=>u.type==='check').length,8);
  assert.equal(r.units.filter(u=>u.type==='bot').length,4);
  for(const s of [801,2202,3802])arrived(r,s);
  assert.equal(r.units.filter(u=>u.type==='check').length,14);
  assert.deepEqual([...r.waves],stage5.waves.map(w=>w.id));
  assert.equal(r.checkpointId,'highway-d-checkpoint');
  assert.equal(r.scanLabel.text,'터널 진입 3:00');
});

test('three approach rings replenish a depleted generator and each triggers once',()=>{
  const r=run();
  arrived(r,801);
  for(const ring of boostRings.slice(0,3)){
    arrived(r,ring.s-8);
    r.actor.en=11;r.actor.enDepleted=true;r.actor.delay=5;r.actor.awaitFlyRelease=true;
    arrived(r,ring.s+1);
    assert.equal(r.actor.en,r.actor.maxEn);
    assert.equal(r.actor.enDepleted,false);
    assert.equal(r.ringFlash.s,ring.s);
    assert.equal(r.events.filter(e=>e.type==='repair'&&e.id==='en-ring').length,1);
    r.drain();
    arrived(r,ring.s-4);arrived(r,ring.s+1);
    assert.equal(r.events.filter(e=>e.type==='repair'&&e.id==='en-ring').length,0);
  }
});

test('the five cars carry a landed pilot and socket targets, and the engine takes double direct hits',()=>{
  const r=run();
  arrived(r,804);
  assert.deepEqual(trainLayout.map(c=>[c.name,c.length]),[['train-loco',32],['train-car-2',26],['train-car-3',26],['train-car-4',26],['train-car-5',26]]);
  assert.equal(trainLayout.reduce((total,c)=>total+c.length,8),144);
  assert.ok(Math.abs(trainCruiseSpeed/outfit(freshProfile()).assaultSpeed-.825)<1e-12);
  assert.equal(r.units.filter(u=>u.type==='turret').length,6);
  assert.deepEqual(r.units.filter(u=>u.type==='cargo').map(u=>u.hp),[2600,2600,2600]);
  const [loco]=r.train.cars,roof=trainWorld(loco,0,trainHeight,0);
  place(r,{...roof,height:roof.y+1.2});
  r.actor.vy=-9;
  tick(r,12);
  assert.ok(r.actor.grounded&&onTrain(r.actor,r.train.cars[0]));
  const before={z:r.actor.z,nose:r.train.nose};
  tick(r,24);
  assert.ok(Math.abs((before.z-r.actor.z)-(r.train.nose-before.nose))<.2);
  assert.equal(terrainHeight(r.actor,r.stage),r.train.cars[0].height+trainHeight);
  tick(r,9,{...idleInput(),z:-.18});
  assert.ok(onTrain(r.actor,r.train.cars[0]));
  damage(r,'socket-turret-1-1');damage(r,'socket-core-2');
  assert.equal(get(r,'socket-turret-1-1').hp,0);
  assert.equal(r.ledger.cargo,10000);
  for(const s of [2202,3802])arrived(r,s);
  const engine=get(r,'socket-engine-core');
  const ap=Math.round(8500*bossBalance.campaign[5].engine[1]*bossBalance.length);
  assert.deepEqual([engine.hp,engine.stability,engine.spec.volley.damage],[ap,1600,220]);
  damage(r,engine.id,100,1610);assert.ok(engine.stagger>0);
  damage(r,engine.id,100);assert.equal(engine.hp,ap-300);
});

test('terminal escape fails, D checkpoint restores the timer and optional bounty receipts',()=>{
  const r=reachTerminal(run());
  damage(r,'grok');
  damage(r,'socket-core-2');
  arrived(r,3120);
  const atGate=r.train.nose;
  r.actor.hp=r.actor.maxHp;
  const escapeTicks=60*(terminalSeconds+Math.ceil((3800-atGate)/trainCruiseSpeed)+2);
  for(let i=0;i<escapeTicks&&r.status==='active';i++)r.step({...idleInput(),repair:true},dt);
  assert.equal(r.status,'lost');
  assert.match(r.reason,/종착 터널/);
  const saved=checkpointRecord(r);
  assert.ok(validCheckpoint(saved,stage5));
  const retry=run(fitted(),saved);
  assert.equal(retry.runId,r.runId);
  assert.equal(retry.checkpointId,'highway-d-checkpoint');
  assert.ok(retry.train.nose<=atGate);
  assert.ok(!retry.zones.has('train-escaped'));
  assert.equal(retry.ledger.cargo,10000);
  arrived(retry,3804);
  assert.equal(retry.scanLabel.text,'터널 진입 3:00');
  assert.equal(terminalSeconds,180);
});

test('Grok commits to a telegraphed rush, pauses for 0.8 seconds, launches two Doges and cannot be killed',()=>{
  const r=run();arrived(r,2203);
  const u=get(r,'grok');
  const ap=3650+Math.round((14600-3650)*bossBalance.campaign[5].grok[1]*bossBalance.length);
  assert.deepEqual([u.maxHp,u.spec.retreatAP,u.stability,u.spec.volley.damage],[ap,3650,1850,44]);
  let warned=false,charged=false,turned=false;
  for(let n=0;n<1250&&r.status==='active';n++){
    r.step({...idleInput(),qb:n%50===0,repair:true},dt);
    warned||=r.events.some(e=>e.type==='counterAim'&&e.id==='grok');
    charged||=u.dashPhase==='run';
    if(!turned&&u.dashPhase==='turn'){
      turned=true;assert.ok(Math.abs(u.dashUntil-r.time-.8)<.001);
    }
    if(turned&&u.dogeLaunched)break;
  }
  assert.ok(warned&&charged&&turned&&u.dogeLaunched);
  assert.equal(r.units.filter(u=>u.type==='doge').length,2);
  assert.ok(u.hype>0);
  damage(r,u.id,5e5,0);
  assert.equal(u.hp,3650);assert.ok(u.departing);
  assert.equal(r.events.filter(e=>e.type==='destroy'&&e.id===u.id).length,0);
  tick(r,90);assert.ok(u.departed);
  assert.equal(u.hp,3650);
});

test('Siri accepts a walk or a jump once, stays noncombatant, and falling off relocates the player',()=>{
  for(const rest of ['jump','walk']){
    const r=run();
    fly(r,{rest},()=>r.zones.has('siri-crossed'));
    assert.equal(r.isThreat(get(r,'siri')),false);
    damage(r,'siri');assert.equal(get(r,'siri').hp,1);
    assert.equal(r.ledger.toll,rest==='walk'?5000:0);
    assert.equal(r.ledger.chip,rest==='jump'?30000:0);
    place(r,{...highwayPoint(540,-119),height:-22});
    const ap=r.actor.hp;
    tick(r,1);
    assert.equal(r.actor.hp,ap-350);
    assert.ok(Math.abs(highwayStation(r.actor.x,r.actor.z).side)<28&&r.actor.y>=60);
  }
});

test('both highway routes and the extra arena can be won through inputs alone',()=>{
  function fit(parts,challenge=false){
    const p=profile();
    p.contracts[1].clears=1;p.contracts[2].clears=1;
    if(challenge)p.clearedStages.push(5);
    for(const [slot,id] of Object.entries(parts)){
      assert.ok(purchase(p,id),id);
      assert.ok(equip(p,slot,id),id);
    }
    return outfit(p);
  }
  // ACTION-3d: the chapter and extra-arena kits follow tools/counter-loadouts.json after the LN-01 cut.
  const grok=fit({ra:'sg-03',ls:'nd-01',fcs:'att-c1'});
  const arena=fit({ra:'cp-01',ls:'lr-01',core:'cr-04',fcs:'att-m2'},true);
  for(const route of ['train','grok','arena']){
    const r=route==='arena'?new ContractSortie(highwayArena(entry,50000),arena):run(grok);
    fly(r,{route,rest:'jump'});
    assert.ok(r.shots.some(Boolean));
    if(route==='arena'){
      assert.ok(r.combatComplete);
      tick(r,90);
      assert.equal(r.status,'won');
      assert.deepEqual([r.kills,r.ledger.net,get(r,'prototype').bossPhase],[1,50000,2]);
      continue;
    }
    assert.equal(r.status,'active');
    assert.equal(get(r,'socket-engine-core').hp,0);
    assert.ok(r.zones.has(route==='grok'?'grok-subdued':'train-first'));
    assert.equal(r.ledger.grok,route==='grok'?45000:0);
    const ledger=r.ledger,at={x:r.actor.x,z:r.actor.z};
    tick(r,16,{...idleInput(),z:.6,x:.25});
    assert.equal(r.ledger,ledger);
    assert.notDeepEqual({x:r.actor.x,z:r.actor.z},at);
    tick(r,47,returnInput());assert.ok(!r.returnRequested);
    returnFlight(r);
  }
});

test('the two authored radio branches together cover all 13 lines in a queue with no overlap',async()=>{
  const takes=radioLines.filter(l=>l.stage===5),branches={};
  const source=JSON.parse(await readFile(new URL('../art-source/voice/stage05-lines.json',import.meta.url),'utf8'));
  assert.deepEqual(takes.map(l=>[l.id,l.text]),source.lines.map(l=>[l.id,l.text]));
  for(const route of ['train','grok']){
    const r=run(),timeline=[];
    r.comms.observe=(kind,call,time)=>{
      if(kind==='start'){
        assert.ok(!timeline.length||timeline.at(-1).ended<=time);
        timeline.push({id:call.takeId,lane:call.team,face:call.face,trigger:call.queued,start:time,speechEnd:time+call.duration});
      }else{
        assert.equal(timeline.at(-1).id,call.takeId);
        assert.ok(time>=timeline.at(-1).speechEnd);
        timeline.at(-1).ended=time;
      }
    };
    fly(r,{route,rest:'jump'});
    returnFlight(r);
    const expected=takes.filter(l=>l.id!==(route==='train'?'s05-t11b':'s05-t11a')).map(l=>'raven-'+l.id);
    assert.deepEqual(timeline.map(l=>l.id),expected);
    branches[route]=timeline;
  }
  const path=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
  await mkdir(path,{recursive:true});
  await writeFile(new URL('timeline-stage05.json',path),JSON.stringify({takes:takes.length,branches},null,2)+'\n');
});

test('chapter and challenge settlements save 300 B, branch unlock, OS tuning and one payout',()=>{
  const p=profile();
  assert.equal(arenaAvailable(p,highwayChallenge),false);
  const metrics={stats:{ap:11000},p:{ap:11000,kits:3},flags:{cargo:3,chip:true,grok:true},bounty:48000,ammoCost:0,time:900,kills:27};
  const payout=highwayReport({...metrics,id:'highway-run'});
  assert.deepEqual([payout.gross,payout.grade,payout.bounty,payout.grok],[450000,'S',45000,45000]);
  assert.ok(settle(p,payout));assert.equal(settle(p,payout),false);
  assert.equal(p.b,300);assert.ok(p.unlocks.grokAct4Dialogue&&p.altBranchesCleared.includes('stage05-grok'));
  assert.equal(arenaPurse(p,entry),50000);
  const before=p.credits;
  assert.ok(settle(p,{id:'extra-1',arenaRank:highwayChallenge}));
  assert.equal(settle(p,{id:'extra-1',arenaRank:highwayChallenge}),false);
  assert.ok(settle(p,{id:'extra-2',arenaRank:highwayChallenge}));
  assert.equal(p.credits,before+50000);
  assert.deepEqual(archiveList(p).find(x=>x.id===highwayChallenge).pages,['본문 준비 중']);
  const db={getItem:k=>k===saveKey?JSON.stringify(p):null};
  const restored=loadProfile(db),app=edition.open(db);
  assert.equal(restored.unlocks.highwayAssaultEfficiency,true);
  assert.equal(restored.unlocks.grokAct4Dialogue,true);
  assert.equal(outfit(restored).assaultDrain/outfit(profile()).assaultDrain,.85);
  const old=loadProfile({getItem:()=>JSON.stringify({version:2,credits:88000,clearedStages:[1,2,3,4],b:270,arenaCleared:[15]})});
  assert.equal(old.credits,88000);assert.ok(old.unlocks.opticalResistance);
  app.hangar.open('arena');
  assert.ok(app.hangar.rows().find(r=>r.action==='invite/03').disabled);
  app.hangar.open('brief',6);
  const card=app.hangar.card();
  assert.equal(card.status,'');
  assert.equal(card.buttons.find(x=>x.action==='confirm').disabled,false);
  assert.match(card.message,/국경 검문소/);
  assert.equal(app.contractState(contracts[5]),'출격 가능');
});

test('ten fifth shop parts work through purchase, fitting and the combat input path',()=>{
  const p=profile();p.contracts[1].clears=1;p.credits=4000000;
  assert.equal(fifthShop.length,10);
  assert.ok(!purchase(p,'cp-01'));p.clearedStages.push(5);
  assert.ok(!purchase(p,'os-pa'));p.unlocks.highwayAssaultEfficiency=true;
  for(const part of fifthShop){
    assert.ok(purchase(p,part.id),part.id);
    assert.ok(partList(p,'assembly',part.allowed[0]).some(row=>row.id===part.id));
  }
  assert.ok(purchase(p,'kv-01'));
  for(const [slot,id] of Object.entries({ra:'rf-05',la:'jb-06',rs:'msl-10',legs:'kv-01',ls:'grn-04',head:'hd-03',
    core:'cr-04',arms:'ar-04',booster:'tps-08',os:'os-pa'}))assert.ok(equip(p,slot,id),id);
  const s=frameStats(p.assembly),f=outfit(p);
  assert.equal(s.ap,8200+1400+3800+1450);
  assert.equal(s.stability,1450+220+118);
  assert.deepEqual([s.meleeAptitude,s.meleeDamage,s.systemRecovery,f.qb.cooldown],[148,1.24,142,.38]);
  assert.deepEqual([f.weapons[0].capacity,f.weapons[2].projectiles,f.weapons[3].blastRadius,catalog['cp-01'].interference],[80,10,32,780]);
  const r=run(f);
  r.actor.stagger=1;r.actor.impact=580;
  tick(r,23,returnInput());
  assert.equal(r.actor.stagger,0);assert.equal(r.actor.impact,0);assert.equal(r.pulseShield,3500);
  const ap=r.actor.hp;
  r.hit(r.actor,500,290,'enemy',center(r.actor),1,'beam');
  assert.equal(r.actor.hp,ap);assert.equal(r.pulseShield,3000);
  tick(r,1);tick(r,46,{...idleInput(),fire:[false,true,false,false]});tick(r,1);
  assert.equal(r.swings[1]?.maxTravel,45);
  assert.equal(r.frame.weapons[1].damage,2400*1.24);
  tick(r,45,returnInput());assert.equal(r.pulseShield,3000);
});
