// S11/12-D: the eleventh and twelfth shop tiers (design/stage_11 4, stage_12 5), arena C-14 Exaone (stage_12 4) and the
// chapter 11 (+75 B) and chapter 12 (+55 B, with C-14's +70 B the original's +125 B) rewards.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bossArmorFor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,displayMeters,distance} from '../dist/src/engine/space.mjs';
import {launchMode} from '../dist/src/content/weapon-launch.mjs';
import {archiveList,benchRows} from '../dist/src/raven/bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {jamLock} from '../dist/src/raven/hub-combat.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,eleventhShop,frameStats,shopTiers,twelfthShop,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {arenaAvailable,arenaWon,chapterDef,equip,freshProfile,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit,phasePart} from '../dist/src/raven/sortie.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import {sortieReport} from '../dist/src/ui/mission-report.mjs';

const dt=1/60;
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const tick=(run,count,input={})=>{for(let i=0;i<count;i++)run.step({...idleInput(),...input},dt);};
// cleared: chapters 1..n; the last chapter settles through settle() (its first-clear B and unlocks).
function profile(cleared){
  const p=freshProfile();
  p.clearedStages=Array.from({length:cleared-1},(_,i)=>i+1);
  p.contracts[1].clears=1;p.b=1775;p.credits=6000000;
  for(const flag of ['stage08Shop','stage09Shop','arenaA05Qwen','stage10Shop'])p.unlocks[flag]=true;
  assert.ok(settle(p,{contractId:cleared,id:'clear-'+cleared,net:500000,score:90,grade:'A'}));
  return p;
}
function app(p){
  let stage;
  const store=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  const ui=edition.open(db,true,selected=>{stage=selected;});
  return {ui,db,stage:()=>stage};
}
function duel(p=profile(12)){
  const entry=app(p);
  assert.ok(entry.ui.hangar.duel(14));
  return {...entry,run:entry.ui.sortie(entry.stage())};
}
function fixture(assembly={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  return run;
}

test('tiers 11 and 12: the original sixteen (names, slots, prices) open on their chapter clear and persist',()=>{
  assert.deepEqual(eleventhShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['sn-02','SN-02 옴니 광학 저격 라이플',315000,['ra','la']],
    ['pl-05','PL-05 루나 펄스 머신건',285000,['ra','la']],
    ['ecm-j1','ECM-J1 전파 교란 재머 런처',260000,['rs','ls']],
    ['msl-08','MSL-08 궤도 분산 미사일',295000,['rs','ls']],
    ['hd-05','HD-05 옴니 항재밍 센싱 헤드',270000,['head']],
    ['lg-07','LG-07 고속 카본 경량 이각',310000,['legs']],
    ['ctx-2048k','CTX-2048K 옴니 코어 제너레이터',335000,['generator']],
    ['os-qt','OS-QT 퀵 턴 & 회피 보정 II',250000,['os']],
  ]);
  assert.deepEqual(twelfthShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['sn-04','SN-04 엘리시온 레일 스나이퍼',340000,['ra','la']],
    ['hyb-01','HYB-01 듀얼 페이즈 라이플 (실탄/에너지 전환)',325000,['ra','la']],
    ['jb-10','JB-10 엘리시온 트윈 윙 블레이드',310000,['la']],
    ['msl-14','MSL-14 전자 추적 미사일',305000,['rs','ls']],
    ['cr-10','CR-10 엘리시온 중립 코어',345000,['core']],
    ['lg-08','LG-08 극지 고속 역관절',330000,['legs']],
    ['tps-16','TPS-16 극지 제트 부스터',315000,['booster']],
    ['os-eva','OS-EVA 긴급 회피 스러스터',280000,['os']],
  ]);
  for(const [tier,list] of [[11,eleventhShop],[12,twelfthShop]]){
    assert.equal(shopTiers.find(t=>t.tier===tier).gate,'cleared');
    assert.ok(list.every(p=>p.tier===tier&&catalog[p.id]===p));
    const locked=profile(tier-1),open=profile(tier);
    for(const part of list){
      const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
      assert.equal(offer(locked).gate,tier+'장 완료 후 개방',part.id);
      assert.equal(purchase(locked,part.id),false,part.id);
      const detail=partComparison(open,'shop',slot,offer(open));
      assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
      // The weapons wear a borrowed (tinted) model and say so (임시 외형), like the tenth tier.
      if(part.kind)assert.deepEqual([part.modelStatus,detail.placeholder],['placeholder',true],part.id);
      const cash=open.credits;
      assert.ok(purchase(open,part.id),part.id);
      assert.equal(open.credits,cash-part.price);
      assert.ok(equip(open,slot,part.id),part.id);
    }
    const back=loadProfile(app(open).db);
    for(const part of list)assert.ok(back.inventory.includes(part.id),part.id);
  }
});

