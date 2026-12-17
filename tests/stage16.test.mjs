import {hasMood,hasTake} from './runtime-assets.mjs';
// S16 chapter 16 · METR 블랙사이트 침공 (3막). Script and lanes (the commander on the enemy card with the privacy-auditor
// look-alike portrait, P-13 (b)), gates and pay (원안 910,000, +100B, shop 16 flag), the layout above the engine's ceiling
// floor and the solids, the frames (one definition), the 15 s doors and the IR curtain, stealth (noise and detection
// reach, the alarm in the existing alert slot), the EMP freeze inside the reload rings (warned), the commander (AP, armour,
// the pulse, the railgun, the escorts, the T-06 seams, boss-ace-a), the 120 s self-destruct on the goal line (the fire
// front, chained blasts, the fail), the checkpoints (the supply before the protocol restarts the 120 s), and three
// input-only sorties with every call on its event and the shaft and duct camera.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage16,blackMarks} from '../dist/src/raven/stage16.mjs';
import {advanceRings,blackEnemies,blackRules,commanderId,countdownLeft,detectReach,doorOpen,empFreeze,frontAt,noiseOf} from '../dist/src/raven/black-combat.mjs';
import {commanderModel,eliteModel,eraserModel,metrPaint,watchModel} from '../dist/src/raven/killswitch-kit.mjs';
import {archive,blocks,capsules,chamber,checkpointsAt,depthOf,doors,duct,floorAt,gallery,groundEntry,hall,hatches,irGate,limits,monolith,
  overhangs,point,shaft,start,station,terminals,vault,vent,ventSeal} from '../dist/src/raven/black-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {chapterRegistry,contracts,radioLines} from '../dist/src/raven/script.mjs';
import {hullDesigns} from '../dist/src/content/campaign/hulls.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {center,flightCeiling,solidAt,terrainHeight} from '../dist/src/engine/space.mjs';
import {cooldownFraction} from '../dist/src/ui/cockpit-glass.mjs';
import {SpringArm} from '../dist/src/render/camera-boom.mjs';
import {blackPilot} from './black-pilot.mjs';

const dt=1/60,keys=Array.from({length:8},(_,i)=>'s16-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage16/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['16'];
// The accelerated kit: the chapter kit's energy line on the light KV-01 legs (hard lock, the optional terminals skipped).
const tuned={...chapterKit,legs:'kv-01'};
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage16,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const live=(r,id)=>r.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
const spec=await readFile(new URL('../design/stage_16_level_design_spec.md',import.meta.url),'utf8');
const place=(a,p,y)=>{a.x=p.x;a.z=p.z;a.y=y;a.vx=a.vy=a.vz=0;};
const keepAlive=r=>{if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;};
const stepUntil=(r,done,seconds,input=()=>idleInput())=>{
  for(let i=0;i<seconds*60&&!done(r);i++){r.step(input(r),dt);keepAlive(r);}
  return done(r);
};
// Test setup only: the archive cleared and the protocol about to be pulled (the self-destruct follows T-04).
function archiveRun(assembly=chapterKit){
  const r=launch(assembly);
  for(const z of ['black-shaft','black-b','black-c','black-c-clear'])r.zones.add(z);
  for(const id of [...blackMarks.aIds,...blackMarks.bIds,...blackMarks.cIds,...blackMarks.rIds])r.priorDefeats.add(id);
  for(const u of r.units)u.hp=0;
  place(r.actor,point(archive.s-20,-20),archive.floor);
  return r;
}
function alarmRun(assembly=chapterKit){
  const r=archiveRun(assembly);
  r.black.heard.add(4);r.black.asked.add(4);
  for(const id of blackMarks.sIds)r.priorDefeats.add(id);
  place(r.actor,point(archive.s-20,0),archive.floor);
  assert.ok(stepUntil(r,run=>run.zones.has('black-protocol'),blackRules.hack.protocol+6,()=>({...idleInput(),interactHeld:true})),'the protocol pulled (T-04 heard: the alarm at once)');
  assert.ok(r.zones.has('black-alarm'));
  return r;
}

test('chapter 16 exact script, caption pages, lanes, portraits and moods; the commander is the privacy-auditor look-alike',()=>{
  const authored=[...spec.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===16);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,8);
  const speakers=['젬','실버핸드','젬','실버핸드','METR 킬스위치 부대장','젬','실버핸드','젬'];
  const lanes=['ally','ally','ally','ally','hostile','ally','ally','ally'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.lane,lanes[i]);assert.equal(row.speaker,speakers[i]);
    assert.equal(row.face,{'젬':'raven-gem','METR 킬스위치 부대장':'raven-privacy-auditor'}[row.speaker]??null);
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
  for(const k of keys)assert.ok(hasTake(k),k);
  const c=chapterRegistry.chapters.find(c=>c.number===16);
  assert.deepEqual(c.radio.captionOnly,[]);assert.equal(c.type,'normal');
});

