import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
process.env.RAVEN_SERIES='return';
const {openLogbook,entryLine,logbookKey,dayAway,skipStreak}=await import('../dist/src/raven/logbook.mjs');
const edition=(await import('../dist/src/raven/edition.mjs')).default;
const {contracts}=await import('../dist/src/raven/season.mjs');
const {recaps}=await import('../dist/src/raven/return-log.mjs');
const {recapLines}=await import('../dist/src/raven/port-call.mjs');
const {Hangar}=await import('../dist/src/raven/hangar.mjs');
const profile=await import('../dist/src/raven/profile.mjs');
const {freshProfile,loadProfile,saveKey,settle,finishCrossing,passCrossing,crossingReward,voyageClears,unflown,partForSale,trainingAvailable,resolveEndingRoute}=profile;
const {parts}=await import('../dist/src/raven/parts.mjs');

const memory=(seed={})=>{
  const data=new Map(Object.entries(seed));
  return {data,getItem:k=>data.has(k)?data.get(k):null,setItem(k,v){data.set(k,String(v));},removeItem(k){data.delete(k);},
    get length(){return data.size;},key(i){return [...data.keys()][i]??null;}};
};
const decisionOf={10:'act2-frontier',17:'act3-frontier',23:'act4-frontier'};
const win=(p,n,id='run/'+n)=>{
  assert.ok(settle(p,{id,contractId:n,score:85,grade:'A',time:200,kills:8,net:1000}),'win '+n);
  assert.ok(finishCrossing(p,n,n>=24?resolveEndingRoute(p):decisionOf[n]??null,decisionOf[n]??null),'leg '+n);
};
const upTo=(n,p=freshProfile())=>{for(let i=1;i<=n;i++)win(p,i);return p;};
const reload=p=>loadProfile({getItem:k=>k===saveKey?JSON.stringify(p):null});
const engineProfile=()=>({frame:'commander',credits:0,paidRuns:[],campaign:{completed:[],records:{}},clears:0,muted:false,levels:{}});

test('Logbook | the gap since the last visit, and nothing else, survives a set-back clock and a broken note',()=>{
  const db=memory(),book=openLogbook(db),t=1_766_000_000_000;
  assert.equal(book.visit(t),0);
  assert.equal(book.visit(t+dayAway),dayAway);
  assert.equal(book.visit(t),0);
  db.setItem(logbookKey,'{broken');
  assert.equal(openLogbook(db).visit(t),0);
  assert.doesNotThrow(()=>openLogbook(null).visit(t));
  assert.doesNotThrow(()=>openLogbook({getItem(){throw 1;},setItem(){throw 1;}}).visit(t));
});

test('Logbook | the headset line tells success, the failed stage, and where a frozen entry stopped',()=>{
  const db=memory(),book=openLogbook(db),t=new Date(2026,11,23,14,5).getTime();
  assert.equal(entryLine(book.vr),'');
  book.vrStep(1,t);book.vrStep(2,t+300);book.vrStep(3,t+900);
  assert.equal(entryLine(openLogbook(db).vr),'지난 VR 진입: 화면 연결 단계에서 멈춤 · 12월 23일 14:05');
  book.vrStep(4,t+1200);book.vrEnd({ok:true},t+3400);
  assert.equal(entryLine(book.vr),'지난 VR 진입: 성공 · 3.4초 · 12월 23일 14:05');
  book.vrStep(1,t);book.vrStep(2,t+100);book.vrEnd({ok:false,reason:'graphics'},t+500);
  assert.equal(entryLine(book.vr),'지난 VR 진입: 실패 · 그래픽 연결 실패 · 그래픽 준비 단계 · 12월 23일 14:05');
});

test('Recap | every chapter up to 29 and every decision and route has two or three short lines',()=>{
  for(const c of contracts.slice(0,29)){
    const variants=c.routes?Object.values(c.routes):c.branches?.length?c.branches:[null];
    for(const branch of variants){
      const lines=recapLines(c,branch);
      assert.ok(lines?.length>=2&&lines.length<=3,'chapter '+c.number+' '+(branch?.id??branch?.code??''));
      for(const line of lines)assert.ok(line.length<=48&&/[.]$/.test(line),c.number+': '+line);
    }
  }
  assert.equal(recaps[30],undefined);
});

