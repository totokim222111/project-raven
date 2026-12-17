import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {ContractRadio} from '../dist/src/raven/radio.mjs';
import {launchSampleCues,launchSampleMap,launchSamplePlan,launchClipId,sortieAudioTimeline,patchLog,launchSynth} from '../dist/src/engine/sound-bank.mjs';
import {presetFor,skyKeys,skyPalette,skyPresets} from '../dist/src/raven/launch-sky.mjs';
import {stages} from '../dist/src/raven/missions.mjs';

const dist=new URL('../dist/',import.meta.url);
const read=path=>readFileSync(new URL(path,dist),'utf8');

test('the field passes a line the cockpit briefing already played, keeping the chapter radio order',()=>{
  const finished=[],started=[];
  const run={stage:{episode:2,mission:{radioStarted:(r,c)=>started.push(c.key),radioFinished:(r,c)=>finished.push(c.key)}},runId:'x',time:0,callsign:'R'};
  const radio=new ContractRadio(run);
  const played=[];radio.play=(call,start,finish)=>{played.push(call.takeId);start(1);finish();};
  radio.briefed=new Set(['raven-s02-t01']);
  for(const key of ['s02-t01','s02-t02'])radio.event({type:'radio',key,speaker:'실버핸드',face:'raven-handler',text:key,takeId:'raven-'+key,hostile:false},run);
  for(let i=0;i<40;i++)radio.advance(.1);
  assert.deepEqual(played,['raven-s02-t02'],'only the line not yet heard is played');
  assert.deepEqual(started,['s02-t01','s02-t02']);assert.deepEqual(finished,['s02-t01','s02-t02']);
  assert.equal(radio.briefed.size,0);
});

test('every launch cue has an H3 clip (A and B) in the launch bank, with no synthetic stem in the default path',()=>{
  const bank=JSON.parse(read('assets/audio/h3-launch.json'));
  assert.equal(bank.rate,44100);
  for(const cue of Object.keys(launchSampleMap))for(const take of 'ab')assert.ok(bank.clips[launchClipId(cue,take)],cue+' '+take);
  const hum=bank.clips[launchClipId('hum')];assert.ok(hum.loopEnd>4&&hum.loopStart===0);
  for(const pod of [false,true]){
    const cues=launchSampleCues(pod),plan=launchSamplePlan(pod,bank.clips);
    assert.equal(plan.length,cues.length);
    for(const row of plan){
      assert.ok(row.start<=row.at+1e-9&&row.start>=row.at-row.clip.align-1e-9,row.cue);
      assert.ok(['cabin','door','booster'].includes(row.stem));
    }
    assert.equal(plan.some(row=>row.cue==='sky'),!pod);
  }
  const t=sortieAudioTimeline(false);assert.ok(t.sky>t.release&&t.end>t.sky);
  assert.equal(launchSynth.stems,0);assert.equal(patchLog.count,0);
  // Raven drops the synthetic confirm patch on the flat launch press; the fallback cues use H3 clips (classic only otherwise).
  const main=read('src/main.mjs');assert.ok(main.includes("else{if(!edition)sound.cue('hangarLaunch');start(false,record);}"));
  const entry=read('src/raven/hangar-entry.mjs');assert.match(entry,/if\(classic\)sound\.cue\(classicCues\[name\]\);else sound\.launchClip\?\.\(name\);/);
});

test('each chapter names a sky preset for the launch, and the colours lean toward its own light',()=>{
  const expected={1:'dusk',2:'night',3:'dawn',4:'night',5:'night',6:'day',7:'night',8:'night',9:'night',10:'dusk',11:'day',12:'day',13:'night',14:'dusk',15:'day',16:'night',17:'dusk',18:'day',19:'night',20:'dusk'};
  for(const stage of stages)assert.equal(presetFor(stage),expected[stage.episode],'chapter '+stage.episode);
  assert.deepEqual(skyKeys,['dawn','day','dusk','night']);
  for(const key of skyKeys){
    const p=skyPalette({launchSky:key,ravenLook:{horizon:0x445566,key:0xffaa66,direction:[-.4,.3,-.8]}});
    assert.equal(p.key,key);assert.ok(Math.abs(p.sunDir.length()-1)<1e-6);assert.ok(p.sunDir.z<0,'sun or moon ahead of the launch');
    for(const c of ['zenith','horizon','haze','ground','sun'])for(const v of p[c].toArray())assert.ok(v>=0&&v<=1.2,key+' '+c);
  }
  assert.equal(presetFor({arena:{}}),'day');
  assert.ok(skyPresets.night.stars>skyPresets.day.stars);
});
