// S18/19-D: the eighteenth shop tier (design/stage_18 3), the nineteenth shop tier (design/stage_19 4), the cold link
// (17th/18th-tier cold shares -> chapter 18's frame.freezeScale, the thaw hook, PL-09's frozen armour), arena A-04 DeepSeek
// (stage_18 3: AP 27,500 · ACS 3,100, +160,000 CR, +671B on the win (P-04 (a)), OS tuning '고래 장갑 코어 내구도 강화
// (최대 AP +1,500 영구 추가)', archive #04) and the 4,000B frontier grade display (stage_19 1).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,displayMeters,distance,worldMeters} from '../dist/src/engine/space.mjs';
import {archiveList,benchRows} from '../dist/src/raven/bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {giantDamage} from '../dist/src/raven/giant-parts.mjs';
import {c01Giant} from '../dist/src/raven/plaza-combat.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,eighteenthShop,frameStats,nineteenthShop,partTypes,shopTiers,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {arenaAvailable,arenaWon,buildStats,earnedB,equip,freshProfile,loadProfile,modelGrade,purchase,saveKey,settle,whaleArmorAP} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {stage18,camelMarks} from '../dist/src/raven/stage18.mjs';
import {camelId,camelRules,freezeEn,humpPartIds,shieldPoint,stormStrength,thawEn} from '../dist/src/raven/camel-combat.mjs';
import {fortress,toWorld} from '../dist/src/raven/camel-layout.mjs';
import {deepseekRules} from '../dist/src/raven/deepseek-arena.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import {deepseekArenaPilot} from './deepseek-arena-pilot.mjs';

const dt=1/60;
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const campaign=JSON.parse(readFileSync(new URL('../src/campaign.json',import.meta.url),'utf8'));
const tick=(run,count,input={})=>{for(let i=0;i<count;i++)run.step({...idleInput(),...input},dt);};
// cleared: chapters 1..n; the last chapter settles through settle() (its first-clear B and unlocks).
function profile(cleared){
  const p=freshProfile();
  p.clearedStages=Array.from({length:cleared-1},(_,i)=>i+1);
  p.contracts[1].clears=1;p.b=3100;p.credits=9000000;
  for(const flag of ['stage08Shop','stage09Shop','arenaA05Qwen','stage10Shop'])p.unlocks[flag]=true;
  assert.ok(settle(p,{contractId:cleared,id:'clear-'+cleared,net:900000,score:90,grade:'A'}));
  return p;
}
function app(p){
  let stage;
  const store=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  const ui=edition.open(db,true,selected=>{stage=selected;});
  return {ui,db,stage:()=>stage};
}
function duel(rank,p){
  const entry=app(p);
  assert.ok(entry.ui.hangar.duel(rank),'the duel launches');
  const run=entry.ui.sortie(entry.stage());
  return {...entry,run};
}
function fixture(assembly={},unlocks={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);Object.assign(p.unlocks,unlocks);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  return run;
}
function shopTier(list,tier,names){
  assert.deepEqual(list.map(p=>[p.id,p.name,p.price,p.allowed]),names);
  assert.equal(shopTiers.find(t=>t.tier===tier).gate,'cleared');
  assert.ok(list.every(p=>p.tier===tier&&catalog[p.id]===p));
  const locked=profile(tier-1),open=profile(tier);
  assert.ok(open.unlocks['stage'+tier+'Shop'],'the chapter clear flag');
  for(const part of list){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,tier+'장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false,part.id);
    const detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
    assert.ok(detail.stats.every(s=>s.after==null||typeof s.after!=='number'||Number.isFinite(s.after)),part.id+' has no NaN row');
    if(part.kind)assert.deepEqual([part.modelStatus,detail.placeholder,typeof part.modelTint],['placeholder',true,'number'],part.id);
    const cash=open.credits;
    assert.ok(purchase(open,part.id),part.id);
    assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id),part.id);
  }
  const back=loadProfile(app(open).db);
  for(const part of list)assert.ok(back.inventory.includes(part.id),part.id);
}

