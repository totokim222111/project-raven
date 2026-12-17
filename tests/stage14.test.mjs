import {hasMood} from './runtime-assets.mjs';
// S14 chapter 14 · 패치워크 아레나 탈환 (3막). Script and lanes (MiniMax moves to the ally side at T-09), gates and pay,
// layout and solids, the queen's frame (one definition), the real-time attribute adaptation (3,000 per attribute,
// -70%, two in phase 2, the oldest released, melee as 실탄, shown in the trait colours only), the acoustic shockwave
// (440, 35 m, a frame above it is safe), the jamming curtain and the four relays, the tower breaking open, the dome
// preservation bonus, three input-only sorties with every call on its event and the ring camera, the supply resume.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage14,patchMarks,domeRules} from '../dist/src/raven/stage14.mjs';
import {adaptLabel,hitAttribute,learn,liveArmor,minimaxId,patchEnemies,patchRules} from '../dist/src/raven/patch-combat.mjs';
import {minimaxModel,adaptInk} from '../dist/src/raven/patch-kit.mjs';
import {checkpointsAt,deckH,dome,drum,floorY,gateLintel,groundEntry,groundHeight,plazaAt,point,pylons,relays,ringAt,rOf,spectrum,
  stacks,start,station,tower,towerBlocks} from '../dist/src/raven/patch-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossArmorFor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {bossTraitRows} from '../dist/src/raven/hangar.mjs';
import {catalog} from '../dist/src/raven/parts.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {contracts,radioLines} from '../dist/src/raven/script.mjs';
import {radioEventBudget} from '../dist/src/raven/radio.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {center,solidAt,terrainHeight} from '../dist/src/engine/space.mjs';
import {SpringArm} from '../dist/src/render/camera-boom.mjs';
import {patchPilot} from './patch-pilot.mjs';

const dt=1/60,F=floorY,keys=Array.from({length:10},(_,i)=>'s14-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage14/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['14'];
// The accelerated run flies the general tuned kit with a kinetic right hand: three attributes (the all-energy tuned kit
// is the 원안's single-attribute build that the adaptation drags into a long fight).
const tuned={core:'cr-06',ra:'mg-04',la:'jb-08',legs:'lg-05',booster:'tps-10',rs:'lr-03',ls:'api-12',generator:'ctx-1024k',head:'ecm-01'};
const flags=['stage14Shop','arenaB07Minimax'];
const launch=(assembly,record,patch=p=>p)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});patch(p);return new ContractSortie(stage14,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const unit=(r,id)=>r.units.find(u=>u.id===id);
const live=(r,id)=>r.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
const spec=await readFile(new URL('../design/stage_14_level_design_spec.md',import.meta.url),'utf8');
const behind=[...patchMarks.aIds,...patchMarks.bIds,...patchMarks.relayIds];
const place=(a,p,y)=>{a.x=p.x;a.z=p.z;a.y=y;};
const keepAlive=r=>{if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;};
const stepUntil=(r,done,seconds,input=()=>idleInput())=>{
  for(let i=0;i<seconds*60&&!done(r);i++){r.step(input(r),dt);keepAlive(r);}
  return done(r);
};
// Test setup only: the pilot on the stage with the plaza and the ring behind them (the supply resume state).
function duelRun(assembly=kits.encounters['patch-duel-supply'],anchor='patch-duel-supply'){
  const r=launch(assembly);
  for(const z of ['patch-a','patch-a-clear','patch-b','patch-relays'])r.zones.add(z);
  for(const id of behind)r.priorDefeats.add(id);
  for(const u of r.units)u.hp=0;
  r.waves.add('patch-b');
  r.stage.mission.init(r,{anchor:{id:anchor}});
  r.patch.resumed=false;
  place(r.actor,ringAt(Math.PI,90),F+4);
  for(let i=0;i<60*4&&r.patch.duelAt==null;i++){r.step(idleInput(),dt);}
  assert.ok(r.patch.duelAt!=null,'duel opens on the stage');
  return r;
}
// Up to the queen landed and her opening line over (the armour learns from then).
function queenUp(r){
  assert.ok(stepUntil(r,run=>live(run,minimaxId)&&!live(run,minimaxId).descending&&run.patch.t04Done!=null,30),'the queen lands, T-04 ends');
  return live(r,minimaxId);
}
const slotOf=(r,attribute)=>r.frame.weapons.findIndex((w,i)=>w.part&&hitAttribute(r,{swing:{slot:i}})===attribute);

test('chapter 14 exact script, caption pages, lanes, portraits and moods; MiniMax crosses to the ally side at T-09',()=>{
  const authored=[...spec.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===14);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,10);
  const speakers=['실버핸드','미니맥스','실버핸드','미니맥스','미니맥스','실버핸드','미니맥스','미니맥스','미니맥스','실버핸드'];
  // 원안 HUD: MiniMax on the enemy side (left) until T-08; T-09 (reconciled) on the ally side; Silverhand right.
  const lanes=['ally','hostile','ally','hostile','hostile','ally','hostile','hostile','ally','ally'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.lane,lanes[i]);assert.equal(row.speaker,speakers[i]);
    assert.equal(row.face,row.speaker==='실버핸드'?null:'raven-minimax');
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
});

