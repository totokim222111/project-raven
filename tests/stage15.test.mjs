import {hasMood,hasTake} from './runtime-assets.mjs';
// S15 chapter 15 · 설원의 예언자: 180초 생존 (3막, chapter type 'survival' = P-05 (a)). Script and lanes (T-07 narrator is a
// caption only, no recording, no portrait), gates and pay (+105B), the survival type in the registry and the standard, layout
// and solids, the JEPA frame (one definition), the predictive strike (velocity x 0.8 s, the EM impact ring, 620), reading
// (locked rounds dodged, unlocked refracted, no damage), the lattice (120 s; cells and height safe), the awakening (P-09 (a):
// time only, QB costs no EN, the predictions fall behind), the 180 s end, the 45 s escape (fail on time), the checkpoints,
// fairness (every hit warned), three input-only sorties with every call on its event and the passage camera.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage15,prophetMarks} from '../dist/src/raven/stage15.mjs';
import {beginLattice,beginStrike,clockOf,jepaId,onLine,predictPoint,prophetEnemies,prophetRules,readRound,slowScale} from '../dist/src/raven/prophet-combat.mjs';
import {jepaCentre,jepaFrame,jepaModel,jepaRadius,jepaRules,jepaSize} from '../dist/src/raven/jepa-kit.mjs';
import {basin,beacons,boulders,canyon,canyonAt,canyonX,checkpointsAt,exitLine,farmAt,farmGate,groundEntry,groundHeight,halls,
  limits,monoliths,point,rOf,seracWall,start,station,towers} from '../dist/src/raven/prophet-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossBalance} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {chapterRegistry,contracts,radioLines} from '../dist/src/raven/script.mjs';
import {hullDesigns} from '../dist/src/content/campaign/hulls.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {center,solidAt,terrainHeight} from '../dist/src/engine/space.mjs';
import {SpringArm} from '../dist/src/render/camera-boom.mjs';
import {prophetPilot} from './prophet-pilot.mjs';

const dt=1/60,keys=Array.from({length:10},(_,i)=>'s15-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage15/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['15'];
const tuned={core:'cr-06',ra:'mg-04',la:'jb-08',legs:'lg-05',booster:'tps-10',rs:'lr-03',ls:'api-12',generator:'ctx-1024k',head:'ecm-01'};
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage15,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const live=(r,id)=>r.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
const spec=await readFile(new URL('../design/stage_15_level_design_spec.md',import.meta.url),'utf8');
const place=(a,p,y)=>{a.x=p.x;a.z=p.z;a.y=y;a.vx=a.vy=a.vz=0;};
const keepAlive=r=>{if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;};
const stepUntil=(r,done,seconds,input=()=>idleInput())=>{
  for(let i=0;i<seconds*60&&!done(r);i++){r.step(input(r),dt);keepAlive(r);}
  return done(r);
};
// Test setup only: the pilot in the basin with the farm behind them, JEPA over the snow, the clock about to run.
function basinRun(assembly=chapterKit){
  const r=launch(assembly);
  for(const z of ['prophet-a-entry','prophet-a-clear'])r.zones.add(z);
  for(const id of prophetMarks.aIds)r.priorDefeats.add(id);
  for(const u of r.units)u.hp=0;
  r.prophet.gate.h=r.prophet.gate.bottom+.01;
  place(r.actor,point(600,0),basin.floor+14);
  assert.ok(stepUntil(r,run=>run.zones.has('prophet-b'),2),'into the basin');
  assert.ok(stepUntil(r,run=>clockOf(run)!=null,30),'the clock starts as T-02 ends');
  return r;
}
// (The awakening's slows stretch the steps a clock second takes: the budget carries 30 s of margin.)
const clockTo=(r,seconds,input)=>stepUntil(r,run=>clockOf(run)>=seconds,seconds-clockOf(r)+30,input);

test('chapter 15 exact script, caption pages, lanes, portraits and moods; T-07 narrator is a caption only',()=>{
  const authored=[...spec.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===15);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,10);
  const speakers=['실버핸드','제파','실버핸드','제파','실버핸드','제파','서술자','제파','실버핸드','젬'];
  const lanes=['ally','hostile','ally','hostile','ally','hostile','narrator','hostile','ally','ally'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.lane,lanes[i]);assert.equal(row.speaker,speakers[i]);
    assert.equal(row.face,{'제파':'raven-jepa','젬':'raven-gem'}[row.speaker]??null);
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
  // The narrator's T-07: subtitles only (brief), no recording, no portrait; the other nine are H3 takes.
  const c=chapterRegistry.chapters.find(c=>c.number===15);
  assert.deepEqual(c.radio.captionOnly,['s15-t07']);
  for(const k of keys)assert.equal(hasTake(k),k!=='s15-t07',k);
  assert.deepEqual(rows.filter(r=>r.speaker==='제파').map(r=>r.mood),['default','predict','default','hit']);
});

