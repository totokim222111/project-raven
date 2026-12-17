import test from 'node:test';
import assert from 'node:assert/strict';
import {stage,launch,runGates,damage,tick,place} from './stage01-fixture.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {defaultBindings} from '../dist/src/engine/bindings.mjs';
import {interactionIcon,iconProgress} from '../dist/src/ui/interaction-icon.mjs';
import {cockpitLayout,lockLostLayout,visorLayout} from '../dist/src/ui/visor-layout.mjs';
import {advanceService} from '../dist/src/engine/fieldwork.mjs';

const held=(extra={})=>({...idleInput(),interactHeld:true,...extra});
test('victory freezes the receipt and leaves live controls until an uninterrupted 0.8 s return and the last line',()=>{
  const r=runGates(launch());
  let finish;
  r.comms.queue.length=0;
  r.comms.current=r.comms.active=null;
  r.comms.play=(call,start,end)=>{start();finish=end;};
  damage(r,'shrimp');tick(r,1);
  const {ledger,time}=r,ap=r.actor.hp,x=r.actor.x,yaw=r.view.yaw;
  assert.equal(r.status,'active');assert.equal(r.interaction.action,'return');
  assert.ok(r.units.every(u=>u.hp<=0||u.departed));
  r.hit(r.actor,10000,500,'enemy',r.actor);
  tick(r,20,held({x:1,lookX:.025}));assert.equal(r.interaction.progress,20/60/.8);
  assert.notEqual(r.actor.x,x);assert.notEqual(r.view.yaw,yaw);assert.equal(r.actor.hp,ap);
  assert.equal(r.time,time);assert.equal(r.ledger,ledger);
  tick(r,1);assert.equal(r.interaction.progress,0);
  tick(r,47,held());assert.ok(!r.returnRequested);
  tick(r,1,held());assert.ok(r.returnRequested);assert.equal(r.interaction,null);assert.equal(r.status,'active');
  r.comms.advance(0);assert.equal(r.comms.onAir.takeId,'raven-t06');finish();r.comms.advance(.4);
  assert.equal(r.comms.onAir.takeId,'raven-t14');tick(r,1);assert.equal(r.status,'active');
  finish();r.comms.advance(.4);tick(r,1);assert.equal(r.status,'won');
});

test('scan hints follow field readiness and actual holds while repair hints are limited to two low AP visits',()=>{
  const r=launch(),w=stage.waves[0];place(r,w.card);tick(r,2);
  assert.equal(r.interaction,null);
  for(const id of w.targets)damage(r,id);
  tick(r,1);assert.equal(r.interaction.action,'scan');
  tick(r,10,held());assert.ok(Math.abs(r.interaction.progress-(10/60)/.35)<1e-8);
  tick(r,10,held());assert.ok(!r.scanWaveId);
  tick(r,1,held());assert.equal(r.scanWaveId,w.id);assert.equal(r.interaction,null);
  tick(r,49);
  for(let i=0;i<3;i++){
    r.actor.hp=r.actor.maxHp*.35;tick(r,1);
    assert.equal(r.interaction?.action,i<2?'repair':undefined);
    if(i<2){tick(r,1,{...idleInput(),repair:true});assert.equal(r.interaction,null);}
    r.actor.hp=r.actor.maxHp;tick(r,1);
  }
});

test('completion offers return before closing radio and advances within six seconds of its natural end',()=>{
  const run=launch();
  run.comms.queue.length=0;
  run.win();
  assert.equal(run.interaction.action,'return');
  let finish;
  run.comms.play=(_call,start,ended)=>{start(10);finish=ended;};
  run.comms.advance(0);finish();run.comms.advance(.35);
  run.comms.advance(0);assert.equal(run.comms.onAir.takeId,'raven-t14');
  const ended=run.comms.time;
  finish();
  run.radio('relic-home');
  for(let n=0;n<366&&run.status==='active';n++){run.comms.advance(1/60);tick(run,1);}
  assert.equal(run.status,'won');
  assert.ok(run.comms.time-ended>=5.80&&run.comms.time-ended<=6);
  assert.equal(run.comms.onAir.takeId,'raven-relic-home');
});

