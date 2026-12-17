import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {monitor}=await import('../dist/src/raven/intercept-net.mjs');
const frame=outfit(freshProfile());
function flight(n,fast=false){
  const r=new ContractSortie(stages[n-1],frame);
  r.stage.mission.beginReel(r,null,fast);
  return r;
}
function tick(r,t,keys={}){
  for(let i=0;i<Math.round(t*60);i++)r.step({...idleInput(),...keys},1/60);
}

const {intercepts,takeLengths}=await import('../dist/src/raven/return-log.mjs');
const {RadioPlayback}=await import('../dist/src/engine/radio-playback.mjs');
const {directStep}=await import('../dist/src/raven/crossing-film.mjs');
const {center}=await import('../dist/src/engine/space.mjs');

test('The 30 charts play the correct opening once, never advance mission timers and can be skipped',()=>{
  for(let i=1;i<=30;i++){
    const r=flight(i),s=r.route,t=r.time,hp=r.actor.hp;
    assert.equal(r.cinematic.kind,'chart');
    tick(r,.72);
    assert.ok(s.started);
    assert.equal(r.comms.active?.key,s.director.opening,'episode '+i);
    const cam=r.stage.mission.filmCamera(r);
    for(const x of [cam.x,cam.y,cam.z,cam.fov,...Object.values(cam.aim)])assert.ok(Number.isFinite(x));
    tick(r,.02,{skipCinematic:true});
    assert.equal(r.cinematic,null);
    assert.equal(r.time,t);assert.equal(r.actor.hp,hp);
    assert.ok(!r.comms.busy);assert.equal(r.stage.mission.filmCamera(r),null);
  }
  const r=flight(1,true);
  assert.equal(r.cinematic,null);
});

test('Skip by trigger needs a fresh press and cannot fire the held weapon on release of the camera',()=>{
  const r=flight(1);
  const held={fire:[true,false,false,false]};
  tick(r,.5,held);assert.equal(r.cinematic.kind,'chart');
  tick(r,.05);tick(r,.12,held);
  assert.equal(r.cinematic,null);
  assert.equal(r.projectiles.length,0);
  assert.equal(r.route.consumed,'right');
  tick(r,.05);assert.ok(!r.route.consumed);
});

test('Each port has a stable pair of establishing and approach shots without consuming combat time',()=>{
  const angles=new Set();
  for(let i=2;i<=30;i++){
    const r=flight(i),cam=()=>r.stage.mission.filmCamera(r);
    const time=r.time,health=r.actor.hp;
    tick(r,1.5);
    const wide=cam();
    assert.deepEqual(cam(),wide);
    angles.add([wide.x,wide.y,wide.z,wide.fov].join('/'));
    tick(r,3.24);
    const close=cam();
    for(const v of [close.x,close.y,close.z,...Object.values(close.aim)])assert.ok(Number.isFinite(v),i);
    assert.ok(Math.hypot(close.x-wide.x,close.y-wide.y,close.z-wide.z)>2,'cut '+i);
    assert.equal(r.time,time);assert.equal(r.actor.hp,health);
    tick(r,1.6);
    if(r.cinematic){
      assert.equal(r.cinematic.kind,'arrival');
      assert.ok(r.cinematic.unit.spec.boss&&r.cinematic.age<.18);
      tick(r,.32);
      tick(r,.02,{skipCinematic:true});
      assert.equal(r.cinematic,null);
    }
  }
  assert.equal(angles.size,29);
});

test('K-17 deck pin has a finite range and the raised station label keeps its optical fix',async()=>{
  const {missionContact,placeCourseCallout}=await import('../dist/src/engine/navigation.mjs');
  const r=flight(1,true);
  r.route.step=r.route.steps.find(st=>st.site?.id==='onboard');
  assert.ok(r.route.step);
  const c=missionContact(r);
  assert.equal(c.id,'onboard');
  assert.ok(Number.isFinite(c.distance)&&c.distance>0);
  const args=[{x:.09,y:.5,front:true},1440,900,{left:10,right:1430,top:10,bottom:890},{w:119,h:44},[]];
  const base=placeCourseCallout(...args),raised=placeCourseCallout(...args,1,24,[],78);
  assert.deepEqual(base.pin,raised.pin);
  assert.ok(raised.leader.length>24);
  assert.ok(raised.reading.y+50<raised.pin.y);
});

function breakwater(id){
  const r=flight(1),s=r.route;
  tick(r,.02,{skipCinematic:true});
  s.index=s.steps.findIndex(v=>v.id===id)-1;
  s.step=s.steps[s.index];s.since=-5;s.callAt=null;
  if(id==='boarding'){
    s.used.hoist=-50;s.castOff=-50;
    Object.assign(r.actor,{x:-26,z:-186,y:.2});
  }
  tick(r,.09);return r;
}

test('The first formation has three physical approaches, two distinct radio sources, and no ghost reply',()=>{
  const r=breakwater('quarantine');
  const [scout,leader]=r.units;
  assert.equal(r.comms.active.key,'net-contact');
  assert.equal(r.comms.active.sourceUnit,scout.id);
  assert.equal(r.comms.queue[0].key,'net-lead');
  assert.equal(r.comms.queue[0].sourceUnit,leader.id);
  for(const u of r.units){
    assert.ok(u.inbound&&u.y>u.inbound.d.y);
    assert.ok(!u.untargetable);
  }
  r.hit(leader,100000,0,'player',center(leader),1,'plasma',center(r.actor),{});
  assert.ok(!r.comms.queue.some(c=>c.key==='net-lead'));
  r.hit(scout,100000,0,'player',center(scout),1,'plasma',center(r.actor),{});
  assert.ok(!r.comms.active);
  assert.equal(r.comms.queue[0].key,'s01-d');
  const left=r.units[2],p=left.inbound;
  left.stagger=.1;const before=p.age;
  r.stage.mission.approach(r,left,.04);assert.equal(p.age,before);
  left.stagger=0;
  while(left.inbound)r.stage.mission.approach(r,left,.1);
  for(const k of ['x','y','z'])assert.equal(left[k],p.d[k]);
  assert.ok(r.events.some(e=>e.approach==='brake'));
});

