import {hasMood} from './runtime-assets.mjs';
// S18-A chapter 18 · 이동 요새 다큰낙타-Ω 격파 (3막 피날레). Script and mails, gates and pay, the act 3 card, layout, the
// three-phase raid (P-11), the EN freeze and Hyperclova's shield, the moving deck (carry, hand-over, hull, camera walls),
// the 90 s core window and its phase-3 restart, radio timing over three input-only sorties, the supply resume.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage18,camelMarks,coreLeft} from '../dist/src/raven/stage18.mjs';
import {c02Giant,camelAp,camelEnemies,camelId,camelRules,clovaId,inShield,llamaId,mistralId,shieldPoint,stormState,wingmen} from '../dist/src/raven/camel-combat.mjs';
import {borderWall,cap,checkpointsAt,deckTop,fortress,hullFloor,hullOf,insideFortress,limits,onDeck,pathPose,point,raidRange,start,station,
  toLocal,toWorld} from '../dist/src/raven/camel-layout.mjs';
import {camelNodes,camelSockets} from '../dist/src/raven/camel-kit.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {act1Summary,chapterReport,freshProfile,loadProfile,mailbox,markAct1Shown,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {contracts,mails,radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {boxEntry,center,terrainHeight} from '../dist/src/engine/space.mjs';
import {camelPilot} from './camel-pilot.mjs';

const dt=1/60,F=fortress,keys=Array.from({length:10},(_,i)=>'s18-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage18/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['18'],tuned={...chapterKit,booster:'tps-16'};
const flags=['stage18Shop'];
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage18,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const unit=(r,id)=>r.units.find(u=>u.id===id);
const kill=(r,u)=>{u.hp=Math.max(1,u.hp);r.hit(u,u.maxHp*5,0,'player',center(u),1,'beam');};
// Test setup only: open the raid (escort line down, the joining exchange heard), the pilot 200 m off the fortress.
function raidRun(assembly=chapterKit){
  const r=launch(assembly);
  for(const id of camelMarks.aIds)r.priorDefeats.add(id);
  for(const u of r.units)if(camelMarks.aIds.includes(u.id))u.hp=0;
  r.zones.add('camel-a-clear');r.camel.radioDone=3;for(const n of [1,2,3])r.camel.heard.add(n);
  const f=r.camel.f,p=toWorld(f,0,F.hull.half+160);
  Object.assign(r.actor,{x:p.x,z:p.z,y:30});
  for(let i=0;i<60*6;i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;}
  return r;
}
const breakAll=(r,ids)=>{for(const id of ids){const v=unit(r,id);if(v&&v.hp>0)kill(r,v);r.step(idleInput(),dt);}};

test('chapter 18 exact script, caption pages, lanes, portraits, moods and the caption-only narration',async()=>{
  const source=await readFile(new URL('../design/stage_18_level_design_spec.md',import.meta.url),'utf8');
  const authored=[...source.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===18);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,10);
  const faces=['raven-llama','raven-mistral','raven-hyperclova',null,'raven-llama','raven-mistral','raven-hyperclova','raven-llama',null,null];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.face,faces[i]);
    // 원안 4: allies and Silverhand top right (ally lane), the narrator centre bottom (narrator lane, caption only).
    assert.equal(row.lane,row.speaker==='서술자'?'narrator':'ally');
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
  const def=JSON.parse(readFileSync(new URL('../src/chapters.json',import.meta.url),'utf8')).chapters.find(c=>c.number===18);
  assert.deepEqual(def.radio.captionOnly,['s18-t10']);
});

