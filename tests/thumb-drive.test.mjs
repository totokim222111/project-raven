import {test} from 'node:test';
import assert from 'node:assert/strict';
import {linkedFire} from '../dist/src/engine/armament.mjs';
import {defaultBindings} from '../dist/src/engine/bindings.mjs';
import {Controls} from '../dist/src/engine/input.mjs';
import {ThumbDrive} from '../dist/src/engine/thumb-drive.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import edition from '../dist/src/raven/edition.mjs';

const dt=1/60;
function trial(){
  const stage={...edition.stages[1],blocks:[],groundEntry:()=>Infinity};
  const r=new ContractSortie(stage,outfit(freshProfile()));
  Object.assign(r.actor,{x:0,y:50,z:0});r.units=[];
  r.spawnFlight({id:'touch',units:[{id:'front',type:'spam',x:0,z:-53,altitude:50}]});
  const t=r.units[0];t.y=r.actor.y+r.frame.sightHeight-t.center;
  r.movePlayer=()=>{};r.enemy=()=>{};r.progress=()=>{};
  for(let i=0;i<100;i++)r.updateLock(idleInput(),dt);
  assert.equal(r.fireControl.phase,'ready');
  return r;
}
test('a held aim in range fires the starter carbine but never spends a missile or swings',()=>{
  const r=trial(),counts=r.mounts.map(m=>m.remaining);
  r.step({...idleInput(),linkHands:true},dt);
  assert.equal(r.linkedHandsMask,1);
  assert.ok(r.mounts[0].remaining<counts[0]);
  assert.deepEqual(r.mounts.slice(1).map(m=>m.remaining),counts.slice(1));
  const target=r.target,hp=target.hp;
  assert.ok(r.projectiles.length>0);
  for(let n=0;n<36;n++)r.flyShots(dt);
  assert.ok(target.hp<hp);
});
test('losing the sight in the current step vetoes linked fire before consuming ammo',()=>{
  const r=trial(),before=r.mounts[0].remaining;
  r.step({...idleInput(),linkHands:true,lookX:1.2},dt);
  assert.equal(r.linkedHandsMask,0);
  assert.equal(r.mounts[0].remaining,before);
});
test('link skips out of range, cover, pending lock, friendly, scripted and busy states',()=>{
  const r=trial(),i=idleInput();
  Object.defineProperty(r,'cinematic',{value:{},configurable:true});
  assert.equal(linkedFire(r,i),0);
  delete r.cinematic;
  for(const [object,key,value] of [
    [r,'targetDistance',r.frame.weapons[0].effectiveRange+.01],
    [r,'occluded',.01],[r.fireControl,'phase','tracking'],[r.fireControl,'id','other'],
    [r.fireControl,'missing',.05],[r,'arrival',{}],[r,'combatComplete',true],
    [r.actor,'ab',true],[r.actor,'stagger',.1],[i,'qb',true],[i,'scan',true],[i,'interactHeld',true],
    [r.target,'faction','ally'],[r.target,'faction','neutral'],[r.target,'inbound',true],
    [r.mounts[0],'remaining',0],[r.mounts[0],'mode','reload']
  ]){
    const old=object[key];object[key]=value;
    assert.equal(linkedFire(r,i),0,key);assert.ok(!i.fire.some(Boolean),key);object[key]=old;
  }
});
test('only conventional fitted hands can be linked, even with a camera hold',()=>{
  const r=trial(),gun=r.frame.weapons[0],other={...gun};
  r.frame.weapons[1]=other;r.mounts[1]={...r.mounts[0]};
  const i=idleInput();assert.equal(linkedFire(r,i),3);
  assert.deepEqual(i.fire,[true,true,false,false]);
  for(const part of [{action:'blade'},{action:'seeker'},{salvoSeconds:.4},{part:{charged:4}}]){
    r.frame.weapons[1]={...other,...part};
    assert.equal(linkedFire(r,idleInput()),1);
  }
});
function setup(t){
  const old=globalThis.window,oldHeight=globalThis.innerHeight,oldWidth=globalThis.innerWidth;globalThis.innerWidth=844;
  globalThis.window={addEventListener(){},dispatchEvent(){}};globalThis.innerHeight=390;
  t.after(()=>{
    if(old)globalThis.window=old;else delete globalThis.window;
    if(oldWidth==null)delete globalThis.innerWidth;else globalThis.innerWidth=oldWidth;
    if(oldHeight==null)delete globalThis.innerHeight;else globalThis.innerHeight=oldHeight;
  });
  const el=(data={})=>({
    dataset:data,firstElementChild:{style:{}},querySelector(){return this.firstElementChild},classList:{add(){},remove(){}},
    addEventListener(){},setPointerCapture(){},toggleAttribute(){},setAttribute(){},removeAttribute(){},
    closest(){return this},getBoundingClientRect:()=>({width:100,height:100,left:0,top:0,right:100,bottom:100})
  });
  const glass=el();glass.closest=()=>null;
  const keys=Object.fromEntries(['ab','boost','fly','qb','lock','cycle','scan','repair','auto','w0','w1','w2','w3'].map(act=>[act,el({act})]));
  const input={touch:{...el(),querySelectorAll:sel=>sel==='[data-act]'?Object.values(keys):[]},
    held:new Map(),pulses:new Set(),host:glass,touchAxes:{move:[0,0],aim:[0,0]},look:[0,0],edges:{},active:true,device:'touch',
    aim(x,y,gain){this.look[0]+=x*gain;this.look[1]-=y*gain;},
    pressAction(name){this.pulses.add(name)},edge(name){this.edges[name]=true}};
  const d=new ThumbDrive(input);
  const pointer=(target,pointerId,timeStamp,clientX=50,clientY=50)=>({
    pointerType:'touch',pointerId,target,timeStamp,clientX,clientY,preventDefault(){}
  });
  return {d,glass,...keys,input,pointer};
}
test('any left or right touch starts centered, analog tilt persists until recentered or released',t=>{
  const {d,glass,input,pointer}=setup(t);
  d.begin(pointer(glass,1,10,100,110));d.begin(pointer(glass,2,12,690,190));
  d.move(pointer(glass,1,20,104,110));assert.deepEqual(input.touchAxes.move,[0,0]);
  d.move(pointer(glass,1,60,120,110));d.move(pointer(glass,2,68,690,110));
  assert.ok(input.touchAxes.move[0]>.7&&input.touchAxes.move[0]<.85);
  const axis=input.touchAxes.move[0];
  d.sample(idleInput(),{},.45);
  assert.equal(input.touchAxes.move[0],axis);assert.ok(input.touchAxes.aim[1]<-.99);
  d.move(pointer(glass,1,250,100,110));assert.deepEqual(input.touchAxes.move,[0,0]);
  assert.ok(input.touchAxes.aim[1]<-.99);
  d.release(2);assert.deepEqual(input.touchAxes.aim,[0,0]);
});
test('crossing the center does not exchange hands or press a key under the finger',t=>{
  const {d,glass,input,pointer,fly,ab}=setup(t);
  d.begin(pointer(glass,1,1,391,120));d.begin(pointer(glass,2,2,489,130));
  d.move(pointer(fly,1,14,780,320));d.move(pointer(ab,2,20,32,320));
  assert.ok(input.touchAxes.move[0]>.8&&input.touchAxes.aim[0]<-.8);
  assert.equal(input.pulses.size,0);assert.equal(input.held.size,0);
});
test('all flight controls keep the pressed action and its side until lift, even across other keys',t=>{
  const f=setup(t),{d,input,pointer}=f;
  for(const act of ['w0','w1','w2','w3','ab','boost','repair','qb','lock','fly','scan','cycle']){
    const left=['w1','w3','ab','boost','repair'].includes(act);
    const key=f[act],axis=left?'move':'aim';
    d.begin(pointer(key,1,10,330,204));
    assert.deepEqual(input.touchAxes[axis],act==='boost'?[0,-1]:[0,0],act);
    d.move(pointer(f.qb,1,20,365,204));
    assert.ok(input.touchAxes[axis][0]>.7,act);assert.equal(input.held.get(1),act);
    assert.equal(input.pulses.size,act==='boost'?0:1);
    assert.equal(input.pulses.has(act),act!=='boost');
    d.move(pointer(key,1,80,330,204));assert.deepEqual(input.touchAxes[axis],[0,0]);
    assert.equal(input.held.get(1),act);d.release(1);
    assert.equal(input.held.size,0);
  }
});
function flight(t){
  const f=setup(t),{input,d}=f;
  Object.assign(input,{thumbs:d,bindings:defaultBindings(),keys:new Set(),xr:{},
    pad:{held:new Set(),move:[0,0],look:[0,0]},pressAction:Controls.prototype.pressAction});
  const r=new ContractSortie({...edition.stages[1],blocks:[]},outfit(freshProfile()));
  r.actor.glide=false;
  const sample=()=>Controls.prototype.sample.call(input,dt,r);
  return {...f,r,sample};
}
test('a short directional touch restores cruise once, with no AB, QB or extra EN use',t=>{
  const {d,glass,pointer,r,sample}=flight(t),a=r.actor,en=a.en;
  d.begin(pointer(glass,1,1));
  d.move(pointer(glass,1,2,53,46));
  assert.equal(sample().boost,false);
  d.move(pointer(glass,1,3,56,42));
  for(let n=0;n<36;n++){
    const i=sample();
    assert.equal(i.boost,n===0);assert.ok(!i.ab&&!i.qb);
    assert.ok(Math.abs(i.x/i.z-.75)<1e-8);
    assert.ok(Math.hypot(i.x,i.z)>.60&&Math.hypot(i.x,i.z)<.7);
    r.movePlayer(i,dt);assert.equal(a.glide,true);
  }
  assert.equal(a.en,en);assert.ok(Math.hypot(a.vx,a.vz)>.57*r.frame.speed);
  d.release(1);assert.equal(sample().x,0);assert.equal(sample().z,0);
});
test('hold glide for forward, steer, re-center and cancel without toggling walk or stealing another thumb',t=>{
  const {d,boost,glass,pointer,r,sample}=flight(t);
  r.actor.glide=true;
  d.begin(pointer(boost,1,0));d.move(pointer(boost,1,2,52,50));
  let i=sample();assert.equal(i.z,1);assert.equal(i.boost,false);
  d.move(pointer(boost,1,3,100,50));i=sample();assert.equal(i.x,1);assert.equal(i.z,0);
  d.move(pointer(boost,1,4));assert.equal(sample().z,0);
  d.release(1);d.begin(pointer(glass,2,9));d.begin(pointer(boost,3,10));
  assert.equal(sample().z,0);
  d.clear();d.begin(pointer(boost,4,12));assert.equal(sample().z,1);
  d.clear();assert.equal(sample().z,0);assert.equal(sample().boost,false);
});
test('left trigger can glide, aim alone stays precise, handoff keeps pad, key and XR analog inputs',t=>{
  const {d,w3,glass,pointer,input,sample}=flight(t);
  d.begin(pointer(glass,1,1,642,120));d.move(pointer(glass,1,2,650,120));
  d.begin(pointer(w3,2,3));d.move(pointer(w3,2,4,56,50));
  let i=sample();assert.equal(i.boost,false);assert.equal(i.x,0);
  assert.ok(i.lookStick[0]>0&&i.lookStick[0]<.12);
  d.move(pointer(w3,2,5,58,50));i=sample();
  assert.ok(i.x>.6&&i.fire[3]&&i.boost);
  Controls.prototype.usePad.call(input);input.pad.move=[.17,0];i=sample();
  assert.equal(i.x,.17);assert.ok(!i.boost&&!i.fire[3]);
  input.pad.move=[0,0];input.device='key';input.bindings.key.forward=['KeyW'];input.keys.add('KeyW');
  i=sample();assert.equal(i.z,1);assert.equal(i.boost,false);
  input.keys.clear();input.device='touch';input.immersive=true;input.xr={x:.12};
  i=sample();assert.equal(i.x,.12);assert.equal(i.boost,false);
});
test('both hands can operate weapons and sticks at the same time',t=>{
  const {d,w3,w2,input,pointer}=setup(t);
  d.begin(pointer(w3,2,3));d.begin(pointer(w2,3,4));
  d.move(pointer(w3,2,6,10,50));d.move(pointer(w2,3,7,50,19));
  assert.ok(input.touchAxes.move[0]<-.9&&input.touchAxes.aim[1]<-.6);
  assert.equal(input.held.get(2),'w3');assert.equal(input.held.get(3),'w2');
  d.release(2);assert.equal(input.held.get(3),'w2');assert.ok(input.touchAxes.aim[1]<-.6);
  d.clear();assert.equal(input.held.size,0);
});
test('a hold never fires by default and a new trigger never inherits a previous heading',t=>{
  const {d,glass,w1,input,pointer}=setup(t);
  d.begin(pointer(glass,1,10));d.move(pointer(glass,1,32,120,50));
  d.release(1,pointer(glass,1,38));d.begin(pointer(w1,2,50));
  assert.deepEqual(input.touchAxes.move,[0,0]);
  d.release(2);d.begin(pointer(glass,4,250,470,140));const i=idleInput();d.sample(i,{},.5);
  assert.ok(!i.linkHands);
});
test('opted-in stationary hold respects delay and a pan cannot become a shot',t=>{
  const {d,glass,pointer}=setup(t);d.setLink(true);
  d.begin(pointer(glass,1,10,560,50));let out=idleInput();
  for(let n=0;n<16;n++)d.sample(out,{},dt);assert.ok(!out.linkHands);
  d.sample(out,{},dt);assert.ok(out.linkHands);
  d.move(pointer(glass,1,30,620,50));out=idleInput();d.sample(out,{},1);
  assert.ok(!out.linkHands);d.setLink(false);
});
test('manual hold is exclusive, pointer loss and pad handoff cancel pending charges',t=>{
  const {d,w2,w3,pointer,input}=setup(t);
  const mounts=Array.from({length:4},()=>({charge:.4,pressed:.2,salvo:{}})),out=idleInput();
  d.begin(pointer(w2,2,2));d.begin(pointer(w3,3,10));d.sample(out,{mounts},.5);
  assert.ok(!out.linkHands);
  d.release(2);assert.deepEqual(mounts[2],{charge:0,pressed:0,salvo:null});
  assert.equal(mounts[3].charge,.4);
  d.clear();assert.deepEqual(mounts[3],{charge:0,pressed:0,salvo:null});
  assert.equal(input.held.size,0);input.device='pad';d.begin(pointer(w2,5,35));assert.equal(d.hands.size,0);
});


