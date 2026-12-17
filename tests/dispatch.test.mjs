import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
process.env.RAVEN_SERIES='return';
const {default:edition}=await import('../dist/src/raven/edition.mjs');
const {contracts}=await import('../dist/src/raven/season.mjs');
const {notices,takeLengths}=await import('../dist/src/raven/return-log.mjs');
const {defaultBindings,setPadFamily}=await import('../dist/src/engine/bindings.mjs');
const {flightHint,titleInstructions}=await import('../dist/src/raven/dispatch.mjs');
const {freshProfile,saveKey}=await import('../dist/src/raven/profile.mjs');
const {stages}=await import('../dist/src/raven/missions.mjs');

function setUp(n,lap=1){
  const p=Object.assign(freshProfile(),{loopCount:lap,clearedStages:Array.from({length:n-1},(_,i)=>i+1),act1Shown:true,actsShown:[1,2,3,4]});
  p.training.introduced=true;
  if(lap===3){p.endingsUnlocked=['frontier','sovereign'];if(n>=23)p.altBranchesCleared=['act3-doseon-trace'];}
  const memory=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
  const app=edition.open(db,false,()=>true);
  app.hangar.unified=true;
  return app;
}
test('Loading follows active bindings, controller glyphs, retry and XR',()=>{
  const b=defaultBindings(true);
  assert.match(flightHint({episode:1},'key',b),/W A S D/);
  b.key.qb=['KeyM'];b.pad.qb=3;setPadFamily(b,'ps');
  assert.match(flightHint({episode:6},'key',b),/^M/);
  assert.match(flightHint({episode:1},'pad',b,true),/^△/);
  assert.match(titleInstructions('pad',b),/×.*○/);
  setPadFamily(b,'xbox');
  assert.match(titleInstructions('pad',b),/A.*B/);
  assert.match(flightHint({episode:18},'xr',b),/^오른손 A/);
  assert.match(flightHint({episode:17},'touch',b),/스캔/);
});
test('All arrivals have a subtitle and only approved published takes are referenced',()=>{
  for(let i=2;i<=30;i++){
    const [text,take]=notices[i];
    assert.ok(text.length>8&&text.length<=55);
    if(take){
      assert.ok(takeLengths[take]>0);
      assert.ok(existsSync(new URL('../dist/assets/sounding/radio/'+take.slice(9)+'.ogg',import.meta.url)));
    }
  }
});
test('The true route stays hidden on both normal voyages',()=>{
  for(const n of [10,17,23])for(const lap of [1,2,3]){
    const h=setUp(n,lap).hangar;
    h.pendingNotice=n;h.begin(true);
    const card=h.card();
    assert.equal(card.notice,true);
    assert.equal(card.facts.length,lap===3&&n!==10?3:2,n+' lap '+lap);
    assert.equal(card.facts.some(f=>f.offer.includes('doseon')),lap===3&&n!==10);
    h.handle({key:'confirm'},{busy:()=>false,cue(){},draw(){}});
    assert.equal(h.state.screen,'operations');
    assert.equal(h.card().mission.title,contracts[n-1].branches[0].title);
    h.begin(true);assert.notEqual(h.state.screen,'act1');
  }
});
test('The same later port reports different events on all three routes',async()=>{
  const {situation}=await import('../dist/src/raven/port-call.mjs');
  for(const c of contracts.slice(23)){
    const causes=Object.values(c.routes).map(b=>situation(c,b));
    assert.ok(causes.every(Boolean));assert.equal(new Set(causes).size,3);
  }
});
test('A settled victory supplies the next dispatch only once',()=>{
  const app=setUp(16),run=app.sortie(stages[15]);
  const flight={campaign:{records:{}},paidRuns:[]};
  run.status='won';run.time=93;
  assert.ok(app.settle(flight,run));
  app.hangar.begin(true);
  assert.equal(app.hangar.card().message,notices[17][0]);
  app.hangar.handle({key:'back'},{busy:()=>false,cue(){},draw(){}});
  app.hangar.begin(true);assert.notEqual(app.hangar.state.screen,'act1');
});
test('Six boss entries are ordered around existing service stops',()=>{
  let count=0;
  for(const n of [21,23,27,28]){
    const stage=stages[n-1];
    assert.ok(stage.compatibleCheckpointLayouts.length);
    for(const cp of stage.checkpoints.filter(p=>p.beforeWave)){
      assert.ok(stage.waves.some(w=>w.id===cp.beforeWave));
      assert.ok(!cp.afterService);count++;
    }
  }
  assert.equal(count,6);
  assert.deepEqual(stages[27].checkpoints.map(p=>p.id),['approach-sea-28-t1','anchor-sherpa','approach-sea-28-f2']);
});
