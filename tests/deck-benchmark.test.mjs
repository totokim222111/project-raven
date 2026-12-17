import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const {default:edition}=await import('../dist/src/raven/edition.mjs');
const {arenaRoster,hiddenArenaRoster}=await import('../dist/src/raven/season.mjs');
const {standing}=await import('../dist/src/raven/benchmark.mjs');
const {freshProfile,saveKey,arenaAvailable,settle,upgradeCap,upgradeKeys,crossingReward,upgrade}=await import('../dist/src/raven/profile.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {Hangar}=await import('../dist/src/raven/hangar.mjs');
const env={now:()=>0,cue(){},draw(){},busy:()=>false,parked:()=>false};
function setup(lap,overrides={}){
 const p=Object.assign(freshProfile(),{loopCount:lap,clearedStages:Array.from({length:30},(_,i)=>1+i),actsShown:[1,2,3,4],act1Shown:true},overrides);
 Object.assign(p.unlocks,{arenaD:true,arenaA05Qwen:true,guardrailChallenge2:true});
 const db=new Map([[saveKey,JSON.stringify(p)]]);
 const api=edition.open({getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)},false,()=>true);
 const h=api.hangar;h.unified=true;
 return {api,h,p:h.profile()};
}
test('all licensed voyage clips, including numeric lesson and pier IDs, resolve as individual Ogg recordings',async t=>{
 const {RadioPlayback}=await import('../dist/src/engine/radio-playback.mjs');
 const {readFile}=await import('node:fs/promises');
 const {takeLengths,guidance,notices}=await import('../dist/src/raven/return-log.mjs');
 const deck=new RadioPlayback(null,null,new Set(),null);
 t.mock.method(globalThis,'fetch',async url=>{
   assert.match(url,/^\.\/assets\/sounding\/radio\/[a-z0-9-]+\.ogg$/);
   return new Response(await readFile(new URL('../dist/'+url.slice(2),import.meta.url)));
 });
 assert.equal(Object.keys(notices).length,30);
 for(const [,id] of [...Object.values(guidance),...Object.values(notices)])assert.ok(takeLengths[id]>0,id);
 for(const id of Object.keys(takeLengths)){
   const bytes=await deck.read(id);
   assert.equal(Buffer.from(bytes).subarray(0,4).toString(),'OggS',id);
 }
});
test('cumulative campaign and bench awards exactly fund three caps and both repair tracks',()=>{
 const p=freshProfile();
 for(const lap of [1,2,3]){
   p.loopCount=lap;p.voyage=[];p.rewardedLegs=[];
   for(let i=1;i<=30;i++){
     p.b+=crossingReward(p,i);p.voyage.push(i);p.contracts[i]={clears:lap};assert.equal(crossingReward(p,i),0);
   }
   const ladder=lap===1?arenaRoster.filter(e=>e.grade!=='S'):lap===2?arenaRoster.filter(e=>e.grade==='S'):hiddenArenaRoster;
   p.b+=ladder.reduce((s,e)=>s+e.b,0);
   for(const k of upgradeKeys){while(upgrade(p,k)){}assert.equal(p.up[k],upgradeCap(p,k));}
   assert.equal(p.b,0);
 }
});
test('D through A, S and private records gate list, selection, settlement, replay and rank',()=>{
 for(const lap of [1,2,3]){
   const {p,h}=setup(lap);
   h.restoreTab('arena');
   const allowed=r=>h.rows().some(x=>x.action==='duel/'+r);
   assert.equal(allowed(2),lap>=2);assert.equal(allowed('H-01'),lap===3);
   assert.equal(arenaAvailable(p,2),lap>=2);assert.equal(arenaAvailable(p,1),false);
   assert.equal(arenaAvailable(p,'H-07'),lap===3);
   assert.equal(settle(p,{id:'new',arenaRank:2}),lap>=2);
   assert.equal(settle(p,{id:'second',arenaRank:1}),lap>=2);
   if(lap>=2){assert.equal(standing(p),'S등급 · 1위');assert.equal(p.b,600);settle(p,{id:'retry',arenaRank:1});assert.equal(p.b,600);}
 }
});
test('first use opens a single guide over the destination and new lessons focus the correct course',()=>{
 const {h,p}=setup(1);
 for(const [section,sub,key] of [['arena',null,'bench-intro'],['management','upgrade','tune-intro']]){
   h.selectSection(section,env,sub);
   assert.equal(h.state.id.guide,key);assert.ok(h.card().message);
   h.submit({key:'confirm'},env);assert.equal(h.state.screen,sub??section);
   h.selectSection(section,env,sub);assert.equal(h.state.screen,sub??section);
 }
 for(let n=1;n<=6;n++){
   p.trainingNotice=n;h.begin(true);assert.equal(h.state.id.guide,'class-'+n);
   assert.match(h.card().kicker,/도선/);assert.match(h.card().voice,/^sounding-class-/);h.submit({key:'confirm'},env);
   assert.equal(h.state.act,'training');assert.equal(h.rows()[h.state.row].action,'training/tr-0'+[0,1,3,5,6,7,8][n]);
   h.begin(true);assert.notEqual(h.state.screen,'act1');
 }
});
test('simulated opponents have data; playback holds both pilots before a separate countdown',()=>{
 const {h}=setup(3);
 for(const e of [...arenaRoster,...hiddenArenaRoster]){
   const s=h.arenaData(e);assert.ok(s.benchmark?.hint,e.id);assert.match(s.benchmark.take,/^sounding-bench-/);
   const r=new ContractSortie(s,outfit(freshProfile()));
   const before=r.time,ap=r.actor.hp;for(let i=0;i<90;i++)r.step({...idleInput(),z:1},1/60);
   assert.ok(r.benchBrief);assert.equal(r.arenaCountdown,3);assert.equal(r.time,before);
   assert.equal(r.actor.hp,ap);assert.equal(r.comms.onAir?.speaker,'도선');
   for(let i=0;i<1100;i++)r.step(idleInput(),1/60);
   assert.equal(r.arenaCountdown,0);assert.ok(r.time>before);
 }
});