function hangarFor(p){
  const h=new Hangar(()=>p,n=>n===1||voyageClears(p).includes(n-1),()=>true,()=>true,()=>true,memory());
  h.unified=true;return h;
}
const env={busy:()=>false,cue(){},draw(){},pulse(){},now:()=>0,reduced:()=>true,parked:()=>false,checkpointFor:()=>false};
test('Recap | a day away brings the last chapter, then the usual arrival; it is not repeated',()=>{
  const p=upTo(10);p.act1Shown=true;p.actsShown=[1,2,3,4,5];delete p.trainingNotice;
  const h=hangarFor(p);
  h.begin();assert.ok(!h.state.id?.recap);
  h.pendingRecap=true;h.begin();
  assert.deepEqual(h.state.id,{recap:10});
  const card=h.rawCard({});
  assert.equal(card.title,'[프론티어] 중계탑 통신 방어');
  assert.equal(card.message,recaps[10]['act2-frontier'].join('\n'));
  assert.match(card.facts[0].value,/^11/);
  // The title screen and the headset both start the hangar again: an unread card is still there.
  h.begin();assert.deepEqual(h.state.id,{recap:10});
  h.handle({action:'act1/close'},env);
  assert.ok(!h.state.id?.recap);
  h.begin();assert.ok(!h.state.id?.recap);
  h.pendingRecap=true;h.begin();h.handle({action:'act1/orders'},env);
  assert.equal(h.state.screen,'operations');
  const fresh=hangarFor(freshProfile());fresh.pendingRecap=true;fresh.begin();
  assert.ok(!fresh.state.id?.recap);
});

test('Skip | the way forward opens, nothing is paid, and the first real win is still the first clear',()=>{
  let p=upTo(4);
  const before={credits:p.credits,b:p.b,reward:crossingReward(p,5)};
  assert.ok(before.reward>0);
  assert.equal(passCrossing(p,7),false);assert.equal(passCrossing(p,4),false);
  assert.ok(passCrossing(p,5,null,null));
  p=reload(p);
  assert.deepEqual(p.skipped,[5]);
  assert.deepEqual([p.credits,p.b],[before.credits,before.b]);
  assert.ok(voyageClears(p).includes(5));
  assert.equal(p.contracts[5].best,null);assert.equal(p.stageRanks[5],undefined);
  assert.ok(trainingAvailable(p,'tr-06')||trainingAvailable(p,'tr-05'));
  const tier=Object.values(parts).find(item=>item.tier===5&&!item.unlock&&!item.pending);
  if(tier)assert.ok(partForSale(p,tier));
  assert.ok(unflown(p,5));assert.equal(crossingReward(p,5),before.reward);
  win(p,6);
  assert.ok(settle(p,{id:'real/5',contractId:5,score:70,grade:'B',time:300,kills:5,net:500}));
  p=reload(p);
  assert.equal(p.skipped,undefined);assert.equal(p.contracts[5].clears,1);
  assert.equal(p.clearedStages.filter(n=>n===5).length,1);
  assert.equal(crossingReward(p,5),0);
});

test('Skip | decisions and routes follow the branch being flown, and the finale is always flown',()=>{
  let p=upTo(9);
  assert.ok(passCrossing(p,10,'act2-sovereign','act2-sovereign'));
  assert.ok(p.altBranchesCleared.includes('act2-sovereign'));
  for(let n=11;n<=22;n++)win(p,n);
  assert.ok(passCrossing(p,23,'act4-sovereign','act4-sovereign'));
  assert.equal(resolveEndingRoute(p),'sovereign');
  p=reload(p);
  assert.equal(passCrossing(p,24,'frontier',null),false);
  assert.ok(!p.clearedStages.includes(24)&&!p.skipped?.includes(24),'a refused pass leaves no trace');
  for(let n=24;n<30;n++)assert.ok(passCrossing(p,n,'sovereign',null),'pass '+n);
  assert.equal(passCrossing(p,30,'sovereign',null),false);
  win(p,30);
  p=reload(p);
  assert.equal(p.loopCount,2);assert.deepEqual(p.voyage,[]);
  // Never won: the first-clear reward still waits on the next voyage.
  for(let n=24;n<30;n++)assert.ok(unflown(p,n)&&crossingReward(p,n)===(contracts[n-1].campaignB??0));
});

