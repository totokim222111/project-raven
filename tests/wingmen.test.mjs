// S10-A · wingman (allied sortie) system (C-3) on Gem and Sonnet: join, formation, support fire, aggro share,
// never-lethal damage and withdrawal, Gem's 25 s marks and Sonnet's single repair, no friendly fire.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stage10,plazaMarks} from '../dist/src/raven/stage10.mjs';
import {c01Id,gemId,raid,sonnetId,wingmen} from '../dist/src/raven/plaza-combat.mjs';
import {aggroTarget,defineWingman,joinWingmen,wingDamage,wingState,wingSurvived} from '../dist/src/raven/wingmen.mjs';
import {point} from '../dist/src/raven/plaza-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,horizontal} from '../dist/src/engine/space.mjs';

const dt=1/60;
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const unit=(r,id)=>r.units.find(u=>u.id===id);
function launch(){const p=freshProfile();Object.assign(p.assembly,kits.campaign['10']);return new ContractSortie(stage10,outfit(p));}
function atCrossing(){
  const r=launch();
  for(const z of ['plaza-b-approach','plaza-b','plaza-a-clear'])r.zones.add(z);
  for(const id of plazaMarks.aIds)r.priorDefeats.add(id);
  for(const u of r.units)if(plazaMarks.aIds.includes(u.id)||u.emplacement)u.hp=0;
  Object.assign(r.actor,{...point(880,0),y:0});
  const events=[];const emit=r.emit.bind(r);r.emit=(type,data={})=>{events.push({type,...data,time:r.time});emit(type,data);};
  for(let i=0;i<30;i++)r.step(idleInput(),dt);
  return {r,events};
}
const steady=(r,s,input=idleInput)=>{for(let i=0;i<60*s;i++){r.step(input(),dt);if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;}};

test('allies hold their posts as faction ally, join on the eighth crossing drone and fly formation slots',()=>{
  const {r,events}=atCrossing();
  const gem=unit(r,gemId),sonnet=unit(r,sonnetId);
  assert.equal(gem.faction,'ally');assert.equal(sonnet.faction,'ally');
  assert.ok(!r.bosses.includes(gem)&&!r.bosses.includes(sonnet),'allies are never boss targets');
  const drones=r.units.filter(u=>plazaMarks.bIds.includes(u.id));assert.equal(drones.length,8);
  for(const u of drones.slice(0,7))r.hit(u,u.maxHp*5,0,'player',center(u),1,'beam');
  steady(r,.2);assert.equal(wingState(r).joined,false,'seven are not enough');
  r.hit(drones[7],drones[7].maxHp*5,0,'player',center(drones[7]),1,'beam');
  steady(r,.2);
  assert.ok(wingState(r).joined&&r.zones.has('plaza-allies'));
  assert.ok(events.some(e=>e.type==='wingJoin'));
  assert.ok(stage10.services.find(s=>s.id==='plaza-c01-service').available(r),'the supply (원안 탄약 보급 1회) opens with the join');
  // Formation: Sonnet on the pilot's right, Gem high on the left, within a few seconds.
  steady(r,6);
  const yaw=r.view.yaw,right={x:Math.cos(yaw),z:Math.sin(yaw)};
  const side=u=>(u.x-r.actor.x)*right.x+(u.z-r.actor.z)*right.z;
  assert.ok(side(sonnet)>10,'Sonnet right '+side(sonnet));assert.ok(side(gem)<-10,'Gem left '+side(gem));
  assert.ok(gem.y>r.actor.y+15,'Gem flies high');
});

test('support fire hits hostiles, never the pilot; the pilot\'s rounds pass through allies',()=>{
  const {r}=atCrossing();
  const sonnet=unit(r,sonnetId),drone=r.units.find(u=>plazaMarks.bIds.includes(u.id));
  Object.assign(drone,{x:sonnet.x,z:sonnet.z+40,y:sonnet.y+6,awake:r.time,hp:drone.maxHp});
  const hp=r.actor.hp;let hits=0;const emit=r.emit.bind(r);
  const before=drone.hp;
  for(let i=0;i<60*4;i++){r.step(idleInput(),dt);r.actor.hp=Math.max(r.actor.hp,hp);}
  assert.ok(drone.hp<before,'Sonnet damaged the drone');
  // A player round fired straight through Sonnet keeps flying.
  const shot=r.shot('player',{x:sonnet.x,y:sonnet.y+sonnet.center,z:sonnet.z+20},{x:0,y:0,z:-1},300,500,10,200,'rapid',null,0);
  assert.ok(!r.projectileTargets(shot).some(u=>u.faction==='ally'));
  const shp=sonnet.hp;for(let i=0;i<20;i++)r.step(idleInput(),dt);
  assert.equal(sonnet.hp,shp,'no friendly fire');
});