test('chapter 14 opens after chapter 13 only; registry pay (원안 830,000), unlock flags, chapter 15 preview',()=>{
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12];p.act1Shown=true;p.actsShown=[2];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(14),false);
  p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13];ui=edition.open(storage(p));
  assert.equal(ui.available(14),true);assert.equal(ui.contractState(contracts[13]),'출격 가능');
  const run={id:'patch-proof',flags:{relays:4,dome:true},stats:{ap:20000,repairKits:3},p:{ap:20000,kits:3},bounty:75000,ammoCost:0,time:900,kills:50};
  const r=chapterReport(14,run);
  assert.deepEqual([r.base,r.relays,r.dome,r.bounty,r.gross],[680000,40000,35000,75000,830000],'원안 총 830,000 CR');
  assert.equal(chapterReport(14,{...run,id:'patch-cap',bounty:99000}).bounty,75000);
  assert.equal(chapterReport(14,{...run,id:'patch-none',flags:{relays:4,dome:false}}).gross,680000+40000+75000);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b,b,'+300B is the arena B-07 win, not the chapter');
  assert.ok(flags.every(flag=>p.unlocks[flag]));assert.ok(flags.every(flag=>freshProfile().unlocks[flag]===false));
  assert.equal(freshProfile().unlocks.switchTuning,false,'the OS tuning flag waits for S14-D (B-07 win)');
  assert.ok(flags.every(flag=>loadProfile(storage({...p,unlocks:{}})).unlocks[flag]));
  assert.equal(edition.open(storage(p)).contractState(contracts[14]),'출격 가능','chapter 15 opens after 14');
  assert.equal(stage14.mission.earnings({...run,id:'patch-x'}).base,680000);
  assert.deepEqual(bossTraitRows(stage14).map(t=>t.key),['minimax']);
});

