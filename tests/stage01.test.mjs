import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle.mjs';
import {parts,shop,frameStats} from '../src/parts.mjs';
import {freshProfile,report,settle,purchase,equip,applyPaint,loadProfile,saveKey,upgrade} from '../src/profile.mjs';
import edition from '../dist/src/campaign-edition.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {bossBalance} from '../dist/src/raven/boss-combat.mjs';
import {missionContact} from '../dist/src/engine/navigation.mjs';
import {stage,launch,place,tick,damage,scan,runGates,clearCardScreen,finish,returnFlight} from './stage01-fixture.mjs';
const dt=1/60;
const golemAp=Math.round(stage.enemies.shrimp.hp*bossBalance.campaign[1].shrimp[1]*bossBalance.length);
test('starter frame, consumables, 12 shop parts and first-clear economy',()=>{
 const p=freshProfile(),r=new Battle(p,'one');assert.equal(shop.length,12);assert.equal(Object.values(parts).filter(p=>p.model).length,11);
 assert.deepEqual(r.racks.map(s=>s.id),['tk-01','jb-01','api-4',null]);assert.deepEqual([r.stats.ap,r.stats.stability,r.stats.en],[8200,1450,2400]);
 r.flags={box:true,ace:true,relic:true};r.bounty=40000;r.ammoCost=12000;r.p.ap=3200;r.time=560;
 const a=report(r);assert.equal(a.gross,210000);assert.equal(a.repair,11500);assert.equal(a.net,186500);assert.ok(settle(p,a));assert.equal(p.b,10);assert.equal(settle(p,a),false);
 assert.ok(purchase(p,'api-6'));assert.ok(equip(p,'ls','api-6'));assert.equal(equip(p,'ra','api-6'),false);
 assert.ok(applyPaint(p,'armor','#718282'));assert.equal(applyPaint(p,'light','invalid'),false);
 assert.ok(purchase(p,'tps-02'));assert.ok(equip(p,'booster','tps-02'));assert.equal(frameStats(p.assembly).speed,24.15);
 const restored=loadProfile({getItem:k=>k===saveKey?JSON.stringify(p):null});assert.deepEqual(restored.assembly,p.assembly);assert.deepEqual(restored.paint,p.paint);
 assert.equal(upgrade(p,'hp'),false);p.b=100;assert.ok(upgrade(p,'hp'));assert.equal(frameStats(p.assembly,p.up).ap,8610);
});
test('each card waits for its last guard and scans in order with its authored transmission',()=>{
 const r=launch(),started=[];r.comms.observe=(kind,call)=>{if(kind==='start')started.push(call.key);};
 const cards=stage.waves.slice(0,3);
 assert.deepEqual(cards.map(w=>w.units.map(u=>u.type).sort()),[
   ['spam','spam','spam','spam'],['courier','drone','drone','spam','spam','spam'],['bulwark','bulwark','drone','spam']]);
 assert.deepEqual(stage.waves.filter(w=>w.card).map(w=>stage.start.z-w.card.z),[470,736,1001,1384]);
 place(r,cards[2].card);tick(r);assert.equal(r.waves.size,0);assert.equal(r.waypoint.id,cards[0].id);
 for(const [index,w] of cards.entries()){
   place(r,w.site);tick(r);assert.ok(r.waves.has(w.id));assert.ok(!r.units.some(u=>u.squadron));
   for(const id of w.targets.slice(0,-1))damage(r,id);
   place(r,w.card);tick(r);
   assert.match(missionContact(r).name,/경비 제거 필요/);
   const i=idleInput();i.scan=true;i.fire[0]=true;
   const shots=r.shots[0];tick(r,50,i);
   assert.ok(r.shots[0]>shots);assert.equal(r.task,null);assert.ok(!r.completedTasks.has(w.id));
   damage(r,w.targets.at(-1));scan(r,w,index===1);
   assert.equal(r.completedTasks.size,index+1);
   assert.deepEqual(r.events.filter(e=>e.key===w.scanLine).map(e=>e.key),[w.scanLine]);
 }
 while(r.comms.storyPending)r.comms.advance(dt);
 assert.deepEqual(started.filter(k=>/^t\d/.test(k)),['t01','t02','t03','t07','t04','t11','t05']);
});
test('the lower route pays each optional recovery once and survives the drydock restart',()=>{
 const r=runGates(launch(),true),record=checkpointRecord(r);
 assert.equal(r.units.filter(u=>u.id==='amen-2').length,1);
 assert.ok(['blackbox','relic','survivor'].every(id=>r.zones.has(id)));
 assert.equal(r.ledger.bonus,65000);
 r.hit(r.actor,1e7,2000,'enemy',r.actor);tick(r);assert.equal(r.status,'lost');
 const app=edition.open({getItem:()=>null,setItem(){},removeItem(){}});
 for(const saved of [record,{...record,signature:'fz5yil'}]){
   const again=app.sortie(stage,saved);
   assert.equal(again.checkpointId,'drydock');assert.equal(again.actor.hp,again.actor.maxHp);
   assert.ok(again.zones.has('relic')&&again.zones.has('blackbox')&&again.priorDefeats.has('amen-2'));
   assert.equal(again.units.filter(u=>u.id==='amen-2'&&u.hp>0).length,0);
   assert.deepEqual([...again.completedTasks],stage.waves.slice(0,3).map(w=>w.id));
   place(again,stage.waves[4].site);tick(again,60,{...idleInput(),scan:true});assert.equal(again.boss.hp,golemAp);
   assert.ok(again.zones.has('card-screen-cleared'));
   assert.equal(again.units.filter(u=>u.squadron&&u.hp>0).length,0);
   assert.equal(again.callsign,'UNREGISTERED');
 }
});
test('the last read is interrupted by the golem; phase two and both debrief calls follow without needing escort kills',()=>{
 const r=runGates(launch()),calls=[];r.comms.observe=(kind,call)=>calls.push([kind,call.key,r.callsign]);
 const boss=r.boss;assert.equal(boss.hp,golemAp);assert.equal(r.callsign,'UNREGISTERED');
 assert.equal(r.scanLabel.text,'판독 중단 · 식별 정보 잠김');
 assert.equal(r.completedTasks.size,3);assert.ok(!r.events.some(e=>e.key==='t06'));
 damage(r,boss.id,Math.ceil(boss.maxHp*.56),0);tick(r,1);
 assert.equal(boss.bossPhase,2);assert.equal(r.units.filter(u=>u.waveId==='golem-wing').length,3);
 damage(r,boss.id,100,2500);assert.equal(boss.stagger,5);
 finish(r);
 assert.equal(r.completedTasks.size,4);assert.ok(r.units.some(u=>u.waveId==='golem-wing'&&u.hp>0));
 assert.equal(r.events.filter(e=>e.key==='enrage').length,1);
 assert.deepEqual(calls.filter(([,key])=>['t06','t14'].includes(key)),
   [['start','t06','UNREGISTERED'],['finish','t06','UNREGISTERED'],['start','t14','RAVEN-00'],['finish','t14','RAVEN-00']]);
});
test('resuming after a boss defeat replays the interrupted read and finishes the unsaved reveal',()=>{
 const r=runGates(launch());damage(r,'shrimp');
 const saved=checkpointRecord(r),again=edition.open({getItem:()=>null}).sortie(stage,saved);
 assert.ok(again.priorDefeats.has('shrimp'));
 assert.equal(again.callsign,'UNREGISTERED');
 assert.ok(!again.zones.has('card-read-interrupted'));
 place(again,stage.waves[3].site);tick(again);
 place(again,stage.waves[4].site);tick(again,55,{...idleInput(),scan:true});
 assert.equal(again.boss.hp,0);assert.equal(again.status,'active');
 assert.ok(again.completedTasks.has('scan-4'));
 returnFlight(again);assert.equal(again.callsign,'RAVEN-00');
});
test('live projectiles hit, front shields absorb, blade winds up and a buckler changes damage',()=>{
 const p=freshProfile();p.assembly.ls='gr-01';const r=new Battle(p,'guns');r.spawn('alarm');
 const enemy=r.units[0];Object.assign(enemy,{x:r.p.x,y:r.p.y,z:r.p.z-37});const start=enemy.hp;
 for(let n=0;n<17;n++)r.step(dt,{shoot:[true,false,false,false]});assert.ok(enemy.hp<start);assert.ok(r.racks[0].ammo<parts['tk-01'].capacity&&r.ammoCost>0);
 r.step(dt,{shoot:[false,true,false,false]});assert.equal(r.core.swings[1].phase,'windup');const z=r.p.z;
 for(let n=0;n<108;n++)r.step(dt);assert.ok(r.p.z<z-14*.7);assert.ok(r.racks[1].cool>2);
 const health=r.p.ap;r.step(dt,{shoot:[false,false,false,true]});r.hit(100,100);assert.ok(health-r.p.ap<25);
});