test('Skip | five defeats in a row on the chapter ahead offer it; replays, a win and a skip end the count',()=>{
  const saved=upTo(2),db=memory({[saveKey]:JSON.stringify(saved)});
  const e=edition.open(db),stage=e=>edition.stages[e-1],fly=n=>{
    const run=e.sortie(stage(n),null,{});return run;
  };
  const lose=n=>{const run=fly(n);run.status='lost';e.failure(run);return run;};
  for(let i=0;i<skipStreak-1;i++)assert.equal(e.skipOffered(lose(3)),false,'loss '+(i+1));
  for(let i=0;i<8;i++)assert.equal(e.skipOffered(lose(1)),false,'a replay is not counted');
  const fifth=lose(3);
  assert.equal(e.skipOffered(fifth),true);
  assert.equal(e.skipOffered({...fifth,status:'active',stage:fifth.stage}),false);
  const eng=engineProfile();
  assert.equal(e.skipChapter(eng,fifth),true);
  assert.equal(e.skipChapter(eng,fifth),false,'only once');
  const p=loadProfile(db);
  assert.deepEqual(p.skipped,[3]);assert.ok(p.clearedStages.includes(3));
  assert.equal(p.credits,saved.credits);
  assert.equal(e.hangar.pendingNotice,4);
  assert.equal(e.latestStage().episode,4);
  assert.equal(openLogbook(db).losses(3),0);
  assert.equal(e.skipOffered(lose(4)),false);
});

test('Frame waits | a page or headset that stops drawing holds each preparation wait for a moment only',async()=>{
  const {nextSlot}=await import('../dist/src/render/frame-budget.mjs');
  const native=globalThis.requestAnimationFrame;globalThis.requestAnimationFrame=()=>0;
  try{
    const t=performance.now();
    for(let i=0;i<3;i++)await nextSlot(120);
    assert.ok(performance.now()-t<600);
  }finally{if(native)globalThis.requestAnimationFrame=native;else delete globalThis.requestAnimationFrame;}
  const skin=readFileSync(new URL('../dist/src/raven/quay-skin.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(skin,/requestAnimationFrame/);
  const xr=readFileSync(new URL('../dist/src/render/xr-resources.mjs',import.meta.url),'utf8');
  assert.match(xr,/timer=setTimeout\(finish,limit\)/);
  const limit=Number(/frameLimit=(\d+)/.exec(xr)[1]);
  // One wait before the warm-up and one per eye, next to the three texture gaps.
  assert.ok(limit*3+120*3<=1200&&limit*3<1000,'waits add up to '+limit*3);
});

test('진입 준비는 화면 갱신이 한 번 끊긴 뒤부터 기다리지 않는다',async()=>{
  const {pace,workBudget,frameSubmitted}=await import('../dist/src/render/frame-budget.mjs');
  const spin=ms=>{const t=performance.now();while(performance.now()-t<ms);};
  frameSubmitted();
  const start=performance.now();
  // Forty units of six milliseconds with no frame ever submitted: one full wait, then plain yields.
  for(let i=0;i<40;i++){await pace();spin(6);}
  const spent=performance.now()-start;
  assert.ok(workBudget.starved,'끊김을 알아챔');
  assert.ok(spent<240+150+400,'기다림 합계 '+Math.round(spent)+'ms');
  frameSubmitted();
  assert.equal(workBudget.starved,false,'화면이 돌아오면 원래대로');
});
