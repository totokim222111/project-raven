import {hasMood} from './runtime-assets.mjs';
// S13-A chapter 13 · 거울의 매복: 위조 시그널 (3막 개막). Script and lanes (Mythos on the violet mirror card), gates and pay,
// layout and solids, the two frames (one definition each), the forged Claude hologram, GLM's forged lock on the decoys
// (hard lock rules intact), Kimi's band and EN drain (never pinned at 0), the 2:1 chain checkpoints, three input-only
// sorties with every call on its event and the throat camera, resume.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage13,mirrorMarks} from '../dist/src/raven/stage13.mjs';
import {decoys,drainShotId,forging,glmId,kimiId,mimicId,mirrorEnemies,mirrorRules} from '../dist/src/raven/mirror-combat.mjs';
import {glmModel,kimiModel} from '../dist/src/raven/mirror-kit.mjs';
import {basin,beacons,cap,checkpointsAt,crater,floorY,gate,groundAt,groundEntry,leaners,panes,pillars,platters,point,seal,start,station,throat}
  from '../dist/src/raven/mirror-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {bossTraitRows} from '../dist/src/raven/hangar.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {contracts,radioLines} from '../dist/src/raven/script.mjs';
import {radioEventBudget} from '../dist/src/raven/radio.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {center,flightCeiling,solidAt,terrainHeight} from '../dist/src/engine/space.mjs';
import {SpringArm} from '../dist/src/render/camera-boom.mjs';
import {mirrorPilot} from './mirror-pilot.mjs';

const dt=1/60,F=floorY,keys=Array.from({length:10},(_,i)=>'s13-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage13/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['13'],tuned={core:'cr-06',ra:'pl-03',la:'jb-08',legs:'lg-05',booster:'tps-10',rs:'lr-03',ls:'api-12',generator:'ctx-1024k',head:'ecm-01'};
const flags=['stage13Shop','arenaB09Glm','arenaB08Kimi'];
const launch=(assembly,record,patch=p=>p)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});patch(p);return new ContractSortie(stage13,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const unit=(r,id)=>r.units.find(u=>u.id===id);
const live=(r,id)=>r.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
const spec=await readFile(new URL('../design/stage_13_level_design_spec.md',import.meta.url),'utf8');
const behind=[...mirrorMarks.aIds,...mirrorMarks.beaconIds,...mirrorMarks.scoutIds,...mirrorMarks.bDroneIds];
// Test setup only: the pilot at the basin with the canyon and the corridor behind them (the supply resume state).
function duelRun(assembly=kits.encounters['mirror-duo-supply'],anchor='mirror-duo-supply'){
  const r=launch(assembly);
  for(const z of ['mirror-a','mirror-a-clear','mirror-b','mirror-b-clear','mirror-gate-open'])r.zones.add(z);
  for(const id of behind)r.priorDefeats.add(id);
  for(const u of r.units)u.hp=0;
  r.waves.add('mirror-b');
  r.stage.mission.init(r,{anchor:{id:anchor}});
  Object.assign(r.actor,{...point(1572,0),y:F+4});
  for(let i=0;i<60*4&&r.mirror.duelAt==null;i++){r.step(idleInput(),dt);}
  assert.ok(r.mirror.duelAt!=null,'duel opens at the basin');
  return r;
}
const keepAlive=r=>{if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;};
const stepUntil=(r,done,seconds,input=()=>idleInput())=>{
  for(let i=0;i<seconds*60&&!done(r);i++){r.step(input(r),dt);keepAlive(r);}
  return done(r);
};
const faceUnit=(r,u)=>{const a=r.actor;r.view.yaw=Math.atan2(u.x-a.x,a.z-u.z);r.view.pitch=Math.atan2(u.y+u.center-a.y-2.45,Math.hypot(u.x-a.x,u.z-a.z));};
// Up to GLM on the field (the hologram broken by a hit) and Kimi landed in her band.
function ambush(r){
  const m=live(r,mimicId);r.hit(m,500,0,'player',center(m),1,'beam');
  assert.ok(stepUntil(r,run=>live(run,glmId)&&live(run,kimiId)&&!live(run,kimiId).descending,40),'GLM stands, Kimi lands');
  return r;
}

test('chapter 13 exact script, caption pages, lanes, portraits and moods; Mythos on the violet mirror card',()=>{
  const authored=[...spec.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===13);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,10);
  const faces=['raven-claude',null,'raven-glm','raven-kimi','raven-glm','raven-kimi','raven-glm','raven-kimi','raven-mythos',null];
  const speakers=['클로드','실버핸드','지엘엠','키미','지엘엠','키미','지엘엠','키미','미토스','실버핸드'];
  // 원안 HUD: the enemy side (left) for the forged Claude, GLM, Kimi and Mythos; Silverhand right.
  const lanes=['hostile','ally','hostile','hostile','hostile','hostile','hostile','hostile','hostile','ally'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.face,faces[i]);assert.equal(row.lane,lanes[i]);assert.equal(row.speaker,speakers[i]);
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
  // The violet mirror frame is the enemy card's own frame, chosen by the Mythos face (build hook; no new HUD element).
  const glass=readFileSync(new URL('../dist/src/ui/sight-glass.mjs',import.meta.url),'utf8');
  assert.ok(glass.includes("const mirrorFrame=msg.face==='raven-mythos'")&&glass.includes('rgba(167,139,250,.96)'));
});

