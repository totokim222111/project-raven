import {hasMood,hasTake} from './runtime-assets.mjs';
// S19 chapter 19 · 도파민 역주행: 스마일 가면 강림 (4막 개막, chapter type 'invincible' = P-05 (a)). Script, lanes and
// portraits (the Smile Mask speaks through the original 데우스 엑스 피코 1형 portrait), gates and pay (+54B), the invincible
// type in the registry and the standard, the layout (the 4,200 m feed highway climbing to the +320 m ring, the conveyor, the
// recovery), the invulnerable mask (no lock, no damage, every bomb warned, one hit under 30 % of AP), the reticle drag
// (P-09 (a): the view never moves, rounds follow the dragged reticle, the 12° / 1.0 + 3.0 s numbers), the golden drones
// (원안 AP, the run ahead of the pilot, Qwen's block opening the shield), the like drones' warned burst and Qwen's Bao Bits,
// a checkpoint before each drone, three input-only sorties with every call on its event.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage19,feedMarks,feedRules} from '../dist/src/raven/stage19.mjs';
import {feedEnemies,goldenDamage,goldenIds,goldenRules,likeRules,spreadLeft,maskId,maskRules,pullEnvelope,pullOffset,qwenFire,qwenId,
  relayIds} from '../dist/src/raven/feed-combat.mjs';
import {goldenFrame,goldenModel,goldenSize,maskFrame,maskModel,maskSize} from '../dist/src/raven/feed-kit.mjs';
import {conveyor,conveyorSpeedAt,deckUnder,fall,feedPoint,feedStation,feedSurface,heightAt,limits,overpass,relays,ring,routeEnd,
  start,zones} from '../dist/src/raven/feed-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {chapterRegistry,contracts,radioLines} from '../dist/src/raven/script.mjs';
import {hullDesigns} from '../dist/src/content/campaign/hulls.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {targetable} from '../dist/src/engine/campaign-events.mjs';
import {center,solidAt,terrainHeight} from '../dist/src/engine/space.mjs';
import {SpringArm} from '../dist/src/render/camera-boom.mjs';
import {feedPilot} from './feed-pilot.mjs';

const dt=1/60,keys=Array.from({length:8},(_,i)=>'s19-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage19/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['19'];
const tuned={...chapterKit,ra:'pl-07',rs:'lr-05',ls:'flk-04'};
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage19,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const live=(r,id)=>r.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
const spec=await readFile(new URL('../design/stage_19_level_design_spec.md',import.meta.url),'utf8');
const standard=await readFile(new URL('../docs/flow-standard.md',import.meta.url),'utf8');
const place=(a,p,y)=>{a.x=p.x;a.z=p.z;a.y=y;a.vx=a.vy=a.vz=0;Object.assign(a.tickOrigin,{x:p.x,y,z:p.z});};
const stepUntil=(r,done,seconds,input=()=>idleInput())=>{
  for(let i=0;i<seconds*60&&!done(r);i++)r.step(input(r),dt);
  return done(r);
};
const quiet=r=>{for(const u of r.units)if(u.faction!=='ally'&&u.type!=='mask'&&!goldenIds.includes(u.id))u.hp=0;};
// Test setup only: the pilot on the road at station s (zones and lines behind it marked), the mask over the road.
function roadRun(s,{zonesOn=[],assembly=chapterKit}={}){
  const r=launch(assembly);
  for(const z of zonesOn)r.zones.add(z);
  for(const n of [1,2,3])r.feed.heard.add(n),r.feed.asked.add(n);
  const p=feedPoint(s,0);place(r.actor,p,p.height);r.feedProgress=feedStation(p.x,p.z);
  return r;
}
function withMask(r){
  r.zones.add('feed-mask');
  assert.ok(stepUntil(r,run=>live(run,maskId)&&!live(run,maskId).maskDescending,30,run=>{quiet(run);return idleInput();}),'the mask hovers');
  return live(r,maskId);
}

test('chapter 19 exact script, caption pages, lanes, portraits and moods; eight H3 takes',()=>{
  const authored=[...spec.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===19);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,8);
  const speakers=['실버핸드','퀜','피코 (스마일 가면)','퀜','실버핸드','피코 (스마일 가면)','퀜','실버핸드'];
  const lanes=['ally','ally','hostile','ally','ally','hostile','ally','ally'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.lane,lanes[i]);assert.equal(row.speaker,speakers[i]);
    // The mask speaks through the original 데우스 엑스 피코 1형 (스마일 가면) portrait; Qwen through hers; Silverhand none.
    assert.equal(row.face,{'퀜':'raven-qwen','피코 (스마일 가면)':'raven-deus-ex-pico-form1'}[row.speaker]??null);
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
    assert.ok(hasTake(row.id),row.id+' H3 take');
  }
  const c=chapterRegistry.chapters.find(c=>c.number===19);
  assert.equal(c.type,'invincible');assert.deepEqual(c.radio.ids,keys);assert.equal(c.radio.bank,4);
});