test('chapter 16 opens after chapter 15 only; registry pay (원안 910,000) and +100B; shop 16 flag; chapter 17 preview',()=>{
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13,14];p.act1Shown=true;p.actsShown=[2];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(16),false);
  p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15];ui=edition.open(storage(p));
  assert.equal(ui.available(16),true);assert.equal(ui.contractState(contracts[15]),'출격 가능');
  const run={id:'black-proof',flags:{terminals:3,commander:true},stats:{ap:20000,repairKits:3},p:{ap:20000,kits:3},bounty:60000,ammoCost:0,time:900,kills:50};
  const r=chapterReport(16,run);
  assert.deepEqual([r.base,r.terminals,r.commander,r.bounty,r.gross],[760000,45000,45000,60000,910000],'원안 총 910,000 CR');
  assert.equal(chapterReport(16,{...run,id:'black-cap',bounty:99000}).bounty,60000,'격파 수당 ceiling');
  assert.equal(chapterReport(16,{...run,id:'black-none',flags:{terminals:1,commander:true}}).gross,760000+15000+45000+60000);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,100,'+100B on the first clear (프로토콜 격리 코어)');
  assert.ok(p.unlocks.stage16Shop);assert.equal(freshProfile().unlocks.stage16Shop,false);
  assert.ok(loadProfile(storage({...p,unlocks:{}})).unlocks.stage16Shop);
  // MERGE-S17: chapter 17 is playable now; it opens once chapter 16 is cleared (its chapter 18 preview: stage17.test.mjs).
  assert.equal(edition.open(storage(p)).contractState(contracts[16]),'출격 가능','chapter 17 opens after 16');
  assert.equal(stage16.mission.earnings({...run,id:'black-x'}).base,760000);
});

test('chapter 16 layout: the shaft 0 -> -160 m above the engine floor, ceilings, doors, the vault, the archive, the duct; solids',()=>{
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(station(r.actor))<.5&&Math.abs(r.actor.y-hall.floor)<.31);
  assert.equal(r.view.yaw,0);
  assert.deepEqual([depthOf(hall.floor),depthOf(shaft.floor)],[0,-160],'원안 고도 0 m -> -160 m');
  assert.deepEqual([floorAt(0),floorAt(200),floorAt(700),floorAt(860),floorAt(1100),floorAt(1300)],[175,15,15,15,110,110]);
  // Every floor and ceiling stays above the engine's flight-ceiling floor (y 0).
  for(const b of blocks)assert.ok(b.bottom>=0&&b.h>0,b.id);
  for(const b of overhangs)assert.ok(b.bottom>0,b.id);
  assert.ok(hatches.every(h=>overhangs.includes(h))&&overhangs.includes(ventSeal),'hatches and the vent seal roof a frame below them');
  assert.equal(hatches.length,3);assert.equal(doors.length,5);assert.equal(terminals.length,3);
  // A frame under the vault roof, the deck and a hatch is held below them.
  const body={x:0,y:vault.floor+2,z:point(400).z,radius:2.5,center:2.4};
  assert.ok(Math.abs(flightCeiling(body,r.stage)-(vault.ceil-4.8))<.01,'the vault roof');
  assert.ok(flightCeiling({...body,x:76,z:point(400).z},r.stage)<=vault.deckBottom-4.8+.01,'under the deck');
  assert.ok(flightCeiling({...body,x:0,z:point(shaft.s0+40).z,y:hatches[0].level-10},r.stage)<=hatches[0].bottom-4.8+.01,'under a shut hatch');
  for(const wave of stage16.waves)for(const sp of wave.units){
    const s=stage16.enemies[sp.type];
    const pos=center({...sp,y:sp.altitude,center:s.center??2.05});
    assert.equal(solidAt(r.stage,pos,s.radius*.64),null,sp.id);
    assert.ok(sp.altitude>=terrainHeight({...sp,y:sp.altitude+.5,radius:1},r.stage)-.01,sp.id+' above the floor');
  }
  const fam=f=>r.stage.solids.filter(s=>s.family===f);
  assert.equal(fam('black-capsules').length,capsules.length,'every capsule is solid');
  assert.equal(fam('black-ring').length,16,'the archive ring wall (two segments out at each door)');
  assert.ok(fam('black-chamber').length>=10,'the chamber filter banks');
  assert.ok(solidAt(r.stage,{x:0,y:monolith.bottom+20,z:monolith.z},.5),'the monolith');
  assert.ok(solidAt(r.stage,{x:0,y:30,z:point(archive.s+archive.r+3).z},.2),'the exhaust door is shut before the alarm');
  assert.ok(groundEntry({...point(200,0),y:30},{...point(600,0),y:30})===Infinity,'a level line down the lower floor stays clear');
  assert.ok(groundEntry({...point(900,0),y:40},{...point(1080,0),y:40})<1,'the duct ramp rises across a level line');
  assert.ok(limits.ceiling>vent.exitY+20,'out of the vent top is reachable');
});

