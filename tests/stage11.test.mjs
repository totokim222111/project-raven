import {hasMood,hasTake} from './runtime-assets.mjs';
// S11-A chapter 11 · 아펙스 중앙 코어 침투. Script, gates, field rules, Gpi's duel (panels, phases, the 40% retreat line and
// the P-10 overwhelm judgement), radio timing, pay and unlocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage11,apexMarks} from '../dist/src/raven/stage11.mjs';
import {apexEnemies,gpiId,gpiPanels,gpiRules,turretSpecs,bandAt} from '../dist/src/raven/apex-combat.mjs';
import {dome,ledges,balconies,lifts,lobby,point,shaft,start,station,terminals,hatchLeaves,climbOrder} from '../dist/src/raven/apex-layout.mjs';
import {livePanels,panelState,startEncircle,startConverge} from '../dist/src/raven/dots-panels.mjs';
import {dotsModel,droneModel,gpiModel,guardModel} from '../dist/src/raven/luna-kit.mjs';
import {hullDesigns} from '../dist/src/content/campaign/hulls.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossTraits,bossBalance} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {Hangar} from '../dist/src/raven/hangar.mjs';
import {contracts,radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {boxEntry,center,solidAt,terrainHeight,flightCeiling} from '../dist/src/engine/space.mjs';
import {apexPilot} from './apex-pilot.mjs';

const dt=1/60,keys=Array.from({length:10},(_,i)=>'s11-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage11/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['11'],tuned={core:'cr-06',ra:'pl-03',la:'jb-08',legs:'lg-05',booster:'tps-10',rs:'lr-03',ls:'api-12',generator:'ctx-1024k'};
const flags=['stage11Shop','arenaS01GpiPreview'];
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage11,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const unit=(r,id)=>r.units.find(u=>u.id===id);
const heal=r=>{if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;};
// Test setup only: the lobby and shaft behind, the pilot in the chamber, the duel opened by its radio (T-05).
function duelRun(assembly=chapterKit){
  const r=launch(assembly);
  for(const u of r.units)if(apexMarks.guardIds.includes(u.id)||u.emplacement)u.hp=0;
  for(let i=0;i<60;i++)r.step(idleInput(),dt);
  for(const id of apexMarks.droneIds)r.priorDefeats.add(id);
  r.zones.add('apex-shaft');
  Object.assign(r.actor,{x:dome.x+70,z:dome.z-10,y:dome.floor+2});
  for(let i=0;i<60*40&&r.apex.duelAt==null;i++){r.step(idleInput(),dt);heal(r);}
  return r;
}

test('chapter 11 exact script, caption pages, lanes, portraits and moods',async()=>{
  const source=await readFile(new URL('../design/stage_11_level_design_spec.md',import.meta.url),'utf8');
  const authored=[...source.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===11);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,10);
  const faces=[null,'raven-regulation-drone','raven-gpi','raven-altman','raven-gpi',null,'raven-gpi','raven-gpi','raven-gpi',null];
  const lanes=['ally','hostile','hostile','hostile','hostile','ally','hostile','hostile','hostile','ally'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    // 원안 HUD: 실버핸드 우상단(아군), 아펙스 보안망·지피·샘 좌상단(적군). Apex security (P-13): the regulation drone.
    assert.equal(row.face,faces[i]);assert.equal(row.lane,lanes[i]);
    if(row.face?.startsWith('raven-'))assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
    // The take ships and its length comes from the recording (no number in code).
    assert.ok(hasTake(row.id),row.id+' take');
  }
});

test('chapter 11 opens after chapter 10 only; registry pay, P-10 bonus row, unlock flags and old-save migration',()=>{
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(11),false);
  p.clearedStages=[1,2,3,4,5,6,7,8,9,10];ui=edition.open(storage(p));
  assert.equal(ui.available(11),true);assert.equal(ui.contractState(contracts[10]),'출격 가능');
  // MERGE-S12: chapter 12 (S12-A) stays closed until chapter 11 is cleared.
  assert.equal(ui.available(12),false);
  // 원안: 기본 560,000 · 터미널 3기 +36,000 · 압도 +45,000 · 격파 수당 최대 +49,000 = 690,000.
  const run={id:'apex-proof',flags:{terminals:3,overwhelm:true},stats:{ap:15500,repairKits:3},p:{ap:15500,kits:3},bounty:49000,ammoCost:0,time:900,kills:30};
  const r=chapterReport(11,run);
  assert.deepEqual([r.base,r.terminals,r.overwhelm,r.bounty,r.gross],[560000,36000,45000,49000,690000]);
  assert.equal(chapterReport(11,{...run,id:'apex-cap',bounty:90000}).bounty,49000);
  assert.deepEqual([chapterReport(11,{...run,id:'apex-two',flags:{terminals:2,overwhelm:false}}).gross],[560000+24000+49000]);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,75,'중앙 로그 +75B');
  assert.ok(flags.every(flag=>p.unlocks[flag]));
  assert.ok(flags.every(flag=>freshProfile().unlocks[flag]===false));
  const old={...p,unlocks:{}};
  assert.ok(flags.every(flag=>loadProfile(storage(old)).unlocks[flag]));
  // MERGE-S12: chapter 12 is playable now (S12-A), so clearing chapter 11 opens its sortie.
  const after=edition.open(storage(p));
  assert.equal(after.available(12),true);assert.equal(after.contractState(contracts[11]),'출격 가능');
});

