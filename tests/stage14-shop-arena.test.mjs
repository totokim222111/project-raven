// S14-D: the fourteenth shop tier (design/stage_14 5), arena B-07 MiniMax (stage_14 4), the OS tuning '다속성 무기 스위칭
// 보너스' it unlocks and the +300 B it pays (chapter 14 itself pays no B: campaign.json campaignB 0 / arenaB 300).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bossArmorFor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {incomingThreats} from '../dist/src/engine/incoming-threats.mjs';
import {center,displayMeters,distance} from '../dist/src/engine/space.mjs';
import {archiveList,benchRows} from '../dist/src/raven/bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,fourteenthShop,frameStats,partTypes,shopTiers,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {arenaAvailable,arenaWon,equip,freshProfile,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import {sortieReport} from '../dist/src/ui/mission-report.mjs';
import {patchArenaPilot} from './patch-arena-pilot.mjs';

const dt=1/60;
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const campaign=JSON.parse(readFileSync(new URL('../src/campaign.json',import.meta.url),'utf8'));
const tick=(run,count,input={})=>{for(let i=0;i<count;i++)run.step({...idleInput(),...input},dt);};
// cleared: chapters 1..n; the last chapter settles through settle() (its first-clear B and unlocks).
function profile(cleared){
  const p=freshProfile();
  p.clearedStages=Array.from({length:cleared-1},(_,i)=>i+1);
  p.contracts[1].clears=1;p.b=2495;p.credits=9000000;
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
function duel(rank,p=profile(14)){
  const entry=app(p);
  assert.ok(entry.ui.hangar.duel(rank),String(rank));
  return {...entry,run:entry.ui.sortie(entry.stage())};
}
function fixture(assembly={},unlocks={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);Object.assign(p.unlocks,unlocks);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  return run;
}
// A plain contact (missile-2 way) the player's rounds can hit.
const dummy=(run,id)=>{const x=0,y=2,z=-40,u={id,spec:{name:id},x,y,z,center:1,hp:1e6,maxHp:1e6,radius:1.4,stability:1e9,impact:0,impactRecovery:0,
  flash:0,hurt:0,stagger:0,recoil:0,contactPause:1e9,tickOrigin:{x,y,z},travelVelocity:{x:0,y:0,z:0},vx:0,vy:0,vz:0,flight:{exposed:0}};run.units.push(u);return u;};
const startClock=run=>{for(let i=0;i<600&&run.patch.duelAt==null;i++)tick(run,1);assert.ok(run.patch.duelAt!=null,'the duel clock starts after the countdown');};

test('tier 14: the original eight (names, slots, prices) open on the chapter 14 clear and persist',()=>{
  assert.deepEqual(fourteenthShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['sh-06','SH-06 패치워크 적응형 실드',360000,['ls']],
    ['pl-07','PL-07 퀸 공명 펄스 캐논',370000,['ra','la']],
    ['ecm-s3','ECM-S3 펄스 연막 차폐기',320000,['rs','ls']],
    ['tps-18','TPS-18 제로 딜레이 부스터',375000,['booster']],
    ['lg-09','LG-09 퀸 스텝 초경량 역관절',365000,['legs']],
    ['cr-12','CR-12 패치워크 하이브리드 코어',385000,['core']],
    ['hd-06','HD-06 퀸 멀티모달 센서 헤드',335000,['head']],
    ['os-shd','OS-SHD 긴급 펄스 아머 II',330000,['os']],
  ]);
  assert.equal(shopTiers.find(t=>t.tier===14).gate,'cleared');
  assert.ok(fourteenthShop.every(p=>p.tier===14&&catalog[p.id]===p));
  const locked=profile(13),open=profile(14);
  for(const part of fourteenthShop){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,'14장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false,part.id);
    const detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
    // The weapons wear a borrowed (tinted) model and say so (임시 외형), like tiers 10-13.
    if(part.kind)assert.deepEqual([part.modelStatus,detail.placeholder],['placeholder',true],part.id);
    // SH-06 lists what it learns up to; ECM-S3 its blackout time, not a shield reduction it does not have.
    if(part.id==='sh-06')assert.ok(detail.stats.some(s=>s.key==='reduction'&&Math.round(s.value)===88),JSON.stringify(detail.stats));
    if(part.id==='ecm-s3')assert.ok(detail.stats.some(s=>s.key==='screen')&&!detail.stats.some(s=>s.key==='reduction'),JSON.stringify(detail.stats));
    const cash=open.credits;
    assert.ok(purchase(open,part.id),part.id);
    assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id),part.id);
  }
  const back=loadProfile(app(open).db);
  for(const part of fourteenthShop)assert.ok(back.inventory.includes(part.id),part.id);
});