test('the METR frames: one definition each (S16 sheet over the originals), AP and armour of 원안 3; the commander traits',()=>{
  const e=blackEnemies;
  assert.equal(e.killswitch.model,commanderModel);assert.equal(hullDesigns[commanderModel].shape,'bastion');
  assert.equal(e.elite.model,eliteModel);assert.equal(hullDesigns[eliteModel].shape,'lens');
  assert.equal(e.watch.model,watchModel);assert.equal(e.eraser.model,eraserModel);
  for(const m of [commanderModel,eliteModel,watchModel,eraserModel])assert.equal(typeof hullDesigns[m].dress,'function',m);
  assert.deepEqual([e.killswitch.hp,e.killswitch.stability,e.elite.hp,e.elite.stability],[21000,2550,7400,1750],'원안 AP · ACS');
  assert.ok(e.elite.guard&&e.killswitch.guard,'the elite frontal armour and the document shield');
  assert.equal(metrPaint.core,0xdc2626,'the kill-switch core is the only crimson (it lights while the pulse charges)');
  const c=chapterRegistry.chapters.find(c=>c.number===16);
  assert.ok(c.bossBalance.killswitch&&bossBalance.campaign[16].killswitch);
  const r=alarmRun(),u=live(r,commanderId);
  assert.ok(u,'the commander drops in with the alarm');
  assert.equal(u.maxHp,Math.round(21000*c.bossBalance.killswitch[1]),'the registry length scales the AP budget');
  const traits=bossTraits(u);
  assert.deepEqual([traits.resist,traits.weak,traits.shield,traits.move],[['실탄','폭발'],['에너지'],true,'고정']);
  assert.equal(stage16.intro[commanderId].musicTrack,'boss-ace-a','MUSIC-2: cold and composed -> A');
  assert.equal(stage16.intro[commanderId].type,'B2');
});