test('tier 18: the original eight (names, slots, prices) open on the chapter 18 clear and persist',()=>{
  shopTier(eighteenthShop,18,[
    ['wh-01','WH-01 청해 루미너스 MoE 빔 라이플',460000,['ra','la']],
    ['rg-03','RG-03 하이퍼 궤도 레일 캐논',495000,['rs','ls']],
    ['sg-07','SG-07 소버린 쿼드 산탄 캐논',445000,['ra','la']],
    ['jb-13','JB-13 시로코 오버드라이브 레이피어',455000,['la']],
    ['cr-16','CR-16 청해 고래 중장 코어',480000,['core']],
    ['lg-12','LG-12 하이퍼 부스트 경량 4각',475000,['legs']],
    ['ctx-16k','CTX-16K 딥시크 고효율 제너레이터',490000,['generator']],
    ['os-ovl','OS-OVL 4막 오버클럭 해제',420000,['os']],
  ]);
});

test('tier 19: the original six (names, slots, prices) open on the chapter 19 clear and persist',()=>{
  shopTier(nineteenthShop,19,[
    ['sn-06','SN-06 리바이어던 버스터 캐논',520000,['ra','la']],
    ['nd-04','ND-04 트윈 하이퍼 스턴 니들',490000,['rs','ls']],
    ['cr-17','CR-17 4000B 프론티어 프로 코어',510000,['core']],
    ['ar-10','AR-10 초정밀 저격 안정 팔',460000,['arms']],
    ['tps-22','TPS-22 샌드스톰 초고속 부스터',470000,['booster']],
    ['os-crit','OS-CRIT 약점 직격 증폭 III',440000,['os']],
  ]);
});

test('tiers 18-19 data: original figures, one attribute, ballistic class, display range (world = display / 3), classes',()=>{
  const weapons=[...eighteenthShop,...nineteenthShop].filter(p=>p.kind);
  for(const p of weapons)assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.deepEqual(weapons.map(p=>[p.id,p.kind,p.trajectory,damageAttribute(p)]),[
    ['wh-01','carbine','direct',2],['rg-03','linear','direct',0],['sg-07','scatter','direct',0],['jb-13','blade','melee',2],
    ['sn-06','needle','direct',0],['nd-04','needle','direct',2]]);
  assert.deepEqual(weapons.map(p=>partTypes[p.id].short),['MoE빔','레일포','쿼드산탄','레이피어','버스터','트윈니들']);
  // 원안 figures.
  assert.deepEqual([catalog['wh-01'].damage,catalog['wh-01'].beamEnUse],[390,.40]);
  assert.deepEqual([catalog['rg-03'].charged,catalog['rg-03'].chargedImpact,catalog['rg-03'].hullPierce],[3400,1850,true]);
  assert.deepEqual([catalog['sg-07'].damage,catalog['sg-07'].impact,catalog['sg-07'].mag],[960,880,4]);
  assert.deepEqual([catalog['jb-13'].damage,catalog['jb-13'].slashes],[820,5]);
  assert.ok(Math.abs(catalog['jb-13'].chase.distance-worldMeters(55))<1e-9);
  assert.deepEqual([catalog['cr-16'].ap,catalog['cr-16'].boostEfficiency],[7200,130]);
  assert.equal(catalog['lg-12'].ap,6800);
  assert.deepEqual([catalog['ctx-16k'].en,catalog['ctx-16k'].enCostScale],[8800,.82]);
  assert.equal(catalog['os-ovl'].directBonus,1.15);
  assert.deepEqual([catalog['sn-06'].charged,displayMeters(catalog['sn-06'].maxRange)],[4100,1400]);
  assert.ok(Math.abs(catalog['sn-06'].maxRange-1400/3)<1e-9);
  assert.deepEqual([catalog['nd-04'].damage,catalog['nd-04'].impact,catalog['nd-04'].normalProjectiles],[1850,1420,2]);
  assert.deepEqual([catalog['cr-17'].ap,catalog['ar-10'].tracking,catalog['ar-10'].longRangeSway],[7500,160,0]);
  assert.deepEqual([catalog['tps-22'].rating.boost,catalog['tps-22'].rating.ab,catalog['os-crit'].critBonus],[455,680,1.20]);
  assert.match(catalog['wh-01'].note,/공격 390 · 초고속 연사 · EN 소비량 일반 빔의 40%/);
  assert.match(catalog['rg-03'].note,/차지 3,400 피해 \/ 1,850 충격력 · 초거대 외피 관통/);
  assert.match(catalog['jb-13'].note,/5연속 고속 찌르기 820 × 5 · 돌진 거리 55m/);
  assert.match(catalog['sn-06'].note,/차지 4,100 단일 직격 피해 · 사거리 1,400m/);
  assert.match(catalog['nd-04'].note,/공격 1,850 × 2 · 충격 1,420 × 2 · 즉착 전격탄/);
  assert.equal(weaponSpecRows(catalog['wh-01']).find(r=>r.key==='beamEnUse').text,'일반 빔의 40%');
  assert.equal(weaponSpecRows(catalog['jb-13']).find(r=>r.key==='dash').text,'55m');
  assert.deepEqual(['cr-16','ctx-16k','os-ovl','cr-17','ar-10','tps-22','os-crit'].map(id=>partTypes[id].short),
    ['고래 중장','고효율','오버클럭','프론티어 프로','저격 안정','샌드스톰','약점 증폭']);
  assert.equal(partTypes['lg-12'].short,'4각 경량');
});

