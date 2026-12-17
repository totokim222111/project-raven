import test from 'node:test';
import assert from 'node:assert/strict';
import {Sortie,idleInput} from '../engine/src/engine/combat.mjs';
import {ravenFrames} from '../engine/src/content/frames.mjs';
import {Battle} from '../src/battle.mjs';
import {harborUnit} from '../src/raven-sortie.mjs';
import {harborStage} from '../src/field.mjs';
import {incomingThreat,warningBearing,warningPeriod} from '../src/incoming.mjs';
import {freshProfile} from '../src/profile.mjs';

const dt=1/60;
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);
function flatPair(){
  const stage={...harborStage,groundHeight:()=>0,groundEntry:()=>Infinity,blocks:[],overhangs:[],win:{kills:99}};
  const old=new Sortie('commander',{},stage,null,ravenFrames.commander),r=new Battle(freshProfile());
  r.core.stage=stage;r.core.actor.y=0;return {old,r};
}
test('starter follows the capped commander at 60 and 72 Hz through thrust, brake, lift, redline and recovery',()=>{
  for(const hz of [60,72]){
    const {old,r}=flatPair(),dt=1/hz;
    for(let k=0;k<hz*15;k++){
      const sec=k/hz,forward=sec<1.6?1:0,ab=k===2*hz,qb=k===Math.round(1.7*hz),fly=sec>4&&sec<8;
      const turn=sec>3&&sec<4?.6*dt:0,side=sec>1&&sec<1.95?1:0;
      old.step({...idleInput(),z:forward,x:side,lookX:turn,qb,ab,fly},dt);
      r.step(dt,{moveY:forward,moveX:side,turn,qb,ab,fly});
      const a=old.actor,b=r.core.actor;
      for(const key of ['x','y','z','vx','vy','vz','qb','assaultYaw'])near(a[key],b[key],2e-6);
      near(a.en/a.maxEn,b.en/b.maxEn);assert.equal(a.abPhase,b.abPhase);assert.equal(a.enDepleted,b.enDepleted);
    }
  }
});
test('a QB impulse stays within the capped thrust and braking distances',()=>{
  const {r}=flatPair();
  for(let k=0;k<12;k++)r.step(dt,{qb:k===0});
  const qb=r.core.frame.qb.speed,thrust=qb**2/Math.hypot(qb,36*dt)*r.core.frame.qb.duration;
  near(-r.p.z,thrust);near(r.p.en/r.stats.en,1-18/122);
  for(let k=0;k<100;k++)r.step(dt);
  near(-r.p.z,thrust+r.core.frame.speed*dt/(1-Math.exp(-12*dt)),.003);
});
test('manual rounds sight the current ray even with a moving hard-locked target',()=>{
  function shot(velocity){
    const r=new Battle(freshProfile()),q=r.core;
    q.actor.y=50;
    const u=harborUnit(1,'drone','trial',0,-92,0);u.y=56.2;u.vx=velocity;
    q.units.push(u);q.targetId=u.id;q.hard=true;q.aimTime=2;q.targetDistance=92;
    q.releaseRound(0);const s=q.projectiles[0];assert.equal(s.target,null);
    const initial=[s.vx,s.vy,s.vz];u.x=30;
    for(let k=0;k<16;k++)q.flyShots(dt);
    assert.deepEqual([s.vx,s.vy,s.vz],initial);
    const t=(u.z-s.z)/s.vz;assert.ok(Math.abs(s.x+s.vx*t)<.3);
    return initial;
  }
  assert.deepEqual(shot(80),shot(-80));
});
test('only dedicated missiles steer after ignition, and a drone can evade a straight shot',()=>{
  const r=new Battle(freshProfile()),q=r.core;q.actor.y=60;
  const u=harborUnit(3,'drone','trial',0,-90,0);u.y=66.2;q.units.push(u);
  q.targetId=u.id;q.targetDistance=90;q.aimTime=2;q.hard=true;q.useWeapon(2);
  const s=q.projectiles[0],dir=[s.vx,s.vy,s.vz];u.x=30;
  for(let k=0;k<8;k++)q.flyShots(dt);
  assert.deepEqual([s.vx,s.vy,s.vz],dir);
  for(let k=0;k<18;k++)q.flyShots(dt);assert.ok(s.vx>dir[0]+4);
  const trial=new Battle(freshProfile()),a=trial.core;a.actor.y=60;
  const drone=harborUnit(1,'drone','trial',0,-88,0);drone.y=66.2;drone.alt=63;drone.cooldown=99;a.units.push(drone);
  const hp=drone.hp;trial.step(dt,{shoot:[true]});for(let k=0;k<46;k++)trial.step(dt);
  assert.ok(trial.events.some(e=>e.type==='enemyDash'));assert.equal(drone.hp,hp);
  assert.equal(trial.ammoCost,26);
});
test('danger cues use damage per projectile, intercept time, cover and the incoming hemisphere',()=>{
  const {r}=flatPair(),q=r.core,a=q.actor;a.y=60;
  const spawn=(x,z,vx,vz,dmg)=>q.shot('enemy',{x,y:a.y+a.center,z},{x:vx,y:0,z:vz},60,dmg,110,300,'redbeam',null,-1);
  const low=spawn(0,-96,0,1,499);assert.equal(incomingThreat(q),null);
  const heavy=spawn(0,-96,0,1,500);const far=incomingThreat(q);assert.equal(far.damage,500);
  heavy.z=-44;const close=incomingThreat(q);assert.ok(close.period<far.period&&close.eta<far.eta);
  const second=spawn(0,28,0,-1,610);assert.equal(incomingThreat(q).damage,610);
  second.z=-8;assert.equal(incomingThreat(q).damage,500); // behind us and moving away
  q.stage={...q.stage,blocks:[{x:0,z:-18,bottom:0,h:120,w:25,d:3}]};assert.equal(incomingThreat(q),null);
  q.stage={...q.stage,blocks:[]};heavy.x=30;assert.equal(incomingThreat(q),null);
  low.damage=500;low.owner='player';assert.equal(incomingThreat(q),null);
  near(warningBearing(1,0,0).angle,0);near(warningBearing(0,1,0).angle,-Math.PI/2);
  assert.equal(warningBearing(0,0,-1).rear,true);assert.ok(warningPeriod(.2)<warningPeriod(1.8));
});
test('a single accelerating warning cadence stops after the projectile passes or is dodged',()=>{
  const {r}=flatPair();r.core.actor.y=0;
  r.enemyShot({id:88},{x:0,y:r.core.actor.center,z:-132},{x:0,y:0,z:1},60,'heavyOrb',620,200,4);
  const beats=[];
  for(let k=0;k<115;k++){
    r.step(dt);
    for(const e of r.events.splice(0))if(e.type==='incoming')beats.push(r.time);
  }
  assert.ok(beats.length>=5);
  assert.ok(beats.at(-1)-beats.at(-2)<beats[1]-beats[0]);
  r.step(dt,{moveX:1,qb:true});
  for(let k=0;k<65;k++)r.step(dt);
  assert.equal(r.warning,null);assert.equal(r.p.ap,r.stats.ap);
});
test('Raven bazooka uses the original brace and recoil; carbine leaves travel authority intact',()=>{
  const p=freshProfile();p.assembly.ra='tr-03';const r=new Battle(p),normal=new Battle(freshProfile());
  for(let k=0;k<60;k++){r.step(dt,{moveY:1});normal.step(dt,{moveY:1});}
  r.step(dt,{moveY:1,shoot:[true]});normal.step(dt,{moveY:1,shoot:[true]});
  assert.equal(r.core.braces[0].phase,'windup');assert.equal(r.ammoCost,0);assert.ok(Math.abs(r.p.vz)<13*.7&&Math.abs(normal.p.vz)>30*.7);
  for(let k=0;k<19;k++)r.step(dt,{moveY:1});
  assert.ok(r.events.some(e=>e.type==='weaponRecoil'));assert.equal(r.ammoCost,290);assert.ok(r.p.vz>0);
});

