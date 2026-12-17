import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {indexCam,outlet}=await import('../dist/src/raven/widow-layout.mjs');
const {center}=await import('../dist/src/engine/space.mjs');

function runTo(n,condition){
  const p=freshProfile();
  if(n>22)Object.assign(p,{loopCount:3,endingsUnlocked:['frontier','sovereign'],altBranchesCleared:['act3-doseon-trace','act4-doseon-scan']});
  const r=new ContractSortie(stages[n-1],outfit(p),null,{campaignProfile:p});
  r.step(idleInput(),0);
  const events=[],shots=[],shot=r.shot.bind(r);
  r.shot=(...a)=>{const s=shot(...a);shots.push({o:{...a[1]},s,time:r.time});return s;};
  const tick=(steps=1,held=false)=>{
    for(let i=0;i<steps&&r.status==='active';i++){
      r.step({...idleInput(),interactHeld:held},1/60);events.push(...r.events.splice(0));
    }
  };
  const advance=()=>{
    const s=r.route.step,index=r.route.index;
    if(s.site){
      const o=s.site,d=s.kind==='service'?8:6;
      if(d===8)tick(225);
      Object.assign(r.actor,{x:o.x,z:o.z+d,y:0,vx:0,vy:0,vz:0,grounded:true});
      r.view.yaw=r.actor.yaw=0;r.view.pitch=Math.atan2(o.y-r.actor.center,d);
      tick(62,true);tick(9);
    }else if(s.kind==='flight'){
      for(const u of r.units)if(u.faction!=='ally')u.hp=0;
    }
    for(let t=0;t<1200&&r.route.index===index&&r.status==='active';t++)tick();
    assert.notEqual(r.route.index,index,s.label);
  };
  for(let i=0;i<17&&!condition(r.route.step);i++)advance();
  assert.ok(condition(r.route.step));
  return {r,events,shots,tick,advance};
}
for(const phase of [1,2])test('C01 · release '+phase+' from the indexed ports with the original combat clock',()=>{
  const {r,shots,tick}=runTo(12,s=>s.id==='c01-raid');
  tick(125);
  const boss=r.units.find(u=>u.id==='c01-boss');
  if(phase===2)boss.hp=boss.maxHp*.45;
  for(let i=0;i<355&&boss.volleyTime==null;i++)tick();
  const missiles=shots.filter(({s})=>s.bossRound==='barrage');
  const count=phase===1?10:14;
  assert.equal(missiles.length,count);
  assert.equal(indexCam(boss,r.time),1);
  for(const [i,{o}]of missiles.entries()){
    const p=outlet(boss,r.route.brokenLegs,i<count/2?-1:1,i%(count/2));
    assert.deepEqual(o,p);assert.ok(o.y>43);
  }
  assert.equal(new Set(missiles.map(({o})=>o.x)).size,count);
  tick(68);assert.equal(indexCam(boss,r.time),0);
});
test('C02 · autonomous cycle reaches salvo without developer overrides',()=>{
  const {shots,tick}=runTo(18,s=>s.id==='c02-raid');
  tick(275);
  assert.ok(shots.some(({s})=>s.ownerId==='c02-camel'));
});
test('28C · shared hull, overkill interception, one execution, separate Astra shield duel',()=>{
  const {r,events,tick,advance}=runTo(28,s=>s.cast);
  const unit=id=>r.units.find(u=>u.id===id);
  tick(8);
  const head=unit('cast-head'),core=unit('cast-core');
  const hit=(u,d)=>r.hit(u,d,0,'player',center(u),1,'plasma',center(r.actor),{});
  tick(250);assert.equal(head.untargetable,false);
  hit(head,1000);assert.equal(head.hp,core.hp);assert.equal(head.maxHp-head.hp,1550);
  hit(core,1e7);assert.equal(head.hp,core.hp);assert.ok(head.hp>=1);
  for(let i=0;i<100&&!r.route.step.cut;i++)tick();
  assert.ok(r.route.step.cut);tick(200);
  assert.equal(events.filter(e=>e.type==='radio'&&e.key==='s28-th').length,0);
  assert.equal(events.filter(e=>e.type==='blast'&&e.ownerId==='distant-63').length,1);
  assert.ok(unit('distant-63').untargetable);
  advance();assert.equal(r.route.step.kind,'service');advance();tick(75);
  const astra=unit('astra-intercept');assert.ok(astra.hiddenState);
  tick(240);
  assert.deepEqual(events.filter(e=>e.type==='radio'&&/^s28-t[defi]$/.test(e.key)).map(e=>e.key),
    ['s28-td','s28-te','s28-tf','s28-ti']);
  hit(astra,39500);assert.ok(astra.hp>0&&astra.barrier>0);
});
test('29C · recall circuit follows the first barrier on the final route',()=>{
  const {r,tick}=runTo(29,s=>s.units?.some(u=>u.type==='prime'));
  tick(85);const u=r.units.find(v=>v.type==='prime');
  assert.ok(u.hiddenState);
  r.hit(u,66000,1,'player',center(u),1,'plasma',center(r.actor),{});
  assert.ok(u.hp>0&&u.barrier>0);
  tick(5);
  assert.equal(r.units.filter(v=>v.id.startsWith('recall-')).length,2);
});