test('the S-01 teaser (원안 S랭크 01위 최상단 잠금 예고) appears after chapter 11 at the top of the ladder, never before',()=>{
  const list=(cleared,unified)=>{
    const p={...freshProfile(),clearedStages:cleared};
    if(cleared.includes(11))p.unlocks.arenaS01GpiPreview=true;
    const h=new Hangar(()=>p,()=>true,()=>true,()=>true,()=>true,{getItem(){return null;},setItem(){}});
    h.unified=unified;h.begin();h.state.screen='arena';
    return h.rows();
  };
  for(const unified of [false,true])assert.ok(!list([1,2,3,4,5,6,7,8,9,10],unified).some(r=>r.action==='teaser/gpi'));
  // Console list: the first row. Unified list: the S band (the ladder's top rank), locked, as a teaser silhouette.
  const legacy=list([1,2,3,4,5,6,7,8,9,10,11],false);
  assert.equal(legacy[0].action,'teaser/gpi');assert.equal(legacy[0].label,'S-01 · 지피');assert.equal(legacy[0].value,'4막 피날레 대연합 집결 후 개방');
  assert.ok(legacy[0].disabled);
  const rows=list([1,2,3,4,5,6,7,8,9,10,11],true),row=rows.find(r=>r.action==='teaser/gpi');
  assert.ok(row&&row.band==='S'&&row.teaser&&row.disabled);
  const ladder=rows.filter(r=>r.band!=='번외');
  assert.ok(ladder.indexOf(row)>=ladder.findLastIndex(r=>['D','C','B','A'].includes(r.band)),'above every D~A rank');
});

