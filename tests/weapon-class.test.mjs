// WEAPON-CLASS: ballistic classes (direct / guided / arc / melee / auto), the arc launch solution, the guided
// press-and-release salvo (addendum B: 0.25 s a round inside 1-3 s, dealt nearest the aim point first, re-dealt when a
// contact leaves, partial release, no lock no fire, both hands at once, summed marks) and the "탄도" spec row.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ContractSortie,outfit,salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {catalog,partTypes,trajectories,trajectoryLabel,weaponSpecRows,arcBallistics,arcLaunch,arcSecondsAt300,salvoChargeSeconds} from '../dist/src/raven/parts.mjs';
import {consoleParts,partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {worldMeters,displayMeters} from '../dist/src/engine/space.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';

const dt=1/60;
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+' vs '+b);
function fixture(assembly={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  const contact=(id,x,z,y=run.actor.y+run.frame.sightHeight-1)=>{
    // A parked contact: the step keeps its pose (contactPause skips the enemy update).
    const u={id,spec:{name:id},x,y,z,center:1,hp:1e6,maxHp:1e6,radius:1.4,stability:1e9,impact:0,impactRecovery:0,
      flash:0,hurt:0,stagger:0,recoil:0,contactPause:1e9,tickOrigin:{x,y,z},travelVelocity:{x:0,y:0,z:0},vx:0,vy:0,vz:0};
    run.units.push(u);return u;
  };
  const hold=(slots,n)=>{for(let k=0;k<n;k++){const i=idleInput();for(const s of slots)i.fire[s]=true;run.step(i,dt);}};
  return {run,contact,hold};
}

test('every weapon carries one ballistic class; bazookas fire straight, grenades lob, pods guide',()=>{
  const weapons=Object.values(catalog).filter(p=>p.kind);
  const ids=new Set(trajectories.map(t=>t.id));
  for(const p of weapons){assert.ok(ids.has(p.trajectory),p.id);assert.equal(partTypes[p.id].trajectory,p.trajectory);}
  const by=t=>weapons.filter(p=>p.trajectory===t).map(p=>p.id).sort();
  assert.deepEqual(by('arc'),['bz-10','ecm-j1','gl-01','grn-02','grn-04']);
  assert.deepEqual(by('guided'),['api-12','api-4','api-6','api-8','msl-08','msl-10','msl-12','msl-14','msl-16','msl-18','msl-20','plm-03']);
  for(const id of ['tr-03','bz-05','tk-01','lr-01','nd-01','pl-01','ln-01','lz-02','cot-01'])assert.equal(catalog[id].trajectory,'direct',id);
  for(const id of ['jb-01','jb-03','jb-04','jb-06','jb-07'])assert.equal(catalog[id].trajectory,'melee',id);
  for(const id of ['agt-01','fm-01','fm-02','gr-01'])assert.equal(catalog[id].trajectory,'auto',id);
  assert.deepEqual(['tr-03','api-4','grn-04','jb-01','agt-01'].map(id=>trajectoryLabel(catalog[id])),['직사','유도','곡사','근접','자율']);
  // The class does not touch a judged number.
  assert.deepEqual([catalog['grn-04'].damage,catalog['grn-04'].splash,displayMeters(catalog['grn-04'].maxRange)],[1520,32,415]);
});

test('the spec rows and the shop comparison lead with 탄도',()=>{
  // MISSILE-2: a guided weapon's line names its launch too.
  for(const [id,label] of [['tk-01','직사'],['api-4','유도 · 정면'],['api-12','유도 · 수직'],['gl-01','곡사'],['jb-01','근접']]){
    const rows=weaponSpecRows(catalog[id]);
    assert.deepEqual([rows[0].key,rows[0].label,rows[0].text],['trajectory','탄도',label],id);
  }
  const p=freshProfile();p.contracts[1].clears=1;
  const row=partList(p,'shop','ra').find(r=>r.id==='gl-01');
  const d=partComparison(p,'shop','ra',row);
  assert.deepEqual([d.stats[0].key,d.stats[0].current,d.stats[0].candidate,d.stats[0].delta],['trajectory','직사','곡사','변경']);
  // The representative card stat stays numeric after the tier actually opens.
  p.clearedStages=[1,2,3,4,5,6,7,8];p.unlocks.stage08Shop=true;
  const card=consoleParts(p,{screen:'shop'},'ra').find(r=>r.id==='gl-01');
  assert.notEqual(card.representative.label,'탄도');
});

test('arc rounds keep the reach, reach 300 m in 1.0-1.4 s and lock onto the predicted point',()=>{
  for(const id of ['grn-02','grn-04','gl-01']){
    const p=catalog[id],{velocity,gravity}=arcBallistics(p.maxRange);
    near(velocity*velocity/gravity,p.maxRange,1e-9);
    const flat=arcLaunch({x:0,y:0,z:0},{x:0,y:0,z:-worldMeters(300)},velocity,gravity);
    near(flat.seconds,arcSecondsAt300,1e-9);assert.ok(flat.seconds>=1&&flat.seconds<=1.4);
    assert.equal(arcLaunch({x:0,y:0,z:0},{x:0,y:0,z:-p.maxRange*1.02},velocity,gravity),null,'beyond reach');
  }
  const {run,contact}=fixture({rs:'grn-04'}),w=run.frame.weapons[2];
  const t=contact('moving',0,-worldMeters(300));t.travelVelocity={x:6,y:0,z:0};
  for(let k=0;k<90;k++)run.updateLock(k?idleInput():{...idleInput(),lookX:.0001},dt);
  assert.equal(run.fireControl.phase,'ready');
  run.releaseRound(2);
  const shot=run.projectiles.at(-1);
  assert.ok(shot.arcImpact&&shot.vy>0,'lobbed with a predicted ground ring');
  const lead=shot.arcImpact.ground.x;near(lead,6*shot.arcImpact.seconds,1e-6);
  near(Math.hypot(shot.vx,shot.vy,shot.vz),w.velocity,1e-9);
  assert.equal(run.playerArcImpacts.length,1);assert.equal(run.playerArcImpacts[0].radius,w.blastRadius);
  // It lands where it was aimed (the target moved on as predicted), within the blast radius.
  let blast=null;const emit=run.emit.bind(run);run.emit=(type,data)=>{if(type==='blast'&&data.owner==='player')blast=data;emit(type,data);};
  for(let k=0;k<200&&!blast;k++){t.x+=6*dt;run.flyShots(dt);}
  assert.ok(blast);assert.ok(Math.hypot(blast.pos.x-t.x,blast.pos.z-t.z)<w.blastRadius);
  // Without a lock the round leaves above the sight line and still stops at the maximum reach.
  const free=fixture({rs:'grn-04'});free.run.clearTarget();free.run.releaseRound(2);
  const lob=free.run.projectiles.at(-1);assert.ok(lob.vy>0&&!lob.arcImpact);
  near(lob.life*Math.hypot(lob.vx,lob.vz),w.range,1e-6);
});

test('direct weapons fire by hand beyond the 350 m lock limit',()=>{
  for(const [id,slot,meters] of [['tk-01',0,352],['tr-03',0,400],['lr-01',2,420]]){
    const {run,contact}=fixture({[slot<2?'ra':'rs']:id});
    contact('far',0,-worldMeters(meters));
    for(let k=0;k<45;k++)run.updateLock(idleInput(),dt);
    assert.equal(run.target,null,id+' no lock');
    const hits=[];run.hit=(u,damage)=>hits.push(damage);
    run.releaseRound(slot);
    for(let k=0;k<300&&run.projectiles.length;k++)run.flyShots(dt);
    assert.equal(hits.length,1,id);
  }
});

test('salvo charge: 0.25 s a round inside 1-3 s, scaled by the FCS missile lock',()=>{
  assert.deepEqual(['api-4','api-6','api-8','api-12','msl-10','plm-03'].map(id=>salvoChargeSeconds(catalog[id])),[1,1.5,2,3,2.5,1]);
  near(salvoChargeSeconds(catalog['api-8'],{missileLock:.85}),2*.85/1.5);
  assert.equal(salvoChargeSeconds(catalog['api-4'],{missileLock:.85}),1,'floor 1 s');
  assert.equal(salvoChargeSeconds(catalog['api-12'],{missileLock:3}),3,'ceiling 3 s');
  // In play the rounds are dealt one by one and the charge completes at the rule's time.
  const {run,contact,hold}=fixture({rs:'api-8'});contact('a',0,-40);
  hold([2],Math.round(.5/dt));assert.equal(run.mounts[2].salvo.deal.length,2);
  hold([2],Math.round(1.5/dt));assert.equal(run.mounts[2].salvo.deal.length,8);assert.ok(run.mounts[2].salvo.full);
});

test('rounds go to the contact nearest the aim point first, then round-robin; several land on one contact',()=>{
  const {run,contact,hold}=fixture({rs:'api-8',fcs:'att-m2'});
  contact('far-left',-30,-60);contact('centre',1,-60);contact('right',14,-60);
  hold([2],Math.round(run.frame.weapons[2].salvoSeconds/dt)+2);
  const deal=run.mounts[2].salvo.deal;
  assert.deepEqual(deal.slice(0,3),['centre','right','far-left']);
  assert.deepEqual(deal,['centre','right','far-left','centre','right','far-left','centre','right']);
  const marks=Object.fromEntries(run.salvoMarks.map(m=>[m.id,m.n]));
  assert.deepEqual(marks,{centre:3,right:3,'far-left':2});
  // A single-lock pod puts every round on one contact.
  const one=fixture({rs:'api-4'});one.contact('x',0,-50);one.contact('y',10,-50);one.hold([2],70);
  assert.deepEqual(one.run.mounts[2].salvo.deal,['x','x','x','x']);
});

test('a contact that leaves the view or the tracking range gives its rounds to the others',()=>{
  const {run,contact,hold}=fixture({rs:'api-8'});
  contact('a',0,-50);const b=contact('b',8,-50);
  hold([2],130);
  assert.ok(run.mounts[2].salvo.deal.includes('b'));
  b.z=50; // behind the pilot
  hold([2],1);
  assert.deepEqual([...new Set(run.mounts[2].salvo.deal)],['a']);
  b.z=-50;b.x=0;b.y=run.actor.y+300; // back in front but out of view (straight up)
  hold([2],1);assert.ok(!run.mounts[2].salvo.deal.includes('b'));
  b.y=run.actor.y+1.45;b.z=-(run.frame.weapons[2].trackingRange+5);hold([2],1);
  assert.ok(!run.mounts[2].salvo.deal.includes('b'),'beyond the tracking range');
});

test('releasing early fires only the dealt rounds; no lock fires nothing and spends nothing',()=>{
  const {run,contact,hold}=fixture({rs:'api-6'});
  const shots=[];const shot=run.shot.bind(run);run.shot=(...a)=>{const p=shot(...a);shots.push(p);return p;};
  const stock=run.mounts[2].remaining;
  hold([2],40);run.step(idleInput(),dt); // nothing to lock
  assert.equal(shots.length,0);assert.equal(run.mounts[2].remaining,stock);assert.equal(run.shots[2],0);
  contact('t',0,-60);
  hold([2],Math.round(.5/dt)); // 0.5 of 1.5 s: two of six rounds
  const dealt=run.mounts[2].salvo.deal.length;assert.equal(dealt,2);
  run.step(idleInput(),dt);
  for(let k=0;k<30;k++)run.step(idleInput(),dt);
  assert.equal(shots.length,2);assert.equal(run.mounts[2].remaining,stock-2);
  assert.ok(shots.every(p=>p.target==='t'));
  // A direct call with no lock (scripts) does not fire either.
  const bare=fixture({rs:'api-4'});assert.equal(bare.run.releaseRound(2),null);assert.equal(bare.run.projectiles.length,0);
});

test('both guided weapons charge at once, fire on their own release, and the marks add their rounds',()=>{
  const {run,contact,hold}=fixture({rs:'api-4',ls:'api-6'});
  contact('t',0,-60);
  hold([2,3],Math.round(1.5/dt)+1);
  assert.ok(run.mounts[2].salvo.full&&run.mounts[3].salvo.full);
  assert.deepEqual(run.salvoMarks.map(m=>[m.id,m.n,m.done]),[['t',10,true]]);
  const fired=[];const emit=run.emit.bind(run);run.emit=(type,data)=>{if(type==='fire')fired.push(data.slot);emit(type,data);};
  const i=idleInput();i.fire[3]=true;run.step(i,dt); // let go of the right shoulder only
  assert.ok(fired.includes(2)&&!fired.includes(3));assert.ok(run.mounts[3].salvo);
  run.step(idleInput(),dt);assert.ok(fired.includes(3));
  // The pilot helper lets the single charge fill on the lock and taps it when full (MISSILE-2, 1 s for API-4);
  // asked for a share (salvoFraction .5) it taps at two rounds.
  const {run:r2,contact:c2}=fixture({rs:'api-4'});c2('t',0,-60);r2.step(idleInput(),dt); // the lock first
  const want=()=>{const i=idleInput();i.fire[2]=true;return salvoTrigger(r2,i);};
  let first=null;for(let k=0;k<120&&first==null;k++){const before=r2.shots[2];r2.step(want(),dt);if(r2.shots[2]>before)first=r2.time;}
  assert.ok(first>=1&&first<1.1,first);
  const {run:r3,contact:c3}=fixture({rs:'api-4'});c3('t',0,-60);r3.step(idleInput(),dt);
  first=null;for(let k=0;k<120&&first==null;k++){const before=r3.shots[2];const i=idleInput();i.fire[2]=true;i.salvoFraction=[1,1,.5,1];r3.step(salvoTrigger(r3,i),dt);if(r3.shots[2]>before)first=r3.time;}
  assert.ok(first>=.5&&first<.6,first);
});
