import assert from 'node:assert/strict';
import test from 'node:test';
import edition from '../dist/src/raven/edition.mjs';
import {freshProfile,loadProfile,saveKey,purchase,sellPart,partRefund} from '../dist/src/raven/profile.mjs';

import {catalog,frameStats,partTypes} from '../dist/src/raven/parts.mjs';
import {changePart,consoleParts,fitting,launchCheck,partComparison,partList,partSlots} from '../dist/src/raven/parts-bench.mjs';
import {outfit} from '../dist/src/raven/sortie.mjs';
import {displaySpeedKmh} from '../dist/src/engine/space.mjs';
import {typeGlyphs} from '../dist/src/raven/part-panels.mjs';

function setup({reduced=true,clearedStages=[1,2,3],xr=false,credits=500000,override={}}={}){
  const p={...freshProfile(),credits,b:120,clearedStages,arenaCleared:[18,17,16,13,12],...override};
  const flightKey='project-raven.flight.super-ai-wars.gulf-sortie.v1';
  const memory=new Map([[saveKey,JSON.stringify(p)],[flightKey,JSON.stringify({frame:'luna',quality:'low'})]]);
  const db={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
  const selected=[],sounds=[],launches=[],pulses=[];
  const app=edition.open(db,false,s=>selected.push(s)),hangar=app.hangar;
  let time=0;
  const env={xr,now:()=>time,reduced:()=>reduced,busy:()=>false,cue:s=>sounds.push(s),
    draw(){},pulse:(source,strong)=>pulses.push([source,strong]),parked:()=>false,
    launch:record=>launches.push(record),settings(){}};
  return {app,hangar,selected,sounds,launches,pulses,
    action:(action,source)=>hangar.submit({action,source},env),key:(key,source='pad')=>hangar.submit({key,source},env),
    tick(ms){time+=ms;hangar.tick(env);},save:()=>JSON.parse(memory.get(saveKey)),
    flight:()=>JSON.parse(memory.get(flightKey)),card:()=>hangar.card()};
}

test('Raven keeps the sole player frame and puts the newest sortie on the mission cursor',()=>{
  const {app,card,flight,action,key,selected,launches}=setup();
  assert.equal(app.frame().id,'commander');
  assert.deepEqual(flight(),{frame:'commander',quality:'low'});
  assert.deepEqual(card().lines.map(r=>r.label),['정비','상점','아레나','미션 보기']);
  assert.equal(card().extra.action,'settings');
  key('back');assert.equal(card().screen,'dock');
  action('operations');assert.equal(card().lines.find(r=>r.selected).contract,4);
  key('confirm');assert.equal(selected[0],3);
  key('confirm');assert.deepEqual(launches,[false]);
  key('back');assert.equal(card().screen,'operations');
  action('orders/4');
  assert.equal(card().status,'');
  assert.ok(card().message.includes('오픈 소버린'));
  assert.ok(!JSON.stringify(card()).includes('퍼플렉시티 히든'));
  assert.equal(card().buttons.find(b=>b.action==='confirm').disabled,false);
  assert.equal(card().reason,'');
  key('back');action('orders/3');assert.ok(card().unlocks.length);
});

test('buys an individual part, opens the same comparison in assembly, equips and removes it',()=>{
  const {card,action,key,save,sounds}=setup();
  action('service');
  assert.deepEqual(card().lines.map(r=>r.action),['assembly','paint','upgrade','os']);
  action('assembly');action('slot/ls');
  assert.ok(!card().equipment.listRows.some(r=>r.id==='api-6'));
  key('back');key('back');key('back');
  action('shop');action('slot/ls');action('part/api-6');
  assert.equal(card().equipment.detail.balance,'436,000 CR');
  assert.deepEqual(card().equipment.detail.actions.map(a=>a.label),['구매 64,000 CR','구매 후 장착']);
  action('purchase');
  assert.equal(save().credits,436000);assert.equal(save().assembly.ls,null);
  action('purchase');
  assert.equal(save().credits,436000);
  assert.deepEqual(card().equipment.detail.actions.map(a=>a.label),['장착하러 가기']);
  action('assembly-part');assert.equal(card().screen,'assembly');
  assert.equal(card().equipment.detail.id,'api-6');
  action('install');assert.equal(save().assembly.ls,'api-6');
  assert.equal(card().equipment.detail.actions[0].disabled,true);
  action('remove');assert.equal(save().assembly.ls,null);
  assert.equal(card().equipment.detail.label,'미장착');
  assert.equal(sounds.filter(s=>s==='upgrade').length,3);
});

test('purchase and install commits one update and blocked saves leave both balance and gear intact',()=>{
  const {card,action,save}=setup();
  action('shop');action('slot/ls');action('part/api-6');action('purchase-install');
  assert.equal(save().credits,436000);
  assert.equal(save().assembly.ls,'api-6');
  assert.equal(save().inventory.filter(id=>id==='api-6').length,1);
  const p={...freshProfile(),credits:64000};p.contracts[1].clears=1;
  const initial=structuredClone(p);
  assert.equal(changePart(p,'purchase-install','ls','api-6',()=>false),false);
  assert.deepEqual(structuredClone(p),initial);
  assert.equal(card().equipment.note,'구매 및 장착 완료');
});

test('keeps paint, B upgrades and OS tuning in the maintenance menu',()=>{
  const {action,key,save,sounds}=setup();
  action('service');action('upgrade');action('up/atk');
  assert.equal(save().up.atk,1);assert.equal(save().b,20);
  action('up/atk');assert.equal(sounds.at(-1),'hangarDenied');
  key('back');action('os');action('tune/boostKick');
  assert.equal(save().osTuning.boostKick,false);
});

test('transitions keep only the last input and B moves back one level',()=>{
  const {action,key,card,tick,hangar,sounds,pulses}=setup({reduced:false,xr:true});
  action('service');
  assert.equal(hangar.transition.end,185);
  action('paint');key('back');action('assembly');
  assert.equal(card().screen,'service');
  tick(184);assert.equal(card().screen,'service');
  tick(1);assert.equal(card().screen,'assembly');
  tick(185);key('down');assert.deepEqual(pulses.at(-1),['pad',false]);
  key('back');key('back');key('back');
  assert.equal(card().screen,'service');
  tick(170);assert.equal(card().screen,'dock');
  tick(170);key('back');
  assert.deepEqual(sounds,['open','open','move','hangarBack','hangarBack']);
});

test('catalog slots carry current gear and shop rows combine sale, ownership and chapter gates by price',()=>{
  const {card,action}=setup({clearedStages:[1,2],credits:65000});
  action('shop');
  assert.deepEqual(card().equipment.slotRows.slice(0,4).map(r=>[r.label,r.value]),[
    ['오른손','TK-01 토큰 카빈'],['왼손','JB-01 펄스 블레이드'],
    ['오른어깨','API-4 마이크로 미사일'],['왼어깨','미장착']
  ]);
  action('slot/ra');
  const rows=card().equipment.listRows;
  // HANGAR-SHOP: the free JB-01 can be bought again (52,000 CR) now that melee fits the right hand.
  assert.deepEqual(rows.slice(0,4).map(r=>[r.id,r.status,r.stock]),[['jb-01','구매 가능','보유 1 · 장착 1'],
    ['tk-01','장착 중','보유 1 · 장착 1'],['fl-02','구매 가능',''],['jb-02','CR 부족','']]);
  assert.deepEqual(rows.map(r=>catalog[r.id].price),rows.map(r=>catalog[r.id].price).sort((a,b)=>a-b));
  assert.ok(rows.every(r=>catalog[r.id].allowed.includes('ra')));
  assert.ok(!rows.some(r=>r.value.includes('차')));
  const {card:locked,action:choose,key,sounds}=setup({clearedStages:[]});
  choose('shop');choose('slot/rs');choose('part/api-6');
  assert.equal(locked().equipment.detail.saleReason,'1장 완료 후 개방');
  assert.ok(locked().equipment.detail.actions.every(a=>a.disabled));
  key('back');key('back');key('back');choose('arena');choose('duel/18');
  assert.equal(sounds.at(-1),'hangarDenied');
});

test('assembly lists only owned compatible parts and identifies unavailable body slots',()=>{
  const p=freshProfile();p.inventory.push('api-6','fl-02','att-c1');
  assert.equal(partSlots(p,'assembly').find(s=>s.id==='core').disabled,true);
  assert.equal(partSlots(p,'shop').find(s=>s.id==='core').disabled,false);
  assert.deepEqual(partList(p,'assembly','ra').map(r=>[r.id,r.value]),[['-',''],['jb-01','왼손 장착 중'],['tk-01','장착 중'],['fl-02','보유']]);
  assert.deepEqual(partList(p,'assembly','ls').map(r=>r.id),['-','api-4','api-6']);
  assert.deepEqual(partList(p,'assembly','fcs').map(r=>r.label),['기본 FCS','ATT-C1 근접 어텐션 FCS']);
});

const detail=(p,slot,id,mode='shop')=>partComparison(p,mode,slot,partList(p,mode,slot).find(row=>row.id===id));
const stat=(d,key)=>d.stats.find(s=>s.key===key);
test('weapon comparisons report higher and lower improvements, unchanged values and new slot specs',()=>{
  const p=freshProfile();p.inventory.push('fl-02','api-6');p.contracts[1].clears=1;
  const d=detail(p,'ra','fl-02');
  assert.deepEqual([stat(d,'damage').current,stat(d,'damage').candidate,stat(d,'damage').delta],['92','54','▼ −38']);
  assert.deepEqual([stat(d,'mass').delta,stat(d,'mass').tone],['▲ −800','gain']);
  assert.deepEqual([stat(d,'reload').delta,stat(d,'reload').tone],['—','neutral']);
  assert.equal(stat(d,'reserve').after,990);
  assert.equal(stat(d,'velocity').after>0,true);
  assert.deepEqual([stat(d,'rate').current,stat(d,'rate').candidate,stat(d,'rate').delta],['7.14 회/초','12.3 회/초','▲ +5.2']);
  const shotgun=detail(p,'ra','cot-01');
  assert.deepEqual([stat(shotgun,'rate').candidate,stat(shotgun,'rate').delta],['0.74 회/초','▼ −6.4']);
  assert.equal(stat(detail(p,'la','jb-05'),'mass').candidate,'3,500');
  const empty=detail(p,'ls','api-6');
  assert.equal(empty.empty,true);
  assert.equal(stat(empty,'ignition').after,.48);
  assert.equal(stat(empty,'turnRate').before,undefined);
  assert.ok(empty.stats.every(s=>s.current==='—'&&(s.after===0?s.delta==='0':s.delta.startsWith('+'))&&s.bars[0]===0));
  const missile=detail(p,'rs','api-6');
  assert.equal(stat(missile,'ignition').tone,'loss');
  assert.equal(stat(missile,'turnRate').tone,'gain');
  assert.equal(detail(p,'la','jb-05').placeholder,true);
  assert.equal(detail(p,'ls','gr-01').stats.some(s=>s.key==='reduction'),true);
});

test('volley totals drive shoulder and hand comparisons, including charges and pre-aggregated scatter',()=>{
  const p=freshProfile();p.contracts[1].clears=1;p.clearedStages=[1];p.assembly.rs='lr-01';p.assembly.ls='lr-01';
  for(const slot of ['rs','ls']){
    const volley=stat(detail(p,slot,'api-6'),'damage');
    assert.deepEqual([volley.before,volley.after,volley.candidate,volley.delta,volley.tone],[760,810,'135×6','▲ +50','gain']);
    assert.deepEqual(volley.bars,[760/volley.maximum,810/volley.maximum]);
    const row=consoleParts(p,{screen:'shop'},slot).find(row=>row.id==='api-6');
    assert.deepEqual([row.representative.value,row.representative.delta,row.representative.tone],[810,'▲ +50','gain']);
    assert.equal(stat(detail(p,slot,'lr-03'),'charged').after,2420);
  }
  const burst=detail(p,'ra','tk-04');
  assert.equal(stat(burst,'damage').after,354);
  assert.ok(Math.abs(stat(burst,'rate').after-1/.65)<1e-10);
  assert.equal(stat(detail(p,'ra','cot-01'),'damage').after,480);
  const wave=detail(p,'la','jb-07');
  assert.deepEqual(['damage','charged'].map(key=>stat(wave,key).after),[1920,1720]);
  const blade=detail(p,'la','jb-08');
  assert.deepEqual(['damage','charged'].map(key=>stat(blade,key).after),[2500,2400]);
  assert.equal(stat(detail(p,'la','jb-02'),'damage').after,520);
  const drone=detail(p,'rs','fm-01');
  assert.equal(stat(drone,'drone-damage').before,undefined);
  assert.equal(stat(drone,'drone-damage').after,55);
  assert.equal(stat(drone,'damage').after,undefined);

  // Compare each released offer against every corresponding mount.
  const profile=freshProfile();
  profile.clearedStages=Object.keys(profile.contracts).map(Number);
  for(const row of Object.values(profile.contracts))row.clears=1;
  for(const part of Object.values(catalog))if(part.unlock)profile.unlocks[part.unlock]=true;
  for(const {id:slot} of partSlots(profile,'shop')){
    const allowed=Object.values(catalog).filter(part=>part.allowed.includes(slot));
    for(const equipped of [null,...allowed]){
      profile.assembly[slot]=equipped?.id??null;
      for(const row of consoleParts(profile,{screen:'shop'},slot)){
        const comparison=partComparison(profile,'shop',slot,row);
        const primary=comparison.stats.find(stat=>stat.label===row.representative?.label);
        if(primary){
          assert.deepEqual([row.representative.value,row.representative.delta,row.representative.tone],
            [primary.after,primary.delta,primary.tone],slot+'/'+equipped?.id+'/'+row.id);
        }
        for(const spec of comparison.stats)assert.ok(spec.bars.every(n=>Number.isFinite(n)&&n>=0&&n<=1),
          slot+'/'+row.id+'/'+spec.key);
      }
    }
  }
});

test('internal comparisons use factory baselines and cover the relevant equipment stats',()=>{
  const p=freshProfile();p.up.hp=2;
  const keys={head:['scanRange','scanCycle','ap'],core:['output','boost-efficiency','ap'],
    legs:['jump','recoil','hover','payload','stability','ap'],booster:['assaultSpeed','assaultDrain','qb','qbCost','flightDrain'],
    generator:['en','efficiency','rechargeDelay','energyDamage'],
    fcs:['near','mid','far','near-hard','mid-soft','far-soft','missileLock'],arms:['tracking','recoilControl','melee'],
    os:['damage','impact','radius','uses']};
  for(const [slot,id] of Object.entries({head:'ecm-01',core:'cr-02',legs:'rj-01',booster:'tps-04',
    generator:'ctx-64k',fcs:'att-l1',arms:'ar-02',os:'os-aa'})){
    const d=detail(p,slot,id);
    assert.equal(d.empty,slot==='os');assert.equal(d.model,undefined);
    for(const key of keys[slot])assert.ok(stat(d,key),slot+'/'+key);
  }
  const head=detail(p,'head','ecm-01');
  assert.equal(stat(head,'ap').before,0);
  assert.equal(stat(head,'scanCycle').tone,'gain');
  assert.equal(head.totals.find(r=>r.label==='AP').after,frameStats({...p.assembly,head:'ecm-01'},p.up).ap);
  p.assembly.os='os-tc';
  const expansion=detail(p,'os','os-exp');
  assert.equal(stat(expansion,'terminal-guard').before,5);
  assert.equal(stat(expansion,'repair-capacity').after,4);
  p.inventory.push('os-exp');p.assembly.os='os-exp';
  assert.equal(stat(detail(p,'os','os-pa'),'repair-capacity').after,4);
});

test('whole-frame totals include moving a single owned part and warn on overload and block insufficient credits',()=>{
  const p=freshProfile();p.credits=150000;p.contracts[1].clears=1;
  assert.equal(fitting(p,'ls','api-4').moved,'rs');
  assert.equal(fitting(p,'ls','api-4').excess,0);
  assert.equal(detail(p,'ls','api-4').totals[0].delta,'—');
  p.assembly={...p.assembly,rs:'lr-01',ls:'api-4'};
  const heavy=detail(p,'ra','tr-03');
  assert.ok(heavy.reason.includes('적재 한도'));
  assert.equal(heavy.actions[0].disabled,false);
  assert.equal(heavy.actions[1].disabled,false);
  const setupData=setup({credits:150000,override:{inventory:['lr-01'],assembly:p.assembly}});
  setupData.action('shop');setupData.action('slot/ra');setupData.action('part/tr-03');setupData.action('purchase-install');
  assert.equal(setupData.save().credits,80000);
  assert.deepEqual(setupData.save().assembly,{...p.assembly,ra:'tr-03'});
  assert.equal(launchCheck(setupData.save(),'ra').slot,'ra');
  p.credits=35000;
  assert.equal(detail(p,'ra','tr-03').saleReason,'35,000 CR 부족');
  assert.ok(detail(p,'ra','tr-03').actions.every(a=>a.disabled));
  p.assembly.legs='kv-01';p.assembly.ra='tr-03';p.inventory.push('kv-01');
  assert.equal(detail(p,'legs','kv-01','assembly').actions.find(a=>a.action==='remove').disabled,undefined);
});

test('keyboard, pad and XR stick use the same column navigation and back path',()=>{
  for(const [source,xr] of [[undefined,false],['pad',false],['left-controller',true]]){
    const {card,key,action,hangar}=setup({xr});
    hangar.setPartLayout(3,5);
    action('shop');key('down',source);
    assert.equal(card().equipment.slot,'la');
    key('right',source);assert.equal(card().equipment.column,1);
    key('down',source);key('confirm',source);assert.equal(card().equipment.column,2);
    assert.ok(card().equipment.detail.statRows.length<=5);
    key('back',source);assert.equal(card().equipment.column,1);
    key('left',source);assert.equal(card().equipment.column,0);
    key('back',source);assert.equal(card().screen,'dock');
  }
});

test('direct touch and laser targets page whole rows and browse neighboring parts',()=>{
  const {card,action,hangar}=setup();
  hangar.setPartLayout(4,5);
  action('shop');action('slots/next');
  assert.equal(card().equipment.slot,'head');
  action('slot/head');action('part/ecm-01');
  assert.equal(card().equipment.column,2);
  action('back');action('back');action('slots/prev');action('slot/ra');
  action('part/fl-02');action('browse/next');
  assert.equal(card().equipment.detail.id,'jb-02');
  action('stats/next');assert.ok(card().equipment.detail.statPager.some(row=>row.action==='stats/prev'));
  action('back');action('parts/next');
  assert.ok(card().equipment.listRows.length<=4);
});

test('H3 keeps grid directions, per-slot filters, equipped art IDs and a shared preview across layouts',()=>{
  for(const [page,columns] of [[15,3],[9,3],[16,4]]){
    const {app,hangar,action,key,card}=setup();
    hangar.unified=true;hangar.setPartLayout(12,9,page,columns);
    action('section/shop');action('slot/ra');
    const p=app.hangar.profile(),list=consoleParts(p,hangar.state,'ra');
    // SORTIE-SKY-SHOP: one continuous list; the layout sets how many card rows the board shows.
    assert.equal(card().equipment.listRows.length,list.length);
    assert.equal(card().equipment.listRowsShown,Math.round(page/columns));
    assert.equal(card().equipment.slotRows[0].equippedId,p.assembly.ra);
    action(list[0].action);key('left');assert.equal(card().equipment.column,0);
    key('right');key('right');assert.equal(card().equipment.selected,list[1].id);
    key('down');assert.equal(card().equipment.selected,list[columns+1].id);
    key('up');assert.equal(card().equipment.selected,list[1].id);
    action(list[columns-1].action);key('right');assert.equal(card().equipment.column,1);
    action('type/에너지');
    assert.ok(card().equipment.listRows.every(row=>partTypes[row.id].attribute==='에너지'));
    action('slot/rs');assert.equal(card().equipment.filters[0].selected,true);
    action('slot/ra');assert.ok(card().equipment.filters.find(row=>row.action==='type/에너지').selected);
    assert.equal(hangar.previewBuild.assembly.ra,card().equipment.detail.id);
    action('spec-view/frame');assert.equal(card().equipment.specView,'frame');
  }
});

test('H3 key figures use sortie ammo, EN expenditure, load limits and candidate movement',()=>{
  const {hangar,action,card}=setup({override:{inventory:['fl-02','lr-01','api-4','tk-01','jb-01'],assembly:{
    ra:'tk-01',la:'jb-01',rs:'lr-01',ls:'api-4'}}});
  hangar.unified=true;action('section/shop');action('slot/rs');action('part/api-6');
  const verify=(slot,id,key)=>{
    action('slot/'+slot);action('part/'+id);
    const e=card().equipment,p=hangar.profile(),current=outfit(p),next=outfit(hangar.previewBuild);
    const w=next.weapons[['ra','la','rs','ls'].indexOf(slot)],tiles=e.detail.tiles;
    const tile=name=>tiles.find(t=>t.key===name)??tiles.find(t=>t.extra?.key===name)?.extra;
    if(key==='ammo')assert.equal(tile('ammo').after,w.capacity);
    if(key==='fireCost')assert.equal(tile('fireCost').after,w.cost);
    assert.equal(e.totals.find(row=>row.label==='하중').limit[1],next.stats.payload);
    assert.equal(e.totals.find(row=>row.label==='EN 부하').limit[1],next.stats.efficiency*next.stats.output);
    for(const k of ['ap','stability','speed','assaultSpeed','qbCooldown','mass','payload','load','en']){
      const m=e.frameStats.find(row=>row.key===k),shown=k==='speed'||k==='assaultSpeed'?displaySpeedKmh:v=>v;
      assert.equal(m.before,shown(current.stats[k]));assert.equal(m.after,shown(next.stats[k]));
      if(shown!==displaySpeedKmh)continue;
      assert.equal(m.unit,'km/h');
    }
    assert.equal(e.frameStats.find(row=>row.key==='recharge').after,next.recharge);
    assert.equal(Boolean(e.overload),next.stats.mass>next.stats.payload||next.stats.load>next.stats.efficiency*next.stats.output);
    return e;
  };
  assert.equal(verify('rs','api-6','ammo').detail.tiles[0].candidate,'135×6');
  assert.match(verify('ra','cot-01','ammo').detail.tiles[0].candidate,/×6/);
  verify('la','jb-02','fireCost');
  assert.ok(verify('ra','tr-03','ammo').overload);
  verify('generator','ctx-64k');
  assert.deepEqual(Object.keys(partTypes).sort(),Object.keys(catalog).sort());
  const glyphs=new Map(Object.values(partTypes).map(({label,icon})=>[label,typeGlyphs[icon]]));
  assert.ok([...glyphs.values()].every(Boolean));
  assert.equal(new Set(glyphs.values()).size,glyphs.size);
});

test('loads the previous save version with the fitted part, funds and tuning',()=>{
  const old={version:2,credits:233000,b:120,clearedStages:[1,2],arenaCleared:[17],
    inventory:['fl-02','kv-01'],assembly:{ra:'fl-02',legs:'kv-01'},paint:{armor:'#99543c'},up:{hp:2},osTuning:{boostKick:false}};
  const p=loadProfile({getItem:()=>JSON.stringify(old)});
  assert.equal(p.version,6);
  assert.deepEqual(p.loadouts,[null,null,null]);
  assert.deepEqual(p.partPayments,{'fl-02':[52000],'kv-01':[catalog['kv-01'].price]});
  assert.equal(p.assembly.ra,'fl-02');assert.equal(p.assembly.legs,'kv-01');
  assert.equal(p.credits,233000);assert.equal(p.paint.armor,'#99543c');
  assert.equal(p.up.hp,2);assert.equal(p.osTuning.boostKick,false);
  assert.equal(partSlots(p,'shop')[0].value,'FL-02 플래시 머신건');
});

test('three loadouts migrate, confirm overwrites and retain an overloaded build with unowned slots removed',()=>{
  const {hangar,action,card,save}=setup({override:{inventory:['tr-03','kv-01','lr-01'],
    assembly:{ra:'tr-03',legs:'kv-01',rs:'lr-01',ls:'api-4'}}});
  hangar.unified=true;hangar.begin();
  action('loadouts');assert.equal(card().loadouts.length,3);
  action('loadouts/save/0');
  const saved=save();
  assert.equal(saved.loadouts[0].ra,'tr-03');assert.equal(saved.loadouts[0].legs,'kv-01');
  assert.deepEqual(saved.loadouts.slice(1),[null,null]);
  const p=hangar.profile();
  p.assembly.ra='tk-01';
  action('loadouts/save/0');
  assert.equal(card().console.scroll.overwrite,0);assert.deepEqual(save().loadouts,saved.loadouts);
  action('back');assert.equal(card().console.scroll.overwrite,false);
  action('loadouts/save/1');action('loadouts/save/1');action('loadouts/overwrite/1');
  assert.equal(save().loadouts[1].ra,'tk-01');
  const migrated=loadProfile({getItem:()=>JSON.stringify(saved)});
  assert.deepEqual(migrated.loadouts,saved.loadouts);
  p.inventory=p.inventory.filter(id=>id!=='kv-01');
  action('loadouts/load/0');
  assert.equal(p.assembly.legs,null);assert.equal(p.assembly.ra,'tr-03');
  assert.match(card().equipment.note,/미보유 부품 슬롯 비움 · 다리/);
  assert.match(launchCheck(p).reason,/적재 한도/);
  action('section/operations');action('confirm');
  assert.match(card().confirmation.reason,/적재 한도/);
  assert.deepEqual(card().confirmation.buttons.map(row=>row.action),['adjust','back']);
});

test('arena weapon cards display declared duel weapons and leave unnamed slots out',()=>{
  const {hangar,action,card}=setup();
  hangar.unified=true;hangar.begin();
  action('section/arena');action('duel/16');
  assert.deepEqual(card().weapons,['비쿠나 · 2연장 정밀 라이플']);
  action('duel/18');assert.deepEqual(card().weapons,[]);
});


test('shop purchase receipts survive migration, rollback and resale',()=>{
  const old={version:3,clearedStages:[1],credits:190000,inventory:['fl-02','cot-01'],assembly:{ra:'fl-02'}};
  const p=loadProfile({getItem:()=>JSON.stringify(old)});
  assert.deepEqual(p.partPayments,{'fl-02':[52000],'cot-01':[78000]});
  assert.equal(partRefund(p,'fl-02').reason,'장착 중 · 해제 후 판매');
  assert.equal(partRefund(p,'tk-01').reason,'초기 지급 부품');
  assert.equal(sellPart(p,'fl-02'),false);
  assert.equal(sellPart(p,'tk-01'),false);
  const roundtrip=loadProfile({getItem:()=>JSON.stringify({...p,partPayments:{'fl-02':51000}})});
  assert.equal(partRefund(roundtrip,'cot-01').reason,'보상 부품');
  assert.equal(sellPart(roundtrip,'cot-01'),false);
  assert.equal(changePart(roundtrip,'remove','ra','fl-02',()=>true),true);
  assert.equal(changePart(roundtrip,'sell','ra','fl-02',()=>false),false);
  assert.equal(roundtrip.credits,190000);
  assert.deepEqual(roundtrip.partPayments['fl-02'],[51000]);
  assert.equal(sellPart(roundtrip,'fl-02'),true);
  assert.equal(roundtrip.credits,241000);
  assert.equal(sellPart(roundtrip,'fl-02'),false);
  assert.equal(roundtrip.credits,241000);
  assert.equal(purchase(roundtrip,'fl-02'),true);
  assert.deepEqual(roundtrip.partPayments['fl-02'],[52000]);
});

// SORTIE-SKY-SHOP: the part lists scroll continuously (headset left stick, laser drag, keys) instead of paging.
test('part lists scroll continuously, stop at their ends and keep the chosen card on the board',()=>{
  const {hangar,action,key,card,app}=setup({clearedStages:[1,2,3,4,5,6,7,8],credits:900000});
  hangar.unified=true;hangar.setPartLayout(12,9,12,3);
  action('section/shop');action('slot/ra');
  const list=consoleParts(app.hangar.profile(),hangar.state,'ra'),e=()=>card().equipment;
  assert.ok(list.length>12,'enough cards to scroll: '+list.length);
  assert.equal(e().listRows.length,list.length);assert.equal(e().listRowsShown,4);assert.equal(e().pageCount,1);
  assert.deepEqual(e().listPager,[]);
  const max=Math.ceil(list.length/3)-4;assert.equal(e().listScrollMax,max);
  action(list[1].action);assert.equal(e().listScroll,0);
  // Half a row: the view moves, the chosen card (row 0) is no longer fully shown, so it moves to row 1, same column.
  assert.equal(hangar.scrollParts(.5),true);assert.equal(e().listScroll,.5);assert.equal(e().selected,list[4].id);
  assert.equal(hangar.scrollParts(100),true);assert.equal(e().listScroll,max);
  assert.equal(hangar.scrollParts(1),false,'stops at the end');
  const row=Math.floor(list.findIndex(r=>r.id===e().selected)/3);assert.ok(row>=max&&row<=max+3);
  assert.equal(hangar.scrollParts(-100),true);assert.equal(e().listScroll,0);assert.equal(hangar.scrollParts(-1),false);
  // Keys move the choice by rows and the list follows it.
  action(list[0].action);for(let i=0;i<5;i++)key('down');
  assert.equal(e().selected,list[15].id);assert.equal(e().listScroll,2);
  // The X/Y shortcut scrolls by one board.
  key('prev');assert.equal(e().listScroll,0);key('next');assert.equal(e().listScroll,4);
  // A new slot starts at the top with its chosen card in view.
  action('slot/la');assert.equal(e().listScroll,0);
});

test('in the headset the stick steps no longer move the list choice (the stick scrolls instead)',()=>{
  const {hangar,action,key,card,app}=setup({xr:true,clearedStages:[1,2,3,4,5,6,7,8],credits:900000});
  hangar.unified=true;hangar.setPartLayout(12,9,12,3);
  action('section/shop');action('slot/ra');
  const list=consoleParts(app.hangar.profile(),hangar.state,'ra');
  action(list[0].action);key('down','left-controller');
  assert.equal(card().equipment.selected,list[0].id);
  hangar.scrollParts(1.2);assert.equal(card().equipment.selected,list[6].id);
});
