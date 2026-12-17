import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backupKey,campaignBackup,changeCampaign,freshProfile,loadProfile,pendingSaveKey,recoverCampaign,saveKey} from '../src/profile.mjs';
import {ContractRadio} from '../dist/src/raven/radio.mjs';
import {reportMarkup,settlementFrame} from '../dist/src/ui/mission-report.mjs';
import {bayDispatch} from '../dist/src/ui/bay-dispatch.mjs';
import edition from '../dist/src/campaign-edition.mjs';

const checkpoint='project-raven.flight.super-ai-wars.gulf-sortie.checkpoint.v1.raven-graveyard';
const memory=(seed={})=>{
  const cells=new Map(Object.entries(seed));
  return {getItem:key=>cells.get(key)??null,setItem:(key,value)=>cells.set(key,value),removeItem:key=>cells.delete(key)};
};
const oldSave=()=>{
  const {assembly,paint}=freshProfile();
  return JSON.stringify({version:1,clears:2,credits:91234,b:317,assembly,paint:{...paint,armor:'#3b454d'},history:['past-run']});
};

test('legacy progress is read in place and is restored byte for byte with its checkpoint',()=>{
  const raw=oldSave(),db=memory({[saveKey]:raw,[checkpoint]:'old checkpoint','other-game':'untouched'});
  const original=loadProfile(db);
  assert.deepEqual(original.clearedStages,[1]);
  assert.deepEqual([original.credits,original.b,original.paint.armor],[91234,317,'#3b454d']);
  assert.equal(db.getItem(saveKey),raw);
  assert.equal(changeCampaign(db,[checkpoint],raw,false,42),true);
  assert.equal(db.getItem(saveKey),null);
  assert.equal(db.getItem(checkpoint),null);
  assert.equal(db.getItem('other-game'),'untouched');
  assert.deepEqual(campaignBackup(db).payload,{[saveKey]:raw,[checkpoint]:'old checkpoint'});
  assert.equal(changeCampaign(db,[checkpoint],null,true),true);
  assert.equal(db.getItem(saveKey),raw);
  assert.equal(db.getItem(checkpoint),'old checkpoint');
  assert.deepEqual(loadProfile(db),original);
});

test('a second confirm, already restored backup and stale tab do not change either slot',()=>{
  const raw=oldSave(),db=memory({[saveKey]:raw});
  assert.equal(changeCampaign(db,[],raw,false,1),true);
  const backup=db.getItem(backupKey);
  assert.equal(changeCampaign(db,[],raw,false,2),false);
  assert.equal(db.getItem(backupKey),backup);
  assert.equal(changeCampaign(db,[],null,true),true);
  assert.equal(changeCampaign(db,[],null,true),false);
  assert.equal(changeCampaign(db,[],raw,true),false);
  db.setItem(saveKey,raw+' ');
  assert.equal(changeCampaign(db,[],raw,false,3),false);
  assert.equal(changeCampaign(db,[],raw+' ',false,4),true);
  assert.equal(campaignBackup(db).payload[saveKey],raw+' ');
});

test('backup quota errors and checkpoint removal failures preserve the active record',()=>{
  const raw=oldSave(),db=memory({[saveKey]:raw,[checkpoint]:'old checkpoint',[backupKey]:'old backup'});
  assert.equal(changeCampaign({...db,setItem(){throw Error('quota');}},[checkpoint],raw),false);
  assert.equal(changeCampaign({...db,removeItem(key){
    if(key===saveKey)throw Error('storage offline');
    db.removeItem(key);
  }},[checkpoint],raw),false);
  assert.deepEqual([db.getItem(saveKey),db.getItem(checkpoint),db.getItem(backupKey)],
    [raw,'old checkpoint','old backup']);
});

test('a session interruption before the active key commits restores both previous slots',()=>{
  const raw=oldSave(),before={[saveKey]:raw,[checkpoint]:'old checkpoint'};
  const journal=JSON.stringify({before,backup:'earlier backup',committed:null});
  const db=memory({[saveKey]:raw,[backupKey]:'new backup',[pendingSaveKey]:journal});
  assert.equal(recoverCampaign(db),true);
  assert.deepEqual([db.getItem(saveKey),db.getItem(checkpoint),db.getItem(backupKey),db.getItem(pendingSaveKey)],
    [raw,'old checkpoint','earlier backup',null]);
  db.removeItem(saveKey);db.removeItem(checkpoint);db.setItem(backupKey,'new backup');db.setItem(pendingSaveKey,journal);
  assert.equal(recoverCampaign(db),true);
  assert.deepEqual([db.getItem(saveKey),db.getItem(checkpoint),db.getItem(backupKey),db.getItem(pendingSaveKey)],
    [null,null,'new backup',null]);
});

