// S10-A · giant boss part-destruction system (C-4) on C-01: anchors, damage routing, breaks, P-11 phases, storm, lock-on.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stage10,plazaMarks} from '../dist/src/raven/stage10.mjs';
import {c01Giant,c01Id,raid} from '../dist/src/raven/plaza-combat.mjs';
import {anchorWorld,defineGiant,giantDamage} from '../dist/src/raven/giant-parts.mjs';
import {point} from '../dist/src/raven/plaza-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {bearing,center} from '../dist/src/engine/space.mjs';

const dt=1/60;
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const manifest=JSON.parse(readFileSync(new URL('../assets/bosses/c01-manifest.json',import.meta.url),'utf8'));
const unit=(r,id)=>r.units.find(u=>u.id===id);
function raidRun(assembly=kits.encounters['plaza-c01-supply']){
  const p=freshProfile();Object.assign(p.assembly,assembly);
  const r=new ContractSortie(stage10,outfit(p));
  for(const z of ['plaza-b-approach','plaza-b','plaza-a-clear','plaza-b-open','plaza-allies'])r.zones.add(z);
  for(const id of [...plazaMarks.aIds,...plazaMarks.bIds])r.priorDefeats.add(id);
  for(const u of r.units)if(plazaMarks.aIds.includes(u.id)||u.emplacement)u.hp=0;
  r.waves.add('plaza-b');
  r.stage.mission.init(r,{anchor:{id:'plaza-c01-supply'}});r.plaza.radioDone=4;
  Object.assign(r.actor,{...point(1100,0),y:20});
  const events=[];const emit=r.emit.bind(r);r.emit=(type,data={})=>{events.push({type,...data,time:r.time});emit(type,data);};
  for(let i=0;i<60*5;i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;}
  return {r,events,u:unit(r,c01Id)};
}
const steady=(r,s)=>{for(let i=0;i<60*s;i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.4)r.actor.hp=r.actor.maxHp;}};
const shoot=(r,v,amount)=>r.hit(v,amount,0,'player',center(v),1,'beam',center(r.actor),null);

test('C-01 joints sit on the model knees (manifest tibia pivots x 1.3) and ride the body yaw and crouch',()=>{
  for(const p of c01Giant.parts.filter(q=>q.kind==='joint'))
    assert.deepEqual(p.at.map(n=>Math.round(n*10)/10),manifest.legs[p.leg].tibia.pivotInRootMetres.map(n=>Math.round(n*10)/10),p.id);
  assert.equal(c01Giant.scale,1.3);
  const {r,u}=raidRun();
  for(const yaw of [0,1.2,Math.PI]){
    u.yaw=yaw;u.crouch=0;r.step(idleInput(),dt);u.yaw=yaw;r.stage.mission.update(r,0);
    for(const p of c01Giant.parts){
      const v=unit(r,p.id),want=anchorWorld(c01Giant,u,p.at,u.crouch*(p.kind==='core'?1:.45));
      assert.ok(Math.hypot(v.x-want.x,v.z-want.z)<.05&&Math.abs(v.y+v.center-want.y)<.05,p.id+' '+yaw);
    }
  }
  // Facing the pilot, the left legs (+X model) are on the boss's left.
  const l1=unit(r,'raid-c01-joint-l1');u.yaw=bearing(u,r.actor);r.stage.mission.update(r,0);
  const right={x:Math.cos(u.yaw),z:Math.sin(u.yaw)};
  assert.ok((l1.x-u.x)*right.x+(l1.z-u.z)*right.z<0,'L1 on the left');
});

test('damage routing: armoured joints x0.6, marked x1.3, part AP comes off the body, core shut then x2.5',()=>{
  const {r,u}=raidRun();
  const j=unit(r,'raid-c01-joint-r1'),core=unit(r,'raid-c01-core');
  j.markedUntil=0;
  let hp=u.hp,jhp=j.hp;shoot(r,j,1000);
  const lost=jhp-j.hp;
  assert.ok(Math.abs(lost-1000*.6*(r.stage.enemies.spider?1:1)*armor(r,u))<=1.01,'armoured joint '+lost);
  assert.equal(hp-u.hp,lost,'the body takes the part loss');
  j.markedUntil=r.time+10;jhp=j.hp;hp=u.hp;shoot(r,j,1000);
  assert.ok(Math.abs(jhp-j.hp-1000*1.3*armor(r,u))<=1.01,'marked joint');
  assert.equal(hp-u.hp,jhp-j.hp);
  // Core: shut (untargetable, no damage) until the hatch opens.
  assert.equal(core.untargetable,true);
  hp=u.hp;shoot(r,core,1000);assert.equal(u.hp,hp,'shut core takes nothing');
  u.hatchOpen=true;r.stage.mission.update(r,0);assert.equal(core.untargetable,false);
  hp=u.hp;shoot(r,core,1000);
  assert.ok(Math.abs(hp-u.hp-1000*2.5*armor(r,u))<=2,'core x2.5 '+(hp-u.hp));
  assert.ok(core.hp>0&&core.hp===u.hp+1,'the core mirrors the body AP and is never destroyed itself');
  // The body itself is plated (x0.35) and its own boss armour still applies.
  assert.equal(giantDamage(r,c01Giant,u,1000,{by:'player'}),350);
});
function armor(r,u){return 1;} // beam hits in these tests carry no weapon part: no attribute multiplier.