test('chapter 19 opens after chapter 18; registry pay (원안 1,100,000) and +54B; shop 19 flag; chapter 20 opens',()=>{
  const p=freshProfile();p.clearedStages=Array.from({length:17},(_,i)=>i+1);p.act1Shown=true;p.actsShown=[2];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(19),false);
  p.clearedStages=Array.from({length:18},(_,i)=>i+1);ui=edition.open(storage(p));
  assert.equal(ui.available(19),true);assert.equal(ui.contractState(contracts[18]),'출격 가능');
  const run={id:'feed-proof',flags:{relays:6,swift:true},stats:{ap:20000,repairKits:3},p:{ap:20000,kits:3},bounty:80000,ammoCost:0,time:900,kills:60};
  const r=chapterReport(19,run);
  assert.deepEqual([r.base,r.relays,r.swift,r.bounty,r.gross],[920000,48000,52000,80000,1100000],'원안 총 1,100,000 CR');
  assert.equal(chapterReport(19,{...run,id:'feed-cap',bounty:99000}).bounty,80000,'드론 수당 ceiling');
  assert.equal(chapterReport(19,{...run,id:'feed-none',flags:{relays:0,swift:false}}).gross,920000+80000);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,54,'+54B on the first clear (오염 중계 드론 잔해)');
  assert.ok(p.unlocks.stage19Shop);assert.equal(freshProfile().unlocks.stage19Shop,false);
  assert.ok(loadProfile(storage({...p,unlocks:{}})).unlocks.stage19Shop);
  assert.equal(edition.open(storage(p)).contractState(contracts[19]),'출격 가능','chapter 20 opens after 19 (MERGE-S20)');
  assert.equal(stage19.mission.earnings({...run,id:'feed-x'}).base,920000);
  // P-02 (b): the 원안 '4,000B 프론티어 최상위 각성' stays a shown phrase; the act caps decide the levels.
  assert.match(chapterRegistry.chapters[18].debrief.unlockLine,/4,000B/);
});

test('chapter 19 is an invincible-boss chapter (P-05 (a)): the mask is not a boss, the three golden drones are',()=>{
  const c=chapterRegistry.chapters.find(c=>c.number===19);
  assert.equal(c.type,'invincible');assert.equal(stage19.chapterType,'invincible');
  assert.deepEqual(Object.keys(c.bossBalance).sort(),['golden1','golden2','golden3']);
  assert.equal(bossBalance.campaign[19].mask,undefined,'no balance row for the mask');
  assert.match(standard,/무적 보스 장/);assert.match(standard,/invincible/);
  for(const n of [1,2,3]){
    const f=feedEnemies['golden'+n];
    assert.equal(f.hp,[8500,9800,12400][n-1],'원안 AP');assert.equal(f.stability,1500,'원안 ACS');
    assert.equal(bossBalance.campaign[19]['golden'+n][0],0,'spec-type (tier 0)');
    assert.ok(bossArmor['golden'+n]&&bossTraits({type:'golden'+n})?.range);
  }
  // Checkpoints: one before each drone, and the supply before the ring (F-53).
  assert.deepEqual(stage19.checkpoints.map(p=>p.id),['feed-b-checkpoint','feed-golden2-checkpoint','feed-c-checkpoint','feed-ring-supply']);
  assert.ok(stage19.checkpoints.slice(0,3).every(p=>p.refill));
  assert.deepEqual(stage19.checkpoints.slice(0,3).map(p=>p.bosses[0]),goldenIds);
  assert.ok(stage19.services.some(s=>s.id==='feed-ring-service'&&s.checkpoint));
  // 'boss-ace-b': the mask and the drones (fiery, berserk).
  for(const id of [maskId,...goldenIds])assert.equal(stage19.intro[id].musicTrack,'boss-ace-b',id);
  assert.equal(stage19.intro[maskId].type,'B3');
});

