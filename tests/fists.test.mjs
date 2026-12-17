import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {mountReadout,resupplyMount}=await import('../dist/src/engine/armament.mjs');
const {cooldownFraction}=await import('../dist/src/ui/cockpit-glass.mjs');

function pilot(la='tk-01'){
  const p=freshProfile();p.assembly.la=la;
  const r=new ContractSortie(stages[0],outfit(p),null,{campaignProfile:p});
  r.step(idleInput(),0);r.events.length=0;
  const tick=(n,...buttons)=>{
    for(let k=0;k<n;k++){
      const i=idleInput();for(const b of buttons)i.fire[b]=true;
      r.step(i,1/60);
    }
  };
  const dry=(...slots)=>{for(const slot of slots)Object.assign(r.mounts[slot],{mode:'empty',remaining:0,loaded:0,cool:0});};
  const read=slot=>mountReadout(r.frame.weapons[slot],r.mounts[slot],r);
  return {r,tick,dry,read};
}

test('reserves and unlimited melee prevent fist fallback, a vacant arm joins a dry arm',()=>{
  const {r,tick,dry,read}=pilot();dry(0);
  Object.assign(r.mounts[1],{mode:'reload',loaded:0,remaining:6,cool:.9,duration:.9});
  tick(2,0,1);assert.equal(r.emptyHands,false);assert.equal(read(0).status,'소진');
  assert.equal(read(1).status,'재장전');assert.ok(!r.swings.some(Boolean));
  const blade=pilot('jb-01');blade.dry(0);blade.tick(1,1);
  assert.equal(blade.r.emptyHands,false);assert.equal(blade.r.swings[1].action,'blade');
  const solo=pilot(null);solo.dry(0);solo.tick(1,1);assert.ok(solo.r.swings[1].bare);
});

test('last held trigger must be released before stepping in, resupply restores both displays',()=>{
  const {r,tick,dry,read}=pilot();dry(1);
  Object.assign(r.mounts[0],{remaining:1,loaded:1});
  tick(44,0);assert.ok(r.emptyHands);assert.ok(r.actor.bareHands);
  assert.equal(read(0).ammo,'주먹');assert.equal(read(1).ammo,'주먹');assert.ok(!read(2).bare);
  assert.equal(r.events.filter(e=>e.type==='meleeStart').length,0);
  tick(1);tick(1,0);assert.ok(r.swings[0].bare);assert.ok(cooldownFraction(r,1)>.8);
  const before=r.shots[0],ammo=r.stats.ammunition;
  resupplyMount(r.frame.weapons[0],r.mounts[0],10);tick(44);
  assert.ok(!r.emptyHands&&!r.actor.bareHands);assert.equal(read(1).status,'소진');
  assert.equal(r.mounts[0].remaining,10);assert.equal(r.shots[0],before);assert.equal(r.stats.ammunition,ammo);
  tick(180);tick(1,0);assert.equal(r.mounts[0].remaining,9);
});

test('both triggers alternate one chassis stroke, shoulder remains usable, no hand ammo cost',()=>{
  const {r,tick,dry}=pilot();dry(0,1);
  const a=r.actor,origin={x:a.x,z:a.z},fitted=r.frame.weapons.slice();
  tick(78,0,1);
  const punches=r.events.filter(e=>e.type==='meleeStart');
  assert.deepEqual(punches.map(e=>e.slot),[0,1,0]);
  assert.ok(Math.hypot(a.x-origin.x,a.z-origin.z)>2);
  assert.deepEqual(r.frame.weapons,fitted);assert.deepEqual(r.shots.slice(0,2),[0,0]);
  assert.ok(!r.stats.ammunition);assert.equal(r.mounts[0].remaining,0);
  tick(44);const stock=r.mounts[2].remaining;
  r.view.yaw=a.yaw=0;r.view.pitch=0;
  r.spawnFlight({id:'contact',units:[{id:'escort',type:'courier',x:a.x,z:a.z-45,altitude:a.y}]});
  tick(15);assert.equal(r.target?.id,'escort');
  tick(1,2);tick(8);assert.ok(r.mounts[2].remaining<stock);
});

const {advanceSwings}=await import('../dist/src/engine/melee-sweep.mjs');
test('charge controls bypass aiming only when genuinely out of rounds',()=>{
  const {r,tick,dry,read}=pilot('pl-01');dry(0);
  const m=r.mounts[1];
  Object.assign(m,{remaining:1,loaded:1,cool:.25,mode:'vent',duration:.25});
  tick(5,1);assert.equal(r.emptyHands,false);assert.equal(read(1).status,'과열');
  tick(18);tick(49,1);assert.ok(m.charge>=.7);assert.ok(!r.swings[1]);
  tick(45);assert.equal(m.remaining,0);
  tick(1);assert.ok(r.emptyHands);tick(1,1);assert.ok(r.swings[1].bare);
  assert.equal(m.charge,0);assert.ok(!m.charged);
});

test('nearby target takes a single impact, no long blade reach or repeat damage',()=>{
  const {r,dry}=pilot();dry(0,1);
  const a=r.actor;r.view.yaw=a.yaw=0;r.view.pitch=0;
  r.spawnFlight({id:'targets',units:[5,16].map(d=>({id:'t'+d,type:'courier',x:a.x+1,z:a.z-d,altitude:a.y}))});
  const bodies=r.units.slice(-2);
  for(const u of bodies){u.hp=5000;u.y=a.y+a.center-u.center;}
  assert.ok(r.useWeapon(0));assert.equal(r.useWeapon(1),false);
  for(let i=0;i<45;i++)advanceSwings(r,1/60);
  assert.equal(bodies[0].hp,5000-245);assert.equal(bodies[1].hp,5000);
  assert.equal(r.events.filter(e=>e.type==='hit'&&e.id==='t5').length,1);
  assert.ok(!r.swings[0]);assert.ok(r.useWeapon(1));a.stagger=.4;advanceSwings(r,.1);
  assert.equal(r.swings[1],null);assert.equal(r.useWeapon(0),false);
});