test('chapter 13 opens after chapter 12 only; registry pay (원안 780,000), unlock flags, chapter 14 preview',()=>{
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11];p.act1Shown=true;p.actsShown=[2];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(13),false);
  p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12];ui=edition.open(storage(p));
  assert.equal(ui.available(13),true);assert.equal(ui.contractState(contracts[12]),'출격 가능');
  const run={id:'mirror-proof',flags:{beacons:3,seen:true},stats:{ap:17500,repairKits:3},p:{ap:17500,kits:3},bounty:70000,ammoCost:0,time:900,kills:50};
  const r=chapterReport(13,run);
  assert.deepEqual([r.base,r.beacons,r.seen,r.bounty,r.gross],[640000,36000,34000,70000,780000],'원안 총 780,000 CR');
  assert.equal(chapterReport(13,{...run,id:'mirror-cap',bounty:99000}).bounty,70000);
  assert.equal(chapterReport(13,{...run,id:'mirror-none',flags:{beacons:1,seen:false}}).gross,640000+12000+70000);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b,b,'+520B is the two arena wins (B-09 +240, B-08 +280), not the chapter');
  assert.ok(flags.every(flag=>p.unlocks[flag]));assert.ok(flags.every(flag=>freshProfile().unlocks[flag]===false));
  assert.ok(flags.every(flag=>loadProfile(storage({...p,unlocks:{}})).unlocks[flag]));
  // S14: chapter 14 is playable now; it opens once chapter 13 is cleared.
  assert.equal(edition.open(storage(p)).contractState(contracts[13]),'출격 가능','chapter 14 opens after 13');
  assert.equal(stage13.mission.earnings({...run,id:'mirror-x'}).base,640000);
  // The hangar card lists one trait line per boss of the ambush.
  assert.deepEqual(bossTraitRows(stage13).map(t=>t.key).sort(),['glm','kimi']);
});

