// S15-D: the fifteenth shop tier (design/stage_15 4) with OS-INT 직관 회피 프로토콜, and the +105 B the chapter pays
// (stage_15 1: '직관 회피 각성 데이터 추출 +105B' = the chapter 15 first clear, campaign.json campaignB 105 / arenaB 0).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {beginSwing} from '../dist/src/engine/melee-sweep.mjs';
import {center,displayMeters} from '../dist/src/engine/space.mjs';
import {launchMode} from '../dist/src/content/weapon-launch.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {dangerAhead} from '../dist/src/raven/intuition.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,fifteenthShop,frameStats,partTypes,salvoChargeSeconds,shopTiers,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {equip,freshProfile,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';

const dt=1/60;
const campaign=JSON.parse(readFileSync(new URL('../src/campaign.json',import.meta.url),'utf8'));
const tick=(run,count,input={})=>{for(let i=0;i<count;i++)run.step({...idleInput(),...input},dt);};
// cleared: chapters 1..n; the last chapter settles through settle() (its first-clear B and unlocks).
function profile(cleared){
  const p=freshProfile();
  p.clearedStages=Array.from({length:cleared-1},(_,i)=>i+1);
  p.contracts[1].clears=1;p.b=2795;p.credits=9000000;
  for(const flag of ['stage08Shop','stage09Shop','arenaA05Qwen','stage10Shop'])p.unlocks[flag]=true;
  assert.ok(settle(p,{contractId:cleared,id:'clear-'+cleared,net:600000,score:90,grade:'A'}));
  return p;
}
function app(p){
  const store=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  edition.open(db,true,()=>{});
  return {db};
}
function fixture(assembly={},unlocks={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);Object.assign(p.unlocks,unlocks);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  return run;
}
const dummy=(run,id)=>{const x=0,y=2,z=-40,u={id,spec:{name:id},x,y,z,center:1,hp:1e6,maxHp:1e6,radius:1.4,stability:1e9,impact:0,impactRecovery:0,
  flash:0,hurt:0,stagger:0,recoil:0,contactPause:1e9,tickOrigin:{x,y,z},travelVelocity:{x:0,y:0,z:0},vx:0,vy:0,vz:0,flight:{exposed:0}};run.units.push(u);return u;};
// A heavy round (900, the HUD's incoming-warning class) fired straight at the pilot from `distance` m ahead at 120 m/s.
const incoming=(run,distance)=>run.shot('enemy',{x:0,y:center(run.actor).y,z:-distance},{x:0,y:0,z:1},120,900,100,400,'enemy',null,0);

test('tier 15: the original eight (names, slots, prices) open on the chapter 15 clear and persist',()=>{
  assert.deepEqual(fifteenthShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['rl-07','RL-07 안티-METR 관통 레일건',395000,['ra','la']],
    ['mg-08','MG-08 사일런트 펄스 카빈',360000,['ra','la']],
    ['jb-11','JB-11 직관 공명 레이저 블레이드',390000,['la']],
    ['msl-18','MSL-18 대군집 요격 미사일',375000,['rs','ls']],
    ['hd-07','HD-07 스텔스 광학 위장 헤드',350000,['head']],
    ['cr-13','CR-13 극지 생존 중장 코어',410000,['core']],
    ['lg-10','LG-10 헤비 호버링 4각 (극지형)',420000,['legs']],
    ['os-int','OS-INT 직관 회피 프로토콜',350000,['os']],
  ]);
  assert.equal(shopTiers.find(t=>t.tier===15).gate,'cleared');
  assert.ok(fifteenthShop.every(p=>p.tier===15&&catalog[p.id]===p));
  const locked=profile(14),open=profile(15);
  assert.ok(open.unlocks.stage15Shop,'the chapter 15 clear flag (S15)');
  for(const part of fifteenthShop){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,'15장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false,part.id);
    const detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
    // The weapons wear a borrowed (tinted) model and say so (임시 외형), like tiers 10-14.
    if(part.kind)assert.deepEqual([part.modelStatus,detail.placeholder,typeof part.modelTint],['placeholder',true,'number'],part.id);
    const cash=open.credits;
    assert.ok(purchase(open,part.id),part.id);
    assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id),part.id);
  }
  const back=loadProfile(app(open).db);
  for(const part of fifteenthShop)assert.ok(back.inventory.includes(part.id),part.id);
});