test('chapter 19 layout: the feed highway climbs 4,200 m to the +320 m ring; zone heights, overpass, relays, conveyor, recovery',()=>{
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(r.actor.z-start.z)<.5);assert.equal(r.view.yaw,0);
  // 원안 2.1: 4,200 m (the road to the ring's rim, then across the ring), +20 -> +120 (A), +260 (B), +320 (C).
  assert.ok(routeEnd+2*ring.outer>=4100&&routeEnd+2*ring.outer<=4200,'route '+(routeEnd+2*ring.outer));
  assert.deepEqual(zones.map(z=>z.s),[0,1200,2900]);
  assert.deepEqual([heightAt(0),heightAt(1200),heightAt(2900),heightAt(3400)].map(Math.round),[20,120,260,320]);
  assert.equal(ring.height,320);assert.equal(feedSurface(ring.x+150,ring.z,330),320,'the rim deck');
  assert.equal(feedSurface(ring.x,ring.z,330),320-ring.dish,'the projection dish');
  // The deck carries a frame from above only (a frame under it rises through the hologram).
  const p=feedPoint(1500,10);assert.ok(Math.abs(feedSurface(p.x,p.z,heightAt(1500)+.5)-heightAt(1500))<.05);assert.equal(feedSurface(p.x,p.z,heightAt(1500)-8),null);
  const o=feedPoint(2200,overpass.side);assert.ok(Math.abs(deckUnder(o.x,o.z)-heightAt(2200)-overpass.lift)<.5,'the left overpass, +22 m');
  // It branches off the road's left edge level with the deck (a frame runs onto it).
  const j=feedPoint(overpass.from+2,-36);assert.ok(Math.abs(deckUnder(j.x,j.z)-heightAt(overpass.from+2))<.6,'the overpass joins the road');
  // Two relays per zone, off the road edge.
  assert.equal(relays.length,6);assert.deepEqual(['feed-a','feed-b','feed-c'].map(z=>relays.filter(d=>d.zone===z).length),[2,2,2]);
  for(const d of relays)assert.ok(Math.abs(d.side)>32+4,d.id);
  // The conveyor runs zone B only.
  assert.equal(conveyorSpeedAt(600),0);assert.equal(conveyorSpeedAt(2000),conveyor.speed);assert.equal(conveyorSpeedAt(3200),0);
  // Spawns clear of every collider and over the floor.
  for(const wave of stage19.waves)for(const sp of wave.units){
    const s=stage19.enemies[sp.type];
    const pos=center({...sp,y:sp.altitude,center:s.center??2.05});
    assert.equal(solidAt(r.stage,pos,s.radius*.64),null,sp.id);
  }
  const fam=f=>r.stage.solids.filter(s=>s.family===f);
  assert.ok(fam('feed-piers').length>=40,'the light-column piers');assert.equal(fam('feed-relay-pylons').length,6);
  assert.equal(fam('feed-ring-masts').length,6);assert.ok(fam('feed-gantries').length>=9,'the gantries');
});

test('the conveyor pushes a frame on the zone B deck back down the road; a frame in the air rides free',()=>{
  const r=roadRun(2000,{zonesOn:['feed-mask','feed-b']});
  for(const u of r.units)if(u.faction!=='ally')u.departed=true;
  const s0=feedStation(r.actor.x,r.actor.z).s;
  stepUntil(r,()=>false,2,()=>({...idleInput()}));
  const s1=feedStation(r.actor.x,r.actor.z).s;
  assert.ok(s0-s1>conveyor.speed*2*.8,'pushed back '+(s0-s1));
  // In the air (12 m over the deck) it does not move.
  const q=feedPoint(2000,0);place(r.actor,q,q.height+12);r.actor.grounded=false;
  const before=feedStation(r.actor.x,r.actor.z).s;
  r.step({...idleInput(),fly:true},dt);
  assert.ok(Math.abs(feedStation(r.actor.x,r.actor.z).s-before)<.5);
});

