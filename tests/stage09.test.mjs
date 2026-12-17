import {hasMood} from './runtime-assets.mjs';
// S9-A chapter 9 · 눈물의 해적선 요격. Script, gates, field rules, boss duel, radio timing, pay and unlocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage9,arkMarks} from '../dist/src/raven/stage09.mjs';
import {arkEnemies,llamaBazooka,llamaId,llamaPods,llamaSalvo,llamaVolley,turretSpecs} from '../dist/src/raven/ark-combat.mjs';
import {launchMode} from '../dist/src/content/weapon-launch.mjs';
import {cap,deckTop,escortDeck,escorts,fieldSupport,hangarFloor,landing,podField,pods,point,shutter,station} from '../dist/src/raven/ark-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossTraits,bossBalance} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {contracts,radioLines} from '../dist/src/raven/script.mjs';
import {radioEventBudget} from '../dist/src/raven/radio.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {boxEntry,center,terrainHeight} from '../dist/src/engine/space.mjs';
import {arkPilot} from './ark-pilot.mjs';

const dt=1/60,keys=Array.from({length:10},(_,i)=>'s09-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage09/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['9'],tuned={core:'cr-06',ra:'pl-03',la:'jb-08',legs:'lg-05',booster:'tps-10',rs:'lr-03',ls:'api-12',generator:'ctx-1024k'};
const flags=['stage09Shop','arenaA06Llama'];
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage9,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}

test('chapter 9 exact script, caption pages, lanes, portraits and moods',async()=>{
  const source=await readFile(new URL('../design/stage_09_level_design_spec.md',import.meta.url),'utf8');
  const authored=[...source.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===9);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,10);
  const faces=[null,'raven-alpaca','raven-llama','raven-llama','raven-llama','raven-llama',null,'raven-llama','raven-llama',null];
  const moods=['default','shock','laugh','grudge','attack','angry','default','hit','serious','default'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.face,faces[i]);assert.equal(row.mood,moods[i]);
    assert.equal(row.lane,faces[i]?'hostile':'ally');
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
});

test('chapter 9 opens after chapter 8 only; registry pay, unlock flags and old-save migration',()=>{
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(9),false);assert.equal(ui.contractState(contracts[8]),'미개방');
  p.clearedStages=[1,2,3,4,5,6,7,8];ui=edition.open(storage(p));
  assert.equal(ui.available(9),true);assert.equal(ui.contractState(contracts[8]),'출격 가능');
  const run={id:'ark-proof',flags:{pods:4,flak:true},stats:{ap:14500,repairKits:3},p:{ap:14500,kits:3},bounty:60000,ammoCost:0,time:900,kills:60};
  const r=chapterReport(9,run);
  assert.deepEqual([r.base,r.pods,r.flak,r.bounty,r.gross],[460000,32000,28000,60000,580000]);
  const capped=chapterReport(9,{...run,id:'ark-cap',bounty:90000});assert.equal(capped.bounty,60000);
  const before=p.credits;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.ok(flags.every(flag=>p.unlocks[flag]));
  assert.ok(flags.every(flag=>freshProfile().unlocks[flag]===false));
  const old={...p,unlocks:{}};
  assert.ok(flags.every(flag=>loadProfile(storage(old)).unlocks[flag]));
  // S10-A: chapter 10 is playable now (clearing 9 opens it); chapter 11 is the one in preparation.
  assert.equal(edition.open(storage(p)).contractState(contracts[9]),'출격 가능');
  assert.equal(edition.open(storage(p)).contractState(contracts[10]),'작전 준비 중');
});

