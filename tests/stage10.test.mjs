import {hasMood} from './runtime-assets.mjs';
// S10-A chapter 10 · 가비지 소각로 강습 저지. Script, gates, field rules, the C-01 raid, radio timing, pay and unlocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage10,plazaMarks} from '../dist/src/raven/stage10.mjs';
import {c01Giant,c01Id,gemId,plazaEnemies,raid,sonnetId,turretSpecs,wingmen} from '../dist/src/raven/plaza-combat.mjs';
import {blocks,c01Body,cap,checkpointsAt,fountain,highRises,plaza,point,start,station,towers} from '../dist/src/raven/plaza-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossTraits,bossBalance} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {contracts,radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {boxEntry,center,solidAt,terrainHeight} from '../dist/src/engine/space.mjs';
import {plazaPilot} from './plaza-pilot.mjs';
import {insideHull} from '../dist/src/raven/c01-hull.mjs';

const dt=1/60,keys=Array.from({length:12},(_,i)=>'s10-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage10/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['10'],tuned={core:'cr-06',ra:'pl-03',la:'jb-08',legs:'lg-05',booster:'tps-10',rs:'lr-03',ls:'api-12',generator:'ctx-1024k'};
const flags=['stage10Shop','allyMailStage10'];
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage10,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const unit=(r,id)=>r.units.find(u=>u.id===id);
const kill=(r,u)=>r.hit(u,u.maxHp*5,0,'player',center(u),1,'beam');
// Test setup only: open the raid at the plaza (allies joined), the pilot standing at the entry.
function raidRun(assembly=kits.encounters['plaza-c01-supply']){
  const r=launch(assembly);
  for(const z of ['plaza-b-approach','plaza-b','plaza-a-clear','plaza-b-open'])r.zones.add(z);
  for(const id of [...plazaMarks.aIds,...plazaMarks.bIds])r.priorDefeats.add(id);
  for(const u of r.units)if(plazaMarks.aIds.includes(u.id)||u.emplacement)u.hp=0;
  r.waves.add('plaza-b');r.zones.add('plaza-allies');
  r.stage.mission.init(r,{anchor:{id:'plaza-c01-supply'}});r.plaza.radioDone=4;
  Object.assign(r.actor,{...point(1100,0),y:20});
  for(let i=0;i<60*5;i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;}
  return r;
}

test('chapter 10 exact script, caption pages, lanes, portraits and moods',async()=>{
  const source=await readFile(new URL('../design/stage_10_level_design_spec.md',import.meta.url),'utf8');
  const authored=[...source.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===10);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,12);
  const faces=[null,'raven-sonnet','raven-gem','raven-regulation-drone','raven-gem',null,'raven-sonnet','raven-gem','raven-sonnet',null,'raven-gem',null];
  const moods=['default','smile','default','default','serious','default','smile','shock','laugh','default','serious','default'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.face,faces[i]);assert.equal(row.mood,moods[i]);
    // 원안: Gem and Sonnet now speak on the allied lane (right); the C-01 disposal net (P-13: the original regulation drone) on the hostile lane (left).
    assert.equal(row.lane,row.face==='raven-regulation-drone'?'hostile':'ally');
    if(row.face?.startsWith('raven-'))assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
});

test('chapter 10 opens after chapter 9 only; registry pay, unlock flags and old-save migration',()=>{
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(10),false);
  p.clearedStages=[1,2,3,4,5,6,7,8,9];ui=edition.open(storage(p));
  assert.equal(ui.available(10),true);assert.equal(ui.contractState(contracts[9]),'출격 가능');
  const run={id:'plaza-proof',flags:{town:true,allies:true},stats:{ap:15500,repairKits:3},p:{ap:15500,kits:3},bounty:50000,ammoCost:0,time:900,kills:40};
  const r=chapterReport(10,run);
  assert.deepEqual([r.base,r.town,r.allies,r.bounty,r.gross],[520000,45000,35000,50000,650000]);
  assert.equal(chapterReport(10,{...run,id:'plaza-cap',bounty:90000}).bounty,50000);
  assert.deepEqual([chapterReport(10,{...run,id:'plaza-none',flags:{town:false,allies:false}}).gross],[570000]);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,100,'C-01 core +100B');
  assert.ok(flags.every(flag=>p.unlocks[flag]));
  assert.ok(flags.every(flag=>freshProfile().unlocks[flag]===false));
  const old={...p,unlocks:{}};
  assert.ok(flags.every(flag=>loadProfile(storage(old)).unlocks[flag]));
  // S11-A: chapter 11 is playable now, so a chapter 10 clear opens its sortie.
  assert.equal(edition.open(storage(p)).contractState(contracts[10]),'출격 가능');
});

