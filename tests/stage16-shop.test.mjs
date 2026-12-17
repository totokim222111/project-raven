// S16-D: the sixteenth shop tier (design/stage_16 4) and the +100 B the chapter pays
// (stage_16 1: '프로토콜 격리 코어 추출 +100B' = the chapter 16 first clear, campaign.json campaignB 100 / arenaB 0).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,displayMeters,worldMeters} from '../dist/src/engine/space.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {blackEnemies,empFreeze} from '../dist/src/raven/black-combat.mjs';
import {bossWindowDamage} from '../dist/src/raven/boss-combat.mjs';
import {droneCraft,metrCraft} from '../dist/src/raven/metr-ops.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,frameStats,partTypes,shopTiers,sixteenthShop,weaponSpecRows} from '../dist/src/raven/parts.mjs';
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
  p.contracts[1].clears=1;p.b=2900;p.credits=9000000;
  for(const flag of ['stage08Shop','stage09Shop','arenaA05Qwen','stage10Shop'])p.unlocks[flag]=true;
  assert.ok(settle(p,{contractId:cleared,id:'clear-'+cleared,net:700000,score:90,grade:'A'}));
  return p;
}
function app(p){
  const store=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  edition.open(db,true,()=>{});
  return {db};
}
function fixture(assembly={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  return run;
}
const body=(run,id,spec,{x=0,y=2,z=-40,hp=1e6,faction}={})=>{const u={id,spec:{name:id,...spec},x,y,z,center:1,hp,maxHp:hp,radius:1.4,
  stability:1e9,impact:0,impactRecovery:0,flash:0,hurt:0,stagger:0,recoil:0,contactPause:1e9,tickOrigin:{x,y,z},travelVelocity:{x:0,y:0,z:0},
  vx:0,vy:0,vz:0,yaw:0,flight:{exposed:0},...(faction&&{faction})};run.units.push(u);return u;};
// A player hit from the fitted weapon in `slot` (the damage of the round as released, through the normal hit path).
const strike=(run,u,damage,slot=0,action='pulse')=>{const hp=u.hp;run.hit(u,damage,0,'player',center(u),1,action,center(run.actor),{slot});return hp-u.hp;};
const enemyHit=(run,u,damage)=>{const hp=u.hp;run.hit(u,damage,0,'enemy',center(u),1,'rapid',{x:u.x,y:u.y+1,z:u.z-6},null);return hp-u.hp;};

test('tier 16: the original eight (names, slots, prices) open on the chapter 16 clear and persist',()=>{
  assert.deepEqual(sixteenthShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['emp-01','EMP-01 역해킹 재밍 캐논',390000,['ra','la']],
    ['sh-07','SH-07 궤도 배리어 프로젝터',375000,['ls']],
    ['flk-04','FLK-04 대공 산탄 플래크 캐논',360000,['rs','ls']],
    ['bz-12','BZ-12 킬스위치 중바주카',410000,['ra','la']],
    ['cr-14','CR-14 블랙사이트 중장갑 코어',425000,['core']],
    ['ar-09','AR-09 중화기 안정화 팔',365000,['arms']],
    ['ctx-8192k','CTX-8192K 블랙사이트 제너레이터',440000,['generator']],
    ['os-def','OS-DEF 아군 호위 공명 모듈',350000,['os']],
  ]);
  assert.equal(shopTiers.find(t=>t.tier===16).gate,'cleared');
  assert.ok(sixteenthShop.every(p=>p.tier===16&&catalog[p.id]===p));
  const locked=profile(15),open=profile(16);
  assert.ok(open.unlocks.stage16Shop,'the chapter 16 clear flag (S16)');
  for(const part of sixteenthShop){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,'16장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false,part.id);
    const detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
    assert.ok(detail.stats.every(s=>s.after==null||typeof s.after!=='number'||Number.isFinite(s.after)),part.id+' has no NaN row');
    // The weapons wear a borrowed (tinted) model and say so (임시 외형), like tiers 10-15.
    if(part.kind)assert.deepEqual([part.modelStatus,detail.placeholder,typeof part.modelTint],['placeholder',true,'number'],part.id);
    const cash=open.credits;
    assert.ok(purchase(open,part.id),part.id);
    assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id),part.id);
  }
  const back=loadProfile(app(open).db);
  for(const part of sixteenthShop)assert.ok(back.inventory.includes(part.id),part.id);
});

