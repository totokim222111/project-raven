// S9-D: the ninth shop tier (8 parts), arena A-06 Llama and the 1,500 B grade display (brief v2 11, v3).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bossArmor,bossArmorFor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,distance} from '../dist/src/engine/space.mjs';
import {archiveList,benchDetail,benchRows} from '../dist/src/raven/bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,damageAttributes,frameStats,ninthShop,partTypes} from '../dist/src/raven/parts.mjs';
import {arenaAvailable,arenaWon,earnedB,equip,freshProfile,loadProfile,modelGrade,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {sortieReport} from '../dist/src/ui/mission-report.mjs';
import {llamaPilot} from './llama-pilot.mjs';

const dt=1/60,fire=slot=>Array.from({length:4},(_,i)=>i===slot);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
function tick(run,count,input={}){
  for(let i=0;i<count;i++)run.step({...idleInput(),...input},dt);
}
function profile(clear=false){
  const p=freshProfile();
  p.clearedStages=[1,2,3,4,5,6,7,8];
  p.contracts[1].clears=1;p.b=1270;p.credits=4000000;
  for(const flag of ['stage08Shop','arenaA05Qwen','arenaA04DeepseekPreview'])p.unlocks[flag]=true;
  if(clear)assert.ok(settle(p,{contractId:9,id:'ark-clear',net:470000,score:100,grade:'S'}));
  return p;
}
function app(p){
  let stage;
  const store=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  const ui=edition.open(db,true,selected=>{stage=selected;});
  return {ui,db,stage:()=>stage};
}
function duel(p=profile(true)){
  const entry=app(p);
  assert.ok(entry.ui.hangar.duel(6));
  return {...entry,run:entry.ui.sortie(entry.stage())};
}
// A-06 venue with the duellist held still: the boss AI and its arsenal are off, so a part can be measured alone.
function practice(assembly,{unlocks={},inventory=[]}={}){
  const {stage}=duel(),s=stage(),p=profile(true);
  p.assembly={...p.assembly,...assembly};Object.assign(p.unlocks,unlocks);p.inventory.push(...inventory);
  const run=new ContractSortie({...s,mission:{...s.mission,pilot:()=>true,event:()=>{},update:()=>{}}},outfit(p));
  tick(run,180);
  const boss=run.units[0];boss.bossBalance=null;
  return {run,boss};
}
function dummy(boss,at){
  Object.assign(boss,{x:at.x,y:at.y,z:at.z,hp:1e6,maxHp:1e6,stability:1e9,impact:0});
  boss.spec={...boss.spec,boss:null,guard:null,directMultiplier:undefined};
}

test('ninth tier: eight gated offers, purchase, fitting, save round trip and the lock reason',()=>{
  const expected=[
    ['bz-08',285000,['ra','la']],['rg-01',310000,['ra','la']],['msl-16',265000,['rs','ls']],['jb-09',270000,['la']],
    ['lg-06',295000,['legs']],['cr-08',305000,['core']],['tps-12',260000,['booster']],['os-res',240000,['os']]
  ];
  assert.deepEqual(ninthShop.map(p=>[p.id,p.price,p.allowed]),expected);
  assert.deepEqual(ninthShop.map(p=>p.name),['BZ-08 라마 브로드사이드 산탄포','RG-01 궤도 레일건 (초기형)','MSL-16 수직 집중 16연장 포드',
    'JB-09 열선 전기톱 (지속 근접)','LG-06 대거대병기 중장 역관절','CR-08 아크 중장갑 코어','TPS-12 대추력 수직 부스터','OS-RES 리페어 출력 강화 II']);
  const locked=profile(),cleared=profile(true);
  assert.ok(cleared.unlocks.stage09Shop&&!locked.unlocks.stage09Shop);
  for(const part of ninthShop){
    const [slot,other]=part.allowed,offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,'9장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false);
    const open=structuredClone(cleared),detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
    if(part.modelNode){
      assert.deepEqual([part.model,part.modelStatus,detail.model,detail.placeholder],['stage09-shop','ready',part.id,false],part.id);
    }else assert.equal(part.model,undefined,part.id);
    const cash=open.credits;
    assert.ok(purchase(open,part.id));assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id));
    if(other){assert.ok(purchase(open,part.id));assert.ok(equip(open,other,part.id));}
    assert.equal(purchase(open,part.id),false);
    assert.deepEqual(loadProfile(app(open).db).assembly,open.assembly);
  }
});

