import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {forecastSweep} from '../dist/src/engine/melee-sweep.mjs';
import {carryStroke,discharge,lightCasting} from '../dist/src/render/ignition.mjs';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {catalog}=await import('../dist/src/raven/parts.mjs');
const load=T.TextureLoader.prototype.load;
T.TextureLoader.prototype.load=()=>new T.Texture();
const {mountFieldCasing}=await import('../dist/src/raven/field-casings.mjs');
T.TextureLoader.prototype.load=load;
const {ContractSortie,outfit,salvoTrigger}=await import('../dist/src/raven/sortie.mjs');
function equip(id){
  const p=freshProfile();p.assembly.la=id;
  return new ContractSortie(stages[0],outfit(p));
}
function run(r,fn,hz=60){
  let last,started=false;
  const pt=new T.Vector3(),a=r.actor;
  for(let i=0;i<hz*4;i++){
    pt.set(a.x,a.y,a.z);
    r.step(salvoTrigger(r,{...idleInput(),fire:[false,i<2,false,false]}),1/hz);
    assert.ok(pt.distanceTo(a)*hz<=r.frame.speed*2+.0001);
    if(r.swings[1]){started=true;last=r.swings[1];fn?.(last);}
    else if(started)return last;
  }
  assert.fail('did not complete a stroke');
}
test('Return Line | powered step transfers reach to the chassis and obeys the same movement limit',()=>{
  const weapons=Object.values(catalog).filter(p=>['blade','pile','lash','lance'].includes(p.kind));
  assert.ok(weapons.length>=13);
  for(const p of weapons){
    const r=equip(p.id),a=r.actor,z=a.z;
    const phases=new Set();
    let forecast;
    const s=run(r,s=>{
      phases.add(s.phase);
      if(!forecast)forecast=forecastSweep(r,s);
    });
    assert.ok(s.installed&&s.partId===p.id);
    assert.deepEqual([...phases],['windup','drive','active','recover']);
    assert.ok(s.travel>6&&Math.abs(z-a.z-s.travel)<.003,p.id);
    assert.ok(Math.abs(s.maxTravel+s.reach-p.maxRange)<.001,p.id);
    assert.ok(Math.abs(forecast.at(-1).points[0].z-a.z)<.018,[p.id,a.z,forecast.at(-1).points[0].z]);
  }
});
test('Return Line | paired igniters move with the wrist and the first core segment begins on the casting',()=>{
  for(const id of ['jb-01','jb-02','jb-03','jb-04','jb-05','jb-06','jb-08','jb-10','jb-11','jb-12','jb-13','jb-14']){
    const r=equip(id),hand=new T.Group(),arm=new T.Group(),grip=new T.Group();
    arm.add(hand);hand.add(grip);hand.position.set(-1.3,2.33,0);
    grip.position.set(-.14,-.1,-.026);
    const casing=mountFieldCasing(grip,catalog[id],1);
    const offsets=casing.userData.emitters;
    assert.equal(offsets.length,['jb-02','jb-04','jb-05','jb-10'].includes(id)?2:1);
    const rig={grips:[null,grip]},points=[];
    const view={run:r,actors:new Map([['player',rig]]),flares:{add(){}},streaks:{},beams:{}};
    let count=0;
    run(r,s=>{
      if(s.phase!=='active'||s.phaseT<.42||s.phaseT>.58)return;
      arm.position.set(r.actor.x,r.actor.y,r.actor.z);
      arm.rotation.y=.38;
      carryStroke(rig,r.actor);
      points.length=0;
      assert.ok(lightCasting(view,s,discharge(s,{}),(bucket,a,b)=>{
        if(bucket===view.beams)points.push(a.clone());
      },false,false,false));
      for(const port of offsets){
        const pos=casing.localToWorld(new T.Vector3(...port));
        assert.ok(points.some(point=>point.distanceTo(pos)<.0001),[id,s.phaseT,pos,points.length]);
      }
      count++;
    });
    assert.ok(count>0);
  }
});
test('Return Line | a bulkhead arrests both the travel and the live edge at 30, 60, 72 and 120 Hz',()=>{
  for(const hz of [30,60,72,120]){
    const r=equip('jb-01'),a=r.actor;
    const face=a.z-5.5;
    // A free-standing bulkhead. The near runway fixtures of the actual
    // berth can catch the descending tip before it reaches this plane.
    r.stage={...r.stage,solids:[],wire:null,blocks:[...r.stage.blocks,{x:a.x,z:a.z-6,h:9,w:55,d:1}]};
    let hits=0;
    const s=run(r,s=>{
      if(s.phase==='active'){
        const end=s.current.at(-1);
        assert.ok(end.z>=face-.001);
        if(end.blocked){hits++;assert.ok(Math.abs(end.z-face)<.001);}
      }
    },hz);
    assert.ok(hits>0&&s.travel>3.8&&s.travel<4.3);
    assert.ok(a.z>=face+a.radius*.64-.001);
  }
});
test('Return Line | Luna wave steps into both normal and charged releases and pays exactly once',()=>{
  for(const hold of [2,120]){
    const r=equip('jb-07'),z=r.actor.z,fire=[];
    for(let i=0;i<210;i++){
      r.step(salvoTrigger(r,{...idleInput(),fire:[false,i<hold,false,false]}),1/60);
      fire.push(...r.drain().filter(e=>e.type==='fire'));
    }
    assert.equal(r.shots[1],1);
    assert.deepEqual(fire.map(e=>e.count),[hold===2?2:1]);
    assert.ok(r.actor.z<z-6);
    assert.equal(r.swings[1],null);
  }
});
test('Return Line | the held chain ignites but cannot tick a target on the far side of a bulkhead',()=>{
  for(const wall of [true,false]){
    const r=equip('jb-09');
    r.spawnFlight({id:'trial',units:[{type:'spam',id:'training',x:0,z:40}]},null,false);
    const u=r.units[0],hp=u.hp;
    if(wall)r.stage={...r.stage,blocks:[...r.stage.blocks,{x:0,z:45,h:22,w:60,d:2}]};
    assert.ok(r.startSaw(1));
    r.time+=.26;r.advanceSaw();
    assert.equal(r.saw.contacts,wall?0:1);
    assert.equal(r.actor.sawEdge.current.at(-1).blocked,wall);
    if(wall){assert.equal(u.hp,hp);assert.equal(r.actor.sawEdge.current.at(-1).z,46);}
    else assert.ok(u.hp<hp);
    r.endSaw('done');
    assert.equal(r.actor.sawEdge,null);
  }
});

test('Railway | a low stroke from underneath stays in the channel, on deck it rides the apron',()=>{
  const p=freshProfile();p.assembly.la='jb-01';
  for(const top of [true,false]){
    const r=new ContractSortie(stages[6],outfit(p)),a=r.actor;
    Object.assign(a,{x:-2,z:110,y:top?0:-12.1,grounded:true});
    let min=Infinity,peak=-Infinity;
    run(r,s=>{
      if(s.phase!=='active')return;
      for(const point of s.current){min=Math.min(min,point.y);peak=Math.max(peak,point.y);}
    });
    assert.ok(top?min>=.199&&min<.23:min< -11.9&&peak< -3.625,String([top,min,peak]));
  }
});