test('chapter 13 layout: start, the climbs and the sunken basin, sight lines, slabs, platters, panes, rim, pillars, gate, seal',()=>{
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(station(r.actor.z))<.5&&Math.abs(r.actor.y-0)<.31);
  assert.equal(r.view.yaw,0);
  // 원안 A 0 -> +55, B +55 -> +110; the throat goes down into the basin (+60): Kimi's +90~+140 stands over it.
  assert.deepEqual([groundAt(0),groundAt(600),groundAt(1300),groundAt(1352),groundAt(1546),groundAt(1710)],[0,55,110,110,60,60]);
  assert.equal(terrainHeight({...point(350,0),y:400,radius:1},r.stage),groundAt(350));
  assert.ok(groundEntry({...point(1340,0),y:126},{...point(1700,0),y:80})===Infinity,'down the throat a line over the ramp stays clear');
  assert.ok(groundEntry({...point(1300,0),y:112},{...point(1600,0),y:112})===Infinity,'the sunken basin hides nothing under the shelf height');
  assert.ok(groundEntry({...point(1200,0),y:100},{...point(1400,0),y:111})<1,'the corridor climb hides a low line');
  for(const wave of stage13.waves)for(const sp of wave.units){
    const s=stage13.enemies[sp.type];
    const pos=center({...sp,y:sp.altitude,center:s.center??2.05});
    if(sp.type==='beacon'){assert.ok(pos.y>=beacons[0].ground+30-.01||pos.y>=sp.altitude+30,sp.id);continue;}
    assert.equal(solidAt(r.stage,pos,s.radius*.64),null,sp.id);
    assert.ok(sp.altitude>=terrainHeight({...sp,y:sp.altitude+.5,radius:1},r.stage)-.01,sp.id+' above the floor');
  }
  // Drawn solids: nine leaning slabs, the corridor panes, four platters (disc, spindle, pylon), the rim, six pillars.
  const fam=f=>r.stage.solids.filter(s=>s.family===f);
  assert.equal(fam('mirror-leaners').length,leaners.length);assert.equal(fam('mirror-panes').length,panes.length);
  assert.equal(fam('mirror-platter-disc').length,platters.length);
  for(const c of crater)assert.ok(solidAt(r.stage,{x:c.x,y:F+6,z:c.z},.5),c.id+' (one may be covered by its neighbour)');
  assert.equal(fam('mirror-pillars').length,pillars.length);assert.equal(pillars.length,6);
  assert.ok(solidAt(r.stage,{x:pillars[0].x,y:F+40,z:pillars[0].z},0),'a pillar is solid');
  assert.ok(solidAt(r.stage,{x:basin.x+Math.sin(crater[5].angle)*176,y:F+8,z:basin.z+Math.cos(crater[5].angle)*176},0),'rim');
  assert.equal(solidAt(r.stage,{x:basin.x,y:F+30,z:basin.z},0),null,'the basin is open');
  const p=platters[1];assert.ok(solidAt(r.stage,{x:p.x+10,y:p.top-1,z:p.z},0),'a platter disc carries a frame');
  // The gate is shut and the lintel over it runs above the flight ceiling; the seal leaves rest inside the cliffs.
  assert.ok(solidAt(r.stage,{x:gate.door.x,y:groundAt(throat.s0)+5,z:gate.door.z},0));
  assert.ok(gate.lintel.h>stage13.limits.ceiling);
  assert.equal(solidAt(r.stage,{x:0,y:F+20,z:point(seal.s).z},0),null,'the throat is open until the duel');
});

test('GLM and Kimi: one frame definition each (S13-BC sheets), 원안 AP/ACS, registry lengths, traits, the rules',()=>{
  const g=mirrorEnemies.glm,k=mirrorEnemies.kimi;
  assert.deepEqual([g.hp,g.stability,g.model],[17800,2150,glmModel]);
  assert.deepEqual([k.hp,k.stability,k.model],[16900,2050,kimiModel]);
  assert.equal(mirrorEnemies.mimic.model,'opus','the forged Claude wears Claude’s own frame (chapter 7)');
  for(const key of ['glm','kimi']){const [tier,length]=bossBalance.campaign[13][key];assert.equal(tier,4);assert.ok(length>1);}
  assert.deepEqual([bossTraits({type:'glm'}).resist,bossTraits({type:'glm'}).weak],[['에너지'],['폭발']]);
  assert.deepEqual([bossTraits({type:'kimi'}).resist,bossTraits({type:'kimi'}).weak],[['에너지'],['실탄']]);
  const rows=Object.values(bossArmor);
  for(const i of [0,1,2,3])assert.ok(rows.filter(a=>a[i]>=1.10-1e-9).length/rows.length<=.40+1e-9,'attribute '+i);
  assert.deepEqual([mirrorRules.decoy.count,mirrorRules.cannon.damage,mirrorRules.disguise.seconds,mirrorRules.shuriken.count,mirrorRules.shuriken.damage,
    mirrorRules.drain.drain,F+mirrorRules.hover.low,F+mirrorRules.hover.high],[3,580,15,5,240,450,90,140]);
});

