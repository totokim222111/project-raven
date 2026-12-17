import test from 'node:test';
import assert from 'node:assert/strict';
import {campaignDecisions,completeEnding,decisionOpen,freshProfile,loadProfile,recordDecision,resolveEndingRoute,saveKey,trueEndingEligible} from '../src/profile.mjs';

test('3-Loop Branching | Loop 1-2 unlock Frontier and Sovereign endings; Loop 3 True AGI ending requires both + Doseon trace chain',()=>{
  const p=freshProfile();
  assert.equal(p.loopCount,1);
  assert.equal(decisionOpen(p,'act2-frontier'),true);
  assert.equal(decisionOpen(p,'act2-sovereign'),true);
  // 3rd-loop Doseon investigation branches stay locked in Loop 1
  assert.equal(decisionOpen(p,'act3-doseon-trace'),false);
  assert.equal(decisionOpen(p,'act4-doseon-scan'),false);
  assert.equal(trueEndingEligible(p),false);
  assert.equal(completeEnding(p,'true-agi'),false);

  // Loop 1: Choose Frontier decisions (defense/escort/assault) -> Frontier Ending
  assert.equal(recordDecision(p,'act2-frontier'),true);
  assert.equal(recordDecision(p,'act3-frontier'),true);
  assert.equal(recordDecision(p,'act4-frontier'),true);
  assert.equal(resolveEndingRoute(p),'frontier');
  assert.equal(completeEnding(p,'frontier'),true);
  assert.deepEqual(p.endingsUnlocked,['frontier']);
  assert.equal(p.loopCount,2);
  // Still cannot open True AGI ending until Sovereign ending is also cleared in Loop 2
  assert.equal(decisionOpen(p,'act3-doseon-trace'),false);

  // Loop 2: Choose Sovereign decisions (salvage/recon/pursuit) -> Sovereign Ending -> Loop 3 unlocks
  assert.equal(recordDecision(p,'act2-sovereign'),true);
  assert.equal(recordDecision(p,'act3-sovereign'),true);
  assert.equal(recordDecision(p,'act4-sovereign'),true);
  assert.equal(resolveEndingRoute(p),'sovereign');
  assert.equal(completeEnding(p,'sovereign'),true);
  assert.deepEqual(p.endingsUnlocked,['frontier','sovereign']);
  assert.equal(p.loopCount,3);

  // Loop 3: Act 3 Doseon stealth trace opens, Act 4 Doseon tower scan requires Act 3 trace first!
  assert.equal(decisionOpen(p,'act3-doseon-trace'),true);
  assert.equal(decisionOpen(p,'act4-doseon-scan'),false);
  assert.equal(recordDecision(p,'act3-doseon-trace'),true);
  assert.equal(decisionOpen(p,'act4-doseon-scan'),true);
  assert.equal(recordDecision(p,'act4-doseon-scan'),true);
  assert.equal(trueEndingEligible(p),true);
  assert.equal(resolveEndingRoute(p),'true-agi');
  assert.equal(completeEnding(p,'true-agi'),true);
  assert.deepEqual(p.endingsUnlocked,['frontier','sovereign','true-agi']);

  // Verify persistence across save/load
  const raw=JSON.stringify(p);
  const loaded=loadProfile({getItem:k=>k===saveKey?raw:null});
  assert.equal(loaded.loopCount,3);
  assert.deepEqual(loaded.endingsUnlocked,['frontier','sovereign','true-agi']);
  // Verify diverse AC6 mission archetypes exist across decisions
  const types=new Set(campaignDecisions.map(d=>d.missionType));
  for(const t of ['defense','salvage','recon','escort','pursuit'])assert.ok(types.has(t),t);
});
