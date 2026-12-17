import test from 'node:test';
import {bossBalance} from '../dist/src/raven/boss-combat.mjs';
import assert from 'node:assert/strict';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,distance} from '../dist/src/engine/space.mjs';
import {archiveList} from '../dist/src/raven/bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {consoleParts,partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,eighthShop,frameStats} from '../dist/src/raven/parts.mjs';
import {arenaAvailable,arenaWon,equip,freshProfile,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {qwenPilot} from './qwen-pilot.mjs';

const dt=1/60,fire=slot=>Array.from({length:4},(_,i)=>i===slot);
function tick(run,count,input={}){
  for(let i=0;i<count;i++)run.step({...idleInput(),...input},dt);
}
function profile(clear=false){
  const p=freshProfile();
  p.clearedStages=[1,2,3,4,5,6,7];
  p.contracts[1].clears=1;p.b=650;p.credits=3500000;
  if(clear)assert.ok(settle(p,{contractId:8,id:'abyss-clear',net:390000,score:100,grade:'S'}));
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
  assert.ok(entry.ui.hangar.duel(5));
  return {...entry,run:entry.ui.sortie(entry.stage())};
}
function practice(assembly){
  const {stage}=duel(),s=stage(),p=profile(true);
  p.assembly={...assembly};
  const run=new ContractSortie({...s,mission:{...s.mission,pilot:()=>true,event:()=>{}}},outfit(p));
  tick(run,180);
  return run;
}

test('wave eight counts ten gated offers and persists each purchase and legal installation',()=>{
  const expected=[
    ['fm-02',270000,['rs','ls']],['gl-01',225000,['ra','la']],['mg-06',245000,['ra','la']],
    ['sh-04',260000,['ls']],['lr-05',295000,['rs','ls']],['tk-07',285000,['legs']],
    ['cr-07',275000,['core']],['ar-06',235000,['arms']],['hd-04',220000,['head']],['os-exp',245000,['os']]
  ];
  assert.deepEqual(eighthShop.map(part=>[part.id,part.price,part.allowed]),expected);
  const locked=profile(),cleared=profile(true);
  assert.equal(purchase(cleared,'fm-02'),false);
  assert.ok(settle(cleared,{arenaRank:5,id:'qwen-win'}));
  for(const part of eighthShop){
    const open=structuredClone(cleared);
    const [slot,other]=part.allowed,offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,part.id==='fm-02'?'아레나 A-05 승리 후 개방':'8장 완료 후 개방');
    assert.equal(purchase(locked,part.id),false);
    assert.equal(equip(locked,slot,part.id),false);
    const detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled));
    const dedicated=['fm-02','tk-07'].includes(part.id);
    if(part.kind||part.treads)assert.deepEqual([detail.model,detail.placeholder],[part.id,!dedicated]);
    if(dedicated){
      assert.equal(part.modelStatus,'ready');
      assert.equal(part.model,'stage08-shop');
    }
    if(part.treads){
      assert.equal(detail.stats.find(row=>row.key==='speed').tone,'loss');
      assert.equal(detail.stats.find(row=>row.key==='ap').tone,'gain');
    }
    const cash=open.credits;
    assert.ok(purchase(open,part.id));
    assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id));
    if(other){
      assert.ok(equip(open,other,part.id));
      assert.equal(open.assembly[slot],null);
    }
    // HANGAR-SHOP: a second unit fits the other hand or shoulder; single-slot parts stay at one.
    assert.equal(purchase(open,part.id),Boolean(other));
    assert.equal(purchase(open,part.id),false);
    if(other){
      assert.ok(equip(open,slot,part.id));
      assert.deepEqual([open.assembly[slot],open.assembly[other]],[part.id,part.id]);
    }
    assert.equal(equip(open,slot==='head'?'arms':'head',part.id),false);
    assert.deepEqual(loadProfile(app(open).db).assembly,open.assembly);
  }
  for(const [id] of expected)for(const slot of catalog[id].allowed){
    const rows=consoleParts(cleared,{screen:'shop',sort:2},slot);
    assert.ok(rows.every(row=>catalog[row.id].allowed.includes(slot)));
    assert.equal(rows.find(row=>row.id===id)?.tier,8);
    assert.deepEqual(rows.map(row=>row.tier),rows.map(row=>row.tier).sort((a,b)=>b-a));
  }
});