test('a broken joint staggers the body; P-11 phase 2 comes from two joints or AP 65%, whichever is first',()=>{
  {
    const {r,u,events}=raidRun();
    const j=unit(r,'raid-c01-joint-l2');
    shoot(r,j,j.maxHp*5);
    assert.ok(j.hp===0&&u.stagger>=raid.breakStagger-1e-6,'break stagger');
    assert.ok(events.some(e=>e.type==='raidJointBroken'&&e.id===j.id));
    assert.equal(u.raidPhase,1,'one joint is not enough');
    shoot(r,unit(r,'raid-c01-joint-r2'),j.maxHp*5);r.step(idleInput(),dt);
    assert.ok(u.hp>u.maxHp*.65,'AP still above 65%');
    assert.equal(u.raidPhase,2);assert.equal(r.plaza.phase2Cause,'joints');
    steady(r,raid.crouchSeconds+.2);
    assert.ok(u.hatchOpen&&u.crouch>12,'crouch then the hatch');
    assert.ok(r.units.filter(v=>v.id.startsWith('plaza-drop-')).length===8,'eight drones dropped');
  }
  {
    const {r,u}=raidRun();
    u.hp=Math.floor(u.maxHp*.649);r.step(idleInput(),dt);
    assert.equal(u.raidPhase,2);assert.equal(r.plaza.phase2Cause,'ap');
    assert.equal(c01Giant.parts.filter(p=>p.kind==='joint'&&unit(r,p.id).hp<=0).length,0);
    u.hp=Math.floor(u.maxHp*.299);r.step(idleInput(),dt);
    assert.equal(u.raidPhase,3);
  }
});

test('phase 3 storm: an 8 s charge the core ACS can break (Gem helps); unbroken it hits for 2,800 and burns the town',()=>{
  {
    const {r,u,events}=raidRun();
    u.hatchOpen=true;u.hp=Math.floor(u.maxHp*.29);steady(r,1.6);
    const storm=u.raidStorm;assert.ok(storm&&storm.at-storm.start===raid.storm.charge,'charge 8 s');
    const core=unit(r,'raid-c01-core');
    for(let i=0;i<8&&u.raidStorm;i++){shoot(r,core,raid.storm.share*u.maxHp/2.5/4);r.step(idleInput(),dt);}
    assert.ok(!u.raidStorm&&u.stagger>0,'broken: stagger');
    assert.ok(events.some(e=>e.type==='raidStorm'&&e.broken===true));
  }
  {
    const {r,u,events}=raidRun();
    u.hatchOpen=true;u.hp=Math.floor(u.maxHp*.29);
    // Gem withdrawn: no orbital laser share.
    const gem=unit(r,'plaza-gem');gem.departing=r.time;
    steady(r,1.6);
    const town=r.plaza.town,hurt=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='hurt')hurt.push(d.damage);emit(t,d);};
    r.actor.hp=r.actor.maxHp;
    for(let i=0;i<60*(raid.storm.charge+.2);i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.8)r.actor.hp=r.actor.maxHp;}
    assert.ok(events.some(e=>e.type==='raidStorm'&&e.broken===false),'storm released');
    assert.ok(r.plaza.town<=town-raid.storm.town+1e-6,'town burns');
    assert.ok(hurt.some(d=>d>=raid.storm.damage*.6),'storm hits the pilot '+JSON.stringify(hurt.slice(-4)));
  }
});

test('lock-on picks the part nearest the reticle (hard lock goes to the closest part)',()=>{
  for(const id of ['raid-c01-joint-l1','raid-c01-joint-r1']){
    const {r,u}=raidRun();
    u.yaw=bearing(u,{x:0,z:point(1150).z});r.stage.mission.update(r,0);
    // Out to the joint's own side (60 m), level with it: the other joints sit well off the reticle.
    const v=unit(r,id),dx=v.x-u.x,dz=v.z-u.z,d=Math.hypot(dx,dz);
    Object.assign(r.actor,{x:v.x+dx/d*60,z:v.z+dz/d*60,y:v.y+v.center-r.actor.center});
    const aim=()=>{r.view.yaw=bearing(r.actor,v);r.view.pitch=0;};
    for(let i=0;i<40;i++){aim();r.step(idleInput(),dt);}
    assert.equal(r.target?.id,id,'soft lock on '+id);
    aim();r.step({...idleInput(),lock:true},dt);
    for(let i=0;i<10;i++)r.step(idleInput(),dt);
    assert.ok(r.hard,'hard lock');assert.equal(r.target?.id,id,'hard lock on '+id);
  }
});

test('the giant definition is data: another giant reuses the same functions; bad data is refused',()=>{
  const spec=defineGiant({boss:'test-giant',scale:2,bodyArmor:.5,joint:{armor:.5,marked:1.5},exposed:()=>true,
    parts:[{id:'g-a',kind:'joint',at:[1,2,3],hp:100,radius:2},{id:'g-core',kind:'core',at:[0,4,0],multiplier:3,radius:2}],
    phases:[{ap:.5,parts:{kind:'joint',broken:1}}]});
  const body={x:10,y:0,z:20,yaw:Math.PI};
  assert.deepEqual(Object.values(anchorWorld(spec,body,[1,2,3])).map(n=>Math.round(n*1000)/1000),[12,4,26]);
  assert.throws(()=>defineGiant({...spec,parts:[{id:'x',kind:'joint',at:[0,0,0]}]}),/hp/);
  assert.throws(()=>defineGiant({...spec,parts:[...spec.parts,spec.parts[0]]}),/unique/);
});