test('chapter 14 layout: plaza climb, dome gate, ring deck, seating bowl, stage, tower, pillars, relays; sight lines; spawns clear',()=>{
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(station(r.actor))<.5&&Math.abs(r.actor.y)<.31);
  assert.equal(r.view.yaw,0);
  // 원안 A 0 -> +40, B +40 -> +95 around the ring, the stage at +40.
  assert.deepEqual([plazaAt(0),plazaAt(520),plazaAt(588)],[0,F,F]);
  assert.deepEqual([deckH(0),deckH(Math.PI/2).toFixed(2),deckH(Math.PI),deckH(-Math.PI)],[F,(F+55*(Math.PI/2-.2)/2.7).toFixed(2),F+55,F+55]);
  const north=ringAt(Math.PI,233);assert.equal(groundHeight(dome.x,dome.z),F);assert.equal(groundHeight(north.x,north.z),F+55);
  assert.equal(dome.arena*2,300,'원안 지름 300 m 원형 콘서트 아레나');
  assert.equal(terrainHeight({...point(300,0),y:400,radius:1},r.stage),plazaAt(300));
  assert.ok(groundEntry({...point(100,0),y:30},{...point(400,0),y:30})===Infinity,'over the plaza a level line stays clear');
  assert.ok(groundEntry({x:dome.x,y:F+10,z:dome.z+60},{...ringAt(Math.PI*.9,233),y:F+30})<1,'the seating bowl hides a low line to the ring');
  for(const wave of stage14.waves)for(const sp of wave.units){
    const s=stage14.enemies[sp.type];
    if(sp.type==='relay')continue;
    const pos=center({...sp,y:sp.altitude,center:s.center??2.05});
    assert.equal(solidAt(r.stage,pos,s.radius*.64),null,sp.id);
    assert.ok(sp.altitude>=terrainHeight({...sp,y:sp.altitude+.5,radius:1},r.stage)-.01,sp.id+' above the floor');
  }
  // Drawn solids: drum, pylons, railing, spectrum pillars, speaker stacks; the gate is open under its lintel.
  const fam=f=>r.stage.solids.filter(s=>s.family===f);
  assert.equal(fam('patch-drum').length,drum.length);assert.equal(fam('patch-spectrum').length,spectrum.length);assert.equal(spectrum.length,8);
  assert.equal(fam('patch-stacks').length,stacks.length);assert.equal(fam('patch-pylons').length,pylons.length);
  for(const c of drum)assert.ok(solidAt(r.stage,{x:c.x,y:F+20,z:c.z},.5),c.id);
  assert.equal(solidAt(r.stage,{x:0,y:F+20,z:gateLintel.z},0),null,'the dome gate is open');
  assert.ok(solidAt(r.stage,{x:0,y:dome.gate.top+10,z:gateLintel.z},0),'the lintel over it');
  assert.ok(solidAt(r.stage,{x:spectrum[2].x,y:F+60,z:spectrum[2].z},0),'a spectrum pillar is solid');
  assert.ok(solidAt(r.stage,{x:tower.x,y:F+20,z:tower.z},0)&&solidAt(r.stage,{x:tower.x,y:F+160,z:tower.z},0),'the tower is solid to the ceiling');
  assert.equal(solidAt(r.stage,{x:dome.x,y:F+30,z:dome.z+60},0),null,'the stage is open');
  assert.equal(relays.length,4);
});

test('MiniMax: one frame definition (S14 sheet), 원안 AP/ACS, registry length, even traits before the fight, the rules',()=>{
  const q=patchEnemies.minimax;
  assert.deepEqual([q.hp,q.stability,q.model],[24600,2750,minimaxModel]);
  const [tier,length,,phases]=bossBalance.campaign[14].minimax;assert.equal(tier,4);assert.ok(length>1);assert.equal(phases,2);
  assert.deepEqual(bossArmor.minimax,[1,1,1,1]);
  assert.deepEqual([bossTraits({type:'minimax'}).resist,bossTraits({type:'minimax'}).weak],[[],[]]);
  const rows=Object.values(bossArmor);
  for(const i of [0,1,2,3])assert.ok(rows.filter(a=>a[i]>=1.10-1e-9).length/rows.length<=.40+1e-9,'attribute '+i);
  assert.deepEqual([patchRules.adapt.threshold,patchRules.adapt.resist,patchRules.adapt.slots.join(),patchRules.adapt.phase,patchRules.shock.damage,patchRules.shock.radius],
    [3000,.3,'1,2',.5,440,35]);
  assert.deepEqual(adaptInk,[0xfacc15,0xfb7185,0x2dd4bf],'gold 실탄, coral 폭발 (원안 적색; red is danger), turquoise 에너지');
});

