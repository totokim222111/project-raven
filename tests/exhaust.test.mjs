import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {AssaultExhaust} from '../dist/src/render/assault-exhaust.mjs';

const aft=new T.Vector3(0,0,1);
function bell(role,direction){
  const matrixWorld=new T.Matrix4().compose(new T.Vector3(0,6,0),new T.Quaternion().setFromUnitVectors(aft,new T.Vector3(...direction).normalize()),new T.Vector3(1,1,1));
  return {matrixWorld,userData:{role,throatRadius:.2}};
}
function stand(){
  const jets=new AssaultExhaust(new T.Scene());
  const main=bell('main',[0,0,1]),lift=bell('lift',[0,-1,0]),left=bell('side',[-1,0,0]),right=bell('side',[1,0,0]);
  const rig={watched:{plumes:[main,lift,left,right]},motor:{mode:'fly'}};
  const body={id:'e',hp:10,radius:2.4,x:20,y:6,z:0,travelVelocity:{x:0,y:0,z:0},spec:{speed:20},grounded:false};
  const actor={x:0,y:0,z:0},run={status:'active',time:0,actor,units:[body],stage:{},frame:{speed:30}};
  const step=(n,change=()=>{})=>{for(let i=0;i<n;i++){run.time+=1/60;change(i);jets.begin(run,false);jets.add(run,body,rig,false);jets.end();}};
  return {jets,rig,body,step,heat:()=>[main,lift,left,right].map(p=>p.userData.heat??0)};
}
test('Exhaust | bells burn along the force the hull needs, not all at once',()=>{
  const s=stand();
  s.body.travelVelocity={x:0,y:0,z:-20};s.step(40);
  let [main,lift,left,right]=s.heat();
  assert.ok(main>.4&&main>lift,'cruise '+[main,lift]);assert.ok(left<.05&&right<.05);
  // A hard shift to the right is pushed by the bell on the left flank only.
  s.step(10,i=>{s.body.travelVelocity={x:(i+1)*3,y:0,z:-20};});
  [main,lift,left,right]=s.heat();
  assert.ok(left>.15&&right<.05,'strafe '+[left,right]);
});
test('Exhaust | a motor ramps up, pops on a dash and cools instead of switching off',()=>{
  const s=stand();
  s.step(3);s.body.travelVelocity={x:0,y:0,z:-14};s.step(1);
  const first=s.heat()[0];s.step(20);const steady=s.heat()[0];
  assert.ok(first<steady*.6,'ramp '+[first,steady]);
  s.body.qb=.2;s.step(3);const length=s.rig.drive.length;
  assert.ok(length>0&&s.heat()[0]>steady);
  s.body.qb=0;s.body.travelVelocity={x:0,y:0,z:0};s.body.grounded=true;s.rig.motor.mode='walk';s.step(2);
  assert.ok(s.heat()[0]>.2&&s.jets.emitters.length>0,'tail-off');
  s.step(60);assert.equal(s.jets.emitters.length,0);
});
test('Exhaust | no flame outgrows its machine in a cruise',()=>{
  const s=stand();s.body.travelVelocity={x:0,y:0,z:-20};s.step(60);
  assert.ok(s.rig.drive.length<4.4,'length '+s.rig.drive.length);
});