test('tiers 11 and 12 weapon data: EN load, notes, one attribute, ballistic class, launch and display ranges',()=>{
  const weapons=[...eleventhShop,...twelfthShop].filter(p=>p.kind);
  for(const p of weapons)assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.deepEqual(weapons.map(p=>[p.id,p.trajectory,damageAttribute(p)]),[
    ['sn-02','direct',2],['pl-05','direct',2],['ecm-j1','arc',1],['msl-08','guided',1],
    ['sn-04','direct',0],['hyb-01','direct',0],['jb-10','melee',0],['msl-14','guided',1]]);
  assert.match(catalog['sn-02'].note,/공격 1,180 · 사거리 950m/);
  assert.match(catalog['pl-05'].note,/공격 72 · 충격 48 · 초당 16발/);
  assert.match(catalog['msl-08'].note,/75 × 24/);assert.match(catalog['msl-14'].note,/140 × 14/);
  assert.match(catalog['sn-04'].note,/공격 1,420 · 충격 780/);assert.match(catalog['jb-10'].note,/1,150 × 3/);
  for(const id of ['msl-08','msl-14'])for(const slot of ['rs','ls'])assert.equal(launchMode(catalog[id],slot),'vertical',id);
  assert.equal(weaponSpecRows(catalog['msl-08'])[0].text,'유도 · 수직');
  // DISPLAY-SCALE: SN-02's 950 m is a display figure; the world value is a third of it.
  assert.equal(displayMeters(catalog['sn-02'].maxRange),950);assert.ok(Math.abs(catalog['sn-02'].maxRange-950/3)<1e-9);
  assert.equal(displayMeters(catalog['ecm-j1'].jamField.radius),60);
  assert.ok(catalog['sn-02'].velocity>=catalog['rf-05'].velocity&&catalog['sn-04'].velocity>=catalog['rf-05'].velocity);
});

test('HD-05, CR-10, LG-07/08, CTX-2048K and the speed ceilings',()=>{
  const base=frameStats({});
  const head=frameStats({head:'hd-05'});
  assert.deepEqual([head.ap-base.ap,head.scanRange],[1650,820]);
  const p=freshProfile();p.assembly.head='hd-05';
  const frame=outfit(p);
  assert.equal(frame.jamImmune,true);
  assert.equal('jamImmune' in outfit(freshProfile()),false);
  // Chapter 12's jamming (ring, ECM, jammer towers) all go through jamLock: HD-05 blocks every one.
  const probe=jam=>({frame:jam?frame:outfit(freshProfile()),hard:false,time:0,hub:{},fireControl:null});
  assert.equal(jamLock(probe(true),1.4,{release:true}),false);
  assert.equal(jamLock(probe(false),1.4,{release:true}),true);
  const core=frameStats({core:'cr-10'});
  assert.equal(core.ap,base.ap+4500);assert.ok(Math.abs(core.scanCycle-base.scanCycle*.6)<1e-9);assert.ok(Math.abs(core.output-1.26)<1e-9);
  const gen=frameStats({generator:'ctx-2048k'});assert.deepEqual([gen.en,gen.efficiency],[5900,3850]);
  assert.equal(frameStats({legs:'lg-07'}).ap,base.ap+4600);assert.equal(frameStats({legs:'lg-08'}).jumpScale,1.75);
  for(const legs of [null,'rj-01','lg-03','lg-07','lg-08','kv-01','tk-07'])for(const booster of [null,'tps-06','tps-14','tps-16']){
    const q=freshProfile();Object.assign(q.assembly,{booster,legs});
    const f=outfit(q);
    assert.ok(f.speed<=31*.7*1.35+1e-9,`${legs}/${booster}`);
    if(booster==='tps-16')assert.ok(f.speed<=21.70+1e-9&&f.assaultSpeed<=43.40+1e-9,`${legs}/tps-16`);
  }
});