test('ninth-tier weapon data: EN load, notes from the numbers and one attribute for the label and the boss',()=>{
  const n=v=>Math.round(v).toLocaleString('en-US');
  const weapons=ninthShop.filter(p=>p.kind);
  assert.deepEqual(weapons.map(p=>[p.id,p.trajectory,damageAttributes[damageAttribute(p)],partTypes[p.id].attribute]),
    [['bz-08','direct','폭발','폭발'],['rg-01','direct','실탄','실탄'],['msl-16','guided','폭발','폭발'],['jb-09','melee','실탄','근접']]);
  const boss={type:'arena-llama',bossBalance:{tier:5}};
  for(const p of weapons){
    assert.ok(p.load>0&&p.mass>0,p.id);
    assert.equal(bossArmorFor(boss,p).damage,bossArmor['arena-llama'][damageAttribute(p)],p.id);
  }
  for(const [id,values] of Object.entries({'bz-08':p=>[n(p.damage),n(p.impact),String(p.pellets)],'rg-01':p=>[n(p.damage),n(p.charged),'45%'],
    'msl-16':p=>[n(p.damage),String(p.burst)],'jb-09':p=>[n(p.damage),n(p.charged),String(p.saw.seconds)]}))
    for(const value of values(catalog[id]))assert.ok(catalog[id].note.includes(value),id+' '+value);
  // Original headline numbers.
  assert.deepEqual([catalog['bz-08'].damage,catalog['bz-08'].impact],[1480,1120]);
  assert.deepEqual([catalog['rg-01'].damage,catalog['rg-01'].charged,catalog['rg-01'].armorPenetration],[1620,2450,.45]);
  assert.deepEqual([catalog['msl-16'].damage,catalog['msl-16'].burst],[155,16]);
  assert.deepEqual([catalog['jb-09'].charged,catalog['jb-09'].saw.seconds],[4200,3]);
  assert.deepEqual([catalog['lg-06'].ap,catalog['cr-08'].ap,catalog['os-res'].repairAP],[6400,4800,4800]);
});

test('abilities: RG-01 penetration, MSL-16 sixteen cells, JB-09 3.0 s cut, LG-06 jump, TPS-12 vertical EN, CR-08 blast',()=>{
  // RG-01: a resistance below 1 and a frontal duel guard each give back 45%; the reference rifle gets neither.
  const pierce=practice({ra:'rg-01',la:'tk-04'}),u=pierce.boss,a=pierce.run.actor;
  Object.assign(u,{x:a.x,y:a.y,z:a.z-30,hp:1e6,maxHp:1e6,stability:1e9,duelGuard:false,bossBalance:{tier:5,firepower:1,phases:1}});
  const dealt=(slot,guard=false)=>{
    u.duelGuard=guard;u.yaw=Math.PI;u.impact=0;u.bossOpeningUntil=0;
    const before=u.hp;pierce.run.hit(u,1000,0,'player',center(u),1,'burst',center(a),{slot});return before-u.hp;
  };
  const m=bossArmor['arena-llama'][0];
  assert.equal(dealt(1),Math.round(1000*m));
  assert.equal(dealt(0),Math.round(1000*(m+(1-m)*.45)));
  const guard=.30,plain=Math.round(1000*m*guard);
  assert.equal(dealt(1,true),plain);
  assert.equal(dealt(0,true),Math.round(1000*(m+(1-m)*.45)*(guard+(1-guard)*.45)));

  // MSL-16: one salvo of 16 rounds, each from its own cell, rising until ignition and guided after it.
  const pod=practice({rs:'msl-16'}),target=pod.boss,r=pod.run;
  Object.assign(target,{x:r.actor.x,z:r.actor.z-95,y:8});
  r.centerHardTarget(target);
  // Hold the trigger through the salvo charge (16 x 0.25 s, kept inside 3 s), then let go.
  tick(r,190,{fire:fire(2)});
  assert.ok(r.mounts[2].salvo?.full);
  const origins=new Set(),young=[];
  for(let i=0;i<70;i++){
    tick(r,1);
    for(const e of r.drain())if(e.type==='fire'&&e.slot===2)origins.add(e.pos.x.toFixed(3)+'/'+e.pos.z.toFixed(3));
    for(const p of r.projectiles)if(p.owner==='player'&&p.age<.3)young.push(p.vy);
  }
  assert.equal(r.shots[2],1);
  assert.equal(origins.size,16);
  assert.ok(young.length&&young.every(vy=>vy>0));
  assert.ok(r.projectiles.filter(p=>p.owner==='player').every(p=>p.target===target.id));

  // JB-09: charged release -> 12 ticks over 3.0 s, 4,200 in all (+-1%), first contact inside 0.45 s.
  const saw=practice({la:'jb-09'}),run=saw.run;
  dummy(saw.boss,{x:run.actor.x,y:run.actor.y,z:run.actor.z-14});
  run.centerHardTarget(saw.boss);
  tick(run,48,{fire:fire(1)});
  const hp=saw.boss.hp,events=[];
  tick(run,1);
  for(let i=0;i<60*3.3;i++){tick(run,1);events.push(...run.drain());}
  const end=events.find(e=>e.type==='sawEnd');
  assert.ok(Math.abs(hp-saw.boss.hp-4200)<=42,String(hp-saw.boss.hp));
  assert.equal(end.ticks,12);assert.ok(end.firstContact<=.45,String(end.firstContact));

  // LG-06 jump +50%, TPS-12 climb x1.4 and vertical EN x0.72, CR-08 boss blast x0.85.
  assert.equal(frameStats({legs:'lg-06'}).jumpScale,1.5);
  assert.equal(frameStats({legs:'lg-06'}).ap-frameStats({}).ap,6400);
  const plainFrame=outfit(freshProfile()),thrust=outfit({...freshProfile(),assembly:{...freshProfile().assembly,booster:'tps-12'}});
  assert.ok(Math.abs(thrust.flightDrain/plainFrame.flightDrain-.72)<1e-9);
  assert.ok(Math.abs(thrust.climbSpeed/plainFrame.climbSpeed-1.4)<1e-9);
  const blast=core=>{
    const {run}=practice({core}),a=run.actor,hp=a.hp;
    run.hit(a,1000,0,'enemy',center(a),1,'enemy',center(run.units[0]),{bossAttack:{weapon:{kind:'bazooka'},received:0}},run.units[0].id);
    return hp-a.hp;
  };
  assert.ok(Math.abs(blast('cr-08')/blast(null)-.85)<.002);
  // Bit and laser hits are not blast attacks: CR-08 leaves them alone.
  const beam=core=>{
    const {run}=practice({core}),a=run.actor,hp=a.hp;
    run.hit(a,1000,0,'enemy',center(a),1,'beam',center(run.units[0]),{bossAttack:{weapon:{kind:'laser'},received:0}},run.units[0].id);
    return hp-a.hp;
  };
  assert.equal(beam('cr-08'),beam(null));
});

