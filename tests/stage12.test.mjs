import {hasMood,hasPortrait} from './runtime-assets.mjs';
// S12-A chapter 12 · 중립 허브와 회색 버튼 (2막 피날레). Script and mails, gates and pay, layout, the warned rail line,
// the Tri-Wing ring and afterimages, the AP 35% blackout ceasefire, radio timing, the corridor camera, resume.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage12,hubMarks} from '../dist/src/raven/stage12.mjs';
import {exaoneId,hubEnemies,hubRules,perchId,perchSees,snipeId} from '../dist/src/raven/hub-combat.mjs';
import {exaoneModel} from '../dist/src/raven/exaone-kit.mjs';
import {cap,checkpointsAt,corridors,dome,doors,floorY,groundAt,groundEntry,hub,monolith,pillars,point,start,station} from '../dist/src/raven/hub-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {act1Summary,chapterReport,freshProfile,loadProfile,mailbox,markAct1Shown,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {contracts,mails,radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {boxEntry,center,flightCeiling,solidAt,terrainHeight} from '../dist/src/engine/space.mjs';
import {SpringArm} from '../dist/src/render/camera-boom.mjs';
import {hubPilot} from './hub-pilot.mjs';

const dt=1/60,F=floorY,keys=Array.from({length:10},(_,i)=>'s12-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage12/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['12'],tuned={core:'cr-06',ra:'pl-03',la:'jb-08',legs:'lg-05',booster:'tps-10',rs:'lr-03',ls:'api-12',generator:'ctx-1024k',head:'ecm-01'};
const flags=['stage12Shop','arenaC14Exaone'];
const launch=(assembly,record,patch=p=>p)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});patch(p);return new ContractSortie(stage12,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const unit=(r,id)=>r.units.find(u=>u.id===id);
const spec=await readFile(new URL('../design/stage_12_level_design_spec.md',import.meta.url),'utf8');
// Test setup only: the pilot at the dome gate with the canyon and the hall behind them (the supply resume state).
function duelRun(assembly=kits.encounters['hub-exaone-supply']){
  const r=launch(assembly);
  for(const z of ['hub-a-clear','hub-door-open','hub-b','hub-b-clear','hub-gate-open'])r.zones.add(z);
  for(const id of [...hubMarks.aIds,...hubMarks.guardIds,...hubMarks.jammerIds,perchId])r.priorDefeats.add(id);
  for(const u of r.units)u.hp=0;
  r.waves.add('hub-b');
  r.stage.mission.init(r,{anchor:{id:'hub-exaone-supply'}});
  Object.assign(r.actor,{...point(1490,0),y:F+6});
  for(let i=0;i<60*8&&r.hub.duelAt==null;i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;}
  assert.ok(r.hub.duelAt!=null,'duel opens at the dome entry');
  return r;
}
const stepUntil=(r,done,seconds,input=()=>idleInput())=>{
  for(let i=0;i<seconds*60&&!done(r);i++){r.step(input(r),dt);if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;}
  return done(r);
};

test('chapter 12 exact script, caption pages, lanes, portraits and moods; the four act 2 mails verbatim',()=>{
  const authored=[...spec.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===12);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,10);
  const faces=[null,'raven-exaone',null,'raven-exaone','raven-exaone','raven-exaone','raven-exaone',null,'raven-exaone',null];
  const lanes=['ally','hostile','ally','hostile','hostile','hostile','ally','ally','ally','narrator'];
  const moods=['default','serious','default','serious','default','shock','sad','default','smile','default'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.face,faces[i]);assert.equal(row.lane,lanes[i]);assert.equal(row.mood,moods[i]);
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
  // 원안 HUD: Exaone left until T-06, right from T-07 (the ceasefire); the narrator in the lower centre.
  assert.equal(rows[9].speaker,'서술자');
  const authoredMails=[...spec.matchAll(/^\| \*\*(.*?)\*\* \| `(.*?)` \| \*"(.*?)"\* \|$/gm)];
  const act2=mails.filter(m=>m.after==='stage12');
  assert.equal(authoredMails.length,4);
  assert.deepEqual(act2.map(m=>[m.from,m.subject,m.body]),authoredMails.map(m=>[m[1],m[2],m[3]]));
  for(const m of act2)assert.ok(hasPortrait(m.face),m.id);
});

