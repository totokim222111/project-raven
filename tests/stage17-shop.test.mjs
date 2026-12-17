// S17-D: the seventeenth shop tier (design/stage_17 4), EMP-01 against PURGE-07's charge (design/stage_17 3: '소거 빔을 한 번
// 몸으로 받아내거나 EMP-01 재밍 캐논으로 차지를 끊으면 처분기가 4초간 냉각 과열') and the +100 B the chapter pays
// (stage_17 1: '아펙스 안전 연구소 감사 데이터 +100B' = the chapter 17 first clear, campaign.json campaignB 100 / arenaB 0).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,displayMeters,worldMeters} from '../dist/src/engine/space.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {giantDamage} from '../dist/src/raven/giant-parts.mjs';
import {c01Giant} from '../dist/src/raven/plaza-combat.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,frameStats,partTypes,seventeenthShop,shopTiers,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {equip,freshProfile,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {purgeRules} from '../dist/src/raven/purge-kit.mjs';
import {purgeId} from '../dist/src/raven/rescue-combat.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {stage17,rescueMarks} from '../dist/src/raven/stage17.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';

const dt=1/60;
const campaign=JSON.parse(readFileSync(new URL('../src/campaign.json',import.meta.url),'utf8'));
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const tick=(run,count,input=()=>idleInput())=>{for(let i=0;i<count;i++)run.step(input(run),dt);};
// cleared: chapters 1..n; the last chapter settles through settle() (its first-clear B and unlocks).
function profile(cleared){
  const p=freshProfile();
  p.clearedStages=Array.from({length:cleared-1},(_,i)=>i+1);
  p.contracts[1].clears=1;p.b=3000;p.credits=9000000;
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
// Chapter 17 test setup only (stage17.test.mjs duelRun): waves 1 and 2 behind the pilot, the supply used, PURGE-07 over its
// station and its duel open; the escorts kept down.
const live=(r,id)=>r.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
const place=(a,p,y)=>{a.x=p.x;a.z=p.z;a.y=y;a.vx=a.vy=a.vz=0;};
const quiet=r=>{for(const u of r.units)if(u.faction!=='ally'&&u.id!==purgeId)u.hp=0;};
const stepUntil=(r,done,seconds,input=()=>idleInput())=>{for(let i=0;i<seconds*60&&!done(r);i++)r.step(input(r),dt);return done(r);};
function duelRun(assembly){
  const p=freshProfile();Object.assign(p.assembly,assembly);
  const r=new ContractSortie(stage17,outfit(p));
  for(const z of ['rescue-w1-clear','rescue-w2-open','rescue-w2-clear'])r.zones.add(z);
  for(const id of [...rescueMarks.w1Ids,...rescueMarks.w2Ids])r.priorDefeats.add(id);
  quiet(r);
  r.rescue.w1At=r.rescue.w2At=r.rescue.w2ClearAt=r.time;
  for(const k of ['w1-g1','w1-g2','w2-g1','w2-g2','w2-g3'])r.rescue.spawned.add(k);
  r.rescue.supplied=true;r.rescue.heard.add(3);r.rescue.asked.add(3);
  place(r.actor,{x:0,z:200},30);
  assert.ok(stepUntil(r,run=>live(run,purgeId)?.purge?.state==='idle'&&run.rescue.duelAt!=null,40,run=>{quiet(run);return idleInput();}));
  for(const id of rescueMarks.w3Ids)r.priorDefeats.add(id);
  quiet(r);
  return r;
}
const charge=r=>{const u=live(r,purgeId);r.rescue.allowCharge=true;u.purge.next=r.time;
  assert.ok(stepUntil(r,()=>u.purge.state==='charge',12,run=>{quiet(run);return idleInput();}),'a charge starts');return u;};
// A landed EMP-01 round (the fitted weapon in slot 0, through the normal hit path).
const empHit=(r,u)=>{const hp=u.hp;r.hit(u,620,300,'player',center(u),1,'pulse',center(r.actor),{slot:0});return hp-u.hp;};

test('tier 17: the original eight (names, slots, prices) open on the chapter 17 clear and persist',()=>{
  assert.deepEqual(seventeenthShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['pl-09','PL-09 솔라 써멀 플라즈마 캐논',435000,['ra','la']],
    ['rl-09','RL-09 헤비 트윈 파일 런처',420000,['ra','la']],
    ['msl-20','MSL-20 열추적 융단 폭격 포드',405000,['rs','ls']],
    ['jb-12','JB-12 히트 카타나 (초고열 블레이드)',415000,['la']],
    ['lg-11','LG-11 아발란체 중장갑 탱크/역관절',445000,['legs']],
    ['cr-15','CR-15 써멀 리액터 코어',450000,['core']],
    ['tps-20','TPS-20 블리자드 관통 부스터',395000,['booster']],
    ['os-thm','OS-THM 써멀 코어 익스팬션',370000,['os']],
  ]);
  assert.equal(shopTiers.find(t=>t.tier===17).gate,'cleared');
  assert.ok(seventeenthShop.every(p=>p.tier===17&&catalog[p.id]===p));
  const locked=profile(16),open=profile(17);
  assert.ok(open.unlocks.stage17Shop,'the chapter 17 clear flag (S17)');
  for(const part of seventeenthShop){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,'17장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false,part.id);
    const detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
    assert.ok(detail.stats.every(s=>s.after==null||typeof s.after!=='number'||Number.isFinite(s.after)),part.id+' has no NaN row');
    // The weapons wear a borrowed (tinted) model and say so (임시 외형), like tiers 10-16.
    if(part.kind)assert.deepEqual([part.modelStatus,detail.placeholder,typeof part.modelTint],['placeholder',true,'number'],part.id);
    const cash=open.credits;
    assert.ok(purchase(open,part.id),part.id);
    assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id),part.id);
  }
  const back=loadProfile(app(open).db);
  for(const part of seventeenthShop)assert.ok(back.inventory.includes(part.id),part.id);
});