test('Boss arrival tracks the real actor, then transfers motion to combat without a position reset',()=>{
  const r=breakwater('boarding'),u=r.units.find(v=>v.id==='chief');
  assert.equal(r.cinematic.kind,'arrival');
  const y=u.y,clock=r.time;
  tick(r,2);
  assert.equal(r.time,clock);
  assert.ok(y-u.y>10);
  assert.equal(r.cinematic.unit,u);
  tick(r,.02,{skipCinematic:true});
  const at=u.y;tick(r,.02);
  assert.ok(Math.abs(u.y-at)<2);
  assert.ok(u.inbound);
});

test('Incoming sorties include airborne carriers but exclude mission sockets and set pieces',()=>{
  for(const n of [3,20,27,28]){
    const r=flight(n,true);
    for(const step of r.route.steps){
      if(step.kind!=='flight')continue;
      r.spawnFlight(step);
    }
    for(const u of r.units){
      if(u.spec.fieldModel||u.spec.giant||u.spec.speed===0&&u.type!=='runner')assert.ok(!u.inbound,u.id);
      else assert.ok(u.inbound,u.id);
    }
    if(n===3)assert.equal(r.units.filter(u=>u.type==='track'&&u.inbound).length,5);
  }
});

test('Prestige reports require an actual dodge, never a double tap on contact or a hit',()=>{
  for(const [n,key] of [[7,'net-raven'],[19,'net-late'],[22,'net-zero']]){
    const r=flight(n,true),s=r.route;
    r.spawnFlight({id:'patrol',units:['a','b'].map((id,i)=>({id,x:0,z:20+i*4,altitude:10,type:'drone'}))});
    assert.equal(r.comms.queue[0]?.key,key);
    r.comms.skip(key);
    const observer=r.units.at(-1);
    Object.assign(observer,{inbound:null,x:r.actor.x,y:8,z:r.actor.z+9,yaw:0});
    r.emit('boost',{kind:'qb'});r.time+=.55;r.emit('boost',{kind:'qb'});
    const reply=n<13?'net-pursuit':'net-break';
    assert.ok(!s.interceptRadio.sent.has(reply));
    const point={x:r.actor.x,y:r.actor.y+r.actor.center,z:r.actor.z};
    r.projectiles.push({owner:'enemy',...point,z:point.z-10,vx:0,vy:0,vz:50,life:1});
    r.emit('boost',{kind:'qb'});r.actor.hp--;r.time+=.31;monitor(r);
    assert.ok(!s.interceptRadio.sent.has(reply));
    r.emit('boost',{kind:'qb'});r.actor.x+=7;r.time+=.31;
    s.interceptRadio.next=r.time+2;
    monitor(r);
    assert.ok(s.interceptRadio.sent.has(reply),n+' '+Array.from(s.interceptRadio.sent));
    r.emit('boost',{kind:'qb'});
    assert.equal(s.interceptRadio.waiting.filter(c=>c.key===reply).length,1);
  }
});

test('Astra 6.3 stays above the dock and hands her position to the fighting body',()=>{
  const p=freshProfile();p.loopCount=3;p.endingsUnlocked=['frontier','sovereign'];p.altBranchesCleared=['act3-doseon-trace','act4-doseon-scan'];
  const r=new ContractSortie(stages[27],outfit(p),null,{campaignProfile:p});
  r.stage.mission.beginReel(r,null,true);
  const s=r.route;
  s.index=s.steps.findIndex(t=>t.cut);s.step=s.steps[s.index];s.step.start(r,s);directStep(r,s);
  assert.equal(r.cinematic.kind,'interception');
  tick(r,.1);tick(r,.02,{skipCinematic:true});tick(r,.3);
  assert.ok(s.giantGone);
  const u=r.units.find(v=>v.id==='distant-63');
  assert.ok(!u.departed&&u.overwatch);
  const loc=center(u);
  r.spawnFlight(s.steps.find(v=>v.units?.some(o=>o.type==='astral')));
  const ace=r.units.find(v=>v.type==='astral');
  assert.ok(u.departed);assert.ok(ace.inbound);
  assert.ok(Math.abs(center(ace).y-loc.y)<.001);assert.equal(ace.x,loc.x);assert.equal(ace.z,loc.z);
});

test('Enemy and operator clips use the same real Ogg path as the story, even without a bank index',async t=>{
  const urls=[];
  t.mock.method(globalThis,'fetch',async u=>{urls.push(u);return new Response(new Uint8Array([9]));});
  const player=new RadioPlayback({decodeAudioData:async b=>b},null,new Set(),null,()=>{});
  player.start=()=>{};
  for(const [key] of intercepts){
    const id='sounding-'+key;
    if(!takeLengths[id])continue;
    assert.ok(await player.play(id,'story',null,null,'enemy'));
    assert.equal(urls.at(-1),'./assets/sounding/radio/'+key+'.ogg');
    assert.ok(player.receivers.get('story').intercept);
  }
  assert.ok(urls.length>=11);
  assert.equal(urls.length,intercepts.length);
  assert.equal(await player.read('sounding-net-../bad'),null);
});