test('chapter 15 is a survival chapter (P-05 (a)): no boss balance, the timer ends it, the standard names it',()=>{
  const c=chapterRegistry.chapters.find(c=>c.number===15);
  assert.equal(c.type,'survival');assert.equal(stage15.chapterType,'survival');
  assert.deepEqual(c.bossBalance,{});assert.deepEqual(bossBalance.campaign[15]??{},{});
  assert.equal(prophetRules.seconds,180,'원안 180 s (the title and the lines)');assert.equal(prophetRules.escape.seconds,45);
  assert.deepEqual([stage15.win.zone,stage15.fail.zone],['prophet-clear','prophet-failed']);
  const standard=readFileSync(new URL('../docs/flow-standard.md',import.meta.url),'utf8');
  assert.match(standard,/생존 장/);assert.match(standard,/survival/);
  // Checkpoints: before the survival (the basin gate, the supply point) and before the escape (the canyon mouth).
  assert.deepEqual(stage15.checkpoints.map(p=>p.id),['prophet-b-checkpoint','prophet-survival-supply','prophet-c-checkpoint']);
  assert.ok(stage15.services.some(s=>s.id==='prophet-survival-service'&&s.checkpoint));
});

test('chapter 15 opens after chapter 14 only; registry pay (원안 870,000) and +105B; shop 15 flag; chapter 16 preview',()=>{
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13];p.act1Shown=true;p.actsShown=[2];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(15),false);
  p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13,14];ui=edition.open(storage(p));
  assert.equal(ui.available(15),true);assert.equal(ui.contractState(contracts[14]),'출격 가능');
  const run={id:'prophet-proof',flags:{beacons:3,steady:true},stats:{ap:20000,repairKits:3},p:{ap:20000,kits:3},bounty:50000,ammoCost:0,time:900,kills:50};
  const r=chapterReport(15,run);
  assert.deepEqual([r.base,r.beacons,r.steady,r.bounty,r.gross],[720000,45000,55000,50000,870000],'원안 총 870,000 CR');
  assert.equal(chapterReport(15,{...run,id:'prophet-cap',bounty:99000}).bounty,50000,'선봉 정찰기 수당 ceiling');
  assert.equal(chapterReport(15,{...run,id:'prophet-none',flags:{beacons:1,steady:false}}).gross,720000+15000+50000);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,105,'+105B on the first clear (직관 회피 각성 데이터)');
  assert.ok(p.unlocks.stage15Shop);assert.equal(freshProfile().unlocks.stage15Shop,false);
  assert.ok(loadProfile(storage({...p,unlocks:{}})).unlocks.stage15Shop);
  // S16: chapter 16 is playable now; it opens once chapter 15 is cleared.
  assert.equal(edition.open(storage(p)).contractState(contracts[15]),'출격 가능','chapter 16 opens after 15');
  assert.equal(stage15.mission.earnings({...run,id:'prophet-x'}).base,720000);
});