test('chapter 12 opens after chapter 11 only; registry pay, unlock flags, +55B, mails and the act 2 card',()=>{
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10];p.act1Shown=true;
  let ui=edition.open(storage(p));
  assert.equal(ui.available(12),false);
  p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11];ui=edition.open(storage(p));
  assert.equal(ui.available(12),true);assert.equal(ui.contractState(contracts[11]),'출격 가능');
  const run={id:'hub-proof',flags:{jammers:4,podLog:true},stats:{ap:17500,repairKits:3},p:{ap:17500,kits:3},bounty:64000,ammoCost:0,time:900,kills:50};
  const r=chapterReport(12,run);
  assert.deepEqual([r.base,r.jammers,r.podLog,r.bounty,r.gross],[600000,36000,40000,64000,740000],'원안 총 740,000 CR');
  assert.equal(chapterReport(12,{...run,id:'hub-cap',bounty:99000}).bounty,64000);
  assert.equal(chapterReport(12,{...run,id:'hub-none',flags:{jammers:2,podLog:false}}).gross,600000+18000+64000);
  const before=p.credits,b=p.b;
  assert.equal(act1Summary(p).complete&&act1Summary(p).shown,true,'no act card before the finale');
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,55,'중립 허브 잔류 로그 +55B (C-14 +70B is the arena win)');
  assert.ok(flags.every(flag=>p.unlocks[flag]));assert.ok(flags.every(flag=>freshProfile().unlocks[flag]===false));
  assert.ok(flags.every(flag=>loadProfile(storage({...p,unlocks:{}})).unlocks[flag]));
  assert.deepEqual(mailbox(p).filter(m=>m.after==='stage12').map(m=>m.unlocked),[true,true,true,true]);
  // The act 2 card opens once on return (finale slides, cut-03 left out), then never again; old saves keep it shown.
  const card=act1Summary(p);
  assert.deepEqual([card.act,card.shown,card.title],[2,false,'제2막 완료']);
  assert.equal(card.slides.length,6);assert.ok(card.slides.every(s=>s.startsWith('./assets/finale/')&&s.endsWith('.webp')));
  assert.ok(!card.slides.some(s=>s.includes('cut-03')));
  for(const s of card.slides)assert.ok(existsSync(new URL('../dist/'+s.slice(2),import.meta.url)),s);
  assert.equal(markAct1Shown(p),true);assert.equal(act1Summary(p).act,undefined);assert.equal(markAct1Shown(p),false);
  assert.deepEqual(loadProfile(storage(p)).actsShown,[2]);
  // S13-A: chapter 13 is playable now; it opens once chapter 12 is cleared.
  assert.equal(edition.open(storage(p)).contractState(contracts[12]),'출격 가능','chapter 13 opens after 12');
  // The arena row and the 12th shop tier stay with S12-D (flags only).
  assert.equal(stage12.mission.earnings({...run,id:'hub-x'}).base,600000);
});

