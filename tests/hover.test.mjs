import test from 'node:test';
import assert from 'node:assert/strict';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {freshProfile,settle,trainingReward,unitsOwned} from '../dist/src/raven/profile.mjs';
import {trainingStage} from '../dist/src/raven/training.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';

function flight(legs,hz=72){
  const profile=freshProfile();
  settle(profile,{id:'opening',contractId:1,score:1,net:20000});
  profile.assembly.legs=legs;
  // The flight physics fixture needs an empty deck and the leg set under test.
  // The real TR-01 lesson now always assigns the same biped, tested in lesson-experience.
  const run=new ContractSortie({...trainingStage('tr-01',profile),loaner:null},outfit(profile));
  assert.equal(run.frame.build.assembly.legs,legs);
  const step=(input={},ticks=1)=>{
    for(let j=0;j<ticks;j++)run.step({...idleInput(),...input},1/hz);
    assert.equal(run.status,'active');
  };
  const tap=()=>{step({fly:true},Math.ceil(.052*hz));step();};
  const lift=()=>{step({fly:true},Math.round(hz*.691));step({},4);};
  return {run,step,tap,lift,a:run.actor};
}
for(const legs of ['qd-01','qd-02','lg-10','lg-12'])test(legs+' toggles only in the air and keeps altitude through a sideways QB',()=>{
  const {run,step,tap,lift,a}=flight(legs);
  assert.equal(run.frame.tetrapod,true);
  lift();assert.ok(a.y>8);assert.equal(a.hovering,false);
  tap();assert.equal(a.hovering,true);
  const {x,y,en}=a;
  step({},72);
  assert.ok(Math.abs((en-a.en)-run.frame.flightDrain*.72)<.001);
  step({x:1,qb:true});step({},24);
  assert.ok(Math.abs(a.x-x)>1);assert.ok(Math.abs(a.y-y)<.002);
  assert.ok(a.hovering);
  step({fly:true},35);step();
  assert.ok(a.y>y+1&&a.hovering);
  const height=a.y;
  step({},15);
  assert.ok(Math.abs(a.y-height)<.001);
  tap();assert.equal(a.hovering,false);
  step({},160);
  assert.equal(a.grounded,true);
  assert.deepEqual(run.drain().filter(e=>e.type.startsWith('hover')).map(e=>e.reason??e.type),['hoverStart','tap']);
});
test('ground taps and bipeds do not arm hover, long presses retain the normal climb',()=>{
  for(const rate of [36,60,72,90,120]){
    const q=flight('qd-01',rate);
    q.tap();assert.ok(q.a.y>0&&!q.a.hovering);
    q.step({fly:true},Math.ceil(rate*.5));q.step();
    assert.ok(q.a.y>3&&!q.a.hovering);
    q.tap();assert.ok(q.a.hovering);
    for(const legs of [null,'lg-03','lg-06','kv-01']){
      const b=flight(legs,rate);
      b.lift();b.tap();
      assert.equal(b.a.hovering,false,legs);
    }
  }
});
test('hover cancels with energy loss, touchdown, stagger, assault or a lethal hit',()=>{
  for(const scenario of ['empty','land','stagger','assault','loss']){
    const {run,a,lift,tap,step}=flight('qd-01');
    lift();tap();assert.ok(a.hovering);
    if(scenario==='empty')a.en=.1;
    if(scenario==='land')a.y=0;
    if(scenario==='stagger')a.stagger=.32;
    if(scenario==='loss'){
      run.hit(a,a.hp*10,0,{id:'sparring'},{x:a.x,y:a.y,z:a.z});
      assert.ok(!a.hovering&&a.hp<=0);
    }else step({ab:scenario==='assault'});
    assert.equal(a.hovering,false,scenario);
    assert.equal(run.drain().filter(e=>e.type==='hoverEnd').length,1,scenario);
  }
});
test('loaner and completion are separate from the owned assembly and replay economy',()=>{
  const p=freshProfile();
  for(let i=1;i<=6;i++)assert.ok(settle(p,{id:'clear-'+i,contractId:i,score:1,net:20000}));
  p.assembly.legs='lg-06';p.assembly.la=null;
  const equipped=structuredClone(p.assembly);
  const launch=()=>new ContractSortie(trainingStage('tr-08',p),outfit(p));
  const first=launch();
  assert.equal(first.frame.build.assembly.legs,'qd-01');
  assert.deepEqual(p.assembly,equipped);
  const {credits,part}=trainingReward(p,'tr-08');
  assert.equal(part,'ctx-32k');
  const wallet=p.credits,had=unitsOwned(p,part);
  const result={id:'flight',trainingId:'tr-08',passed:true,time:52};
  settle(p,result);
  assert.equal(p.credits,wallet+credits);assert.equal(unitsOwned(p,part),had+1);
  assert.equal(launch().frame.build.assembly.legs,'qd-01');
  settle(p,{...result,id:'replay'});
  assert.equal(p.credits,wallet+credits);assert.equal(unitsOwned(p,part),had+1);
  assert.deepEqual(p.assembly,equipped);
});
