import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import {displayMeters,distance,unit,worldMeters} from '../dist/src/engine/space.mjs';
import {steerBossShot,turnProjectile} from '../dist/src/engine/boss-patterns.mjs';
import {firstBerth as outerHarborOp} from '../dist/src/raven/outer-harbor.mjs';
import {operation as leg06Op} from '../dist/src/raven/leg06/mission.mjs';

const dt=1/60;

function makeRun(rs='api-4'){
  const p=freshProfile();
  p.inventory.push(rs);
  p.assembly.rs=rs;
  const run=new ContractSortie(turretTestStage(),outfit(p),null,()=>0);
  run.units.length=0;
  run.actor.x=0;run.actor.y=80;run.actor.z=0;
  return run;
}

test('missiles have differentiated realistic turnRate, maxTurnAngle, seekerFov, and trackingRange exposed in specs',()=>{
  const ids=['plm-03','api-4','api-8','api-6','msl-10','api-12','msl-12','msl-14','msl-18'];
  for(const id of ids){
    const p=catalog[id];
    assert.ok(p.turnRate>=75&&p.turnRate<=132,`${id} turnRate ${p.turnRate} out of fair range`);
    assert.ok(p.maxTurnAngle>=55&&p.maxTurnAngle<=100,`${id} maxTurnAngle ${p.maxTurnAngle}`);
    assert.ok(p.seekerFov>=80&&p.seekerFov<=100,`${id} seekerFov ${p.seekerFov}`);
    assert.ok(displayMeters(p.trackingRange)>=330&&displayMeters(p.trackingRange)<=470,`${id} trackingRange ${displayMeters(p.trackingRange)}`);
    const rows=Object.fromEntries(weaponSpecRows(p).map(r=>[r.key,r]));
    assert.equal(rows.maxTurnAngle.text,`${p.maxTurnAngle}°`,id);
  }
  assert.ok(catalog['plm-03'].turnRate<catalog['api-4'].turnRate,'heavy splash plasma turns slower than micro missile');
  assert.ok(catalog['plm-03'].maxTurnAngle<catalog['msl-12'].maxTurnAngle,'cross-homing allows wider turn arc than plasma');
  assert.ok(catalog['api-4'].trackingRange<catalog['api-12'].trackingRange,'long-range VLS tracks farther than starter micro pod');

  const p=freshProfile();
  p.clearedStages=[1,2,3,4,5,6,7];
  p.inventory.push('plm-03','msl-10');
  p.assembly.rs='api-4';
  const row=partList(p,'assembly','rs').find(r=>r.id==='msl-10')??{id:'msl-10',label:catalog['msl-10'].name};
  const stats=Object.fromEntries(partComparison(p,'assembly','rs',row).stats.map(s=>[s.key,s]));
  assert.equal(stats.maxTurnAngle.current,'72 °');
  assert.equal(stats.maxTurnAngle.candidate,'86 °');
});

test('player missile cuts guidance once cumulative maxTurnAngle is reached instead of looping 180 degrees',()=>{
  const run=makeRun('plm-03');
  const w=run.frame.weapons[2];
  const target={id:'evader',hp:5000,maxHp:5000,x:120,y:80,z:-40,center:2,radius:2,vx:0,vy:0,vz:0,spec:{}};
  run.units.push(target);
  const origin={x:0,y:80,z:0};
  const p=run.shot('player',origin,{x:0,y:0,z:-1},w.velocity,w.damage,w.impact,w.range,w.action,target.id,2,0,w);
  const startDir=unit(p.vx,p.vy,p.vz);
  // Keep target wide off to the right (within seekerFov) so missile keeps turning until maxTurnAngle exhausts.
  for(let i=0;i<240&&p.target;i++){
    const h=unit(p.vx,p.vy,p.vz);
    // Keep target 50 deg right of current missile nose so it never hits seekerFov cutoff first
    const rx=-h.z,rz=h.x;
    target.x=p.x+(h.x*Math.cos(0.85)+rx*Math.sin(0.85))*60;
    target.y=p.y;
    target.z=p.z+(h.z*Math.cos(0.85)+rz*Math.sin(0.85))*60;
    run.flyShots(dt);
  }
  assert.equal(p.target,null,'missile must stop guiding after reaching maxTurnAngle');
  assert.equal(p.guidance,null);
  const endDir=unit(p.vx,p.vy,p.vz);
  const totalDeg=Math.acos(Math.max(-1,Math.min(1,startDir.x*endDir.x+startDir.y*endDir.y+startDir.z*endDir.z)))*180/Math.PI;
  assert.ok(totalDeg<=catalog['plm-03'].maxTurnAngle+0.5,`turned ${totalDeg.toFixed(2)}° > limit ${catalog['plm-03'].maxTurnAngle}°`);
  assert.ok(totalDeg>=catalog['plm-03'].maxTurnAngle-2.0,`turned ${totalDeg.toFixed(2)}° should reach near limit ${catalog['plm-03'].maxTurnAngle}°`);
});