test('touch AUTO uses current lock, fires the charged pod and gives manual inputs priority',()=>{
  const r=trial(),m=r.mounts[2],t=r.target;
  const sample=extra=>({...idleInput(),touchPilot:true,touchAuto:true,...extra});
  m.auto={id:t.id,full:true,n:4,time:3};
  const before=r.mounts.map(m=>m.remaining);
  r.step(sample(),dt);
  assert.equal(r.touchFireMask,5);
  assert.ok(r.mounts[0].remaining<before[0]);
  assert.equal(r.mounts[1].remaining,before[1]);
  assert.equal(m.remaining,before[2]-4);
  assert.ok(!r.swings.some(Boolean)&&!r.braces.some(Boolean));
  for(const extra of [{touchAuto:false},{touchPilot:false},{xrInput:true},{qb:true},{ab:true},{scan:true},
      {fire:[true,false,false,false]},{lookX:1.3}]){
    const fresh=trial();fresh.step(sample(extra),dt);
    assert.equal(fresh.touchFireMask,0,JSON.stringify(extra));
  }
});
test('touch AUTO never initiates melee, a firing stance, guard, empty fists or a stale missile salvo',()=>{
  const r=trial(),m=r.mounts[2];
  const fire=()=>r.touchVolley(idleInput());
  for(const action of ['blade','lash','smash','nova','rail','beam','wave','shield']){
    r.frame.weapons[0].action=action;
    assert.equal(fire(),0,action);
  }
  m.auto={id:'stale',n:4,full:true};assert.equal(fire(),0);
  m.auto={id:r.target.id,n:2,full:false};assert.equal(fire(),0);
  r.frame.weapons[0].action='burst';
  r.targetDistance=105;assert.equal(fire(),0);
  r.targetDistance=12;r.occluded=.01;assert.equal(fire(),0);
  r.occluded=0;Object.defineProperty(r,'emptyHands',{value:true});assert.equal(fire(),0);
});
test('armed touch LOCK reacquires when movement alone returns a visible contact to the sight',()=>{
  const r=trial(),t=r.target;
  const tick=i=>r.updateLock({...idleInput(),touchPilot:true,...i},dt);
  t.x=200;tick({lock:true});assert.equal(r.target,null);assert.ok(r.hard);
  t.x=0;r.visible=()=>false;tick();assert.equal(r.target,null);
  r.visible=()=>true;tick();assert.equal(r.target,t);
  tick({lock:true});assert.ok(!r.hard);
  t.x=44;tick({lock:true});assert.equal(r.target,t);
  t.x=200;tick();assert.equal(r.target,null);
  t.x=44;tick({cycle:1});assert.equal(r.target,t);
});