test('chapter 10 layout: spawns clear, batteries seated, start, rooftops, fountain and the 52 m body',()=>{
  for(const wave of stage10.waves)for(const spawn of wave.units){
    if(spawn.giantPart||spawn.id===c01Id)continue;
    const spec=stage10.enemies[spawn.type],pos=center({...spawn,y:spawn.altitude,center:spec.center??2.05});
    assert.equal(stage10.blocks.filter(box=>boxEntry(pos,pos,box,spec.radius*.64)!==Infinity).length,0,spawn.id);
  }
  for(const d of stage10.emplacementDeployments)for(const u of d.units){
    assert.ok(turretSpecs[u.type],u.id);
    assert.ok(Math.abs(terrainHeight({x:u.x,z:u.z,y:u.altitude+.05,radius:.5},stage10)-u.altitude)<.31,u.id+' seated');
  }
  assert.deepEqual([plazaEnemies.drone.hp,plazaEnemies.spider.hp,plazaEnemies.spider.stability,plazaEnemies.gem.hp,plazaEnemies.sonnet.hp],
    [1150,68000,4200,16000,14000]);
  assert.deepEqual(c01Giant.parts.filter(p=>p.kind==='joint').map(p=>p.hp),[7500,7500,7500,7500]);
  assert.equal(c01Giant.parts.find(p=>p.kind==='core').multiplier,2.5);
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(station(r.actor.z))<.5&&r.actor.y<.31);
  assert.equal(r.view.yaw,0);
  // A row-1 rooftop and a high-rise roof carry the pilot at their drawn height; the fountain drums are solid.
  const roof=towers.find(b=>b.row===0&&!b.ruin);
  assert.equal(terrainHeight({x:roof.x,z:roof.z,y:roof.h+.1,radius:2},r.stage),roof.h);
  const hr=highRises[0];assert.equal(terrainHeight({x:hr.x,z:hr.z,y:hr.h+.1,radius:2},r.stage),hr.h);
  assert.ok(solidAt(r.stage,{x:plaza.x,y:5,z:plaza.z}),'fountain drum');
  assert.ok(Math.abs(terrainHeight({x:plaza.x,z:plaza.z,y:fountain[2].h+.1,radius:1},r.stage)-fountain[2].h)<.05);
  // C-01 stands 52 m (stacks at 39.7 model metres x 1.3); the plaza is 520 m across.
  assert.ok(Math.abs(39.7*1.3-52)<.5);assert.equal(plaza.radius*2,520);
});

test('C-01 back is a standable top when crouched (원안 등 위 탑승), and the body pushes the pilot out',()=>{
  const r=raidRun(),u=unit(r,c01Id);assert.ok(u,'boss');
  u.crouch=c01Body.crouch;
  const back={x:u.x-Math.sin(u.yaw)*5,z:u.z+Math.cos(u.yaw)*5};
  const top=c01Body.back.top-c01Body.crouch;
  assert.equal(terrainHeight({...back,y:top+.2,radius:2},r.stage),top);
  Object.assign(r.actor,{...back,y:top-6});
  r.stage.mission.afterMove(r,dt);
  assert.ok(Math.hypot(r.actor.x-u.x,r.actor.z-u.z)>=c01Body.back.width,'pushed out of the body');
});