test('chapter 12 layout: start, the climbing canyon floor and its sight lines, the closed roof, corridors, dome solids',()=>{
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(station(r.actor.z))<.5&&Math.abs(r.actor.y-50)<.31);
  assert.equal(r.view.yaw,0);
  // 원안 고도 +50 -> +180 over Zone A.
  assert.deepEqual([groundAt(0),groundAt(660),groundAt(1600)],[50,180,180]);
  assert.equal(terrainHeight({...point(350,0),y:400,radius:1},r.stage),groundAt(350));
  // A line under the plateau edge meets the floor (the kink), a line above it does not.
  const low={...point(600,0),y:groundAt(600)+1},high={...point(760,0),y:F+1};
  assert.ok(groundEntry(low,high)<1,'the slope hides a low line');
  assert.equal(groundEntry({...low,y:low.y+60},{...high,y:high.y+60}),Infinity);
  for(const wave of stage12.waves)for(const sp of wave.units){
    const s=stage12.enemies[sp.type];if(sp.type==='perch')continue;
    const pos=center({...sp,y:sp.altitude,center:s.center??2.05});
    // A jammer's hit sphere is the emitter head above its mast top.
    if(sp.type==='jammer'){assert.ok(pos.y>=F+34,sp.id);continue;}
    assert.equal(solidAt(r.stage,pos,s.radius*.64),null,sp.id);
    assert.ok(sp.altitude>=terrainHeight({...sp,y:sp.altitude+.5,radius:1},r.stage)-.01,sp.id+' above the floor');
  }
  // Inside the hall the roof holds a frame under 228 m; the facade crown closes the way over the roof to the ceiling.
  const inHall={...point(1000,0),y:F+2,radius:2,center:2.45};
  assert.ok(flightCeiling(inHall,r.stage)<=hub.ceiling-4.8);
  assert.ok(solidAt(r.stage,{...point(700,0),y:300},0),'crown wall');assert.ok(solidAt(r.stage,{...point(700,90),y:250},0));
  assert.ok(flightCeiling({...point(740,0),y:F+1,radius:2,center:2.45},r.stage)<=corridors.entry.top-4.8,'entry corridor roof');
  // Doors start closed; the dome drum, the four vault shells and the cap are solid; the dome centre is open.
  assert.ok(solidAt(r.stage,{x:doors.entry.x,y:F+5,z:doors.entry.z},0));
  const forms=r.stage.solids.filter(s=>s.family==='hub-vault');assert.equal(forms.length,4);
  assert.ok(r.stage.solids.filter(s=>s.family==='hub-drum').length===34&&r.stage.solids.some(s=>s.family==='hub-cap'));
  assert.equal(solidAt(r.stage,{x:dome.x,y:F+40,z:dome.z},0),null);
  assert.ok(flightCeiling({x:dome.x,y:F+10,z:dome.z,radius:2,center:2.45},r.stage)<dome.cap.bottom);
  assert.ok(solidAt(r.stage,{x:dome.x+dome.radius+1,y:F+10,z:dome.z},0),'drum wall');
  assert.equal(pillars.length,25);
});

test('Exaone: one frame definition (S12-BC sheet kit), 원안 AP/ACS, retreat line 35%, T4 AI pilot with gimmicks, traits',()=>{
  const e=hubEnemies.exaone;
  assert.deepEqual([e.hp,e.stability,e.retreatAP,e.model],[22800,2550,7980,exaoneModel]);
  assert.equal(Math.round(e.retreatAP/e.hp*100),35);
  assert.deepEqual([hubEnemies.drone.hp,hubEnemies.drone.stability,hubEnemies.guard.hp,hubEnemies.guard.stability],[1300,350,5800,1420]);
  const [tier,length]=bossBalance.campaign[12].exaone;assert.equal(tier,4);assert.ok(length>1);
  const t=bossTraits({type:'exaone'});
  assert.deepEqual([t.resist,t.weak,t.range,t.move],[['에너지'],['실탄'],'원거리','고기동']);
  const rows=Object.values(bossArmor);
  for(const i of [0,1,2,3])assert.ok(rows.filter(a=>a[i]>=1.10-1e-9).length/rows.length<=.40+1e-9,'attribute '+i);
  assert.deepEqual([hubRules.sniper.tell,hubRules.sniper.lock,hubRules.sniper.damage,hubRules.sniper.recoil,hubRules.ring.every,hubRules.ring.decoys,hubRules.kite.back],
    [.9,.5,920,1.1,20,2,80]);
});