test('tiers 18-19 frame abilities: EN cost share, boost efficiency, braced legs, tracking, energy, supply, ceiling',()=>{
  const plain=outfit(freshProfile()),gen=outfit({...freshProfile(),assembly:{...freshProfile().assembly,generator:'ctx-16k'}});
  // CTX-16K: every boost (QB, flight, AB start, AB drain) and a melee stroke cost 18% less.
  const ctx=frameStats({generator:'ctx-16k'});
  assert.equal(ctx.enCostScale,.82);
  const scale=(k,f)=>f(gen)/f(plain)*frameStats({}).boostCost/ctx.boostCost;
  for(const f of [o=>o.qb.cost,o=>o.flightDrain,o=>o.assaultStartCost,o=>o.assaultDrain])assert.ok(Math.abs(scale(0,f)-.82)<1e-9);
  assert.ok(Math.abs(gen.weapons[1].cost/plain.weapons[1].cost-.82)<1e-9,'JB-01 stroke');
  // CR-16 boost efficiency 130; LG-12 braced and the quickest glide; CR-17 tracking +10%, energy +10%, supply +30%.
  assert.ok(Math.abs(frameStats({core:'cr-16'}).boostCost-100/130)<1e-9);
  const legs=frameStats({legs:'lg-12'});
  assert.ok(legs.noHeavyRecoil&&Math.abs(legs.flight.glideAcceleration/frameStats({}).flight.glideAcceleration-1.35)<1e-9);
  const core=frameStats({core:'cr-17'}),base=frameStats({});
  assert.ok(Math.abs(core.tracking/base.tracking-1.10)<1e-9&&Math.abs(core.energyDamage-1.10)<1e-9&&Math.abs(core.efficiency/base.efficiency-1.30)<1e-9);
  assert.equal(frameStats({arms:'ar-10'}).tracking,base.tracking*160/100);
  // TPS-22: boost 455 / AB 680 m/s sit above the shared ceiling (TPS-14/16/20 rule).
  assert.equal(frameStats({booster:'tps-22'}).speed,frameStats({booster:'tps-20'}).speed);
  // SG-07 four rounds a tube; ND-04 two needles a shot; JB-13 five thrusts after the fixed 55 m dash.
  const w=outfit({...freshProfile(),assembly:{...freshProfile().assembly,ra:'sg-07',la:'jb-13',rs:'nd-04'}}).weapons;
  assert.deepEqual([w[0].magazine,w[2].projectiles,w[1].slashes],[4,2,5]);
  assert.ok(Math.abs(w[1].chaseDistance-worldMeters(55))<1e-9);
  // OS-OVL / OS-CRIT are passive (no held-scan module).
  for(const os of ['os-ovl','os-crit'])assert.equal(outfit({...freshProfile(),assembly:{...freshProfile().assembly,os}}).assaultArmor,null,os);
});