test('every motion with LG-06, TPS-12 or the JB-09 cut stays at or under 43.40 m/s',()=>{
  for(const build of [{legs:'lg-06'},{booster:'tps-12'},{legs:'lg-06',booster:'tps-12'}]){
    const {run}=practice(build);
    for(const input of [{z:1,fly:true},{z:1,fly:true,boost:true},{z:1,qb:true,fly:true},{z:1,ab:true},{fly:true},{z:1}]){
      run.actor.en=run.actor.maxEn;
      for(let n=0;n<70;n++){
        const before={...run.actor};
        tick(run,1,{...input,fly:input.fly&&n%30<20});
        assert.ok(distance(before,run.actor)/dt<=43.40+1e-8,JSON.stringify(build)+JSON.stringify(input));
      }
    }
  }
  const {run,boss}=practice({la:'jb-09',booster:'tps-12'});
  dummy(boss,{x:run.actor.x,y:run.actor.y+6,z:run.actor.z-17});
  run.centerHardTarget(boss);
  tick(run,48,{fire:fire(1)});
  for(let n=0;n<200;n++){
    const before={...run.actor};
    tick(run,1,{z:1});
    assert.ok(distance(before,run.actor)/dt<=43.40+1e-8);
  }
});

test('OS-RES: 4,800 per kit while owned, 3,500 without, and no kits in the arena',()=>{
  const p=profile(true);
  assert.equal(outfit(p).repairAP,3500);
  assert.ok(purchase(p,'os-res'));
  assert.equal(outfit(p).repairAP,4800);
  assert.ok(equip(p,'os','os-res'));
  assert.equal(outfit(p).assaultArmor,null);
  assert.ok(equip(p,'os',null));
  const {ui}=app(p),run=ui.sortie(edition.stages[0]);
  run.actor.hp-=6000;const hp=run.actor.hp;
  run.step({...idleInput(),repair:true},dt);
  assert.equal(run.actor.hp,hp+4800);
  const arena=duel(p).run;
  assert.equal(arena.actor.repair,0);
  tick(arena,181,{repair:true});
  assert.equal(arena.actor.repair,0);
});