test('warned rail line (ER sight line): 0.9 s tell, the line freezes 0.5 s before, 920 on the line, a side-step or a pillar breaks it',()=>{
  const r=duelRun(),u=unit(r,exaoneId);
  const events=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='hubSnipe')events.push({...d,time:r.time});emit(t,d);};
  assert.ok(stepUntil(r,run=>run.shotAnnouncements?.get(snipeId),20),'first snipe announced');
  const shot=r.shotAnnouncements.get(snipeId);
  assert.equal(shot.kind,'sniperFast');assert.ok(Math.abs(shot.fire-shot.start-.9)<1e-9);assert.ok(Math.abs(shot.fire-shot.lockAt-.5)<1e-9);
  // Hold still: the line hits.
  let hp=r.actor.hp;
  stepUntil(r,()=>events.length>=1,2);
  assert.equal(events[0].hit,true);assert.ok(r.actor.hp<hp,'the rail hit');
  assert.ok(u.bossOpeningUntil>r.time,'1.1 s recoil stop');
  // Next line: after the lock the pilot steps 14 m aside; the frozen line misses.
  stepUntil(r,run=>run.shotAnnouncements?.get(snipeId)&&run.time>=run.shotAnnouncements.get(snipeId).lockAt,12);
  const frozen={...r.shotAnnouncements.get(snipeId).target};
  for(let i=0;i<3;i++)r.step(idleInput(),dt);
  assert.deepEqual(r.shotAnnouncements.get(snipeId).target,frozen,'the line holds after the lock');
  const yaw=Math.atan2(r.actor.x-u.x,u.z-r.actor.z)+Math.PI/2;
  r.actor.x+=Math.sin(yaw)*14;r.actor.z-=Math.cos(yaw)*14;
  hp=r.actor.hp;stepUntil(r,()=>events.length>=2,2);
  assert.equal(events[1].hit,false);
  // Zone A: a pilot behind a basalt pillar is out of the hub's line.
  const a=launch(chapterKit),pillar=pillars.find(p=>station(p.z)>300&&Math.abs(p.x)<20)??pillars[10];
  const yawP=Math.atan2(pillar.x-0,pillar.z-(760-690));
  Object.assign(a.actor,{x:pillar.x+Math.sin(yawP)*(pillar.r+4),z:pillar.z+Math.cos(yawP)*(pillar.r+4),y:pillar.ground});
  assert.equal(perchSees(a),false,'the pillar breaks the hub line');
  Object.assign(a.actor,{x:pillar.x-Math.sin(yawP)*(pillar.r+30),z:pillar.z-Math.cos(yawP)*(pillar.r+30),y:pillar.ground+70});
  assert.equal(perchSees(a),true);
});

test('Tri-Wing ring every 20 s: the soft lock drops and two afterimages split off; a hard lock stays (L3); the scan tells them apart',()=>{
  const r=duelRun(),u=unit(r,exaoneId),s=r.hub;
  const rings=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='hubRing')rings.push({...d,time:r.time});emit(t,d);};
  // Soft lock on her (face her, no hard lock).
  const face=run=>{const i=idleInput(),a=run.actor,b=unit(run,exaoneId);run.view.yaw=Math.atan2(b.x-a.x,a.z-b.z);
    run.view.pitch=Math.atan2(b.y+b.center-a.y-2.45,Math.hypot(b.x-a.x,b.z-a.z));return i;};
  assert.ok(stepUntil(r,()=>rings.length>=1,30,face),'first ring');
  assert.ok(Math.abs(rings[0].time-(s.t04Done+hubRules.ring.first))<.05,'first ring 1 s after T-04');
  assert.equal(rings[0].released,true);
  const echoes=r.units.filter(v=>v.type==='echo'&&v.hp>0&&!v.departed);
  assert.equal(echoes.length,hubRules.ring.decoys);assert.ok(echoes.every(v=>v.role==='projection'&&v.spec.model===u.spec.model));
  for(let i=0;i<20;i++){r.step(face(r),dt);assert.equal(r.targetId,null,'soft lock held off during the release');}
  // The scan: the real signal is held, the afterimages cannot be locked; one afterimage shot down is not a kill.
  const kills=r.kills;
  const i=idleInput();i.scan=true;r.stage.mission.input(r,i);
  assert.ok(s.identifiedUntil>r.time);assert.ok(r.units.filter(v=>v.type==='echo'&&!v.departed).every(v=>v.untargetable));
  const e=echoes[0];r.hit(e,5000,0,'player',center(e),1,'beam');assert.equal(e.departed,true);assert.equal(r.kills,kills,'an afterimage is no kill');
  // Next ring under a hard lock on her: the target is kept.
  stepUntil(r,run=>run.target?.id===exaoneId,4,face);
  r.hard=true;assert.equal(r.target?.id,exaoneId);
  assert.ok(stepUntil(r,()=>rings.length>=2,25,face));
  assert.ok(Math.abs(rings[1].time-rings[0].time-hubRules.ring.every)<.05);
  assert.equal(rings[1].released,false);assert.equal(r.targetId,exaoneId,'hard lock never released');
});