test('chapter 11 layout: spawns clear, turrets seated, start, the 160 m shaft (+35 -> +320 m), ledges, shells and the hatch',()=>{
  for(const wave of stage11.waves)for(const spawn of wave.units){
    if(spawn.panelOf||spawn.id===gpiId)continue;
    const spec=stage11.enemies[spawn.type],pos=center({...spawn,y:spawn.altitude,center:spec.center??2.05});
    assert.equal(stage11.blocks.filter(box=>boxEntry(pos,pos,box,spec.radius*.64)!==Infinity).length,0,spawn.id);
  }
  for(const d of stage11.emplacementDeployments)for(const u of d.units){
    assert.ok(turretSpecs[u.type],u.id);
    assert.ok(Math.abs(terrainHeight({x:u.x,z:u.z,y:u.altitude+.05,radius:.5},stage11)-u.altitude)<.31,u.id+' seated');
  }
  // 원안 3.1 · 3.2.
  assert.deepEqual([apexEnemies.guard.hp,apexEnemies.guard.stability,apexEnemies.drone.hp,apexEnemies.drone.stability,apexEnemies.gpi.hp,apexEnemies.gpi.stability,apexEnemies.gpi.retreatAP],
    [6200,1480,1400,360,26000,2950,10400]);
  assert.equal(apexMarks.guardIds.length,4);assert.equal(apexMarks.turretIds.length,6);assert.equal(terminals.length,3);
  assert.deepEqual([...new Set(stage11.emplacementDeployments.flatMap(d=>d.units.map(u=>u.type)))].sort(),['EG','EL']);
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(station(r.actor.z)-start.s)<.5&&r.actor.y<.31);
  assert.equal(r.view.yaw,0);
  // The shaft: 160 m across, from the +35 m floor to the dome floor at +320 m; its glass wall is solid from both sides.
  assert.equal(shaft.r*2,160);assert.equal(shaft.floor,35);assert.equal(dome.floor,320);assert.equal(dome.r*2,320);
  assert.ok(solidAt(r.stage,{x:shaft.x+shaft.r+1,y:200,z:shaft.z}),'glass wall');
  assert.ok(!solidAt(r.stage,{x:shaft.x+shaft.r-6,y:200,z:shaft.z}),'inside the shaft');
  assert.ok(solidAt(r.stage,{x:shaft.x,y:60,z:shaft.z-shaft.r-1}),'gate ring');
  assert.ok(!solidAt(r.stage,{x:shaft.x,y:60,z:shaft.z+shaft.r+1}),'the lobby gate is open');
  // The dome shell, the floor slab and the open hatch.
  const top=dome.floor+Math.sqrt(dome.r**2-100**2);
  assert.ok(solidAt(r.stage,{x:dome.x+100,y:top,z:dome.z},1.6),'dome shell');
  assert.ok(!solidAt(r.stage,{x:dome.x+60,y:dome.floor+20,z:dome.z}),'inside the chamber');
  assert.equal(terrainHeight({x:dome.x+80,z:dome.z,y:dome.floor+.1,radius:2},r.stage),dome.floor,'mirror floor slab');
  assert.ok(terrainHeight({x:dome.x,z:dome.z,y:dome.floor+.1,radius:2},r.stage)<dome.floor,'hatch open until the duel');
  // Every ledge carries the pilot at its drawn height; every climb in the shaft is under 50 m (one EN bar).
  const heights=[shaft.floor,...climbOrder.map(id=>[...ledges,...balconies].find(l=>l.id===id).h),dome.floor];
  for(let i=1;i<heights.length;i++)assert.ok(heights[i]-heights[i-1]<=48,heights.join(','));
  for(const l of [...ledges,...balconies])assert.equal(terrainHeight({x:l.x,z:l.z,y:l.h+.1,radius:2},r.stage),l.h,l.id);
  assert.equal(lifts.length,3);assert.equal(hatchLeaves.length,2);
  // VR: no forced camera in this chapter (the head owns the view, roll stays 0).
  for(const key of ['cameraOffset','filmCamera','cinematic','stepCinematic'])assert.equal(stage11.mission[key],undefined,key);
});