test('AUTO changes only on deliberate tap, never on drag, lost capture, XR or a gamepad',t=>{
  const {d,auto,qb,input,pointer}=setup(t);
  const down=id=>d.begin(pointer(auto,id,10,120,180));
  const sample=()=>{const i=idleInput();d.sample(i,{},dt);return i};
  down(1);d.release(1);assert.ok(!sample().touchAuto);
  down(2);d.move(pointer(auto,2,35,120,120));
  assert.ok(input.touchAxes.move[1]<-.5);
  d.release(2,pointer(auto,2,40,120,120));assert.ok(!sample().touchAuto);
  down(3);d.release(3,pointer(auto,3,50,120,180));
  assert.ok(sample().touchAuto);assert.equal(auto.firstElementChild.textContent,'ON');
  d.begin(pointer(qb,4,60,680,240));d.move(pointer(qb,4,70,720,240));
  const i={...idleInput(),lookStick:[1,0]};d.sample(i,{},dt);
  assert.equal(i.lookStick[0],0);assert.ok(input.touchAxes.aim[0]>.5);
  d.clear();down(5);d.release(5,pointer(auto,5,90,120,180));
  assert.ok(!sample().touchAuto);
  input.immersive=true;down(6);assert.equal(d.hands.size,0);
  input.immersive=false;input.device='pad';down(7);assert.equal(d.hands.size,0);
});

test('AUTO badge eligibility follows fitted weapons through reload, depletion and resupply',()=>{
  const r=trial(),slots=()=>r.frame.weapons.map((_,n)=>r.canAutoFire(n));
  assert.deepEqual(slots(),[true,false,true,false]);
  r.targetId=null;
  Object.assign(r.mounts[0],{mode:'reload',loaded:0,cool:.7});
  r.mounts[2].auto=null;
  assert.deepEqual(slots(),[true,false,true,false]);
  r.mounts[0].mode='vent';
  assert.equal(r.canAutoFire(0),true);
  Object.assign(r.mounts[0],{remaining:0,mode:'empty'});
  assert.deepEqual(slots(),[false,false,true,false]);
  Object.assign(r.mounts[0],{remaining:30,mode:'ready',loaded:20,cool:0});
  assert.equal(r.canAutoFire(0),true);
  for(const action of ['blade','lash','smash','nova','beam','rail','wave','shield']){
    r.frame.weapons[0].action=action;
    assert.equal(r.canAutoFire(0),false,action);
  }
  r.frame.weapons[0].action='burst';
  Object.defineProperty(r,'emptyHands',{value:true});
  assert.deepEqual(slots(),[false,false,true,false]);
});