test('seeker breaks lock immediately when target passes behind the missile (no U-turn boomerang)',()=>{
  const p={x:0,y:50,z:-10,vx:0,vy:0,vz:-80,speed:80};
  const behindTarget={x:0,y:50,z:25}; // 180 deg directly behind missile nose!
  const limits={turned:0,maxTurn:70*Math.PI/180,seekerFov:90*Math.PI/180};
  const kept=turnProjectile(p,behindTarget,0.05,limits);
  assert.equal(kept,false,'target behind missile must break seeker lock');
  assert.equal(p.vx,0);assert.equal(p.vz,-80,'velocity must stay straight without curving backward');
});

test('enemy/boss missiles respect trackingRange, maxTurnAngle, and realistic rad/s turnRate',()=>{
  // Direct steerBossShot trackingRange cutoff check
  const bossShot={
    x:0,y:20,z:-105,vx:0,vy:0,vz:-70,speed:70,age:1.2,flightScale:1,target:'player',
    launchOrigin:{x:0,y:20,z:0},traveled:105,
    weapon:{turnRate:1.0,ignition:0.15,guidanceSeconds:5.0,terminalDistance:10,trackingRange:100,maxTurnAngle:60,seekerFov:85}
  };
  const actor={id:'player',x:50,y:20,z:-180,center:2};
  steerBossShot(bossShot,actor,dt);
  assert.equal(bossShot.target,null,'boss missile beyond trackingRange must lose guidance');

  // Verify Breakwater Guardian (Ch 1) and Gem (Ch 6) emit realistic rad/s turnRate (not 92-112 rad/s!)
  const shots=[];
  const makeFakeRun=(stage)=>({
    time:10,
    actor:{id:'player',x:0,y:10,z:0,center:2,travelVelocity:{x:0,y:0,z:0}},
    route:{split:false},
    units:[],
    shot(owner,origin,dir,speed,damage,impact,range,style,target,slot,spread,weapon){
      const s={owner,origin,dir,speed,damage,impact,range,style,target,slot,spread,weapon};
      shots.push(s);return s;
    },
    emit(){},visible:()=>true,stage
  });

  // Exercise outer-harbor Breakwater Guardian salvo
  const oh=outerHarborOp();
  const r1=makeFakeRun(oh);
  const bw={id:'chief',type:'breakwater',spec:oh.enemies.breakwater,x:0,y:16,z:-80,vx:0,vy:0,vz:0,yaw:0,center:4,radius:4,hp:33500,maxHp:33500,stagger:0,recoil:0,
    flight:{side:1,climbUntil:0,phase:0},
    sortieReady:true,bossCombatPhase:1,duelCombat:{attack:{key:'salvo',weapon:{name:'방파제 화망 미사일 파상 사격',kind:'barrage'},
      point:{x:0,y:12,z:0},at:10,tracksUntil:9.7,phase:1,recovery:1.15}},
    chiefState:{turn:1,nextCast:12,followAt:null,punishAt:0,evadeAt:99,flankAt:99,suppressAt:99,salvoQueue:[]}};
  oh.pilot(r1,bw,dt);
  const bwMissiles=shots.filter(s=>s.weapon?.kind==='barrage');
  assert.ok(bwMissiles.length>=8,'Breakwater Guardian emitted salvo wave');
  for(const s of bwMissiles){
    assert.ok(s.weapon.turnRate>0.5&&s.weapon.turnRate<1.5,`Breakwater turnRate rad/s must be fair, got ${s.weapon.turnRate}`);
    assert.ok(s.weapon.maxTurnAngle>=45&&s.weapon.maxTurnAngle<=75);
    assert.ok(s.weapon.trackingRange>=80&&s.weapon.trackingRange<=140);
  }

  // Exercise Ch 6 Gem Double Stella missile barrage
  shots.length=0;
  const g6=leg06Op();
  const r6=makeFakeRun(g6);
  const gem={id:'gem',type:'gem',spec:g6.enemies.gem,x:0,y:18,z:-60,vx:0,vy:0,vz:0,yaw:0,center:4,radius:4,hp:31000,maxHp:31000,stagger:0,recoil:0,
    flight:{side:1,climbUntil:0,phase:0},
    sortieReady:true,duelCombat:{attack:{key:'missile',weapon:{name:'등대 미사일 일제 전개',kind:'barrage'},
      point:{x:0,y:12,z:0},at:10,tracksUntil:9.7,phase:1,recovery:1.2}},
    gemState:{turn:1,nextCast:12,followAt:null,punishAt:0,evadeAt:99,flankAt:99}};
  g6.pilot(r6,gem,dt);
  const gemMissiles=shots.filter(s=>s.weapon?.kind==='barrage');
  assert.ok(gemMissiles.length>=12,'Gem emitted lighthouse missile barrage');
  for(const s of gemMissiles){
    assert.ok(s.weapon.turnRate>0.8&&s.weapon.turnRate<1.6,`Gem turnRate rad/s must be fair, got ${s.weapon.turnRate}`);
    assert.ok(s.weapon.maxTurnAngle>=55&&s.weapon.maxTurnAngle<=85);
    assert.ok(s.weapon.trackingRange>=95&&s.weapon.trackingRange<=145);
  }
});
