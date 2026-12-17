import test from 'node:test';
import assert from 'node:assert/strict';
import edition from '../dist/src/raven/edition.mjs';
import {canOwnMore,changeCampaign,freshProfile,loadProfile,premigrationKey,purchase,equip,saveKey,backupKey,sellPart,
  unitPrice,unitsFitted,unitsOwned,unitsSpare,displacedSlot} from '../dist/src/raven/profile.mjs';
import {catalog,maxUnits,starters} from '../dist/src/raven/parts.mjs';
import {actionStrip,consoleParts,partList} from '../dist/src/raven/parts-bench.mjs';
import {actionStripMarkup,comparisonMarkup} from '../dist/src/raven/part-panels.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {report} from '../dist/src/raven/profile.mjs';

// HANGAR-SHOP. Choosing, buying and fitting finish in the list strip; the detail column is information only.
// Weapons are owned in units: each fitted hardpoint uses one, up to two per weapon.

function open({xr=false,credits=600000,cleared=[1,2,3],override={}}={}){
  const p={...freshProfile(),credits,b:120,clearedStages:cleared,arenaCleared:[18,17,16,13,12],...override};
  const memory=new Map([[saveKey,JSON.stringify(p)],['project-raven.flight.super-ai-wars.gulf-sortie.v1',JSON.stringify({frame:'commander',quality:'low'})]]);
  const db={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
  const app=edition.open(db,false,()=>{}),hangar=app.hangar,sounds=[];
  const env={xr,now:()=>0,reduced:()=>true,busy:()=>false,cue:s=>sounds.push(s),draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
  hangar.unified=true;hangar.begin();
  let presses=0;
  return {hangar,sounds,memory,
    action:(a,source='touch')=>{presses++;hangar.submit({action:a,source},env);},
    key:(k,source='key')=>{presses++;hangar.submit({key:k,source},env);},
    presses:()=>presses,reset:()=>{presses=0;},
    e:()=>hangar.card().equipment,save:()=>JSON.parse(memory.get(saveKey))};
}
const pair=strip=>strip.controls.map(row=>row.action);
globalThis.Path2D??=class{moveTo(){}lineTo(){}arc(){}arcTo(){}closePath(){}quadraticCurveTo(){}roundRect(){}rect(){}bezierCurveTo(){}};
globalThis.document??={fonts:{load:()=>Promise.resolve()}};
// Hangul advances about 0.82 em, Latin about 0.55 em, as in the FLOW-FIX board test.
function boardContext(){
  const px=t=>Number(/(\d+(?:\.\d+)?)px/.exec(t.font??'40px')?.[1]??40);
  return new Proxy({},{get:(t,k)=>k==='measureText'?text=>{
    const w=Array.from(String(text)).reduce((sum,ch)=>sum+px(t)*(/[가-힣]/u.test(ch)?.82:.55),0);
    return {width:w,actualBoundingBoxAscent:px(t)*.78,actualBoundingBoxDescent:px(t)*.02,actualBoundingBoxLeft:0,actualBoundingBoxRight:w};}:
    k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
}

test('the strip picks the primary and secondary action from the chosen part state',()=>{
  const p={...freshProfile(),credits:600000,clearedStages:[1,2,3],contracts:{1:{clears:1},2:{clears:1}}};
  p.inventory.push('fl-02','api-6');p.partPayments={'fl-02':[52000],'api-6':[64000]};
  const strip=(slot,id,mode='shop',state={})=>actionStrip(p,{screen:mode,...state},mode,slot,{id});
  assert.deepEqual(pair(strip('ra','cot-01')),['purchase-install','purchase']);
  assert.equal(strip('ra','cot-01').line,'COT-01 · 78,000 CR → 잔액 522,000');
  assert.deepEqual(pair(strip('ra','fl-02','assembly')),['install','sell']);
  p.assembly.ra='fl-02';
  const fitted=strip('ra','fl-02','assembly');
  assert.deepEqual(pair(fitted),['remove','sell']);
  assert.deepEqual([fitted.secondary.disabled,fitted.secondary.reason],[true,'해제 뒤 판매']);
  assert.deepEqual(pair(strip('ls','api-4','assembly')),['purchase-install','move']);
  assert.equal(strip('ls','api-4').secondary.from,'오른어깨');
  assert.deepEqual(pair(strip('ra','fl-02','sell')),['sell']);
  assert.deepEqual([strip('ra','fl-02','sell').amount,strip('ra','fl-02','sell').primary.disabled],[52000,true]);
  p.credits=20000;
  const short=strip('ra','cot-01');
  assert.deepEqual([short.primary.label,short.primary.disabled,short.secondary],['58,000 CR 부족',true,null]);
  assert.deepEqual(pair(strip('ls','api-4')),['purchase-install','move']);
  assert.equal(strip('ls','api-4').primary.disabled,true);
});

test('choose once and confirm twice buys and fits on the list board, with no board change',()=>{
  for(const xr of [false,true]){
    const {action,e,save,presses,reset}=open({xr});
    action('section/shop');action('slot/ra');reset();
    action('part/cot-01');
    assert.equal(e().strip.confirm,null);
    action('part/cot-01');
    assert.equal(e().strip.confirm.text,'COT-01 구매 후 장착 · 78,000 CR → 잔액 522,000');
    assert.deepEqual(pair(e().strip),['settle/purchase-install','unquote']);
    action('part/cot-01');
    assert.equal(presses(),3);
    assert.deepEqual([save().assembly.ra,save().credits,e().note],['cot-01',522000,'구매 및 장착 완료']);
  }
});

test('keyboard and pad confirm the cursor card, and the strip buttons take touch and laser presses',()=>{
  for(const source of ['key','pad']){
    const {action,key,e,save,presses,reset}=open();
    action('section/shop');action('slot/ra');action('part/cot-01');reset();
    key('confirm',source);assert.ok(e().strip.confirm);
    key('confirm',source);
    assert.equal(presses(),2);
    assert.equal(save().assembly.ra,'cot-01');
  }
  const {action,e,save}=open({xr:true});
  action('section/shop');action('slot/ra');action('part/cot-01');
  action('purchase');assert.equal(e().strip.confirm.text,'COT-01 구매 · 78,000 CR → 잔액 522,000');
  action('settle/purchase');
  assert.deepEqual([save().inventory.includes('cot-01'),save().assembly.ra],[true,'tk-01']);
  assert.deepEqual(pair(e().strip),['install','sell']);
  action('install');assert.equal(save().assembly.ra,'cot-01');
});

test('cancel, another card or a cursor move drops the confirmation, and a shortfall stays disabled',()=>{
  const {action,key,e,save,sounds}=open({credits:60000});
  action('section/shop');action('slot/ra');action('part/fl-02');action('part/fl-02');
  assert.ok(e().strip.confirm);
  key('back');assert.equal(e().strip.confirm,null);
  action('part/fl-02');assert.ok(e().strip.confirm);
  action('part/tk-01');assert.equal(e().strip.confirm,null);assert.equal(e().selected,'tk-01');
  action('part/fl-02');action('part/fl-02');assert.ok(e().strip.confirm);
  // S9-D: the longer hand list puts FL-02 in the last column, so the cursor move is to the left.
  // S15-D: RL-07 joins the linear group ahead of it, so FL-02 opens the row now and the cursor moves right.
  key('right');assert.equal(e().strip.confirm,null);
  action('unquote');
  action('part/cot-01');
  assert.deepEqual([e().strip.primary.label,e().strip.primary.disabled],['18,000 CR 부족',true]);
  action('part/cot-01');action('purchase-install');
  assert.equal(sounds.at(-1),'hangarDenied');
  assert.equal(save().credits,60000);
});

test('the detail column carries no purchase, fit, sale or hardpoint controls on either surface',async()=>{
  const {drawUnified}=await import('../dist/src/raven/hangar-boards.mjs');
  const {action,hangar,e}=open({xr:true});
  action('section/shop');action('slot/rs');action('part/api-6');action('part/api-6');
  const forbidden=/^(purchase|purchase-install|install|move|remove|sell|quote|settle\/|mount\/|slot\/|unquote)/;
  const markup=comparisonMarkup(e(),()=>'');
  assert.ok(!/data-hangar-action="(purchase|install|move|remove|sell|settle|mount)/.test(markup));
  assert.match(markup,/비교 대상: 오른어깨 API-4/);
  const ctx=boardContext();
  const board=role=>{const b={ctx,canvas:{width:960,height:1080},regions:[],texture:{},partArtwork:true,partFont:true};drawUnified(b,hangar.card(),'',role);return b;};
  for(const view of ['summary','part','frame']){
    hangar.state.xrSpecView=view;
    const detail=board('detail');
    assert.deepEqual(detail.regions.filter(r=>forbidden.test(r.action)).map(r=>r.action),[],view);
  }
  const list=board('list');
  const strip=list.regions.filter(r=>/^(settle\/|unquote)/.test(r.action));
  assert.deepEqual(strip.map(r=>r.action),['settle/purchase-install','unquote']);
  const tab=Math.min(...list.regions.filter(r=>/^(shop-mode|sort|filters)/.test(r.action)).map(r=>r.h));
  assert.ok(strip.every(r=>r.h>=tab&&r.y>list.regions.find(row=>row.action.startsWith('part/')).y),JSON.stringify(strip));
  assert.equal(list.qaConsole.rows.find(r=>r.action==='strip').strip,'confirm');
  assert.ok(list.qaConsole.rows.find(r=>r.action==='strip').size>=38);
  assert.match(actionStripMarkup(e().strip,row=>'<button data-hangar-action="'+row.action+'">'+row.label+'</button>'),/data-strip="confirm"/);
});

test('every headset assembly slot shows its part picture, generator and OS module included',async()=>{
  const {drawUnified}=await import('../dist/src/raven/hangar-boards.mjs');
  const {action,hangar}=open({xr:true,override:{inventory:[...starters,'ctx-64k','os-exp'],assembly:{ra:'tk-01',la:'jb-01',rs:'api-4',ls:null,generator:'ctx-64k',os:'os-exp'}}});
  action('section/assembly');
  const board={ctx:boardContext(),canvas:{width:960,height:1080},regions:[],texture:{},partArtwork:true,partFont:true};
  drawUnified(board,hangar.card(),'','list');
  const rails=board.qaConsole.rails;
  assert.deepEqual(['rs','generator','os'].map(id=>rails.find(r=>r.slot===id).thumb),['api-4','ctx-64k','os-exp']);
  assert.ok(rails.every(r=>r.picture&&r.picture.w>0));
});

test('v5 saves migrate to counted inventory once, keeping fitted parts, credits, records and the backup',()=>{
  const samples=[
    {version:1,clears:1,credits:120000,b:10,blackbox:true},
    {version:2,credits:233000,b:120,clearedStages:[1,2],inventory:['fl-02','kv-01'],assembly:{ra:'fl-02',legs:'kv-01'}},
    {version:3,clearedStages:[1],credits:190000,inventory:['fl-02','cot-01'],assembly:{ra:'fl-02'}},
    {version:4,clearedStages:[1,2,3],credits:80000,inventory:['api-6','api-6','lr-01'],partPayments:{'api-6':64000,'lr-01':88000},
      assembly:{rs:'api-6',ls:'lr-01'},loadouts:[{ra:'tk-01',la:'jb-01',rs:'api-6',ls:'api-6'},null,null]},
    {version:5,clearedStages:[1,2,3,4],credits:410000,b:300,inventory:['tk-01','jb-01','api-4','gr-01','jb-02'],partPayments:{'gr-01':58000,'jb-02':68000},
      assembly:{ra:'tk-01',la:'jb-02',rs:'api-4',ls:'gr-01'},history:['run-1','run-2'],up:{atk:2,def:1,hp:0}},
    {version:5,clearedStages:[1],credits:5000,inventory:['bogus','fl-02'],assembly:{ra:'fl-02',la:'fl-02'},partPayments:{'fl-02':52000}}
  ];
  for(const save of samples){
    const memory=new Map([[saveKey,JSON.stringify(save)]]);
    const db={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
    const p=loadProfile(db);
    assert.equal(p.version,6);
    assert.equal(p.credits,save.credits);
    for(const id of new Set(p.inventory))assert.equal(unitsOwned(p,id),1,id+' v'+save.version);
    for(const [slot,id] of Object.entries(save.assembly??{}))if(id&&p.inventory.includes(id)&&unitsFitted(save,id)<=1)assert.equal(p.assembly[slot],id);
    for(const id of new Set(p.inventory))assert.ok(unitsFitted(p,id)<=unitsOwned(p,id),id);
    edition.open(db,true,()=>{});
    const kept=JSON.parse(memory.get(premigrationKey));
    assert.equal(kept.payload[saveKey],JSON.stringify(save));
  }
  // A duplicated v5 fitting (impossible in play) keeps the first hardpoint; the second has no unit left.
  const twice=loadProfile({getItem:()=>JSON.stringify(samples[5])});
  assert.deepEqual([twice.assembly.ra,twice.assembly.la],['fl-02',null]);
  // Saved loadouts that name one unit twice leave the second hardpoint empty.
  const v4=loadProfile({getItem:()=>JSON.stringify(samples[3])});
  assert.deepEqual(v4.partPayments,{'api-6':[64000],'lr-01':[88000]});
  // The campaign backup restores a v5 save that then migrates the same way.
  const memory=new Map([[saveKey,JSON.stringify(samples[4])]]);
  const db={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
  assert.ok(changeCampaign(db,[],JSON.stringify(samples[4])));
  assert.equal(memory.get(saveKey),undefined);
  assert.ok(changeCampaign(db,[],null,true));
  const restored=loadProfile(db);
  assert.deepEqual([restored.version,restored.credits,restored.assembly.la,restored.assembly.ls],[6,410000,'jb-02','gr-01']);
  // The migrated save round-trips unchanged.
  const again=loadProfile({getItem:()=>JSON.stringify(restored)});
  assert.deepEqual([again.inventory,again.partPayments,again.assembly],[restored.inventory,restored.partPayments,restored.assembly]);
});

test('units: two per weapon, fitting uses one each, sales take spare units first, starters cost extra',()=>{
  const p={...freshProfile(),credits:2000000,clearedStages:[1,2,3],contracts:{1:{clears:1},2:{clears:1}}};
  assert.deepEqual(starters.map(id=>[id,unitPrice(p,id)]),[['tk-01',129000],['jb-01',52000],['api-4',34000]]);
  assert.ok(purchase(p,'tk-01'));assert.equal(p.credits,2000000-129000);
  assert.equal(purchase(p,'tk-01'),false);assert.equal(canOwnMore(p,'tk-01'),false);
  assert.ok(equip(p,'la','tk-01'));
  assert.deepEqual([p.assembly.ra,p.assembly.la],['tk-01','tk-01']);
  assert.equal(unitsSpare(p,'tk-01'),0);
  assert.equal(sellPart(p,'tk-01'),false);
  assert.ok(equip(p,'la','jb-01'));
  assert.ok(sellPart(p,'tk-01'));assert.equal(p.credits,2000000);
  assert.deepEqual([unitsOwned(p,'tk-01'),p.assembly.ra],[1,'tk-01']);
  assert.equal(sellPart(p,'tk-01'),false);
  for(let n=0;n<2;n++)assert.ok(purchase(p,'lr-01'));
  assert.equal(purchase(p,'lr-01'),false);
  assert.equal(maxUnits(catalog['lr-01']),2);assert.equal(maxUnits(catalog['gr-01']),1);assert.equal(maxUnits(catalog['ctx-64k']),1);
  assert.ok(equip(p,'rs','lr-01')&&equip(p,'ls','lr-01'));
  assert.equal(displacedSlot(p,'rs','api-4'),null);
  assert.ok(equip(p,'ra','jb-02')===false);
  assert.ok(purchase(p,'jb-02')&&equip(p,'ra','jb-02'));
  assert.deepEqual([p.assembly.ra,p.assembly.la,p.assembly.rs,p.assembly.ls],['jb-02','jb-01','lr-01','lr-01']);
  assert.ok(purchase(p,'gr-01'));assert.equal(purchase(p,'gr-01'),false);
});

function sortieWith(assembly){
  const p=freshProfile();
  p.inventory.push(...Object.values(assembly).filter(Boolean),...Object.values(assembly).filter(Boolean));
  Object.assign(p.assembly,assembly);
  const r=new ContractSortie(edition.stages[1],outfit(p)),events=[];
  const emit=r.emit.bind(r);r.emit=(type,data)=>{events.push({type,...data});return emit(type,data);};
  return {r,events};
}
test('same weapon on both hands or shoulders, right-hand melee and two melee weapons launch and fire',()=>{
  const twin=sortieWith({ra:'tk-01',la:'tk-01',rs:'api-4',ls:'api-4'});
  assert.deepEqual(twin.r.frame.weapons.map(w=>w.id),['tk-01','tk-01','api-4','api-4']);
  // WEAPON-CLASS: both pods fire the salvo their charge dealt (four rounds each, as if fully charged).
  for(const slot of [2,3])twin.r.mounts[slot].salvoRelease=Array(4).fill('charged-contact');
  twin.r.releaseRound(0);twin.r.releaseRound(1);twin.r.releaseRound(2);twin.r.releaseRound(3);
  assert.deepEqual(twin.r.shots,[1,1,1,1]);
  assert.equal(twin.r.stats.ammunition,26*2+85*4*2);
  assert.equal(twin.r.ledger.ammo,twin.r.stats.ammunition);
  for(const [assembly,sides] of [[{ra:'jb-02',la:'tk-01'},['right']],[{ra:'jb-05',la:'jb-01'},['right','left']]]){
    const {r,events}=sortieWith(assembly);
    assert.equal(r.frame.weapons[0].family,'melee');
    for(const [slot,side] of sides.entries()){
      const input=idleInput();input.fire[slot]=true;
      for(let n=0;n<4;n++)r.step(input,1/60);
      for(let n=0;n<70;n++)r.step(idleInput(),1/60);
      const start=events.find(e=>e.type==='meleeStart'&&e.slot===slot);
      assert.ok(start,JSON.stringify(assembly)+' slot '+slot);
      assert.equal(start.side,side);
    }
  }
  // The settlement deducts both units' ammunition and the same repair formula.
  const run={id:'twin',flags:{box:false,relic:false,ace:false},bounty:0,ammoCost:twin.r.stats.ammunition,time:600,kills:0,
    stats:{ap:twin.r.frame.ap,repairKits:3},p:{ap:twin.r.frame.ap,kits:3}};
  const receipt=report(run);
  assert.equal(receipt.ammo,26*2+85*8);
  assert.equal(receipt.net,receipt.gross-receipt.ammo-receipt.repair);
});