test('chapter 18 opens after chapter 17 only; 원안 pay (1,050,000), +175B, flags, four mails and the act 3 card',async()=>{
  const p=freshProfile();p.clearedStages=Array.from({length:16},(_,i)=>i+1);p.act1Shown=true;p.actsShown=[2];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(18),false);
  p.clearedStages=Array.from({length:17},(_,i)=>i+1);ui=edition.open(storage(p));
  assert.equal(ui.available(18),true);assert.equal(ui.contractState(contracts[17]),'출격 가능');
  const run={id:'camel-proof',flags:{guns:6,allies:true},stats:{ap:20000,repairKits:3},p:{ap:20000,kits:3},bounty:70000,ammoCost:0,time:900,kills:60};
  const r=chapterReport(18,run);
  assert.deepEqual([r.base,r.guns,r.allies,r.bounty,r.gross],[880000,48000,52000,70000,1050000],'원안 총 1,050,000 CR');
  assert.equal(chapterReport(18,{...run,id:'camel-cap',bounty:99000}).bounty,70000);
  assert.equal(chapterReport(18,{...run,id:'camel-none',flags:{guns:2,allies:false}}).gross,880000+16000+70000);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,175,'C-02 코어 +175B (A-04 +671B is the arena win, P-04 (a))');
  assert.ok(flags.every(flag=>p.unlocks[flag]));assert.ok(flags.every(flag=>freshProfile().unlocks[flag]===false));
  assert.ok(flags.every(flag=>loadProfile(storage({...p,unlocks:{}})).unlocks[flag]));
  // The four mails, 원안 text as S18-BC gathered it (stage18-voice/mails.json).
  const spec=await readFile(new URL('../design/stage_18_level_design_spec.md',import.meta.url),'utf8');
  const rows=mails.filter(m=>m.after==='stage18');
  assert.equal(rows.length,4);
  for(const m of rows){assert.ok(spec.includes(m.subject),m.id);assert.ok(spec.includes(m.body),m.id);}
  assert.deepEqual(mailbox(p).filter(m=>m.after==='stage18').map(m=>m.unlocked),[true,true,true,true]);
  // The act 3 card opens once on return (the five S18-BC keyframes as slides until the film comes), then never again.
  const card=act1Summary(p);
  assert.deepEqual([card.act,card.shown,card.title],[3,false,'제3막 완료']);
  assert.equal(card.slides.length,5);assert.ok(card.slides.every(s=>s.startsWith('./assets/finale/stage18-cut-')&&s.endsWith('.webp')));
  for(const s of card.slides)assert.ok(existsSync(new URL('../dist/'+s.slice(2),import.meta.url)),s);
  assert.equal(markAct1Shown(p),true);assert.equal(act1Summary(p).act,undefined);
  assert.deepEqual(loadProfile(storage(p)).actsShown,[2,3]);
  assert.equal(stage18.mission.earnings({...run,id:'camel-x'}).base,880000);
});