test('a second tab cannot pay an old sortie after the active campaign has been backed up',()=>{
  const raw=oldSave(),db=memory({[saveKey]:raw});
  const flying=edition.open(db),managing=edition.open(db);
  const run=flying.sortie(edition.stages[0]),flightProfile={campaign:{records:{}}};
  assert.equal(managing.changeSave(raw,false),true);
  assert.equal(flying.settle(flightProfile,run),false);
  assert.equal(db.getItem(saveKey),null);
  assert.equal(campaignBackup(db).payload[saveKey],raw);
});

test('failure assembly blocks an overloaded draft and resumes only after a valid owned build is fitted',()=>{
  const p=freshProfile();
  p.inventory.push('tr-03','lr-01');
  Object.assign(p.assembly,{ra:'tr-03',rs:'lr-01',ls:'api-4'});
  const raw=JSON.stringify(p),db=memory({[saveKey]:raw}),campaign=edition.open(db);
  const run=campaign.sortie(edition.stages[0]);
  run.checkpointId='drydock';
  campaign.beginRetry(run);
  const hangar=campaign.hangar;
  let resumed=0;
  const env={busy:()=>false,now:()=>0,draw(){},cue(){},retryResume(){resumed++;}};
  assert.match(hangar.card().launchReason,/적재 한도/);
  assert.equal(hangar.card().retryAction.disabled,true);
  hangar.handleConsole({action:'section/shop'},env);
  hangar.handleConsole({action:'retry-resume'},env);
  assert.equal(hangar.card().screen,'assembly');
  assert.equal(resumed,0);
  Object.assign(hangar.profile().assembly,{ra:'tk-01',rs:'api-4',ls:null});
  assert.equal(hangar.card().retryAction.disabled,false);
  hangar.handleConsole({action:'retry-resume'},env);
  assert.equal(resumed,1);
  assert.equal(campaign.endRetry(true).assembly.ra,'tk-01');
  assert.equal(db.getItem(saveKey),raw);
});

test('event radio starts next in FIFO order within its priority and finishes every queued line',()=>{
  const run={time:0,stage:{episode:6,mission:{cutRadio:(_,key)=>['defeat','descent'].includes(key)}}},radio=new ContractRadio(run);
  const started=[];
  radio.observe=(event,call)=>{if(event==='start')started.push(call.key);};
  const send=(key,urgent=false)=>radio.event({type:'radio',key,takeId:key,text:'무전',speaker:'실버핸드',urgent},run);
  send('playing');radio.advance(0);
  send('normal');send('phase',true);send('warning',true);
  send('defeat');send('descent');
  assert.equal(radio.active.key,'playing');
  assert.deepEqual(radio.queue.map(call=>call.key),['defeat','descent','phase','warning','normal']);
  for(let i=0;i<6;i++)radio.advance(4);
  assert.deepEqual(started,['playing','defeat','descent','phase','warning','normal']);
  assert.equal(radio.busy,false);
});

test('settlement rolling reaches actual payouts and only reveals the grade and banners on their cues',()=>{
  const source={reveal:true,grade:'A',banners:['해금 A','해금 B'],review:[],combat:[],
    payout:[{label:'기본 보수',value:'10,000 CR'},{label:'탄약비',value:'−258 CR'}]};
  assert.equal(settlementFrame(source,0).payout[0].value,'0 CR');
  assert.equal(settlementFrame(source,2).grade,null);
  assert.deepEqual(settlementFrame(source,3).payout,source.payout);
  assert.deepEqual(settlementFrame(source,3.65).banners,['해금 A']);
  assert.equal(settlementFrame(source,5.4).final,true);
  assert.deepEqual(settlementFrame(source,5.4).payout,source.payout);
  const markup=reportMarkup({image:'',stageTitle:'테스트',steps:[],settlement:source,message:'실버핸드　종료 무전'});
  assert.match(markup,/<p class="report-channel">실버핸드　종료 무전<\/p>/);
  const report={frameId:'commander',episode:1,won:true,settlement:source,message:'실버핸드　종료 무전'};
  const bay=bayDispatch({screen:'result',profile:{frame:'commander'},report});
  assert.equal(bay.message,report.message);
});