test('repair expansion is permanent across loadouts, reports consumption and keeps all duels at zero kits',()=>{
  const p=profile(true);
  assert.equal(outfit(p).repairKits,3);
  assert.ok(purchase(p,'os-exp'));
  assert.ok(equip(p,'os','os-exp'));
  assert.ok(equip(p,'os',null));
  const {ui}=app(p),run=ui.sortie(edition.stages[0]);
  assert.equal(run.actor.repair,4);
  assert.equal(run.ledger.repair,0);
  run.actor.hp-=4500;
  run.step({...idleInput(),repair:true},dt);
  assert.equal(run.actor.repair,3);
  assert.equal(run.ledger.repair,1000*2.3+2200);
  const arena=duel(p).run;
  assert.equal(arena.actor.repair,0);
  tick(arena,181,{repair:true});
  assert.equal(arena.actor.repair,0);
});

test('tank treads mount four heavy weapons, fire together without bracing and cap base and boost motion',()=>{
  const build={legs:'tk-07',booster:'tps-10',ra:'gl-01',la:'tr-03',rs:'lr-05',ls:'grn-04'};
  const run=practice(build),stats=run.frame.stats;
  assert.ok(stats.mass<=stats.payload);
  assert.equal(stats.ap-frameStats({}).ap,8200);
  assert.ok(stats.speed<21.70&&stats.qb<=43.40&&stats.assaultSpeed<=43.40);
  tick(run,53,{z:1,fire:[false,false,true,false]});
  tick(run,1,{z:1,fire:[true,true,false,true]});
  assert.deepEqual(run.shots,[1,1,1,1]);
  assert.deepEqual(run.braces,[null,null,null,null]);
  assert.equal(run.actor.recoil,0);
  for(const input of [{z:1},{z:1,qb:true},{z:1,boost:true},{z:1,ab:true}]){
    const cap=input.qb||input.boost||input.ab?43.40:21.70;
    for(let n=0;n<75;n++){
      const before={...run.actor};
      tick(run,1,input);
      assert.ok(distance(before,run.actor)/dt<=cap+1e-8);
    }
  }
});

test('grenade radius, exact machine-gun cadence and charged laser propagate through combat',()=>{
  const grenade=practice({ra:'gl-01'});
  tick(grenade,24,{fire:fire(0)});
  const shell=grenade.projectiles.find(p=>p.owner==='player');
  assert.deepEqual([shell.damage,shell.impact,shell.weapon.blastRadius],[1380,1050,22]);
  const gun=practice({ra:'mg-06'});
  tick(gun,120,{fire:fire(0)});
  assert.equal(gun.shots[0],36);
  assert.equal(gun.frame.weapons[0].capacity,1600);
  assert.ok(gun.projectiles.every(p=>p.damage===58&&p.impact===42));
  const laser=practice({rs:'lr-05'});
  assert.equal(laser.frame.captureRange,350/3);
  tick(laser,50,{fire:fire(2)});
  tick(laser,20);
  assert.equal(laser.shots[2],1);
  const beam=laser.frame.weapons[2];
  assert.deepEqual([beam.damage,beam.impact,beam.range],[2600,1200,230]);
  assert.ok(laser.drain().some(e=>e.type==='beam'&&e.heavy));
});

