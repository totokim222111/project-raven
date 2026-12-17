import test from 'node:test';
import assert from 'node:assert/strict';
import {launch} from './stage01-fixture.mjs';
import {TrialFlight} from '../dist/src/render/xr-trial.mjs';

test('chapter-one diagnostic makes a locked AB flyby, turns, fires and returns to its starting track in 20 s',()=>{
  const run=launch(),demo=new TrialFlight(run),start={...run.actor};
  let closest=Infinity,turn=false;
  for(let i=0;i<1200;i++){
    demo.step(1/60);
    if(run.hard)closest=Math.min(closest,run.targetDistance);
    if(run.actor.travelVelocity.z>run.frame.assaultSpeed*.95)turn=true;
  }
  assert.ok(closest<5&&turn);
  assert.equal(run.actor.speedMps,run.frame.assaultSpeed);
  assert.ok(run.shots[0]>1&&run.shots[1]>0);
  assert.ok(Math.hypot(run.actor.x-start.x,run.actor.z-start.z)<.001);
  assert.equal(run.status,'active');
});