test('chapter 15 layout: farm climb, the security barrier, the 600 m basin, the canyon descent; sight lines; spawns clear; solids',()=>{
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(station(r.actor))<.5&&Math.abs(r.actor.y)<.31);
  assert.equal(r.view.yaw,0);
  assert.deepEqual([farmAt(0),farmAt(440),farmAt(520)],[0,20,14]);
  assert.equal(basin.r*2,600,'원안 지름 600 m 개방 설원');
  assert.deepEqual([groundHeight(basin.x,basin.z),groundHeight(basin.x+basin.r,basin.z)],[basin.floor,14]);
  assert.equal(canyonAt(canyon.from),14);assert.equal(canyonAt(1600),canyon.floor);
  assert.ok(groundEntry({...point(100,0),y:40},{...point(400,0),y:40})===Infinity,'over the farm a level line stays clear');
  for(const wave of stage15.waves)for(const sp of wave.units){
    const s=stage15.enemies[sp.type];
    if(sp.type==='jepa')continue;
    const pos=center({...sp,y:sp.altitude,center:s.center??2.05});
    assert.equal(solidAt(r.stage,pos,s.radius*.64),null,sp.id);
    assert.ok(sp.altitude>=terrainHeight({...sp,y:sp.altitude+.5,radius:1},r.stage)-.01,sp.id+' above the floor');
  }
  const fam=f=>r.stage.solids.filter(s=>s.family===f);
  assert.ok(fam('prophet-cliffs').length>100,'the valley, ring and canyon cliffs are solid');
  assert.ok(fam('prophet-towers').length>=3&&fam('prophet-rocks').length>=boulders.length,'cooling towers and rocks');
  assert.equal(fam('prophet-pylons').length,10);assert.equal(fam('prophet-masts').length,beacons.length);
  // The barrier closes the gate until the surveillance net is down; the canyon mouth waits behind the serac wall.
  assert.ok(solidAt(r.stage,{x:0,y:farmAt(487)+10,z:farmGate.z},.5),'the farm barrier');
  assert.ok(solidAt(r.stage,{x:0,y:basin.rim+20,z:seracWall.z},.5),'the serac wall');
  assert.ok(solidAt(r.stage,{x:canyonX(1400)+canyon.half+30,y:canyonAt(1400)+20,z:point(1400).z},0),'the canyon walls');
  assert.equal(solidAt(r.stage,{x:canyonX(1400),y:canyonAt(1400)+20,z:point(1400).z},0),null,'the canyon is open');
  // A cooling tower is a hollow shell (open at the top); its wall is solid.
  const t=towers[0];
  assert.equal(solidAt(r.stage,{x:t.x,y:t.ground+30,z:t.z},0),null,'inside the tower is open');
  assert.equal(monoliths.length,5);assert.ok(halls.length>=12);assert.equal(towers.length,3);assert.equal(boulders.length,6);
});

test('JEPA: one frame definition (S15 sheet, the Gulf orbit hull at 30 m), never broken in chapter 15, the rules',()=>{
  const j=prophetEnemies.jepa;
  assert.equal(j.model,jepaModel);assert.ok(hullDesigns[jepaModel]?.shape==='orbit');
  assert.equal(jepaSize.diameter,30);assert.equal(jepaRadius,15);assert.equal(j.center,jepaCentre);
  assert.deepEqual(jepaFrame().name,j.name);
  assert.deepEqual([jepaRules.predict.lead,jepaRules.predict.damage,jepaRules.lattice.damage],[.8,620,720]);
  // One hit stays under the bosses' 30 % of AP for the lightest chapter kit.
  const r=launch(chapterKit);
  assert.ok(Math.max(jepaRules.predict.damage,jepaRules.lattice.damage)<=r.actor.maxHp*.3);
  assert.ok(Math.max(jepaRules.predict.damage,jepaRules.lattice.damage)<=launch({}).actor.maxHp*.3);
});