test('tier 15 data: EN load, notes, one attribute, ballistic class, display range, module classes',()=>{
  const weapons=fifteenthShop.filter(p=>p.kind);
  for(const p of weapons)assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.deepEqual(weapons.map(p=>[p.id,p.kind,p.trajectory,damageAttribute(p)]),[
    ['rl-07','linear','direct',0],['mg-08','carbine','direct',2],['jb-11','blade','melee',2],['msl-18','missile','guided',1]]);
  assert.deepEqual(weapons.map(p=>partTypes[p.id].attribute),['실탄','에너지','근접','폭발']);
  assert.match(catalog['rl-07'].note,/공격 1,850 \/ 차지 2,800 · 킬스위치 중장갑 관통 55%/);
  assert.match(catalog['mg-08'].note,/공격 155 · 충격 92 · 사격 시 소음\/경보 반경 −70%/);
  assert.match(catalog['jb-11'].note,/일반 1,480 × 2 \/ 차지 3,100/);
  assert.match(catalog['msl-18'].note,/최대 18표적 동시 락온 · 공격 145 × 18 · 재장전 3.6초/);
  assert.match(catalog['os-int'].note,/위험탄 직전\(0.25초 내\) QB 성공 시 EN \+350 회복 & 1.5초 피해 \+20%/);
  assert.deepEqual(['rl-07','mg-08','msl-18'].map(id=>weaponSpecRows(catalog[id])[0].text),['직사','직사','유도 · 수직']);
  assert.equal(weaponSpecRows(catalog['rl-07']).find(r=>r.key==='penetration').value,55);
  assert.equal(weaponSpecRows(catalog['mg-08']).find(r=>r.key==='noise').text,'−70%');
  assert.deepEqual(catalog['mg-08'].silenced,{noise:.30});
  // DISPLAY-SCALE: the ranges are display figures; the world value is a third of it.
  assert.ok(displayMeters(catalog['rl-07'].maxRange)===600&&Math.abs(catalog['rl-07'].maxRange-200)<1e-9);
  assert.deepEqual(['mg-08','jb-11','msl-18'].map(id=>displayMeters(catalog[id].maxRange)),[360,80,560]);
  assert.deepEqual(['hd-07','cr-13','lg-10','os-int'].map(id=>partTypes[id].short),['광학 위장','극지 내성','4각 호버','직관 회피']);
  assert.equal(partTypes['lg-10'].filter,'4각');
});

test('RL-07 pierces 55% (RG-01 rule); JB-11 halves the windup and chases into the cut; MSL-18 locks eighteen',()=>{
  const rail=fixture({ra:'rl-07'});
  assert.equal(rail.frame.weapons[0].part.armorPenetration,.55);
  // JB-11 against JB-08 (same 2.4 s cycle, both two-slash blades): half the windup, the same active and recovery.
  const swing=id=>{const run=fixture({la:id}),w=run.frame.weapons[1];beginSwing(run,w,1,{x:0,y:0,z:-1},w.impact);return {run,w,s:run.swings[1]};};
  const fast=swing('jb-11'),plain=swing('jb-08');
  assert.ok(Math.abs(fast.s.windup/plain.s.windup-.5)<1e-9,JSON.stringify([fast.s.windup,plain.s.windup]));
  assert.equal(fast.s.recover,plain.s.recover);
  assert.equal(plain.w.chaseDistance,0);
  assert.ok(fast.w.chaseDistance>20&&Math.abs(fast.w.engageRange-catalog['jb-11'].maxRange-fast.w.chaseDistance)<1e-9,JSON.stringify(fast.w));
  // The chase closes on a target out of reach under the speed ceiling (approach speed <= 69% of the boost ceiling).
  const run=fixture({la:'jb-11'}),w=run.frame.weapons[1],foe=dummy(run,'far');foe.z=-(catalog['jb-11'].maxRange+12);
  run.targetId=foe.id;run.visible=()=>true;
  beginSwing(run,w,1,{x:0,y:0,z:-1},w.impact);
  const s=run.swings[1];
  assert.ok(s.chase>1&&s.approach>0&&s.chase/s.approach<=43.40*.69+1e-6,JSON.stringify({chase:s.chase,approach:s.approach}));
  const pod=catalog['msl-18'];
  assert.deepEqual([pod.burst,pod.maxLocks,pod.cycle,launchMode(pod,'rs')],[18,18,3.6,'vertical']);
  assert.ok(salvoChargeSeconds(pod)<=3);
});

