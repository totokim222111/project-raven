import assert from 'node:assert/strict';
import test from 'node:test';
import {driver} from '../tools/route-pilot.mjs';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit,salvoTrigger}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {center}=await import('../dist/src/engine/space.mjs');
function run(n,branch='frontier'){
  const p=freshProfile();
  if(branch==='true-agi'){
    p.loopCount=3;p.endingsUnlocked=['frontier','sovereign'];p.altBranchesCleared=['act3-doseon-trace','act4-doseon-scan'];
  }else p.altBranchesCleared=['act4-'+branch];
  const r=new ContractSortie(stages[n-1],outfit(p),null,{campaignProfile:p});
  r.step(idleInput(),0);
  return r;
}

test('15 · live fire through ContractSortie.hit keeps both factions numeric',()=>{
  const r=run(15),pilot=driver(r);
  let damage=0;
  for(let frame=0;frame<60*14;frame++){
    r.step(salvoTrigger(r,pilot.read()),1/60);r.drain();
    for(const u of [r.actor,...r.units]){
      for(const x of [u.hp,u.impact,u.x,u.y,u.z,u.vx,u.vy,u.vz])assert.ok(Number.isFinite(x??0),u.id);
      if(u.id.startsWith('jp-'))damage=Math.max(damage,u.maxHp-u.hp);
    }
  }
  assert.ok(damage>0,'play input must actually connect with the patrol');
  const hp=r.actor.hp;
  r.hit(r.actor,100,20,'enemy',center(r.actor),1,'pulse',{x:0,y:5,z:1});
  assert.ok(Number.isFinite(r.actor.hp)&&r.actor.hp<hp);
});

test('19 · a cable is threatened before release, closing in interrupts, pulse travels before damage',()=>{
  const r=run(19),s=r.route;
  const guard=s.steps.find(x=>x.kind==='guard');
  s.step=guard;s.index=s.steps.indexOf(guard);guard.start(r,s);
  const relay=r.units.find(u=>u.type==='relay');
  const u={id:'cut-2-0',type:'drone',x:relay.x,y:11,z:relay.z+14,center:1,hp:500,stagger:0,recoil:0};
  const steer=()=>s.plan.pilot(r,u,1/60);
  const hp=relay.hp;
  Object.assign(r.actor,{x:0,z:102});r.time=1;steer();
  assert.ok(u.cutLock>r.time);
  r.time=1.6;Object.assign(r.actor,{x:u.x,z:u.z+4});steer();
  assert.equal(u.cutLock,null);
  r.time=2.1;Object.assign(r.actor,{x:0,z:102});steer();
  r.time=3.1;steer();
  assert.equal(relay.hp,hp);
  assert.ok(r.projectiles.some(p=>p.ownerId===u.id&&p.owner==='enemy'));
  for(let i=0;i<45;i++)r.flyShots(1/60);
  assert.ok(relay.hp<hp);
  const damaged=relay.hp,pilotHp=r.actor.hp;
  r.time=6;steer();r.time=7;steer();
  const q=r.projectiles.find(p=>p.guardTarget===relay.id);
  assert.ok(q);
  Object.assign(r.actor,{x:q.x,y:(q.y+center(relay).y)/2-r.actor.center,z:(q.z+relay.z)/2});
  for(let i=0;i<45;i++)r.flyShots(1/60);
  assert.ok(r.actor.hp<pilotHp,'intercepting the pulse costs AP');
  assert.equal(relay.hp,damaged,'intercepted shot cannot also hit the relay');
});

test('25 · the live inspector changes every nine seconds, losing its partner leaves it exposed',()=>{
  const r=run(25),s=r.route,st=s.steps.find(x=>x.units?.some(u=>u.type==='inspector'));
  const units=[1,2].map(id=>({id,type:'inspector',hp:900}));
  r.units.push(...units);s.step=st;
  const d=i=>s.plan.damage(r,units[i],100,{by:'player'});
  s.elapsed=1;assert.ok(d(0)>d(1));s.elapsed=10;assert.ok(d(0)<d(1));
  units[1].hp=0;assert.ok(d(0)>100);
  assert.equal(s.plan.damage(r,r.actor,100,{by:'enemy'}),100);
});

test('25 · approaching a transmitter breaks interference without modifying incoming damage',()=>{
  const r=run(25,'sovereign'),s=r.route;s.step=s.steps.find(x=>x.units?.some(u=>u.type==='emitter'));
  const target={type:'emitter',x:0,z:0,hp:1};
  const damage=()=>s.plan.damage(r,target,100,{by:'player'});
  r.actor.z=62;const far=damage();r.actor.z=10;
  assert.ok(damage()>far*5);assert.equal(s.plan.damage(r,r.actor,100,{by:'enemy'}),100);
});

test('25 · the observer commits to an old point and exposes itself after a course change',()=>{
  const r=run(25,'true-agi'),s=r.route;s.step=s.steps.find(x=>x.units?.some(u=>u.type==='observer'));
  const u={type:'observer',hp:300,x:0,z:-10,y:12,center:2};r.units.push(u);
  Object.assign(r.actor,{x:0,z:8,y:12});r.time=1;s.step.update(r,s);
  assert.ok(s.forecast);const start=s.forecast.x,hp=r.actor.hp;
  r.actor.x=26;r.time=2;s.step.update(r,s);assert.equal(s.forecast.x,start);
  r.time=2.4;s.step.update(r,s);assert.equal(hp,r.actor.hp);
  assert.ok(s.outlierUntil>r.time);assert.equal(s.forecast,null);
});
