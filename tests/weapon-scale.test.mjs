import test from 'node:test';
import assert from 'node:assert/strict';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {catalog,weaponSpecRows,weaponBlastRadiusMeters} from '../dist/src/raven/parts.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {aimCorrection,fcsDistanceBand,restoreMount} from '../dist/src/engine/armament.mjs';
import {displayMeters,displaySpeedKmh,worldMeters,worldSpeedMps,distance} from '../dist/src/engine/space.mjs';
import {ravenEnemyVolleyReach} from '../dist/src/engine/enemy-flight.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';

const dt=1/60;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,[a,b]);
function fixture(assembly={}){
  const profile=freshProfile();Object.assign(profile.assembly,assembly);
  const stage=turretTestStage([]),run=new ContractSortie(stage,outfit(profile));
  Object.assign(run.actor,{x:0,y:30,z:0});
  Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  const contact=(id,x,z)=>{
    const u={id,spec:{name:id},x,y:run.actor.y+run.frame.sightHeight-1,z,center:1,hp:1000,radius:1,
      travelVelocity:{x:0,y:0,z:0}};
    run.units.push(u);return u;
  };
  const lock=(n,input=idleInput())=>{for(let i=0;i<n;i++)run.updateLock(i?idleInput():input,dt);};
  return {run,contact,lock};
}

test('distance and speed conversion are reversible; FCS curves use displayed metres',()=>{
  close(displayMeters(worldMeters(350)),350);
  close(displaySpeedKmh(21.70),234.36);
  close(worldSpeedMps(displaySpeedKmh(43.40)),43.40);
  assert.deepEqual([119,120,259,260,350].map(n=>fcsDistanceBand(worldMeters(n))),['near','mid','mid','far','far']);
  const aim={near:82,mid:64,far:52};
  close(aimCorrection(aim,worldMeters(120)),73);
  close(aimCorrection(aim,worldMeters(260)),58);
});

test('soft and hard acquisition stop at 350 m, with a 365 m release limit for ready contacts',()=>{
  for(const hard of [false,true]){
    const {run,contact,lock}=fixture();
    const t=contact('test',0,-worldMeters(350.01));
    lock(45,{...idleInput(),lock:hard,lookX:.001});
    assert.equal(run.target,null);
    t.z=-worldMeters(350);
    lock(45,{...idleInput(),lookX:-.001});
    assert.equal(run.target,t);assert.equal(run.fireControl.phase,'ready');
    t.z=-worldMeters(365);
    lock(2);assert.equal(run.target,t);assert.equal(run.fireControl.phase,'ready');
    t.z=-worldMeters(365.01);
    lock(1);assert.equal(run.target,null);
  }
  const {run,contact,lock}=fixture();
  const t=contact('outside',0,-worldMeters(349));
  lock(45);
  t.z=-worldMeters(355);
  lock(1,{...idleInput(),lock:true});
  assert.equal(run.target,null,'a newly requested hard lock must pass the acquisition limit');
});

test('basic and twin mounts launch rounds independently at data intervals with frozen target assignments',()=>{
  const {run,contact,lock}=fixture({rs:'api-8',ls:'api-4'});
  const primary=contact('primary',0,-90),left=contact('left',-12,-91),right=contact('right',18,-90);
  lock(60);
  assert.equal(run.target,primary);
  const shots=[];
  const shot=run.shot.bind(run);
  run.shot=(...args)=>{const p=shot(...args);shots.push({p,at:run.time});return p;};
  const w=run.frame.weapons[2],s=run.frame.weapons[3],stock=run.mounts.map(m=>m.remaining);
  run.releaseRound(2);run.releaseRound(3);
  assert.equal(shots.length,2);
  assert.equal(run.mounts[2].remaining,stock[2]-w.projectiles);
  assert.equal(run.mounts[3].remaining,stock[3]-s.projectiles);
  assert.equal(run.stats.ammunition,w.projectiles*w.part.fee+s.projectiles*s.part.fee);
  run.clearTarget();
  for(let frame=1;frame<54;frame++){run.time=frame*dt;run.advanceMissileSalvos();}
  assert.equal(shots.length,w.projectiles+s.projectiles);
  for(const [slot,weapon,targets] of [[2,w,[primary,left,right]],[3,s,[primary]]]){
    const launches=shots.filter(row=>row.p.slot===slot);
    assert.equal(launches.length,weapon.projectiles);
    for(const [i,{p,at}] of launches.entries()){
      const nominal=weapon.launchInterval*i;
      assert.ok(at>=nominal-1e-8&&at<nominal+dt+1e-8,[slot,i,at,nominal]);
      assert.equal(p.target,targets[i%targets.length].id);
    }
  }
});