test('the forged Claude: Claude’s frame waits in the basin; the first hit shatters it and GLM stands there with the hit on her AP (T-03)',()=>{
  const r=duelRun(),calls=[];
  const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='radio')calls.push(d.key);emit(t,d);};
  assert.ok(live(r,mimicId)&&!unit(r,glmId),'the hologram first, no GLM yet');
  assert.ok(stepUntil(r,run=>run.time>r.mirror.duelAt+3,4));
  const m=live(r,mimicId);r.hit(m,900,0,'player',center(m),1,'beam');
  assert.ok(r.mirror.unmaskAt!=null&&r.zones.has('mirror-unmask'));assert.ok(calls.includes('s13-t03'));
  assert.ok(stepUntil(r,run=>live(run,glmId),2));
  const g=live(r,glmId);assert.ok(Math.hypot(g.x-m.x,g.z-m.z)<.01,'where the hologram stood');
  stepUntil(r,run=>live(run,glmId).mirrorUp,1);assert.ok(g.hp<g.maxHp,'the shattering hit carries on to GLM');
  assert.ok(g.intro,'GLM’s boss card');
  // Untouched, the hologram breaks itself at 15 s.
  const q=duelRun();assert.ok(stepUntil(q,run=>run.mirror.unmaskAt!=null,16));
  assert.ok(Math.abs(q.mirror.unmaskAt-q.mirror.duelAt-mirrorRules.disguise.seconds)<.05);
});

test('forged lock: the decoys take the FCS lock (soft and hard); the hard toggle, gaze switching and weapon = shown lock hold; the scan tells them apart',()=>{
  const r=ambush(duelRun()),s=r.mirror;
  const g=live(r,glmId);
  // Test setup only: the pilot 60 m off GLM, level with her (inside the lock range).
  const close=()=>{const u=live(r,glmId),yaw=Math.atan2(r.actor.x-u.x,u.z-r.actor.z);Object.assign(r.actor,{x:u.x+Math.sin(yaw)*60,z:u.z-Math.cos(yaw)*60,y:Math.max(F+2,u.y-2)});};
  close();
  // Soft lock on GLM before the decoys.
  assert.ok(stepUntil(r,run=>run.target?.id===glmId,6,run=>{faceUnit(run,live(run,glmId));return idleInput();}),'soft lock on GLM');
  assert.ok(stepUntil(r,run=>decoys(run).length===mirrorRules.decoy.count,30,run=>{close();faceUnit(run,live(run,glmId));return idleInput();}),'three decoys');
  assert.ok(Math.abs(s.decoyAt-mirrorRules.decoy.every-(Math.max(s.t04Done,s.duelAt)+mirrorRules.decoy.first))<.05,'first split 1 s after T-04');
  assert.ok(forging(r));
  for(let i=0;i<30;i++){close();faceUnit(r,live(r,glmId));r.step(idleInput(),dt);keepAlive(r);
    assert.notEqual(r.targetId,glmId,'GLM cannot be held while the signal is forged');}
  assert.equal(r.target?.type,'decoy','the lock sits on a decoy');
  // The forged lock wobbles its own glass marker (the existing tell).
  assert.ok(Math.abs(r.fireControl.lagYaw)+Math.abs(r.fireControl.lagPitch)>1e-4);
  // Hard toggle: stays the pilot’s; it lands on (and tracks) a decoy; weapons follow the shown lock.
  const toggle={...idleInput(),lock:true};r.step(toggle,dt);
  assert.equal(r.hard,true);assert.equal(r.target?.type,'decoy');
  for(let i=0;i<20;i++){r.step(idleInput(),dt);keepAlive(r);}
  assert.equal(r.hard,true,'a gimmick never toggles the hard lock');assert.equal(r.target?.type,'decoy');
  // Gaze switching (a flick) still moves the hard lock between the contacts the FCS can hold (decoys).
  const before=r.targetId;
  r.step({...idleInput(),lookStick:[1,0],lookX:.02},dt);r.step({...idleInput(),lookStick:[0,0]},dt);
  assert.ok(r.target?.type==='decoy');
  // A decoy pops on its first hit: no kill, no bounty.
  const kills=r.kills,d=r.target;r.hit(d,5000,0,'player',center(d),1,'beam');assert.equal(d.departed,true);assert.equal(r.kills,kills);
  // The scan: the real signal is held, the decoys show hollow and cannot be locked; GLM can be locked again.
  const i=idleInput();i.scan=true;r.stage.mission.input(r,i);
  assert.ok(s.identifiedUntil>r.time);assert.ok(decoys(r).every(v=>v.untargetable));assert.equal(forging(r),false);
  assert.equal(r.stage.mission.marker(decoys(r)[0],r).color,0xf59e0b);assert.ok(r.stage.mission.marker(g,r));
  // The hard lock stays on (the pilot's toggle); a gaze move picks GLM up again.
  assert.ok(stepUntil(r,run=>run.target?.id===glmId,4,run=>{close();faceUnit(run,live(run,glmId));return {...idleInput(),lookX:.002};}),'GLM locked after the scan');
  // 원안 bonus '60초 내 첫 분신 간파' when the scan sees through the decoys inside 60 s of the duel.
  assert.ok(r.zones.has('mirror-seen'));assert.equal(r.stage.mission.flags(r).seen,true);
  assert.equal(before!=null,true);
});

