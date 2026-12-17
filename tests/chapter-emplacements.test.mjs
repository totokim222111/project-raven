import assert from 'node:assert/strict';
import test from 'node:test';
import {emplacements,emplacementRules} from '../dist/src/content/emplacements.mjs';
import {captureCheckpoint,checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {advanceEmplacements,emplacementMuzzle,emplacementResting} from '../dist/src/engine/emplacement-control.mjs';
import {availableEmplacementBudget,emplacementDpsCap,hasRayAim} from '../dist/src/engine/emplacement-budget.mjs';
import {bearing,center,distance,displayMeters} from '../dist/src/engine/space.mjs';
import {stages} from '../dist/src/raven/missions.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';

const dt=1/60,kit=outfit(freshProfile());
const spawns=stage=>[...stage.waves,...stage.emplacementDeployments??[]].flatMap(w=>w.units);
const optional=stage=>spawns(stage).filter(s=>s.emplacement?.optionalReward);
const legacy=stage=>spawns(stage).filter(s=>stage.enemies[s.type]?.emplacementKind);
const deploy=(run,units)=>run.spawnFlight({id:'placement-test',units});
const place=(actor,[x,y,z])=>Object.assign(actor,{x,y,z,vx:0,vy:0,vz:0});

// Camera positions on the chapter approaches. Terrain, sight, arcs and fire timing are live.
const arrivals=[
  [1,'graveyard-eg',[4,3,650]],
  [2,'dock-em',[12,6,728]],
  [3,'relay-el',[-10,34,246]],
  [4,'observatory-ef',[-18,51,23]],
  [6,'border-er',[-123,48,430]],
  [8,'abyss-es',[0,-115,-203]],
];

test('chapter emplacements are optional bounties in the planned waves and have bounded activation',()=>{
  // S9-A: chapter 9's batteries are its authored roster (not optional bounties). S10-A: chapter 10's disposal batteries too.
  // S11-A: chapter 11's security turrets as well (the lobby gate opens once they are down).
  // S12-A: chapter 12 has no turrets (its jammer towers are facility targets). S13-A: chapter 13 neither (the forged
  // relay beacons are facility targets).
  // S14: chapter 14 has none either (its jam relays are facility targets).
  // S15: chapter 15 has none (survival: the polar farm's drones and JEPA).
  // S16: chapter 16 reuses EF (the IR gallery) and ES (the vault's far deck), both optional.
  // S17: chapter 17 has none (the purge drones, bombers, elites and PURGE-07).
  // S18-A: chapter 18's six icicle flak clusters (EF on the deck sockets) are its authored roster (the 원안 bonus row), not
  // optional bounties (index 17).
  // S19: chapter 19 has none (the relays are facility targets) (index 18).
  // S20-A: chapter 20 has none (the like drones, the rail mounts are allied) (index 19).
  const expected=[['EG'],['EM'],['EL'],['EF'],[],['ER'],[],['ES','EF','EF'],[],[],[],[],[],[],[],['EF','ES'],[],[],[],[]];
  for(const stage of stages){
    const listed=optional(stage);
    assert.deepEqual(listed.map(s=>s.type),expected[stage.episode-1]);
    for(const spawn of listed){
      assert.equal(spawn.emplacement.optionalReward,emplacementRules.bounty);
      assert.equal(stage.enemies[spawn.type].grade,'emplacement');
      assert.ok(!stage.engagement.requiredTargets.includes(spawn.id));
      assert.ok(!stage.checklist.some(c=>c.targets?.includes(spawn.id)));
      assert.ok(!stage.waves.some(w=>w.targets?.includes(spawn.id)));
      const r=new ContractSortie(stage,kit);
      assert.ok(!spawn.emplacement.activeWhen(r,{emplacement:{}}));
    }
  }
  assert.equal(optional(stages[5])[0].emplacement.ammo,'heavy');
});

test('the first shot of each kind has clear forward sight from the outer half of range and no other turret in range',()=>{
  for(const [episode,id,pos] of arrivals){
    const stage=stages[episode-1],run=new ContractSortie(stage,kit);
    run.units=[];
    run.arrival=null;
    deploy(run,[...optional(stage),...legacy(stage)]);
    place(run.actor,pos);
    const u=run.units.find(v=>v.id===id),range=distance(center(u),center(run.actor));
    assert.ok(Math.abs(bearing(run.actor,u))<Math.PI/6,id);
    assert.ok(range>=(u.spec.range+u.spec.minRange)/2&&range<=u.spec.range,id);
    assert.ok(run.visible(run.actor,u),id);
    for(const v of run.units.filter(other=>other!==u)){
      assert.ok(distance(center(run.actor),center(v))>(v.spec.volley?.reach??0),v.id);
    }
    run.drain();
    let shot;
    for(let tick=1;tick<=300&&!shot;tick++){
      run.time=tick*dt;
      advanceEmplacements(run,dt);
      shot=run.drain().find(e=>e.type==='enemyFire');
    }
    assert.equal(shot?.id,id);
    assert.ok(displayMeters(range)>range);
  }
});

test('chapter checkpoints, supplies and duel or noncombat areas suppress aim',()=>{
  for(const stage of stages){
    const r=new ContractSortie(stage,kit);
    for(const area of [...stage.checkpoints,...stage.services,...stage.emplacementRestZones??[]]){
      place(r.actor,[area.x,area.height??area.y??0,area.z]);
      assert.ok(emplacementResting(r),stage.episode+': '+area.id);
    }
  }
  const stage=stages[5],r=new ContractSortie(stage,kit);
  captureCheckpoint(r,'beforeWave','border-b');
  const resumed=new ContractSortie(stage,kit,checkpointRecord(r));
  place(resumed.actor,[-123,48,430]);
  deploy(resumed,[optional(stage)[0]]);
  for(let tick=1;tick<180;tick++){
    resumed.time=r.time+tick*dt;
    advanceEmplacements(resumed,dt);
    assert.equal(resumed.announcedShots.length,0);
  }
  assert.ok(!resumed.events.some(e=>e.type==='enemyFire'));
  resumed.time=r.time+3.01;
  assert.ok(!emplacementResting(resumed));
});

test('converted chapter turrets keep the original burst, ray, cooldown, origin and model configuration',()=>{
  const fixtures=[
    [2,'turret',3,'EG',65,450,110,.74,3,2.8,'TA'],
    [4,'optical',4,'EL',130,500,0,1.5,1,8.5,'TC'],
    [5,'turret',6,'EG',72,132,165,.52,3,3.65,'TA'],
    [6,'spell',6,'EL',195,156,210,1.05,1,4.3,undefined],
    [7,'guardTurret',4,'EG',125,145,88,.85,1,4,'TC'],
    [8,'coolant',4,'EG',140,125,85,.78,1,4.8,'TB'],
  ];
  for(const [n,type,count,kind,damage,reach,speed,windup,rounds,cycle,model] of fixtures){
    const chapter=stages[n-1],spec=chapter.enemies[type],v=spec.volley;
    assert.deepEqual([v.damage,v.reach,v.speed,v.windup,v.count,spec.cycle,spec.turretModel],
      [damage,reach,speed,windup,rounds,cycle,model]);
    assert.equal(legacy(chapter).filter(s=>s.type===type).length,count);
    const stage={...chapter,waves:[],checkpoints:[],services:[],emplacementRestZones:[],squadrons:[],
      mission:{init(){},pilot:chapter.mission.pilot},blocks:[],ramps:[],disks:[],overhangs:[],groundHeight:()=>0,
      arrival:null,launchAltitude:0,start:{x:0,z:0},launchIntro:null};
    const r=new ContractSortie(stage,kit);
    deploy(r,[{id:type,type,x:0,z:46,altitude:0,home:{x:0,y:0,z:46}}]);
    const u=r.units[0];
    u.cool=0;
    r.time=10;
    assert.deepEqual(emplacementMuzzle(u),center(u));
    r.enemy(u,dt);
    const warning=r.announcedShots.find(a=>a.sourceId===type);
    assert.ok(warning?.directionWarning,type);
    assert.ok(Math.abs(warning.remaining-windup)<1e-8);
    assert.equal(warning.damage,damage);
    assert.equal(r.emplacements[0].kind,kind);
    assert.deepEqual(r.emplacements[0].yawRange,[-Math.PI,Math.PI]);
    r.scanBosses();
    assert.equal(r.bossScan.rows[0].emplacement.kind,kind);
    assert.ok(availableEmplacementBudget(r)<emplacementDpsCap);
    let second=null;
    if(kind==='EL'){
      deploy(r,[{id:'second',type,x:5,z:49,altitude:0,home:{x:5,y:0,z:49}}]);
      second=r.units.at(-1);
      second.cool=0;
      r.enemy(second,dt);
      assert.equal(r.units.filter(hasRayAim).length,0);
    }
    for(let tick=1;tick<=Math.ceil(windup/dt)+2;tick++){
      r.time=10+tick*dt;
      r.enemy(u,dt);
      if(second){
        r.enemy(second,dt);
        assert.ok(r.units.filter(hasRayAim).length<=1);
      }
    }
    if(kind==='EG'){
      assert.equal(r.projectiles[0].damage,damage);
      assert.ok(Math.abs(Math.hypot(r.projectiles[0].vx,r.projectiles[0].vy,r.projectiles[0].vz)-speed)<1e-8);
      assert.ok(r.incomingThreats.some(p=>p.id===r.projectiles[0].id),type);
    }else assert.ok(r.events.some(e=>e.type==='enemyRay'),type);
  }
});

test('chapter 6 still uses the field-10 hull and the listed unarmed and boss targets stay outside the turret system',()=>{
  assert.equal(stages[5].enemies.spell.model,'field-10');
  for(const [episode,type] of [[2,'server'],[3,'antenna'],[5,'cargo'],[5,'engine'],[6,'terminal']]){
    assert.equal(stages[episode-1].enemies[type].emplacementKind,undefined);
  }
});

test('all six shared muzzle positions follow the TA, TB and TC pivot and nozzle centers',()=>{
  const r=new ContractSortie({...stages[0],waves:[]},kit);
  const socket={TA:[1.63,.45,1.58],TB:[2.16,0,.86],TC:[2.04,.30,3.95]};
  for(const [kind,spec] of Object.entries(emplacements)){
    deploy(r,[{id:kind,type:kind,x:7,z:1,altitude:0,emplacement:{yaw:Math.PI/2}}]);
    const u=r.units.at(-1),[height,pivot,length]=socket[spec.model];
    u.emplacement.pitch=Math.PI/6;
    const p=emplacementMuzzle(u);
    assert.ok(Math.abs(p.x-7-pivot-Math.cos(Math.PI/6)*length)<1e-8);
    assert.ok(Math.abs(p.y-height-length/2)<1e-8);
    assert.ok(Math.abs(p.z-1)<1e-8);
  }
});

test('an emplacement keeps the original defeat payout path and awards the chapter bounty once',()=>{
  const r=new ContractSortie(stages[0],kit);
  const [spawn]=optional(r.stage);
  deploy(r,[spawn]);
  const u=r.units.find(v=>v.id===spawn.id);
  const before=r.ledger.bounty;
  r.hit(u,1e6,0,'player',center(u),1,'beam',center(r.actor));
  r.hit(u,1e6,0,'player',center(u),1,'beam',center(r.actor));
  assert.equal(r.events.filter(e=>e.type==='emplacementBonus'&&e.id===u.id).length,1);
  assert.equal(r.events.filter(e=>e.type==='bounty'&&e.id===u.id).length,1);
  assert.equal(u.bounty,1800);
  assert.equal(r.ledger.bounty,before+1800);
});
