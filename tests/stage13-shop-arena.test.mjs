// S13-D: the thirteenth shop tier (design/stage_13 4), arena B-09 GLM and B-08 Kimi (stage_13 4) and the +520 B they pay
// (chapter 13 itself pays no B: campaign.json campaignB 0 / arenaB 520 = 240 + 280).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bossArmorFor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,displayMeters,distance} from '../dist/src/engine/space.mjs';
import {archiveList,benchRows} from '../dist/src/raven/bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,frameStats,partTypes,shopTiers,thirteenthShop,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {arenaAvailable,arenaWon,equip,freshProfile,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import {sortieReport} from '../dist/src/ui/mission-report.mjs';
import {mirrorArenaPilot} from './mirror-arena-pilot.mjs';

const dt=1/60;
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const campaign=JSON.parse(readFileSync(new URL('../src/campaign.json',import.meta.url),'utf8'));
const tick=(run,count,input={})=>{for(let i=0;i<count;i++)run.step({...idleInput(),...input},dt);};
// cleared: chapters 1..n; the last chapter settles through settle() (its first-clear B and unlocks).
function profile(cleared){
  const p=freshProfile();
  p.clearedStages=Array.from({length:cleared-1},(_,i)=>i+1);
  p.contracts[1].clears=1;p.b=1975;p.credits=8000000;
  for(const flag of ['stage08Shop','stage09Shop','arenaA05Qwen','stage10Shop'])p.unlocks[flag]=true;
  assert.ok(settle(p,{contractId:cleared,id:'clear-'+cleared,net:600000,score:90,grade:'A'}));
  return p;
}
function app(p){
  let stage;
  const store=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  const ui=edition.open(db,true,selected=>{stage=selected;});
  return {ui,db,stage:()=>stage};
}
function duel(rank,p=profile(13)){
  const entry=app(p);
  assert.ok(entry.ui.hangar.duel(rank),String(rank));
  return {...entry,run:entry.ui.sortie(entry.stage())};
}
function fixture(assembly={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  return run;
}
// A plain contact (missile-2 way) the player's rounds can hit.
const dummy=(run,id)=>{const x=0,y=2,z=-40,u={id,spec:{name:id},x,y,z,center:1,hp:1e6,maxHp:1e6,radius:1.4,stability:1e9,impact:0,impactRecovery:0,
  flash:0,hurt:0,stagger:0,recoil:0,contactPause:1e9,tickOrigin:{x,y,z},travelVelocity:{x:0,y:0,z:0},vx:0,vy:0,vz:0,flight:{exposed:0}};run.units.push(u);return u;};
const startClock=run=>{for(let i=0;i<600&&run.mirror.duelAt==null;i++)tick(run,1);assert.ok(run.mirror.duelAt!=null,'the duel clock starts after the countdown');};

test('tier 13: the original eight (names, slots, prices) open on the chapter 13 clear and persist',()=>{
  assert.deepEqual(thirteenthShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['shu-01','SHU-01 문라이트 초승달 런처',355000,['ra','la']],
    ['knt-09','KNT-09 트윈 키네틱 오토캐논',340000,['ra','la']],
    ['bz-10','BZ-10 미러 트윈 박격포',365000,['rs','ls']],
    ['ecm-d2','ECM-D2 미러 디코이 포드',310000,['ls']],
    ['cr-11','CR-11 문라이트 경량 고출력 코어',360000,['core']],
    ['ar-08','AR-08 퀵스위치 복합 팔',315000,['arms']],
    ['ctx-4096k','CTX-4096K 문라이트 제너레이터',380000,['generator']],
    ['os-sw','OS-SW 웨폰 베이 고속 전환',290000,['os']],
  ]);
  assert.equal(shopTiers.find(t=>t.tier===13).gate,'cleared');
  assert.ok(thirteenthShop.every(p=>p.tier===13&&catalog[p.id]===p));
  const locked=profile(12),open=profile(13);
  for(const part of thirteenthShop){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,'13장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false,part.id);
    const detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
    // The weapons wear a borrowed (tinted) model and say so (임시 외형), like tiers 10-12.
    if(part.kind)assert.deepEqual([part.modelStatus,detail.placeholder],['placeholder',true],part.id);
    // ECM-D2 lists its decoy time, not a shield reduction it does not have.
    if(part.id==='ecm-d2')assert.ok(detail.stats.some(s=>s.key==='decoy')&&!detail.stats.some(s=>s.key==='reduction'),JSON.stringify(detail.stats));
    const cash=open.credits;
    assert.ok(purchase(open,part.id),part.id);
    assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id),part.id);
  }
  const back=loadProfile(app(open).db);
  for(const part of thirteenthShop)assert.ok(back.inventory.includes(part.id),part.id);
});