test('OS-QT turns 180 degrees while fitted; OS-EVA breaks a stagger once per 45 s',()=>{
  const p=freshProfile();
  assert.ok(!outfit(p).quickTurn);
  p.assembly.os='os-qt';assert.equal(outfit(p).quickTurn,true);assert.equal(outfit(p).assaultArmor,null);
  const run=fixture({os:'os-eva'}),a=run.actor;
  assert.equal(run.frame.assaultArmor,null);
  a.stagger=2;a.en=a.maxEn;
  run.step({...idleInput(),qb:true,x:1},dt);
  assert.equal(a.stagger,0);assert.ok(a.qb>0,'the quick boost went out');
  assert.ok(run.drain().some(e=>e.type==='emergencyEscape'));
  tick(run,60);
  a.stagger=2;a.en=a.maxEn;
  run.step({...idleInput(),qb:true,x:1},dt);
  assert.ok(a.stagger>0,'cooldown: no second escape inside 45 s');
  const plain=fixture();plain.actor.stagger=2;plain.actor.en=plain.actor.maxEn;
  plain.step({...idleInput(),qb:true,x:1},dt);
  assert.ok(plain.actor.stagger>0,'without OS-EVA a stagger holds');
});

test('HYB-01: a short shot hits as kinetic, a charged shot as energy',()=>{
  const part=catalog['hyb-01'],boss={type:'arena-exaone',bossBalance:{tier:5}};
  assert.equal(phasePart(part,false),part);
  assert.equal(damageAttribute(phasePart(part,true)),2);
  assert.deepEqual([bossArmorFor(boss,phasePart(part,false)).damage,bossArmorFor(boss,phasePart(part,true)).damage],[1.12,.86]);
  assert.equal(phasePart(catalog['ln-01'],true),catalog['ln-01']);
});