test('chapter 9 spawns stay clear of collision; layout, sea and deck rules',()=>{
  for(const wave of stage9.waves)for(const spawn of wave.units){
    const spec=stage9.enemies[spawn.type],pos=center({...spawn,center:spec.center??(spec.boss?5.1:spec.model==='drone'?1.4:2.05)});
    assert.equal(stage9.blocks.filter(box=>boxEntry(pos,pos,box,spec.radius*.64)!==Infinity).length,0,spawn.id);
  }
  for(const d of stage9.emplacementDeployments)for(const u of d.units){
    const s=turretSpecs[u.emplacement.arkRole];assert.ok(s,u.id);
    assert.ok(terrainHeight({x:u.x,z:u.z,y:u.altitude+.05,radius:.5},stage9)<=u.altitude+.31,u.id+' seated');
  }
  assert.deepEqual([arkEnemies.heavy.hp,arkEnemies.heavy.stability,arkEnemies.pod.hp,arkEnemies.shutter.hp,arkEnemies.llama.hp,arkEnemies.llama.stability],
    [5400,1320,3200,4000,21500,2650]);
  assert.deepEqual([turretSpecs.flak.hp,turretSpecs.flak.stability,turretSpecs.flak.volley.damage,turretSpecs.flak.volley.count],[2800,700,260,2]);
  // Start on the first escort's aft landing deck, level and facing the route.
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-landing(escorts[0]).x)<.01&&Math.abs(r.actor.y-escortDeck)<.31&&Math.abs(station(r.actor.z))<.5);
  assert.equal(r.view.yaw,0);
  // Standing: escort deck, flight deck, hangar floor and a pod shell meet their drawn tops.
  // COLLIDE-9: the escort decks are fitted solids now (stage.solids); a pod still stands on its baked field.
  assert.ok(Math.abs(terrainHeight({x:0,z:escorts[0].z+39,y:escortDeck+.2,radius:2},stage9)-escortDeck)<.31);
  for(const e of escorts)assert.ok(Math.abs(terrainHeight({...landing(e),y:escortDeck+.2,radius:2},stage9)-escortDeck)<.31,e.id+' landing deck');
  const pod=pods[0],shell=fieldSupport([podField(pod,false)],{x:pod.x,z:pod.z,y:deckTop+30,radius:2});
  assert.ok(shell>deckTop+2&&terrainHeight({x:pod.x,z:pod.z,y:shell+.2,radius:2},stage9)===shell,'pod shell stands on its field');
  assert.equal(terrainHeight({...point(1000,0),y:deckTop+.1,radius:2},stage9),deckTop);
  // The sea: a safe floor (no damage) that recovers EN only at the airborne rate (stage.weakGround).
  const sea=launch(chapterKit),a=sea.actor;
  Object.assign(a,{...point(300,-60),y:0});a.en=a.maxEn*.5;
  const hp=a.hp;for(let i=0;i<120;i++)sea.step(idleInput(),dt);
  assert.equal(a.hp,hp);assert.ok(a.grounded&&a.y<.05);
  const seaGain=a.en-a.maxEn*.5;
  const deck=launch(chapterKit),b=deck.actor;b.en=b.maxEn*.5;
  for(let i=0;i<120;i++)deck.step(idleInput(),dt);
  assert.ok(b.en-b.maxEn*.5>seaGain*1.5,'deck EN recovery beats the sea');
});

test('weight pods gate the hangar, pulse every 30 s and stop; the shutter gates the bridge',()=>{
  const r=launch(chapterKit),a=r.actor;
  r.zones.add('ark-a-clear');
  Object.assign(a,{...point(880,0),y:deckTop});a.grounded=true;
  for(let i=0;i<30;i++)r.step(idleInput(),dt);
  assert.ok(r.zones.has('ark-deck'));
  const pulses=[];const emit=r.emit.bind(r);r.emit=(type,data={})=>{if(type==='arkPodPulse')pulses.push(r.time);emit(type,data);};
  assert.ok(r.stage.blocks.some(b=>b.id==='ark-elevator-hatch'),'hatch closed');
  const t0=r.ark.deckAt;
  for(let i=0;i<60*65;i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.3)r.actor.hp=r.actor.maxHp;}
  assert.ok(pulses.length>=2&&Math.abs(pulses[0]-t0-30)<.05&&Math.abs(pulses[1]-pulses[0]-30)<.05,JSON.stringify(pulses));
  assert.ok(r.units.filter(u=>u.arkBuff>0).every(u=>!u.emplacement&&!u.spec.boss));
  for(const p of pods){const u=r.units.find(v=>v.id===p.id);r.hit(u,u.maxHp*3,0,'player',center(u),1,'beam');}
  for(let i=0;i<10;i++)r.step(idleInput(),dt);
  assert.ok(r.zones.has('ark-pods-clear')&&r.stage.blocks.some(b=>b.id==='ark-elevator-hatch'),'pods down, deck squadrons still flying');
  // Spend the deck squadrons (all four waves flown, none left): the hatch opens.
  (r.squadrons??=new Map()).set('ark-deck',{serial:4,next:Infinity});
  for(const u of r.units)if(u.squadron)u.departed=true;
  for(let i=0;i<4;i++)r.step(idleInput(),dt);
  assert.ok(r.zones.has('ark-b-clear')&&!r.stage.blocks.some(b=>b.id==='ark-elevator-hatch'),'hatch opens');
  assert.equal(r.ark.buff,0);
  assert.equal(r.stage.mission.flags(r).pods,4,'pods inside the 180 s window each pay');
  r.ark.podTimes[pods[0].id]=r.ark.deckAt+180.5;assert.equal(r.stage.mission.flags(r).pods,3,'a pod past the window pays no time bonus');
  assert.ok(r.units.filter(u=>u.type==='pod').every(u=>u.bounty===0),'pod money only through the pod bonus');
  // Shutter: the door volume stands until the shutter is destroyed.
  assert.ok(r.stage.blocks.some(b=>b.id==='ark-shutter-door'));
});