test('Gpi frame: one kit for the chapter and the arena (no human figure), traits and AI tier T4',()=>{
  for(const id of [gpiModel,dotsModel,guardModel,droneModel])assert.ok(hullDesigns[id]&&typeof hullDesigns[id].dress==='function',id);
  assert.equal(hullDesigns[gpiModel].shape,'mirror');assert.equal(apexEnemies.gpi.model,gpiModel);assert.equal(apexEnemies.dots.model,dotsModel);
  const traits=bossTraits({type:'gpi'});
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move,traits.fire],[[],[],'중거리','고기동','에너지']);
  assert.equal(bossBalance.campaign[11].gpi[0],4,'T4 (T5 stays in the arena)');
  const rows=Object.values(bossArmor);
  for(const i of [0,1,2,3])assert.ok(rows.filter(a=>a[i]>=1.10-1e-9).length/rows.length<=.40+1e-9,'attribute '+i);
});

test('dots panels: an encirclement net with a vertical gap, a converged beam, broken panels return docked',()=>{
  const r=duelRun(),u=unit(r,gpiId),s=r.apex;
  assert.ok(s.duelAt!=null&&!u.untargetable,'duel open');
  assert.equal(livePanels(r,gpiPanels).length,8);
  // Docked panels ride the binders: no lock, no damage.
  const docked=livePanels(r,gpiPanels)[0];
  assert.ok(docked.untargetable);const before=docked.hp;r.hit(docked,500,0,'player',center(docked),1,'beam');assert.equal(docked.hp,before);
  // Encircle: hold the pilot still until the lock, then compare a pilot left on the frozen point with one who climbed 5 m.
  const trial=(lift)=>{
    const q=duelRun(),g=unit(q,gpiId),ps=panelState(q,gpiPanels);
    q.apex.nextUnique=Infinity;q.apex.nextEncircle=Infinity;
    Object.assign(q.actor,{x:dome.x+20,z:dome.z+20,y:dome.floor+10});
    assert.ok(startEncircle(q,gpiPanels,g));
    let taken=0,lifted=false;const hit=q.hit.bind(q);
    q.hit=(v,d,...rest)=>{const hp=v.hp;const out=hit(v,d,...rest);if(v===q.actor&&rest[6]?.bossAttack===ps.cast)taken+=hp-v.hp;return out;};
    for(let i=0;i<60*6&&ps.mode!=='dock';i++){
      if(ps.mode==='aim'&&q.time>=ps.lockAt&&!lifted){lifted=true;if(lift)q.actor.y+=lift;}
      if(ps.mode==='aim')Object.assign(q.actor,{vx:0,vy:0,vz:0});
      const keep={x:q.actor.x,y:q.actor.y,z:q.actor.z};q.step(idleInput(),dt);Object.assign(q.actor,keep);
    }
    return {taken,casts:ps.casts};
  };
  const still=trial(0),climbed=trial(5);
  assert.ok(still.taken>=gpiPanels.encircle.damage*.9,'the net catches a pilot left in the plane '+still.taken);
  assert.equal(climbed.taken,0,'a 5 m burst up clears the net');
  assert.equal(still.casts,1);
  // A broken panel comes back docked after its respawn time, as a new unit.
  const out=duelRun(),g=unit(out,gpiId);out.apex.nextUnique=Infinity;out.apex.nextEncircle=Infinity;
  startEncircle(out,gpiPanels,g);
  for(let i=0;i<60;i++){out.step(idleInput(),dt);heal(out);}
  const victim=livePanels(out,gpiPanels).find(p=>!p.untargetable);assert.ok(victim,'deployed panels can be locked');
  out.hit(victim,victim.maxHp*3,0,'player',center(victim),1,'beam');
  for(let i=0;i<10;i++)out.step(idleInput(),dt);
  assert.equal(livePanels(out,gpiPanels).length,7);
  for(let i=0;i<60*(gpiPanels.respawn+2);i++){out.step(idleInput(),dt);heal(out);}
  assert.equal(livePanels(out,gpiPanels).length,8);
  assert.ok(livePanels(out,gpiPanels).some(p=>p.id.startsWith('apex-dots-r')));
  // Converge: a sideways dash at the lock clears the beam; then she vents (the stagger window, 원안 1.5초).
  const c=duelRun(),h=unit(c,gpiId),cs=panelState(c,gpiPanels);c.apex.nextUnique=Infinity;c.apex.nextEncircle=Infinity;
  Object.assign(c.actor,{x:h.x+40,z:h.z,y:h.y});
  assert.ok(startConverge(c,gpiPanels,h));
  let moved=false,beam=0;const chit=c.hit.bind(c);
  c.hit=(v,d,...rest)=>{const hp=v.hp;const out=chit(v,d,...rest);if(v===c.actor&&rest[6]?.bossAttack===cs.cast)beam+=hp-v.hp;return out;};
  for(let i=0;i<60*6&&cs.mode!=='dock';i++){
    if(cs.mode==='charge'&&c.time>=cs.lockAt&&!moved){moved=true;c.actor.z+=12;}
    const keep={x:c.actor.x,y:c.actor.y,z:c.actor.z};c.step(idleInput(),dt);Object.assign(c.actor,keep);
    if(cs.ventUntil>c.time)break;
  }
  assert.ok(moved&&cs.converges===1,'the beam fired');
  assert.equal(beam,0,'a sideways dash clears the converged beam');
  assert.ok(h.apexVentUntil>c.time&&h.bossOpeningUntil>c.time,'she vents after the beam');
});