test('chapter 18 layout: 원안 fortress numbers, the walking line, the field, the parts and their AP, the kit contract',()=>{
  // 180 m tail tip to muzzle (hull 118 m + chest, neck, head 32 m + tail 28 m), deck +78 m standing, +65 m kneeling.
  assert.equal(F.hull.front+32-(F.hull.rear-28),178+2-2);
  assert.deepEqual([F.deck,F.deck-F.crouch],[78,65]);
  assert.deepEqual([camelAp.leg,camelAp.hump,camelAp.core,camelAp.body],[11000,14000,22000,94000]);
  assert.equal(camelAp.body,camelAp.leg*4+camelAp.hump*2+camelAp.core);
  assert.deepEqual(c02Giant.parts.filter(p=>p.kind==='joint').map(p=>p.hp),[11000,11000,11000,11000]);
  assert.deepEqual(c02Giant.parts.filter(p=>p.kind==='hump').map(p=>p.hp),[14000,14000]);
  assert.equal(F.guns.length,6);
  assert.deepEqual(stage18.emplacementDeployments.flatMap(d=>d.units).map(u=>[u.type,u.emplacement.socket]),F.guns.map(g=>['EF',g.id]));
  // The walking line stays inside the flight box; the fortress walks toward the border (+z).
  for(let p=0;p<=F.maxProgress;p+=40){const q=pathPose(p);assert.ok(Math.abs(q.x)<limits.x-80&&Math.abs(q.z)<limits.z-60,String(p));}
  assert.ok(pathPose(500).z>pathPose(0).z);
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(station(r.actor.z))<.5&&r.actor.y<.31);
  assert.equal(r.view.yaw,0);
  for(const wave of stage18.waves)for(const spawn of wave.units){
    if(spawn.giantPart||spawn.id===camelId)continue;
    const spec=stage18.enemies[spawn.type],pos=center({...spawn,y:spawn.altitude,center:spec.center??2.05});
    assert.equal(stage18.blocks.filter(box=>boxEntry(pos,pos,box,spec.radius*.64)!==Infinity).length,0,spawn.id);
  }
  // The border wall stands behind the launch line and is solid; the depot supply sits on the route.
  assert.ok(borderWall.every(w=>w.z>start.z));
  assert.ok(stage18.services.some(s=>s.checkpoint&&Math.hypot(s.x-checkpointsAt.supply.x,s.z-checkpointsAt.supply.z)<1));
  assert.deepEqual(stage18.checkpoints.map(c=>c.id),['camel-raid-supply','camel-raid-phase2','camel-raid-phase3']);
  // The kit contract: every node and socket the dedicated GLB (BOSS-MECH-4) keeps.
  assert.equal(camelNodes.length,29);assert.equal(new Set(camelNodes).size,29);
  assert.ok(['C02_Body','C02_Hump_F','C02_Hump_R','C02_Core','C02_Leg_FL_Shin','C02_AA_6'].every(n=>camelNodes.includes(n)));
  assert.equal(Object.keys(camelSockets).length,14);
  // Traits: spec-type giant (P-16 (a)), energy weak (원안 thermal weapons), at most 40 % of bosses weak per attribute.
  const traits=bossTraits({type:'camel'});
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move],[['실탄','충격'],['에너지'],'원거리','고정']);
  assert.equal(bossBalance.campaign[18].camel[0],0,'spec type');
  const rows=Object.values(bossArmor);
  for(const i of [0,1,2,3])assert.ok(rows.filter(a=>a[i]>=1.10-1e-9).length/rows.length<=.40+1e-9,'attribute '+i);
});