test('HD-07, CR-13 and LG-10 on the frame',()=>{
  const base=frameStats({});
  const head=frameStats({head:'hd-07'});
  assert.deepEqual([head.ap-base.ap,head.detectionScale],[1900,.60]);
  const p=freshProfile();p.assembly.head='hd-07';assert.equal(outfit(p).detectionScale,.60);
  assert.equal('detectionScale' in outfit(freshProfile()),false);
  const core=frameStats({core:'cr-13'});
  assert.deepEqual([core.ap-base.ap,core.statusResistance],[5800,.60]);
  // CR-06's rule: the hypnosis / electronic lock slowdown and the overheat recovery take 60% less.
  const q=freshProfile();q.assembly.core='cr-13';q.assembly.ra='gt-01';
  const f=outfit(q);
  assert.ok(Math.abs(f.hypnosisScale-.40)<1e-9);
  assert.ok(Math.abs(f.weapons[0].vent-catalog['gt-01'].vent*.40)<1e-9);
  assert.deepEqual(catalog['cr-13'].environment,{freezeResistance:.60});
  const legs=frameStats({legs:'lg-10'});
  assert.deepEqual([legs.ap-base.ap,legs.hoverDrain,legs.noHeavyRecoil,legs.payload],[7200,.40,true,76000]);
  assert.ok(Object.values(catalog).filter(x=>x.allowed[0]==='legs'&&x.id!=='lg-10').every(x=>(x.hoverDrain??1)>.40),'the lowest hover EN');
  assert.deepEqual(catalog['lg-10'].environment,{coldHover:true});
});

test('OS-INT: a quick boost inside 0.25 s of a warned round that then misses gives EN +350 and 1.5 s of +20%',()=>{
  const plainFrame=outfit(freshProfile());
  assert.equal(plainFrame.intuition,undefined);
  const run=fixture({os:'os-int',ra:'tk-01'}),a=run.actor;
  assert.deepEqual(run.frame.intuition,{window:.25,en:350,seconds:1.5,damage:1.20});
  assert.equal(run.frame.assaultArmor,null,'not a pulse/assault armour module');
  a.en=1000;a.hp=a.maxHp;
  incoming(run,24);
  const danger=dangerAhead(run);
  assert.ok(danger&&danger.kind==='round'&&danger.eta>.1&&danger.eta<=.25,JSON.stringify(danger));
  run.step({...idleInput(),qb:true,x:1},dt);
  assert.ok(run.intuitionCheck,'armed');assert.ok(a.qb>0);
  let event=null,before=a.en,jump=0;
  for(let i=0;i<40&&!event;i++){
    before=a.en;tick(run,1);
    event=run.drain().find(e=>e.type==='intuitionDodge')??null;
    if(event)jump=a.en-before;
  }
  assert.ok(event,'the dodge succeeded');assert.equal(a.hp,a.maxHp,'the round missed');
  assert.ok(jump>=349.9&&jump<=350+run.frame.recharge*dt+1e-6,String(jump));
  assert.ok(Math.abs(run.intuitionUntil-run.time-1.5)<dt+1e-9);
  // Rounds released inside the window carry +20%; the fitted value stays; after 1.5 s it is gone.
  const fitted=run.frame.weapons[0].damage,seen=[];
  run.releaseFittedRound=function(slot,weapon){seen.push(weapon.damage);return {};};
  assert.ok(run.releaseRound(0));assert.ok(Math.abs(seen[0]/fitted-1.2)<1e-9,String(seen[0]/fitted));
  assert.equal(run.frame.weapons[0].damage,fitted);
  // A melee hit inside the window too.
  const foe=dummy(run,'foe');run.swings[1]={slot:1};
  const hp0=foe.hp;run.hit(foe,1000,0,'player',center(foe),1,'blade',center(a),{slot:1});const inside=hp0-foe.hp;
  run.time=run.intuitionUntil+.01;
  const hp1=foe.hp;run.hit(foe,1000,0,'player',center(foe),1,'blade',center(a),{slot:1});const outside=hp1-foe.hp;
  assert.ok(Math.abs(inside/outside-1.2)<1e-6,JSON.stringify({inside,outside}));
  seen.length=0;run.mounts[0].cool=0;run.releaseRound(0);assert.ok(Math.abs(seen[0]/fitted-1)<1e-9);
});