test('road recovery: 70 m under the deck the frame is put back on the road (350 damage), near the ring on its rim',()=>{
  const r=roadRun(800);
  for(const u of r.units)if(u.faction!=='ally')u.departed=true;
  const p=feedPoint(800,60);place(r.actor,p,heightAt(800)-fall.depth-2);
  const hp=r.actor.hp;r.step(idleInput(),dt);
  assert.ok(Math.abs(r.actor.y-feedSurface(r.actor.x,r.actor.z,r.actor.y+.5))<.6,'back on the deck');
  assert.equal(hp-r.actor.hp,fall.damage);
  const q={x:ring.x+ring.outer+20,z:ring.z};place(r.actor,q,ring.height-fall.depth-5);r.feedProgress=feedStation(q.x,q.z);
  r.step(idleInput(),dt);
  const dr=Math.hypot(r.actor.x-ring.x,r.actor.z-ring.z);
  assert.ok(dr>=ring.inner-1&&dr<=ring.outer+1&&Math.abs(r.actor.y-ring.height)<1,'on the ring rim');
});

test('the Smile Mask is invulnerable and not lockable; its badge bombs are always warned and one burst is under 30 % of AP',()=>{
  const r=roadRun(700,{zonesOn:['feed-mask']});
  const u=withMask(r);
  assert.ok(!targetable(u),'not lockable (원안 본체는 무시해)');
  const hp=u.hp;r.hit(u,50000,500,'player',center(u),1,'blast',center(r.actor),{slot:0});assert.equal(u.hp,hp,'no damage');
  assert.equal(stage19.mission.damage(r,u,9999,{by:'player'}),0);
  // The model: the 60 m egg drawn by the field on the unit's 30 m hit radius (보이는 것 = 닿는 것).
  assert.equal(maskFrame().model,maskModel);assert.equal(hullDesigns[maskModel]?.shape,'mask');assert.equal(maskSize.height,2*maskSize.radius);
  // Bombs: the warning comes before every burst; a burst on the pilot is 580.
  const warns=[],hits=[];const emit=r.emit.bind(r);
  r.emit=(t,d={})=>{if(t==='warning'&&d.id===maskId)warns.push({t:r.time,...d});if(t==='feedBomb')hits.push({t:r.time,...d});emit(t,d);};
  r.feed.bombAt=r.time;
  const start=r.actor.hp;
  stepUntil(r,run=>hits.length>=3,30,run=>{quiet(run);return idleInput();});
  assert.ok(hits.length>=3);
  for(const h of hits)assert.ok(warns.some(w=>w.kind==='mortar'&&w.t<=h.t-maskRules.bomb.lead+1e-6),'warned '+maskRules.bomb.lead+' s before');
  assert.equal(maskRules.bomb.damage,580);assert.ok(maskRules.bomb.damage<=r.actor.maxHp*.3);
  assert.ok(start-r.actor.hp>=580,'a still pilot is hit');
});

test('the dopamine pulse drags only the reticle (P-09 (a)): the view never moves, rounds follow the drag, 12° over 3.0 s',()=>{
  const r=roadRun(1500,{zonesOn:['feed-mask','feed-b']});
  const u=withMask(r);
  for(const v of r.units)if(v.faction!=='ally'&&v.type!=='mask')v.departed=true;
  r.feed.bombAt=Infinity;r.feed.pulseAt=r.time;r.feed.asked.add(5);   // test: T-05 marked asked (the first pulse otherwise waits for a quiet radio)
  const warns=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='warning'&&d.kind==='pulse')warns.push(r.time);emit(t,d);};
  stepUntil(r,run=>run.feed.pulse,2,()=>idleInput());
  const p=r.feed.pulse;assert.ok(p&&warns.length===1,'warned');
  assert.equal(p.fire-p.at,maskRules.pulse.tell);assert.equal(p.until-p.fire,maskRules.pulse.seconds);
  assert.deepEqual([maskRules.pulse.tell,maskRules.pulse.seconds,Math.round(maskRules.pulse.max*180/Math.PI)],[1,3,12]);
  const view={yaw:r.view.yaw,pitch:r.view.pitch};
  stepUntil(r,run=>run.time>=p.fire+1,3,()=>idleInput());
  assert.deepEqual({yaw:r.view.yaw,pitch:r.view.pitch},view,'the camera and the view stay the pilot\'s');
  const off=pullOffset(r);assert.ok(off&&Math.abs(off.angle-maskRules.pulse.max)<1e-6,'full drag at 1 s: '+off?.angle);
  // A round leaves along the dragged reticle, toward the mask.
  let dir=null;const emit2=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='fire'&&!dir)dir=d.dir;emit2(t,d);};
  stepUntil(r,()=>dir,1,()=>({...idleInput(),fire:[true,false,false,false]}));
  assert.ok(dir,'fired');
  const yaw=Math.atan2(dir.x,-dir.z),pitch=Math.asin(dir.y);
  const dev=Math.hypot(Math.atan2(Math.sin(yaw-view.yaw),Math.cos(yaw-view.yaw)),pitch-view.pitch);
  assert.ok(dev>maskRules.pulse.max*.7&&dev<maskRules.pulse.max*1.35,'deviation '+dev);
  // The envelope eases in 0.4 s and out 0.5 s.
  assert.ok(Math.abs(pullEnvelope(p,p.fire+.2)-.5)<1e-9);assert.ok(Math.abs(pullEnvelope(p,p.until-.25)-.5)<1e-9);assert.equal(pullEnvelope(p,p.until+.1),0);
  // After it the rounds go where the view looks again.
  stepUntil(r,run=>run.time>p.until+.3,5,()=>idleInput());assert.equal(pullOffset(r),null);
});

