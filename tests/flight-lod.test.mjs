import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {frames,ravenFrames} from '../dist/src/content/frames.mjs';
import {Sortie,idleInput} from '../dist/src/engine/combat.mjs';
import {boostSpeed,enemySpeed} from '../dist/src/engine/assault-drive.mjs';
import {flyEnemy} from '../dist/src/engine/enemy-flight.mjs';
import {stage5,grokRushSpeed,trainCruiseSpeed,terminalSeconds} from '../dist/src/raven/stage05.mjs';
import {railMetres,trainInitialStation,trainTerminalStation,highwayLength,highwayPoint} from '../dist/src/raven/highway-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {catalog} from '../dist/src/raven/parts.mjs';
import {incomingThreat} from '../dist/src/raven/incoming.mjs';
const three=new URL('../dist/vendor/three.module.js',import.meta.url).href;
registerHooks({resolve:(specifier,context,next)=>specifier==='three'?{url:three,shortCircuit:true}:next(specifier,context)});
const T=await import('three');
const {approachDetail,lodWeight,opaqueDetail}=await import('../dist/src/raven/scenery-lod.mjs');
const {kitSilhouettes,kitSilhouetteMaterial}=await import('../dist/src/raven/field-building-kits.mjs');

const dt=1/60,close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const flat={id:'flight-test',episode:1,seed:2,start:{x:0,z:0},waves:[],blocks:[],
  limits:{x:3000,z:3000,ceiling:900},win:{kills:999},groundHeight:()=>0,groundEntry:()=>Infinity};
const fit=(parts={})=>{
  const p=freshProfile();
  Object.assign(p.assembly,parts);
  return outfit(p);
};

test('Raven retains the 70 percent movement scale and caps TPS-10 at starter speed with every frame build',()=>{
  for(const [id,f] of Object.entries(frames)){
    const r=ravenFrames[id];
    close(r.speed,f.speed*.7);close(r.assaultSpeed,boostSpeed(r.speed,f.assaultSpeed*.7));
  }
  const choices=slot=>[null,...Object.values(catalog).filter(p=>p.allowed.includes(slot)).map(p=>p.id)];
  const authored={'tps-02':34.5,'tps-06':37.5};
  for(const booster of choices('booster'))for(const legs of choices('legs'))for(const core of choices('core')){
    const f=fit({booster,legs,core});
    const expected=booster==='tps-10'||booster==='tps-14'||booster==='tps-16'||booster==='tps-20'||booster==='tps-22'||booster==='tps-24'?21.70:((authored[booster]??31)+(legs==='lg-03'?2.5:legs==='lg-07'?2.75:0))*.7;
    close(f.speed,expected*(legs==='tk-07'?.64:1));
    if(legs==='tk-07')assert.ok(f.speed<=21.70&&f.assaultSpeed<=43.40&&f.qb.speed<=43.40);
    assert.ok(f.speed<=31*.7*1.35,`${booster}/${legs} base ${f.speed} stays within 35% of the starter`);
    for(const pose of [-.72,0,.76]){
      const r=new Sortie('commander',{},flat,null,f);
      Object.assign(r.actor,{y:85,vy:pose<0?-30:19});
      r.view.pitch=pose;
      for(let n=0;n<140;n++){
        const input={...idleInput(),z:1,lookX:n>85?.01:0,ab:n===0,qb:n===116,fly:pose>0&&n>76};
        r.step(input,dt);
        const a=r.actor;
        if(a.ab||a.abPhase==='charge'||a.poweredClimb||a.qb>0||n===116)
          assert.ok(Math.hypot(a.vx,a.vy,a.vz)<=f.speed*2+1e-7,`${booster}/${legs}/${core} ${n}`);
      }
    }
  }
});

test('Raven enemy flight caps diagonal evasion and keeps Grok’s rush at 70 percent attack speed',()=>{
  const r=new Sortie('commander',{},flat,null,fit());
  r.spawnFlight({id:'foes',units:['drone','spam','bulwark'].map((type,i)=>({id:type,type,x:(i-1)*48,z:-60,altitude:40}))});
  for(const u of r.units){
    close(enemySpeed(u),u.spec.speed*.7);
    close(enemySpeed(u,500),u.spec.speed*1.4);
    Object.assign(u.flight,{dash:.8,dashX:.6,dashZ:.8,climb:.8,clearance:95});
  }
  for(let n=0;n<65;n++)for(const u of r.units){
    const {x,y,z}=u;
    flyEnemy(r,u,dt);
    assert.ok(Math.hypot(u.x-x,u.y-y,u.z-z)/dt<=enemySpeed(u,Infinity)+1e-7);
  }
  close(grokRushSpeed,145*.7);
});

