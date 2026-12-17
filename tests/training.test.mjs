import assert from 'node:assert/strict';
import test from 'node:test';
import {freshProfile,loadProfile,saveKey,settle,trainingIds,trainingAvailable,purchase,equip,unitsOwned,unitsSpare,sellPart,partRefund} from '../dist/src/raven/profile.mjs';
import {Hangar} from '../dist/src/raven/hangar.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {trainingStage,trainingSubjects,recommendTraining} from '../dist/src/raven/training.mjs';
import {sortieReport} from '../dist/src/ui/mission-report.mjs';
import edition from '../dist/src/campaign-edition.mjs';
import {flyTraining,trainingInput} from './training-pilot.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';

const unlocked=()=>{
  const p=freshProfile();
  assert.equal(settle(p,{id:'chapter-1',contractId:1,net:120000,score:1}),true);
  return p;
};
const progress=p=>structuredClone({
  cleared:p.clearedStages,contracts:p.contracts,ranks:p.stageRanks,b:p.b,unlocks:p.unlocks,
  arena:p.arenaCleared,arenaEx:p.arenaExCleared,attempts:p.arenaAttempts,
});
const ledger=(trainingId,id,passed=true,time=64)=>({trainingId,id,passed,time});
const reload=p=>loadProfile({getItem:key=>key===saveKey?JSON.stringify(p):null});

for(const s of trainingSubjects)test(s.code+' scripted inputs meet the authored upper limit and idle fails',t=>{
  const p=unlocked(),frame=outfit(p);
  const launch=()=>new ContractSortie(trainingStage(s.id,p),frame);
  const run=launch();
  assert.equal(run.quickEntry,true);
  assert.equal(run.actor.repair,frame.repairKits);
  assert.equal(frame.repairKits,3);
  assert.equal(run.stage.episode,undefined);
  assert.equal(run.stage.arenaRank,undefined);
  assert.deepEqual(run.stage.checkpoints,[]);
  const radio=[];
  const idle=flyTraining(launch(),false);
  flyTraining(run,true,event=>{if(event.type==='radio')radio.push(event);});
  t.diagnostic(JSON.stringify({id:s.id,passSeconds:run.time,idleSeconds:idle.time,idleChecks:idle.stage.mission.checks(idle),
    casts:run.training.cast,castHits:s.id==='tr-03'?run.training.hits.size:undefined}));
  assert.equal(run.status,'won',JSON.stringify(run.stage.mission.checks(run)));
  assert.ok(run.time<=s.max);
  assert.ok(radio.every(e=>e.speaker==='도선'&&e.takeId.startsWith('sounding-gdn-')));
  assert.equal(new Set(radio.map(e=>e.key)).size,radio.length);
  if(s.id==='tr-03')assert.equal(radio.at(-1)?.key,'gdn-trace');
  assert.equal(idle.status,'lost');
  assert.equal(idle.ledger.net,0);
  assert.equal(idle.ledger.passed,false);
});

test('v6 training settles once per sortie and never updates campaign or arena progression',()=>{
  const p=unlocked(),initial=progress(p),capital=p.credits;
  assert.equal(settle(freshProfile(),ledger('tr-02','locked')),false);
  assert.equal(settle(p,ledger('tr-02','failed',false)),true);
  assert.equal(p.credits,capital);
  assert.equal(settle(p,ledger('tr-02','first')),true);
  assert.equal(p.credits,capital+15000);
  assert.equal(settle(p,ledger('tr-02','first')),false);
  assert.equal(trainingStage('tr-02',p).reward,0);
  const replay=structuredClone(p);
  replay.tutorial={...p.tutorial,mode:'always'};
  assert.deepEqual(trainingStage('tr-02',replay).mission.closingRadio,[]);
  assert.ok(Object.keys(trainingStage('tr-02',replay).radio).length>0);
  assert.equal(settle(p,ledger('tr-02','second',true,60)),true);
  assert.equal(p.credits,capital+15000);
  assert.deepEqual(p.training.records['tr-02'],{clears:2,best:60,passed:true});
  assert.deepEqual(progress(p),initial);
  const control=unlocked();
  for(const candidate of [p,control]){
    settle(candidate,{id:'chapter-2',contractId:2,net:1,score:1});
    assert.equal(settle(candidate,{id:'duel',arenaRank:18}),true);
  }
  assert.deepEqual(progress(p),progress(control));
  assert.equal(p.credits-control.credits,15000);
});