test('Kimi: her band +90~+140 m, the warned EN drain line takes up to 450 EN (never below one quick boost, no depleted lock) and restores her shield',()=>{
  const r=ambush(duelRun()),k=live(r,kimiId),a=r.actor;
  const seen=[];
  for(let i=0;i<60*30;i++){r.step(idleInput(),dt);keepAlive(r);if(live(r,kimiId)&&!k.descending)seen.push(k.y);}
  assert.ok(Math.min(...seen)>=F+mirrorRules.hover.low-6&&Math.max(...seen)<=F+mirrorRules.hover.high+6,JSON.stringify([Math.min(...seen),Math.max(...seen)]));
  // The drain: wait for its warned line, hold still; full EN.
  const events=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='mirrorDrain')events.push({...d,time:r.time});emit(t,d);};
  assert.ok(stepUntil(r,run=>run.shotAnnouncements?.get(drainShotId),40),'drain announced');
  const shot=r.shotAnnouncements.get(drainShotId);
  assert.equal(shot.kind,'sniperFast');assert.ok(Math.abs(shot.fire-shot.start-mirrorRules.drain.tell)<1e-9);
  a.en=a.maxEn;k.hp=k.maxHp*.5;const hp=k.hp;
  stepUntil(r,()=>events.length>=1,2,()=>{a.en=Math.max(a.en,a.maxEn-1);return idleInput();});
  if(events[0].hit){assert.ok(events[0].en<=mirrorRules.drain.drain+1e-6&&events[0].en>0);assert.ok(k.hp>hp,'her shield restored');}
  // Low EN: the drain leaves at least one and a half quick boosts and never sets the depleted lock.
  assert.ok(stepUntil(r,run=>run.shotAnnouncements?.get(drainShotId),40),'second drain');
  const keep=r.frame.qb.cost*1.5;a.en=keep+100;
  stepUntil(r,()=>events.length>=2,2,()=>{a.en=keep+100;return idleInput();});
  if(events[1].hit){assert.ok(a.en>=keep-1e-6,'never below one quick boost x1.5');assert.ok(events[1].en<=100+40,'only what stood above the floor (and one frame of regeneration)');}
  assert.equal(a.enDepleted,false);
  // After the lock, a 14 m side-step leaves the frozen line.
  assert.ok(stepUntil(r,run=>run.shotAnnouncements?.get(drainShotId)&&run.time>=run.shotAnnouncements.get(drainShotId).lockAt,40),'third drain');
  const s=r.shotAnnouncements.get(drainShotId),yaw=Math.atan2(a.x-s.origin.x,s.origin.z-a.z)+Math.PI/2;
  a.x+=Math.sin(yaw)*14;a.z-=Math.cos(yaw)*14;
  stepUntil(r,()=>events.length>=3,2);
  assert.equal(events[2].hit,false,'a side-step after the lock breaks the line');
});