const {giantPose,automaton,portJoint,sole,socket,landing}=await import('../dist/src/raven/cast-rig.mjs');
const {ports,outletAt}=await import('../dist/src/raven/cast-layout.mjs');
const {Vector3,Matrix4}=await import('three');

test('C00 · joints drive both socket positions and emitter transforms',()=>{
  const rig=automaton();
  assert.equal(rig.skeleton.bones.length,15);
  for(const t of [4.03,5.26,7.88,10.1,11.98,13.88,16.1,21.1]){
    const at=giantPose(t);rig.pose(at);rig.root.updateMatrixWorld(true);
    const point=(i,x,y,z)=>new Vector3(x,y,z).applyMatrix4(rig.skeleton.boneInverses[i])
      .applyMatrix4(rig.skeleton.bones[i].matrixWorld).applyMatrix4(new Matrix4().makeRotationX(at.pitch)).add(at);
    for(const [i,y,z] of [[0,113,16],[1,90,30]])assert.ok(point(i,0,y,z).distanceTo(socket(t,!i))<1e-5);
    for(const p of ports)assert.ok(point(portJoint(p),p.x,p.y,p.z).distanceTo(outletAt(at,p))<1e-5);
  }
  assert.ok(sole(giantPose(7.85),1).y>57);
  for(const s of [-1,1]){
    assert.ok(Math.abs(sole(giantPose(landing),s).y)<.0001);
    const t=landing+(s===1?1.92:4.06),anchor=sole(giantPose(t),s);
    assert.ok(Math.abs(anchor.y)<.12);
    assert.ok(Math.abs(anchor.z-(s===1?-68:-42))<.15);
    assert.ok(sole(giantPose(t),-s).y>4);
  }
  for(let i=0;i<=620;i++){
    const dt=i/100,state=giantPose(landing+dt);
    for(const s of [-1,1]){
      const on=s<0?2.99:4.96;
      if(dt>on-1.97&&dt<on)continue;
      const p=sole(state,s);
      assert.ok(Math.hypot(p.x-9-19*s,p.y,p.z+(dt<on?68:42))<1e-5);
    }
  }
  rig.skeleton.dispose();
});
test('C00 · one impulse for two soles, walking contact and a ten-valve sweep',()=>{
  const {r,tick,shots,events}=runTo(28,s=>s.cast);
  Object.assign(r.actor,{x:2,z:82,y:0});
  while(r.route.elapsed<15&&r.status==='active')tick();
  const hits=r.route.contacts.hits;
  assert.equal(hits.filter(h=>h.kind==='titan').length,2);
  assert.equal(hits.filter(h=>h.kind==='stride').length,2);
  assert.equal(events.filter(e=>e.type==='borderLanding'&&e.id==='titan').length,1);
  assert.equal(events.filter(e=>e.type==='enemyBoost'&&e.id==='cast-lift').length,1);
  const rounds=shots.filter(v=>v.s.castPort!=null).slice(0,10);
  assert.deepEqual(rounds.map(v=>v.s.castPort),ports.map((_,i)=>i));
  for(const v of rounds){
    const port=ports[v.s.castPort];
    assert.ok(new Vector3().copy(v.o).distanceTo(outletAt(giantPose(v.time-r.route.since),port))<.1);
  }
  const strike=hits.find(h=>h.kind==='titan'),cam={x:0,y:0,z:0};
  r.route.contacts.shake(cam,strike.at);assert.ok(cam.y>.08);
  const rest={x:0,y:0,z:0};r.route.contacts.shake(rest,r.time+1);
  assert.deepEqual(rest,{x:0,y:0,z:0});
});
for(const [n,id] of [[12,'c01-raid'],[18,'c02-raid'],[28,'cast']]){
  test('C-series '+n+' · support, diagonal and swept floor share one dent per sortie',()=>{
    const match=s=>n===28?s.cast:s.id===id;
    const {r,tick}=runTo(n,match);
    tick(n===28?612:234);
    const p=r.stage.pressure,hit=r.route.contacts.hits.find(h=>h.kind!=='wash');
    assert.ok(hit&&p.revision>0);
    const a={x:hit.x,y:3,z:hit.z},b={...a,y:-2};
    const h=p.height(a.x,a.z);
    assert.ok(h<-.5);
    assert.equal(r.stage.supportHeight(a),h);
    assert.ok(Math.abs((3-h)/5-r.stage.groundEntry(a,b))<1e-6);
    const ray={x:a.x+3.4,y:-2,z:a.z+.41};
    const f=p.entry(a,ray);
    assert.ok(Math.abs(3-5*f-p.height(a.x+3.4*f,a.z+.41*f))<1e-5);
    const copy=runTo(n,match).r.stage.pressure;
    assert.notEqual(copy,p);
    assert.equal(copy.revision,0);
  });
}