test('cryo guard mitigates every direction, energy aptitude boosts beams and the head feeds scan range',()=>{
  const r=practice({ls:'sh-04',rs:'lr-05',core:'cr-07',head:'hd-04',arms:'ar-06'}),a=r.actor;
  assert.equal(a.maxHp,8200+3900+2200+1350);
  assert.equal(r.frame.stats.scanRange,720);
  assert.equal(r.frame.stats.output,1.24);
  assert.equal(r.frame.stats.recoilControl,132);
  assert.equal(r.frame.stats.tracking,81.2);
  assert.equal(r.frame.weapons[2].damage,1180*1.24);
  assert.ok(r.releaseRound(3));
  const hp=a.hp;
  for(const [style,x] of [['beam',-10],['missile',10],['blade',0]])r.hit(a,1000,100,'enemy',center(a),1,style,{x,y:a.y,z:a.z+8});
  assert.equal(a.hp,hp-3*153);
  assert.equal(a.impact,30);
  tick(r,102);
  const recovered=a.hp;
  r.hit(a,1000,100,'enemy',center(a),1,'missile',center(a));
  assert.equal(a.hp,recovered-850);

  const normal=practice({ra:'gl-01'}),controlled=practice({ra:'gl-01',arms:'ar-06'});
  for(const run of [normal,controlled])assert.ok(run.useWeapon(0));
  assert.equal(controlled.braces[0].impulse,normal.braces[0].impulse*(1-132/500));
  assert.equal(controlled.braces[0].recover,normal.braces[0].recover*(1-132/500));

  const p=profile(true);
  assert.ok(purchase(p,'hd-04')&&equip(p,'head','hd-04'));
  const {ui,stage}=app(p);
  assert.ok(ui.hangar.duel(18));
  const scan=ui.sortie(stage()),koala=scan.units[0];
  Object.assign(scan.actor,{x:koala.x,y:koala.y,z:koala.z+700});
  scan.stage.mission.input(scan,{scan:true});
  assert.ok(koala.identified);
});

test('FM-02 emits six guided orange beams from separate positions at the selected contact',()=>{
  const r=practice({rs:'fm-02'}),target=r.units[0];
  Object.assign(target,{x:0,z:95,y:8});
  r.centerHardTarget(target);r.updateLock(idleInput(),dt);
  assert.equal(r.target,target);
  assert.ok(r.releaseRound(2));
  tick(r,1);
  assert.equal(r.playerFamiliars.length,6);
  assert.equal(r.projectiles.length,6);
  assert.ok(r.projectiles.every(p=>p.target===target.id&&p.guidance&&p.damage===78&&p.color===0xffa43f));
});

test('A-05 starts only after chapter eight, runs one boss with bits and grants the first win once',()=>{
  const locked=app(profile());
  assert.equal(locked.ui.hangar.duel(5),false);
  const entry=locked.ui.hangar.rows({screen:'arena'}).find(r=>r.action==='duel/5');
  assert.ok(entry.disabled&&entry.value==='8장 완료 후 개방');
  const p=profile(true),{ui,db,stage,run}=duel(p),boss=run.units[0];
  assert.match(ui.loadingCard('battle',stage()).caption,/130,000 CR.*리페어 0/);
  const ap=Math.round(16800*bossBalance.arena[5][1]*bossBalance.length);
  assert.deepEqual([run.stage.arena.format,boss.spec.name,boss.hp,boss.stability,run.arenaCountdown],['A-05','청화 제국 Qwen3.5',ap,2350,3]);
  tick(run,60,{fire:[true,true,true,true],repair:true});
  assert.deepEqual([run.time,run.arenaCountdown,run.shots[0]],[0,2,0]);
  tick(run,120);
  let bits=false,peak=0;
  for(let i=0;i<60*9;i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    tick(run,1,{z:i<160?.42:0,x:i>250?.25:0});
    bits||=run.drain().some(e=>e.type==='abyssBits'&&e.count===6);
    peak=Math.max(peak,distance(before,boss)/dt);
  }
  assert.ok(bits);
  assert.ok(peak<=43.40+1e-7,peak);
  assert.equal(run.units.length,1);
  run.hit(boss,Math.ceil(boss.maxHp*.69),0,'player',center(boss),1,'beam');
  tick(run,1);
  assert.equal(boss.bossPhase,2);
  run.hit(boss,boss.maxHp*2,0,'player',center(boss),1,'beam');
  tick(run,1);
  assert.ok(run.combatComplete);
  tick(run,89);
  assert.equal(run.status,'active');
  tick(run,1);
  assert.equal(run.status,'won');
  assert.equal(run.ledger.net,130000);
  const native={campaign:{records:{}}};
  assert.ok(ui.settle(native,run)&&ui.settle(native,run));
  let saved=loadProfile(db);
  assert.equal(saved.credits,p.credits+130000);
  assert.equal(saved.b,1270);
  assert.ok(arenaWon(saved,5)&&saved.unlocks.baoBits);
  assert.deepEqual(archiveList(saved).at(-1),{id:'05',flag:'archive05',title:'청화 제국 연산 전략서',pages:['본문 준비 중']});
  const retry=ui.sortie(stage());
  tick(retry,180);
  retry.hit(retry.units[0],50000,0,'player',center(retry.units[0]),1,'beam');
  tick(retry,91);
  assert.equal(retry.ledger.net,0);
  assert.ok(ui.settle(native,retry));
  saved=loadProfile(db);
  assert.deepEqual([saved.credits,saved.b],[p.credits+130000,1270]);
  assert.ok(purchase(saved,'fm-02'));
});