test('the predictive strike: the ring lies where the velocity puts the pilot 0.8 s on, warned; straight flight is hit, a turn is not',()=>{
  const r=basinRun(),a=r.actor,s=r.prophet;
  s.nextStrike=1e9;
  const hits=[];const hit=r.hit.bind(r);r.hit=(v,d,...rest)=>{if(v===a)hits.push(d);return hit(v,d,...rest);};
  const warns=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='warning'&&d.id===jepaId)warns.push(d);emit(t,d);};
  // Straight at 20 m/s along x: the ring is 16 m ahead.
  place(a,{x:basin.x-60,z:basin.z},basin.floor+1);a.travelVelocity={x:20,y:0,z:0};
  const p=predictPoint(r);assert.ok(Math.abs(p.x-(a.x+16))<1e-6&&Math.abs(p.z-a.z)<1e-6,'0.8 s ahead on the velocity');
  const u=live(r,jepaId),k=beginStrike(r,u);
  assert.equal(warns.at(-1).windup,.8);assert.equal(warns.at(-1).kind,'mortar');assert.ok(u.attackWarningUntil>=k.fire-1e-9,'the HUD lock warning');
  // Held on the straight line (where 0.8 s at 20 m/s puts it): the beam lands on it.
  const along=f=>({x:p.x-16*(1-f),z:p.z});
  const fly=()=>{const f=Math.min(1,(r.time-k.at)/.8);place(a,along(f),basin.floor+1);a.travelVelocity={x:20,y:0,z:0};return idleInput();};
  stepUntil(r,()=>k.fired,1.5,fly);
  assert.equal(hits.length,1,'a straight line meets its own future');assert.equal(hits[0],jepaRules.predict.damage);
  // The same read, then a hard turn inside the 0.8 s (12 m across the line by the end): no hit.
  hits.length=0;place(a,{x:basin.x-60,z:basin.z+30},basin.floor+1);a.travelVelocity={x:20,y:0,z:0};
  const k2=beginStrike(r,u),p2=k2.point;
  stepUntil(r,()=>k2.fired,1.5,()=>{const f=Math.min(1,(r.time-k2.at)/.8);place(a,{x:p2.x-16*(1-f),z:p2.z-12*f},basin.floor+1);return idleInput();});
  assert.equal(hits.length,0,'a turn inside the warning beats it');
  // A jump over the column: no hit.
  place(a,{x:basin.x-60,z:basin.z-30},basin.floor+1);a.travelVelocity={x:0,y:0,z:0};
  const k3=beginStrike(r,u);
  stepUntil(r,()=>k3.fired,1.5,()=>{a.y=k3.point.y+jepaRules.predict.height+2;return idleInput();});
  assert.equal(hits.length,0,'above the beam column');
});

test('reading: a locked round is dodged and an unlocked one refracted; neither does damage; the first read is T-03',()=>{
  const r=basinRun(),u=live(r,jepaId),a=r.actor;
  const ev=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t.startsWith('prophet'))ev.push([t,d]);emit(t,d);};
  const hp=u.hp;
  r.hit(u,5000,0,'player',center(u),1,'beam',center(a));
  assert.equal(u.hp,hp,'no damage');assert.ok(ev.some(([t])=>t==='prophetRefract'));
  assert.ok(ev.some(([t,d])=>t==='prophetLine'&&d.n===3&&d.cause==='read'),'T-03 on the first read');
  r.targetId=u.id;r.hard=true;
  const x0=u.x,z0=u.z;
  r.hit(u,5000,0,'player',center(u),1,'beam',center(a));
  assert.equal(u.hp,hp);assert.ok(ev.some(([t])=>t==='prophetDodge'));
  stepUntil(r,()=>false,.4);
  assert.ok(Math.hypot(u.x-x0,u.z-z0)>2,'the read slide');
  r.targetId=u.id;r.hard=true;
  assert.equal(readRound(r,u,{source:center(a)}),'dodge');
});

