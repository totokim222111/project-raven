import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const P=await import('../dist/src/raven/profile.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {stages}=await import('../dist/src/raven/missions.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {trainingStage}=await import('../dist/src/raven/training.mjs');
const {Hangar}=await import('../dist/src/raven/hangar.mjs');
const {launchCheck}=await import('../dist/src/raven/parts-bench.mjs');
const {recordLoss,lossWindow}=await import('../dist/src/raven/flight-record.mjs');
const reload=p=>P.loadProfile({getItem:key=>key===P.saveKey?JSON.stringify(p):null});
function pilot(){
  const p=P.freshProfile();
  for(let i=1;i<=6;i++)P.settle(p,{contractId:i,id:'c'+i,score:1,net:500000});
  return p;
}
test('both B tracks survive reload, respect limits and preserve lifetime B and older saves',()=>{
  const p=pilot();p.b=800;
  delete p.up.repair;delete p.up.kits;
  const x=reload(p);assert.deepEqual(x.up,{atk:0,hp:0,def:0});
  assert.equal(P.repairAmount(x),3500);assert.equal(P.repairCapacity(x),3);
  const start=P.earnedB(x);
  for(const [key,max] of [['repair',5],['kits',2]]){
    for(let k=0;k<max;k++)assert.ok(P.upgrade(x,key));
    assert.equal(P.upgrade(x,key),false);
  }
  const y=reload(x);
  assert.deepEqual(y.up,x.up);assert.equal(y.b,100);assert.equal(P.earnedB(y),start);
  assert.equal(P.repairAmount(y),4750);assert.equal(P.repairCapacity(y),5);
  const run=new ContractSortie(stages[0],outfit(y));
  run.actor.hp=100;run.step({...idleInput(),repair:true},1/60);
  assert.equal(run.actor.hp,4850);assert.equal(run.actor.repair,4);
  y.inventory.push('os-exp','os-res');
  assert.equal(P.repairCapacity(y),6);assert.equal(P.repairAmount(y),6050);
  assert.equal(P.upgrade(P.freshProfile(),'kits'),false);
});
test('all eight lessons override an overweight build without modifying the owned equipment or perks',()=>{
  const p=pilot();
  Object.assign(p.assembly,{ra:'rs-01',la:'wh-01',rs:'msl-20',ls:'fm-03',fcs:'att-s1',head:'hd-06',arms:'ar-10',core:'cr-18',os:'os-crit'});
  Object.assign(p.up,{atk:8,hp:9,def:10,repair:5,kits:2});
  p.inventory.push('os-exp','os-res');p.unlocks.electronicResistance=true;
  assert.equal(launchCheck(p).weight,true);
  const before=structuredClone(p),h=new Hangar(()=>p,()=>true,()=>true,()=>true,()=>true);
  h.unified=true;
  const state=h.restoreTab('operations');state.act='training';state.page=0;
  for(const [i,id] of P.trainingIds.entries()){
    state.row=i;
    for(const spatial of [false,true]){
      const card=h.card({spatial});
      assert.equal(card.training,id);const start=card.buttons.find(row=>row.action==='confirm');
      assert.ok(start&&!start.blocked&&!start.disabled,id);
      assert.equal(card.buttons.some(row=>row.action==='adjust'),false);
    }
    const stage=trainingStage(id,p),r=new ContractSortie(stage,outfit(p)),b=r.frame.build;
    const other=new ContractSortie(trainingStage(id,P.freshProfile()),outfit(P.freshProfile()));
    assert.deepEqual(b,other.frame.build);
    assert.equal(r.actor.maxHp,other.actor.maxHp);
    assert.equal(r.actor.repair,3);assert.equal(r.frame.repairAP,3500);
    assert.equal(r.frame.tetrapod,id==='tr-08');
    if(id==='tr-07')assert.deepEqual([b.assembly.ra,b.assembly.la],[null,'jb-01']);
    if(id==='tr-05')assert.deepEqual([b.assembly.ra,b.assembly.la,b.assembly.rs],['tk-01','jb-01','api-4']);
    assert.equal(launchCheck(stage.loaner).reason,'');
  }
  assert.deepEqual(p,before);
});
test('loss tape combines simultaneous hits, excludes expired frames and starts empty on retry',()=>{
  const r={time:0};
  recordLoss(r,800,null,'rapid');r.time=5;
  recordLoss(r,70,null,'rapid');recordLoss(r,120,null,'beam',true);
  r.time=6;recordLoss(r,9,{spec:{name:'기동대'}},'enemy');
  const trace=lossWindow(r);
  assert.equal(trace.total,999);assert.equal(trace.loss,199);assert.equal(trace.stagger,120);
  assert.equal(trace.last,'기동대');assert.deepEqual(trace.bins.map(b=>b.loss),[0,0,0,0,190,9]);
  assert.equal(lossWindow({time:0}),null);
});