test('A-06 opens with chapter nine, fights one Llama (summons only), pays once and lists its tuning and archive',()=>{
  const before=app(profile());
  assert.equal(before.ui.hangar.duel(6),false);
  assert.equal(arenaAvailable(profile(),6),false);
  const row=before.ui.hangar.rows({screen:'arena'}).find(r=>r.action==='duel/6');
  assert.ok(row.disabled&&row.value==='9장 완료 후 개방');
  const p=profile(true),{ui,db,stage,run}=duel(p),boss=run.units[0];
  assert.match(ui.loadingCard('battle',stage()).caption,/110,000 CR.*리페어 0/);
  const ap=Math.round(22400*bossBalance.arena[6][1]*bossBalance.length);
  assert.deepEqual([run.stage.arena.format,boss.spec.name,boss.spec.arenaPilot,boss.hp,boss.stability,run.arenaCountdown],
    ['A-06','라마 본함 커스텀','라마',ap,4600,3]);
  assert.deepEqual(bossBalance.arena[6].slice(0,1),[5]);
  assert.ok(bossBalance.arena[6][3]>=2);
  const traits=bossTraits(boss);
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move,traits.fire],[['실탄','폭발'],['충격'],'중거리','돌진','폭발']);
  tick(run,180);
  run.hit(boss,Math.ceil(boss.maxHp*.51),0,'player',center(boss),1,'beam');
  tick(run,120);
  assert.equal(boss.bossPhase,2);
  const others=run.units.filter(u=>u!==boss);
  assert.deepEqual(others.map(u=>[u.id,u.type,u.emplacement?.deployment?.arkRole]),[['ark-aux-1','EM','aux'],['ark-aux-2','EM','aux']]);
  run.hit(boss,boss.maxHp*2,0,'player',center(boss),1,'beam');
  tick(run,1);
  assert.ok(run.combatComplete);
  tick(run,90);
  assert.equal(run.status,'won');
  assert.equal(run.ledger.net,110000);
  const native={campaign:{records:{}}};
  assert.ok(ui.settle(native,run)&&ui.settle(native,run));
  let saved=loadProfile(db);
  assert.deepEqual([saved.credits,saved.b],[p.credits+110000,p.b+405]);
  assert.ok(arenaWon(saved,6)&&saved.unlocks.explosiveTuning&&saved.osTuning.explosiveTuning);
  assert.deepEqual(archiveList(saved).at(-1),{id:'06',flag:'archive06',title:'오픈 소버린 선언문 원본과 삭제된 문단',pages:['본문 준비 중']});
  assert.ok(benchRows('os','',saved).some(r=>r.action==='tune/explosiveTuning'&&r.value==='켜짐'));
  const retry=ui.sortie(stage());
  tick(retry,180);
  retry.hit(retry.units[0],1e7,0,'player',center(retry.units[0]),1,'beam');
  tick(retry,91);
  assert.equal(retry.ledger.net,0);
  assert.ok(ui.settle(native,retry));
  saved=loadProfile(db);
  assert.deepEqual([saved.credits,saved.b],[p.credits+110000,p.b+405]);
  // explosiveTuning: +12% on explosive weapons only, and the OS switch turns it off.
  const tuned={...saved,assembly:{...saved.assembly,ra:'bz-08',la:'tk-04',rs:'msl-16'}};
  const on=outfit(tuned),off=outfit({...tuned,osTuning:{...tuned.osTuning,explosiveTuning:false}});
  assert.ok(Math.abs(on.weapons[0].damage/off.weapons[0].damage-1.12)<1e-9);
  assert.ok(Math.abs(on.weapons[2].damage/off.weapons[2].damage-1.12)<1e-9);
  assert.equal(on.weapons[1].damage,off.weapons[1].damage);
});