test('A-04 appears with a whale and a private preview after chapter eight',()=>{
  const {ui}=app(profile(true)),h=ui.hangar;
  assert.equal(arenaAvailable(profile(true),4),false);
  assert.equal(h.duel(4),false);
  const rows=h.rows({screen:'arena'}),index=rows.findIndex(r=>r.action==='teaser/deepseek');
  const gate='3막 피날레(18장) 후 대연합 준비 모의전으로 개방';
  assert.deepEqual(rows[index],{action:'teaser/deepseek',label:'A-04 · 딥시크',value:gate,disabled:true,icon:'whale'});
  assert.equal(rows.find(r=>r.action==='arena-locked').value,'9장 이후 순차 개방');
  h.open('arena',null,index);
  const preview=h.card().preview;
  assert.equal(preview.locked,true);
  assert.equal(preview.gate,gate);
  for(const key of ['ap','acs','frame','reward','model'])assert.equal(preview[key],undefined);
  assert.equal(app(profile()).ui.hangar.rows({screen:'arena'}).some(r=>r.action==='teaser/deepseek'),false);
});

test('the missile and tracking assembly wins A-05 through cover, feints and reactive quick boost',()=>{
  const p=profile(true);
  const counter={rs:'msl-10',fcs:'att-m2',head:'hd-04',core:'cr-04',generator:'ctx-512k'};
  Object.assign(p.assembly,counter);p.inventory.push(...Object.values(counter));
  const {run}=duel(p),boss=run.units[0],a=run.actor,state={};
  const events=[];
  let covered=0,ticks=0,peak=0,staggers=0,minEn=boss.maxEn;
  for(let i=0;i<158*60&&run.status==='active';i++){
    const before={x:boss.x,y:boss.y,z:boss.z};
    run.step(qwenPilot(run,state),dt);
    minEn=Math.min(minEn,boss.en);
    for(const e of run.drain()){
      if(e.type==='stagger'&&e.id===boss.id)staggers++;
      if(['abyssBits','abyssFeint','abyssEvade'].includes(e.type))events.push(e);
    }
    peak=Math.max(peak,distance(boss,before)/dt);
    if(run.time>0){ticks++;if(!run.visible(a,boss))covered++;}
  }
  assert.equal(run.status,'won',JSON.stringify({time:run.time,ap:a.hp,enemy:boss.hp,damage:run.stats.received}));
  assert.ok(run.time>=100&&run.time<=150,run.time);
  assert.ok(a.hp>0&&run.stats.received>0,a.hp/a.maxHp);
  assert.ok(covered>0&&covered<ticks*.25);
  assert.ok(peak<=43.40+1e-7,peak);
  assert.ok(minEn<50,minEn);
  assert.ok(staggers*60/run.time>=2.5&&staggers*60/run.time<=3.5,JSON.stringify({staggers,time:run.time}));
  assert.ok(events.some(e=>e.type==='abyssBits'));
  assert.ok(events.some(e=>e.type==='abyssFeint'));
  const reactions=events.filter(e=>e.type==='abyssEvade'&&e.delay!=null);
  assert.ok(reactions.length>0&&reactions.every(e=>e.delay>=.18&&e.delay<=.30&&e.cooldown>=1.2&&e.cooldown<=2.5));
});
