import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {firstStage,enemies} from '../dist/src/content/stages.mjs';
import {Sortie,idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {missionChecklist} from '../dist/src/engine/mission-checklist.mjs';
import edition from '../dist/src/campaign-edition.mjs';
import {freshProfile,purchase,equip,settle,saveKey} from '../dist/src/raven/profile.mjs';
import {outfit,salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {arenaRoster} from '../dist/src/raven/script.mjs';
import {flightPilot,regainSight,warningJuke} from '../engine/tools/flight-pilot.mjs';
import {stage,launch,tick,runGates,finish,returnInput} from './stage01-fixture.mjs';

test('every unlocked duel has one ranked boss, zero repair, and no campaign events',()=>{
  // S11/12-D: chapters 1-12 cleared so C-14 is one of the duels; her Tri-Wing afterimages (boss-skill summons, C-25)
  // are the only other craft allowed besides D-18's forks. S13-D: chapters 1-13 cleared so B-09 and B-08 are duels too;
  // GLM's forged-signal decoys (boss-skill summons, role projection) are allowed the same way. S14-D: chapters 1-14 cleared
  // so B-07 is a duel too (no other craft). S18/19-D + S20-D: chapters 1-20 cleared so A-04 and A-03 are duels too;
  // Grok's two Dodge pods are her boss-skill summons (C-25, like C-14's afterimages).
  const data={...freshProfile(),clearedStages:Array.from({length:20},(_,i)=>i+1),arenaCleared:[18,17,16,15,13,12,11],unlocks:{arenaD:true}};
  let selected;
  const api=edition.open({getItem:key=>key===saveKey?JSON.stringify(data):null,setItem(){}},true,value=>{selected=value;});
  for(const entry of arenaRoster){
    api.hangar.reset();
    assert.ok(api.hangar.duel(entry.rank),String(entry.rank));
    const run=api.sortie(selected);
    const boss=run.units[0];
    assert.ok(boss?.spec.boss);
    assert.equal(run.units.length,1);
    assert.equal(run.arenaCountdown,3);
    assert.equal(run.frame.repairKits,0);
    assert.equal(run.actor.repair,0);
    run.actor.hp-=1000;
    const ap=run.actor.hp,start=[run.actor.x,run.actor.y,run.actor.z];
    tick(run,60,{...idleInput(),repair:true,z:1,fire:[true,true,true,true]});
    assert.equal(run.arenaCountdown,2);
    assert.equal(run.actor.hp,ap);
    assert.deepEqual([run.actor.x,run.actor.y,run.actor.z],start);
    assert.deepEqual(run.shots,[0,0,0,0]);
    tick(run,120,{...idleInput(),repair:true});
    assert.equal(run.arenaCountdown,0);
    for(let i=0;i<60*25&&run.status==='active';i++){
      const hp=run.actor.hp;
      run.step({...idleInput(),repair:true},1/60);
      assert.ok(run.actor.hp<=hp);
      assert.equal(run.actor.repair,0);
      assert.ok(run.hazards.every(h=>h.ownerId===boss.id));
      assert.ok(run.units.every(u=>u===boss||entry.rank===18&&u.type==='fork'||entry.rank===14&&u.type==='echo'&&u.role==='projection'||entry.rank===9&&u.type==='decoy'&&u.role==='projection'||entry.rank===3&&u.type==='arena-doge'&&u.role==='familiar'));
    }
    assert.equal(run.units.filter(u=>!(entry.rank===14&&u.type==='echo'||entry.rank===9&&u.type==='decoy'||entry.rank===3&&u.type==='arena-doge')).length,entry.rank===18?5:1);
    assert.deepEqual([...run.waves],['duel']);
    assert.equal(run.zones.size+run.completedTasks.size,0);
    assert.equal(run.checkpointId,null);
    assert.equal(run.guide,null);
    assert.equal(run.comms.busy,false);
    assert.ok(!run.events.some(e=>['radio','zone','arrival','waypoint','checkpoint','service','resupply'].includes(e.type)));
    assert.deepEqual([run.ledger.ammo,run.ledger.repair],[0,0]);
  }
  assert.ok(api.hangar.duel(10));
  const loss=api.sortie(selected);
  tick(loss,180);
  loss.actor.hp=0;
  tick(loss,1,{...idleInput(),repair:true});
  tick(loss,89);
  assert.equal(loss.status,'active');
  tick(loss,1);
  assert.equal(loss.status,'lost');
  assert.deepEqual(loss.events.filter(e=>e.type==='end').map(e=>e.status),['lost']);
});
test('normal release enters the actual Gulf shell and harbor with all twelve original combat presentation systems',async()=>{
 const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
 assert.match(html,/src="\.\/src\/main\.mjs\?v=[0-9a-f]{20}"/);assert.match(html,/id="sight-glass"/);
 for(const name of ['assault-exhaust','ordnance','melee-trails','plasma-ribbons','reactor-burst','wreckage','boss-collapse','fleet-hangar','cockpit-interior','cockpit-strikes','harbor-atmosphere','deck-mirror']){
   const a=await readFile(new URL('../dist/src/render/'+name+'.mjs',import.meta.url));assert.ok(a.byteLength>500);
 }
 const r=launch();assert.ok(r instanceof Sortie);// ONB-2: the original harbor (same installations and the same prop objects) plus three drill targets in Zone A.
 for(const key of Object.keys(firstStage.harbor))if(key!=='props')assert.equal(stage.harbor[key],firstStage.harbor[key],key);
 assert.ok(firstStage.harbor.props.every((prop,i)=>stage.harbor.props[i]===prop));
 assert.deepEqual(stage.harbor.props.slice(firstStage.harbor.props.length).map(p=>p.id),stage.tutorial.targets);assert.equal(stage.structures,firstStage.structures);
 assert.equal(stage.enemies.shrimp.boss.patterns,enemies.shrimp.boss.patterns);assert.equal(r.actor.hp,8200);assert.equal(r.actor.en,2400);assert.equal(r.actor.repair,3);assert.equal(r.frame.weapons[3].capacity,0);
 assert.equal(r.callsign,'UNREGISTERED');assert.equal(r.units.length,0);
 assert.equal(r.completedTasks.size,0);
 const plays=[];r.comms.observe=(event,call)=>{if(event==='start')plays.push(call.takeId);};
 const i=idleInput();i.fire[0]=true;tick(r,1,i);assert.equal(r.shots[0],1);
 while(r.comms.storyPending)r.comms.advance(1/60);
 assert.deepEqual(plays,['raven-t01','raven-t02']);
});
test('sortie checkpoint, native boss, optional recoveries and cash survive reload and award exactly once',()=>{
 const db=new Map(),store={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)};
 const app=edition.open(store),r=runGates(app.sortie(stage),true);
 const saved=checkpointRecord(r);assert.equal(saved.build.assembly.ra,'tk-01');
 const again=app.sortie(stage,saved);assert.equal(again.checkpointId,'drydock');assert.equal(again.frame.name,'LEGACY-DUMP');
 assert.ok(again.zones.has('blackbox'));assert.ok(again.priorDefeats.has('amen-2'));assert.equal(again.actor.maxHp,8200);
 finish(r);assert.equal(missionChecklist(r).every(s=>s.state==='done'),true);
 assert.equal(r.payout.base,120000);assert.equal(r.payout.relic,65000);
 const native={campaign:{records:{}},paidRuns:[]};assert.ok(app.settle(native,r));assert.ok(app.settle(native,r));
 const profile=JSON.parse(store.getItem(saveKey));assert.equal(profile.credits,r.ledger.net);assert.equal(profile.b,10);assert.equal(profile.clears,1);
 assert.equal(store.getItem('super-ai-wars.gulf-sortie.v1'),undefined);
});
test('regular route wins without salvaging the wreck or hunting the escort; high-damage projectile lights the native sight',()=>{
 const r=runGates(launch());assert.ok(!r.units.some(u=>u.id==='amen-2'));
 // COLLIDE-3: the card #4 terminal is solid now; the bolt comes from the first side with a clear 18 m line.
 const a=r.actor,[dx,dz]=[[0,-1],[1,0],[-1,0],[0,1]].find(([x,z])=>r.visible({x:a.x+x*18,y:a.y,z:a.z+z*18,center:a.center},a));
 const end={x:a.x+dx*18,y:a.y+a.center,z:a.z+dz*18};r.shot('enemy',end,{x:-dx,y:0,z:-dz},30,700,80,60,'bolt',null,0);
 tick(r,4);assert.ok(r.incoming);assert.ok(r.events.some(e=>e.type==='incomingPing'));
 finish(r);assert.equal(r.payout.relic,0);
});

test('the native dock can be cleared with the three starter weapons using only player inputs',()=>{
  const r=launch(),pilot={},sectors=new Set(),phases=new Set();
  let golemStaggered=false;
  for(let n=0;n<60*480&&r.status==='active';n++){
    if(r.combatComplete){r.step(returnInput(),1/60);continue;}
    const input=flightPilot(r,'fast',pilot);
    // WEAPON-CLASS: the salvo charge takes the locks, so the pilot no longer waits for the FCS missile lock.
    if(!r.fireControl.engaged&&r.fireControl.phase!=='ready')input.fire[0]=false;
    if(r.task?.trigger)input.scan=true;
    const target=r.target,a=r.actor;
    const card=r.sector?.task;
    if(card===stage.waves[0].task&&!r.completedTasks.has(r.sector.id)&&Math.abs(a.x)>19&&r.sector.targets.every(id=>r.units.some(u=>u.id===id&&u.hp<=0))){
      // Finish the approach from above the flank racks if the fight ends outside the aisle.
      const steer=Math.atan2(-a.x,Math.max(0,a.z-card.z)*.12)-r.view.yaw;
      input.x=Math.sin(steer);input.z=Math.cos(steer);
      input.fly=a.y+a.vy*.32<52&&a.en>a.maxEn*.18&&!(a.grounded&&a.flyHeld);
    }
    // Climb above the golem's frontal armor to build ACS, then resume the evasive orbit.
    if(target?.id==='shrimp'&&!golemStaggered){
      const range=Math.hypot(a.x-target.x,a.z-target.z),height=a.y-target.y;
      input.fly=height+a.vy*.28<17&&a.en>a.maxEn*.12&&!(a.grounded&&a.flyHeld);
      input.x=(pilot.side??1)*.33;
      input.z=range>22?1:range<14?-.53:.10;
      input.fire[1]=range<r.frame.weapons[1].engageRange&&Math.abs(height)<20&&a.en>220;
    }
    // COLLIDE-3: the drawn outer-gate warehouse and tower stand in the golem arena: keep the boss in sight and
    // answer its warning lamp with a quick-boost juke (stick and QB only).
    if(r.boss?.id==='shrimp'){regainSight(r,input,pilot);warningJuke(r,input,pilot);}
    r.step(salvoTrigger(r,input),1/60);if(r.sector)sectors.add(r.sector.id);
    for(const e of r.drain()){
      if(e.type==='bossPhase')phases.add(e.phase);
      if(e.type==='stagger'&&e.id==='shrimp')golemStaggered=true;
    }
  }
  assert.equal(r.status,'won');assert.deepEqual([...sectors],stage.waves.map(w=>w.id));assert.ok(phases.has(2));
  assert.ok(golemStaggered);
  assert.equal(r.units.filter(u=>u.waveId==='golem-wing').length,3);
  assert.ok(r.shots[0]>0&&r.shots[1]>0&&r.shots[2]>0);assert.equal(r.shots[3],0);
  assert.ok(r.stats.ammunition>0&&r.reward>0&&r.actor.hp>0);
  assert.ok(r.mounts[0].remaining<r.frame.weapons[0].capacity);
  const profile=freshProfile();
  assert.ok(settle(profile,r.ledger));assert.equal(profile.clears,1);
  assert.ok(purchase(profile,'gr-01')&&equip(profile,'ls','gr-01'));
  assert.equal(outfit(profile).weapons[3].id,'gr-01');
});

test('one boss cast and the follow-up during a single ACS break have separate 30% damage ceilings',()=>{
  const r=launch(),a=r.actor,point={x:a.x,y:a.y+a.center,z:a.z},cast={};
  const hit=attack=>r.hit(a,a.maxHp,0,'enemy',point,1.52,'beam',point,{bossAttack:attack});
  hit(cast);hit(cast);
  assert.equal(a.maxHp-a.hp,Math.floor(a.maxHp*.30));
  const before=a.hp;
  a.stagger=.8;
  hit({});hit({});
  assert.equal(before-a.hp,Math.floor(a.maxHp*.30));
  assert.ok(a.hp>0);
});
test('the fitted carbine fires straight before convergence and the acquired rack steers after ignition',()=>{
  function sight(vx){
    const r=launch();Object.assign(r.actor,{x:238,y:65,z:120});
    r.spawnFlight({id:'trial',units:[{id:'contact',type:'drone',x:238,z:37,altitude:66}]});
    const t=r.units.find(u=>u.id==='contact');t.travelVelocity.x=vx;r.centerHardTarget(t);
    r.updateLock({...idleInput(),lock:true,lookX:.001},1/60);assert.equal(r.target,t);
    r.releaseRound(0);const p=r.projectiles[0];assert.equal(p.target,null);
    const line=[p.vx,p.vy,p.vz];r.projectiles.length=0;
    for(let n=0;n<121;n++)r.updateLock(idleInput(),1/60);
    assert.ok(r.canGuide(r.frame.weapons[2]));r.releaseRound(2);
    const missile=r.projectiles[0],initial=missile.vx;t.x+=25;
    for(let n=0;n<8;n++)r.flyShots(1/60);
    assert.ok(Math.abs(missile.vx-initial)<.001);
    for(let n=0;n<18;n++)r.flyShots(1/60);
    assert.ok(missile.vx>initial+3);return line;
  }
  assert.deepEqual(sight(60),sight(-60));
});