test('1,500 B: one banner on the settlement that crosses it, none on a repeat, the grade shown from then on',()=>{
  const p=profile(true);
  assert.equal(earnedB(p),1270);assert.equal(modelGrade(p).label,'중견 모델급');
  const {ui,run,stage}=duel(p);
  const win=r=>{tick(r,180);r.hit(r.units[0],1e7,0,'player',center(r.units[0]),1,'beam');tick(r,91);assert.equal(r.status,'won');};
  win(run);
  const report=sortieReport(run);ui.report(report,run);
  assert.ok(report.settlement.banners.includes('시스템 등급 승격 · 대형 모델급(Large-Scale Core)'),JSON.stringify(report.settlement.banners));
  assert.equal(report.settlement.banners.filter(b=>b.includes('시스템 등급')).length,1);
  assert.ok(ui.settle({campaign:{records:{}}},run));
  const again=ui.sortie(stage());win(again);
  const repeat=sortieReport(again);ui.report(repeat,again);
  assert.ok(!repeat.settlement.banners.some(b=>b.includes('시스템 등급')),JSON.stringify(repeat.settlement.banners));
  // An old save already past 1,500 B: no banner, the grade on the B upgrade row and its detail.
  const old={...profile(true),b:1700};
  const reopened=loadProfile({getItem:k=>k===saveKey?JSON.stringify(old):null});
  assert.equal(modelGrade(reopened).label,'대형 모델급(Large-Scale Core)');
  const upgrade=benchRows('service','',reopened)[2];
  assert.match(upgrade.detail,/^대형 모델급\(Large-Scale Core\)/);
  assert.ok(benchDetail('',reopened,{action:'up/atk',label:'공격력'}).facts.some(f=>f.label==='시스템 등급'&&f.value==='대형 모델급(Large-Scale Core)'));
  // Arena grades do not raise the current voyage's ceiling.
  assert.equal(benchRows('upgrade','',reopened)[0].value,'Lv. 0/8 · 100 B 필요');
  for(const [loopCount,cap] of [[2,12],[3,16]]){
    assert.equal(benchRows('upgrade','',{...reopened,loopCount})[0].value,'Lv. 0/'+cap+' · 100 B 필요');
  }
});

test('A-06 settlement uses the arena header and the actual duel clock',()=>{
  const {ui,run}=duel();
  tick(run,180);
  run.time=104.5;run.status='lost';
  const report=sortieReport(run);ui.report(report,run);
  assert.deepEqual(report.summary[0],{label:'결투 시간',value:'01:44'});
  assert.equal(report.kicker,'A-06　/　ARENA');
  assert.ok(!/작전|OP-/.test(report.kicker));
});

test('A-06: the counter assembly wins inside 100-150 s with at most 3.5 staggers a minute',()=>{
  const p=profile(true),counter=kits.arena['6'];
  Object.assign(p.assembly,counter);p.inventory.push(...Object.values(counter));
  const {run}=duel(p),boss=run.units[0],state={};
  let staggers=0,peak=0;
  for(let i=0;i<170*60&&run.status==='active';i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    run.step(llamaPilot(run,state),dt);
    for(const e of run.drain())if(e.type==='stagger'&&e.id===boss.id)staggers++;
    peak=Math.max(peak,distance(boss,before)/dt);
  }
  assert.equal(run.status,'won',JSON.stringify({time:run.time,ap:run.actor.hp,boss:boss.hp}));
  assert.ok(run.time>=100&&run.time<=150,String(run.time));
  assert.ok(staggers*60/run.time<=3.5,JSON.stringify({staggers,time:run.time}));
  assert.ok(peak<=43.40+1e-7,String(peak));
});

test('LG-06 is a real model in the hangar preview, the fitted frame and the third-person rig',async()=>{
  const part=catalog['lg-06'],p=profile(true);
  assert.deepEqual([part.model,part.modelNode,part.modelStatus],['stage09-shop','LG06_Legs','ready']);
  const row=partList(p,'shop','legs').find(r=>r.id==='lg-06');
  assert.equal(row.placeholder,false);
  assert.equal(partComparison(p,'shop','legs',row).model,'lg-06');
  assert.ok(purchase(p,'lg-06')&&equip(p,'legs','lg-06'));
  const fitted=outfit(p);
  assert.equal(fitted.legModel,'lg-06');
  assert.equal(outfit(freshProfile()).legModel,null);
  // The Gulf rig hands its hip and shin joints to the leg model instead of building its own leg armour.
  const inert=()=>new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:key==='then'?undefined:inert(),
    apply:()=>inert(),construct:()=>inert(),set:()=>true});
  globalThis.document??=inert();globalThis.window??=globalThis;globalThis.Image??=class{};
  const fetch=globalThis.fetch,warn=console.warn;
  globalThis.fetch=async()=>({ok:false,status:404});console.warn=()=>{};
  let makeRig;
  try{({makeRig}=await import('../dist/src/render/rigs.mjs'));}
  finally{globalThis.fetch=fetch;console.warn=warn;}
  const joints=[];
  const count=rig=>{let n=0;rig.root.traverse(o=>{if(o.isMesh)n++;});return n;};
  const plain=makeRig('commander',false,{...fitted,attachLegs:undefined,attachWeapon(){}});
  const dressed=makeRig('commander',false,{...fitted,attachWeapon(){},attachLegs(hip,shin,side){joints.push([hip,shin,side]);return true;}});
  assert.deepEqual(joints.map(j=>j[2]),[-1,1]);
  assert.deepEqual(dressed.legs.map(l=>[l.hip,l.shin]),joints.map(([hip,shin])=>[hip,shin]));
  assert.ok(count(dressed)<count(plain));
});