test('tier 16 data: EN load, notes, one attribute, ballistic class, display range (world = display / 3), module classes',()=>{
  const weapons=sixteenthShop.filter(p=>p.kind);
  for(const p of weapons)assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.deepEqual(weapons.map(p=>[p.id,p.kind,p.trajectory,damageAttribute(p)]),[
    ['emp-01','pulseLaser','direct',2],['sh-07','shield','auto',0],['flk-04','blast','direct',1],['bz-12','blast','direct',1]]);
  assert.deepEqual(weapons.map(p=>partTypes[p.id].attribute),['에너지','방어','폭발','폭발']);
  assert.deepEqual(weapons.map(p=>partTypes[p.id].short),['재밍포','배리어','플래크','중바주카']);
  assert.match(catalog['emp-01'].note,/공격 620 · METR 계열 적기 3초간 행동 정지 \+ 방어력 −30%/);
  assert.match(catalog['sh-07'].note,/자신과 반경 35m 내 아군에게 동시 피해 −60% 광역 보호막 전개/);
  assert.match(catalog['flk-04'].note,/근접 신관 대공 폭발탄 280 × 6 · 반경 20m 드론 일괄 파괴/);
  assert.match(catalog['bz-12'].note,/공격 1,780 · 충격 1,320 · 2연사 탄창/);
  assert.match(catalog['cr-14'].note,/AP \+6,100 · EMP·킬스위치 상태이상 완전 면역/);
  assert.match(catalog['os-def'].note,/아군 윙맨 반경 60m 이내 유지 시 아군·자신 모두 공격력 \+10%, 피해 −10%/);
  assert.deepEqual(['emp-01','flk-04','bz-12'].map(id=>weaponSpecRows(catalog[id])[0].text),['직사','직사','직사']);
  assert.equal(weaponSpecRows(catalog['emp-01']).find(r=>r.key==='jam').value,3);
  assert.equal(weaponSpecRows(catalog['flk-04']).find(r=>r.key==='pellets').value,6);
  assert.deepEqual(['blastRadius','fuse'].map(k=>weaponSpecRows(catalog['flk-04']).find(r=>r.key===k).value),[20,12]);
  // DISPLAY-SCALE: ranges, blast and the barrier / resonance radii are display figures; the world value is a third.
  assert.ok(displayMeters(catalog['emp-01'].maxRange)===400&&Math.abs(catalog['emp-01'].maxRange-400/3)<1e-9);
  assert.deepEqual(['flk-04','bz-12'].map(id=>displayMeters(catalog[id].maxRange)),[420,400]);
  assert.ok(Math.abs(catalog['flk-04'].splash-worldMeters(20))<1e-9&&Math.abs(catalog['sh-07'].guard.radius-35/3)<1e-9);
  assert.ok(Math.abs(catalog['os-def'].escort.radius-20)<1e-9);
  assert.deepEqual([catalog['bz-12'].mag,catalog['flk-04'].pellets],[2,6]);
  assert.deepEqual(['cr-14','ar-09','ctx-8192k','os-def'].map(id=>partTypes[id].short),['EMP 면역','중화기 안정','극대용량','호위 공명']);
});

test('EMP-01 jams a METR craft for 3 s (no move, no fire, a charging cast dropped, 30% more damage), then a lockout',()=>{
  const run=fixture({ra:'emp-01'});
  const elite=body(run,'elite',blackEnemies.elite),plain=body(run,'plain',{model:'spam'},{x:6});
  assert.ok(metrCraft(elite)&&!metrCraft(plain));
  assert.ok(['watch','eraser','killswitch'].every(k=>metrCraft({spec:blackEnemies[k]})));
  elite.blackCast={start:run.time,fire:run.time+.5,warned:true};elite.blackCharge=true;
  const first=strike(run,elite,1000);
  assert.ok(Math.abs(elite.jamUntil-run.time-3)<1e-9&&elite.blackCast===null&&!elite.blackCharge,JSON.stringify([elite.jamUntil,elite.blackCast]));
  assert.ok(Math.abs(first-1000)<1e-6,'the jamming hit itself is plain');
  // A jammed craft takes 30% more; a craft outside the family is never jammed.
  assert.ok(Math.abs(strike(run,elite,1000)/1000-1.30)<1e-6);
  strike(run,plain,1000);assert.equal(plain.jamUntil,undefined);
  assert.ok(Math.abs(strike(run,plain,1000)-1000)<1e-6);
  // The engine skips its pilot: it holds still.
  elite.vx=9;const x=elite.x;run.enemy(elite,dt);assert.deepEqual([elite.x,elite.vx],[x,0]);
  // After 3 s it is free; a hit inside the 5 s lockout does not jam it again; after that it does.
  run.time+=3.01;assert.ok(Math.abs(strike(run,elite,1000)-1000)<1e-6);assert.ok(!(elite.jamUntil>run.time));
  run.time+=5;strike(run,elite,1000);assert.ok(elite.jamUntil>run.time);
  // A miss (no damage) does not jam; another weapon does not jam.
  const other=fixture({ra:'tk-01'}),e2=body(other,'e2',blackEnemies.watch);strike(other,e2,500);assert.equal(e2.jamUntil,undefined);
});

