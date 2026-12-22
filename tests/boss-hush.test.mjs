import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {missionScore}=await import('../dist/src/engine/mission-score.mjs');
const {hushSeconds,lineSeconds,headline}=await import('../dist/src/raven/boss-hush.mjs');
const frame=outfit(freshProfile());
const cue=r=>r.introMusic??missionScore(r);
// The wave of the first headline boss in a chapter, on an otherwise empty field.
const waveOf=(n,id)=>stages[n-1].waves.find(w=>w.units.some(u=>u.id===id));
function meet(n,id,{retry=false,xr=false}={}){
  const r=new ContractSortie(stages[n-1],frame),keys={...idleInput(),...(xr?{xrInput:true}:{})};
  r.stage.mission.beginReel(r,null,retry);
  r.step({...keys,skipCinematic:true},1/60);
  r.comms.active&&r.comms.release();r.comms.queue.length=0;
  for(const u of r.units)if(u.faction==='enemy')u.departed=true;
  r.drain();
  const go=(t,more={})=>{for(let i=0;i<Math.round(t*60);i++){r.actor.hp=r.actor.maxHp;r.step({...keys,...more},1/60);}};
  if(!r.units.some(u=>u.id===id))r.spawnFlight(waveOf(n,id));
  return {r,go,boss:r.units.find(u=>u.id===id)};
}

test('A headline boss enters on silence, then theme, reveal and light land on one beat, then the line',()=>{
  const {r,go,boss}=meet(3,'muse'),m=r.stage.mission;
  assert.ok(headline(boss));
  assert.equal(r.cinematic.kind,'arrival');
  r.radio('s03-f');
  go(.1);
  assert.equal(cue(r),'silent');
  assert.ok(m.deckLevel(r)<.2);
  assert.equal(m.entranceShade(r).amount,1);
  assert.ok(!r.comms.active);
  assert.ok(!r.drain().some(e=>e.type==='bossIntro'));
  go(hushSeconds-.1+.034);
  assert.equal(cue(r),'boss');assert.equal(r.scoreTrack('boss'),'boss-ace-b');
  assert.equal(m.deckLevel(r),1);
  const hits=r.drain().filter(e=>e.type==='bossIntro');
  assert.equal(hits.length,1);assert.equal(hits[0].id,'muse');
  go(.2);
  assert.equal(m.entranceShade(r),null);
  assert.ok(!r.comms.active,'the theme has the air first');
  go(lineSeconds-hushSeconds-.15);
  assert.ok(r.comms.active);
});

test('Skipping the cut brings the theme in at once',()=>{
  const {r,go}=meet(3,'muse');
  go(.3);r.drain();go(.02,{skipCinematic:true});
  assert.equal(r.cinematic,null);
  go(.034);
  assert.equal(cue(r),'boss');
  assert.equal(r.drain().filter(e=>e.type==='bossIntro').length,1);
});

test('A retry has met the boss already: no silence and no held radio',()=>{
  const {r,go}=meet(3,'muse',{retry:true});
  assert.ok(!r.route.hush);
  go(.1);
  assert.notEqual(cue(r),'silent');
  assert.equal(r.stage.mission.deckLevel(r),1);
  assert.ok(!r.stage.mission.holdsRadio(r));
});

test('Line units in boss armour do not spend the silence, and one boss never spends it twice',()=>{
  const {r,go,boss}=meet(3,'muse');
  go(3.2);const first=r.route.hush;
  r.spawnFlight({id:'again',units:[{id:'heavy',type:'bulwark',x:0,z:-60,altitude:8}]});
  assert.ok(!headline(r.units.find(u=>u.id==='heavy')));
  assert.equal(r.route.hush,first);
  r.stage.mission.receiveFlight(r,[boss]);
  assert.equal(r.route.hush,first);
});

test('Warnings still carry when the boss arrives into a live fight',()=>{
  const r=meet(11,'qwen').r;
  r.route.director.film=null;r.route.hush.age=.2;
  assert.ok(r.stage.mission.deckLevel(r)>=.5);
  assert.equal(r.stage.mission.entranceShade(r),null);
});

test('The headset hears the entrance and keeps the pilot in motion',()=>{
  const {r,go}=meet(3,'muse',{xr:true});
  assert.equal(r.cinematic,null);
  assert.ok(r.route.hush);
  const before=r.time;go(.3);
  assert.ok(r.time>before);
  assert.equal(cue(r),'silent');
  assert.equal(r.stage.mission.entranceShade(r),null);
  go(.5);assert.equal(cue(r),'boss');
  // A port that already had its cut in the headset keeps it.
  assert.equal(meet(6,'gem',{xr:true}).r.cinematic.kind,'arrival');
});

test('Giants bring their own theme, and every chapter knows its themes before the first shot',()=>{
  for(const [n,id] of [[12,'c01-boss'],[18,'c02-camel'],[20,'c03-core']]){
    const {r}=meet(n,id);
    assert.equal(r.scoreTrack('boss'),'boss-giant',id);
    assert.equal(r.cinematic?.kind,id==='c03-core'?undefined:'arrival',id);
    assert.ok(r.stage.mission.bossTracks(r).has('boss-giant'),id);
  }
  assert.deepEqual([...meet(3,'muse').r.stage.mission.bossTracks(new ContractSortie(stages[2],frame))],['boss-ace-b']);
  const calm=new ContractSortie(stages[9],frame);
  assert.equal(calm.stage.mission.bossTracks(calm).size,0);
});