test('train cruises at 82.5 percent of starter AB and reaches the portal after 180 seconds of braking and crawl',()=>{
  const f=fit(),r=new ContractSortie(stage5,f),p=highwayPoint(805),a=r.actor;
  Object.assign(a,{x:p.x,z:p.z,y:p.height});
  stage5.mission.afterMove(r);
  stage5.mission.update(r);
  close(r.train.nose,trainInitialStation);
  close(trainCruiseSpeed/f.assaultSpeed,.825);
  const initial=r.train.nose;
  for(let n=0;n<60;n++)stage5.mission.beforeMove(r,idleInput(),dt);
  close(railMetres(r.train.nose)-railMetres(initial),trainCruiseSpeed);
  while(r.train.nose<trainTerminalStation)stage5.mission.beforeMove(r,idleInput(),dt);
  const initialAge=r.train.brakingAge;
  let elapsed=0;
  while(r.train.nose<highwayLength&&elapsed<181){
    stage5.mission.beforeMove(r,idleInput(),dt);
    elapsed+=dt;
  }
  assert.equal(r.train.nose,highwayLength);
  close(r.train.brakingAge,terminalSeconds);
  assert.ok(Math.abs(elapsed+initialAge-terminalSeconds)<=dt+1e-7);
});

test('dangerous bolts and steering missiles preserve time from warning to the latest successful side QB',t=>{
  function sample(newFlight,homing,reaction){
    const f=newFlight?fit():frames.commander,r=new Sortie('commander',{},newFlight?{...flat,ravenLook:{}}:flat,null,f);
    const a=r.actor,weapon=homing?{turnRate:1.8,ignition:.12,steering:3.8,blastRadius:4}:null;
    r.shot('enemy',{x:0,y:a.center,z:-60},{x:0,y:0,z:1},120,600,180,125,'enemy',homing?a.id:null,0,0,weapon);
    let first=null;
    for(let frame=0;r.projectiles.length&&frame<250;frame++){
      const warning=incomingThreat(r);
      if(warning&&first===null)first=frame;
      const qb=first!==null&&frame-first===reaction;
      r.step({...idleInput(),qb,x:qb?1:0},dt);
    }
    return {safe:a.hp===a.maxHp,first};
  }
  for(const homing of [false,true]){
    const measures=[false,true].map(fitted=>{
      const hit=sample(fitted,homing,Infinity);
      assert.equal(hit.safe,false);assert.notEqual(hit.first,null);
      let latest=-1;
      for(let frames=0;frames<135;frames++)if(sample(fitted,homing,frames).safe)latest=frames;
      return latest;
    });
    assert.ok(measures[1]>=measures[0]&&measures[0]>=0,JSON.stringify({homing,measures}));
    t.diagnostic(`F1_EVADE ${homing?'missile':'bolt'} ${measures.map(n=>(n*dt).toFixed(3)).join(' -> ')} s`);
  }
});

test('silhouettes cover every kit placement and the LOD choice is shared by both eyes',()=>{
  const g=new T.BoxGeometry(8,8,8),look={fog:0x263849,ground:0x222831,fade:.001};
  const rows=[0,240,620,1250].map(z=>({matrix:new T.Matrix4().makeTranslation(0,0,z)}));
  const silhouette=kitSilhouettes('warehouse',g,rows,kitSilhouetteMaterial(look));
  assert.equal(silhouette.count,rows.length);
  assert.ok(silhouette.geometry.getAttribute('lodCoverage').array.every(n=>n===1));

  const surfaces=new Set(),material=new T.MeshStandardMaterial(),near=new T.Mesh(g,material),far=new T.Mesh(g,material);
  const blend=opaqueDetail([near,far],surfaces,'landmarkPoint');
  const program={uniforms:{},fragmentShader:'#include <opaque_fragment>'};
  near.material.onBeforeCompile(program);
  assert.match(program.fragmentShader,/lodNoise\(landmarkPoint\)/);
  assert.doesNotMatch(program.fragmentShader,/gl_FragCoord|cameraPosition|frameIndex/);
  let previous=0;
  // At starter AB speed a 30 m band is traversed in about 0.7 seconds.
  for(let n=0;n<=45;n++){
    const next=approachDetail(previous,lodWeight(110-n*43.4*dt,95,30),dt);
    blend.set(next);
    assert.ok(near.visible||far.visible);
    assert.ok(next-previous<=dt/.45+1e-9);
    assert.equal(program.uniforms.detailCoverage.value,next);
    previous=next;
  }
  assert.equal(previous,1);
});

test('even a charged weapon drive shares the powered speed cap across simulation steps',()=>{
  const f=fit({la:'jb-06'}),lance=f.weapons[1];
  lance.driveDistance=lance.part.chargedDrive;
  const r=new Sortie('commander',{},flat,null,f);
  let peak=0;
  for(let n=0;n<190;n++){
    const input=idleInput();
    input.fire[1]=n===0;
    r.step(input,dt);
    peak=Math.max(peak,r.actor.speedMps);
  }
  assert.equal(r.shots[1],1);
  assert.ok(peak>0&&peak<=f.speed*2+1e-7,peak);
  close(-r.actor.z,lance.part.chargedDrive);
});

test('powered movement over a ramp also includes the support surface rise in its speed cap',()=>{
  const f=fit(),run=new Sortie('commander',{},{
    ...flat,ramps:[],groundHeight:(x,z)=>Math.max(0,-z*.11),
  },null,f);
  for(let n=0;n<180;n++){
    run.step({...idleInput(),z:1,ab:n===0,qb:n===120},dt);
    if(run.actor.ab||run.actor.qb>0)assert.ok(run.actor.speedMps<=f.speed*2+1e-7);
  }
  assert.ok(run.actor.y>5);
});