test('OS-OVL raises the ACS direct-hit multiplier ×1.15; OS-CRIT adds 20% on a staggered boss and on an exposed giant core',()=>{
  const hit=(os,staggered,boss=true)=>{
    const run=fixture(os?{os}:{}),x=0,y=2,z=-40;
    const u={id:'probe',spec:{name:'probe',boss:boss?{patterns:{},phases:[]}:null,directMultiplier:1.8},x,y,z,center:1,hp:1e6,maxHp:1e6,radius:1.4,
      stability:1e9,impact:0,impactRecovery:0,flash:0,hurt:0,stagger:staggered?1:0,recoil:0,contactPause:1e9,tickOrigin:{x,y,z},
      travelVelocity:{x:0,y:0,z:0},vx:0,vy:0,vz:0,yaw:0,flight:{exposed:0}};
    run.units.push(u);
    run.hit(u,1000,0,'player',center(u),1.5,'burst',center(run.actor),{slot:0});
    return 1e6-u.hp;
  };
  const plain=hit(null,true),ovl=hit('os-ovl',true),crit=hit('os-crit',true);
  assert.ok(Math.abs(ovl/plain-1.15)<.002,String([plain,ovl]));
  assert.ok(Math.abs(crit/plain-1.20)<.002,String([plain,crit]));
  assert.equal(hit('os-ovl',false),hit(null,false),'no stagger, no direct bonus');
  assert.equal(hit('os-crit',false),hit(null,false),'no stagger, no crit');
  assert.equal(hit('os-crit',true,false),hit(null,true,false),'OS-CRIT is for bosses');
  // The exposed giant core (giant-parts): +20% for the pilot's hits only.
  const core=c01Giant.parts.find(p=>p.kind==='core');
  const body={id:c01Giant.boss,hp:9e4,maxHp:9e4,stagger:0},v={id:core.id,hp:9e4+1,maxHp:9e4+1};
  const run=critBonus=>({time:0,units:[body,v],frame:{critBonus,weapons:[]}});
  const def={...c01Giant,exposed:()=>true};
  const share=(r,by='player')=>giantDamage(r,def,v,1000,{by});
  assert.ok(Math.abs(share(run(1.2))/share(run(undefined))-1.2)<1e-9);
  assert.equal(share(run(1.2),'third'),share(run(undefined),'third'));
});

// Chapter 18 test setup only (stage18.test.mjs raidRun): the escort line down, the joining exchange heard, the pilot
// 200 m off the fortress.
function raidRun(assembly){
  const p=freshProfile();Object.assign(p.assembly,assembly??{});
  const r=new ContractSortie(stage18,outfit(p));
  for(const id of camelMarks.aIds)r.priorDefeats.add(id);
  for(const u of r.units)if(camelMarks.aIds.includes(u.id))u.hp=0;
  r.zones.add('camel-a-clear');r.camel.radioDone=3;for(const n of [1,2,3])r.camel.heard.add(n);
  const f=r.camel.f,at=toWorld(f,0,fortress.hull.half+160);
  Object.assign(r.actor,{x:at.x,z:at.z,y:30});
  for(let i=0;i<60*6;i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;}
  return r;
}

test('the cold link: the 15th/17th-tier cold shares become chapter 18 frame.freezeScale and shorten or void the EN freeze',()=>{
  const scale=assembly=>outfit({...freshProfile(),assembly:{...freshProfile().assembly,...assembly}}).freezeScale;
  assert.equal(scale({}),undefined,'no cold part, no share');
  assert.ok(Math.abs(scale({core:'cr-13'})-.4)<1e-9,'CR-13 동결 저항 60%');
  assert.equal(scale({legs:'lg-11'}),0,'LG-11 극지 동결 저항 100%');
  assert.equal(scale({core:'cr-15'}),0,'CR-15 한파 EN 감소 무효');
  assert.ok(Math.abs(scale({booster:'tps-16'})-.3)<1e-9,'TPS-16 한파 EN 저하 저항 70%');
  assert.ok(Math.abs(scale({core:'cr-13',booster:'tps-16'})-.12)<1e-9,'the shares multiply');
  // The storm reads it: CR-13 freezes 4 s x 0.4; LG-11 / CR-15 keep the EN and the AB.
  const cr13=raidRun({core:'cr-13'});
  assert.ok(Math.abs(stormStrength(cr13).freeze-camelRules.storm.freeze*.4)<1e-9);
  for(const assembly of [{legs:'lg-11'},{core:'cr-15'}]){
    const r=raidRun(assembly),a=r.actor,st=r.camel.storm;
    assert.equal(stormStrength(r).freeze,0);
    st.next=r.time;a.en=a.maxEn*.6;
    // Stay outside Hyperclova's dome (stage18.test.mjs way): every storm lands on the pilot.
    for(let i=0;i<60*9&&!st.log.length;i++){const c=shieldPoint(r);if(c)Object.assign(a,{x:c.x+camelRules.storm.radius+40,z:c.z,y:10});tick(r,1);if(a.hp<a.maxHp*.5)a.hp=a.maxHp;}
    assert.equal(st.log.length,1,JSON.stringify(assembly));
    assert.deepEqual([st.log[0].safe,st.log[0].freeze,st.frozenEn??null,a.enDepleted],[false,0,null,false],JSON.stringify(assembly));
  }
});