test('the heavy fan rides inside the small rounds; spiral lanes rotate in timed bursts and break on stagger',()=>{
  const r=new Battle(freshProfile());r.phase='gate';r.p.z=-1450;r.progression();
  const boss=r.boss;boss.mark={x:0,y:18,z:-1510};boss.action='fan';r.attack(boss);
  assert.equal(r.shots.filter(s=>s.damage<500).length,12);assert.equal(r.shots.filter(s=>s.damage>=500).length,1);
  r.flags.phase2=true;boss.action='spiral';r.attack(boss);
  const start=r.shots.length;r.advancePattern(boss,dt);assert.equal(r.shots.length-start,3);
  for(let i=0;i<6;i++)r.advancePattern(boss,dt);assert.equal(r.shots.length-start,3);
  for(let i=0;i<6;i++)r.advancePattern(boss,dt);assert.equal(r.shots.length-start,6);
  const first=r.shots[start],later=r.shots[start+3];assert.ok(Math.hypot(first.vx-later.vx,first.vy-later.vy)>3);
  r.damage(boss,100,2500,r.p,'carbine');assert.equal(boss.volley,null);
  const x=boss.x,z=boss.z;boss.action='slam';r.attack(boss);
  near(boss.x,x);near(boss.z,z);r.advancePattern(boss,dt);
  assert.ok(Math.hypot(boss.x-x,boss.z-z)<2.1);assert.ok(boss.rush);
});
