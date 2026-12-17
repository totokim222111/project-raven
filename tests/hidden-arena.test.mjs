import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaRoster,hiddenArenaRoster} from '../dist/src/raven/script.mjs';
import {arenaAvailable,arenaWon,freshProfile,hiddenArenaUnlocked,isHiddenArenaRank,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {hiddenArena} from '../dist/src/raven/hidden-arena.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {Hangar} from '../dist/src/raven/hangar.mjs';

test('Hidden Arena | defines all 7 apex challengers and unlocks only after clearing all standard arena matches',()=>{
  const ranks=hiddenArenaRoster.map(e=>e.rank);
  assert.deepEqual(ranks,['H-01','H-02','H-03','H-04','H-05','H-06','H-07']);
  const names=hiddenArenaRoster.map(e=>e.name);
  assert.deepEqual(names,['네온 제미니','카본 제미니','페이블 클로드','미토스 클로드','6.2 아스트라 GPT','제파','6.3 아스트라 GPT']);
  for(const r of ranks)assert.equal(isHiddenArenaRank(r),true);
  assert.equal(isHiddenArenaRank(18),false);

  const former=hiddenArenaRoster.find(e=>e.rank==='H-05');
  for(const rank of ['H-01','H-02','H-03','H-04','H-07']){
    const rival=hiddenArenaRoster.find(e=>e.rank===rank);
    assert.ok(former.ap<rival.ap&&former.acs<rival.acs);
  }
  // 6.3 Astra GPT scales substantially (~1.8x feel) above Neon Gemini and Mythos Claude.
  const neon=hiddenArenaRoster.find(e=>e.rank==='H-01');
  const mythos=hiddenArenaRoster.find(e=>e.rank==='H-04');
  const astra63=hiddenArenaRoster.find(e=>e.rank==='H-07');
  assert.ok(astra63.ap>=Math.round((neon.ap+mythos.ap)*0.5*1.75),'6.3 Astra AP should be ~1.8x Neon/Mythos average');
  assert.ok(astra63.acs>=Math.round((neon.acs+mythos.acs)*0.5*1.65),'6.3 Astra ACS should be ~1.7x+ Neon/Mythos average');

  const p=freshProfile();
  assert.equal(hiddenArenaUnlocked(p),false);
  assert.equal(arenaAvailable(p,'H-01'),false);
  assert.equal(arenaAvailable(p,'H-07'),false);

  // Clear all standard open arena ranks in Archive mode (18..3 + 05-EX + 07-EX).
  for(const e of arenaRoster){
    if(typeof e.rank==='string')p.arenaExCleared.push(e.rank);
    else p.arenaCleared.push(e.rank);
  }
  assert.equal(hiddenArenaUnlocked(p),true);
  for(const r of ranks)assert.equal(arenaAvailable(p,r),true);

  // Settling a Hidden Arena win persists in arenaExCleared, awards CR & B, and sets flag.
  const creditsBefore=p.credits,bBefore=p.b;
  assert.equal(settle(p,{id:'win-h07',arenaRank:'H-07',net:astra63.credits,time:95,kills:1}),true);
  assert.equal(arenaWon(p,'H-07'),true);
  assert.equal(p.credits,creditsBefore+astra63.credits);
  assert.equal(p.b,bBefore+astra63.b);
  assert.equal(p.unlocks.hiddenAstra63Gpt,true);

  // Persists across loadProfile round-trip.
  const raw=JSON.stringify(p);
  const loaded=loadProfile({getItem:k=>k===saveKey?raw:null});
  assert.equal(arenaWon(loaded,'H-07'),true);
  assert.equal(loaded.unlocks.hiddenAstra63Gpt,true);
});

test('Hidden Arena | Hangar shows locked teaser before clear and all 7 playable rows under 히든 band once unlocked',()=>{
  const p=freshProfile();
  p.unlocks.arenaD=true;
  p.clearedStages.push(20);
  const h=new Hangar(()=>p,()=>true,()=>true,()=>{},()=>{},null);
  h.unified=true;
  const lockedRows=h.rows({screen:'arena'});
  const teaser=lockedRows.find(r=>r.action==='teaser/hidden');
  assert.ok(teaser,'locked hidden arena teaser should appear once arenaD is open');
  assert.equal(teaser.band,'히든');
  assert.equal(teaser.teaser,true);

  for(const e of arenaRoster){
    if(typeof e.rank==='string')p.arenaExCleared.push(e.rank);
    else p.arenaCleared.push(e.rank);
  }
  const openRows=h.rows({screen:'arena'}).filter(r=>r.band==='히든');
  assert.equal(openRows.length,7);
  assert.deepEqual(openRows.map(r=>r.action),hiddenArenaRoster.map(e=>'duel/'+e.rank));
  assert.ok(openRows.every(r=>!r.disabled&&!r.teaser));
});

test('Hidden Arena | every challenger builds a valid playable duel stage and runs combat ticks cleanly',()=>{
  const frame=outfit(freshProfile());
  for(const entry of hiddenArenaRoster){
    const stage=hiddenArena(entry,entry.credits,false);
    assert.equal(stage.arenaRank,entry.rank);
    assert.equal(stage.arena.grade,'H');
    assert.equal(stage.enemies[entry.id].hp,entry.ap);
    const run=new ContractSortie(stage,frame);
    for(let i=0;i<240;i++)run.step(idleInput(),1/60);
    const boss=run.units.find(u=>u.id==='hidden-'+entry.id);
    assert.ok(boss&&Number.isFinite(boss.x)&&Number.isFinite(boss.y)&&Number.isFinite(boss.z),entry.rank);
    // Trigger Phase 2 barrier cleanly on damage
    const before=boss.hp;
    boss.hp=Math.floor(boss.maxHp*0.45);
    stage.mission.afterHit(run,boss,before);
    if(entry.rank==='H-05')assert.equal(boss.barrier,2900);
    assert.ok(boss.barrier>0,entry.rank+' should deploy its signature barrier in Phase 2');
    assert.ok(stage.mission.hudAlert(run)?.text?.includes('파쇄'),entry.rank+' HUD alert should guide shield break');
  }
});