test('the 40% retreat line stops the duel without a kill, and P-10 judges the crossing hit against the 30% line',()=>{
  // The registry length scales only the AP above the retreat line; the 40% and 30% lines stay 원안 AP (10,400 and 7,800).
  const make=()=>{const r=duelRun(),u=unit(r,gpiId);r.apex.nextUnique=Infinity;return {r,u};};
  const {r,u}=make();
  assert.equal(u.maxHp,gpiRules.retreat+Math.round((26000-gpiRules.retreat)*bossBalance.campaign[11].gpi[1]));
  // Phase 2 at 원안 AP 65% of the band (T-07), phase 3 at 52.5%.
  u.hp=Math.round(gpiRules.retreat+(u.maxHp-gpiRules.retreat)*bandAt(.65))+5;
  r.hit(u,50,0,'player',center(u),1,'beam');r.step(idleInput(),dt);
  assert.equal(u.bossPhase,2);
  // A hit that crosses the line by less than 2,600: AP stops at 10,400, the duel ends, no overwhelm.
  u.hp=gpiRules.retreat+400;u.stagger=0;
  r.hit(u,1500,0,'player',center(u),1,'beam');
  assert.equal(u.hp,gpiRules.retreat);assert.equal(r.apex.stopCause,'ap');assert.equal(r.apex.overwhelm,false);
  assert.ok(u.untargetable&&r.zones.has('apex-stop')&&!r.zones.has('apex-overwhelm'));
  for(let i=0;i<60;i++)r.step(idleInput(),dt);
  assert.equal(u.hp,gpiRules.retreat,'no further damage once she lowers her weapons');
  // A single hit that would have taken her below 30% (7,800): the overwhelm bonus.
  const big=make();
  big.u.hp=gpiRules.retreat+200;big.u.stagger=0;
  big.r.hit(big.u,4000,0,'player',center(big.u),1,'beam');
  assert.equal(big.u.hp,gpiRules.retreat);assert.equal(big.r.apex.overwhelm,true);
  assert.ok(big.r.apex.crossing.wouldBe<gpiRules.overwhelm&&big.r.zones.has('apex-overwhelm'));
  // 원안 '압도적 2페이즈 공세를 끝까지 버텨내면': surviving the forced conclusion ends the duel too (no overwhelm).
  const end=make();
  end.u.hp=Math.round(gpiRules.retreat+(end.u.maxHp-gpiRules.retreat)*.3);
  end.r.hit(end.u,10,0,'player',center(end.u),1,'beam');end.r.step(idleInput(),dt);
  panelState(end.r,gpiPanels).converges=gpiRules.endure;
  for(let i=0;i<60*8&&end.r.apex.stopAt==null;i++){end.r.step(idleInput(),dt);heal(end.r);}
  assert.equal(end.r.apex.stopCause,'endure');assert.equal(end.r.apex.overwhelm,false);
  // T-08, T-09 (chained), then she leaves through the oculus and T-10 closes the chapter.
  for(let i=0;i<60*150&&r.status==='active';i++){r.step(idleInput(),dt);heal(r);}
  assert.equal(r.status,'won');assert.ok(r.zones.has('apex-clear'));assert.ok(unit(r,gpiId).departed);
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
      if(type.startsWith('apex')||type.startsWith('panel')||type.startsWith('gpi')||['zone','end','destroy','bossPhase','bossIntro','checkpoint','checkpointResume'].includes(type))
        events.push({type,id:data.id,kind:data.kind,cause:data.cause,phase:data.phase,time:run.time,voice:run.comms.time,attempt:retries});
      if(type==='destroy'&&data.id!==run.actor.id)kills.push({id:data.id,time:run.time,attempt:retries});
      emit(type,data);
    };
  };
  watch(r);
  let peak=0,bossPeak=0;
  for(let n=0;n<60*1500;n++){
    if(r.status==='lost'&&retries<3){
      const saved=checkpointRecord(r);retries++;
      r=launch(assembly,saved);watch(r);continue;
    }
    if(r.status!=='active')break;
    const before=r.time;
    r.step(apexPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      const u=unit(r,gpiId);
      if(u&&u.hp>0&&!u.departing){const v=u.travelVelocity;bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));if(u.invulnerableUntil>r.time)invulnerable.push(r.time);}
    }
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  // Gaps between consecutive calls of one attempt (a checkpoint restart begins a new radio clock).
  let minGap=Infinity;for(let i=1;i<starts.length&&i<=ends.length;i++)if(starts[i].attempt===ends[i-1].attempt)minGap=Math.min(minGap,starts[i].time-ends[i-1].time);
  // Each line is measured against its event in the attempt that played it last.
  const first=(attempt,type,id,extra=()=>true)=>events.find(e=>e.type===type&&(id==null||e.id===id)&&e.attempt===attempt&&extra(e));
  const moments=[
    ['T-02','샤프트 진입 · 상승 개시',['zone','apex-shaft']],
    ['T-03','천구실 도착 · 지피 등장',['zone','apex-dome']],
    ['T-04','T-03 연쇄',null],
    ['T-05','T-04 연쇄 · 결투 개시',['zone','apex-dome']],
    ['T-06','첫 판넬 구형 포위',['panelDeploy',gpiId,e=>e.kind==='encircle']],
    ['T-07','2페이즈 · 강제 결론',['bossPhase',gpiId,e=>e.phase===2]],
    ['T-08','AP 40% · 전투 중단',['apexStop',gpiId]],
    ['T-09','T-08 연쇄 · 로그 양도',null],
    ['T-10','지피 퇴각',['gpiRetreat',gpiId]],
  ].map(([line,event,find])=>{
    const call=[...starts].reverse().find(s=>s.id==='s11-t'+line.slice(2));
    const e=find&&call?first(call.attempt,...find):null;
    // A chained line measures from its parent in the same attempt (a supply resume opens the duel with T-05 alone).
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf&&s.attempt===call.attempt);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:parent?call.chainOf:null,delta:from!=null&&call?call.time-from:null};
  }).filter(m=>m.start!=null||!['T-03','T-04'].includes(m.line));
  const t01=starts.find(s=>s.id==='s11-t01');
  const s=r.apex;
  const report={mode,status:r.status,retries,time:r.time,peak,bossPeak,minGap,moments,t01:t01?.stageTime,kills:kills.length,
    duel:s?{at:s.duelAt,phase2:s.phase2At,phase3:s.phase3At,stop:s.stopAt,cause:s.stopCause,overwhelm:s.overwhelm,crossing:s.crossing,
      casts:r.panelSystems?.[gpiId]?.casts,converges:r.panelSystems?.[gpiId]?.converges}:null,
    terminals:terminals.filter(q=>r.zones.has(q.id)).length,ledger:r.ledger,events};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage11'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const c=[...starts].reverse().find(x=>x.id===k);if(c)lastStarts.push(c);}
  const played=lastStarts.map(e=>e.id);
  assert.deepEqual(played.filter(k=>!['s11-t03','s11-t04'].includes(k)),keys.filter(k=>!['s11-t03','s11-t04'].includes(k)));
  assert.ok(played.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const c=starts.find(x=>x.id===e.id&&x.attempt===e.attempt);return !c||e.time+1e-8>=c.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=43.4+1e-6,peak);assert.ok(bossPeak<=43.4+1e-6,bossPeak);
  for(const m of report.moments)
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.equal(invulnerable.length,0);
  // Pay: base + terminals + overwhelm + capped bounty (one ledger, settled once).
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&Number.isFinite(l.net)&&l.bounty<=49000,JSON.stringify(l));
  assert.equal(l.gross,560000+l.terminals+l.overwhelm+l.bounty);
  if(mode==='factory')assert.equal(report.terminals,3,'the factory route hacks all three terminals');
  const p=freshProfile();p.clearedStages=[1,2,3,4,5,6,7,8,9,10];const before=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-before,l.net);
  return report;
}
test('chapter 11 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('factory'));
test('chapter 11 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 11 short booster route ties the action to every call',()=>sortie('shortest'));

test('checkpoint resume at the Gpi supply refills, rebuilds the duel whole and opens it again with T-05',()=>{
  const r=launch(chapterKit);
  for(const u of r.units)if(apexMarks.guardIds.includes(u.id)||u.emplacement)u.hp=0;
  for(let i=0;i<60;i++)r.step(idleInput(),dt);
  r.zones.add('apex-shaft');r.waves.add('apex-b');
  const port=stage11.services.find(s=>s.id==='apex-gpi-service');assert.ok(port);
  Object.assign(r.actor,{x:port.x,z:port.z,y:port.height});r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let saved=null;
  for(let i=0;i<60*3&&!saved;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='apex-gpi-supply')saved=checkpointRecord(r);}
  assert.ok(saved,'supply anchor captured');
  saved.ledger.defeated.push('apex-dots-3');saved.ledger.zones.push('apex-dome');
  const again=launch(chapterKit,saved);
  assert.equal(again.actor.hp,again.actor.maxHp);assert.equal(again.actor.en,again.actor.maxEn);
  assert.equal(again.actor.repair,again.frame.repairKits);
  assert.equal(again.view.yaw,0,'resume faces the route (no head-yaw re-centering)');
  assert.ok(!again.zones.has('apex-dome')&&!again.priorDefeats.has('apex-dots-3'),'the duel starts whole');
  assert.ok(again.zones.has('apex-a-clear')&&!again.stage.blocks.some(b=>b.id==='apex-gate-shutter'),'the lobby stays behind');
  const heard=[];const emit=again.emit.bind(again);again.emit=(type,data={})=>{if(type==='radio')heard.push(data.key);emit(type,data);};
  Object.assign(again.actor,{x:dome.x+70,z:dome.z-10,y:dome.floor+2});
  for(let i=0;i<60*14&&again.apex.duelAt==null;i++){again.step(idleInput(),dt);heal(again);}
  assert.ok(again.apex.duelAt!=null,'the duel reopens after a resume');
  assert.ok(heard.includes('s11-t05')&&!heard.includes('s11-t03'),'a resume skips the arrival lines');
  assert.equal(livePanels(again,gpiPanels).length,8);
  assert.ok(stage11.checkpoints.every(p=>!p.yaw));
});
