import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFile} from 'node:fs/promises';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {wallEntry,terrainHeight}=await import('../dist/src/engine/space.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');

test('Patrol legs use local deck contact through arrival, glide and landing',async t=>{
  t.mock.method(globalThis,'fetch',async path=>new Response(await readFile(new URL(path))));
  t.mock.method(T.TextureLoader.prototype,'load',(_url,ok)=>{
    const v=new T.Texture();if(ok)queueMicrotask(()=>ok(v));return v;
  });
  const {makeRig,pose}=await import('../dist/src/render/rigs.mjs');
  for(const type of ['spam','bulwark']){
    const rig=makeRig(type),u={id:type,type,spec:{model:type},x:0,y:.05,z:0,vx:3,vy:0,vz:-6,
      grounded:true,yaw:0,seed:.35,stagger:0,hp:200,center:3,radius:3,flight:{dash:0}};
    let frame=0;
    const tick=(count=1)=>{while(count--){u.x+=u.vx/60;u.z+=u.vz/60;pose(rig,u,frame++/60,1/60);}};
    rig.groundHt=-3.8;
    tick(50);assert.equal(rig.motor.mode,'air');
    const cycle=rig.motor.cycle;
    tick(28);assert.equal(rig.motor.cycle,cycle);
    u.y=12;u.grounded=false;rig.groundHt=12;tick();
    assert.equal(rig.motor.mode,'land');tick(42);
    assert.equal(rig.motor.mode,'walk');const planted=rig.motor.cycle;tick(5);
    assert.notEqual(planted,rig.motor.cycle);
    u.vz=-22;tick(30);assert.equal(rig.motor.mode,'glide');
    u.inbound={};tick(2);assert.equal(rig.motor.mode,'air');
  }
});

function sortie(n){
  const p=freshProfile();
  return new ContractSortie(stages[n-1],outfit(p),null,{campaignProfile:p});
}
for(const n of [21,23])for(const side of [0,1]){
  test('Mission '+n+' · real terminal '+side+' determines support for this sortie',()=>{
    const r=sortie(n),s=r.route;
    const tick=(count,held=false)=>{
      for(let i=0;i<count;i++){r.step({...idleInput(),interactHeld:held},1/30);r.events.length=0;}
    };
    tick(90);for(const u of r.units)if(u.faction!=='ally')u.hp=0;
    tick(12);assert.ok(s.step.choices);
    const port=s.step.choices(s)[side];
    Object.assign(r.actor,{x:port.x,z:port.z+6,y:0,vx:0,vy:0,vz:0,grounded:true,yaw:0});
    r.view.yaw=0;r.view.pitch=Math.atan2(port.y-r.actor.center,6);
    assert.equal(r.stage.mission.contact(r).id,port.id);
    r.actor.y=24;r.actor.hovering=true;
    assert.match(r.stage.mission.scanLabel(r).text,/호버/);
    r.actor.y=0;r.actor.hovering=false;
    tick(30,true);
    const key=n===21?'lead':'rescue';
    assert.equal(s.log[key],side?'starboard':'port');
    assert.equal(sortie(n).route.log[key],undefined);
    if(n===21)assert.ok(r.units.some(u=>u.id===(side?'wing-mythos':'wing-neon')));
    else{
      assert.equal(s.step.kind,side?'flight':'guard');
      if(side){tick(270);assert.ok(!r.units.some(u=>u.id==='wing-neon'&&!u.departed));}
      else assert.ok(r.units.some(u=>u.type==='lifeboat'));
    }
  });
}
test('Array and lock screens have walkable roofs and occlude a line through the face',()=>{
  for(const n of [21,23]){
    const r=sortie(n);
    const screens=r.stage.blocks.filter(o=>o.id.startsWith('tuning-')||o.id.endsWith('-lock'));
    assert.equal(screens.length,2);
    for(const {x,z,d,h} of screens){
      assert.ok(terrainHeight({...r.actor,x,z,y:h+1},r.stage)>=h-.1);
      assert.ok(wallEntry({x,z:z+d,y:5},{x,z:z-d,y:5},r.stage)<1);
    }
  }
});

test('Final pilots read sustained fire, lose the lane after a flank and reward a committed dodge',async()=>{
  const {duel}=await import('../dist/src/raven/closed-loop.mjs');
  const {harbormaster}=await import('../dist/src/raven/hidden-arena.mjs');
  for(const [controller,id] of [[duel,'astra-intercept'],[harbormaster(),'doseon-prime']]){
    const v={id,x:0,z:0,maxHp:40000,hiddenState:{}};
    const r={actor:{x:0,z:40},time:3};
    const hit=()=>controller.damage(r,v,2000,{by:'player'});
    const initial=hit();hit();
    assert.ok(hit()<initial);
    assert.ok(v.hiddenState.retort);
    r.actor.x=35;r.actor.z=0;
    assert.equal(hit(),initial);
    v.hiddenState.counterUntil=r.time+1;
    assert.ok(hit()>initial);
    r.time+=2;
    assert.equal(hit(),initial);
  }
});
test('29 · three questions telegraph, fire and end with an opening during a normal encounter',()=>{
  const r=sortie(29),events=[];
  const original=r.emit.bind(r);
  r.emit=(e,v)=>{if(v?.name?.includes('세 개의 질문'))events.push(e);return original(e,v);};
  let exposed=false;
  for(let i=0;i<60*16&&!exposed;i++){
    r.step(idleInput(),1/60);
    const u=r.units.find(u=>u.type==='mythos');
    exposed=events.includes('bossSignature')&&u?.bossOpeningUntil>r.time;
  }
  assert.ok(events.indexOf('warning')>=0&&events.indexOf('bossSignature')>events.indexOf('warning'));
  assert.ok(exposed);
});
test('Fleet link · an escort can jam it, and breaking either partner cancels the telegraph',()=>{
  const r=sortie(23),s=r.route;
  s.step=s.steps.find(v=>v.formation);
  s.elapsed=4;r.time=5;
  const pair=s.step.formation.map((type,i)=>({id:type,type,hp:500,x:10*i,y:15,z:10,center:3}));
  const wing={type:'support-neon',id:'wing-neon',faction:'ally',hp:500};
  r.units.push(...pair,wing);
  r.visible=()=>true;
  s.log.rescue='port';s.plan.tick(r,s);
  assert.equal(s.linkFire,null);
  s.log.rescue='starboard';wing.departed=true;s.plan.tick(r,s);
  assert.ok(s.linkFire.at>=r.time+1.4);
  pair[1].stagger=.7;
  r.time+=.5;s.plan.tick(r,s);
  assert.equal(s.linkFire,null);
});