test('tier 13 weapon data: EN load, notes, one attribute, ballistic class, display ranges',()=>{
  const weapons=thirteenthShop.filter(p=>p.kind);
  for(const p of weapons)assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.deepEqual(weapons.map(p=>[p.id,p.kind,p.trajectory,damageAttribute(p)]),[
    ['shu-01','carbine','direct',2],['knt-09','rapid','direct',0],['bz-10','dualGrenade','arc',1],['ecm-d2','shield','auto',0]]);
  assert.deepEqual(['shu-01','knt-09','bz-10','ecm-d2'].map(id=>partTypes[id].attribute),['에너지','실탄','폭발','방어']);
  assert.match(catalog['shu-01'].note,/480 × 2 · 명중 시 EN \+120 회수/);
  assert.match(catalog['knt-09'].note,/공격 110 × 2 · 충격 78 × 2/);
  assert.match(catalog['bz-10'].note,/1,320 × 2 · 방어 관통 30%/);
  assert.match(catalog['ecm-d2'].note,/6초간 적 락온을 대신 맞는 홀로그램 분신 사출 · 쿨타임 18초/);
  assert.deepEqual([catalog['ecm-d2'].allowed,catalog['ecm-d2'].cycle],[['ls'],18]);
  assert.equal(weaponSpecRows(catalog['bz-10'])[0].text,'곡사');
  assert.ok(weaponSpecRows(catalog['shu-01']).some(r=>r.key==='enOnHit'&&r.value===120));
  // DISPLAY-SCALE: the ranges are display figures; the world value is a third of them.
  for(const [id,reach] of [['shu-01',390],['knt-09',385],['bz-10',460]])
    assert.ok(displayMeters(catalog[id].maxRange)===reach&&Math.abs(catalog[id].maxRange-reach/3)<1e-9,id);
});

test('SHU-01 takes 120 EN back on a hit; BZ-10 pierces 30% of a boss resistance',()=>{
  const run=fixture({ra:'shu-01'}),a=run.actor;
  const target=dummy(run,'dummy-1');
  a.en=1000;
  run.hit(target,100,0,'player',center(target),1,'burst',null,{slot:0});
  assert.equal(a.en,1120);
  a.en=a.maxEn-50;run.hit(target,100,0,'player',center(target),1,'burst',null,{slot:0});
  assert.equal(a.en,a.maxEn,'never past the generator');
  const plain=fixture({ra:'tk-04'});plain.actor.en=1000;
  const d2=dummy(plain,'dummy-2');plain.hit(d2,100,0,'player',center(d2),1,'burst',null,{slot:0});
  assert.equal(plain.actor.en,1000);
  // BZ-10 against GLM (blast weak 1.12) and Kimi (blast resistant .94): the RG-01 rule gives back 30% of a resistance.
  assert.equal(catalog['bz-10'].armorPenetration,.30);
  assert.equal(bossArmorFor({type:'arena-kimi',bossBalance:{tier:4}},catalog['bz-10']).damage,.94);
});