test('AP 35% ceasefire: the crossing hit stops at 7,980 and the scene starts that frame; blackout (light, sound, HUD), no camera move',()=>{
  const r=duelRun(),u=unit(r,exaoneId);
  const events=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(['hubCease','zone','missionComplete','end'].includes(t))events.push({t,id:d.id,time:r.time});emit(t,d);};
  // Above the line damage lands as dealt (no HP lock): one hit of 1,000 takes AP off.
  const before=u.hp;r.hit(u,1000,0,'player',center(u),1,'beam');assert.ok(u.hp<before&&u.hp>hubRules.retreat);
  u.hp=hubRules.retreat+500;
  r.hit(u,20000,0,'player',center(u),1,'beam');
  assert.equal(u.hp,hubRules.retreat);assert.equal(r.hub.ceaseAt,r.time,'same frame');
  assert.ok(r.zones.has('hub-cease'));
  assert.equal(stage12.mission.hudOff(r),true);assert.equal(r.introMusic,'silent');
  assert.equal(r.cinematic,null,'no forced camera (X-1)');assert.equal(stage12.mission.filmCamera,undefined);
  assert.ok(r.units.filter(v=>v!==u&&v.faction!=='ally').every(v=>v.hp<=0||v.departed));
  assert.equal(u.untargetable,true);
  // The pilot keeps looking and moving; the guns hold.
  const i=idleInput();i.fire=[true,true,true,true];r.stage.mission.input(r,i);assert.deepEqual(i.fire,[false,false,false,false]);
  // The monolith rises out of the floor (its collider grows with it) and the chain T-06 -> T-09 runs; T-10 closes.
  stepUntil(r,run=>run.zones.has('hub-monolith'),12);
  assert.ok(Math.abs(r.hub.monolith.h-(F-.6+monolith.rise))<1e-6);
  assert.ok(solidAt(r.stage,{x:monolith.x,y:F+5,z:monolith.z},0),'monolith solid');
  assert.ok(stepUntil(r,run=>run.status!=='active',120),'presentation ends');
  assert.equal(r.status,'won');assert.ok(events.some(e=>e.t==='missionComplete'));
});