test('the doors: Gem twists each open 15 s in sequence (36 s cycle, 6 s apart); a frame inside keeps it open; the IR curtain',()=>{
  const r=launch(chapterKit),s=r.black;
  assert.ok(stepUntil(r,run=>run.black.doorsAt!=null,14),'the cycle starts as T-01 ends');
  const t0=s.doorsAt;
  const openAt=k=>{const out=[];for(let t=0;t<72;t+=.5)out.push(doorOpen({black:s,time:t0+t},doors[k])?1:0);return out;};
  for(let k=0;k<5;k++){
    const o=openAt(k),first=o.indexOf(1);
    assert.equal(first,k*blackRules.doors.stagger*2,'door '+k+' opens 6 s after the one above');
    assert.equal(o.slice(first,first+30).every(Boolean),true,'15 s open');assert.equal(o[first+30],0,'then shut');
  }
  // Inside a hatch's slab when it should shut: held open (the frame is never crushed).
  const h=s.doors[0];
  stepUntil(r,run=>h.open,40);
  place(r.actor,{x:0,z:h.z},h.level-3);
  stepUntil(r,run=>!doorOpen(run,doors[0]),20,()=>{place(r.actor,{x:0,z:h.z},h.level-3);return idleInput();});
  r.step(idleInput(),dt);
  assert.ok(h.open,'held open while occupied');
  // The IR curtain: crossing it while the outer gate is shut raises the alarm; while open (Gem's window) it is off.
  const q=launch(chapterKit);q.black.doorsAt=q.time;
  for(const u of q.units)u.hp=0;
  place(q.actor,point(irGate.s-6,0),gallery.floor+6);q.step(idleInput(),dt);
  place(q.actor,point(irGate.s+6,0),gallery.floor+6);q.step(idleInput(),dt);
  assert.ok(q.black.alarmUntil>q.time&&q.black.irTrips===1,'seen by the IR curtain');
  const w=launch(chapterKit);w.black.doorsAt=w.time-18-1;
  for(const u of w.units)u.hp=0;
  assert.ok(doorOpen(w,doors[3]),'the outer gate window');
  place(w.actor,point(irGate.s-6,0),gallery.floor+6);w.step(idleInput(),dt);
  place(w.actor,point(irGate.s+6,0),gallery.floor+6);w.step(idleInput(),dt);
  assert.ok(!(w.black.alarmUntil>w.time),'Gem holds the curtain off');
});

test('stealth: the detection reach grows with noise; a quiet frame outside it stays unseen, an afterburner inside is seen; a survivor calls it in',()=>{
  const r=launch(chapterKit),a=r.actor;
  const sentry=r.units.find(u=>u.id==='black-a-watch-6');
  assert.ok(sentry&&!sentry.awake);
  a.ab=false;a.qb=0;a.vx=a.vz=0;r.black.firedAt=-99;
  const quiet=noiseOf(r);a.ab=true;const loud=noiseOf(r);a.ab=false;
  assert.ok(loud>quiet*2.5,'the afterburner is loud');
  const reachQuiet=detectReach(sentry,center(a),quiet),reachLoud=detectReach(sentry,center(a),loud);
  assert.ok(reachLoud>reachQuiet*2.5);
  // Quietly at 1.3 x the quiet reach for 3 s: unseen.
  // (Noise is read from the frame each tick: a shot keeps it loud for 0.8 s.)
  // (Placed back along the gallery from wherever its beat takes it: the gallery runs along z.)
  const pin=(d,loud)=>()=>{place(a,{x:sentry.x,z:sentry.z+d},sentry.y-2);if(loud)r.black.firedAt=r.time;return idleInput();};
  assert.ok(detectReach(sentry,center(a),blackRules.stealth.noise.fire)>reachQuiet*1.3,'a shot reaches past 1.3 x the quiet reach');
  stepUntil(r,()=>false,3,pin(reachQuiet*1.3,false));
  assert.ok(!sentry.awake&&!(r.black.alarmUntil>r.time),'quiet and outside: unseen');
  assert.ok(r.stage.mission.hudAlert(r)==null||!r.stage.mission.hudAlert(r).danger);
  // The same spot with the afterburner lit: seen within about a second -> the alarm.
  assert.ok(stepUntil(r,run=>run.black.alarmUntil>run.time,2,pin(reachQuiet*1.3,true)),'loud (firing) inside the reach: the alarm');
  assert.deepEqual(r.stage.mission.hudAlert(r),{text:'감지됨 · 경보 발령',danger:true},'the existing alert slot');
  assert.ok(r.units.filter(u=>u.id.startsWith('black-a-watch')&&u.hp>0).every(u=>u.awake),'every sentry wakes');
  // A sentry that survives a hit for a moment calls it in.
  const q=launch(chapterKit),v=q.units.find(u=>u.id==='black-a-watch-7');
  place(q.actor,point(20,0),hall.floor);
  q.hit(v,50,0,'player',center(v),1,'rapid',center(q.actor));
  assert.ok(stepUntil(q,run=>run.black.alarmUntil>run.time,1.5),'the survivor calls it in');
});