test('heavy load and FCS change real equipment and homing acquisition',()=>{
 const p=freshProfile();p.inventory.push('tr-03','lr-01','kv-01','att-c1');
 assert.ok(equip(p,'ra','tr-03'));
 assert.ok(equip(p,'ls','lr-01'));assert.equal(p.assembly.ls,'lr-01');
 assert.ok(frameStats(p.assembly).mass>frameStats(p.assembly).payload);
 assert.ok(equip(p,'legs','kv-01'));assert.ok(equip(p,'ls','lr-01'));
 assert.ok(frameStats(p.assembly).mass<=frameStats(p.assembly).payload);
 assert.ok(equip(p,'legs',null));assert.ok(frameStats(p.assembly).mass>frameStats(p.assembly).payload);
 assert.ok(equip(p,'fcs','att-c1'));const r=new Battle(p,'fcs');r.spawn('alarm');
 const enemy=r.units[0];Object.assign(enemy,{x:0,y:r.p.y,z:-70});
 r.step(dt,{shoot:[false,false,true,false]});assert.equal(r.shots.length,4);assert.ok(r.shots.every(s=>!s.target));
 const locked=new Battle(p,'locked');locked.spawn('alarm');
 const foe=locked.units[0];Object.assign(foe,{x:0,y:locked.p.y,z:-70,cooldown:30});
 for(let i=0;i<78;i++)locked.step(dt);
 locked.step(dt,{shoot:[false,false,true,false]});assert.ok(locked.shots.some(s=>s.target===foe.id));

});
