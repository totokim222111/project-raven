// ONB-2: chapter 1 opening tutorial. It observes only, steps finish from results, and the
// skip / re-enable / save rules hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import edition from '../dist/src/campaign-edition.mjs';
import {center} from '../dist/src/engine/space.mjs';
import {ContractSortie,outfit,salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {freshProfile,saveKey,tutorialCore} from '../dist/src/raven/profile.mjs';
import {coachFor,coachLine,tutorialNotes} from '../dist/src/raven/tutorial.mjs';
import {defaultBindings,assignBinding} from '../dist/src/engine/bindings.mjs';
import {flightPilot,regainSight,warningJuke} from '../engine/tools/flight-pilot.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {returnInput,runGates,finish} from './stage01-fixture.mjs';
import * as S from './tutorial-student.mjs';

const [stage]=edition.stages;
const bindings=defaultBindings(true);
const memory=(saved=null)=>{
  const cells=new Map(saved?[[saveKey,JSON.stringify(saved)]]:[]);
  return {cells,db:{getItem:k=>cells.get(k)??null,setItem:(k,v)=>cells.set(k,v),removeItem:k=>cells.delete(k)}};
};
const tutorialRun=()=>new ContractSortie(stage,outfit(freshProfile()),null,{tutorial:true});

test('the tutorial never blocks chapter 1: the three starter weapons still clear it with tutorial on',()=>{
  const r=tutorialRun(),pilot={},sectors=new Set(),phases=new Set();
  let golemStaggered=false,coreAfterCard2=0;
  assert.ok(r.tutorial?.active);
  for(let n=0;n<60*480&&r.status==='active';n++){
    if(r.combatComplete){r.step(returnInput(),1/60);continue;}
    const input=flightPilot(r,'fast',pilot);
    // WEAPON-CLASS: the salvo charge takes the locks, so the pilot no longer waits for the FCS missile lock.
    if(!r.fireControl.engaged&&r.fireControl.phase!=='ready')input.fire[0]=false;
    if(r.task?.trigger)input.scan=true;
    const target=r.target,a=r.actor,card=r.sector?.task;
    if(card===stage.waves[0].task&&!r.completedTasks.has(r.sector.id)&&Math.abs(a.x)>19&&r.sector.targets.every(id=>r.units.some(u=>u.id===id&&u.hp<=0))){
      const steer=Math.atan2(-a.x,Math.max(0,a.z-card.z)*.12)-r.view.yaw;
      input.x=Math.sin(steer);input.z=Math.cos(steer);
      input.fly=a.y+a.vy*.32<52&&a.en>a.maxEn*.18&&!(a.grounded&&a.flyHeld);
    }
    if(target?.id==='shrimp'&&!golemStaggered){
      const range=Math.hypot(a.x-target.x,a.z-target.z),height=a.y-target.y;
      input.fly=height+a.vy*.28<17&&a.en>a.maxEn*.12&&!(a.grounded&&a.flyHeld);
      input.x=(pilot.side??1)*.33;input.z=range>22?1:range<14?-.53:.10;
      input.fire[1]=range<r.frame.weapons[1].engageRange&&Math.abs(height)<20&&a.en>220;
    }
    // COLLIDE-3: the drawn outer-gate warehouse and tower stand in the golem arena: keep the boss in sight and
    // answer its warning lamp with a quick-boost juke (stick and QB only).
    if(r.boss?.id==='shrimp'){regainSight(r,input,pilot);warningJuke(r,input,pilot);}
    r.step(salvoTrigger(r,input),1/60);if(r.sector)sectors.add(r.sector.id);
    for(const e of r.drain()){
      if(e.type==='bossPhase')phases.add(e.phase);
      if(e.type==='stagger'&&e.id==='shrimp')golemStaggered=true;
    }
    const line=coachFor(r,'key',bindings);
    if(r.completedTasks.has(stage.waves[1].id)&&line&&tutorialCore.includes(line.id)&&!line.flash)coreAfterCard2++;
  }
  assert.equal(r.status,'won');assert.deepEqual([...sectors],stage.waves.map(w=>w.id));assert.ok(phases.has(2));assert.ok(golemStaggered);
  assert.ok(r.shots[0]>0&&r.shots[1]>0&&r.shots[2]>0);
  assert.equal(coreAfterCard2,0,'no opening step after card #2');
  // The drill wrecks are props only: no wave, objective or bounty points at them.
  assert.equal(stage.waves.some(w=>(w.targets??[]).some(id=>id.startsWith('drill-'))),false);
  assert.deepEqual(stage.tutorial.targets,['drill-coolant','drill-cassette','drill-switchbox']);
});

test('each step completes from its result, in order, and a press alone never counts',()=>{
  const r=tutorialRun(),log=[],step=S.stepper(r,log),t=r.tutorial;
  S.waitStart(r,step);
  assert.equal(t.current().id,'look-move');assert.ok(r.time>=t.startAt&&!r.comms.narrator);
  // EN 0: the quick boost input pays nothing, so the step does not move.
  r.actor.en=0;r.actor.enDepleted=true;step({qb:true,x:1});step({},2);assert.equal(t.state.qb,0);
  r.actor.en=r.actor.maxEn;r.actor.enDepleted=false;
  S.lookMove(r,step);assert.deepEqual(t.completed,['look-move']);
  S.jumpQb(r,step);assert.deepEqual(t.completed,['look-move','jump-qb']);
  S.drill(r,step);assert.equal(t.completed.at(-1),'fire-static');
  assert.ok(t.state.hits[0]>=5&&t.state.hits[1]>=1&&t.state.hits[2]>=1);
  S.softLock(r,step);assert.equal(t.completed.at(-1),'soft-lock');
  // The locked guard dies; the next one found by steering is not a switch. A flick is.
  const killed={};S.hardLock(r,step,{killCurrent:killed});
  assert.ok(killed.reacquired);assert.equal(killed.switches,0);
  assert.equal(t.completed.at(-1),'hard-lock');assert.ok(t.state.switches>=1);
  S.clearGuardsAndScan(r,step);assert.equal(t.completed.at(-1),'card-scan');
  S.assault(r,step);assert.equal(t.completed.at(-1),'assault');
  assert.deepEqual(t.completed,tutorialCore);
  // The player saw each line before its check, and every line is a short UI sentence.
  const shown=new Set(log.filter(l=>l.id&&!l.text.startsWith('✓')).map(l=>l.id));
  for(const id of tutorialCore)assert.ok(shown.has(id),id);
  assert.ok(log.every(l=>l.text.length<=44),log.map(l=>l.text).join('\n'));
  // The check names the step it confirms (ONB-2b).
  assert.ok(log.some(l=>l.text==='✓ 하드 록온'));assert.ok(log.every(l=>l.text!=='✓ 완료'));
});

test('hard lock waits for two live targets and comes back at card #2',()=>{
  const r=tutorialRun(),step=S.stepper(r),t=r.tutorial;
  S.waitStart(r,step);S.lookMove(r,step);S.jumpQb(r,step);S.drill(r,step);S.softLock(r,step);
  for(const u of S.guards(r).slice(1))r.hit(u,1e7,100,'player',center(u),1,'beam',{...center(u),y:u.y+110});
  step({},10);
  assert.equal(t.hostilesNear().length,1);
  assert.ok(t.pending('hard-lock'));assert.equal(t.current(),null);
  S.clearGuardsAndScan(r,step);
  assert.ok(t.pending('hard-lock'),'deferred, not closed');
  const site=stage.waves[1].site;
  for(let k=0;k<600&&t.current()?.id!=='hard-lock';k++){S.stand(r,site.x,site.z+40,site.height??0);step();}
  assert.equal(t.current()?.id,'hard-lock');assert.ok(t.hostilesNear().length>=2);
});

test('one-off notes join the repair prompt and the first boss warning, then close',()=>{
  const r=tutorialRun(),step=S.stepper(r),t=r.tutorial;
  S.waitStart(r,step);
  r.actor.hp=r.actor.maxHp*.3;step({},2);
  assert.ok(r.repairPrompt);const repair=t.current();
  assert.deepEqual([repair.id,repair.companion],['repair',true]);
  assert.equal(coachLine(repair,'key',bindings,r).text,'남은 리페어 '+r.actor.repair);
  step({repair:true});step({},2);assert.ok(t.completed.includes('repair'));assert.notEqual(t.current()?.id,'repair');
  r.emit('warning',{id:'x',kind:'laser',windup:.6,arsenal:true});
  assert.equal(t.current().id,'telegraph');
  assert.match(coachLine(t.current(),'pad',bindings,r).text,/^발광 예고 — \S+ 퀵 부스트로 옆으로$/);
  step({qb:true,x:1});step({},120);assert.ok(t.completed.includes('telegraph'));assert.equal(t.warning,null);
  // A signature move (no arsenal flag) never raises the note again.
  r.emit('warning',{id:'y',kind:'laser',windup:.6});assert.equal(t.warning,null);
});

test('device lines follow the live bindings and light the matching control',()=>{
  const r=tutorialRun();
  const b=defaultBindings(true);assignBinding(b,'key','lock',0,'KeyV');
  assert.equal(coachLine({id:'hard-lock'},'key',b,r).text,'V·MMB — 하드 록온 켜기 · 끄기');
  assert.match(coachLine({id:'hard-lock'},'pad',b,r).text,/ — 하드 록온 켜기 · 끄기$/);
  assert.deepEqual(coachLine({id:'hard-lock'},'touch',b,r).act,['lock']);
  assert.equal(coachLine({id:'hard-lock'},'touch',b,r).icon,null);
  const xr=coachLine({id:'assault'},'xr',b,r);
  assert.equal(xr.text,'L3 — 어설트 부스트 · 왼쪽 스틱 뒤로 또는 B — 해제');assert.deepEqual(xr.hand,{hand:'left',control:'stick',click:true});
  assert.equal(coachLine({id:'jump-qb',sub:1},'xr',b,r).hand.control,'B');
  const glass=coachLine({id:'look-move'},'touch',b,r);
  assert.deepEqual(glass.stick,['move','aim']);
  assert.match(glass.text,/왼쪽 밀기.*오른쪽 밀기/);
  assert.doesNotMatch(coachLine({id:'hard-lock',sub:1},'touch',b,r).text,/오른쪽 스틱/);
  for(const device of ['key','pad','touch','xr'])for(const id of [...tutorialCore,...tutorialNotes])
    assert.ok(coachLine({id},device,b,r)?.text,device+' '+id);
});

test('skip, re-enable, checkpoint resume and the first sortie never writing a save',()=>{
  // First sortie of a new player: the tutorial is on; turning it off does not create a save.
  const fresh=memory();
  let api=edition.open(fresh.db,true,()=>{});
  const first=api.sortie(stage);assert.ok(first.tutorial?.active);assert.ok(api.tutorialActive(first));
  assert.ok(api.tutorialOff(first));assert.equal(first.tutorial.active,false);assert.equal(coachFor(first,'key',bindings),null);
  assert.equal(api.tutorialActive(first),false);
  assert.equal(fresh.cells.has(saveKey),false,'no save written by the first sortie');
  assert.equal(api.sortie(stage).tutorial,undefined,'off for the rest of the session');
  const later=api.sortie(stage);runGates(later);finish(later);
  assert.ok(api.settle({campaign:{records:{}},paidRuns:[]},later));
  assert.equal(JSON.parse(fresh.cells.get(saveKey)).tutorial.mode,'off','the first save writes the off choice');
  // A saved player who cleared chapter 1 has seen it; 항상 brings it back, 끄기 is saved.
  const veteran=memory({...freshProfile(),clearedStages:[1],contracts:{1:{clears:1}}});
  api=edition.open(veteran.db,true,()=>{});
  assert.equal(api.sortie(stage).tutorial,undefined,'cleared chapter 1 counts as seen');
  assert.ok(api.setTutorialMode('always'));assert.equal(JSON.parse(veteran.cells.get(saveKey)).tutorial.mode,'always');
  const again=api.sortie(stage);assert.ok(again.tutorial?.active);assert.equal(again.tutorial.mode,'always');
  assert.ok(api.tutorialOff(again));assert.equal(JSON.parse(veteran.cells.get(saveKey)).tutorial.mode,'off');
  assert.equal(api.sortie(stage).tutorial,undefined);
  // Never on a checkpoint resume.
  api.setTutorialMode('always');
  const run=runGates(api.sortie(stage));
  assert.ok(run.checkpointId);assert.equal(api.sortie(stage,checkpointRecord(run)).tutorial,undefined);
  // Steps seen in a lost sortie are skipped on the same-session retry and saved with the next win.
  const player=memory({...freshProfile(),credits:10});
  api=edition.open(player.db,true,()=>{});
  const lost=api.sortie(stage),step=S.stepper(lost);S.waitStart(lost,step);S.lookMove(lost,step);
  assert.deepEqual(lost.tutorial.completed,['look-move']);
  assert.deepEqual(JSON.parse(player.cells.get(saveKey)).tutorial.seen,[],'nothing saved mid-sortie');
  const won=api.sortie(stage);assert.ok(won.tutorial.skip.has('look-move'));assert.ok(!won.tutorial.pending('look-move'));
  runGates(won);finish(won);
  assert.ok(api.settle({campaign:{records:{}},paidRuns:[]},won));
  const saved=JSON.parse(player.cells.get(saveKey));
  assert.ok(saved.tutorial.seen.includes('look-move'));assert.equal(saved.tutorial.mode,'auto');
});

test('the hangar settings list carries 조작 튜토리얼 ‹처음 한 번 / 항상 / 끄기›',()=>{
  const cells=memory({...freshProfile(),clearedStages:[1]});
  const api=edition.open(cells.db,false,()=>{});
  const env={xr:false,now:()=>0,reduced:()=>true,busy:()=>false,cue(){},draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
  api.hangar.unified=true;api.hangar.begin();
  api.hangar.submit({action:'section/settings'},env);
  assert.equal(api.hangar.state.screen,'preferences');
  const row=api.hangar.rows().find(r=>r.action==='setting/tutorialMode');
  assert.ok(row);assert.equal(row.label,'조작 튜토리얼');assert.equal(row.value,'처음 한 번');
  assert.deepEqual(row.option.labels,['처음 한 번','항상','끄기']);
  api.hangar.submit({action:'set-option/tutorialMode/1'},env);
  assert.equal(JSON.parse(cells.cells.get(saveKey)).tutorial.mode,'always');
  assert.equal(api.hangar.rows().find(r=>r.action==='setting/tutorialMode').value,'항상');
  api.hangar.submit({action:'set-option/tutorialMode/2'},env);
  assert.equal(JSON.parse(cells.cells.get(saveKey)).tutorial.mode,'off');
});
