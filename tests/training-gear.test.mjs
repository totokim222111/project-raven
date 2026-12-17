import assert from 'node:assert/strict';
import test from 'node:test';
import {freshProfile,loadProfile,saveKey,settle,trainingParts,trainingIds,trainingReward,trainingCredits,
        unitsOwned,sellPart,purchase,unitPrice,partRefund,partForSale} from '../dist/src/raven/profile.mjs';
import {catalog,maxUnits,slots} from '../dist/src/raven/parts.mjs';
import {Hangar} from '../dist/src/raven/hangar.mjs';
import {consoleParts,partSlots,consoleEquipment} from '../dist/src/raven/parts-bench.mjs';

function base(n=1){
  const p=freshProfile();
  for(let i=1;i<=n;i++)assert.ok(settle(p,{id:'clear-'+i,contractId:i,net:800000,score:1}));
  return p;
}
function pass(p,id,r='first'){return settle(p,{trainingId:id,id:id+'-'+r,time:48,passed:true});}
function reload(p){return loadProfile({getItem:key=>key===saveKey?JSON.stringify(p):null});}
function hangar(p,write=()=>true){
  const view=new Hangar(()=>p,()=>true,write,()=>{},()=>{},null);
  view.unified=true;view.begin(true);
  const env={now:()=>16,busy:()=>false,reduced:()=>true,parked:()=>false,cue:()=>{},draw:()=>{}};
  return {view,dispatch:command=>view.submit(command,env)};
}
test('every first pass grants usable gear once, including after saving and re-opening',()=>{
  let p=base(6),original={...p.assembly};
  assert.equal(new Set(Object.values(trainingParts)).size,8);
  for(const id of trainingIds){
    const part=trainingParts[id],before=unitsOwned(p,part),cr=p.credits;
    assert.ok(catalog[part]?.allowed.length&&!catalog[part]?.pending);
    assert.ok(pass(p,id));
    assert.equal(unitsOwned(p,part),before+1);
    assert.equal(p.credits,cr+(trainingCredits[id]??0));
    assert.equal(p.training.grants[id],'unit');
    assert.equal(partRefund(p,part).price,0);
    assert.equal(sellPart(p,part),false);
    p=reload(p);
    assert.deepEqual(trainingReward(p,id),{credits:0});
    assert.ok(pass(p,id,'again'));
    assert.equal(unitsOwned(p,part),before+1);
    assert.equal(p.credits,cr+(trainingCredits[id]??0));
    assert.deepEqual(p.assembly,original);
  }
});
test('the last paid spare remains refundable, the free item cannot be sold',()=>{
  let p=base();
  assert.ok(purchase(p,'fl-02'));assert.ok(pass(p,'tr-02'));
  p=reload(p);
  assert.equal(unitsOwned(p,'fl-02'),2);
  assert.ok(sellPart(p,'fl-02'));
  assert.equal(sellPart(p,'fl-02'),false);
  assert.equal(unitsOwned(reload(p),'fl-02'),1);
});
test('a full inventory turns each grant into the quoted value without replaying it',()=>{
  for(const id of trainingIds){
    let p=base(6),part=trainingParts[id];
    const limit=maxUnits(catalog[part]);
    while(unitsOwned(p,part)<limit)assert.ok(purchase(p,part));
    const cr=p.credits,bonus=unitPrice(p,part);
    assert.ok(bonus>0);
    assert.equal(trainingReward(p,id).replacement,bonus);
    assert.ok(pass(p,id));
    p=reload(p);
    assert.equal(unitsOwned(p,part),limit);
    assert.equal(p.training.grants[id],'credits');
    assert.equal(p.credits,cr+bonus+(trainingCredits[id]??0));
    assert.ok(pass(p,id,'again'));
    assert.equal(reload(p).credits,p.credits);
  }
});
test('old stipend-only records gain just the missing equipment and full-cap substitution',()=>{
  const old=base();
  assert.ok(purchase(old,'gr-01'));
  for(const id of ['tr-02','tr-03','tr-06']){
    old.training.rewarded.push(id);
    old.training.records[id]={clears:1,best:46,passed:true};
  }
  const current=reload(old),again=reload(current);
  assert.equal(current.credits,old.credits+catalog['gr-01'].price);
  assert.deepEqual(current.training.grants,{'tr-02':'unit','tr-03':'credits','tr-06':'unit'});
  assert.deepEqual(again.inventory,current.inventory);
  assert.equal(again.credits,current.credits);
  assert.deepEqual(again.partPayments,current.partPayments);
  assert.equal(unitsOwned(again,'tps-02'),1);
});
test('orientation on first return and act 1 at chapter 6 each open the first unfinished course once',()=>{
  for(const stage of [1,6]){
    const p=base(stage);
    if(stage===6)pass(p,'tr-01');
    const {view,dispatch}=hangar(p);
    assert.equal(view.state.screen,'act1');
    assert.equal(view.card().buttons[0].action,'act1/training');
    dispatch({key:'confirm'});
    assert.equal(view.state.screen,'operations');
    assert.equal(view.state.act,'training');
    assert.equal(view.card().training,stage===1?'tr-01':'tr-02');
    assert.equal(Boolean(p.act1Shown),stage===6);
    assert.equal(p.training.introduced,true);
    view.begin(true);assert.notEqual(view.state.screen,'act1');
  }
});
test('orientation is dismissible by keyboard, and a failed write does not consume it',()=>{
  for(const write of [true,false]){
    const p=base(6),{view,dispatch}=hangar(p,()=>write);
    dispatch({key:'right'});dispatch({key:'confirm'});
    assert.notEqual(view.state.act,'training');
    assert.equal(Boolean(p.act1Shown),write);
    if(!write)assert.ok(view.state.note);
    view.begin(true);
    assert.equal(view.state.screen==='act1',!write);
  }
});
test('no inaccessible equipment appears in console, prices or slot counts, including the XR list',()=>{
  for(const stage of [0,1,2,3,6,8,14,20]){
    const p=base(stage);
    for(const row of partSlots(p,'shop')){
      const rows=consoleParts(p,{screen:'shop'},row.id);
      assert.equal(rows.length,row.count,row.id+' at '+stage);
      if(!stage)assert.equal(rows.length,0);
      for(const item of rows){
        assert.ok(!item.gate&&item.status!=='잠김'&&!catalog[item.id].pending);
        assert.ok(partForSale(p,catalog[item.id]));
      }
    }
    if(stage===3)assert.equal(consoleParts(p,{screen:'shop'},'ra').length,14);
  }
  const p=base();p.credits=0;
  const e=consoleEquipment(p,{screen:'shop',slot:0,affordable:true},{rows:4,columns:2,stats:5});
  assert.equal(e.listCount,0);assert.ok(e.empty);
  assert.equal(e.detail,null);assert.ok(!e.strip?.confirm);
  assert.ok(slots.length>=10);
});
test('the awarded item opens on the correct mount, without replacing a current part on preview',()=>{
  for(const id of trainingIds){
    const p=base(6),before={...p.assembly};
    pass(p,id);const {view,dispatch}=hangar(p);
    view.begin(true,id);
    assert.equal(view.card().received,trainingParts[id]);
    dispatch({action:'adjust'});
    assert.equal(view.state.screen,'assembly');
    const card=view.card().equipment;
    assert.equal(card.selected,trainingParts[id]);
    assert.ok(catalog[trainingParts[id]].allowed.includes(card.slot));
    if(id==='tr-01')assert.equal(card.slot,'ls');
    assert.deepEqual(p.assembly,before);
  }
});