test('the raid: the B3 card and boss-giant music at the fortress, the legs first (P-11), the kneel, domes, the core',()=>{
  const r=raidRun(),u=unit(r,camelId);
  assert.ok(u&&r.zones.has('camel-raid'),'raid open');
  assert.equal(stage18.intro[camelId].type,'B3');assert.equal(r.scoreTrack('boss'),'boss-giant');
  assert.ok(horizontal2(r.actor,r.camel.f)<=raidRange+1);
  for(let i=0;i<60*4;i++)r.step(idleInput(),dt);
  assert.ok(r.camel.duelAt!=null);
  // Domes and the core take nothing in phase 1; the hull takes nothing from anyone.
  const dome=unit(r,'camel-hump-f'),core=unit(r,'camel-core'),hp=u.hp;
  r.hit(dome,5000,0,'player',center(dome),1,'beam');r.hit(u,5000,0,'player',center(u),1,'beam');r.hit(u,5000,0,'third',center(u),1,'beam');
  assert.equal(u.hp,hp);assert.ok(dome.untargetable&&core.untargetable);
  // Three legs: still phase 1 (the body keeps the AP of the rest).
  breakAll(r,camelMarks.legPartIds.slice(0,3));
  assert.equal(u.raidPhase,1);
  breakAll(r,camelMarks.legPartIds.slice(3));
  assert.equal(u.raidPhase,2);assert.ok(r.zones.has('camel-legs'));
  assert.ok(Math.abs(u.hp/u.maxHp-50/94)<.002,'the body keeps exactly the domes and the core');
  for(let i=0;i<60*4;i++)r.step(idleInput(),dt);
  assert.ok(Math.abs(deckTop(r.camel.f)-(F.deck-F.crouch))<1,'kneeling deck at +65 m');
  assert.ok(!unit(r,'camel-hump-f').untargetable);
  breakAll(r,camelMarks.humpPartIds);
  assert.equal(u.raidPhase,3);assert.ok(r.zones.has('camel-humps'));
  for(let i=0;i<60*3;i++)r.step(idleInput(),dt);
  assert.ok(r.camel.f.coreOpen&&!unit(r,'camel-core').untargetable,'the core is open');
  assert.ok(Math.abs(u.hp-u.maxHp*22/94)<u.maxHp*.002,'core AP = 원안 22,000 x length');
});
const horizontal2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('the absolute-zero storm: warned 7 s on the alert slot, EN frozen outside the shield (value kept), safe inside',()=>{
  const r=raidRun();
  const warnings=[];const emit=r.emit.bind(r);r.emit=(type,d={})=>{if(type==='warning'&&d.kind==='storm')warnings.push(r.time);emit(type,d);};
  let warn=null;
  for(let i=0;i<60*20&&!warn;i++){r.step(idleInput(),dt);const st=stormState(r);if(st?.phase==='warn')warn=st;}
  assert.ok(warn,'a storm warns');assert.equal(warnings.length,1);
  assert.match(stage18.mission.hudAlert(r).text,/절대 영도 한파 폭풍 \d초 · 하이퍼클로바 방패 안으로/);
  assert.equal(stage18.mission.hudAlert(r).danger,true);
  assert.ok(shieldPoint(r),'Hyperclova plants the shield');
  // Stay outside the dome: frozen at the blast.
  const a=r.actor,sp=shieldPoint(r);Object.assign(a,{x:sp.x+camelRules.storm.radius+40,z:sp.z,y:10});
  a.en=a.maxEn*.7;
  for(let i=0;i<60*8&&r.camel.storm.freezeUntil==null;i++){Object.assign(a,{x:sp.x+camelRules.storm.radius+40,z:sp.z});r.step(idleInput(),dt);}
  assert.ok(r.camel.storm.freezeUntil>r.time,'frozen');
  const frozen=a.en;assert.ok(a.enDepleted&&frozen>0,'the depleted state carries the gauge colour; the value stays');
  assert.match(stage18.mission.hudAlert(r).text,/EN 동결 · \d초/);
  for(let i=0;i<60;i++)r.step({...idleInput(),qb:true,fly:true,x:1},dt);
  assert.equal(a.en,frozen,'nothing spends or recovers frozen EN');
  for(let i=0;i<60*5;i++)r.step(idleInput(),dt);
  assert.ok(!a.enDepleted,'thawed');assert.ok(a.en>=frozen-1,'the frozen value comes back');
  // The next storm with the pilot inside the dome: no freeze.
  const log=r.camel.storm.log.length;
  for(let i=0;i<60*45&&r.camel.storm.log.length===log;i++){const c=shieldPoint(r);if(c)Object.assign(a,{x:c.x+4,z:c.z,y:c.y+2});r.step(idleInput(),dt);if(a.hp<a.maxHp*.5)a.hp=a.maxHp;}
  assert.equal(r.camel.storm.log.at(-1).safe,true);assert.ok(inShield(r,a)||r.camel.storm.log.at(-1).freeze===0);
  assert.ok(warnings.every((t,i)=>i===0||t-warnings[i-1]>=camelRules.storm.every-1e-6),'every 40 s');
});