test('tier 17 data: EN load, notes, one attribute, ballistic class, display range (world = display / 3), module classes',()=>{
  const weapons=seventeenthShop.filter(p=>p.kind);
  for(const p of weapons)assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.deepEqual(weapons.map(p=>[p.id,p.kind,p.trajectory,damageAttribute(p)]),[
    ['pl-09','plasma','direct',2],['rl-09','linear','direct',0],['msl-20','missile','guided',1],['jb-12','blade','melee',2]]);
  assert.deepEqual(weapons.map(p=>partTypes[p.id].attribute),['에너지','실탄','폭발','근접']);
  assert.deepEqual(weapons.map(p=>partTypes[p.id].short),['써멀포','파일런처','융단','카타나']);
  assert.match(catalog['pl-09'].note,/공격 1,150 \/ 차지 2,250 · 극지 동결 장갑 추가 피해 \+35%/);
  assert.match(catalog['rl-09'].note,/공격 1,680 · 충격 1,450 · 초고충격 관절 파괴탄/);
  assert.match(catalog['msl-20'].note,/열폭풍 미사일 160 × 20 · .* · 빙결 장판 제거/);
  assert.match(catalog['jb-12'].note,/일반 1,650 × 2 \/ 차지 3,600 · 방열 궤적 · 동결 즉시 해제/);
  assert.match(catalog['lg-11'].note,/AP \+8,800 · 극지 동결 저항 100% · 적재량 최상/);
  assert.match(catalog['cr-15'].note,/AP \+6,200 · 한파 EN 감소 무효 · EN 회복 \+25%/);
  assert.match(catalog['tps-20'].note,/역풍 감속 패널티 0%/);
  assert.match(catalog['os-thm'].note,/발동 시 반경 50m 고열 파동\(주변 아군·자신 동결 즉시 해제 \+ 10초간 EN 무한\)/);
  assert.deepEqual(['pl-09','rl-09','msl-20'].map(id=>weaponSpecRows(catalog[id])[0].text),['직사','직사','유도 · 수직']);
  assert.equal(weaponSpecRows(catalog['pl-09']).find(r=>r.key==='coldArmor').text,'+35%');
  assert.ok(weaponSpecRows(catalog['rl-09']).some(r=>r.key==='jointBreaker'));
  assert.deepEqual(['salvo','maxLocks'].map(k=>weaponSpecRows(catalog['msl-20']).find(r=>r.key===k).value),[20,20]);
  assert.deepEqual([catalog['jb-12'].slashes,catalog['jb-12'].charged,catalog['rl-09'].mag],[2,3600,2]);
  // DISPLAY-SCALE: ranges and the OS-THM wave radius are display figures; the world value is a third.
  assert.ok(displayMeters(catalog['pl-09'].maxRange)===430&&Math.abs(catalog['pl-09'].maxRange-430/3)<1e-9);
  assert.deepEqual(['rl-09','msl-20','jb-12'].map(id=>displayMeters(catalog[id].maxRange)),[460,580,80]);
  assert.ok(Math.abs(catalog['os-thm'].thermal.radius-worldMeters(50))<1e-9);
  assert.deepEqual(['cr-15','tps-20','os-thm'].map(id=>partTypes[id].short),['써멀 리액터','관통 추진','써멀 익스팬션']);
  assert.equal(partTypes['lg-11'].short,'탱크');
  // The freezing shares are data (no cold system in chapters 1-17).
  assert.deepEqual([catalog['lg-11'].environment.freezeResistance,catalog['cr-15'].environment.coldDrainResistance,
    catalog['tps-20'].environment.headwind,catalog['msl-20'].thawField,catalog['jb-12'].thaw,catalog['pl-09'].coldArmor.damage],[1,1,0,true,true,1.35]);
});