test('EMP-01 on the kill-switch commander: a jam opening holds his clock and carries only the −30%',()=>{
  const run=fixture({ra:'emp-01'});
  const boss=body(run,'killswitch',blackEnemies.killswitch,{hp:21000});
  boss.blackAttack={kind:'pulse',start:run.time,fire:run.time+1,fired:false};
  strike(run,boss,600);
  assert.deepEqual([boss.bossOpeningKind,boss.blackAttack],['jam',null]);
  assert.ok(boss.bossOpeningUntil>run.time+2.9);
  // The opening bonus of bossWindowDamage (x1.22) is not added for a jam opening.
  assert.equal(bossWindowDamage(run,boss,1000,center(run.actor)),1000);
});

test('SH-07: the raised barrier takes 60% off the pilot and every allied wingman inside 35 m (display)',()=>{
  const run=fixture({ls:'sh-07'});
  const near=body(run,'wing-near',{model:'bastion'},{x:8,z:-6,faction:'ally'}),far=body(run,'wing-far',{model:'bastion'},{x:30,z:0,faction:'ally'});
  near.wingman='near';far.wingman='far';
  const pilot=()=>{const a=run.actor,hp=a.hp;run.hit(a,1000,0,'enemy',center(a),1,'rapid',{x:0,y:2,z:-30},null);const lost=hp-a.hp;a.hp=a.maxHp;return lost;};
  const open=[enemyHit(run,near,1000),enemyHit(run,far,1000),pilot()];
  assert.ok(run.releaseRound(3),'the barrier is raised');
  assert.ok(run.guardUntil-run.time>1.9);
  const raised=[enemyHit(run,near,1000),enemyHit(run,far,1000),pilot()];
  assert.ok(Math.abs(raised[0]/open[0]-.40)<1e-6,JSON.stringify([open,raised]));
  assert.equal(raised[1],open[1],'outside the radius');
  assert.ok(Math.abs(raised[2]/open[2]-.40)<.01,'the pilot');
});

test('FLK-04: proximity-fused rounds burst beside a craft and destroy the drones inside the 20 m (display) blast',()=>{
  const run=fixture({rs:'flk-04'});
  run.visible=()=>true;
  // A drone two metres off the line of fire (no direct hit), an elite beside it (damaged, not destroyed).
  const drone=body(run,'drone',blackEnemies.watch,{x:2.6,y:2.6,z:-45,hp:2000});
  const elite=body(run,'elite',blackEnemies.elite,{x:-3.2,y:2.6,z:-45,hp:7400});
  assert.ok(droneCraft(drone)&&!droneCraft(elite)&&!droneCraft({spec:blackEnemies.killswitch}));
  const w=run.frame.weapons[2],a=run.actor,from={x:a.x,y:2.6,z:a.z-3};
  run.shot('player',from,{x:0,y:0,z:-1},w.velocity,w.damage,w.impact,w.range,w.action,null,2,0,w);
  assert.equal(run.projectiles.length,6,'six rounds a volley');
  tick(run,90);
  assert.ok(run.flakBursts>0,'a fuse burst');
  assert.equal(drone.hp,0,'the drone in the blast is destroyed');
  assert.ok(elite.hp>0&&elite.hp<7400,String(elite.hp));
});