test('TR-01 adds a protected API-4 unit, restores the grant on load, or pays 34,000 CR at the cap',()=>{
  const p=unlocked(),capital=p.credits;
  assert.equal(unitsOwned(p,'api-4'),1);
  assert.equal(settle(p,ledger('tr-01','unit')),true);
  assert.equal(unitsOwned(p,'api-4'),2);
  assert.equal(p.training.grants['tr-01'],'unit');
  assert.equal(p.partPayments['api-4'],undefined);
  assert.equal(unitsSpare(p,'api-4'),1);
  assert.deepEqual(partRefund(p,'api-4'),{price:0,reason:'보상 부품'});
  assert.equal(sellPart(p,'api-4'),false);
  assert.ok(equip(p,'ls','api-4'));
  assert.equal(p.assembly.rs,'api-4');
  p.inventory.pop();
  p.partPayments['api-4']=[34000];
  const restored=reload(p);
  assert.equal(restored.version,6);
  assert.equal(unitsOwned(restored,'api-4'),2);
  assert.equal(restored.assembly.rs,'api-4');
  assert.equal(restored.assembly.ls,'api-4');
  assert.equal(restored.partPayments['api-4'],undefined);
  assert.equal(restored.credits,capital);
  const full=unlocked();
  assert.ok(purchase(full,'api-4'));
  assert.equal(trainingStage('tr-01',full).reward,34000);
  assert.deepEqual(trainingStage('tr-01',full).mission.closingRadio,[]);
  assert.equal(settle(full,ledger('tr-01','credits')),true);
  assert.equal(full.training.grants['tr-01'],'credits');
  assert.equal(full.credits,capital);
  assert.deepEqual(full.partPayments['api-4'],[34000]);
  assert.equal(sellPart(full,'api-4'),true);
  assert.equal(unitsOwned(reload(full),'api-4'),1);
  assert.equal(trainingStage('tr-01',full).reward,0);
});

test('defeat recommendation applies all four thresholds in priority order and respects the unlock',()=>{
  const p=unlocked();
  p.clearedStages.push(2,3);
  const base={stats:{received:1000},frame:outfit(p),mounts:[{loaded:0,remaining:0},{}, {},{}]};
  assert.equal(recommendTraining({...base,arsenalDamage:{laser:200,barrage:150},redlines:3,bossEngaged:90},p),'tr-03');
  assert.equal(recommendTraining({...base,arsenalDamage:{laser:349},redlines:3,bossEngaged:90},p),'tr-01');
  assert.equal(recommendTraining({...base,redlines:2,bossEngaged:90},p),'tr-04');
  assert.equal(recommendTraining({...base,bossEngaged:89.99},p),'tr-05');
  assert.equal(recommendTraining({...base,bossEngaged:90,bossStaggers:1,mounts:[{loaded:0,remaining:1}]},p),null);
  assert.equal(recommendTraining({...base,arsenalDamage:{laser:400}},freshProfile()),null);
});

test('edition selects and settles a training sortie and generates its loading and report data',()=>{
  const cells=new Map([[saveKey,JSON.stringify(unlocked())]]);
  const db={getItem:key=>cells.get(key)??null,setItem:(key,value)=>cells.set(key,value),removeItem:key=>cells.delete(key)};
  let selected;
  const api=edition.open(db,true,s=>{selected=s;});
  assert.equal(api.hangar.chooseTraining('tr-03'),false);
  assert.equal(api.hangar.chooseTraining('tr-02'),true);
  assert.match(api.loadingCard('sortie',selected).caption,/훈련 TR-02.*15,000 CR/);
  const run=flyTraining(api.sortie(selected));
  const report=sortieReport(run);
  api.report(report,run);
  assert.equal(report.title,'훈련 합격');
  assert.ok(report.settlement.payout.some(r=>r.label==='첫 클리어 보상'&&r.value==='15,000 CR'));
  const flight={campaign:{records:{}},paidRuns:[]};
  assert.equal(api.settle(flight,run),true);
  assert.equal(api.settle(flight,run),false);
  assert.equal(api.sortie(selected).ledger.net,0);
  assert.match(api.loadingCard('sortie',selected).caption,/수령 완료/);
});

test('one hangar presentation supplies both mission lists, a locked training group and unchanged tab keys',()=>{
  for(const p of [freshProfile(),unlocked()]){
    const h=new Hangar(()=>p,index=>index===1,()=>true,()=>true,()=>true);
    h.unified=true;
    const state=h.restoreTab('operations');
    state.act='training';state.row=1;state.page=0;
    const flat=h.card(),xr=h.card({spatial:true});
    assert.deepEqual(flat.console.groups.map(g=>g.action),['act/1','act/2','act/3','act/4','act/5','act/training']);
    assert.deepEqual(flat.console.tabs.map(g=>g.key),[1,2,3,4,5]);
    assert.deepEqual(xr.console.groups,flat.console.groups);
    assert.deepEqual(xr.console.list.lines,flat.console.list.lines);
    // TURRET-VISUAL: the eight subjects, then the one 「포대 시험장」 row.
    assert.equal(flat.console.list.lines.filter(line=>line.training).length,8);
    assert.deepEqual(flat.console.list.lines.slice(8).map(line=>[line.action,line.turretRange]),[['turret-range','all']]);
    assert.equal(flat.console.list.lines.length,9);
    const locked=!p.clearedStages.includes(1);
    assert.equal(flat.buttons.find(b=>b.action==='confirm').disabled,locked);
    assert.equal(flat.trainingChecks.length,locked?0:3);
    assert.equal(flat.training,'tr-02');
    h.begin(true,'tr-06');
    assert.equal(h.card().training,'tr-06');
  }
});