// WEAPON-CLASS (user decision 2026-12-07): an unlocked guided weapon no longer fires (it used to fly along the sight).
test('an unlocked missile does not fire or spend, and a seeker coasts beyond its launch radius',()=>{
  const {run,contact}=fixture({rs:'plm-03'}),w=run.frame.weapons[2];
  const target=contact('target',12,-90),stock=run.mounts[2].remaining;
  assert.equal(run.releaseRound(2),null);
  assert.equal(run.projectiles.length,0);assert.equal(run.mounts[2].remaining,stock);assert.equal(run.stats.ammunition??0,0);
  target.x=18;target.z=-900;
  const origin={x:0,y:100,z:0};
  const p=run.shot('player',origin,{x:0,y:0,z:-1},w.velocity,w.damage,w.impact,w.range,w.action,target.id,2,0,w);
  while(p.target&&p.life>0)run.flyShots(dt);
  assert.ok(distance(p,origin)>=w.trackingRange);
  assert.ok(p.life>0);
  assert.equal(p.target,null);
  const v=[p.vx,p.vy,p.vz];
  target.x=-800;run.flyShots(dt);
  assert.deepEqual([p.vx,p.vy,p.vz],v);
  run.flyShots(p.life+dt);
  assert.equal(run.projectiles.length,0);
  assert.ok(!run.events.some(e=>e.type==='blast'));
});

test('manual hits remain possible beyond lock range; effective range starts damage and impact falloff',()=>{
  const {run,contact,lock}=fixture({rs:'lr-01'});
  const t=contact('manual',1.2,-worldMeters(385));
  lock(45);
  assert.equal(run.target,null);
  const hits=[];
  run.hit=(_u,damage,impact)=>hits.push({damage,impact});
  const w=run.frame.weapons[2];
  run.releaseRound(2);
  assert.equal(hits.length,1);
  assert.ok(hits[0].damage<w.damage&&hits[0].impact<w.impact);
  run.mounts[2].cool=0;t.z=-worldMeters(250);run.releaseRound(2);
  close(hits[1].damage,w.damage);close(hits[1].impact,w.impact);
  run.mounts[2].cool=0;t.z=-worldMeters(470);run.releaseRound(2);
  assert.equal(hits.length,2);
});

test('requested weapons double prior stock with unchanged round cost and keep a saved magazine',()=>{
  const previous={'cot-01':72,'sg-03':95,'tr-03':48,'bz-05':57,'gl-01':48,'grn-02':36,'grn-04':24,
    'pl-01':168,'pl-03':144,'ln-01':276,'rl-04':230,'nd-01':36,'rf-05':40,
    'api-4':120,'api-6':144,'api-8':160,'plm-03':108,'msl-10':140,'api-12':180};
  for(const [id,before] of Object.entries(previous))assert.equal(catalog[id].capacity,before*2,id);
  assert.equal(catalog['tk-01'].capacity,692);
  const {run}=fixture({ra:'rl-04',rs:'api-4'});
  const w=run.frame.weapons[0];
  const saved={stockCapacity:230,remaining:90,loaded:4,mode:'ready',cool:0};
  const restored=restoreMount(w,saved);
  assert.equal(restored.remaining,320);assert.equal(restored.loaded,4);
  assert.equal(restoreMount(w,restored).remaining,320);
});

test('spec rows expose the live numbers and units; the enemy direct ceiling excludes specialists',()=>{
  const p=catalog['plm-03'],rows=Object.fromEntries(weaponSpecRows(p).map(row=>[row.key,row]));
  assert.equal(rows.capacity.value,216);assert.equal(rows.salvo.text,'3발');
  assert.equal(rows.launchInterval.text,'0.12초');assert.equal(rows.trackingRange.text,'340m');
  assert.equal(rows.maxTurnAngle.text,'62°');
  assert.equal(rows.lockTime.text,'1초');assert.equal(rows.maxLocks.text,'1기'); // WEAPON-CLASS: 3 rounds charge in the 1 s floor
  assert.equal(rows.blastRadius.value,45);assert.equal(weaponBlastRadiusMeters(p),45);
  assert.equal(rows.effectiveRange.text,'325m');assert.equal(rows.maxRange.text,'485m');
  for(const [type,spec,volley,displayed] of [
    ['spam',{}, {reach:200},315],['llama',{}, {reach:200,pellets:5},205],
    ['watch',{}, {reach:200,ray:true},325],['turret',{}, {reach:200},600],
    ['boss',{boss:true},{reach:200},600],
  ])close(displayMeters(ravenEnemyVolleyReach({type,spec},volley)),displayed);
});