test('RL-09 joint breaker: an armoured giant joint takes the pile in full (C-01 joint armour .6), never less than a mark',()=>{
  const joint=c01Giant.parts.find(p=>p.kind==='joint');
  const body={id:c01Giant.boss,hp:9e4,maxHp:9e4,stagger:0},v={id:joint.id,hp:joint.hp,maxHp:joint.hp};
  const run=part=>({time:0,units:[body,v],frame:{weapons:[{part:catalog[part]}]}});
  const ctx={by:'player',swing:{slot:0}};
  assert.equal(giantDamage(run('tk-01'),c01Giant,v,1000,ctx),1000*c01Giant.joint.armor);
  assert.equal(giantDamage(run('rl-09'),c01Giant,v,1000,ctx),1000);
  v.markedUntil=5;
  assert.equal(giantDamage(run('rl-09'),c01Giant,v,1000,ctx),1000*c01Giant.joint.marked);
  v.markedUntil=0;
  assert.equal(giantDamage(run('rl-09'),c01Giant,v,1000,{by:'third',swing:{slot:0}}),1000*c01Giant.joint.armor,'only the pilot\'s round');
});

test('LG-11, CR-15, TPS-20 on the frame: the heaviest legs and top payload, EN recovery +25%, the quickest AB spool at the ceiling',()=>{
  const base=frameStats({});
  const legs=frameStats({legs:'lg-11'});
  assert.deepEqual([legs.ap-base.ap,legs.payload,legs.noHeavyRecoil],[8800,90000,true]);
  const all=Object.values(catalog);
  assert.ok(all.filter(x=>x.allowed[0]==='legs'&&x.id!=='lg-11').every(x=>(x.payload??0)<90000&&(x.ap??0)<8800),'the top payload and AP');
  const core=frameStats({core:'cr-15'});
  assert.equal(core.ap-base.ap,6200);assert.ok(Math.abs(core.efficiency/base.efficiency-1.25)<1e-9);
  const plain=freshProfile(),hot=freshProfile();hot.assembly.core='cr-15';
  assert.ok(Math.abs(outfit(hot).recharge/outfit(plain).recharge-1.25)<1e-9,'EN recovery +25%');
  const tps=frameStats({booster:'tps-20'}),tps14=frameStats({booster:'tps-14'});
  assert.deepEqual([tps.speed,tps.assaultSpeed],[tps14.speed,tps14.assaultSpeed],'the shared speed ceiling');
  assert.ok(all.filter(x=>x.allowed[0]==='booster'&&x.id!=='tps-20').every(x=>(x.windup??1)>catalog['tps-20'].windup),'the quickest AB spool');
});

test('OS-THM: held scan once a sortie, 10 s of unlimited EN, the thaw hook with the 50 m (display) wave; spent after one use',()=>{
  const run=fixture({os:'os-thm'}),a=run.actor;
  const thawed=[];run.stage.mission.thaw=(r,wave)=>thawed.push(wave);
  assert.ok(run.frame.assaultArmor?.thermal&&run.armorReady);
  assert.equal(run.interaction?.action,'assaultArmor');
  a.en=40;
  tick(run,30,()=>({...idleInput(),interactHeld:true}));
  assert.ok(run.thermalUntil>run.time+9,'the expansion runs');
  assert.equal(thawed.length,1);assert.ok(Math.abs(thawed[0].radius-worldMeters(50))<1e-9);
  assert.equal(a.en,a.maxEn);
  // Boosting all the way does not lower the EN while it runs.
  tick(run,240,()=>({...idleInput(),z:1,boost:true,fly:true}));
  assert.equal(a.en,a.maxEn);assert.equal(a.enDepleted,false);
  assert.match(run.scanLabel.text,/써멀 익스팬션 · EN 무한 \d+초/);
  assert.equal(run.armorReady,false);
  tick(run,Math.ceil((run.thermalUntil-run.time)*60)+30,()=>({...idleInput(),z:1,boost:true,fly:true}));
  assert.ok(a.en<a.maxEn,'the EN spends again after 10 s');
  assert.ok(run.armorSpent&&run.zones.has('assault-armor-spent'),'once a sortie');
  assert.equal(run.armorReady,false);
  // Without the module nothing changes.
  const none=fixture();assert.equal(none.frame.assaultArmor?.thermal,undefined);
});