test('the thaw: OS-THM (held scan) and a JB-12 stroke break the EN freeze; PL-09 takes +35% off the frozen domes and core',()=>{
  const r=raidRun({os:'os-thm',la:'jb-12'}),a=r.actor;
  a.en=a.maxEn*.5;freezeEn(r,4);tick(r,2);
  assert.ok(r.camel.storm.freezeUntil>r.time&&a.enDepleted,'frozen');
  r.useAssaultArmor();tick(r,2);
  assert.ok(!a.enDepleted&&r.camel.storm.frozenEn==null,'OS-THM wave thawed');
  // Its 10 s of unlimited EN also hold off a freeze inside them; the JB-12 stroke is checked after.
  tick(r,60*11);a.hp=a.maxHp;
  freezeEn(r,4);tick(r,2);assert.ok(a.enDepleted);
  r.emit('meleeStart',{slot:1});tick(r,2);
  assert.ok(!a.enDepleted&&r.camel.storm.thaws>=2,'JB-12 stroke thawed');
  assert.equal(thawEn(r,'probe'),false,'nothing to thaw');
  // PL-09 on a dome (phase 2 opens the domes): ×1.35 against TK-01.
  const share=part=>{
    const s=raidRun({ra:part}),body=s.units.find(u=>u.id===camelId),dome=s.units.find(u=>u.id===humpPartIds[0]);
    body.raidPhase=2;return stage18.mission.damage(s,dome,1000,{by:'player',swing:{slot:0}});
  };
  // PL-09 (energy) and TK-01 (kinetic) also meet C-02's attribute armour (bossArmor camel [.9,1,1.12,.86]).
  assert.ok(Math.abs(share('pl-09')/share('tk-01')-1.35*1.12/.9)<1e-6,String([share('pl-09'),share('tk-01')]));
});

test('A-04 opens with chapter eighteen, fights one DeepSeek (T5, three phases), warns its own attacks and pays once',()=>{
  assert.equal(arenaAvailable(profile(17),4),false);
  const p=profile(18),{ui,db,stage,run}=duel(4,p),boss=run.units[0];
  const balance=bossBalance.arena[4];
  assert.deepEqual([run.stage.arena.format,run.stage.arena.grade,boss.spec.name,boss.spec.arenaPilot,boss.hp,boss.stability,run.arenaCountdown],
    ['A-04','A','청해 루미너스 R1','딥시크',Math.round(27500*balance[1]*bossBalance.length),10500,3]);
  assert.deepEqual([balance[0],balance[3]],[5,3],'T5, three phases (A rank)');
  assert.equal(run.units.length,1,'1:1');
  assert.deepEqual([run.scoreTrack('combat'),run.scoreTrack('boss')],['arena','arena'],'the arena track');
  assert.equal(boss.spec.model,'rival-deepseek','chapter 8 whale housing (no new model)');
  assert.deepEqual([bossTraits(boss).resist,bossTraits(boss).weak],[['실탄','충격'],['에너지']]);
  // Each of her attacks warns (the alert slot and the threat lock) before it lands.
  tick(run,60*4);
  for(let i=0;i<60*3&&run.deep.duelAt==null;i++)tick(run,1);
  assert.ok(run.deep.duelAt!=null,'the duel clock runs');
  const kinds=new Set(),warned=new Set();
  const emit=run.emit.bind(run);run.emit=(type,d={})=>{if(type==='warning'&&d.id===boss.id)warned.add(d.name);emit(type,d);};
  for(let i=0;i<60*40&&kinds.size<3;i++){
    tick(run,1);run.actor.hp=run.actor.maxHp;boss.hp=boss.maxHp;
    if(boss.deepAttack&&boss.deepAttack.kind!=='feint')kinds.add(boss.deepAttack.kind);
    Object.assign(run.actor,{x:boss.x,z:boss.z+50,y:boss.y});
  }
  assert.deepEqual([...kinds].sort(),['core','moe','torpedo']);
  for(const k of ['moe','core','torpedo'])assert.ok(warned.has(deepseekRules[k].name),k);
  // Win: 160,000 CR and +671 B once; the OS tuning (max AP +1,500) and archive #04.
  run.hit(boss,boss.maxHp*2,0,'player',center(boss),1,'beam');
  tick(run,1);assert.ok(run.combatComplete);
  tick(run,90);assert.equal(run.status,'won');assert.equal(run.ledger.net,160000);
  const native={campaign:{records:{}}};
  assert.ok(ui.settle(native,run)&&ui.settle(native,run));
  let saved=loadProfile(db);
  assert.deepEqual([saved.credits,saved.b],[p.credits+160000,p.b+671]);
  assert.ok(arenaWon(saved,4)&&saved.unlocks.whaleArmor&&saved.osTuning.whaleArmor&&saved.unlocks.archive04);
  assert.deepEqual(archiveList(saved).find(a=>a.flag==='archive04'),{id:'04',flag:'archive04',title:'심해에서 관측한 시뮬레이션 바닥층 기록',pages:['본문 준비 중']});
  assert.ok(benchRows('os','',saved).some(r=>r.action==='tune/whaleArmor'&&r.value==='켜짐'));
  const off={...saved,osTuning:{...saved.osTuning,whaleArmor:false}};
  assert.equal(outfit(saved).ap-outfit(off).ap,whaleArmorAP);assert.equal(whaleArmorAP,1500);
  assert.equal(buildStats(saved).ap-buildStats(off).ap,1500);
  const retry=ui.sortie(stage());tick(retry,180);
  retry.hit(retry.units[0],1e8,0,'player',center(retry.units[0]),1,'beam');tick(retry,91);
  assert.equal(retry.ledger.net,0);assert.ok(ui.settle(native,retry));
  saved=loadProfile(db);assert.deepEqual([saved.credits,saved.b],[p.credits+160000,p.b+671]);
  // P-04 (a): the chapter 18 contract row splits 175 (clear) + 671 (A-04 win).
  assert.deepEqual([campaign[17].campaignB,campaign[17].arenaB,campaign[17].cumulativeB],[175,671,3946]);
});