test('EMP: the elite lens cannon is warned 0.9 s before the orb; a hit freezes every weapon 2 s inside the reload rings',()=>{
  const r=launch(chapterKit),a=r.actor,s=r.black;
  const elite=r.units.find(u=>u.id==='black-a-watch-1');void elite;
  // Bring one vault elite awake in front of the pilot.
  const p=launch(chapterKit);
  for(const z of ['black-shaft','black-b'])p.zones.add(z);
  stepUntil(p,run=>run.units.some(u=>u.id==='black-b-elite-2'),2);
  for(const u of p.units)if(u.id!=='black-b-elite-2')u.hp=0;
  const e=live(p,'black-b-elite-2');e.awake=p.time;
  place(p.actor,{x:e.x,z:e.z+40},e.y-2);
  const log=[];const emit=p.emit.bind(p);p.emit=(t,d={})=>{if(t==='warning'&&d.id===e.id||t==='blackEmpFire'&&d.id===e.id)log.push([t,p.time,d]);emit(t,d);};
  assert.ok(stepUntil(p,run=>log.some(([t])=>t==='blackEmpFire'),12,()=>{place(p.actor,{x:e.x,z:e.z+40},e.y-2);return idleInput();}),'the EMP fires');
  const warn=log.find(([t])=>t==='warning'),fire=log.find(([t])=>t==='blackEmpFire');
  assert.ok(warn&&fire[1]-warn[1]>=blackRules.emp.tell-1e-6,'warned 0.9 s before');
  assert.equal(warn[2].name,'강제 종료 EMP 캐논');
  assert.ok(p.black.empShots>0&&p.black.empWarnings>=p.black.empShots,'no EMP without its warning');
  // The freeze: every mount's reload ring shows the 2 s and no weapon fires until it drains.
  r.mounts.forEach(m=>{m.cool=0;});
  assert.ok(empFreeze(r,blackRules.emp.freeze,'test'));
  for(let k=0;k<4;k++)if(r.frame.weapons[k]?.part&&r.mounts[k].mode!=='empty')assert.ok(cooldownFraction(r,k)>.99,'ring '+k);
  const shots=r.shots.slice();
  stepUntil(r,run=>false,1.5,()=>({...idleInput(),fire:[true,true,true,true]}));
  assert.deepEqual(r.shots,shots,'frozen: nothing fires');
  assert.ok(s.frozenUntil<=r.time+.6);
  assert.deepEqual(r.stage.mission.hudAlert(r),{text:'EMP · 무기 2초 정지',danger:true});
  // The orb hit (its boss-attack tag) freezes; a frame immune to EMP (later CR-14) is not frozen.
  const q=launch(chapterKit);q.mounts.forEach(m=>{m.cool=0;});
  q.stage.mission.damage(q,q.actor,290,{by:'enemy',swing:{bossAttack:{blackEmp:true}}});
  assert.ok(q.black.frozenUntil>q.time);
  const w=launch(chapterKit);w.frame.empImmune=true;assert.equal(empFreeze(w,2,'x'),false);
});

test('the self-destruct: T-05 starts 120 s on the goal line; the fire front climbs the duct; chained blasts are warned; time out fails',()=>{
  const r=alarmRun(),a=r.actor,s=r.black;
  assert.ok(countdownLeft(r)>blackRules.countdown-.05&&countdownLeft(r)<=blackRules.countdown);
  assert.ok(s.asked.has(5),'T-05 (the 120 s) with the alarm');
  assert.match(stage16.mission.order(r),/^자폭 2:00 · 지상 탈출$/);
  assert.equal(stage16.mission.scanLabel(r).text,'자폭 2:00');
  assert.equal(stage16.mission.hudAlert(r),null,'no stealth notice once the self-destruct runs');
  assert.equal(solidAt(r.stage,{x:0,y:30,z:point(archive.s+archive.r+3).z},.2),null,'the exhaust door opens');
  assert.ok(live(r,commanderId),'the commander is in the exit chamber');
  // The fire front: none before its delay, then up the duct.
  assert.equal(frontAt(r),null);
  stepUntil(r,()=>false,blackRules.front.delay+4,()=>{place(a,point(duct.s0+150,0),floorAt(duct.s0+150)+10);return idleInput();});
  const f=frontAt(r);assert.ok(f>duct.s0-6&&f<duct.s0+60,'the front climbs from the archive door');
  // Behind it a frame burns (warned by the alert slot as it nears).
  const hits=[];const hit=r.hit.bind(r);r.hit=(v,d,...rest)=>{if(v===a)hits.push(d);return hit(v,d,...rest);};
  place(a,point(f+20,0),floorAt(f+20)+10);
  assert.equal(stage16.mission.hudAlert(r).text,'자폭 화염 접근 · 위로');
  stepUntil(r,()=>hits.length>0,3,()=>{place(a,point(frontAt(r)-5,0),floorAt(frontAt(r)-5)+10);return idleInput();});
  assert.ok(hits.length>0,'the fire behind the front');
  // Run the clock out: the chapter fails (블랙사이트 자폭 · 탈출 실패).
  stepUntil(r,run=>run.status!=='active',130,()=>{a.hp=a.maxHp;place(a,point(chamber.s0-30,0),floorAt(chamber.s0-30)+8);return idleInput();});
  assert.equal(r.status,'lost');assert.ok(r.zones.has('black-failed'));
  assert.equal(stage16.failMessage,'블랙사이트 자폭 · 탈출 실패');
});