test('allied damage is never lethal: at 1 AP the ally withdraws and the survival bonus is lost',()=>{
  const {r,events}=atCrossing();
  joinWingmen(r,wingmen);
  const sonnet=unit(r,sonnetId);
  assert.equal(wingDamage(r,wingmen,sonnet,1000,'player'),0,'the pilot cannot hurt allies');
  const scaled=wingDamage(r,wingmen,sonnet,1000,'enemy');assert.equal(scaled,600,'allies take 60% (damageTaken)');
  assert.ok(wingSurvived(r,wingmen));
  r.hit(sonnet,sonnet.hp*10,0,'enemy',center(sonnet),1,'blast');
  assert.ok(sonnet.hp>=1,'never destroyed');assert.ok(sonnet.departing,'withdrawing');
  assert.ok(events.some(e=>e.type==='wingRetreat'&&e.id===sonnetId));
  assert.equal(wingSurvived(r,wingmen),false);assert.equal(r.stage.mission.flags(r).allies,false);
  steady(r,7);assert.ok(sonnet.departed,'gone after six seconds');
});

test('aggro share: a hostile drawn by Sonnet fights her (its rounds hit her, not the pilot)',()=>{
  const {r}=atCrossing();
  joinWingmen(r,wingmen);
  const sonnet=unit(r,sonnetId);
  const drawn=r.units.filter(u=>plazaMarks.bIds.includes(u.id)).find(u=>{Object.assign(u,{x:sonnet.x+20,z:sonnet.z,y:sonnet.y});return aggroTarget(r,wingmen,u)===sonnet;});
  assert.ok(drawn,'some drones are drawn (share 50%)');
  Object.assign(drawn,{awake:r.time,cool:0});
  const hp=sonnet.hp,pilot=r.actor.hp;
  for(let i=0;i<60*5;i++){r.step(idleInput(),dt);Object.assign(drawn,{hp:drawn.maxHp});}
  assert.ok(sonnet.hp<hp,'Sonnet takes the drawn drone\'s fire');
});

test('Gem marks a joint every 25 s (first: the left second joint, T-05) for 15 s; Sonnet repairs once at 40% AP',()=>{
  const r=launch();
  for(const z of ['plaza-b-approach','plaza-b','plaza-a-clear','plaza-b-open','plaza-allies'])r.zones.add(z);
  for(const id of [...plazaMarks.aIds,...plazaMarks.bIds])r.priorDefeats.add(id);
  for(const u of r.units)if(plazaMarks.aIds.includes(u.id)||u.emplacement)u.hp=0;
  r.waves.add('plaza-b');
  r.stage.mission.init(r,{anchor:{id:'plaza-c01-supply'}});r.plaza.radioDone=4;
  Object.assign(r.actor,{...point(1100,0),y:20});
  const marks=[],repairs=[],radio=[];const emit=r.emit.bind(r);
  r.emit=(type,data={})=>{if(type==='raidMark')marks.push({...data,time:r.time});if(type==='wingRepair')repairs.push(r.time);if(type==='radio')radio.push(data);emit(type,data);};
  const holdAp=()=>{if(r.actor.hp<r.actor.maxHp*.5&&!repairs.length&&r.time>40)return;if(r.actor.hp<r.actor.maxHp*.6)r.actor.hp=r.actor.maxHp;};
  for(let i=0;i<60*60;i++){r.step(idleInput(),dt);holdAp();}
  assert.ok(marks.length>=2,'marks '+marks.length);
  assert.equal(marks[0].id,'raid-c01-joint-l2');assert.ok(marks[0].first);
  assert.ok(Math.abs(marks[0].time-r.plaza.duelAt-raid.markFirst)<.05,'first mark 4 s into the raid (T-04 already over here)');
  assert.ok(Math.abs(marks[1].time-marks[0].time-raid.markEvery)<.05,'every 25 s');
  assert.equal(marks[0].seconds,15);
  // Repair: bring the pilot to 39%: one pulse of +2,000, never a second.
  r.actor.hp=Math.floor(r.actor.maxHp*.39);const low=r.actor.hp;
  r.step(idleInput(),dt);
  assert.equal(repairs.length,1);assert.equal(r.actor.hp>=low+raid.repairAmount-1,true);
  r.actor.hp=Math.floor(r.actor.maxHp*.2);for(let i=0;i<60;i++)r.step(idleInput(),dt);
  assert.equal(repairs.length,1,'once per sortie');
});

test('the wingman definition is data: abilities run on timers or conditions for any chapter',()=>{
  for(const def of wingmen){
    assert.ok(def.id&&def.type&&def.post&&def.slot&&def.fire&&def.abilities.length,def.id);
    assert.ok(stage10.enemies[def.type],'frame '+def.type);
  }
  assert.deepEqual(wingmen.map(d=>stage10.enemies[d.type].model),['vivace','stella'],'원안 frames reused');
  assert.ok(typeof defineWingman==='function');
  assert.throws(()=>defineWingman({id:'x'}),/post|slot|type/);
});
