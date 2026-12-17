import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {AssaultExposure,FrameResponse} from '../dist/src/render/assault-blur.mjs';
import {Ordnance} from '../dist/src/render/ordnance.mjs';
import {ReactorBursts} from '../dist/src/render/reactor-burst.mjs';
import {StrikeFeedback} from '../dist/src/engine/strike-feedback.mjs';

test('Drive | the lens sees displacement, not a button, and resets in menus',()=>{
  const r={stage:{ravenLook:true},time:0,view:{yaw:0},frame:{speed:16,assaultSpeed:81},
    status:'active',actor:{x:0,y:0,z:0,qb:.2}};
  const x=new AssaultExposure();
  for(let i=0;i<4;i++){x.update(r,.016,true);r.time+=.016;}
  assert.equal(x.amount,0);
  for(let i=0;i<4;i++){r.actor.x+=1.54;x.update(r,.016,true);r.time+=.016;}
  assert.ok(x.amount>.6&&x.lateral>.8&&x.surge>0);
  assert.equal(x.update(r,.016,false),0);
  assert.equal(x.lateral,0);
  r.actor.z-=14;r.time+=2;
  assert.equal(x.update(r,.016,true),0);
});
test('Cockpit | remember where the impact came from without moving the head or changing yaw',()=>{
  const k=new FrameResponse();
  for(const [x,z,s] of [[-.95,0,'left'],[.95,0,'right'],[0,1,'rear'],[-.73,.58,'leftRear'],[0,-1,'main']]){
    k.reset();k.strike({type:'hurt',normal:{x,y:0,z},breaker:true},0,false);k.step(1/72);
    assert.equal(k.sector,s);assert.ok(k.red>0&&k.heat>0&&k.lamp>0);
    if(x!==0)assert.equal(Math.sign(k.x),Math.sign(x));
    k.step(.3,true);assert.ok(!k.x&&!k.y&&!k.heat);
  }
  k.reset();k.strike({type:'hurt',normal:{x:1,z:0},guarded:true},Math.PI,true);k.step(1/72,true);
  assert.equal(k.sector,'left');assert.ok(k.lamp>0);assert.equal(k.red,0);
});
test('Touch | quick boost and armour hit pulses favour the side of the load and coalesce when simultaneous',()=>{
  const calls=[],f=new StrikeFeedback(),session={inputSources:['left','right'].map(handedness=>({handedness,gamepad:{
    hapticActuators:[{pulse:(power,duration)=>{calls.push({handedness,power,duration});return true;}}]
  }}))};
  const play=(events,at)=>f.play(events,{},session,{},at);
  play([{type:'boost',kind:'qb',side:1}],0);
  assert.equal(calls.length,2);assert.ok(calls[1].power>calls[0].power*2);
  play([{type:'hurt',side:-1,feedback:{power:.54,ms:131,both:true}},{type:'boost',kind:'qb',side:-.9}],230);
  assert.equal(calls.length,4);assert.ok(calls[2].power>calls[3].power*2);assert.equal(calls[2].duration,131);
  play([{type:'boost',kind:'qb',side:-1}],245);
  assert.equal(calls.length,4);
});
function viewport(){
  const sink={add(){},line(){}};
  return {renderer:{xr:{isPresenting:false}},eyeCenter:new T.Vector3(0,0,5),beams:sink,
    streaks:sink,flares:sink,vapor:sink,facing:new T.Quaternion()};
}
test('Salvo | separate luminous profiles and no opaque slug inside plasma in either quality tier',()=>{
  for(const limited of [false,true]){
    const v=viewport(),o=new Ordnance(new T.Scene()),profiles=new Set();
    v.beams=v.streaks={line:(from,to,w,color,kind)=>profiles.add(kind)};
    const shots=['kinetic','plasma','missile'].map((style,i)=>({
      style,id:i+1,x:i,y:2,z:-20,vx:1,vy:0,vz:70,age:.25,owner:'enemy'
    }));
    o.update(v,{time:1,projectiles:shots},limited,limited);
    for(const key of ['needle','corona','motor'])assert.ok(profiles.has(key),key);
    assert.equal(o.jackets.mesh.count,1);
    assert.equal(o.hostile.mesh.count,1);
    assert.equal(o.collars.mesh.count,0);
    o.clear();
  }
});
test('Salvo | drift after contact, continuous ribbon joins and a bounded pool on a long sortie',()=>{
  const v=viewport(),s=new Ordnance(new T.Scene()),run={time:0,projectiles:[]};
  const shot=(id,z)=>({id,x:Math.sin(z*.18)*2,y:3,z,vx:19,vy:3,vz:-40,owner:'player',age:1,style:'missile'});
  for(let i=0;i<80;i++){
    run.time+=.041;run.projectiles=[shot(6,-3-i*.63)];s.update(v,run,false,false);
  }
  const g=s.smoke.mesh.geometry;
  assert.ok(s.jackets.mesh.count===1&&s.friendly.mesh.count===0&&g.drawRange.count>=120);
  const data=g.getAttribute('position').array;
  for(let n=1;n<g.drawRange.count/6;n++){
    assert.deepEqual(data.slice(n*12-6,n*12),data.slice(n*12,n*12+6));
  }
  const before=data[1];
  run.time+=.33;run.projectiles=[];s.update(v,run,false,false);
  assert.ok(s.smoke.mesh.visible&&data[1]>before);
  run.time+=1.15;s.update(v,run,false,false);
  assert.ok(!s.history.size&&!s.smoke.mesh.visible&&!s.jackets.mesh.visible);
  for(let i=0;i<50;i++){
    run.time+=.053;run.projectiles=Array.from({length:58},(_,j)=>shot(j,-2-.92*i));
    s.update(v,run,true,false);
  }
  assert.equal(s.jackets.mesh.count,14);
  assert.equal(s.friendly.mesh.count,44);
  assert.ok(g.drawRange.count<=960*6);
  s.clear();assert.equal(s.history.size,0);
  assert.ok(!s.smoke.mesh.visible&&!s.friendly.mesh.visible&&!s.jackets.mesh.visible);
});
test('Shell flash | overlapping blasts share a plume, canopy and low-motion limits apply',()=>{
  const pool=new ReactorBursts(new T.Scene()),p={pos:{x:0,y:2,z:-3},radius:12};
  pool.impact(p,1,true,false);assert.equal(pool.active.length,0);
  for(let i=0;i<16;i++)pool.impact(p,15,true,false);
  assert.equal(pool.active.length,1);
  for(let i=1;i<=32;i++)pool.impact({...p,pos:{x:i*4,y:2,z:-3}},30,true,false);
  assert.ok(pool.active.length<=5);pool.clear();
  for(let i=1;i<=32;i++)pool.impact({...p,pos:{x:i*4,y:2,z:-3}},30,true,true);
  assert.ok(pool.active.length<=3);
});