test('attribute adaptation: 3,000 learned at -70% (+25% on the others), phase 2 holds two, the oldest released; melee is 실탄; trait colours only',()=>{
  const r=duelRun(),q=queenUp(r);
  const kinetic=slotOf(r,0),blast=slotOf(r,1),energy=slotOf(r,2);
  assert.ok(kinetic>=0&&blast>=0&&energy>=0,'the chapter kit carries all three attributes');
  // P-07 (b): no melee attribute of its own; a melee weapon keeps the shop's attribute (JB-08 plasma blade = 에너지 as the
  // shop shows it, a plain blade = 실탄) and a kick (no weapon) is 실탄.
  assert.equal(catalog[chapterKit.la].kind,'blade');assert.equal(hitAttribute(r,{swing:{slot:1}}),2);
  assert.equal(hitAttribute(r,{}),0,'the kick (no weapon) is 실탄');
  const part=k=>r.frame.weapons[k].part;
  // Before learning: even.
  assert.equal(bossArmorFor(q,part(kinetic)).damage,1);
  // 2,999 kinetic: not yet; one more: learned.
  r.patch.dealt=[0,0,0];
  assert.equal(learn(r,q,0,2999),null);
  const first=learn(r,q,0,1);
  assert.deepEqual([first.attribute,first.first,q.patchLearned.join()],[0,true,'0']);
  assert.equal(bossArmorFor(q,part(kinetic)).damage,.3,'-70% on the learned attribute');
  assert.equal(bossArmorFor(q,part(energy)).damage,1.25,'속성 역전 취약 +25% on the others');
  assert.deepEqual([bossTraits(q).resist,bossTraits(q).weak.sort()],[['실탄'],['에너지','폭발'].sort()],'the scan reads the live armour (teal / amber chips)');
  assert.match(adaptLabel(q),/실탄 내성/);
  // Phase 1 holds one: learning energy releases kinetic.
  learn(r,q,2,3000);assert.deepEqual(q.patchLearned,[2]);assert.equal(bossArmorFor(q,part(kinetic)).damage,1.25);
  // Phase 2 (AP 50%) holds two; a third releases the oldest.
  q.hp=q.maxHp*.49;assert.ok(stepUntil(r,()=>q.patchPhase2,1),'phase 2 at AP 50%');
  learn(r,q,1,3000);assert.deepEqual(q.patchLearned,[2,1]);
  assert.deepEqual(q.liveArmor,[1.25,.3,.3,1]);
  learn(r,q,0,3000);assert.deepEqual(q.patchLearned,[1,0],'the oldest (energy) released');
  // The armour learns from real hits: a stream of one weapon reaches the threshold and the hit after it is cut.
  const s=duelRun(),u=queenUp(s),slot=slotOf(s,0);
  const plain=()=>{u.bossOpeningUntil=0;u.stagger=0;u.duelGuard=false;};
  let hits=0;
  for(let k=0;k<400&&!(u.patchLearned??[]).length;k++){plain();s.hit(u,200,0,'player',center(u),1,'beam',center(s.actor),{slot});hits++;}
  assert.deepEqual(u.patchLearned,[0]);assert.equal(hits,15,'learned at 3,000 (15 x 200)');
  plain();const before=u.hp;s.hit(u,1000,0,'player',center(u),1,'beam',center(s.actor),{slot});
  assert.ok(Math.abs(before-u.hp-300)<1,'a learned hit lands at 30 % '+(before-u.hp));
});

test('the acoustic shockwave: warned, two beats along the stage floor to 35 m; a frame above it or beyond it is safe',()=>{
  const r=duelRun(),q=queenUp(r),a=r.actor;
  const hits=[];const hit=r.hit.bind(r);r.hit=(v,d,...rest)=>{if(v===a&&rest[4]==='blast'&&d===patchRules.shock.damage)hits.push(d);return hit(v,d,...rest);};
  const tells=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='patchShockTell'||t==='warning'&&d.name===patchRules.shock.name)tells.push([t,r.time]);emit(t,d);};
  // Close in on the floor: she casts it.
  const hold=()=>{Object.assign(a,{x:q.x+20,z:q.z,y:F+.5});a.vx=a.vy=a.vz=0;return idleInput();};
  assert.ok(stepUntil(r,run=>q.patchAttack?.kind==='shock',40,hold),'the shockwave is cast at close range');
  const atk=q.patchAttack;assert.ok(Math.abs(atk.fire-atk.start-patchRules.shock.tell)<1e-9,'1.0 s warning');
  assert.ok(tells.some(t=>t[0]==='warning'),'the existing warning cue');
  stepUntil(r,()=>!q.patchAttack,4,()=>{Object.assign(a,{x:atk.origin.x+20,z:atk.origin.z,y:atk.origin.y+.5});return idleInput();});
  assert.equal(hits.length,2,'both beats hit a frame on the floor at 20 m');
  assert.ok(hits.every(d=>d<=patchRules.shock.damage+1e-6));
  // Above the wave: safe. Beyond 35 m: safe.
  for(const place of [{dx:20,dy:patchRules.shock.height+2},{dx:patchRules.shock.radius+6,dy:.5}]){
    hits.length=0;
    assert.ok(stepUntil(r,run=>q.patchAttack?.kind==='shock',40,hold),'cast again');
    const at=q.patchAttack;
    stepUntil(r,()=>!q.patchAttack,4,()=>{Object.assign(a,{x:at.origin.x+place.dx,z:at.origin.z,y:at.origin.y+place.dy});return idleInput();});
    assert.equal(hits.length,0,JSON.stringify(place));
  }
});

