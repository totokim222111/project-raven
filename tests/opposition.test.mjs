import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';

// Read the same packaged meshes served by Pages. WebGL decoding and draw
// counts are exercised separately through flight_review.py.
const request=globalThis.fetch,load=T.TextureLoader.prototype.load;
const attempts=new Map();
globalThis.fetch=async input=>{
  const file=new URL(input);
  attempts.set(file.pathname,(attempts.get(file.pathname)??0)+1);
  if(file.pathname.endsWith('spark-patrol.bin')&&attempts.get(file.pathname)===1)
    return new Response(null,{status:503});
  return new Response(await readFile(file));
};
T.TextureLoader.prototype.load=function(_url,ok){
  const value=new T.Texture();if(ok)queueMicrotask(()=>ok(value));return value;
};
const {pilotFrames}=await import('../dist/src/raven/adversaries.mjs');
const {makePilot,warmPilot,notePilotEvent}=await import('../dist/src/render/rival-rig.mjs');
const {prepareOpposition,fieldJoints}=await import('../dist/src/render/field-frame.mjs');
const {makeRig,pose}=await import('../dist/src/render/rigs.mjs');
const {FlightTraffic}=await import('../dist/src/render/flight-traffic.mjs');
try{
  await assert.rejects(prepareOpposition(true,true),/503/);
  await prepareOpposition(true,true);
}finally{
  globalThis.fetch=request;T.TextureLoader.prototype.load=load;
}
const unit=model=>({id:model,spec:{model},x:1,y:0,z:-2,vx:0,vy:0,vz:-7,yaw:0,grounded:true,seed:1.2,hp:250,center:2,radius:2.4});
const finite=m=>m.elements.every(Number.isFinite);
test('retry only the interrupted frame resource',()=>{
  for(const [path,count] of attempts)assert.equal(count,path.endsWith('spark-patrol.bin')?2:1,path);
});
test('F-01 | rescue slumps only the stranded pilot and releases the radiator on extraction',()=>{
  const model='rival-gpt-astra62',r=makePilot(model,'hangar');
  try{
    const u={...unit(model),id:'lost-62',vz:0};
    pose(r,u,1,.016);
    assert.ok(r.signal.slump>.95);
    const crouch=r.body.position.y,fin=r.fins[0].rotation.x;
    const g=r.airframe.combined.geometry;
    const fittings=new Set(g.attributes.hinge.array.subarray(g.userData.partStart));
    for(const name of ['head','core','upper.R','lower.R','shin.L','foot.R'])
      assert.ok(fittings.has(fieldJoints.indexOf(name)),name);
    Object.assign(u,{departing:true,grounded:false,vy:16});
    for(let i=0;i<54;i++)pose(r,u,1+(i+1)/60,1/60);
    assert.ok(r.signal.slump<.05);
    assert.ok(r.body.position.y>crouch+.15);
    assert.ok(Math.abs(r.fins[0].rotation.x-fin)>.1);
    assert.ok(r.airframe.combined.material.uniforms.joints.value.every(finite));
  }finally{r.airframe.dispose();}
});
test('rival loadouts keep all sockets and a single indexed shell across detail changes',()=>{
  const seen=new Set();
  assert.ok(pilotFrames.size>=23);
  for(const [model,kit] of pilotFrames){
    const r=makePilot(model,'hangar'),p=unit(model),a=r.airframe;
    assert.equal(warmPilot(r).length,3,model);
    assert.deepEqual(a.fitting,kit.build.assembly);
    seen.add(Object.values(a.fitting).join('.'));
    assert.equal(a.attachments.length,6);
    const counts=[];
    for(const quality of ['patrol','flight','hangar']){
      a.setLevel(quality);
      pose(r,p,2,.016);
      assert.equal(a.level,quality,model);
      assert.equal(a.panels.children.length,1,model);
      const mesh=a.combined,joints=mesh.material.uniforms.joints.value;
      assert.equal(joints.length,fieldJoints.length+6);
      assert.ok(joints.every(finite),model);
      const g=mesh.geometry,used=new Set(g.attributes.hinge.array);
      for(const [i,slot] of ['ra','la','rs','ls'].entries()){
        if(a.fitting[slot])assert.ok(used.has(fieldJoints.length+i),model+' '+slot);
      }
      assert.ok(g.userData.partStart>0&&g.userData.partStart<g.attributes.position.count);
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.ok(g.index.array.every(idx=>idx<g.attributes.position.count));
      assert.equal(g.index.count%3,0);
      counts.push(g.index.count/3);
    }
    assert.ok(counts[0]<counts[1]&&counts[1]<counts[2],model+' '+counts);
    assert.ok(counts[0]<=14500&&counts[1]<=32000,model+' '+counts);
    a.dispose();
  }
  assert.equal(seen.size,pilotFrames.size);
});
test('two identical pilots can bank, fire, cover and fall independently',()=>{
  for(const model of ['rival-muse','opus','rival-grok']){
    const r=makePilot(model),other=makePilot(model),p=unit(model);
    assert.equal(r.airframe.combined.geometry,other.airframe.combined.geometry);
    const get=u=>u.airframe.combined.material.uniforms;
    const neutral=get(other).joints.value.map(m=>m.clone());
    assert.notEqual(get(r).joints.value,get(other).joints.value);
    p.aim={point:{x:4,y:9,z:-28},left:3};p.shieldUntil=3;
    for(let i=0;i<18;i++)pose(r,p,1+i/72,1/72);
    assert.ok(r.signal.brace>.9&&r.signal.cover>.9);
    const rest=r.fins[0].rotation.clone();
    notePilotEvent(r,{type:'enemyFire'});notePilotEvent(r,{type:'enemyBoost',dx:1,dz:0});
    pose(r,p,1.3,1/72);
    assert.equal(r.motor.mode,'quick');
    assert.ok(get(r).telegraph.value>.7);
    assert.equal(get(other).telegraph.value,0);
    assert.ok(!r.fins[0].rotation.equals(rest));
    p.stagger=1;p.defeatKneel=.7;
    for(let i=0;i<40;i++)pose(r,p,1.4+i/72,1/72);
    assert.ok(r.signal.fracture>.96);
    assert.ok(get(r).joints.value.every(finite));
    for(let j=0;j<neutral.length;j++)assert.ok(neutral[j].equals(get(other).joints.value[j]));
    r.airframe.dispose();other.airframe.dispose();
  }
});
test('VR detail follows a visible lock and respects both eyes, distance and target size',()=>{
  const traffic=new FlightTraffic(new T.Scene());
  traffic.setStageLook({ravenLook:true});
  const bodies=['opus','vivace','rival-muse','rival-grok'].map(unit);
  for(const b of bodies)traffic.flightPilots.set(b.id,null);
  const run={actor:{x:0,y:0,z:0},units:bodies};
  const eyes=[{intersectsSphere:s=>s.center.x<0},{intersectsSphere:s=>s.center.x>0}];
  bodies[0].x=-55;bodies[1].x=10;bodies[2].x=15;bodies[2].radius=5;bodies[3].x=-25;
  const choose=(n=2,xr=true)=>{
    traffic.rankPilots(run,new Map(),eyes,n,xr);
    return [...traffic.heroPilots];
  };
  assert.deepEqual(choose(),['rival-muse']);
  run.units.reverse();assert.deepEqual(choose(),['rival-muse']);
  assert.deepEqual(choose(1),['rival-grok']);
  run.targetId='opus';
  assert.deepEqual(choose(),['opus']);
  assert.deepEqual(choose(2,false),['opus','rival-muse','vivace']);
  bodies.find(p=>p.id==='opus').hp=0;
  assert.deepEqual(choose(),['rival-muse']);
});
test('mobile patrols have connected hinges, working gimbals and separate shot cues',()=>{
  for(const id of ['spam','bulwark','drone']){
    const rig=makeRig(id),p=unit(id);
    if(id==='drone'){p.y=10;p.vy=3;p.grounded=false;}
    for(let i=0;i<30;i++){
      p.z-=7/72;
      pose(rig,p,i/72,1/72);
    }
    assert.equal(rig.patrol,id);
    const head=rig.head.position.z,slide=rig.slide?.position.z;
    p.aim={point:{x:-9,z:-4}};
    notePilotEvent(rig,{type:'enemyFire'});
    pose(rig,p,.51,1/72);
    rig.root.updateMatrixWorld(true);
    rig.root.traverse(n=>assert.ok(finite(n.matrixWorld),id+'/'+n.name));
    if(id==='drone'){
      assert.ok(rig.head.position.z>head);
      assert.ok(rig.rotors[0].rotation.y*rig.rotors[1].rotation.y<0);
      assert.ok(rig.nacelles[0].rotation.x<0);
    }else{
      assert.ok(rig.slide.position.z>slide);
      assert.equal(rig.legs.length,2);
      assert.notEqual(rig.legs[0].shin.rotation.x,rig.legs[1].shin.rotation.x);
    }
  }
});

