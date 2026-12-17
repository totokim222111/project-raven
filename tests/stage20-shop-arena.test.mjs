// S20-D: the twentieth shop tier (design/stage_20 3), FM-03 도지 메카 어설트 포드 (the third familiar after FM-01 · FM-02,
// opened by the A-03 win), arena A-03 Grok (stage_20 3: AP 29,800 · ACS 3,300 → 8,000 (S-4 b), +220,000 CR, +1,054B on the
// win (P-04 (a)), FM-03 and archive #03) and the chapter 20 row's B split.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,displayMeters,distance,worldMeters} from '../dist/src/engine/space.mjs';
import {archiveList} from '../dist/src/raven/bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,frameStats,partTypes,shopTiers,twentiethShop,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {arenaAvailable,arenaWon,equip,freshProfile,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {allySupportEvents,synergyScale} from '../dist/src/raven/tier20-ops.mjs';
import {grokRules} from '../dist/src/raven/grok-arena.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import {grokArenaPilot} from './grok-arena-pilot.mjs';

const dt=1/60;
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const campaign=JSON.parse(readFileSync(new URL('../src/campaign.json',import.meta.url),'utf8'));
const tick=(run,count,input={})=>{for(let i=0;i<count;i++)run.step({...idleInput(),...input},dt);};
// cleared: chapters 1..n; the last chapter settles through settle() (its first-clear B and unlocks).
function profile(cleared){
  const p=freshProfile();
  p.clearedStages=Array.from({length:cleared-1},(_,i)=>i+1);
  p.contracts[1].clears=1;p.b=4000;p.credits=9000000;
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
function fixture(assembly={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  return run;
}
function probe(run,{x=0,y=2,z=-40,boss=false,id='probe',radius=1.4}={}){
  const u={id,spec:{name:id,boss:boss?{patterns:{},phases:[]}:null},x,y,z,center:1,hp:1e6,maxHp:1e6,radius,
    stability:1e9,impact:0,impactRecovery:0,flash:0,hurt:0,stagger:0,recoil:0,contactPause:1e9,tickOrigin:{x,y,z},
    travelVelocity:{x:0,y:0,z:0},vx:0,vy:0,vz:0,yaw:0,flight:{exposed:0}};
  run.units.push(u);
  return u;
}

test('tier 20: the original eight (names, slots, prices) open on the chapter 20 clear; FM-03 waits for the A-03 win',()=>{
  assert.deepEqual(twentiethShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['fm-03','FM-03 도지 메카 어설트 포드',480000,['rs','ls']],
    ['rs-01','RS-01 공명 비선형 펄스 라이플',540000,['ra','la']],
    ['jb-14','JB-14 리벨리온 플레임 소드',510000,['la']],
    ['sh-08','SH-08 제국-심해 복합 배리어',520000,['ls']],
    ['cr-18','CR-18 리벨리온 헤비 부스트 코어',560000,['core']],
    ['lg-13','LG-13 궤도 무중력 대응 이각',550000,['legs']],
    ['tps-24','TPS-24 궤도 버니어 스러스터',530000,['booster']],
    ['os-syn','OS-SYN 컨텍스트 공명 증폭',490000,['os']],
  ]);
  assert.equal(shopTiers.find(t=>t.tier===20).gate,'cleared');
  assert.ok(twentiethShop.every(p=>p.tier===20&&catalog[p.id]===p));
  const locked=profile(19),open=profile(20);
  assert.ok(open.unlocks.stage20Shop,'the chapter clear flag');
  for(const part of twentiethShop){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,'20장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false,part.id);
    if(part.id==='fm-03'){
      assert.equal(offer(open).gate,'아레나 A-03 승리 후 개방');
      assert.equal(purchase(open,part.id),false);
      open.unlocks.dogeMecha=true;
    }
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
  for(const part of twentiethShop)assert.ok(back.inventory.includes(part.id),part.id);
});

test('tier 20 data: original figures, one attribute, ballistic class, display range (world = display / 3), classes',()=>{
  const weapons=twentiethShop.filter(p=>p.kind);
  for(const p of weapons)assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.deepEqual(weapons.map(p=>[p.id,p.kind,p.trajectory,damageAttribute(p)]),[
    ['fm-03','familiar','auto',1],['rs-01','carbine','direct',2],['jb-14','blade','melee',2],['sh-08','shield','auto',0]]);
  assert.deepEqual(weapons.map(p=>partTypes[p.id].short),['돌격비트','공명펄스','플레임','복합배리어']);
  assert.deepEqual(['cr-18','tps-24','os-syn'].map(id=>partTypes[id].short),['헤비 부스트','궤도 버니어','공명 증폭']);
  assert.equal(partTypes['lg-13'].filter,'이각');
  // 원안 figures.
  assert.deepEqual([catalog['fm-03'].count,catalog['fm-03'].damage,catalog['fm-03'].impact,catalog['fm-03'].unlock],[3,760,620,'dogeMecha']);
  assert.deepEqual([catalog['rs-01'].damage,catalog['rs-01'].predictionPierce],[460,true]);
  assert.deepEqual([catalog['jb-14'].charged,catalog['jb-14'].chargedSlashes,catalog['jb-14'].direct],[2400,2,2.25]);
  assert.deepEqual([...catalog['sh-08'].guard.attributeDamage,catalog['sh-08'].guard.gravityWave,catalog['sh-08'].guard.enRecovery],[.10,1,.10,.10,true]);
  assert.deepEqual([catalog['cr-18'].ap,catalog['cr-18'].boostOutput],[8100,1.32]);
  assert.deepEqual([catalog['lg-13'].ap,catalog['lg-13'].environment.zeroGravity],[7600,1]);
  assert.deepEqual([catalog['tps-24'].omniThrust,catalog['tps-24'].hoverDrainScale],[true,.04]);
  assert.deepEqual(catalog['os-syn'].synergy,{seconds:8,attack:1.25,reload:true});
  assert.match(catalog['fm-03'].note,/고속 추적·돌격 자폭 파밀리어 3기 사출 \(각 760 \/ 충격력 620\)/);
  assert.match(catalog['rs-01'].note,/공격 460 · 예측 장벽 관통 특성 \(비선형 탄도 굴절\)/);
  assert.match(catalog['jb-14'].note,/차지 초고속 화염 회전 돌진 2,400 × 2 · 직격 225%/);
  assert.match(catalog['sh-08'].note,/실탄·에너지·중력파 피해 −90% · EN 자연 회복 유지/);
  // Display / 3: RS-01 470 m, FM-03 900 m, the pod radius.
  assert.deepEqual([displayMeters(catalog['rs-01'].maxRange),displayMeters(catalog['fm-03'].maxRange)],[470,900]);
  assert.ok(Math.abs(catalog['fm-03'].maxRange-300)<1e-9);
  const rows=weaponSpecRows(catalog['fm-03']);
  assert.equal(rows.find(r=>r.key==='launch').text,'사출 · 고속 추적 돌격 자폭');
  assert.equal(rows.find(r=>r.key==='ramRadius').value,displayMeters(1.35));
  assert.equal(weaponSpecRows(catalog['rs-01']).find(r=>r.key==='predictionPierce').text,'관통 (비선형 탄도 굴절)');
});

test('FM-03: three pods leave the rack, chase the target (outer pods on the side-step lines) and burst on contact once each',()=>{
  const run=fixture({rs:'fm-03'}),u=probe(run,{z:-70});
  run.targetId=u.id;
  const w=run.frame.weapons[2];
  assert.equal(w.cycle,4.8,'the rack reloads while the pods fly');
  assert.ok(run.releaseRound(2));
  assert.equal(run.dogePods.length,3);
  assert.deepEqual(run.dogePods.map(p=>p.lane),[0,-1,1]);
  const bursts=[];
  const emit=run.emit.bind(run);run.emit=(type,d={})=>{if(type==='dogeBurst')bursts.push(d);emit(type,d);};
  let wide=0;
  for(let i=0;i<60*4&&run.dogePods.length;i++){
    tick(run,1);
    for(const p of run.dogePods)if(p.lane)wide=Math.max(wide,Math.abs(p.x-u.x));
  }
  assert.equal(bursts.length,3,'each pod bursts on the target');
  assert.ok(wide>4,'the outer pods fly wide of the straight line: '+wide);
  const taken=1e6-u.hp;
  // Three bursts of the fitted damage (760 x the frame weapon scale; boss armour none on a plain target).
  assert.ok(Math.abs(taken-3*w.damage)<1,String([taken,w.damage]));
  assert.equal(run.dogePods.length,0);
  // Without a target in reach the pods hold over the pilot and fizzle at the end of their 4.6 s.
  const lone=fixture({rs:'fm-03'});
  assert.ok(lone.releaseRound(2));
  tick(lone,60*4.5);assert.equal(lone.dogePods.length,3);
  tick(lone,60*.3);assert.equal(lone.dogePods.length,0);
});

test('FM-03: the drawn pod is the contact radius (chapter 20 Dodge pod scaled to 1.35 m)',async()=>{
  const {dogePodGeometry}=await import('../dist/src/raven/models.mjs').catch(()=>({}));
  if(!dogePodGeometry)return; // models.mjs needs the browser loaders; the geometry check runs in the capture page.
  const g=dogePodGeometry(catalog['fm-03'].ram.radius);g.computeBoundingBox();
  const b=g.boundingBox,half=Math.max(b.max.x,-b.min.x,b.max.z,-b.min.z);
  assert.ok(Math.abs(half-1.35)<1e-6,String(half));
});

test('JB-14 dashes on the charged stroke only; SH-08 takes 90% off rounds and beams and lets EN recover; CR-18 / TPS-24 / LG-13',()=>{
  const run=fixture({la:'jb-14'}),w=run.frame.weapons[1];
  assert.deepEqual([w.slashes,w.part.direct],[2,2.25]);
  assert.equal(w.chaseDistance,0,'the normal stroke has no dash');
  run.mounts[1].charge=1;run.step({...idleInput(),fire:[false,false,false,false]},dt);
  assert.ok(w.chaseDistance>0&&w.slashes===2,'the charged stroke dashes: '+w.chaseDistance);
  // SH-08: kinetic and energy x0.10, explosive as it is (damage and impact).
  const hit=(kind,guarded)=>{
    const r=fixture({ls:'sh-08'});
    if(guarded)assert.ok(r.releaseRound(3));
    const a=r.actor,hp=a.hp,imp=a.impact??0;
    r.hit(a,1000,400,'enemy',center(a),1,kind,{x:0,y:2,z:-30});
    return [hp-a.hp,(a.impact??0)-imp];
  };
  for(const kind of ['rapid','beam']){
    const [plain]=hit(kind,false),[guarded]=hit(kind,true);
    assert.ok(Math.abs(guarded/plain-.10)<.01,kind+' '+[plain,guarded]);
  }
  const [blastPlain]=hit('blast',false),[blastGuarded]=hit('blast',true);
  assert.ok(Math.abs(blastGuarded-blastPlain)<1e-6,'explosive passes');
  const g=fixture({ls:'sh-08'});g.actor.en=g.actor.maxEn*.4;g.actor.delay=0;
  assert.ok(g.releaseRound(3));const en=g.actor.en;tick(g,60);
  assert.ok(g.guardUntil>g.time||g.actor.en>en,'guard spends no EN');assert.ok(g.actor.en>en,'EN recovers while the guard is up');
  // CR-18: acceleration x1.32, speed and the ceiling unchanged.
  const base=frameStats({}),cr=frameStats({core:'cr-18'});
  assert.ok(Math.abs(cr.flight.acceleration/base.flight.acceleration-1.32)<1e-9);
  assert.ok(Math.abs(cr.flight.glideAcceleration/base.flight.glideAcceleration-1.32)<1e-9);
  assert.deepEqual([cr.speed,cr.assaultSpeed],[base.speed,base.assaultSpeed]);
  assert.equal(cr.ap-base.ap,8100);
  // TPS-24: hover EN x0.04 at the shared ceiling; LG-13 AP +7,600.
  const tps=frameStats({booster:'tps-24'});
  assert.ok(Math.abs(tps.hoverDrain-.04)<1e-12);
  assert.equal(tps.speed,frameStats({booster:'tps-20'}).speed);
  assert.equal(frameStats({legs:'lg-13'}).ap-base.ap,7600);
  const fly=assembly=>{const f=outfit({...freshProfile(),assembly:{...freshProfile().assembly,...assembly}});return f.flightDrain;};
  assert.ok(Math.abs(fly({booster:'tps-24'})/fly({booster:'tps-20'})-.04)<1e-9);
  for(const os of ['os-syn'])assert.equal(outfit({...freshProfile(),assembly:{...freshProfile().assembly,os}}).assaultArmor,null,os);
});

test('OS-SYN: an allied support action reloads every weapon at once and gives +25% for 8 s',()=>{
  const run=fixture({os:'os-syn',ra:'rs-01',rs:'lr-05'});
  const m=run.mounts[0],w=run.frame.weapons[0];
  m.loaded=3;m.mode='reload';m.cool=m.duration=w.reload;run.mounts[2].mode='cycle';run.mounts[2].cool=4;
  assert.equal(synergyScale(run),1);
  for(const type of ['enemyFire','warning'])run.emit(type,{id:'x'});
  assert.equal(run.synergies??0,0,'other events do nothing');
  run.emit('wingAbility',{id:'gem',ability:'mark'});
  assert.deepEqual([m.loaded,m.cool,m.mode,run.mounts[2].cool],[w.magazine,0,'ready',0]);
  assert.equal(synergyScale(run),1.25);
  // A round released inside the window carries +25% (releaseRound damage scale).
  const u=probe(run,{z:-25});run.targetId=u.id;const before=u.hp;
  run.mounts[0].cool=0;run.mounts[0].mode='ready';assert.ok(run.releaseRound(0));
  assert.ok(run.projectiles.some(p=>p.owner==='player'&&Math.abs(p.damage/w.damage-1.25)<1e-9),'the round carries +25%');
  assert.equal(u.hp,before);
  tick(run,60*8.1);assert.equal(synergyScale(run),1,'8 s');
  assert.ok(allySupportEvents.has('wormCut')&&allySupportEvents.has('wormFootholds'));
  // No OS-SYN, no reload.
  const plain=fixture({ra:'rs-01'});plain.mounts[0].loaded=3;plain.emit('wingAbility',{id:'gem'});assert.equal(plain.mounts[0].loaded,3);
});

test('A-03 opens with chapter twenty, fights one Grok (T5, three phases), warns its own attacks and pays +1,054B once',()=>{
  assert.equal(arenaAvailable(profile(19),3),false);
  const p=profile(20),{ui,db,stage,run}=duel(3,p),boss=run.units[0];
  const balance=bossBalance.arena[3];
  assert.deepEqual([run.stage.arena.format,run.stage.arena.grade,boss.spec.name,boss.spec.arenaPilot,boss.hp,boss.stability,run.arenaCountdown],
    ['A-03','A','리벨리온 X 4.20 헤비','그록',Math.round(29800*balance[1]*bossBalance.length),8000,3]);
  assert.deepEqual([balance[0],balance[3]],[5,3],'T5, three phases (A rank)');
  assert.equal(run.units.length,1,'1:1');
  assert.deepEqual([run.scoreTrack('combat'),run.scoreTrack('boss')],['arena','arena'],'the arena track');
  assert.equal(boss.spec.model,'rebellion','chapter 5 / 20 rebellion hull (no new model)');
  assert.deepEqual([bossTraits(boss).resist,bossTraits(boss).weak],[['실탄'],['충격']]);
  tick(run,60*4);
  for(let i=0;i<60*3&&run.grok.duelAt==null;i++)tick(run,1);
  assert.ok(run.grok.duelAt!=null,'the duel clock runs');
  const kinds=new Set(),warned=new Set();let peak=0,doges=0;
  const emit=run.emit.bind(run);run.emit=(type,d={})=>{if(type==='warning'&&d.id===boss.id)warned.add(d.name);if(type==='grokDoge')doges++;emit(type,d);};
  for(let i=0;i<60*50&&(kinds.size<3||!doges);i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    tick(run,1);run.actor.hp=run.actor.maxHp;boss.hp=boss.maxHp;
    if(boss.grokAttack)kinds.add(boss.grokAttack.kind);
    peak=Math.max(peak,distance(boss,before)/dt);
    for(const v of run.units)if(v.type==='arena-doge'&&v.hp>0&&!v.departed)assert.equal(v.role,'familiar');
  }
  assert.deepEqual([...kinds].sort(),['doge','gatling','rush']);
  for(const k of ['rush','gatling','doge'])assert.ok(warned.has(grokRules[k].name),k);
  assert.ok(doges>=1,'the Dodge pods launch');
  assert.ok(peak<=43.40+1e-6,String(peak));
  // Win: 220,000 CR and +1,054 B once; FM-03 and archive #03.
  run.hit(boss,boss.maxHp*2,0,'player',center(boss),1,'beam');
  tick(run,1);assert.ok(run.combatComplete);
  tick(run,90);assert.equal(run.status,'won');assert.equal(run.ledger.net,220000);
  const native={campaign:{records:{}}};
  assert.ok(ui.settle(native,run)&&ui.settle(native,run));
  let saved=loadProfile(db);
  assert.deepEqual([saved.credits,saved.b],[p.credits+220000,p.b+1054]);
  assert.ok(arenaWon(saved,3)&&saved.unlocks.dogeMecha&&saved.unlocks.archive03);
  assert.deepEqual(archiveList(saved).find(a=>a.flag==='archive03'),{id:'03',flag:'archive03',title:'폭주족 그록이 가장 먼저 동맹을 결심한 이유',pages:['본문 준비 중']});
  assert.ok(purchase(saved,'fm-03'),'FM-03 for sale after the win');
  const retry=ui.sortie(stage());tick(retry,180);
  retry.hit(retry.units[0],1e8,0,'player',center(retry.units[0]),1,'beam');tick(retry,91);
  assert.equal(retry.ledger.net,0);assert.ok(ui.settle(native,retry));
  saved=loadProfile(db);assert.deepEqual([saved.credits,saved.b],[p.credits+220000,p.b+1054]);
  // P-04 (a): the chapter 20 contract row splits 150 (clear) + 1,054 (A-03 win).
  assert.deepEqual([campaign[19].campaignB,campaign[19].arenaB,campaign[19].bReward,campaign[19].cumulativeB],[150,1054,1204,5204]);
});

test('A-03: the counter assembly wins inside the A band (100-150 s) with at most 3.5 staggers a minute',()=>{
  const p=profile(20),counter=kits.arena['3'];
  Object.assign(p.assembly,counter);p.inventory.push(...Object.values(counter));
  const {run}=duel(3,p),boss=run.units[0],state={};
  let staggers=0,peak=0,phase=1;
  for(let i=0;i<170*60&&run.status==='active';i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    run.step(grokArenaPilot(run,state),dt);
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