function retryable(mode){
  const fast=mode!=='factory',shortest=mode==='shortest';
  return {assembly:shortest?{...chapterKit,booster:'tps-04'}:fast?tuned:chapterKit,state:{fast,shortest,hardLock:fast}};
}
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
      if(type.startsWith('patch')||['zone','missionComplete','end','destroy','checkpoint'].includes(type))
        events.push({type,id:data.id,first:data.first,count:data.count,time:run.time,voice:run.comms.time,attempt:retries});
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
    r.step(patchPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      const q=unit(r,minimaxId);if(q&&q.hp>0){const v=q.travelVelocity;bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));}
      // The dome gate and the ring deck (between the pylons and the drum): the chase camera never enters a collider.
      const st=station(r.actor);
      if(st>=560&&r.patch?.duelAt==null&&rOf(r.actor)>dome.arena&&!r.combatComplete){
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
    ['T-02','Zone A 진입',first('zone','patch-a')],
    ['T-03','첫 보조 중계기 파괴',first('patchRelayDown',null,e=>e.count===1)],
    ['T-04','미니맥스 강림',first('patchQueenDrop',minimaxId)],
    ['T-05','첫 탄종 적응',first('patchAdapt',minimaxId,e=>e.first)],
    ['T-06','실버핸드 전술 안내(T-05 뒤)',first('patchAdapt',minimaxId,e=>e.first)],
    ['T-07','AP 50% · 2절',first('patchPhase',minimaxId)],
    ['T-08','격파 · 방해탑 붕괴',first('destroy',minimaxId)],
    ['T-09','오해 해소 · 합류 약속',first('patchReconcile',minimaxId)],
    ['T-10','클리어 · 극지 신호',first('zone','patch-clear')],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s14-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s14-t01');
  const s=r.patch,at=id=>first('destroy',id)?.time;
  const report={mode,status:r.status,retries,time:r.time,peak,bossPeak,minGap,moments,t01:t01?.stageTime,kills:kills.length,camera,
    duel:s?{at:s.duelAt,down:at(minimaxId),seconds:s.duelAt!=null&&at(minimaxId)?at(minimaxId)-s.duelAt:null,adaptations:s.adaptations??0,
      shockHits:s.shockHits??0,dome:s.dome,domeHits:s.domeHits??0}:null,
    ledger:r.ledger,events:events.filter(e=>!['patchMissile','patchShock'].includes(e.type))};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage14'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const st=[...starts].reverse().find(c=>c.id===k);if(st)lastStarts.push(st);}
  assert.deepEqual(lastStarts.map(e=>e.id).sort(),[...keys].sort());
  assert.ok(keys.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const st=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !st||e.time+1e-8>=st.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=43.4+1e-6,peak);assert.ok(bossPeak<=43.4+1e-6,bossPeak);
  for(const m of moments)
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.ok(camera.frames>600,'ring camera frames '+camera.frames);
  assert.deepEqual([camera.inside,camera.near,camera.body],[0,0,0],'camera through a wall on the gate and the ring');
  assert.ok(report.duel.adaptations>=3,'the armour learned during the fight');
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&l.bounty<=75000,JSON.stringify(l));
  assert.equal(l.gross,680000+l.relays+l.dome+l.bounty);
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13];const credits=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-credits,l.net);
  return report;
}
test('chapter 14 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('factory'));
test('chapter 14 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 14 short booster route ties the action to every call',()=>sortie('shortest'));

test('the curtain holds the deck until four relays; the supply resume rebuilds the duel; resume faces the route',()=>{
  const r=launch(chapterKit);
  for(const z of ['patch-a','patch-a-clear'])r.zones.add(z);
  for(const id of patchMarks.aIds)r.priorDefeats.add(id);
  place(r.actor,ringAt(.3,233),deckH(.3)+8);
  assert.ok(stepUntil(r,run=>run.zones.has('patch-b'),2),'into the ring');
  place(r.actor,ringAt(.9,150),F+60);r.stage.mission.afterMove(r,dt);
  assert.ok(rOf(r.actor)>=dome.curtain+2-1e-6,'the curtain holds the pilot on the deck');
  for(const id of patchMarks.relayIds){const u=live(r,id);r.hit(u,u.hp+1,0,'player',center(u),1,'beam');}
  assert.ok(stepUntil(r,run=>run.zones.has('patch-relays'),2),'four relays: the curtain falls');
  place(r.actor,ringAt(.9,150),F+60);r.stage.mission.afterMove(r,dt);
  assert.ok(rOf(r.actor)<dome.curtain,'the stage is open now');
  const port=stage14.services.find(s=>s.id==='patch-duel-service');assert.ok(port);
  Object.assign(r.actor,{x:port.x,z:port.z,y:port.height});r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let saved=null;
  for(let i=0;i<60*3&&!saved;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='patch-duel-supply')saved=checkpointRecord(r);}
  assert.ok(saved,'supply anchor captured');
  saved.ledger.zones.push('patch-duel');
  const again=launch(chapterKit,saved);
  assert.equal(again.actor.hp,again.actor.maxHp);assert.equal(again.actor.repair,again.frame.repairKits);
  assert.equal(again.view.yaw,0,'resume faces the route (no head-yaw re-centering)');
  assert.ok(!again.zones.has('patch-duel')&&again.zones.has('patch-relays'),'the duel starts whole, the curtain stays down');
  place(again.actor,ringAt(Math.PI,90),F+4);
  assert.ok(stepUntil(again,run=>live(run,minimaxId),6),'the queen stands again');
  assert.ok(!live(again,minimaxId).descending,'no second descent on a resume');
  assert.ok(stage14.checkpoints.every(p=>!p.yaw));
});