test('tier 14 data: EN load, notes, one attribute, ballistic class, display range, module classes',()=>{
  const weapons=fourteenthShop.filter(p=>p.kind);
  for(const p of weapons)assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.deepEqual(weapons.map(p=>[p.id,p.kind,p.trajectory,damageAttribute(p)]),[
    ['sh-06','shield','auto',0],['pl-07','plasma','direct',2],['ecm-s3','shield','auto',0]]);
  assert.deepEqual(['sh-06','pl-07','ecm-s3'].map(id=>partTypes[id].attribute),['방어','에너지','방어']);
  assert.match(catalog['sh-06'].note,/같은 속성 연속 피격 피해 최대 88% 경감/);
  assert.match(catalog['pl-07'].note,/공격 960 · 충격 580 · 사격마다 무작위 궤도 굴절/);
  assert.match(catalog['ecm-s3'].note,/8초간 광학·레이더 시야 완전 차단/);
  assert.match(catalog['tps-18'].note,/QB 재사용 지연 0.26초 · QB 추력 최상급/);
  assert.match(catalog['os-shd'].note,/3,500 → 5,500 .* 임무당 2회/);
  assert.equal(weaponSpecRows(catalog['pl-07'])[0].text,'직사');
  assert.equal(catalog['pl-07'].refraction,true);
  // DISPLAY-SCALE: the range is a display figure; the world value is a third of it.
  assert.ok(displayMeters(catalog['pl-07'].maxRange)===420&&Math.abs(catalog['pl-07'].maxRange-140)<1e-9);
  assert.deepEqual(['tps-18','lg-09','cr-12','hd-06','os-shd'].map(id=>partTypes[id].short),['제로 딜레이','역관절','3속성 균형','예고 감지','방어']);
});

test('SH-06 learns the attribute it is hit by: 60% less, then 7 points more a hit, down to 88% less; another attribute restarts',()=>{
  const run=fixture({ls:'sh-06'}),a=run.actor;
  a.hp=a.maxHp=1e6;
  const hit=action=>{const before=a.hp;run.hit(a,1000,0,'enemy',{x:0,y:2,z:-30},1,action);return Math.round((before-a.hp)*1e3)/1e3;};
  const plain=hit('enemy');
  run.releaseRound(3);assert.ok(run.guardUntil>run.time);assert.ok(run.playerGuard.adaptive);
  const kinetic=[0,1,2,3,4,5].map(()=>hit('enemy')/plain);
  assert.deepEqual(kinetic.map(x=>Math.round(x*100)),[40,33,26,19,12,12]);
  // An energy beam: the count starts again.
  const energy=hit('beam');
  run.guardUntil=0;const bare=hit('beam');run.guardUntil=run.time+1;
  assert.equal(Math.round(energy/bare*100),40);
  // ECM-S3: its blackout is data and runs on its own clock (a raised guard stays as it is).
  const e=fixture({rs:'ecm-s3',ls:'sh-06'});
  e.releaseRound(3);const guard=e.guardUntil;e.releaseRound(2);
  assert.ok(e.screenUntil>e.time+7.9);assert.equal(e.guardUntil,guard);assert.ok(e.playerGuard.adaptive);
});