test('C-01 traits on the hangar card and scan; spec tier giant; one attribute weak at most 40% of bosses',()=>{
  const traits=bossTraits({type:'spider'});
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move,traits.fire],[['에너지','충격'],[],'원거리','고정','에너지']);
  const rows=Object.values(bossArmor);
  for(const i of [0,1,2,3])assert.ok(rows.filter(a=>a[i]>=1.10-1e-9).length/rows.length<=.40+1e-9,'attribute '+i);
  assert.equal(bossBalance.campaign[10].spider[0],0,'spec type');
  assert.equal(plazaEnemies.spider.giant,true);
});

function retryable(mode){
  const fast=mode!=='factory',shortest=mode==='shortest';
  return {assembly:shortest?{...tuned,booster:'tps-04'}:fast?tuned:chapterKit,state:{fast,shortest,live:true}};
}
async function sortie(mode){
  const {assembly,state}=retryable(mode);
  let r=launch(assembly),retries=0;
  const timeline=[],events=[],kills=[],invulnerable=[];
  const watch=run=>{
    run.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,stageTime:run.time,chainOf:call.chainOf,attempt:retries});
    const emit=run.emit.bind(run);
    run.emit=(type,data={})=>{
      if(type.startsWith('raid')||type.startsWith('wing')||['zone','missionComplete','end','destroy','bossPhase','bossIntro','checkpoint','checkpointResume','warning'].includes(type))
        events.push({type,id:data.id,kind:data.kind,phase:data.phase,first:data.first,time:run.time,voice:run.comms.time,attempt:retries});
      if(type==='destroy'&&data.id!==run.actor.id)kills.push({id:data.id,time:run.time,attempt:retries});
      emit(type,data);
    };
  };
  watch(r);
  let peak=0,bossPeak=0;
  // S10-POLISH: the cockpit (the XR eye) and the frame's middle never sit inside the drawn C-01 hull (legs, body, wreck).
  const hullSamples={count:0,inside:[]};
  for(let n=0;n<60*1500;n++){
    if(r.status==='lost'&&retries<3){
      const saved=checkpointRecord(r);retries++;
      r=launch(assembly,saved);watch(r);continue;
    }
    if(r.status!=='active')break;
    const before=r.time;
    r.step(plazaPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      const u=unit(r,c01Id);
      if(u&&u.hp>0){const v=u.travelVelocity;bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));if(u.invulnerableUntil>r.time)invulnerable.push(r.time);}
      const hull=r.plaza?.hull,a=r.actor;
      if(hull&&n%6===0&&(r.plaza.duelAt!=null||r.plaza.wreck)){
        hullSamples.count++;
        for(const y of [a.y+(r.frame.sightHeight??a.center),a.y+a.center]){
          const part=insideHull(hull,{x:a.x,y,z:a.z});
          if(part)hullSamples.inside.push({time:r.time,part,y});
        }
      }
    }
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  let minGap=Infinity;for(let i=1;i<starts.length&&i<=ends.length;i++)minGap=Math.min(minGap,starts[i].time-ends[i-1].time);
  const final=retries;
  const first=(type,id,extra=()=>true)=>events.find(e=>e.type===type&&(id==null||e.id===id)&&e.attempt===final&&extra(e))??
    events.find(e=>e.type===type&&(id==null||e.id===id)&&extra(e));
  const repaired=first('wingRepair',sonnetId);
  const moments=[
    ['T-02','B 드론 8기 격파 · 합류',first('zone','plaza-allies')],
    ['T-03','T-02 연쇄',null],
    ['T-04','C 진입 · C-01 기동',first('zone','plaza-duel')],
    ['T-05','젬 첫 약점 마킹',first('raidMark',null,e=>e.first)],
    ['T-06','2국면 · 해치 개방',first('bossPhase',c01Id,e=>e.phase===2)],
    ...(repaired?[['T-07','소네트 긴급 리페어',repaired]]:[]),
    ['T-08','3국면 · 전 구역 소각 차지',first('bossPhase',c01Id,e=>e.phase===3)],
    ['T-09','C-01 격파',first('destroy',c01Id)],
    ['T-10','잔해 스캔 · METR',first('zone','plaza-scanned')],
    ['T-11','T-10 연쇄',null],
    ['T-12','T-11 연쇄',null],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s10-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s10-t01');
  const boss=unit(r,c01Id);
  const report={mode,status:r.status,retries,time:r.time,peak,bossPeak,minGap,moments,t01:t01?.stageTime,kills:kills.length,
    duel:r.plaza?{at:r.plaza.duelAt,down:r.plaza.downAt,phase2:r.plaza.phase2At,phase2Cause:r.plaza.phase2Cause,phase3:r.plaza.phase3At,
      storms:r.plaza.stormsBroken??0,town:r.plaza.town,marks:r.plaza.marks}:null,repaired:Boolean(repaired),
    ledger:r.ledger,hull:{samples:hullSamples.count,inside:hullSamples.inside.length},events:events.filter(e=>e.type!=='warning')};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage10'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const expected=keys.filter(k=>k!=='s10-t07'||repaired);
  const lastStarts=[];for(const k of expected){const s=[...starts].reverse().find(c=>c.id===k);if(s)lastStarts.push(s);}
  assert.deepEqual(lastStarts.map(e=>e.id),expected);
  assert.ok(expected.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const s=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !s||e.time+1e-8>=s.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=cap+1e-6,peak);assert.ok(bossPeak<=cap+1e-6,bossPeak);
  for(const m of moments)
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.equal(invulnerable.length,0);
  assert.ok(hullSamples.count>300,'raid hull samples '+hullSamples.count);
  assert.deepEqual(hullSamples.inside.slice(0,5),[],'cockpit inside the drawn C-01 hull');
  // Pay: base + town + allies + capped bounty (one ledger, settled once).
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&Number.isFinite(l.net)&&l.bounty<=50000,JSON.stringify(l));
  assert.equal(l.gross,520000+l.town+l.allies+l.bounty);
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9];const before=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-before,l.net);
  return report;
}
test('chapter 10 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('factory'));
test('chapter 10 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 10 short booster route ties the action to every call',()=>sortie('shortest'));

test('checkpoint resume at the C-01 supply refills, rebuilds the raid whole and keeps the allies joined',()=>{
  const r=launch(chapterKit);
  for(const z of ['plaza-b-approach','plaza-b','plaza-a-clear','plaza-b-open','plaza-allies'])r.zones.add(z);
  r.waves.add('plaza-b');
  const port=stage10.services.find(s=>s.id==='plaza-c01-service');assert.ok(port);
  Object.assign(r.actor,{x:port.x,z:port.z,y:port.height});r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let saved=null;
  for(let i=0;i<60*3&&!saved;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='plaza-c01-supply')saved=checkpointRecord(r);}
  assert.ok(saved,'supply anchor captured');
  saved.ledger.defeated.push('raid-c01-joint-l2');saved.ledger.zones.push('plaza-duel');
  const again=launch(chapterKit,saved);
  assert.equal(again.actor.hp,again.actor.maxHp);assert.equal(again.actor.en,again.actor.maxEn);
  assert.equal(again.actor.repair,again.frame.repairKits);
  assert.equal(again.view.yaw,0,'resume faces the route (no head-yaw re-centering)');
  assert.ok(again.wing?.joined,'allies stay joined');
  assert.ok(!again.zones.has('plaza-duel')&&!again.priorDefeats.has('raid-c01-joint-l2'),'the raid starts whole');
  // Flying into the plaza after the resume opens the raid again (no replay of T-02/T-03 needed).
  Object.assign(again.actor,{...point(1100,0),y:20});
  for(let i=0;i<60*6;i++){again.step(idleInput(),dt);if(again.actor.hp<again.actor.maxHp*.5)again.actor.hp=again.actor.maxHp;}
  assert.ok(again.zones.has('plaza-duel')&&again.plaza.duelAt!=null,'the raid reopens after a resume');
  assert.ok(stage10.checkpoints.every(p=>!p.yaw));
});