test('golden drones: they run ahead of the pilot, Qwen cuts their road (shield down, full damage), the shield takes 65 % / 75 %',()=>{
  const r=roadRun(1180,{zonesOn:['feed-mask']});
  for(const v of r.units)if(v.faction!=='ally'&&v.type!=='relay')v.departed=true;
  stepUntil(r,()=>false,.5,()=>idleInput());
  r.zones.add('feed-b');
  assert.ok(stepUntil(r,run=>live(run,goldenIds[0])?.golden?.state==='flee',10,()=>idleInput()),'1호 wakes as the pilot comes near');
  const g=live(r,goldenIds[0]);
  assert.equal(g.maxHp,Math.round(8500*bossBalance.campaign[19].golden1[1]));
  assert.equal(goldenFrame(1).model,goldenModel);assert.equal(hullDesigns[goldenModel]?.shape,'heart');assert.equal(goldenSize.width,2*g.spec.radius);
  // It keeps its lead from a still pilot (within the lock range) and runs from a moving one.
  stepUntil(r,()=>false,3,()=>idleInput());
  const gap=feedStation(g.x,g.z).s-feedStation(r.actor.x,r.actor.z).s;
  assert.ok(gap>20&&gap<=goldenRules.maxLead+10,'lead '+gap);
  assert.equal(goldenDamage(r,g,1000),350,'the notification shield: 35 %');
  // Qwen (joined) cuts its road.
  assert.ok(stepUntil(r,run=>g.golden.state==='blocked',goldenRules.block.every+goldenRules.block.first+2,()=>idleInput()),'blocked by the Bao Bits');
  assert.equal(goldenDamage(r,g,1000),1000,'shield down');
  assert.ok(g.bossOpeningUntil>r.time,'the opening');
  const blocked=g.golden.s;stepUntil(r,()=>false,1,()=>idleInput());assert.equal(g.golden.s,blocked,'it stops');
  const g3={type:'golden3',golden:{state:'flee'}};assert.equal(goldenDamage(r,g3,1000),250,'3호 strong shield 25 %');
});

test('like drones arm before they burst (warned); Qwen\'s Bao Bits shoot them first',()=>{
  assert.deepEqual([feedEnemies.like.hp,feedEnemies.like.stability],[1100,250],'원안 AP 1,100, ACS 250');
  assert.ok(qwenFire.damage>=feedEnemies.like.hp,'one Bao Bit shot downs a like drone');
  const r=roadRun(300,{zonesOn:['feed-mask']});
  for(const v of r.units)if(v.faction!=='ally')v.departed=true;
  const arms=[],bursts=[];const emit=r.emit.bind(r);
  r.emit=(t,d={})=>{if(t==='feedLikeArm')arms.push({t:r.time,...d});if(t==='feedLikeBurst')bursts.push({t:r.time,...d});emit(t,d);};
  // A lone like drone 40 m ahead, Qwen not yet with the pilot (she holds her post).
  const p=feedPoint(340,0);
  r.spawnFlight({id:'test-like',units:[{id:'test-like-1',type:'like',x:p.x,z:p.z,y:p.height+3,altitude:p.height+3,home:{x:p.x,y:p.height+3,z:p.z},dropped:true}]});
  const q=live(r,qwenId);q.departed=true;
  assert.ok(stepUntil(r,()=>bursts.length,12,()=>idleInput()),'it bursts');
  assert.ok(arms.length&&bursts[0].t-arms[0].t>=likeRules.armSeconds-1e-6,'armed first');
  assert.ok(likeRules.damage<=r.actor.maxHp*.3);
});