test('OS-INT: too early, a hit, or no module gives nothing',()=>{
  // 0.5 s away: outside the 0.25 s window.
  const early=fixture({os:'os-int'});early.actor.en=1000;
  incoming(early,60);
  early.step({...idleInput(),qb:true,x:1},dt);
  assert.equal(early.intuitionCheck,undefined);
  tick(early,60);assert.ok(!early.drain().some(e=>e.type==='intuitionDodge'));
  // The boost runs along the round's line: the round still connects, so the dodge fails.
  const hit=fixture({os:'os-int'});hit.actor.en=1000;
  incoming(hit,20);
  hit.step({...idleInput(),qb:true,z:-1},dt);
  assert.ok(hit.intuitionCheck);
  tick(hit,40);
  assert.ok(hit.actor.hp<hit.actor.maxHp,'hit');
  assert.ok(!hit.drain().some(e=>e.type==='intuitionDodge'));assert.equal(hit.intuitionUntil,undefined);
  // Without OS-INT nothing is armed.
  const none=fixture();none.actor.en=1000;incoming(none,24);
  none.step({...idleInput(),qb:true,x:1},dt);
  assert.equal(none.intuitionCheck,undefined);
});

test('OS-INT reads chapter 15 warned strikes and lattice walls (the chapter files are not changed)',()=>{
  const run=fixture({os:'os-int'}),a=run.actor;
  run.prophet={strikes:[{id:'s',fire:run.time+.2,point:{x:a.x,y:a.y,z:a.z},fired:false}],lattice:null};
  assert.deepEqual(dangerAhead(run).kind,'strike');assert.ok(Math.abs(dangerAhead(run).eta-.2)<1e-9);
  run.prophet.strikes[0].point={x:a.x+40,y:a.y,z:a.z};
  assert.equal(dangerAhead(run),null,'a ring elsewhere is not a danger to the pilot');
  run.prophet.lattice={fire:run.time+.15,fired:false,ox:a.x,oz:a.z+20};
  assert.equal(dangerAhead(run).kind,'lattice');
});

test('+105 B: the chapter 15 first clear pays it once (the original split: campaign, not an arena)',()=>{
  const row=campaign.find(c=>c.number===15);
  assert.deepEqual([row.campaignB,row.arenaB,row.bReward,row.cumulativeB],[105,0,105,2900]);
  const p=profile(14),before=p.b;
  assert.ok(settle(p,{contractId:15,id:'b-15',net:600000,score:90,grade:'A'}));
  assert.equal(p.b,before+105);
  assert.ok(settle(p,{contractId:15,id:'b-15-2',net:600000,score:90,grade:'A'}));
  assert.equal(p.b,before+105,'no second payment');
});