test('PURGE-07: the body still breaks the charge with EMP-01 fitted (the first way)',()=>{
  const r=duelRun({...kits.campaign['17'],ra:'emp-01'}),a=r.actor,s=r.rescue;
  const u=charge(r),p=u.purge,domeBefore=s.dome;
  const mid={x:(p.from.x+p.to.x)/2,y:(p.from.y+p.to.y)/2,z:(p.from.z+p.to.z)/2};
  assert.ok(stepUntil(r,()=>p.state==='overheat',8,()=>{place(a,mid,mid.y-a.center);quiet(r);return idleInput();}),'blocked -> overheat');
  assert.deepEqual([p.cause,s.blocks,s.dome],['block',1,domeBefore]);
});

test('PURGE-07: an EMP-01 hit while it charges breaks the charge into the 4 s overheat (the second way); the dome takes nothing',()=>{
  assert.equal(catalog['emp-01'].emp,true);assert.equal(purgeRules.emp.interrupt,true);
  const r=duelRun({...kits.campaign['17'],ra:'emp-01'}),a=r.actor,s=r.rescue;
  const u=charge(r),p=u.purge,domeBefore=s.dome,hpBefore=a.hp;
  stepUntil(r,()=>false,1,()=>{quiet(r);return idleInput();});
  assert.equal(p.state,'charge');
  assert.ok(empHit(r,u)>0);
  assert.deepEqual([p.state,p.cause,s.empBreaks],['overheat','emp',1]);
  assert.ok(u.bossOpeningUntil>=r.time+purgeRules.overheat.seconds-1e-9&&u.bossOpeningKind==='recovery','the damage window');
  // Away from the line: no beam, no dome damage; the overheat lasts the 원안's four seconds.
  const t0=r.time;
  assert.ok(stepUntil(r,()=>p.state!=='overheat',6,()=>{place(a,{x:0,z:240},20);quiet(r);return idleInput();}));
  assert.ok(Math.abs(r.time-t0-purgeRules.overheat.seconds)<.1,'four seconds');
  assert.deepEqual([s.dome,s.blocks??0,s.beamHits??0],[domeBefore,0,0]);
  assert.equal(a.hp,hpBefore,'the pilot took no beam');
  // A weapon without `emp` does not break it.
  const t=duelRun(kits.campaign['17']),v=charge(t);
  stepUntil(t,()=>false,1,()=>{quiet(t);return idleInput();});
  empHit(t,v);assert.equal(v.purge.state,'charge');
});

test('PURGE-07: an EMP-01 stop between charges holds its clock (no charge, no pulse; a ring in its tell is dropped)',()=>{
  const r=duelRun({...kits.campaign['17'],ra:'emp-01'}),s=r.rescue,u=live(r,purgeId),p=u.purge;
  r.rescue.allowCharge=true;
  assert.equal(p.state,'idle');
  const due=r.time+.5;p.next=due;
  s.rings=[{id:'tell',at:r.time+.6,x:u.x,y:u.y,z:u.z,hit:false},{id:'out',at:r.time-.2,fired:true,x:u.x,y:u.y,z:u.z,hit:false}];
  assert.ok(empHit(r,u)>0);
  assert.ok(u.jamUntil>r.time+2.9,'the METR stop (16차 EMP-01)');
  stepUntil(r,()=>false,2.5,()=>{quiet(r);return idleInput();});
  assert.equal(p.state,'idle','no charge while jammed');
  assert.ok(p.next>due+2,'the clock held');
  assert.ok(!s.rings.some(ring=>ring.id==='tell'),'the ring in its tell is dropped');
  assert.ok(stepUntil(r,()=>p.state==='charge',12,()=>{quiet(r);return idleInput();}),'the charge comes after the stop');
});

test('+100 B: the chapter 17 first clear pays it once (the original split: campaign, not an arena)',()=>{
  const row=campaign.find(c=>c.number===17);
  assert.deepEqual([row.campaignB,row.arenaB,row.bReward,row.cumulativeB],[100,0,100,3100]);
  const p=profile(16),before=p.b;
  assert.ok(settle(p,{contractId:17,id:'b-17',net:700000,score:90,grade:'A'}));
  assert.equal(p.b,before+100);
  assert.ok(settle(p,{contractId:17,id:'b-17-2',net:700000,score:90,grade:'A'}));
  assert.equal(p.b,before+100,'no second payment');
});