function retryable(mode){
  const fast=mode!=='factory',shortest=mode==='shortest';
  // The short booster route flies the chapter's counter kit on the light booster: the 2:1 (원안 AP 17,800 + 16,900 at
  // the registry lengths) outlasts the tuned kit's rifle magazines on the fastest route (the accelerated run keeps it).
  return {assembly:shortest?{...chapterKit,booster:'tps-04'}:fast?tuned:chapterKit,state:{fast,shortest,hardLock:fast}};
}
// The flat chase camera as render/view follow() builds it (free look goal, spring arm, settle).
function chase(arm,run,cam,reset){
  const a=run.actor,v=run.view,s=Math.sin(v.yaw),c=Math.cos(v.yaw),d=11.5,p=v.pitch;
  const goal={x:a.x+2.55*c-s*d*Math.cos(p),y:a.y+6.25-Math.sin(p)*d,z:a.z+2.55*s+c*d*Math.cos(p)};
  const pivot=arm.pivotFor(run.stage,a);arm.aim(run.stage,pivot,goal,dt,reset);
  if(reset)Object.assign(cam,goal);else{const e=1-Math.exp(-15*dt);for(const k of ['x','y','z'])cam[k]+=(goal[k]-cam[k])*e;}
  arm.settle(run.stage,a,pivot,cam);
  return cam;
}
async function sortie(mode){
  const {assembly,state}=retryable(mode);
  let r=launch(assembly),retries=0;
  const timeline=[],events=[],kills=[];
  const watch=run=>{
    run.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,stageTime:run.time,chainOf:call.chainOf,attempt:retries});
    const emit=run.emit.bind(run);
    run.emit=(type,data={})=>{
      if(type.startsWith('mirror')||['zone','missionComplete','end','destroy','checkpoint'].includes(type))
        events.push({type,id:data.id,first:data.first,hit:data.hit,time:run.time,voice:run.comms.time,attempt:retries});
      if(type==='destroy'&&data.id!==run.actor.id)kills.push({id:data.id,time:run.time,attempt:retries});
      emit(type,data);
    };
  };
  watch(r);
  let peak=0,bossPeak=0,arm=new SpringArm(),cam={x:0,y:0,z:0},camFresh=true;
  const camera={frames:0,inside:0,near:0,body:0};
  for(let n=0;n<60*1500;n++){
    if(r.status==='lost'&&retries<3){const saved=checkpointRecord(r);retries++;r=launch(assembly,saved);watch(r);arm=new SpringArm();camFresh=true;continue;}
    if(r.status!=='active')break;
    const before=r.time;
    r.step(mirrorPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      for(const id of [glmId,kimiId]){const u=unit(r,id);if(u&&u.hp>0){const v=u.travelVelocity;bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));}}
      // The corridor panes and the throat (the narrow passages): the chase camera never enters a collider or its near plane.
      const st=station(r.actor.z);
      if(st>=700&&st<=throat.s1&&!r.combatComplete){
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
    ['T-02','Zone A 진입',first('zone','mirror-a')],
    ['T-03','위장 해제',first('mirrorUnmask',glmId)],
    ['T-04','키미 강하 · 2:1 포위',first('mirrorKimiDrop',kimiId)],
    ['T-05','첫 분신 전개',first('mirrorDecoys',glmId,e=>e.first)],
    ['T-06','첫 EN 흡수 빔',first('mirrorDrain',kimiId)],
    ['T-07','지엘엠 격파',first('destroy',glmId)],
    ['T-08','키미 격파',first('destroy',kimiId)],
    ['T-09','검은 거울 일렁임',first('mirrorRipple')],
    ['T-10','미토스 소멸 · 정산',first('zone','mirror-clear')],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s13-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s13-t01');
  const s=r.mirror,at=(id)=>first('destroy',id)?.time;
  const report={mode,status:r.status,retries,time:r.time,peak,bossPeak,minGap,moments,t01:t01?.stageTime,kills:kills.length,camera,
    duel:s?{at:s.duelAt,glmDown:at(glmId),kimiDown:at(kimiId),seconds:s.duelAt!=null&&at(glmId)&&at(kimiId)?Math.max(at(glmId),at(kimiId))-s.duelAt:null,
      deploys:s.deploys??0,scans:s.scans??0,forced:s.forcedLocks??0,drained:Math.round(s.drained??0),seenAt:s.seenAt??null}:null,
    ledger:r.ledger,events:events.filter(e=>!['mirrorJam','mirrorShuriken','mirrorCannonTell'].includes(e.type))};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage13'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const st=[...starts].reverse().find(c=>c.id===k);if(st)lastStarts.push(st);}
  assert.deepEqual(lastStarts.map(e=>e.id).sort(),[...keys].sort());
  assert.ok(keys.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const st=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !st||e.time+1e-8>=st.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=cap+1e-6,peak);assert.ok(bossPeak<=cap+1e-6,bossPeak);
  for(const m of moments)
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.ok(camera.frames>600,'corridor camera frames '+camera.frames);
  assert.deepEqual([camera.inside,camera.near,camera.body],[0,0,0],'camera through a wall in the narrow passages');
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&l.bounty<=70000,JSON.stringify(l));
  assert.equal(l.gross,640000+l.beacons+l.seen+l.bounty);
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12];const credits=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-credits,l.net);
  return report;
}
test('chapter 13 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('factory'));
test('chapter 13 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 13 short booster route ties the action to every call',()=>sortie('shortest'));

test('2:1 chain: the supply resume rebuilds the ambush whole; a kill leaves a checkpoint and the survivor fights on alone',()=>{
  const r=launch(chapterKit);
  for(const z of ['mirror-a','mirror-a-clear','mirror-b','mirror-b-clear','mirror-gate-open'])r.zones.add(z);
  for(const id of behind)r.priorDefeats.add(id);
  for(const u of r.units)u.hp=0;
  r.waves.add('mirror-b');
  r.stage.mission.init(r,{anchor:{id:'mirror-duo-supply'}});
  const port=stage13.services.find(s=>s.id==='mirror-duo-service');assert.ok(port);
  Object.assign(r.actor,{x:port.x,z:port.z,y:port.height});r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let saved=null;
  for(let i=0;i<60*3&&!saved;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='mirror-duo-supply')saved=checkpointRecord(r);}
  assert.ok(saved,'supply anchor captured');
  saved.ledger.defeated.push(glmId);saved.ledger.zones.push('mirror-duel','mirror-unmask');
  const again=launch(chapterKit,saved);
  assert.equal(again.actor.hp,again.actor.maxHp);assert.equal(again.actor.repair,again.frame.repairKits);
  assert.equal(again.view.yaw,0,'resume faces the route (no head-yaw re-centering)');
  assert.ok(!again.zones.has('mirror-duel')&&!again.priorDefeats.has(glmId),'the ambush starts whole');
  assert.ok(again.zones.has('mirror-gate-open')&&again.mirror.gate.bottom>=again.mirror.gate.h-.5,'the basin gate stays open');
  assert.ok(stage13.checkpoints.some(p=>p.id==='mirror-duo-down-1'&&p.bossDown==='mirror-duo:1'),'a checkpoint after the first kill');
  // The first kill captures the down checkpoint; resuming there brings the survivor back alone (no hologram, no drop).
  const d=ambush(duelRun());
  const g=live(d,glmId);d.hit(g,g.hp+1,0,'player',center(g),1,'beam');
  assert.ok(stepUntil(d,run=>run.checkpointId==='mirror-duo-down-1',2),'down checkpoint');
  const down=checkpointRecord(d);
  const back=launch(kits.encounters['mirror-duo-supply'],down);
  assert.equal(back.actor.hp,back.actor.maxHp,'refilled');
  assert.ok(back.priorDefeats.has(glmId)&&!back.priorDefeats.has(kimiId));
  Object.assign(back.actor,{...point(1572,0),y:F+4});
  assert.ok(stepUntil(back,run=>live(run,kimiId),6),'Kimi stands again');
  assert.ok(!live(back,mimicId),'no hologram on a resume');assert.ok(!live(back,kimiId).descending,'no second descent');
  assert.ok(!live(back,glmId),'GLM stays down');
  assert.ok(stage13.checkpoints.every(p=>!p.yaw));
});