test('the duel: the ward holds the stage; her fall breaks the tower open (T-08), then the reconciliation (T-09); the dome bonus',()=>{
  const r=duelRun(),q=queenUp(r),a=r.actor;
  Object.assign(a,{x:dome.x+dome.arena+20,z:dome.z});r.stage.mission.afterMove(r,dt);
  assert.ok(rOf(a)<=dome.arena-4+1e-6,'held inside the ward');
  // Stray rounds on the festival structures cost the dome; the bonus holds at 80 % or more.
  const d0=r.patch.dome;
  r.emit('projectileImpact',{pos:{x:spectrum[0].x,y:F+30,z:spectrum[0].z},owner:'player'});
  r.emit('blast',{pos:{x:stacks[0].x,y:stacks[0].h-2,z:stacks[0].z},owner:'player',radius:6});
  r.emit('projectileImpact',{pos:{x:dome.x+20,y:F,z:dome.z+20},owner:'player'});
  assert.equal(r.patch.dome,d0-domeRules.round-domeRules.blast,'the stage floor is not a structure');
  r.hit(q,q.hp+1,0,'player',center(q),1,'beam');
  assert.ok(stepUntil(r,run=>run.zones.has('patch-queen-down'),2));
  assert.ok(r.zones.has('patch-dome'),'the dome was kept');
  assert.ok(stepUntil(r,()=>r.patch.tower.every(b=>b.h-b.bottom<.1),4),'the tower breaks open');
  assert.equal(solidAt(r.stage,{x:tower.x,y:F+20,z:tower.z},0),null);
  const budget=radioEventBudget('raven-s14-t04','raven-s14-t08','raven-s14-t09')+2;
  assert.ok(stepUntil(r,run=>run.patch.heard.has(9),budget),'T-09 after T-08 '+budget.toFixed(1));
  assert.ok(r.patch.heard.has(8));
  assert.ok(stepUntil(r,run=>run.status!=='active',60),'presentation ends');
  assert.equal(r.status,'won');
});