test('early sorties release 2, 2, 1, 1, 1, 1 lessons and each gate applies to both hangars and payout',()=>{
  const p=freshProfile();
  for(const [chapter,count] of [0,2,4,5,6,7,8].entries()){
    if(chapter)assert.ok(settle(p,{id:'c'+chapter,contractId:chapter,net:120000,score:1}));
    const h=new Hangar(()=>p,()=>true,()=>true,()=>true,()=>true);
    h.unified=true;
    const state=h.restoreTab('operations');state.act='training';state.column=1;
    for(const [i,id] of trainingIds.entries()){
      state.row=i;
      for(const spatial of [false,true]){
        const card=h.card({spatial});
        assert.equal(card.training,id);
        assert.equal(card.console.list.lines[i].disabled,i>=count);
        assert.equal(card.buttons.find(btn=>btn.action==='confirm').disabled,i>=count);
        assert.equal(!!card.gate,i>=count);
      }
      assert.equal(trainingAvailable(p,id),i<count);
      if(i>=count){
        assert.equal(settle(p,ledger(id,'locked'+chapter+i)),false);
        assert.equal(p.training.records[id],undefined);
      }
    }
  }
});
test('legacy passes keep the check, best time, replay access and grant through an early save',()=>{
  const p=unlocked(),id='tr-08';
  p.training.records[id]={passed:true,best:31.27,clears:1};
  p.training.rewarded.push(id);
  const current=reload(p),cash=current.credits,inventory=[...current.inventory];
  assert.ok(trainingAvailable(current,id));
  assert.equal(trainingAvailable(current,'tr-07'),false);
  const h=new Hangar(()=>current,()=>true,()=>true,()=>true,()=>true);
  h.unified=true;h.begin(true,id);
  for(const spatial of [false,true]){
    const card=h.card({spatial});
    assert.equal(card.trainingPassed,true);
    assert.equal(card.console.list.lines[7].passed,true);
    assert.equal(card.console.list.lines[7].disabled,false);
  }
  assert.ok(settle(current,ledger(id,'permitted',true,53)));
  assert.equal(current.credits,cash);assert.deepEqual(current.inventory,inventory);
  assert.equal(current.training.records[id].best,31.27);
});
test('evasion awards five resolved clean volleys, replaces each hit, never counts the same fan twice',t=>{
  for(const initialHits of [0,1]){
    const p=unlocked();p.clearedStages.push(2);
    const run=new ContractSortie(trainingStage('tr-03',p),outfit(p)),state={},tells=[];
    while(run.status==='active'&&run.time<46){
      run.step((run.training.cast??0)<initialHits?idleInput():trainingInput(run,state),1/60);
      for(const event of run.drain())if(event.type==='warning'&&event.arsenal)tells.push(run.time);
      assert.ok(run.training.dodges+run.training.hits.size<=(run.training.cast??0));
      if(run.training.inFlight)assert.ok(run.training.dodges<5);
    }
    t.diagnostic(JSON.stringify({initialHits,seconds:run.time,tells}));
    assert.equal(run.status,'won');
    assert.equal(run.training.dodges,5);assert.equal(run.training.hits.size,initialHits);
    assert.equal(run.training.cast,5+initialHits);
    assert.equal(tells.length,run.training.cast);
    assert.ok(run.time<=21+4*initialHits);
    assert.ok(tells.every((time,i)=>!i||time-tells[i-1]<6));
  }
});
test('combat hints never point at a locked lesson',()=>{
  const p=unlocked(),r={stats:{received:500},arsenalDamage:{barrage:450},frame:outfit(p),mounts:[{remaining:0},{},{},{}]};
  assert.equal(recommendTraining(r,p),null);
  assert.equal(recommendTraining({...r,redlines:4},p),'tr-01');
  p.clearedStages.push(2);assert.equal(recommendTraining(r,p),'tr-03');
});

test('a quick replay or disabled tutorials omit instruction without losing earned marks',()=>{
  const p=unlocked();
  function calls(){
    const a=[],r=new ContractSortie(trainingStage('tr-01',p),outfit(p));
    flyTraining(r,true,e=>{if(e.type==='radio')a.push(e.key);});
    return a;
  }
  assert.equal(calls()[0],'gdn-in01');
  p.tutorial.mode='off';assert.deepEqual(calls(),[]);
  settle(p,ledger('tr-01','firstpass'));
  p.tutorial.mode='auto';assert.deepEqual(calls(),[]);
  p.tutorial.mode='always';assert.equal(calls()[0],'gdn-in01');
});