test('the duel: the seal shuts behind the pilot, the ward and the clamp hold the basin, Mythos ripples after both kills',()=>{
  const r=ambush(duelRun());
  assert.ok(stepUntil(r,run=>run.mirror.seal.every(l=>Math.abs(l.x-l.side*seal.shut)<.02),4),'the seal shuts');
  assert.ok(solidAt(r.stage,{x:0,y:F+20,z:point(seal.s).z},0),'the throat is closed behind');
  Object.assign(r.actor,{x:basin.x+basin.radius+20,z:basin.z});r.stage.mission.afterMove(r,dt);
  assert.ok(Math.hypot(r.actor.x-basin.x,r.actor.z-basin.z)<=basin.radius-3+1e-6,'held inside the ward');
  for(const id of [glmId,kimiId]){const u=live(r,id);r.hit(u,u.hp+1,0,'player',center(u),1,'beam');}
  // MERGE-S13: the ripple waits for T-04 (Kimi's drop line, still playing) and both kill lines; the window comes from the
  // recorded takes (radioEventBudget), not a fixed 30 s tuned to the silent read times.
  const budget=radioEventBudget('raven-s13-t04','raven-s13-t07','raven-s13-t08');
  assert.ok(stepUntil(r,run=>run.zones.has('mirror-ripple'),budget),'the black mirror ripples '+budget.toFixed(1));
  assert.ok(r.mirror.heard.has(7)&&r.mirror.heard.has(8),'the ripple follows both kill lines');
  assert.ok(stepUntil(r,run=>run.status!=='active',60),'presentation ends');
  assert.equal(r.status,'won');
});