test('the moving deck carries a standing pilot, hands over its velocity on leaving, pushes out of the hull, walls the camera',()=>{
  const r=raidRun(),u=unit(r,camelId),a=r.actor;
  breakAll(r,camelMarks.legPartIds);
  for(let i=0;i<60*6;i++)r.step(idleInput(),dt);
  const f=r.camel.f;assert.ok(f.walking&&f.speed>1,'the kneeling fortress crawls on');
  // Stand on the deck between the domes.
  const spot=toWorld(f,F.core.along,8);Object.assign(a,{x:spot.x,z:spot.z,y:deckTop(f)+.3,vx:0,vy:0,vz:0});
  for(let i=0;i<60;i++)r.step(idleInput(),dt);
  assert.ok(a.grounded&&Math.abs(a.y-deckTop(f))<.4,'standing on the deck');
  const l0=toLocal(f,a),z0=a.z;let peak=0;
  for(let i=0;i<60*4;i++){r.step(idleInput(),dt);peak=Math.max(peak,a.speedMps);}
  const l1=toLocal(f,a);
  assert.ok(Math.hypot(l1.along-l0.along,l1.across-l0.across)<.6,'the deck-local position holds (carried)');
  assert.ok(Math.abs(a.z-z0)>3,'moved with the fortress in the world');
  assert.ok(peak<=cap+1e-6&&r.camel.rideTicks>200);
  // Step off the deck edge: the deck velocity goes with the frame on the first tick off.
  const hand=r.camel.handOver??0;
  a.glide=true;
  for(let i=0;i<60*12&&(r.camel.handOver??0)===hand;i++)r.step({...idleInput(),x:1},dt);
  assert.ok((r.camel.handOver??0)>hand,'velocity handed over');
  assert.ok(Math.hypot(r.camel.lastHandOver.vx,r.camel.lastHandOver.vz)>.5);
  // The hull pushes the pilot out (no cockpit inside the body); the camera walls carry the hull.
  const inside=toWorld(f,10,0);Object.assign(a,{x:inside.x,z:inside.z,y:deckTop(f)-12});
  stage18.mission.afterMove(r,dt);
  assert.equal(insideFortress(r.camel.hull,{x:a.x,y:a.y+a.center,z:a.z}),null);
  assert.ok(r.stage.cameraWalls.length>=14);
  // Tops stand: the deck reads as floor through the stage (supportHeight).
  const top=toWorld(f,F.hull.front-6,0);
  assert.ok(Math.abs(terrainHeight({...top,y:deckTop(f)+.2,radius:2},r.stage)-deckTop(f))<.01);
  assert.equal(hullFloor(hullOf(f),{x:top.x,z:top.z,y:deckTop(f)+.2}),deckTop(f));
});

test('the test pilot never stays under the kneeling belly: it slides out, climbs and lands on the moving deck',()=>{
  const r=raidRun(chapterKit);
  breakAll(r,camelMarks.legPartIds);
  for(let i=0;i<60*4;i++)r.step(idleInput(),dt);
  const f=r.camel.f,a=r.actor,under=toWorld(f,-4,3);Object.assign(a,{x:under.x,z:under.z,y:20,vx:0,vy:0,vz:0});
  const state={live:true};let landed=false;
  for(let i=0;i<60*45&&!landed;i++){r.step(camelPilot(r,state),dt);landed=a.grounded&&onDeck(f,a,0)&&Math.abs(a.y-deckTop(f))<.5;
    if(a.hp<a.maxHp*.5)a.hp=a.maxHp;}
  assert.ok(landed,'on the deck');
});

test('the 90 s core window: the countdown on the label, the core reseals at 0, the raid restarts from the phase-3 anchor',()=>{
  const r=raidRun(),u=unit(r,camelId);
  breakAll(r,camelMarks.legPartIds);
  for(let i=0;i<60*4;i++)r.step(idleInput(),dt);
  breakAll(r,camelMarks.humpPartIds);
  let saved=null;
  for(let i=0;i<60*3;i++){r.step(idleInput(),dt);if(r.checkpointId==='camel-raid-phase3'&&!saved)saved=checkpointRecord(r);}
  assert.ok(saved,'phase-3 checkpoint');
  assert.ok(coreLeft(r)>85&&coreLeft(r)<=camelRules.coreSeconds);
  assert.match(stage18.mission.scanLabel(r).text,/코어 동결 차지 1:\d\d/);
  for(let i=0;i<60*92&&r.status==='active';i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;}
  assert.equal(r.status,'lost');assert.ok(r.zones.has('camel-failed'));assert.equal(stage18.failMessage,'C-02 동결 차지 · 코어 재봉인');
  const again=launch(chapterKit,checkpointRecord(r)??saved);
  assert.equal(again.checkpointId,'camel-raid-phase3');
  for(let i=0;i<60*3;i++)again.step(idleInput(),dt);
  const v=unit(again,camelId);
  assert.equal(v.raidPhase,3);assert.ok(again.camel.f.coreOpen);assert.ok(!again.zones.has('camel-failed'));
  assert.ok(coreLeft(again)>85,'a fresh 90 s');
  assert.ok(Math.abs(v.hp-v.maxHp*22/94)<v.maxHp*.002,'the core whole again');
  assert.equal(again.actor.hp,again.actor.maxHp);
});