test('CR-11, AR-08, CTX-4096K, OS-SW, ECM-D2 and MSL-14 (forgery) on the frame',()=>{
  const base=frameStats({});
  const core=frameStats({core:'cr-11'});
  assert.equal(core.ap,base.ap+4600);assert.ok(Math.abs(core.hoverDrain-.70)<1e-9);
  const q=freshProfile(),r=freshProfile();q.assembly.core='cr-11';
  assert.ok(Math.abs(outfit(q).flightDrain/outfit(r).flightDrain-.70)<1e-9);
  assert.equal(frameStats({core:'cr-11',legs:'qd-01'}).hoverDrain,.45*.70);
  const arms=frameStats({arms:'ar-08'});assert.deepEqual([arms.tracking/frameStats({}).tracking*100,arms.meleeAptitude],[142,140]);
  const gen=frameStats({generator:'ctx-4096k'});assert.deepEqual([gen.en,gen.efficiency],[6800,4000]);
  const g=freshProfile();g.assembly.generator='ctx-4096k';
  const f=outfit(g);assert.ok(Math.abs(f.airRechargeDelay-f.rechargeDelay*.75)<1e-9);
  assert.equal('airRechargeDelay' in outfit(freshProfile()),false);
  // The generator's recovery delay after a spend: shorter airborne, unchanged on the ground.
  const run=fixture({generator:'ctx-4096k'}),a=run.actor;
  a.grounded=true;run.spend(10);assert.equal(a.delay,run.frame.rechargeDelay);
  a.grounded=false;run.spend(10);assert.equal(a.delay,run.frame.airRechargeDelay);
  const o=freshProfile();o.assembly.os='os-sw';assert.equal(outfit(o).assaultArmor,null);
  assert.deepEqual(catalog['os-sw'].weaponBay,{swapCut:.3,firstShotDamage:.15});
  assert.equal(catalog['ar-08'].weaponSwap,1.5);
  // ECM-D2 deploys from the left shoulder like a shield; the decoy itself is data (no guard reduction).
  const d=fixture({ls:'ecm-d2'});
  d.releaseRound(3);assert.ok(d.guardUntil>d.time);assert.equal(d.playerGuard.decoy,true);
  const hp=d.actor.hp;d.hit(d.actor,300,0,'enemy',{x:0,y:2,z:-30},1,'enemy');
  assert.ok(d.actor.hp<hp,'the hologram does not shield the frame');
  // MSL-14's electronic tracking: chapter 13's forged signal cannot move the lock (frame.forgeryImmune).
  const m=freshProfile();m.assembly.rs='msl-14';
  assert.equal(outfit(m).forgeryImmune,true);assert.equal('forgeryImmune' in outfit(freshProfile()),false);
});

function arenaOpen(rank,ap,acs,name,frame,prize,b,flag,tuning,archive){
  const before=app(profile(12));
  assert.equal(before.ui.hangar.duel(rank),false);
  assert.equal(arenaAvailable(profile(12),rank),false);
  const p=profile(13),{ui,db,stage,run}=duel(rank,p),boss=run.units[0];
  const balance=bossBalance.arena[rank];
  assert.deepEqual([run.stage.arena.format,boss.spec.name,boss.spec.arenaPilot,boss.hp,boss.stability,run.arenaCountdown],
    ['B-0'+rank,frame,name,Math.round(ap*balance[1]*bossBalance.length),acs,3]);
  assert.equal(balance[0],4,'T4 (B rank)');assert.ok(balance[3]>=2,'two phases or more');
  assert.equal(run.units.length,1,'1:1');
  return {p,ui,db,stage,run,boss,finish(){
    run.hit(boss,boss.maxHp*2,0,'player',center(boss),1,'beam');
    tick(run,1);assert.ok(run.combatComplete);
    tick(run,90);assert.equal(run.status,'won');assert.equal(run.ledger.net,prize);
    const native={campaign:{records:{}}};
    assert.ok(ui.settle(native,run)&&ui.settle(native,run));
    let saved=loadProfile(db);
    assert.deepEqual([saved.credits,saved.b],[p.credits+prize,p.b+b]);
    assert.ok(arenaWon(saved,rank)&&saved.unlocks[flag]&&saved.osTuning[flag]&&saved.unlocks['archive0'+rank]);
    assert.deepEqual(archiveList(saved).find(a=>a.flag==='archive0'+rank),{id:'0'+rank,flag:'archive0'+rank,title:archive,pages:['본문 준비 중']});
    assert.ok(benchRows('os','',saved).some(r=>r.action==='tune/'+flag&&r.value==='켜짐'));
    const retry=ui.sortie(stage());tick(retry,180);
    retry.hit(retry.units[0],1e8,0,'player',center(retry.units[0]),1,'beam');tick(retry,91);
    assert.equal(retry.ledger.net,0);assert.ok(ui.settle(native,retry));
    saved=loadProfile(db);assert.deepEqual([saved.credits,saved.b],[p.credits+prize,p.b+b]);
    return saved;
  }};
}