function retryable(mode){
  const fast=mode!=='factory',shortest=mode==='shortest';
  return {assembly:shortest?{...tuned,booster:'tps-04'}:fast?tuned:chapterKit,state:{fast,shortest,hardLock:fast}};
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
      if(type.startsWith('hub')||['zone','missionComplete','end','destroy','bossPhase','checkpoint'].includes(type))
        events.push({type,id:data.id,first:data.first,hit:data.hit,released:data.released,time:run.time,voice:run.comms.time,attempt:retries});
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
    r.step(hubPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      const u=unit(r,exaoneId);
      if(u&&u.hp>0&&!u.hubCease){const v=u.travelVelocity;bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));}
      // Corridors and the hall (the narrow passages): the chase camera never enters a collider or its near plane.
      const st=station(r.actor.z);
      if(st>=corridors.entry.s0-10&&st<=corridors.exit.s1+10&&!r.combatComplete){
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
    ['T-02','첫 경고 저격',first('hubSnipeTell',perchId)],
    ['T-03','Zone B 진입',first('zone','hub-b')],
    ['T-04','돔 진입 · 결투 개시',first('zone','hub-duel')],
    ['T-05','첫 교란 링 · 잔상',first('hubRing',exaoneId,e=>e.first)],
    ['T-06','AP 35% · 봉인 패널 파괴',first('hubCease',exaoneId)],
    ['T-07','T-06 연쇄',null],['T-08','T-07 연쇄',null],['T-09','T-08 연쇄',null],
    ['T-10','엑사원 이탈 · 2막 엔딩',first('zone','hub-clear')],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s12-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s12-t01');
  const s=r.hub,snipes=events.filter(e=>e.type==='hubSnipe'&&e.attempt===final);
  const report={mode,status:r.status,retries,time:r.time,peak,bossPeak,minGap,moments,t01:t01?.stageTime,kills:kills.length,camera,
    duel:s?{at:s.duelAt,cease:s.ceaseAt,seconds:s.ceaseAt!=null&&s.duelAt!=null?s.ceaseAt-s.duelAt:null,rings:s.rings,scans:s.scans??0,
      snipes:snipes.length,snipeHits:snipes.filter(e=>e.hit).length}:null,
    ledger:r.ledger,events:events.filter(e=>!['hubSnipeTell','hubMarker','hubMarked'].includes(e.type))};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage12'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const st=[...starts].reverse().find(c=>c.id===k);if(st)lastStarts.push(st);}
  assert.deepEqual(lastStarts.map(e=>e.id),keys);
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
  assert.ok(Number.isFinite(l.gross)&&l.bounty<=64000,JSON.stringify(l));
  assert.equal(l.gross,600000+l.jammers+l.podLog+l.bounty);
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11];const credits=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-credits,l.net);
  return report;
}
test('chapter 12 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('factory'));
test('chapter 12 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 12 short booster route ties the action to every call',()=>sortie('shortest'));

test('6장 무인 포드 로그 연동: the best chapter 6 record with the neutral pod row pays +40,000 CR',()=>{
  const without=launch(chapterKit),with6=launch(chapterKit,undefined,p=>{p.contracts[6]={clears:1,best:{observation:30000}};});
  assert.equal(without.hub.podLog,false);assert.equal(with6.hub.podLog,true);
  assert.equal(with6.stage.mission.flags(with6).podLog,true);assert.ok(with6.zones.has('hub-pod-log'));
});

test('checkpoint resume at the Exaone supply refills and rebuilds the duel whole',()=>{
  const r=launch(chapterKit);
  for(const z of ['hub-a-clear','hub-door-open','hub-b','hub-b-clear','hub-gate-open'])r.zones.add(z);
  for(const id of [...hubMarks.aIds,...hubMarks.guardIds,...hubMarks.jammerIds,perchId])r.priorDefeats.add(id);
  for(const u of r.units)u.hp=0;
  r.waves.add('hub-b');
  r.stage.mission.init(r,{anchor:{id:'hub-b-checkpoint'}});
  for(const z of ['hub-a-clear','hub-door-open','hub-b','hub-b-clear','hub-gate-open'])r.zones.add(z);
  r.stage.mission.init(r,{anchor:{id:'hub-exaone-supply'}});
  const port=stage12.services.find(s=>s.id==='hub-exaone-service');assert.ok(port);
  Object.assign(r.actor,{x:port.x,z:port.z,y:port.height});r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let saved=null;
  for(let i=0;i<60*3&&!saved;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='hub-exaone-supply')saved=checkpointRecord(r);}
  assert.ok(saved,'supply anchor captured');
  saved.ledger.defeated.push(exaoneId);saved.ledger.zones.push('hub-duel','hub-cease');
  const again=launch(chapterKit,saved);
  assert.equal(again.actor.hp,again.actor.maxHp);assert.equal(again.actor.repair,again.frame.repairKits);
  assert.equal(again.view.yaw,0,'resume faces the route (no head-yaw re-centering)');
  assert.ok(!again.zones.has('hub-duel')&&!again.zones.has('hub-cease')&&!again.priorDefeats.has(exaoneId),'the duel starts whole');
  assert.ok(again.zones.has('hub-gate-open')&&again.hub.doors.exit.bottom>=again.hub.doors.exit.top-.5,'the dome gate stays open');
  Object.assign(again.actor,{...point(1490,0),y:F+6});
  for(let i=0;i<60*8&&again.hub.duelAt==null;i++){again.step(idleInput(),dt);if(again.actor.hp<again.actor.maxHp*.5)again.actor.hp=again.actor.maxHp;}
  assert.ok(again.zones.has('hub-duel')&&again.hub.duelAt!=null,'the duel reopens after a resume');
  assert.ok(stage12.checkpoints.every(p=>!p.yaw));
});