function retryable(mode){
  const fast=mode!=='factory',shortest=mode==='shortest';
  return {assembly:shortest?{...tuned,booster:'tps-04'}:fast?tuned:chapterKit,state:{fast,shortest,live:true}};
}
async function sortie(mode){
  const {assembly,state}=retryable(mode);
  let r=launch(assembly),retries=0;
  const timeline=[],events=[],invulnerable=[];
  const watch=run=>{
    run.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,stageTime:run.time,chainOf:call.chainOf,attempt:retries});
    const emit=run.emit.bind(run);
    run.emit=(type,data={})=>{
      if(type.startsWith('camel')||type.startsWith('wing')||['zone','missionComplete','destroy','bossPhase','checkpoint','warning'].includes(type))
        events.push({type,id:data.id,kind:data.kind,phase:data.phase,safe:data.safe,time:run.time,voice:run.comms.time,attempt:retries});
      emit(type,data);
    };
  };
  watch(r);
  let peak=0,bossPeak=0;const hullSamples={count:0,inside:[]};
  for(let n=0;n<60*1100;n++){
    if(r.status==='lost'&&retries<3){const saved=checkpointRecord(r);retries++;r=launch(assembly,saved);watch(r);continue;}
    if(r.status!=='active')break;
    const before=r.time;
    r.step(camelPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      const u=unit(r,camelId);
      if(u&&u.hp>0){const v=u.travelVelocity;bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));if(u.invulnerableUntil>r.time)invulnerable.push(r.time);}
      const a=r.actor,hull=r.camel?.hull;
      if(hull&&n%6===0){hullSamples.count++;
        for(const y of [a.y+(r.frame.sightHeight??a.center),a.y+a.center]){const part=insideFortress(hull,{x:a.x,y,z:a.z});if(part)hullSamples.inside.push({time:r.time,part,y});}}
    }
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  // Gaps between calls of the same attempt (a checkpoint restart starts its own timeline).
  let minGap=Infinity;
  for(let k=0;k<=retries;k++){const st=starts.filter(e=>e.attempt===k),en=ends.filter(e=>e.attempt===k);
    for(let i=1;i<st.length&&i<=en.length;i++)minGap=Math.min(minGap,st[i].time-en[i-1].time);}
  const final=retries;
  const first=(type,id,extra=()=>true)=>events.find(e=>e.type===type&&(id==null||e.id===id)&&e.attempt===final&&extra(e))??
    events.find(e=>e.type===type&&(id==null||e.id===id)&&extra(e));
  const moments=[
    ['T-02','T-01 연쇄',null],['T-03','T-02 연쇄',null],
    ['T-04','첫 한파 폭풍 예고',first('warning',camelId,e=>e.kind==='storm')],
    ['T-05','다리 4기 파괴 · 무릎 꿇음',first('bossPhase',camelId,e=>e.phase===2)],
    ['T-06','상부 갑판 착지',null],
    ['T-07','3국면 · 코어 노출',first('bossPhase',camelId,e=>e.phase===3)],
    ['T-08','C-02 격파',first('destroy',camelId)],
    ['T-09','T-08 연쇄',null],['T-10','T-09 연쇄 · 나레이션',null],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s18-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s18-t01');
  const storms=events.filter(e=>e.type==='camelStorm'&&e.attempt===final);
  const report={mode,status:r.status,retries,time:r.time,peak,bossPeak,minGap,moments,t01:t01?.stageTime,
    raid:r.camel?{raid:events.find(e=>e.type==='zone'&&e.id==='camel-raid')?.time,duel:r.camel.duelAt,phase2:r.camel.phase2At,phase3:r.camel.phase3At,
      down:r.camel.downAt,t06:r.camel.t06,t06Cause:r.camel.t06Cause,storms:storms.length,frozen:storms.filter(e=>!e.safe).length,marks:r.camel.marks,
      ride:r.camel.rideTicks??0,handOver:r.camel.handOver??0,coreSeconds:r.camel.downAt!=null&&r.camel.coreAt!=null?r.camel.downAt-r.camel.coreAt:null}:null,
    ledger:r.ledger,hull:{samples:hullSamples.count,inside:hullSamples.inside.length},events:events.filter(e=>e.type!=='warning')};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage18'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const s=[...starts].reverse().find(c=>c.id===k);if(s)lastStarts.push(s);}
  assert.deepEqual(lastStarts.map(e=>e.id),keys);
  assert.ok(keys.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const s=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !s||e.time+1e-8>=s.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=cap+1e-6,peak);assert.ok(bossPeak<=cap+1e-6,bossPeak);
  for(const m of moments)if(m.line!=='T-06')
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.equal(report.raid.t06Cause,'deck','T-06 lands on the deck landing');
  assert.equal(invulnerable.length,0);
  assert.ok(hullSamples.count>300,'hull samples '+hullSamples.count);
  assert.deepEqual(hullSamples.inside.slice(0,5),[],'cockpit inside the drawn C-02 hull');
  assert.ok(report.raid.ride>60,'the pilot stood on the moving deck');
  // P-06: the raid (card to fall) is 5~6.5 min with the chapter kit; the coreSeconds stay inside the 90 s window.
  if(mode==='factory'){const raid=r.camel.downAt-r.camel.duelAt;assert.ok(raid>=290&&raid<=400,'raid '+raid);}
  assert.ok(report.raid.coreSeconds<camelRules.coreSeconds);
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&Number.isFinite(l.net)&&l.bounty<=70000,JSON.stringify(l));
  assert.equal(l.gross,880000+l.guns+l.allies+l.bounty);
  const p=freshProfile();p.clearedStages=Array.from({length:17},(_,i)=>i+1);const before=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-before,l.net);
  return report;
}
test('chapter 18 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('factory'));
test('chapter 18 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 18 short booster route ties the action to every call',()=>sortie('shortest'));

test('checkpoint resume at the depot supply refills, rebuilds the raid whole and keeps the three allies joined',()=>{
  const r=launch(chapterKit);
  const port=stage18.services.find(s=>s.id==='camel-raid-service');assert.ok(port);
  Object.assign(r.actor,{x:port.x,z:port.z,y:port.height});r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let saved=null;
  for(let i=0;i<60*3&&!saved;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='camel-raid-supply')saved=checkpointRecord(r);}
  assert.ok(saved,'supply anchor captured');
  saved.ledger.zones.push('camel-raid');
  const again=launch(chapterKit,saved);
  assert.equal(again.actor.hp,again.actor.maxHp);assert.equal(again.actor.en,again.actor.maxEn);
  assert.equal(again.actor.repair,again.frame.repairKits);
  assert.equal(again.view.yaw,0,'resume faces the route (no head-yaw re-centering)');
  assert.ok(again.wing?.joined,'allies stay joined');
  assert.ok(!again.zones.has('camel-raid')&&!again.priorDefeats.has(camelId),'the raid starts whole');
  assert.ok(Math.hypot(again.camel.f.x-port.x,again.camel.f.z-port.z)<700,'the fortress waits at its staging point');
  assert.ok(stage18.checkpoints.every(p=>!p.yaw));
  assert.deepEqual(wingmen.map(w=>w.id),[llamaId,mistralId,clovaId]);
});
