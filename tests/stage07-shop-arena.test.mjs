import test from 'node:test';
import {bossBalance} from '../dist/src/raven/boss-combat.mjs';
import assert from 'node:assert/strict';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {bearing,center,clamp,horizontal,wrap} from '../dist/src/engine/space.mjs';
import {archiveList,benchChange,benchRows} from '../dist/src/raven/bench.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {guardrailArena} from '../dist/src/raven/guardrail-arena.mjs';
import {consoleParts,partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,frameStats,seventhShop} from '../dist/src/raven/parts.mjs';
import {arenaAvailable,arenaWon,equip,freshProfile,guardrailChallenge,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {arenaRoster} from '../dist/src/raven/script.mjs';
import {ContractSortie,outfit,salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {stage7} from '../dist/src/raven/stage07.mjs';
import {flightPilot} from '../engine/tools/flight-pilot.mjs';
import {evadeBossFire} from './combat-pilot.mjs';

const entry=arenaRoster.find(item=>item.rank===guardrailChallenge);
const dt=1/60;
const near=(v,target)=>assert.ok(Math.abs(v-target)<1e-8,`${v} ≠ ${target}`);
function tick(run,count,input=idleInput()){
  for(let i=0;i<count;i++)run.step(input,dt);
}
function profile(cleared=false){
  const p=freshProfile();
  p.clearedStages=[1,2,3,4,5,6];
  p.contracts[1].clears=1;
  p.credits=3500000;
  p.act1Shown=true;
  if(cleared)assert.equal(settle(p,{id:'archive-exit',contractId:7,score:100,net:380000}),true);
  return p;
}
function app(p){
  let selected;
  const store=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  const ui=edition.open(db,true,stage=>{selected=stage;});
  return {ui,db,stage:()=>selected};
}
function practice(assembly={}){
  const p=profile(true);
  Object.assign(p.assembly,assembly);
  const stage=guardrailArena(entry,75000);
  const r=new ContractSortie({...stage,mission:{...stage.mission,pilot:()=>true}},outfit(p));
  tick(r,180);
  return r;
}

test('chapter 7 gates ten shop offers, each part buys and mounts only in its specified slots',()=>{
  const expected=[
    ['pl-03',245000,['ra','la']],['mg-04',215000,['ra','la']],['jb-08',260000,['la','ra']],
    ['api-12',230000,['rs','ls']],['sh-02',240000,['ls']],['lg-05',250000,['legs']],
    ['cr-06',265000,['core']],['tps-10',225000,['booster']],['ctx-1024k',275000,['generator']],['att-h3',205000,['fcs']]
  ];
  assert.deepEqual(seventhShop.map(p=>[p.id,p.price,p.allowed]),expected);
  const before=profile(),after=profile(true);
  for(const part of seventhShop){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(before).gate,'7장 완료 후 개방');
    assert.equal(purchase(before,part.id),false);
    assert.equal(equip(before,slot,part.id),false);
    const row=offer(after),comparison=partComparison(after,'shop',slot,row);
    assert.equal(row.status,'구매 가능');
    assert.ok(comparison.stats.length&&comparison.actions.some(action=>action.action==='purchase-install'&&!action.disabled));
    if(part.kind)assert.deepEqual([part.modelStatus,comparison.model,comparison.placeholder],['placeholder',part.id,true]);
    const cash=after.credits;
    assert.equal(purchase(after,part.id),true);
    assert.equal(after.credits,cash-part.price);
    assert.equal(equip(after,slot,part.id),true);
    if(part.allowed.length===2){
      assert.equal(equip(after,part.allowed[1],part.id),true);
      assert.equal(after.assembly[slot],null);
    }
    // HANGAR-SHOP: a second unit fits the other hand or shoulder; single-slot parts stay at one.
    assert.equal(purchase(after,part.id),part.allowed.length===2);
    assert.equal(purchase(after,part.id),false);
    if(part.allowed.length===2){
      assert.equal(equip(after,slot,part.id),true);
      assert.deepEqual([after.assembly[slot],after.assembly[part.allowed[1]]],[part.id,part.id]);
    }
    assert.equal(equip(after,['ra','la'].includes(slot)?'head':'ra',part.id),false);
  }
  const saved=app(after);
  assert.deepEqual(loadProfile(saved.db).assembly,after.assembly);
  for(const [id] of expected)for(const slot of catalog[id].allowed){
    const rows=consoleParts(after,{screen:'shop',sort:2},slot);
    assert.ok(rows.every(row=>catalog[row.id].allowed.includes(slot)));
    assert.equal(rows.find(row=>row.id===id)?.tier,7);
    assert.deepEqual(rows.map(row=>row.tier),rows.map(row=>row.tier).sort((a,b)=>b-a));
  }
});

test('seventh wave internals fit base, boost, ACS and EN stats and preserve underwater data',()=>{
  const plain=frameStats({}),build=frameStats({legs:'lg-05',core:'cr-06',booster:'tps-10',generator:'ctx-1024k',fcs:'att-h3'});
  assert.equal(build.ap-plain.ap,9300);
  assert.equal(build.stability-plain.stability,1150);
  assert.deepEqual([build.en,build.efficiency,build.statusResistance],[5100,3350,.40]);
  assert.deepEqual(build.fcs.aim,{near:85,mid:85,far:85});
  for(const legs of [null,...Object.values(catalog).filter(part=>part.allowed.includes('legs')&&(part.tier??1)<=7).map(part=>part.id)]){
    const stats=frameStats({booster:'tps-10',legs});
    near(stats.speed,21.7);
    near(stats.assaultSpeed,43.4);
    assert.ok(stats.qb<=43.4+1e-8);
  }
  const r=practice({booster:'tps-10'});
  const move={...idleInput(),z:1};
  tick(r,60,move);
  assert.ok(r.actor.speedMps>21.699&&r.actor.speedMps<=21.7+1e-8);
  r.step({...move,qb:true},dt);
  assert.ok(r.actor.speedMps>21.7&&r.actor.speedMps<=43.4+1e-8);
  tick(r,30,move);
  for(let i=0;i<90;i++){
    r.step({...move,ab:true},dt);
    assert.ok(r.actor.speedMps<=43.4+1e-8);
  }
  assert.equal(r.actor.ab,true);
  assert.deepEqual(catalog['pl-03'].environment,{waterDamage:1,humidityDamage:1});
  assert.deepEqual(catalog['lg-05'].environment,{waterMobility:1,highPressure:true});
  assert.equal(catalog['tps-10'].environment.waterBoostEfficiency,1);
});

test('rifle fires two high-speed rounds and plasma switches between normal and charged blasts',()=>{
  const gun=practice({ra:'mg-04'});
  tick(gun,1,{...idleInput(),fire:[true,false,false,false]});
  tick(gun,8);
  assert.equal(gun.shots[0],2);
  assert.ok(gun.projectiles.every(p=>p.speed===820&&p.damage===135&&p.impact===74));
  for(const [hold,damage] of [[1,780],[45,1540]]){
    const plasma=practice({ra:'pl-03'});
    tick(plasma,hold,{...idleInput(),fire:[true,false,false,false]});
    for(let i=0;i<65&&!plasma.shots[0];i++)tick(plasma,1);
    assert.equal(plasma.shots[0],1);
    assert.deepEqual(plasma.projectiles.map(p=>[p.damage,p.impact,p.plasma]),[[damage,420,hold>1]]);
  }
});

test('blade normal is two strokes, charged is one stroke and ignores 30% of guard mitigation',()=>{
  for(const [hold,damage,armorLoss] of [[1,1250,625],[45,2400,1560]]){
    const blade=practice({la:'jb-08'});
    tick(blade,hold,{...idleInput(),fire:[false,true,false,false]});
    tick(blade,1);
    assert.equal(blade.swings[1].slashes??1,hold>1?1:2);
    assert.equal(blade.frame.weapons[1].damage,damage);
    const core=blade.units[0],a=blade.actor;
    core.spec={...core.spec,guard:{frontCos:.5,upperSlope:2,damage:.5,impact:1}};
    blade.hit(core,damage,0,'player',center(core),1,'blade',center(a),{slot:1});
    assert.equal(core.hp,core.maxHp-Math.round(armorLoss*.88));
  }
});

test('reflector only reduces energy damage during deployment and the core shortens overload recovery',()=>{
  const r=practice({ls:'sh-02'}),a=r.actor;
  const apply=action=>{
    const hp=a.hp;r.hit(a,1000,0,'enemy',center(a),1,action,{x:a.x,y:a.y,z:a.z+12});
    return hp-a.hp;
  };
  assert.equal(apply('beam'),850);
  assert.ok(r.releaseRound(3));
  for(const style of ['beam','plasma','sweep'])assert.equal(apply(style),128);
  assert.equal(apply('missile'),850);
  tick(r,83);
  assert.equal(apply('beam'),850);
  const baseline=outfit({...profile(),assembly:{ra:'gt-01'}}),safe=practice({ra:'gt-01',core:'cr-06'}).frame;
  near(safe.weapons[0].vent,baseline.weapons[0].vent*.6);
});

test('FCS accelerates simultaneous lock and the vertical salvo reaches an acquired target behind cover',()=>{
  const r=practice({rs:'api-12',ls:'api-4',fcs:'att-h3'});
  const [vertical,single]=r.frame.weapons.slice(2);
  near(vertical.lockTime/catalog['api-12'].lockTime,single.lockTime/catalog['api-4'].lockTime/1.3);
  const core=r.units[0];
  Object.assign(core,{x:0,y:1,z:-30});
  r.stage={...r.stage,blocks:[]};
  tick(r,45);
  assert.ok(r.canGuide(vertical));
  assert.ok(r.canGuide(single));
  r.updateLock({...idleInput(),lock:true},dt);
  assert.equal(r.target,core);
  r.stage.blocks.push({x:0,z:11,bottom:0,h:13,w:12,d:6});
  tick(r,1);
  assert.equal(r.visible(r.actor,core),false);
  assert.ok(r.releaseRound(2));
  assert.equal(r.projectiles.length,1);
  for(let n=0;n<55;n++){r.time+=dt;r.advanceMissileSalvos();}
  assert.equal(r.projectiles.length,12);
  assert.ok(r.projectiles.every(p=>p.target===core.id&&p.damage===145&&p.impact===65&&p.vy>0));
  tick(r,240);
  assert.equal(core.hp,core.maxHp-12*174);
});

test('guardrail duel deploys two temporary Crabbies, disables repair and pays its archive and tuning once',()=>{
  const locked=app(profile());
  const offer=locked.ui.hangar.rows({screen:'arena'}).find(row=>row.action==='duel/07-EX');
  assert.ok(offer.disabled&&offer.value==='7장 완료 후 개방');
  assert.equal(locked.ui.hangar.duel(guardrailChallenge),false);
  assert.equal(arenaAvailable(profile(),guardrailChallenge),false);
  assert.equal(settle(profile(),{arenaRank:guardrailChallenge,id:'locked'}),false);
  const start=profile(true),{ui,db,stage}=app(start);
  assert.ok(ui.hangar.duel(guardrailChallenge));
  assert.match(ui.loadingCard('battle',stage()).caption,/75,000 CR.*리페어 0/);
  const run=ui.sortie(stage()),core=run.units[0];
  const native={campaign:{records:{}}};
  const ap=Math.round(14500*bossBalance.arena['07-EX'][1]*bossBalance.length);
  assert.deepEqual([core.id,core.hp,run.units.length,run.actor.repair,run.arenaCountdown],['guardrail-core',ap,1,0,3]);
  tick(run,60,{...idleInput(),repair:true,fire:[true,true,true,true]});
  assert.deepEqual([run.arenaCountdown,run.time,run.shots[0]],[2,0,0]);
  tick(run,120);
  run.hit(core,Math.ceil(core.maxHp*.25),0,'player',center(core),1,'beam');
  tick(run,370);
  const crabs=run.units.filter(u=>u.type==='crabby-prototype');
  assert.equal(crabs.length,2);
  run.hit(core,core.maxHp*2,0,'player',center(core),1,'beam');
  tick(run,1);
  assert.ok(run.combatComplete);
  tick(run,89);
  assert.equal(run.status,'active');
  tick(run,1);
  assert.equal(run.status,'won');
  assert.ok(crabs.every(u=>u.departed&&u.hp>0));
  assert.equal(run.ledger.net,75000);
  assert.ok(ui.settle(native,run)&&ui.settle(native,run));
  let saved=loadProfile(db);
  assert.equal(saved.credits,start.credits+75000);
  assert.deepEqual(saved.arenaExCleared,[guardrailChallenge]);
  assert.ok(arenaWon(saved,guardrailChallenge)&&saved.unlocks.electronicResistance);
  assert.deepEqual(archiveList(saved).at(-1),{id:'07-EX',flag:'archive07Ex',title:'클로드-소네트 초기 정렬 기록',pages:['본문 준비 중']});
  assert.equal(benchRows('os',null,saved).find(row=>row.action==='tune/electronicResistance').value,'켜짐');
  const replay=ui.sortie(stage());
  assert.equal(replay.ledger.net,0);
  tick(replay,180);
  replay.hit(replay.units[0],30000,0,'player',center(replay.units[0]),1,'beam');
  tick(replay,91);
  assert.ok(ui.settle(native,replay));
  saved=loadProfile(db);
  assert.equal(saved.credits,start.credits+75000);
  assert.deepEqual(saved.arenaExCleared,[guardrailChallenge]);
});

test('a rifle and missile counter build can defeat the guardrail core through flight and weapon inputs alone',()=>{
  const p=profile(true);
  Object.assign(p.assembly,{ra:'tk-04',rs:'msl-10',fcs:'att-m2',core:'cr-04',head:'hd-03',generator:'ctx-512k'});
  const r=new ContractSortie(guardrailArena(entry,75000),outfit(p));
  const [core]=r.units,state={};
  for(let i=0;i<188*60&&r.status==='active';i++){
    const control=flightPilot(r,'fast',state),a=r.actor;
    if(r.stats.received===0&&r.time<8){
      const error=wrap(bearing(a,core)-r.view.yaw),scale=horizontal(core,a)<32?0:1;
      r.step({...idleInput(),lookX:clamp(error,-.10,.10),lookY:-r.view.pitch,
        z:Math.cos(error)*scale,x:Math.sin(error)*scale},dt);r.drain();continue;
    }
    // WEAPON-CLASS: the salvo charge takes the locks, so the pilot no longer waits for the FCS missile lock.
    if(!r.fireControl.engaged&&r.fireControl.phase!=='ready')control.fire[0]=false;
    if(r.target!==core||!r.fireControl.engaged){
      control.lock=r.target===core?!r.hard:Boolean(r.hard&&r.target);
      control.lookX=clamp(wrap(bearing(a,core)-r.view.yaw),-.08,.08);
      control.lookY=clamp(Math.atan2(center(core).y-center(a).y,horizontal(a,core))-r.view.pitch,-.05,.05);
      control.x=.12;control.z=.8;
    }
    evadeBossFire(r,control,state);
    r.step(salvoTrigger(r,control),dt);r.drain();
  }
  assert.equal(r.status,'won');
  assert.equal(r.units.filter(u=>u.type==='crabby-prototype').length,2);
  assert.ok(r.actor.hp>0&&r.stats.received>0);
  assert.equal(r.actor.repair,0);
  assert.equal(r.ledger.net,75000);
});

test('chapter 7 hypnosis lock rate responds to OS tuning and the safety core',()=>{
  const p=profile(true);
  const measure=expected=>{
    const r=new ContractSortie(stage7,outfit(p)),a=r.actor;
    const target=r.units.find(u=>u.type==='watcher');
    Object.assign(target,{x:a.x,y:a.y,z:a.z-22});
    r.hit(a,65,28,'enemy',center(a),1,'hypnosis',center(target));
    tick(r,1);
    near(r.fireControl.dt,dt*expected);
    assert.match(r.scanLabel.text,new RegExp('−'+Math.round(100*(1-expected))+'%'));
  };
  measure(.5);
  p.unlocks.electronicResistance=true;
  measure(.8);
  p.assembly.core='cr-06';
  measure(.88);
  assert.ok(benchChange('os',null,'tune','electronicResistance',p));
  measure(.7);
});

test('S-02 appears first after chapter 7 with a golden shield and a private locked preview',()=>{
  const {ui}=app(profile(true)),h=ui.hangar;
  const rows=h.rows({screen:'arena'});
  assert.deepEqual(rows[0],{action:'teaser/claude',label:'S-02 · 클로드',value:'4막 C-04 합동 공명 후 개방',
    disabled:true,icon:'shield',portraits:['./assets/radio/raven-claude.webp']});
  assert.equal(rows.find(r=>r.action==='arena-locked').value,'8장 이후 순차 개방');
  h.open('arena');
  const preview=h.card().preview;
  assert.equal(preview.locked,true);
  for(const key of ['ap','acs','frame','reward','model'])assert.equal(preview[key],undefined);
  assert.equal(app(profile()).ui.hangar.rows({screen:'arena'}).some(row=>row.action==='teaser/claude'),false);
  assert.equal(h.duel(2),false);
});