test('B-09 opens with chapter thirteen, fights one GLM (decoys only), forges the lock, pays once and lists its tuning and archive',()=>{
  const {run,boss,finish}=arenaOpen(9,18800,8000,'지엘엠','미러 아티팩트',90000,240,'attentionLockTuning',null,'제3세력 위조 발주서 기록');
  const traits=bossTraits(boss);
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move],[['에너지'],['폭발'],'중거리','고기동']);
  startClock(run);
  // The decoys split off; a lock on her lands on a decoy (forged), the scan holds the real signal.
  run.mirror.decoyAt=run.time;run.mirror.cannonAt=Infinity;tick(run,2);
  const live=()=>run.units.filter(u=>u.type==='decoy'&&u.hp>0&&!u.departed);
  assert.equal(live().length,3);assert.ok(live().every(u=>u.role==='projection'));
  for(let n=0;n<40&&!run.target;n++){run.centerHardTarget?.(boss);tick(run,1);}
  run.step({...idleInput(),lock:true},dt);tick(run,4);
  assert.ok(run.target?.type==='decoy','the forged signal holds the lock on a decoy');
  assert.equal(run.stage.mission.interaction(run),'scan');
  run.stage.mission.input(run,{...idleInput(),scan:true});
  assert.ok(run.mirror.identifiedUntil>run.time);assert.ok(live().every(u=>u.untargetable));
  assert.equal(run.stage.mission.interaction(run),null);
  // A decoy pops on its first hit and her AP stays.
  run.mirror.identifiedUntil=0;for(const u of live())u.untargetable=false;
  const hp=boss.hp,decoy=live()[0];run.hit(decoy,5000,0,'player',center(decoy),1,'beam');
  assert.ok(decoy.departed);assert.equal(boss.hp,hp);
  // The cannon: a warned 580 round.
  run.mirror.cannonAt=run.time;run.mirror.heavyAt=0;run.nextBossHeavy=0;const seen=new Set();
  for(let i=0;i<180&&!seen.has('mirrorCannon');i++){tick(run,1);for(const e of run.drain())seen.add(e.type);}
  assert.ok(seen.has('mirrorCannonTell')&&seen.has('mirrorCannon'),[...seen].join(','));
  const saved=finish();
  // attentionLockTuning: the band a ready lock holds past the capture range is 25% wider; the OS switch turns it off.
  const on=outfit(saved),off=outfit({...saved,osTuning:{...saved.osTuning,attentionLockTuning:false}});
  assert.ok(Math.abs((on.captureReleaseRange-on.captureRange)/(off.captureReleaseRange-off.captureRange)-1.25)<1e-9);
  assert.equal(on.captureRange,off.captureRange,'acquiring still stops at 350 m');
});

test('B-09: MSL-14 (forgeryImmune) keeps the lock on GLM while the decoys fly',()=>{
  const p=profile(13);p.assembly.rs='msl-14';p.inventory.push('msl-14');
  const {run}=duel(9,p),boss=run.units[0];
  startClock(run);run.mirror.decoyAt=run.time;run.mirror.cannonAt=Infinity;tick(run,2);
  assert.equal(run.stage.mission.interaction(run),null,'nothing to tell apart');
  for(let n=0;n<40&&run.target!==boss;n++){run.centerHardTarget?.(boss);tick(run,1);}
  assert.equal(run.target,boss);
});