function damagedScout(){
  const r=launch(),wave=stage.waves[0];
  place(r,wave.card);tick(r,2);
  for(const id of wave.targets)damage(r,id);
  r.actor.hp=r.actor.maxHp*.35;tick(r,1);
  assert.equal(r.interaction.action,'scan');
  return {r,wave,kits:r.actor.repair};
}

test('a scan hold blocks repair on the scan frame and the next release frames',()=>{
  const {r,wave,kits}=damagedScout();
  tick(r,20,held());assert.notEqual(r.scanWaveId,wave.id);
  tick(r,1,held({repair:true}));assert.equal(r.scanWaveId,wave.id);assert.equal(r.actor.repair,kits);
  for(let i=0;i<4;i++){
    tick(r,1,held({interactHeld:false,repair:true}));assert.equal(r.actor.repair,kits);
  }
});

test('a short interaction tap repairs without scanning',()=>{
  const {r,wave,kits}=damagedScout();
  tick(r,5,held());tick(r,1,held({interactHeld:false,repair:true}));
  assert.notEqual(r.scanWaveId,wave.id);assert.equal(r.actor.repair,kits-1);
});

test('a fresh tap after the scan guard expires repairs',()=>{
  const {r,wave,kits}=damagedScout();
  tick(r,21,held());assert.equal(r.scanWaveId,wave.id);
  tick(r,10,held({interactHeld:false}));assert.equal(r.actor.repair,kits);
  tick(r,3,held());tick(r,1,held({interactHeld:false,repair:true}));
  assert.equal(r.actor.repair,kits-1);
});

test('icons map actual keyboard, remapped mouse, standard pad, Quest and touch controls',()=>{
  const bindings=defaultBindings(true),scan={action:'scan',seconds:.35,held:true,progress:.47};
  for(const [device,control] of [['key','G'],['pad',13],['xr','X'],['touch','scan']]){
    const icon=interactionIcon(scan,device,bindings);assert.equal(icon.control,control);assert.equal(iconProgress(icon,99,true),.47);
  }
  bindings.key.scan=['Mouse2'];assert.equal(interactionIcon(scan,'key',bindings).device,'mouse');
  assert.equal(interactionIcon({action:'repair'},'xr',bindings).hand,'left');
  assert.equal(interactionIcon({action:'confirm'},'xr',bindings).control,'trigger');
  assert.equal(interactionIcon(null,'touch',bindings),null);
});

test('only a manual supply port requests input before its docking dwell',()=>{
  const r=launch(),a=r.actor;
  a.hp*=.7;
  const port={id:'manual',x:a.x,z:a.z,height:a.y,vertical:4,radius:7,repair:.3,seconds:.8,manual:true};
  r.stage={...r.stage,services:[port]};
  advanceService(r,.9);assert.equal(r.interaction?.action,'supply');assert.equal(r.claimedServices.size,0);
  r.interactPressed=true;advanceService(r,.1);r.interactPressed=false;
  assert.equal(r.interaction,null);advanceService(r,.7);assert.ok(r.claimedServices.has(port.id));
  r.stage.services=[{...port,id:'auto',manual:false}];a.hp*=.7;
  advanceService(r,.8);assert.ok(r.claimedServices.has('auto'));assert.equal(r.interaction,null);
});

test('LOCK LOST stays below the bore and clears all four ammo, boss, radio and AP/EN reservations',()=>{
  const overlaps=([x,y,w,h],[a,b,c,d])=>x<a+c&&x+w>a&&y<b+d&&y+h>b;
  for(const box of [visorLayout({width:1280,height:720}),visorLayout({width:896,height:414},{touch:true,radioRadar:true}),cockpitLayout]){
    const {x,y,rect}=lockLostLayout(box);
    assert.equal(x,400);assert.ok(y>250);
    const reserved=box.footprints.filter(f=>['weapon','threats','ally','enemy','vitals'].includes(f.kind));
    assert.equal(reserved.filter(f=>f.kind==='weapon').length,4);
    for(const item of reserved)assert.ok(!overlaps(rect,item.rect),JSON.stringify(item));
  }
});