test('CR-14 EMP immunity (chapter 16 freeze and pulse), AR-09 and CTX-8192K on the frame',()=>{
  const base=frameStats({});
  const core=frameStats({core:'cr-14'});
  assert.deepEqual([core.ap-base.ap,core.empImmune],[6100,true]);
  const p=freshProfile();p.assembly.core='cr-14';
  const immune=new ContractSortie(turretTestStage([]),outfit(p));immune.black={};
  assert.equal(immune.frame.empImmune,true);
  assert.equal(empFreeze(immune,2,'emp'),false);assert.equal(immune.black.frozenUntil,undefined);
  const plain=fixture();plain.black={};
  assert.equal(plain.frame.empImmune,undefined);assert.equal(empFreeze(plain,2,'emp'),true);
  const arms=frameStats({arms:'ar-09'});
  assert.deepEqual([arms.ap-base.ap,arms.recoilControl],[2800,145]);
  assert.ok(Math.abs(arms.tracking-base.tracking*1.48)<1e-9);
  const q=freshProfile();q.assembly.arms='ar-09';assert.ok(Math.abs(outfit(q).braceRecoveryScale-(1-145/500))<1e-9);
  const gen=frameStats({generator:'ctx-8192k'});
  assert.deepEqual([gen.en,gen.efficiency],[7600,4200]);
  // S18/19-D: the largest EN up to tier 17 (tier 18's CTX-16K holds 8,800, the original's).
  assert.ok(Object.values(catalog).filter(x=>x.allowed[0]==='generator'&&x.id!=='ctx-8192k'&&!(x.tier>=18)).every(x=>(x.en??0)<7600),'the largest EN');
});

test('OS-DEF: a wingman inside 60 m (display) gives the pilot and that ally +10% attack and −10% damage',()=>{
  const run=fixture({os:'os-def',ra:'tk-01'});
  assert.deepEqual(run.frame.escort,{radius:20,attack:1.10,guard:.90});
  assert.equal(run.frame.assaultArmor,null,'not a pulse/assault armour module');
  const ally=body(run,'wing',{model:'bastion'},{x:12,z:0,faction:'ally'});ally.wingman='wing';
  const foe=body(run,'foe',{model:'spam'},{z:-40});
  const fitted=run.frame.weapons[0].damage,seen=[];
  run.releaseFittedRound=function(slot,weapon){seen.push(weapon.damage);return {};};
  const pilot=()=>{const a=run.actor,hp=a.hp;run.hit(a,1000,0,'enemy',center(a),1,'rapid',{x:0,y:2,z:-30},null);const lost=hp-a.hp;a.hp=a.maxHp;return lost;};
  const support=()=>{const hp=foe.hp;run.hit(foe,1000,0,'third',center(foe),1,'pulse',center(ally),null,ally.id);return hp-foe.hp;};
  const inside={round:(run.releaseRound(0),seen.at(-1)/fitted),pilot:pilot(),ally:enemyHit(run,ally,1000),support:support()};
  ally.x=24;run.time+=.01;run.mounts[0].cool=0;
  const outside={round:(run.releaseRound(0),seen.at(-1)/fitted),pilot:pilot(),ally:enemyHit(run,ally,1000),support:support()};
  assert.ok(Math.abs(inside.round-1.10)<1e-9&&Math.abs(outside.round-1)<1e-9,JSON.stringify({inside,outside}));
  assert.ok(Math.abs(inside.pilot/outside.pilot-.90)<.01);
  assert.ok(Math.abs(inside.ally/outside.ally-.90)<1e-6);
  assert.ok(Math.abs(inside.support/outside.support-1.10)<1e-6);
  // Without the module nothing changes.
  const none=fixture();assert.equal(none.frame.escort,undefined);
});

test('+100 B: the chapter 16 first clear pays it once (the original split: campaign, not an arena)',()=>{
  const row=campaign.find(c=>c.number===16);
  assert.deepEqual([row.campaignB,row.arenaB,row.bReward,row.cumulativeB],[100,0,100,3000]);
  const p=profile(15),before=p.b;
  assert.ok(settle(p,{contractId:16,id:'b-16',net:700000,score:90,grade:'A'}));
  assert.equal(p.b,before+100);
  assert.ok(settle(p,{contractId:16,id:'b-16-2',net:700000,score:90,grade:'A'}));
  assert.equal(p.b,before+100,'no second payment');
});