test('B-08 opens with chapter thirteen, fights one Kimi in her band, drains EN fairly, pays once and lists its tuning and archive',()=>{
  const {run,boss,finish}=arenaOpen(8,18000,7000,'키미','문라이트 클론',100000,280,'generatorRecoveryTuning',null,'롱 컨텍스트 궤도 관측 기록');
  const traits=bossTraits(boss);
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move],[['에너지'],['실탄'],'원거리','고기동']);
  startClock(run);
  // The drain line: warned, then it takes EN but always leaves a quick boost and a half, and heals her that much.
  run.mirror.shurikenAt=Infinity;run.mirror.drainAt=run.time;run.mirror.heavyAt=0;run.nextBossHeavy=0;
  boss.hp=boss.maxHp-2000;
  const a=run.actor,seen=new Set();
  for(let i=0;i<180&&!seen.has('mirrorDrain');i++){
    if(run.shotAnnouncements?.get('mirror-drain'))Object.assign(a,{vx:0,vy:0,vz:0});
    tick(run,1);for(const e of run.drain())seen.add(e.type);
  }
  assert.ok(seen.has('mirrorDrainTell')&&seen.has('mirrorDrain'),[...seen].join(','));
  assert.ok(a.en>=Math.min(a.maxEn,run.frame.qb.cost*1.5)-1e-6&&!a.enDepleted);
  // The shuriken: five homing rounds after a tell.
  run.mirror.shurikenAt=run.time;run.mirror.drainAt=Infinity;let thrown=0;
  for(let i=0;i<900&&thrown<5;i++){tick(run,1);thrown+=run.drain().filter(e=>e.type==='mirrorShuriken').length;}
  assert.equal(thrown,5);
  // Her band over the venue floor.
  assert.ok(boss.y>=20&&boss.y<=90,String(boss.y));
  const saved=finish();
  // generatorRecoveryTuning: EN recovery +18%; the OS switch turns it off.
  const on=outfit(saved),off=outfit({...saved,osTuning:{...saved.osTuning,generatorRecoveryTuning:false}});
  assert.ok(Math.abs(on.recharge/off.recharge-1.18)<1e-9);
});

// A-05/A-06/C-14 (S-4 b) way: the original ACS (2,250 / 2,180) gave the counter assemblies 9+ staggers a minute; ACS 8,000 /
// 7,000 with the B lengths keep them at most 3.5 inside the B band (80-120 s), and the bosses under the speed ceiling.
for(const rank of [9,8])test(`B-0${rank}: the counter assembly wins inside the B band (80-120 s) with at most 3.5 staggers a minute`,()=>{
  const p=profile(13),counter=kits.arena[String(rank)];
  Object.assign(p.assembly,counter);p.inventory.push(...Object.values(counter));
  const {run}=duel(rank,p),boss=run.units[0],state={};
  let staggers=0,peak=0;
  for(let i=0;i<160*60&&run.status==='active';i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    run.step(mirrorArenaPilot(run,state),dt);
    for(const e of run.drain())if(e.type==='stagger'&&e.id===boss.id)staggers++;
    if(i)peak=Math.max(peak,distance(boss,before)/dt);
  }
  assert.equal(run.status,'won',JSON.stringify({time:run.time,ap:run.actor.hp,boss:boss.hp}));
  assert.ok(run.time>=80&&run.time<=120,JSON.stringify({staggers,time:run.time}));
  assert.ok(staggers*60/run.time<=3.5,JSON.stringify({staggers,time:run.time}));
  assert.ok(peak<=43.40+1e-7,String(peak));
});

test('B-09 / B-08 settlement: the arena header, the actual duel clock and the arena track',()=>{
  for(const rank of [9,8]){
    const {ui,run}=duel(rank);
    assert.equal(run.scoreTrack('combat'),'arena');assert.equal(run.scoreTrack('boss'),'arena');
    tick(run,180);
    run.time=97.5;run.status='lost';
    const report=sortieReport(run);ui.report(report,run);
    assert.deepEqual(report.summary[0],{label:'결투 시간',value:'01:37'});
    assert.equal(report.kicker,'B-0'+rank+'　/　ARENA');
  }
});

test('+520 B: chapter 13 pays none, B-09 +240 and B-08 +280 on the first win (the original split)',()=>{
  const row=campaign.find(c=>c.number===13);
  assert.deepEqual([row.campaignB,row.arenaB,row.bReward],[0,520,520]);
  const p=profile(12),before=p.b;
  assert.ok(settle(p,{contractId:13,id:'b-13',net:600000,score:90,grade:'A'}));
  assert.equal(p.b,before,'the chapter clear itself pays no B');
  for(const [rank,b] of [[9,240],[8,280]]){
    const was=p.b;
    assert.ok(settle(p,{arenaRank:rank,id:'b-a'+rank,net:1000,score:90,grade:'승리'}));
    assert.equal(p.b,was+b);
    assert.ok(settle(p,{arenaRank:rank,id:'b-a'+rank+'-2',net:0,score:90,grade:'승리'}));
    assert.equal(p.b,was+b,'no second payment');
  }
  assert.equal(p.b,before+520);
});