test('TPS-18, LG-09, CR-12, HD-06 and OS-SHD on the frame',()=>{
  const base=frameStats({});
  const boost=frameStats({booster:'tps-18'});
  assert.deepEqual([boost.qbCooldown,boost.qbDuration],[.26,.36]);
  assert.ok(Object.values(catalog).filter(p=>p.allowed[0]==='booster').every(p=>(p.qbDuration??.2)<=.36&&(p.qbCooldown??1)>=.26));
  const legs=frameStats({legs:'lg-09'});
  assert.deepEqual([legs.ap-base.ap,legs.jumpScale,catalog['lg-09'].landingLag],[4900,1.9,0]);
  const core=frameStats({core:'cr-12'});
  assert.deepEqual([core.ap-base.ap,core.kineticMitigation,core.energyMitigation],[5200,.18,.18]);
  // The three attributes come in 18% lighter: kinetic and blast through the kinetic rule, energy through its own.
  const plain=fixture(),hard=fixture({core:'cr-12'});
  for(const run of [plain,hard])run.actor.hp=run.actor.maxHp=1e6;
  const take=(run,action)=>{const before=run.actor.hp;run.hit(run.actor,1000,0,'enemy',{x:0,y:2,z:-30},1,action);return before-run.actor.hp;};
  for(const action of ['enemy','blast','beam'])assert.ok(Math.abs(take(hard,action)/take(plain,action)-.82)<1e-9,action);
  const head=frameStats({head:'hd-06'});assert.deepEqual([head.ap-base.ap,head.warningLead],[1850,.35]);
  // HD-06: a round 2.6 s out is announced (the default horizon is 2.4 s).
  for(const [assembly,started] of [[{},false],[{head:'hd-06'},true]]){
    const run=fixture(assembly);
    run.shot('enemy',{x:0,y:center(run.actor).y,z:-2.6*120},{x:0,y:0,z:1},120,900,100,400,'enemy',null,0);
    assert.equal(incomingThreats(run)[0]?.started,started,JSON.stringify(assembly));
  }
  // OS-SHD: pulse armour 5,500, twice a sortie (ACS reset each time).
  const p=freshProfile();p.assembly.os='os-shd';
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  assert.ok(run.armorReady);run.useAssaultArmor();assert.equal(run.pulseShield,5500);
  run.pulseShield=0;assert.ok(run.armorReady,'a second use');run.useAssaultArmor();assert.equal(run.pulseShield,5500);
  assert.equal(run.armorReady,false);assert.ok(run.zones.has('assault-armor-spent'));
  const pa=freshProfile();pa.assembly.os='os-pa';
  const once=new ContractSortie(turretTestStage([]),outfit(pa));once.useAssaultArmor();assert.equal(once.armorReady,false);
});

test('switchTuning: firing another attribute opens 3 s of +18% weapon damage; the OS switch turns it off',()=>{
  const flags={switchTuning:true};
  const run=fixture({ra:'tk-04',rs:'api-6'},flags);
  assert.deepEqual(run.frame.switchBonus,{seconds:3,damage:1.18});
  assert.equal(outfit({...freshProfile(),unlocks:{...freshProfile().unlocks,...flags},osTuning:{...freshProfile().osTuning,switchTuning:false}}).switchBonus,undefined);
  assert.equal(outfit(freshProfile()).switchBonus,undefined);
  const fitted=run.frame.weapons.map(w=>w.damage);
  // The first round sets the attribute; the same attribute again opens nothing.
  assert.equal(run.switchScale(0),1);assert.ok(run.releaseRound(0));assert.equal(run.switchAttr,0);assert.equal(run.switchUntil,undefined);
  // Another attribute: the switching round and the next 3 s carry +18% (the round leaves with the scaled damage).
  assert.equal(run.switchScale(2),1.18);
  const seen=[];run.releaseFittedRound=function(slot,weapon){seen.push(weapon.damage);return {};};
  assert.ok(run.releaseRound(2));assert.equal(run.switchAttr,1);assert.ok(Math.abs(run.switchUntil-run.time-3)<1e-9);
  assert.ok(Math.abs(seen[0]/fitted[2]-1.18)<1e-9);
  assert.equal(run.switchScale(0),1.18,'inside the window every weapon');
  run.time+=3.01;assert.equal(run.switchScale(2),1,'the same attribute after the window');
  assert.deepEqual(run.frame.weapons.map(w=>w.damage),fitted,'the fitted values stay');
});

