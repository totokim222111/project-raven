import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import edition from '../dist/src/campaign-edition.mjs';
import {radioTakeSeconds} from '../dist/src/content/campaign/radio-audio.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {radioLines} from '../dist/src/raven/script.mjs';
import {freshProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {observatoryPilot} from './observatory-pilot.mjs';
import {observatoryRun} from './observatory-fixture.mjs';
import {stage,launch,place,tick,damage,scan,returnFlight} from './stage01-fixture.mjs';

const [,dock,relay]=edition.stages;
const output=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const dt=1/60;
const round=n=>Number(n.toFixed(4));
function watch(run){
  const rows=[];
  run.comms.observe=(kind,call,at)=>{
    if(kind==='start'){
      assert.ok(rows.length===0||rows.at(-1).cardEnd!==undefined,'a voice was already on air');
      rows.push({id:call.takeId,lane:call.team,story:!call.incidental,trigger:call.queued,start:at,duration:call.duration,
        voiceEnd:at+call.duration,delay:at-call.queued});
    }else{
      const last=rows.at(-1);
      assert.equal(last.id,call.takeId);
      last.cardEnd=at;
    }
  };
  return rows;
}
function secs(run,seconds){tick(run,Math.round(seconds/dt));}
function drain(run){
  for(let n=0;n<3600&&run.comms.busy;n++)run.comms.advance(dt);
  assert.equal(run.comms.busy,false,'all transmissions must have finished');
}
function squad(run,wave,units=wave.targets){
  place(run,wave.site);tick(run);
  for(const id of units)damage(run,id);
  tick(run);
}
function app(cleared=false){
  const db=new Map();
  if(cleared){
    const profile=freshProfile();
    assert.ok(settle(profile,launch().ledger));
    db.set(saveKey,JSON.stringify(profile));
  }
  return edition.open({getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)});
}
const exactOrder=(rows,expected)=>{
  const sequence=rows.filter(r=>expected.includes(r.id)).map(r=>r.id);
  assert.deepEqual(sequence,expected);
};
async function check(episode,rows,bound){
  const story=rows.filter(c=>c.story),prefix=episode===1?'':'s0'+episode+'-';
  const expected=radioLines.filter(l=>episode===1?!/^s\d\d-/.test(l.id):l.id.startsWith(prefix)).map(l=>'raven-'+l.id);
  assert.deepEqual([...new Set(story.map(r=>r.id))].sort(),expected.sort());
  assert.equal(story.length,expected.length,'the authored take list plays once in this route');
  for(const [i,r] of rows.entries()){
    if(r.story&&(episode<=2||radioTakeSeconds[r.id])){
      assert.ok(radioTakeSeconds[r.id]>0,r.id);
      assert.equal(r.duration,radioTakeSeconds[r.id]);
    }
    assert.ok(r.start>=r.trigger);
    assert.ok(r.cardEnd>=r.voiceEnd+.35-1e-7&&r.cardEnd<=r.voiceEnd+.35+dt+1e-7,r.id);
    if(i)assert.ok(r.start>=rows[i-1].cardEnd-1e-8,r.id);
  }
  const maxStoryDelay=Math.max(...story.map(r=>r.delay));
  assert.ok(maxStoryDelay<=bound,`chapter ${episode} queued a story for ${maxStoryDelay}s`);
  const sample={stage:episode,clock:'fixed 60 Hz, measured take duration + 0.35 s, pause excludes elapsed time',
    storyTakes:story.length,recordedTakes:story.filter(c=>radioTakeSeconds[c.id]).length,maxStoryDelay:round(maxStoryDelay),maxStoryDelayBound:bound,
    rows:rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'?round(v):v])))};
  await mkdir(output,{recursive:true});
  await writeFile(new URL('timeline-stage'+String(episode).padStart(2,'0')+'.json',output),JSON.stringify(sample,null,2)+'\n');
  return id=>'raven-'+prefix+id;
}

test('stage 1 full route plays all 16 original takes through the optional route and return',async()=>{
  const run=launch(),rows=watch(run),[first,intake,wall,relay,card]=stage.waves;
  secs(run,16);
  squad(run,first);scan(run,first);
  secs(run,23);
  squad(run,intake);
  for(const id of ['blackbox','relic']){
    place(run,stage.zones.find(z=>z.id===id));tick(run);
  }
  assert.ok(run.zones.has('blackbox'));
  scan(run,intake);
  place(run,intake.card);
  drain(run);
  damage(run,'amen-2');
  place(run,stage.zones.find(z=>z.id==='survivor'));tick(run);
  secs(run,3);
  squad(run,wall);secs(run,12);scan(run,wall);
  secs(run,12);
  place(run,relay.site);tick(run);
  assert.equal(run.checkpointId,'drydock');
  place(run,card.site);tick(run,55,{...idleInput(),scan:true});
  assert.equal(run.callsign,'UNREGISTERED');
  place(run,{x:-270,z:45,height:0});
  secs(run,6);
  damage(run,'shrimp',Math.ceil(run.boss.maxHp*.56),0);tick(run);
  secs(run,12);
  damage(run,'shrimp');assert.equal(run.status,'active');
  tick(run);drain(run);returnFlight(run);
  assert.equal(run.status,'won');
  const edition=app();assert.ok(edition.settle({campaign:{records:{}},paidRuns:[]},run));
  edition.returned();drain(run);
  const id=await check(1,rows,28);
  exactOrder(rows,['t01','t02','t03','t07','t04','t11','t05','t12','t13','t06','t14','relic-home'].map(id));
  exactOrder(rows,['t09','t10','ace-down'].map(id));
});

test('stage 2 full route plays all 17 takes including the compressed sisters exchange and post-mission lines',async()=>{
  const edition=app(true),run=edition.sortie(dock),rows=watch(run),[cranes,maze,junction,sisters]=dock.waves;
  secs(run,6);
  squad(run,cranes);secs(run,15);
  squad(run,maze,maze.units.map(u=>u.id));secs(run,12);
  place(run,junction.site);tick(run);
  place(run,dock.services[0]);tick(run);
  secs(run,4);
  for(const u of run.units.filter(u=>u.waveId==='siege'))damage(run,u.id);
  secs(run,12);
  place(run,sisters.site);tick(run);
  const bodies=Object.fromEntries(sisters.targets.map(id=>[id,run.units.find(u=>u.id===id)]));
  place(run,junction.site);secs(run,21);
  assert.equal(run.units.filter(u=>u.type==='fork').length,3);
  drain(run);
  const {alpaca,vicuna}=bodies;
  place(run,{x:alpaca.x,z:alpaca.z+16,height:alpaca.y});
  dock.mission.pilot(run,alpaca,dt);
  assert.ok(run.comms.queue.some(c=>c.key==='s02-t10'));
  drain(run);
  place(run,{x:vicuna.x,z:vicuna.z+28,height:vicuna.y});
  vicuna.cool=0;vicuna.aim=null;
  dock.mission.pilot(run,vicuna,dt);
  assert.ok(run.comms.queue.some(c=>c.key==='s02-t11'));
  drain(run);
  for(const id of ['koala','alpaca','vicuna'])damage(run,id);
  tick(run);assert.ok(run.combatComplete);returnFlight(run);
  drain(run);
  assert.ok(edition.settle({campaign:{records:{}},paidRuns:[]},run));
  edition.returned();drain(run);
  const id=await check(2,rows,28);
  exactOrder(rows,['t06','t07','t08','t09'].map(id));
  exactOrder(rows,['t12','t13','t14','t15','t16','t17'].map(id));
});

test('stage 3 triggers all 14 takes in one channel through Sonnet’s departure',async()=>{
  const run=app().sortie(relay),rows=watch(run),[bridge,wall,muse,sonnet]=relay.waves;
  for(const wave of [bridge,wall,muse,sonnet]){
    place(run,wave.site);tick(run,3);
    drain(run);
    if(wave===wall)for(const u of wall.units.filter(u=>u.type==='antenna'))damage(run,u.id);
    if(wave===muse){damage(run,'muse',Math.ceil(run.units.find(u=>u.id==='muse').maxHp*.51));drain(run);damage(run,'muse');}
    if(wave===sonnet){
      const u=run.units.find(u=>u.id==='sonnet');
      damage(run,'sonnet',Math.ceil(u.maxHp*.38));drain(run);
      damage(run,'sonnet',u.hp-u.spec.retreatAP);secs(run,2);
    }
    drain(run);
  }
  assert.ok(run.combatComplete);returnFlight(run);
  const id=await check(3,rows,45);
  exactOrder(rows,Array.from({length:14},(_,i)=>id('t'+String(i+1).padStart(2,'0'))));
  assert.deepEqual(rows.map(r=>r.lane),['ally','enemy','ally','enemy','enemy','enemy','enemy','ally','enemy','ally','enemy','enemy','ally','ally']);
});

test('story survives a speaker defeat and a failed sortie keeps only the transmission already on air',async()=>{
  const run=launch(),channel=run.comms,starts=[];
  const play=(call,start,finish)=>starts.push({id:call.takeId,start,finish});
  channel.attach({playStory:play});
  channel.advance(dt);
  assert.deepEqual(starts.map(v=>v.id),['raven-t01']);
  channel.advance(18);
  assert.equal(channel.onAir,null,'decoding has not presented a subtitle yet');
  starts[0].start();
  assert.equal(channel.onAir.takeId,'raven-t01');
  const make=(key,priority,extras)=>({key,takeId:key,priority,speaker:'Test',text:'통신',team:'enemy',...extras});
  assert.equal(channel.offer(make('chatter',1,{incidental:true})),false);
  assert.equal(channel.offer(make('shout',3,{idleOnly:true})),true);
  channel.offer(make('late-warden',4,{sourceId:'amen-2'}));
  channel.offer(make('warden-down',8,{sourceId:'amen-2',defeat:true}));
  channel.event({type:'destroy',id:'amen-2'},run);
  assert.deepEqual(channel.queue.map(c=>c.key),['warden-down','t02','late-warden','shout']);
  channel.advance(20);
  assert.equal(channel.onAir.takeId,'raven-t01');
  channel.retire('failure');
  assert.equal(channel.queue.length,0);
  starts[0].finish();channel.advance(.34);
  assert.equal(channel.onAir.takeId,'raven-t01');
  channel.advance(.01);
  assert.deepEqual(starts.map(v=>v.id),['raven-t01']);
  assert.equal(channel.onAir,null);

  const retry=launch().comms;
  retry.attach({playStory:play,stopVoice:()=>starts.push({id:'stopped'})});
  retry.advance(dt);
  retry.retire('abandon');
  starts[1].start();
  assert.equal(retry.busy,false);
  assert.deepEqual(starts.slice(1).map(v=>v.id),['raven-t01','stopped']);

  const quiet=launch().comms;drain(quiet.run);
  assert.equal(quiet.offer(make('contact',1,{incidental:true})),true);
  assert.equal(quiet.offer(make('armor',1,{incidental:true})),true);
  quiet.advance(4.01);assert.equal(quiet.busy,false);
  quiet.offer(make('silent',1,{}));quiet.advance(0);
  assert.equal(quiet.onAir.duration,2.5);
  drain(quiet.run);
  quiet.offer(make('live-contact',1,{incidental:true}));quiet.advance(dt);
  quiet.offer(make('queued-armor',1,{incidental:true}));
  quiet.event({type:'end',status:'lost'},quiet.run);
  let ready=false;
  const ended=quiet.wait().then(()=>{ready=true;});
  quiet.advance(2.84);await Promise.resolve();
  assert.equal(ready,false);assert.equal(quiet.onAir.key,'live-contact');
  quiet.advance(.01);await ended;
  assert.equal(ready,true);assert.equal(quiet.onAir,null);
});

test('stage 4 queues all 13 authored takes in one channel during the complete input-driven route',async()=>{
  // ACTION-3d: after the LN-01 cut the single-life route needs the second attack upgrade (+4%); the take order check is unchanged.
  // WEAPON-CLASS: with the press-and-release salvo (a 1 s charge before each API-4 volley) it takes the third (+4%).
  const run=observatoryRun(false,freshProfile(),null,{atk:3,hp:1}),rows=watch(run),pilot={};
  for(let frame=0;frame<21600&&run.status==='active';frame++)run.step(observatoryPilot(run,pilot),dt);
  assert.equal(run.status,'won');
  const key=await check(4,rows,120);
  exactOrder(rows,Array.from({length:13},(_,n)=>key('t'+String(n+1).padStart(2,'0'))));
});