test('each main exhaust stays concentric with its open rim after pose and LOD changes',()=>{
  const point=new T.Vector3(),local=new T.Matrix4();
  for(const id of ['rival-muse','rival-grok','rival-leader']){
    const r=makePilot(id,'flight'),actor=unit(id);
    assert.equal(r.nozzles.length,2);
    for(const [i,tier] of ['hangar','flight','patrol'].entries()){
      r.airframe.setLevel(tier);
      Object.assign(actor,{yaw:.25*i,vz:-42,vx:13,qb:i%2?.08:0,grounded:i===0});
      pose(r,actor,1+i*.16,1/72);
      r.root.updateMatrixWorld(true);r.airframe.bindUpdate();
      const panel=r.airframe.members.get('booster'),p=panel.geometry.attributes.position;
      const delta=panel.material.uniforms.joints.value[fieldJoints.indexOf('core')];
      for(const nozzle of r.nozzles){
        local.copy(nozzle.matrixWorld).invert().multiply(r.root.matrixWorld).multiply(delta);
        let rim=0;const quadrants=new Set();
        for(let k=0;k<p.count;k++){
          point.fromBufferAttribute(p,k).applyMatrix4(local);
          const d=Math.hypot(point.x,point.y);
          if(Math.abs(point.z)<.00001&&Math.abs(d-nozzle.userData.throatRadius-.006)<.0001){
            rim++;quadrants.add((point.x>0?1:0)+(point.y>0?2:0));
          }
        }
        assert.ok(rim>=6&&quadrants.size===4,id+' '+tier+' '+nozzle.name+' '+rim);
      }
    }
    r.airframe.dispose();
  }
});