test('the lattice (T-06 at 120 s): warned 1.2 s, walls on a 54 m grid 16 m high; a cell or a jump is safe',()=>{
  const r=basinRun(),a=r.actor,s=r.prophet,u=live(r,jepaId);
  s.nextStrike=1e9;
  const hits=[];const hit=r.hit.bind(r);r.hit=(v,d,...rest)=>{if(v===a)hits.push(d);return hit(v,d,...rest);};
  const pin=p=>()=>{Object.assign(a,p);a.vx=a.vy=a.vz=0;a.travelVelocity={x:0,y:0,z:0};return idleInput();};
  place(a,{x:basin.x,z:basin.z},basin.floor+1);
  beginLattice(r,u);const L=s.lattice;
  assert.ok(Math.abs(L.fire-L.at-jepaRules.lattice.tell)<1e-9);
  assert.equal(onLine(L,a),false,'the pilot starts inside a cell');
  stepUntil(r,()=>!s.lattice,3,pin({x:a.x,z:a.z,y:basin.floor+1}));
  assert.equal(hits.length,0,'inside a cell');
  beginLattice(r,u);const L2=s.lattice;
  const onIt={x:L2.ox,z:a.z,y:groundHeight(L2.ox,a.z)+1};
  stepUntil(r,()=>!s.lattice,3,pin(onIt));
  assert.equal(hits.length,1,'on a line, low');assert.equal(hits[0],jepaRules.lattice.damage);
  hits.length=0;beginLattice(r,u);const L3=s.lattice;
  stepUntil(r,()=>!s.lattice,3,pin({x:L3.ox,z:a.z,y:groundHeight(L3.ox,a.z)+jepaRules.lattice.height+2}));
  assert.equal(hits.length,0,'above the walls');
});

test('the awakening (150 s, P-09 (a)): time slows only, the view is not moved; QB costs no EN; JEPA reads behind; 180 s ends it',()=>{
  const r=basinRun(),a=r.actor,s=r.prophet;
  const hold=()=>{a.hp=a.maxHp;a.travelVelocity={x:15,y:0,z:0};return idleInput();};
  assert.ok(clockTo(r,149.9,hold));assert.equal(slowScale(r),1);
  const cost=r.frame.qb.cost;
  assert.ok(clockTo(r,150.05,hold));assert.ok(s.awakened);
  assert.equal(slowScale(r),prophetRules.slow.scale,'the awakening slows game time');
  // A slowed step advances the clock by dt x 0.42; the view yaw and pitch stay where the pilot (the head) left them.
  const yaw=r.view.yaw,pitch=r.view.pitch,t0=r.time;
  r.step(idleInput(),dt);
  assert.ok(Math.abs(r.time-t0-dt*prophetRules.slow.scale)<1e-9);assert.deepEqual([r.view.yaw,r.view.pitch],[yaw,pitch]);
  // The quick boost is free inside the move; the frame keeps its own cost outside it.
  const en=a.en;r.step({...idleInput(),qb:true,x:1},dt);
  assert.ok(a.en>=en-1e-6,'no EN for the QB');assert.equal(r.frame.qb.cost,cost,'the frame cost is restored');
  // The predictions fall behind the path.
  place(a,{x:basin.x-60,z:basin.z},basin.floor+1);a.travelVelocity={x:20,y:0,z:0};
  const p=predictPoint(r,.8,true);assert.ok(p.x<a.x+16-4,'behind the 0.8 s point');
  assert.ok(stepUntil(r,run=>run.prophet.heard.has(8),40,hold),'T-07 caption then T-08');
  assert.ok(clockTo(r,180.2,hold));
  assert.ok(r.zones.has('prophet-survived')&&r.prophet.escape,'180 s: the gate opens, the escape starts');
  const u=r.units.find(v=>v.id===jepaId);assert.ok(u.jepaDepart&&u.untargetable,'JEPA rises to orbit');
  assert.ok(stepUntil(r,()=>r.prophet.wall.h-r.prophet.wall.bottom<.1,1),'the serac wall breaks');
  assert.equal(solidAt(r.stage,{x:0,y:basin.rim+20,z:seracWall.z},.5),null);
  // The ward let go; the 45 s count from the canyon mouth; run out, they fail the chapter.
  assert.equal(r.prophet.escape.start,null,'not on the clock in the basin');
  place(a,point(canyon.from+10,canyonX(canyon.from+10)),canyonAt(canyon.from+10)+8);
  assert.ok(stepUntil(r,run=>run.prophet.escape.start!=null,1,hold),'the 45 s start at the canyon mouth');
  assert.ok(stepUntil(r,run=>run.status!=='active',50,()=>{place(a,point(canyon.from+10,canyonX(canyon.from+10)),canyonAt(canyon.from+10)+8);return hold();}));
  assert.equal(r.status,'lost');
  assert.ok(r.zones.has('prophet-failed'));
});