test('a drone restart: the 2호 checkpoint brings 2호 back whole and keeps 1호 down',()=>{
  const r=roadRun(1960,{zonesOn:['feed-mask','feed-b','feed-golden1-down']});
  r.priorDefeats.add(goldenIds[0]);
  for(const v of r.units)if(v.faction!=='ally')v.departed=true;
  r.zones.add('feed-golden2');
  assert.ok(stepUntil(r,run=>run.checkpointId==='feed-golden2-checkpoint',3,()=>idleInput()),'saved at 2호');
  const rec=checkpointRecord(r);
  const b=launch(chapterKit,rec);
  assert.ok(b.priorDefeats.has(goldenIds[0]));assert.ok(!b.priorDefeats.has(goldenIds[1]));
  stepUntil(b,()=>false,1,()=>idleInput());
  assert.ok(live(b,goldenIds[1]),'2호 is back');assert.ok(!live(b,goldenIds[0]));
});

test('오염 확산: a golden drone left alive 95 s from its wake fails the chapter; the restart is that drone checkpoint',()=>{
  const r=roadRun(1180,{zonesOn:['feed-mask']});
  for(const v of r.units)if(v.faction!=='ally'&&v.type!=='relay')v.departed=true;
  r.zones.add('feed-b');
  assert.ok(stepUntil(r,run=>run.checkpointId==='feed-b-checkpoint',3,()=>idleInput()),'saved at 1호');
  const rec=checkpointRecord(r);
  assert.ok(stepUntil(r,run=>live(run,goldenIds[0])?.golden?.state==='flee',10,()=>idleInput()),'1호 wakes');
  assert.equal(goldenRules.spread.seconds,95);
  // Test setup: the still frame is kept topped up (the rule under test is the spread, not the bombs).
  assert.ok(stepUntil(r,run=>run.status==='lost',goldenRules.spread.seconds+3,run=>{run.actor.hp=run.actor.maxHp;return idleInput();}),'the feed spreads');
  assert.ok(r.zones.has('feed-failed'));assert.equal(stage19.failMessage,'오염 피드 확산');
  const b=launch(chapterKit,checkpointRecord(r)??rec);
  assert.equal(b.status,'active');assert.ok(!b.zones.has('feed-failed'));
  stepUntil(b,()=>false,1,()=>idleInput());
  assert.ok(live(b,goldenIds[0]),'1호 back whole');assert.equal(b.status,'active');
});