test('C-14 opens with chapter twelve, fights one Exaone (afterimages only), pays once and lists its tuning and archive',()=>{
  const before=app(profile(11));
  assert.equal(before.ui.hangar.duel(14),false);
  assert.equal(arenaAvailable(profile(11),14),false);
  const p=profile(12),{ui,db,stage,run}=duel(p),boss=run.units[0];
  const ap=Math.round(19500*bossBalance.arena[14][1]*bossBalance.length);
  assert.deepEqual([run.stage.arena.format,boss.spec.name,boss.spec.arenaPilot,boss.type,boss.hp,boss.stability,run.arenaCountdown],
    ['C-14','트라이-윙 엘리시온','엑사원','arena-exaone',ap,6600,3]);
  assert.equal(bossBalance.arena[14][0],5,'T5');assert.ok(bossBalance.arena[14][3]>=2,'two phases or more');
  assert.equal(run.units.length,1,'1:1');
  const traits=bossTraits(boss);
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move],[['에너지'],['실탄'],'원거리','고기동']);
  // The rail line and the Tri-Wing ring: the soft lock drops, two afterimages split off and pop on a hit.
  const seen=new Set();
  for(let i=0;i<60*14&&!seen.has('hubRing');i++){tick(run,1);for(const e of run.drain())seen.add(e.type);}
  assert.ok(seen.has('hubSnipeTell')&&seen.has('hubRing'),[...seen].join(','));
  const echoes=run.units.filter(u=>u.type==='echo'&&u.hp>0&&!u.departed);
  assert.equal(echoes.length,2);assert.ok(echoes.every(u=>u.role==='projection'));
  run.hit(echoes[0],5000,0,'player',center(echoes[0]),1,'beam');
  assert.ok(echoes[0].departed);assert.equal(boss.hp,ap);
  run.hit(boss,boss.maxHp*2,0,'player',center(boss),1,'beam');
  tick(run,1);assert.ok(run.combatComplete);
  tick(run,90);assert.equal(run.status,'won');assert.equal(run.ledger.net,80000);
  const native={campaign:{records:{}}};
  assert.ok(ui.settle(native,run)&&ui.settle(native,run));
  let saved=loadProfile(db);
  assert.deepEqual([saved.credits,saved.b],[p.credits+80000,p.b+70]);
  assert.ok(arenaWon(saved,14)&&saved.unlocks.scanTuning&&saved.osTuning.scanTuning&&saved.unlocks.archive14);
  assert.deepEqual(archiveList(saved).at(-1),{id:14,flag:'archive14',title:'회색 로그아웃 버튼 관측 일지',pages:['본문 준비 중']});
  assert.ok(benchRows('os','',saved).some(r=>r.action==='tune/scanTuning'&&r.value==='켜짐'));
  const retry=ui.sortie(stage());tick(retry,180);
  retry.hit(retry.units[0],1e7,0,'player',center(retry.units[0]),1,'beam');tick(retry,91);
  assert.equal(retry.ledger.net,0);assert.ok(ui.settle(native,retry));
  saved=loadProfile(db);assert.deepEqual([saved.credits,saved.b],[p.credits+80000,p.b+70]);
  // scanTuning: scan reach +35%, the scan cycle 35% quicker; the OS switch turns it off.
  const on=outfit(saved),off=outfit({...saved,osTuning:{...saved.osTuning,scanTuning:false}});
  assert.ok(Math.abs(on.stats.scanRange/off.stats.scanRange-1.35)<1e-9&&Math.abs(off.stats.scanCycle/on.stats.scanCycle-1.35)<1e-9);
});

test('C-14: a hard lock survives the ring; the scan holds the real signal and hollows the afterimages',()=>{
  const {run}=duel(),boss=run.units[0];
  for(let i=0;i<600&&run.hub.duelAt==null;i++)tick(run,1);
  assert.ok(run.hub.duelAt!=null,'the duel clock starts after the countdown');
  run.hub.ringAt=Infinity;
  for(let n=0;n<30&&run.target!==boss;n++){run.centerHardTarget(boss);tick(run,1);}
  run.step({...idleInput(),lock:true},dt);tick(run,2);
  assert.ok(run.hard&&run.target===boss);
  run.hub.ringAt=run.time;tick(run,2);
  assert.ok(run.hard&&run.target===boss,'L3: the hard lock is never released');
  assert.equal(run.units.filter(u=>u.type==='echo'&&u.hp>0&&!u.departed).length,2);
  assert.equal(run.stage.mission.interaction(run),'scan');
  run.stage.mission.input(run,{...idleInput(),scan:true});
  assert.ok(run.hub.identifiedUntil>run.time);
  assert.ok(run.units.filter(u=>u.type==='echo'&&!u.departed).every(u=>u.untargetable));
  assert.equal(run.stage.mission.interaction(run),null);
});

test('C-14 settlement uses the arena header and the actual duel clock',()=>{
  const {ui,run}=duel();
  tick(run,180);
  run.time=74.5;run.status='lost';
  const report=sortieReport(run);ui.report(report,run);
  assert.deepEqual(report.summary[0],{label:'결투 시간',value:'01:14'});
  assert.equal(report.kicker,'C-14　/　ARENA');
});