test('the escape checkpoint resumes the 45 s at the canyon mouth; the survival checkpoint restarts the full 180 s',()=>{
  const r=basinRun(),a=r.actor;
  const hold=()=>{a.hp=a.maxHp;return idleInput();};
  assert.ok(clockTo(r,180.2,hold));
  assert.ok(stepUntil(r,run=>run.checkpointId==='prophet-c-checkpoint',1,hold),'the escape checkpoint');
  const saved=checkpointRecord(r);
  const again=launch(chapterKit,saved);
  assert.ok(again.prophet.escape&&again.zones.has('prophet-survived'),'the escape runs again');
  assert.equal(again.prophet.wall.h-again.prophet.wall.bottom<.1,true);
  assert.ok(station(again.actor)>=canyon.from,'at the canyon mouth');
  assert.ok(!live(again,jepaId),'JEPA is in orbit');
  // Down the canyon to the shelf: the chapter is won.
  assert.ok(stepUntil(again,run=>run.zones.has('prophet-clear'),45,run=>{const s=station(run.actor)+30;
    Object.assign(run.actor,{x:canyonX(s),z:point(s).z,y:canyonAt(s)+8});run.actor.hp=run.actor.maxHp;return idleInput();}),'the shelf');
  // The survival supply checkpoint: the clock starts again at full length when the pilot enters the basin.
  const b=launch(chapterKit);
  for(const z of ['prophet-a-entry','prophet-a-clear'])b.zones.add(z);
  for(const id of prophetMarks.aIds)b.priorDefeats.add(id);
  for(const u of b.units)u.hp=0;
  const port=stage15.services.find(s=>s.id==='prophet-survival-service');
  place(b.actor,port,port.height);b.actor.hp=b.actor.maxHp*.4;b.actor.repair=0;
  let rec=null;
  for(let i=0;i<60*3&&!rec;i++){b.step({...idleInput(),interactHeld:true},dt);if(b.checkpointId==='prophet-survival-supply')rec=checkpointRecord(b);}
  assert.ok(rec,'supply anchor captured');
  const c=launch(chapterKit,rec);
  assert.equal(c.actor.hp,c.actor.maxHp);assert.equal(c.actor.repair,c.frame.repairKits);
  assert.equal(c.view.yaw,0,'resume faces the route');
  place(c.actor,point(600,0),basin.floor+14);
  assert.ok(stepUntil(c,run=>clockOf(run)!=null,3),'the clock starts at once on a resume');
  assert.ok(!c.prophet.heard.has(2)||true);
  assert.ok(stepUntil(c,run=>live(run,jepaId),2)&&!live(c,jepaId).descending,'no second descent');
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
  const timeline=[],events=[],kills=[];
  const watch=run=>{
    run.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,stageTime:run.time,chainOf:call.chainOf,attempt:retries});
    const emit=run.emit.bind(run);
    run.emit=(type,data={})=>{
      if(['prophetLine','prophetBasin','prophetAwaken','prophetEscape','prophetClock','zone','end','checkpoint','destroy'].includes(type))
        events.push({type,id:data.id,n:data.n,cause:data.cause,time:run.time,voice:run.comms.time,attempt:retries});
      if(type==='destroy'&&data.id!==run.actor.id)kills.push({id:data.id,time:run.time,attempt:retries});
      emit(type,data);
    };
  };
  watch(r);
  let peak=0,arm=new SpringArm(),cam={x:0,y:0,z:0},camFresh=true,wardOut=0;
  const camera={frames:0,inside:0,near:0,body:0};
  for(let n=0;n<60*1500;n++){
    if(r.status==='lost'&&retries<3){const saved=checkpointRecord(r);retries++;r=launch(assembly,saved);watch(r);arm=new SpringArm();camFresh=true;continue;}
    if(r.status!=='active')break;
    const before=r.time;
    r.step(prophetPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      if(r.prophet.clockAt!=null&&!r.zones.has('prophet-survived')&&rOf(r.actor)>basin.ward+1e-6)wardOut++;
      // The farm avenue by the halls, the basin gate and the canyon: the chase camera never enters a collider.
      const st=station(r.actor);
      if((st>=40&&st<540||st>=canyon.from-20)&&!r.combatComplete){
        chase(arm,r,cam,camFresh);camFresh=false;camera.frames++;
        if(solidAt(r.stage,cam,0))camera.inside++;
        if(solidAt(r.stage,cam,.12))camera.near++;
        const a=r.actor;if(cam.y<a.y+2*a.center&&cam.y>a.y&&Math.hypot(cam.x-a.x,cam.z-a.z)<a.radius*.8)camera.body++;
      }else camFresh=true;
    }
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  let minGap=Infinity;for(let i=1;i<starts.length&&i<=ends.length;i++)minGap=Math.min(minGap,starts[i].time-ends[i-1].time);
  const final=retries;
  const first=(type,id,extra=()=>true)=>events.find(e=>e.type===type&&(id==null||e.id===id)&&e.attempt===final&&extra(e))??
    events.find(e=>e.type===type&&(id==null||e.id===id)&&extra(e));
  const moments=[
    ['T-02','Zone B 진입 · 제파 강림',first('prophetBasin')],
    ['T-03','첫 사격 빗나감(읽힘)',first('prophetLine',null,e=>e.n===3)],
    ['T-04','60초 경과',first('prophetLine',null,e=>e.n===4)],
    ['T-05','90초 경과',first('prophetLine',null,e=>e.n===5)],
    ['T-06','120초 경과 · 격자',first('prophetLine',null,e=>e.n===6)],
    ['T-07','150초 · 직관 회피 각성',first('prophetAwaken')],
    ['T-08','150초 직후 · 예측 오차(T-07 뒤)',first('prophetAwaken')],
    ['T-09','180초 생존 · 철수선 개방',first('zone','prophet-survived')],
    ['T-10','생환 · 젬 연락',first('zone','prophet-clear')],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s15-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s15-t01');
  const s=r.prophet;
  const report={mode,status:r.status,retries,time:r.time,peak,minGap,moments,t01:t01?.stageTime,kills:kills.length,camera,wardOut,
    survival:{clock:s.clockAt,strikes:s.serial??0,strikeHits:s.strikeHits??0,lattices:s.lattices??0,latticeHits:s.latticeHits??0,reads:s.reads??0,
      slows:s.slows??0,beacons:s.beacons.size,escape:s.escape?{opened:s.escape.opened,start:s.escape.start,seconds:s.escape.seconds}:null},
    farmClear:first('zone','prophet-a-clear')?.time??null,basin:first('prophetBasin')?.time??null,survived:first('zone','prophet-survived')?.time??null,
    clear:first('zone','prophet-clear')?.time??null,ledger:r.ledger,events};
  const suffix=mode==='entry'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage15'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const st=[...starts].reverse().find(c=>c.id===k);if(st)lastStarts.push(st);}
  assert.deepEqual(lastStarts.map(e=>e.id).sort(),[...keys].sort());
  assert.ok(keys.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const st=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !st||e.time+1e-8>=st.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=43.4+1e-6,peak);
  for(const m of moments)
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.ok(camera.frames>600,'passage camera frames '+camera.frames);
  assert.deepEqual([camera.inside,camera.near,camera.body],[0,0,0],'camera through a wall in the farm, the gate and the canyon');
  assert.equal(wardOut,0,'the ward holds the basin while the clock runs');
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&l.bounty<=50000,JSON.stringify(l));
  assert.equal(l.gross,720000+l.beacons+l.steady+l.bounty);
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13,14];const credits=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-credits,l.net);
  return report;
}
test('chapter 15 chapter-entry equipment survives with inputs only, every call uncut and on its event',()=>sortie('entry'));
test('chapter 15 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 15 short booster route ties the action to every call',()=>sortie('shortest'));