function chase(arm,run,cam,reset){
  const a=run.actor,v=run.view,s=Math.sin(v.yaw),c=Math.cos(v.yaw),d=11.5,p=v.pitch;
  const goal={x:a.x+2.55*c-s*d*Math.cos(p),y:a.y+6.25-Math.sin(p)*d,z:a.z+2.55*s+c*d*Math.cos(p)};
  const pivot=arm.pivotFor(run.stage,a);arm.aim(run.stage,pivot,goal,dt,reset);
  if(reset)Object.assign(cam,goal);else{const e=1-Math.exp(-15*dt);for(const k of ['x','y','z'])cam[k]+=(goal[k]-cam[k])*e;}
  arm.settle(run.stage,a,pivot,cam);
  return cam;
}
function retryable(mode){
  const fast=mode!=='entry',shortest=mode==='shortest';
  return {assembly:shortest?{...chapterKit,booster:'tps-04'}:fast?tuned:chapterKit,state:{fast,shortest,hardLock:fast}};
}
async function sortie(mode){
  const {assembly,state}=retryable(mode);
  let r=launch(assembly),retries=0;
  const timeline=[],events=[],kills=[],hits=[],likeKills={qwen:0,pilot:0};
  const watch=run=>{
    run.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,stageTime:run.time,chainOf:call.chainOf,attempt:retries});
    const emit=run.emit.bind(run);
    run.emit=(type,data={})=>{
      if(['feedLine','feedGoldenWake','feedBlock','feedPulse','feedBomb','feedLikeBurst','zone','end','checkpoint','destroy','warning','wingJoin','feedMaskArrive','bossIntro'].includes(type))
        events.push({type,id:data.id,n:data.n,kind:data.kind,time:run.time,voice:run.comms.time,attempt:retries});
      if(type==='destroy'&&data.id!==run.actor.id){kills.push({id:data.id,time:run.time,attempt:retries});
        const u=run.units.find(v=>v.id===data.id);if(u?.type==='like'&&u.lastHitBy)likeKills[u.lastHitBy==='third'?'qwen':'pilot']++;}
      emit(type,data);
    };
    const hit=run.hit.bind(run);
    run.hit=(v,damage,...args)=>{
      const before=v===run.actor?v.hp:null;hit(v,damage,...args);
      if(v===run.actor&&before-v.hp>0){
        const src=args[6]!=null?run.units.find(u=>u.id===args[6]):run.firingUnit;
        hits.push({t:run.time,amount:before-v.hp,share:(before-v.hp)/v.maxHp,source:args[6]??src?.id??null,warned:Boolean(args[5]?.bossAttack)||Boolean(src&&(src.attackWarningUntil??-1)>=run.time-1.5)||!src?.spec?.boss,attempt:retries});
      }
    };
  };
  watch(r);
  let peak=0,arm=new SpringArm(),cam={x:0,y:0,z:0},camFresh=true;
  const camera={frames:0,inside:0,near:0,body:0};
  for(let n=0;n<60*1500;n++){
    if(r.status==='lost'&&retries<3){const saved=checkpointRecord(r);retries++;r=launch(assembly,saved);watch(r);arm=new SpringArm();camFresh=true;continue;}
    if(r.status!=='active')break;
    const before=r.time;
    r.step(feedPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      // Round the gantries, the relay pylons and the ring masts: the chase camera never enters a collider.
      if(!r.combatComplete){
        chase(arm,r,cam,camFresh);camFresh=false;camera.frames++;
        if(solidAt(r.stage,cam,0))camera.inside++;
        if(solidAt(r.stage,cam,.12))camera.near++;
        const a=r.actor;if(cam.y<a.y+2*a.center&&cam.y>a.y&&Math.hypot(cam.x-a.x,cam.z-a.z)<a.radius*.8)camera.body++;
      }else camFresh=true;
    }
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  let minGap=Infinity;
  for(const st of starts){const prev=ends.filter(e=>e.attempt===st.attempt&&e.time<=st.time+1e-9).at(-1);if(prev)minGap=Math.min(minGap,st.time-prev.time);}
  const final=retries;
  const first=(type,id,extra=()=>true)=>events.find(e=>e.type===type&&(id==null||e.id===id)&&e.attempt===final&&extra(e))??
    events.find(e=>e.type===type&&(id==null||e.id===id)&&extra(e));
  // Each line against its event in the attempt where the line was spoken (a checkpoint restart replays from the anchor).
  const plan=[
    ['T-01','브리핑 · 역주행 개시',()=>({voice:0})],
    ['T-02','Zone A · 퀜 합류(T-01 뒤)',a=>find('wingJoin',null,a)],
    ['T-03','스마일 가면 첫 방송',a=>find('feedLine',null,a,e=>e.n===3)],
    ['T-04','황금 드론 1호 파괴',a=>find('zone','feed-golden1-down',a)],
    ['T-05','도파민 유혹 펄스 발동',a=>find('feedPulse',null,a)],
    ['T-06','황금 드론 3호 파괴 · 오염 피드 붕괴',a=>find('zone','feed-golden3-down',a)],
    ['T-07','스마일 가면 잠적 · 남쪽 사막 지진 경보',a=>find('zone','feed-clear',a)],
    ['T-08','스테이지 클리어 · 20스테이지 예고(T-07 뒤)',a=>find('zone','feed-clear',a)],
  ];
  function find(type,id,attempt,extra=()=>true){return events.find(e=>e.type===type&&(id==null||e.id===id)&&e.attempt===attempt&&extra(e));}
  const moments=plan.map(([line,event,pick])=>{
    const call=[...starts].reverse().find(s=>s.id==='s19-t'+line.slice(2));
    const e=call?pick(call.attempt):null;
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf&&s.attempt===call.attempt);
    // A line asked while another take plays starts after it (never cut): measure from the later of the event and that end.
    const busy=call&&e?.voice!=null?ends.filter(f=>f.attempt===call.attempt&&f.time>=e.voice-1e-9&&f.time<=call.time+1e-9).map(f=>f.time).at(-1):null;
    const from=parent?.voiceEnd??(e?.voice!=null?Math.max(e.voice,busy??-Infinity):null);
    return {line,event,attempt:call?.attempt??null,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s19-t01');
  const s=r.feed;
  const wakes=goldenIds.map(id=>first('feedGoldenWake',id)?.time??null),downs=goldenIds.map(id=>kills.filter(k=>k.id===id).at(-1)?.time??null);
  const fights=goldenIds.map((_,i)=>wakes[i]!=null&&downs[i]!=null?downs[i]-wakes[i]:null);
  const finalHits=hits.filter(h=>h.attempt===final);
  const report={mode,status:r.status,retries,time:r.time,peak,minGap,moments,t01:t01?.stageTime,kills:kills.length,camera,
    feed:{bombs:s.bombSerial??0,bombHits:s.bombHits??0,pulses:s.pulses??0,pullPeak:s.pullPeak??0,pulledShots:s.pulledShots??0,blocks:s.blocks??0,
      qwenKills:likeKills.qwen,pilotKills:likeKills.pilot,likeHits:s.likeHits??0,recoveries:s.recoveries??0,conveyed:s.conveyed??0},
    zoneB:first('zone','feed-b')?.time??null,zoneC:first('zone','feed-c')?.time??null,wakes,downs,fights,
    bossSeconds:fights.every(f=>f!=null)?fights.reduce((a,b)=>a+b,0):null,
    hits:{count:finalHits.length,unwarned:finalHits.filter(h=>!h.warned).length,maxShare:Math.max(0,...finalHits.map(h=>h.share))},
    ledger:r.ledger,events:events.filter(e=>e.type!=='warning')};
  const suffix=mode==='entry'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage19'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const st=[...starts].reverse().find(c=>c.id===k);if(st)lastStarts.push(st);}
  assert.deepEqual(lastStarts.map(e=>e.id).sort(),[...keys].sort());
  assert.ok(keys.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const st=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !st||e.time+1e-8>=st.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=43.4+1e-6,peak);
  for(const m of moments.slice(1))
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2.5),JSON.stringify(m));
  assert.ok(camera.frames>600,'camera frames '+camera.frames);
  assert.deepEqual([camera.inside,camera.near,camera.body],[0,0,0],'camera through a pylon, a mast or a gantry');
  // Fairness (13.4.2): no unwarned damage, one hit under 30 % of AP.
  assert.equal(report.hits.unwarned,0,JSON.stringify(finalHits.filter(h=>!h.warned).slice(0,4)));
  assert.ok(report.hits.maxShare<=.30+1e-9,report.hits.maxShare);
  // Qwen's Bao Bits take half of the like drones or more (원안 '절반 이상 자동 요격').
  assert.ok(likeKills.qwen>=likeKills.pilot&&likeKills.qwen>0,JSON.stringify(report.feed));
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&l.bounty<=80000,JSON.stringify(l));
  assert.equal(l.gross,920000+l.relays+l.swift+l.bounty);
  // Lengths (P-06): the chapter 40~50 % of 원안 12~15 min (288~450 s); the three drone chases 40~50 % of 원안 6 min
  // (144~180 s, counter kit).
  if(mode==='entry'){
    assert.ok(report.time>=288&&report.time<=450,'chapter '+report.time);
    assert.ok(report.bossSeconds>=144&&report.bossSeconds<=180,'drones '+report.bossSeconds);
  }
  const p=freshProfile();p.clearedStages=Array.from({length:18},(_,i)=>i+1);const credits=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-credits,l.net);
  return report;
}
test('chapter 19 counter equipment runs the feed with inputs only, every call uncut and on its event',()=>sortie('entry'));
test('chapter 19 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 19 short booster route ties the action to every call',()=>sortie('shortest'));