// A-05/A-06/C-14/B-09/B-08/B-07 (S-4 b) way: the original ACS 3,100 gave the counter assembly 8~9 staggers a minute; ACS
// 10,500 with the A length keeps it at most 3.5 inside the A band (100-150 s), and the boss under the speed ceiling.
test('A-04: the counter assembly wins inside the A band (100-150 s) with at most 3.5 staggers a minute',()=>{
  const p=profile(18),counter=kits.arena['4'];
  Object.assign(p.assembly,counter);p.inventory.push(...Object.values(counter));
  const {run}=duel(4,p),boss=run.units[0],state={};
  let staggers=0,peak=0,phase=1;
  for(let i=0;i<170*60&&run.status==='active';i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    run.step(deepseekArenaPilot(run,state),dt);
    for(const e of run.drain()){
      if(e.type==='stagger'&&e.id===boss.id)staggers++;
      if(e.type==='bossPhase'&&e.id===boss.id)phase=Math.max(phase,e.phase);
    }
    if(i)peak=Math.max(peak,distance(boss,before)/dt);
  }
  assert.equal(run.status,'won',JSON.stringify({time:run.time,ap:run.actor.hp,boss:boss.hp}));
  assert.ok(run.time>=100&&run.time<=150,JSON.stringify({staggers,time:run.time}));
  assert.ok(staggers*60/run.time<=3.5,JSON.stringify({staggers,time:run.time}));
  assert.equal(phase,3);
  assert.ok(peak<=43.40+1e-7,String(peak));
});

test('the 4,000B frontier grade (stage_19 1) is the third system grade; the upgrade caps keep P-02 (b)',()=>{
  const p=freshProfile();p.b=3999;
  assert.equal(modelGrade(p).label,'대형 모델급(Large-Scale Core)');
  p.b=4000;assert.equal(earnedB(p),4000);assert.equal(modelGrade(p).label,'프론티어 최상위 등급');
  // P-02 (b): the act 3 cap is 24 after the chapter 12 clear, 27 after 21 (the chapter registry's upgradeCaps).
  const caps=JSON.parse(readFileSync(new URL('../src/chapters.json',import.meta.url),'utf8')).legacyUpgradeCaps.map(r=>[r.cap,r.cleared]);
  assert.deepEqual(caps,[[20,null],[24,12],[27,21],[30,30]]);
  assert.deepEqual([campaign[18].campaignB,campaign[18].cumulativeB],[54,4000]);
});