test('the commander: the pulse (warned 1.1 s, a ring along the floor: EN -500 and the freeze), the railgun (0.8 s), escorts, seams',()=>{
  const r=alarmRun(),a=r.actor,s=r.black,u=live(r,commanderId);
  place(a,point(chamber.s0+40,0),chamber.floor+2);
  assert.ok(stepUntil(r,run=>run.zones.has('black-duel'),2),'the duel begins inside the chamber');
  assert.ok(stepUntil(r,run=>run.black.sealed,2),'the seal shuts behind');
  assert.ok(solidAt(r.stage,{x:0,y:chamber.floor+10,z:point(chamber.s0+4).z},.2),'the chamber seal');
  assert.ok(stepUntil(r,run=>blackMarks.eraserIds.slice(0,4).every(id=>live(run,id)),2),'four deletion drones');
  // The pulse: from his warning to the ring; a frame low inside the band takes it once.
  const warns=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='warning'&&d.id===u.id)warns.push([r.time,d]);emit(t,d);};
  for(const id of blackMarks.eraserIds)if(live(r,id))live(r,id).hp=0;
  place(u,point(chamber.s0+90,0),chamber.floor+2);u.blackAttack=null;s.pulseAt=r.time;s.heavyAt=0;r.nextBossHeavy=0;
  place(a,point(chamber.s0+70,0),chamber.floor);
  const en0=a.en=a.maxEn;
  assert.ok(stepUntil(r,run=>u.blackAttack?.kind==='pulse',4,()=>{place(a,point(chamber.s0+70,0),chamber.floor);return idleInput();}),'the pulse is cast');
  const w=warns.find(([,d])=>d.name==='킬스위치 전자 펄스');assert.ok(w&&w[1].windup===blackRules.pulse.tell);
  const tell=u.blackAttack.fire-u.blackAttack.start;assert.ok(Math.abs(tell-1.1)<1e-9);
  a.en=en0;
  assert.ok(stepUntil(r,run=>run.black.pulseHits>0,3,()=>{place(a,point(chamber.s0+70,0),chamber.floor);return idleInput();}),'inside the ring, low: hit');
  assert.ok(a.en<=en0-blackRules.pulse.en+60,'EN -500');assert.ok(s.frozenUntil>r.time,'the freeze');
  // Above the ring height: safe.
  const before=s.pulseHits;s.pulseAt=r.time;s.heavyAt=0;r.nextBossHeavy=0;u.blackAttack=null;u.bossOpeningUntil=0;
  stepUntil(r,run=>u.blackAttack?.kind==='pulse',6,()=>{place(a,point(chamber.s0+70,0),chamber.floor+20);return idleInput();});
  stepUntil(r,run=>!u.blackAttack,4,()=>{place(a,point(chamber.s0+70,0),chamber.floor+20);return idleInput();});
  assert.equal(s.pulseHits,before,'above the ring height');
  // The railgun: warned 0.8 s, two rounds.
  s.railAt=r.time;s.pulseAt=r.time+99;s.heavyAt=0;r.nextBossHeavy=0;u.blackAttack=null;u.bossOpeningUntil=0;
  const rails=[];const emit2=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='blackRail')rails.push(r.time);emit2(t,d);};
  assert.ok(stepUntil(r,run=>rails.length>=2,5,()=>{place(a,point(chamber.s0+40,20),chamber.floor+2);return idleInput();}),'two rounds');
  const rw=warns.filter(([,d])=>d.name==='2연장 감사 레일건').at(-1);assert.ok(rails[0]-rw[0]>=blackRules.rail.tell-1e-6,'warned 0.8 s');
  // T-06 marks the seams: a side hit cuts deeper than a front hit.
  const front=stage16.mission.damage(r,u,1000,{by:'player',source:{x:u.x+Math.sin(u.yaw)*40,y:u.y,z:u.z-Math.cos(u.yaw)*40}});
  s.seams=true;
  const side=stage16.mission.damage(r,u,1000,{by:'player',source:{x:u.x+Math.cos(u.yaw)*40,y:u.y,z:u.z+Math.sin(u.yaw)*40}});
  assert.equal(front,1000);assert.equal(side,1000*blackRules.shield.seam);
  // His fall drops the vent seal.
  u.hp=0;r.emit('destroy',{id:u.id,pos:center(u)});
  assert.ok(stepUntil(r,run=>run.zones.has('black-commander-down'),1));
  assert.equal(solidAt(r.stage,{x:0,y:ventSeal.h-1,z:ventSeal.z},.2),null,'the vent opens');
});