// ACT2-FINAL (A-05/A-06 S-4 b way): the original ACS 2,350 gave the counter assembly 7.7 staggers a minute; ACS 6,600 and
// length 4.2 keep it at most 3.5 (stage09-shop-arena A-06 cap) inside the C band.
test('C-14: the counter assembly wins inside the C band (60-90 s) with at most 3.5 staggers a minute and her speed under the ceiling',()=>{
  const p=profile(12),counter=kits.arena['14'];
  Object.assign(p.assembly,counter);p.inventory.push(...Object.values(counter));
  const {run}=duel(p),boss=run.units[0],state={};
  let staggers=0,peak=0;
  for(let i=0;i<150*60&&run.status==='active';i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    run.step(exaonePilotLoaded(run,state),dt);
    for(const e of run.drain())if(e.type==='stagger'&&e.id===boss.id)staggers++;
    if(i)peak=Math.max(peak,distance(boss,before)/dt);
  }
  assert.equal(run.status,'won',JSON.stringify({time:run.time,ap:run.actor.hp,boss:boss.hp}));
  assert.ok(run.time>=60&&run.time<=90,JSON.stringify({staggers,time:run.time}));
  assert.ok(staggers*60/run.time<=3.5,JSON.stringify({staggers,time:run.time}));
  assert.ok(peak<=43.40+1e-7,String(peak));
});
const {exaonePilot:exaonePilotLoaded}=await import('./exaone-pilot.mjs');

test('chapter 11 pays +75 B and chapter 12 +55 B once, and the debriefs name them (C-14 brings the other +70 B)',()=>{
  for(const [n,b,label] of [[11,75,'중앙 코어 1급 로그'],[12,55,'중립 허브 잔류 로그']]){
    const p=profile(n-1),before=p.b;
    assert.ok(settle(p,{contractId:n,id:'b-'+n,net:500000,score:90,grade:'A'}));
    assert.equal(p.b,before+b);
    assert.ok(settle(p,{contractId:n,id:'b-'+n+'-2',net:500000,score:90,grade:'A'}));
    assert.equal(p.b,before+b,'no second payment');
    assert.deepEqual(chapterDef(n).debrief.rows,[{label,first:'+'+b+' B',repeat:'이미 획득'}]);
  }
});

test('the chapter 11 and 12 rewards on the settlement screen: row, banner and 누적 B on the first win only',()=>{
  for(const [n,b,label,banner] of [[11,75,'중앙 코어 1급 로그','중앙 로그 +75B'],[12,55,'중립 허브 잔류 로그','잔류 로그 +55B']]){
    const stage=edition.stages.find(s=>s.episode===n);
    const show=p=>{
      const store=new Map([[saveKey,JSON.stringify(p)]]);
      const ui=edition.open({getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)},false,()=>{});
      const ledger={id:'screen-'+n,contractId:n,score:90,grade:'A',ratings:[1,1,1,1],par:1200,time:600,kills:40,
        gross:600000,base:560000,bonus:40000,bounty:0,ammo:0,repair:0,net:600000};
      const report={won:true,summary:[{label:'시간',value:'1'},{label:'격파',value:'2'},{label:'피해',value:'3'},{label:'획득',value:'4'}],
        details:[{label:'a',value:'1'}]};
      ui.report(report,{stage,ledger,frame:{repairKits:3},actor:{repair:1},receivedAttacks:[]});
      return report;
    };
    const first=profile(n-1),row=r=>[...r.settlement.payout,...r.settlement.review].find(x=>x.label===label);
    const report=show(first);
    assert.equal(row(report)?.value,'+'+b+' B',n);
    assert.ok(report.settlement.banners.includes(banner),JSON.stringify(report.settlement.banners));
    assert.equal(report.settlement.payout.find(x=>x.label==='누적 B').value,(first.b+b).toLocaleString('en-US')+' B');
    const repeat=show(profile(n));
    assert.equal(row(repeat)?.value,'이미 획득');
    assert.ok(!repeat.settlement.banners.includes(banner));
  }
});