test('28C · Silverhand reacts once in the air and never on a flight skipped by interception',()=>{
  const {r,tick,events}=runTo(28,s=>s.cast);
  Object.assign(r.actor,{x:2,z:82,y:0});
  const heard=()=>events.filter(e=>e.type==='radio'&&e.key==='s28-th');
  for(let i=0;i<400&&r.route.elapsed<5.95;i++)tick();
  assert.equal(heard().length,0);
  tick(10);
  assert.equal(heard().length,1);
  assert.equal(heard()[0].text,'저만한 게… 나는군.');
  assert.equal(heard()[0].takeId,'sounding-s28-th');
  for(let i=0;i<720&&r.route.elapsed<17.1;i++){r.actor.hp=r.actor.maxHp;tick();}
  assert.ok(r.route.elapsed>17);
  assert.equal(heard().length,1);
});
test('XR · ground impacts stay on the metal housing, clear on reduced motion and settle without drift',async()=>{
  const {frameShock,settleFrame}=await import('../dist/src/render/cockpit-interior.mjs');
  const {Group}=await import('three');
  const seat=new Group(),frame=new Group(),hud=new Group(),head=new Group(),glass=new Group();
  seat.add(frame,hud,head);frame.add(glass);
  seat.position.set(3,50,9);seat.rotation.set(.4,.6,0);
  hud.position.set(0,-.7,-.9);seat.updateMatrixWorld(true);
  const sight=head.matrixWorld.clone(),dash=hud.matrixWorld.clone();
  for(const id of ['titan','stride','ice','cinder','wash','breach']){
    const event={id,type:id==='breach'?'breach':'borderLanding',feedback:{power:.84},pos:{x:29,z:-38}};
    const hit=frameShock(event,{time:1,actor:{x:2,z:55},view:{yaw:.3}});
    let peak=0;
    for(let i=0;i<=50;i++){
      settleFrame(frame,1+i/72,hit,null,0,false);
      seat.updateMatrixWorld(true);
      peak=Math.max(peak,frame.position.length());
      assert.ok(head.matrixWorld.equals(sight)&&hud.matrixWorld.equals(dash)&&glass.matrixWorld.equals(frame.matrixWorld));
    }
    assert.ok(peak>.002&&peak<.009);
    assert.equal(frame.position.length(),0);
    settleFrame(frame,1.024,hit,null,.6,true);
    assert.equal(frame.position.length(),0);
    assert.equal(frame.rotation.z,0);
  }
});