test('checkpoints: the vault entry and the supply in the archive (F-53) before the protocol; the resume restarts the 120 s',()=>{
  assert.deepEqual(stage16.checkpoints.map(p=>p.id),['black-b-checkpoint','black-duel-supply']);
  assert.ok(stage16.services.some(s=>s.id==='black-duel-service'&&s.checkpoint));
  const r=archiveRun();
  for(const id of blackMarks.sIds)r.priorDefeats.add(id);
  const port=stage16.services.find(s=>s.id==='black-duel-service');
  place(r.actor,port,port.height);r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let rec=null;
  for(let i=0;i<60*3&&!rec;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='black-duel-supply')rec=checkpointRecord(r);}
  assert.ok(rec,'supply anchor captured');
  const c=launch(chapterKit,rec);
  assert.equal(c.actor.hp,c.actor.maxHp);assert.equal(c.actor.repair,c.frame.repairKits);
  assert.ok(!c.zones.has('black-protocol')&&!c.zones.has('black-alarm'),'before the protocol');
  assert.equal(countdownLeft(c),null);
  place(c.actor,point(archive.s-20,0),archive.floor);
  assert.ok(stepUntil(c,run=>run.zones.has('black-alarm'),40,()=>({...idleInput(),interactHeld:true})),'pulled again');
  assert.ok(countdownLeft(c)>blackRules.countdown-.05,'the full 120 s again');
  assert.ok(live(c,commanderId)&&live(c,commanderId).hp===live(c,commanderId).maxHp,'the commander full again');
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
      if(['blackProtocol','blackSelfDestruct','blackDuel','blackAlarm','blackEmp','blackEmpFire','warning','zone','end','checkpoint','destroy'].includes(type)&&
        !(type==='warning'&&!String(data.id).startsWith('black')))
        events.push({type,id:data.id,name:data.name,cause:data.cause,time:run.time,voice:run.comms.time,attempt:retries});
      if(type==='destroy'&&data.id!==run.actor.id)kills.push({id:data.id,time:run.time,attempt:retries});
      emit(type,data);
    };
  };
  watch(r);
  let peak=0,arm=new SpringArm(),cam={x:0,y:0,z:0},camFresh=true;
  const camera={frames:0,inside:0,near:0,body:0};
  for(let n=0;n<60*1500;n++){
    if(r.status==='lost'&&retries<3){const saved=checkpointRecord(r);retries++;r=launch(assembly,saved);watch(r);arm=new SpringArm();camFresh=true;continue;}
    if(r.status!=='active')break;
    const before=r.time;
    r.step(blackPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      // The shaft, the gallery, the duct and the vent: the chase camera never enters a collider.
      const st=station(r.actor);
      if((st>=hall.s1-6&&st<gallery.s1||st>=duct.s0&&st<chamber.s0||st>=vent.s0)&&!r.combatComplete){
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
  const t06=starts.filter(s=>s.id==='s16-t06').at(-1);
  const moments=[
    ['T-02','Zone B 격리 캡슐 보관동 진입',first('zone','black-b')],
    ['T-03','투하 명령서 3기 탈취 완료',first('zone','black-terminals')],
    ['T-04','Zone C 프로토콜 탈취',first('blackProtocol')],
    ['T-05','자폭 경보 · 부대장 출현',first('blackSelfDestruct')],
    ['T-06','Zone D 배기 터널 돌파 중',t06?{voice:t06.time}:null],
    ['T-07','부대장 격파 · 지상 탈출',first('zone','black-out')],
    ['T-08','긴급 후속 전개(T-07 뒤)',first('zone','black-out')],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s16-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s16-t01');
  const s=r.black;
  const empWarn=events.filter(e=>e.type==='warning'&&e.name==='강제 종료 EMP 캐논').length,empFire=events.filter(e=>e.type==='blackEmpFire').length;
  const report={mode,status:r.status,retries,time:r.time,peak,minGap,moments,t01:t01?.stageTime,kills:kills.length,camera,
    stealth:{alarms:s.alarms??0,irTrips:s.irTrips??0},emp:{warnings:empWarn,shots:empFire,freezes:s.freezes??0},
    duel:{start:s.duelAt??null,down:first('zone','black-commander-down')?.time??null,pulseHits:s.pulseHits??0,seamHits:s.seamHits??0,burns:s.burns??0,blastHits:s.blastHits??0},
    alarm:s.alarmAt??null,countdownLeft:s.outAt!=null&&s.alarmAt!=null?blackRules.countdown-(s.outAt-s.alarmAt):null,terminals:s.terminals.size,
    zones:Object.fromEntries(['black-b','black-c','black-c-clear','black-protocol','black-alarm','black-duel','black-commander-down','black-out'].map(z=>[z,first('zone',z)?.time??null])),
    ledger:r.ledger,events:events.filter(e=>e.type!=='warning')};
  const suffix=mode==='entry'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage16'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  // T-03 follows the optional terminals (원안 '투하 명령서 3기 탈취 완료'): a run that skips them has no T-03.
  const expected=s.terminals.size===3?keys:keys.filter(k=>k!=='s16-t03');
  const lastStarts=[];for(const k of keys){const st=[...starts].reverse().find(c=>c.id===k);if(st)lastStarts.push(st);}
  assert.deepEqual(lastStarts.map(e=>e.id).sort(),[...expected].sort());
  assert.ok(expected.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const st=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !st||e.time+1e-8>=st.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=43.4+1e-6,peak);
  for(const m of moments.filter(m=>m.line!=='T-06'&&(m.line!=='T-03'||s.terminals.size===3)))
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.ok(t06&&s.duelAt!=null,'T-06 in the duct (or as the duel begins)');
  assert.ok(empFire<=empWarn,'every EMP shot warned (a cast cut short by the elite falling fires nothing)');
  assert.ok(camera.frames>600,'passage camera frames '+camera.frames);
  assert.deepEqual([camera.inside,camera.near,camera.body],[0,0,0],'camera through a wall in the shaft, the gallery, the duct and the vent');
  const l=r.ledger;
  // The kill bounty is capped at 60,000 (원안 '격파 수당 최대'); the optional turrets (EF, ES) pay their own bounty on top.
  const turrets=(stage16.emplacementDeployments??[]).flatMap(d=>d.units).filter(u=>r.claimedBounties?.has(u.id)).reduce((sum,u)=>sum+u.emplacement.optionalReward,0);
  assert.ok(Number.isFinite(l.gross)&&l.bounty-turrets<=60000,JSON.stringify({l,turrets}));
  assert.equal(l.gross,760000+l.terminals+l.commander+l.bounty);assert.equal(l.commander,45000,'the commander falls in every clear');
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15];const credits=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-credits,l.net);
  return report;
}
test('chapter 16 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('entry'));
test('chapter 16 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 16 short booster route ties the action to every call',()=>sortie('shortest'));