function retryable(mode){
  const fast=mode!=='factory',shortest=mode==='shortest';
  return {assembly:shortest?{...tuned,booster:'tps-04'}:fast?tuned:chapterKit,state:{fast,shortest,live:true,dodgeWindow:shortest?.26:undefined}};
}
async function sortie(mode){
  const {assembly,state}=retryable(mode);
  let r=launch(assembly),retries=0;
  const timeline=[],events=[],gaps=[],kills=[],invulnerable=[];
  const watch=run=>{
    const a=run.actor,lastAction={time:run.time};
    run.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,stageTime:run.time,chainOf:call.chainOf,attempt:retries});
    const emit=run.emit.bind(run);
    run.emit=(type,data={})=>{
      if(type.startsWith('ark')||['zone','missionComplete','end','destroy','bossPhase','bossIntro','checkpoint','checkpointResume','bossOpening','warning','hurt'].includes(type))
        events.push({type,id:data.id,kind:data.kind,phase:data.phase,seconds:data.seconds,damage:data.damage,time:run.time,voice:run.comms.time,attempt:retries});
      if(type==='destroy'&&data.id!==a.id)kills.push({id:data.id,time:run.time,attempt:retries});
      if(['fire','enemyFire','enemyRay','hurt','hit','destroy','meleeStart'].includes(type)&&!run.combatComplete){
        const seconds=run.time-lastAction.time;
        if(seconds>3)gaps.push({from:lastAction.time,to:run.time,seconds,station:station(a.z),attempt:retries});
        lastAction.time=run.time;
      }
      emit(type,data);
    };
  };
  watch(r);
  let peak=0,bossPeak=0;
  for(let n=0;n<60*1200;n++){
    if(r.status==='lost'&&retries<3){
      // The failure menu's default (checkpoint resume) pressed as an input.
      const saved=checkpointRecord(r);retries++;
      r=launch(assembly,saved);watch(r);continue;
    }
    if(r.status!=='active')break;
    const before=r.time;
    r.step(arkPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      const u=r.units.find(v=>v.id===llamaId&&v.hp>0);
      if(u){const v=u.travelVelocity;bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));
        if(u.invulnerableUntil>r.time)invulnerable.push(r.time);}
    }
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  let minGap=Infinity;for(let i=1;i<starts.length&&i<=ends.length;i++)minGap=Math.min(minGap,starts[i].time-ends[i-1].time);
  const final=retries;
  const first=(type,id,extra=()=>true)=>events.find(e=>e.type===type&&(id==null||e.id===id)&&e.attempt===final&&extra(e))??
    events.find(e=>e.type===type&&(id==null||e.id===id)&&extra(e));
  const fieldFirst=events.find(e=>e.type==='arkFirstKill');
  const moments=[
    ['T-02','A 첫 격파',fieldFirst,'max'],
    ['T-03','본함 갑판 첫 접지',first('zone','ark-deck')],
    ['T-04','넷째 포드 파괴',first('zone','ark-pods-clear')],
    ['T-05','B2 카드 직후',first('arkDuel',llamaId)],
    ['T-06','AP 50% 국면 2',first('bossPhase',llamaId,e=>e.phase===2)],
    ['T-07','T-06 연쇄',null],
    ['T-08','라마 격파',first('destroy',llamaId)],
    ['T-09','T-08 연쇄',null],
    ['T-10','탈출 포드 사출',first('arkEscapePod',llamaId)],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s09-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    // T-02 waits for T-01 if the first kill lands during the briefing (reported, not hidden).
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s09-t01');
  const report={mode,status:r.status,retries,time:r.time,peak,bossPeak,minGap,moments,t01:t01?.stageTime,gaps,kills:kills.length,
    phase3:r.ark?.phase3,invulnerable:invulnerable.length*dt,ledger:r.ledger,events:events.filter(e=>e.type!=='hurt')};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage09'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const s=[...starts].reverse().find(c=>c.id===k);if(s)lastStarts.push(s);}
  assert.deepEqual(lastStarts.map(e=>e.id),keys);
  assert.ok(keys.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const s=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !s||e.time+1e-8>=s.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=cap+1e-6,peak);assert.ok(bossPeak<=cap+1e-6,bossPeak);
  for(const m of moments.filter(m=>m.line!=='T-02'||retries===0))
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  // Event spacing against the takes (R-12).
  const ev=id=>moments.find(m=>m.line===id);
  assert.ok(ev('T-06').eventTime-ev('T-05').start>=radioEventBudget('raven-s09-t05')-1e-6,'AP 50% after T-05 budget');
  assert.ok(ev('T-08').eventTime-ev('T-06').start>=radioEventBudget('raven-s09-t06','raven-s09-t07')-1e-6,'defeat after T-06/T-07 budget');
  assert.ok(ev('T-04').eventTime-ev('T-03').eventTime>=radioEventBudget('raven-s09-t03')-1e-6,'fourth pod after T-03 budget');
  assert.equal(invulnerable.length,0);
  // Pay: base + pod bonus + battery bonus + capped bounty, all finite (one ledger, settled once).
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&Number.isFinite(l.net)&&l.bounty<=60000,JSON.stringify(l));
  assert.equal(l.gross,460000+l.pods+(l.flak?28000:0)+l.bounty);
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8];const before=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-before,l.net);
  return report;
}
test('chapter 9 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('factory'));
test('chapter 9 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 9 short booster route ties the action to every call',()=>sortie('shortest'));

test('Llama: B2 card, phases 2 and 3, auxiliary turrets, free volley and the bazooka reload window',()=>{
  // MERGE-S9-C2: the shoulder salvo reads the MISSILE-2 launch table (12 rounds: vertical), same count as before.
  assert.equal(llamaSalvo.launch,'vertical');assert.equal(llamaSalvo.launch,launchMode(llamaPods,'rs'));assert.equal(llamaSalvo.count,12);
  const r=launch(kits.encounters['ark-llama-supply']);
  const events=[];const emit=r.emit.bind(r);r.emit=(type,data={})=>{events.push({type,...data,time:r.time});emit(type,data);};
  for(const z of ['ark-a-clear','ark-deck','ark-pods-clear','ark-b-clear','ark-interior','ark-c-clear','ark-shutter-down'])r.zones.add(z);
  for(const w of stage9.waves.slice(0,4))r.waves.add(w.id);
  r.stage.mission.init(r,{anchor:{id:'ark-llama-supply'}});
  Object.assign(r.actor,{...point(1651,0),y:72});
  for(let i=0;i<60*4;i++){r.step(idleInput(),dt);}
  const u=r.units.find(v=>v.id===llamaId);assert.ok(u,'boss spawned');
  // Test setup: stand on the bridge roof facing the boss so the duel has sight.
  Object.assign(r.actor,{...point(1690,0),y:72});
  const intro=events.find(e=>e.type==='bossIntro'&&e.id===llamaId);assert.ok(intro);
  assert.ok(u.intro.end-u.intro.start>=1.5-1e-6&&u.intro.end-u.intro.start<=2.5+1e-6,'card 1.5-2.5 s');
  const duel=events.find(e=>e.type==='arkDuel');assert.ok(duel&&Math.abs(duel.time-u.intro.end)<.05);
  const firstShot=events.find(e=>e.type==='enemyFire'&&e.id===llamaId);
  if(firstShot)assert.ok(firstShot.time-intro.time>=0);
  assert.equal(r.inputLocked??false,false);
  // Phase 2 at 50%: covers open, T-06 queued, a free volley follows.
  r.hit(u,u.hp-u.maxHp*.49,0,'player',center(u),1,'beam');
  for(let i=0;i<60*14;i++){r.step(idleInput(),dt);if(r.actor.hp<r.actor.maxHp*.4)r.actor.hp=r.actor.maxHp;}
  assert.equal(u.bossPhase,2);
  assert.ok(events.some(e=>e.type==='bossPhase'&&e.id===llamaId&&e.phase===2));
  const aux=r.units.filter(v=>v.id.startsWith('ark-aux-'));
  assert.equal(aux.length,2);assert.ok(aux.every(v=>v.emplacement.coverOpen===1&&!v.untargetable));
  const tell=events.find(e=>e.type==='arkVolleyTell');assert.ok(tell,'free volley announced');
  assert.ok(tell.seconds>=2&&tell.seconds<=2.5);
  const volley=events.find(e=>e.type==='arkVolley');assert.ok(volley&&volley.time-tell.time>=2-1e-6);
  const window=events.find(e=>e.type==='bossOpening'&&e.id===llamaId&&e.time>=volley.time-1e-6);
  assert.ok(window&&window.seconds>=1.8&&window.seconds<=2.5,'punish window after the volley');
  const reload=events.find(e=>e.type==='arkReload');
  if(reload)assert.equal(reload.seconds,llamaBazooka.reload);
  // Phase 3: both auxiliary turrets cut.
  for(const v of aux)r.hit(v,v.maxHp*4,0,'player',center(v),1,'beam');
  for(let i=0;i<10;i++)r.step(idleInput(),dt);
  assert.equal(u.bossPhase,3);assert.equal(r.ark.phase3,'turrets');
  assert.ok(llamaVolley.share<=.30);
});

test('Llama traits on the hangar card and scan; one attribute weak at most 40% of bosses',()=>{
  const traits=bossTraits({type:'llama'});
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move,traits.fire],[['실탄','폭발'],['충격'],'중거리','돌진','폭발']);
  const rows=Object.values(bossArmor);
  for(const i of [0,1,2,3])assert.ok(rows.filter(a=>a[i]>=1.10-1e-9).length/rows.length<=.40+1e-9,'attribute '+i);
  assert.deepEqual(bossBalance.campaign[9].llama.slice(0,1),[4]);
});

test('checkpoint resume refills at the boss supply and never turns the cockpit front',()=>{
  const r=launch(chapterKit);
  for(const z of ['ark-deck','ark-pods-clear','ark-interior','ark-c-clear','ark-shutter-down'])r.zones.add(z);
  for(const w of stage9.waves.slice(0,4))r.waves.add(w.id);
  const port=stage9.services.find(s=>s.id==='ark-llama-service');assert.ok(port);
  Object.assign(r.actor,{x:port.x,z:port.z,y:port.height});r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let saved=null;
  for(let i=0;i<60*3&&!saved;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='ark-llama-supply')saved=checkpointRecord(r);}
  assert.ok(saved,'supply anchor captured');
  const again=launch(chapterKit,saved);
  assert.equal(again.actor.hp,again.actor.maxHp);assert.equal(again.actor.en,again.actor.maxEn);
  assert.equal(again.actor.repair,again.frame.repairKits);
  assert.ok(again.mounts.every((m,i)=>m.remaining==null||m.remaining===again.frame.weapons[i].capacity));
  assert.equal(again.view.yaw,0,'resume faces the route (no head-yaw re-centering)');
  assert.ok(stage9.checkpoints.every(p=>!p.yaw));
});