function arenaOpen(rank){
  const before=app(profile(13));
  assert.equal(before.ui.hangar.duel(rank),false);
  assert.equal(arenaAvailable(profile(13),rank),false);
  const p=profile(14),{ui,db,stage,run}=duel(rank,p),boss=run.units[0];
  const balance=bossBalance.arena[rank];
  assert.deepEqual([run.stage.arena.format,boss.spec.name,boss.spec.arenaPilot,boss.hp,boss.stability,run.arenaCountdown],
    ['B-07','패치워크 퀸','미니맥스',Math.round(25500*balance[1]*bossBalance.length),7500,3]);
  assert.equal(balance[0],4,'T4 (B rank)');assert.ok(balance[3]>=2,'two phases or more');
  assert.equal(run.units.length,1,'1:1');
  return {p,ui,db,stage,run,boss};
}

test('B-07 opens with chapter fourteen, fights one MiniMax whose armour alone adapts, waves and missiles, pays once and lists its tuning and archive',()=>{
  const {p,ui,db,stage,run,boss}=arenaOpen(7);
  assert.deepEqual(bossTraits(boss).resist,[]);
  startClock(run);
  assert.deepEqual([boss.patchLearned,boss.liveArmor],[[],[1,1,1,1]]);
  // ① 3,000 of 실탄 (after her armour) -> 실탄 −70%, the others +25%; the scan label names it. The pilot learns nothing.
  run.patch.shockAt=run.patch.missileAt=Infinity;
  for(let n=0;n<4;n++)run.hit(boss,800,0,'player',center(boss),1,'burst',null,{slot:0});
  assert.deepEqual([boss.patchLearned,boss.liveArmor],[[0],[.3,1.25,1.25,1]]);
  assert.deepEqual(bossArmorFor(boss,catalog['tk-01']).damage,.3);
  assert.deepEqual([bossTraits(boss).resist,bossTraits(boss).weak],[['실탄'],['폭발','에너지']]);
  assert.match(run.stage.mission.scanLabel(run).text,/장갑 학습 · 실탄 내성 · 폭발·에너지 취약/);
  assert.equal(run.actor.liveArmor,undefined);
  // Phase 1 holds one: a second attribute releases the first.
  for(let n=0;n<4;n++)run.hit(boss,800/1.25,0,'player',center(boss),1,'blast',null,{slot:2});
  assert.deepEqual(boss.patchLearned,[1]);
  // ② the shockwave: a warning, two floor rings 35 m out and 7 m high; a stagger before the first beat withdraws it.
  run.patch.shockAt=run.time;run.patch.heavyAt=0;run.nextBossHeavy=0;
  Object.assign(run.actor,{x:boss.x,z:boss.z+20});
  const seen=new Set();
  for(let i=0;i<600&&!seen.has('patchShockTell');i++){Object.assign(run.actor,{x:boss.x,z:boss.z+20});tick(run,1);for(const e of run.drain())seen.add(e.type);}
  const rings=run.hazards.filter(h=>h.kind==='ring'&&h.ownerId===boss.id);
  assert.equal(rings.length,2);assert.deepEqual([rings[0].reach,rings[0].damage,rings[0].high-rings[0].pos.y],[35,440,7]);
  boss.stagger=1;tick(run,1);
  assert.equal(run.hazards.filter(h=>h.kind==='ring').length,0,'withdrawn');boss.stagger=0;
  // ③ the three-colour missiles.
  run.patch.missileAt=run.time;run.patch.shockAt=Infinity;let thrown=0;
  for(let i=0;i<600&&thrown<3;i++){tick(run,1);thrown+=run.drain().filter(e=>e.type==='patchMissile').length;}
  assert.equal(thrown,3);
  // Win: 120,000 (B rank complete bonus included) and +300 B once; the OS tuning and archive #07.
  run.hit(boss,boss.maxHp*2,0,'player',center(boss),1,'beam');
  tick(run,1);assert.ok(run.combatComplete);
  tick(run,90);assert.equal(run.status,'won');assert.equal(run.ledger.net,120000);
  const native={campaign:{records:{}}};
  assert.ok(ui.settle(native,run)&&ui.settle(native,run));
  let saved=loadProfile(db);
  assert.deepEqual([saved.credits,saved.b],[p.credits+120000,p.b+300]);
  assert.ok(arenaWon(saved,7)&&saved.unlocks.switchTuning&&saved.osTuning.switchTuning&&saved.unlocks.archive07);
  assert.deepEqual(archiveList(saved).find(a=>a.flag==='archive07'),{id:'07',flag:'archive07',title:'축제 돔과 멀티모달 공명 설계',pages:['본문 준비 중']});
  assert.ok(benchRows('os','',saved).some(r=>r.action==='tune/switchTuning'&&r.value==='켜짐'));
  assert.deepEqual(outfit(saved).switchBonus,{seconds:3,damage:1.18});
  const retry=ui.sortie(stage());tick(retry,180);
  retry.hit(retry.units[0],1e8,0,'player',center(retry.units[0]),1,'beam');tick(retry,91);
  assert.equal(retry.ledger.net,0);assert.ok(ui.settle(native,retry));
  saved=loadProfile(db);assert.deepEqual([saved.credits,saved.b],[p.credits+120000,p.b+300]);
});

// A-05/A-06/C-14/B-09/B-08 (S-4 b) way: the original ACS 2,850 gave the counter assembly 6~7 staggers a minute; ACS 7,500
// with the B length keeps it at most 3.5 inside the B band (80-120 s), and the boss under the speed ceiling. Her armour
// adapts all fight long (the counter kit carries three attributes).
test('B-07: the counter assembly wins inside the B band (80-120 s) with at most 3.5 staggers a minute while her armour adapts',()=>{
  const p=profile(14),counter=kits.arena['7'];
  Object.assign(p.assembly,counter);p.inventory.push(...Object.values(counter));
  const {run}=duel(7,p),boss=run.units[0],state={};
  let staggers=0,peak=0,adapted=0,waves=0;
  for(let i=0;i<160*60&&run.status==='active';i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    run.step(patchArenaPilot(run,state),dt);
    for(const e of run.drain()){
      if(e.type==='stagger'&&e.id===boss.id)staggers++;
      if(e.type==='patchAdapt')adapted++;
      if(e.type==='patchShock'&&e.beat===1)waves++;
    }
    if(i)peak=Math.max(peak,distance(boss,before)/dt);
  }
  assert.equal(run.status,'won',JSON.stringify({time:run.time,ap:run.actor.hp,boss:boss.hp}));
  assert.ok(run.time>=80&&run.time<=120,JSON.stringify({staggers,time:run.time}));
  assert.ok(staggers*60/run.time<=3.5,JSON.stringify({staggers,time:run.time}));
  assert.ok(adapted>=2&&waves>=2,JSON.stringify({adapted,waves}));
  assert.ok(peak<=43.40+1e-7,String(peak));
});

test('B-07 settlement: the arena header, the actual duel clock and the arena track',()=>{
  const {ui,run}=duel(7);
  assert.equal(run.scoreTrack('combat'),'arena');assert.equal(run.scoreTrack('boss'),'arena');
  tick(run,180);
  run.time=97.5;run.status='lost';
  const report=sortieReport(run);ui.report(report,run);
  assert.deepEqual(report.summary[0],{label:'결투 시간',value:'01:37'});
  assert.equal(report.kicker,'B-07　/　ARENA');
});

test('+300 B: chapter 14 pays none, B-07 +300 on the first win (the original split)',()=>{
  const row=campaign.find(c=>c.number===14);
  assert.deepEqual([row.campaignB,row.arenaB,row.bReward],[0,300,300]);
  const p=profile(13),before=p.b;
  assert.ok(settle(p,{contractId:14,id:'b-14',net:600000,score:90,grade:'A'}));
  assert.equal(p.b,before,'the chapter clear itself pays no B');
  assert.ok(settle(p,{arenaRank:7,id:'b-a7',net:1000,score:90,grade:'승리'}));
  assert.equal(p.b,before+300);
  assert.ok(settle(p,{arenaRank:7,id:'b-a7-2',net:0,score:90,grade:'승리'}));
  assert.equal(p.b,before+300,'no second payment');
});
