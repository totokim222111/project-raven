import assert from 'node:assert/strict';
import test from 'node:test';
import {Hangar,menuIcons,managementTabs,sectionTabs} from '../dist/src/raven/hangar.mjs';
import {HangarLaunch,briefingLine,filmStart,launchBriefing,launchClearance,launchPose,launchSeconds,seatTime} from '../dist/src/raven/hangar-launch.mjs';
import {hangarEntry} from '../dist/src/raven/hangar-entry.mjs';
import {act1Summary,mailbox} from '../dist/src/raven/hangar-mail.mjs';
import {ravenStations,ravenApproach,moveRavenFloor} from '../dist/src/engine/hangar-floor.mjs';
import {movePilot,roamSpawn} from '../dist/src/raven/hangar-roam.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {catalog} from '../dist/src/raven/parts.mjs';
import {interfaceSounds,sortieAudioTimeline} from '../dist/src/engine/sound-bank.mjs';

function fixture(reader,unified=false){
  const profile=freshProfile(),storage=new Map(),calls=[],feedback=[];
  profile.clearedStages=[1,2];profile.contracts[1].clears=1;profile.contracts[2].clears=1;
  profile.unlocks.arenaD=true;profile.credits=260000;
  const disk={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  const open=()=>new Hangar(()=>profile,n=>n<=3,()=>true,n=>calls.push(['mission',n]),n=>{calls.push(['arena',n]);return true;},disk,reader);
  const env={now:()=>16,busy:()=>false,reduced:()=>true,parked:()=>false,cue:name=>feedback.push(name),draw(){},
    launch:record=>calls.push(['launch',record])};
  const hangar=open(),act=action=>hangar.submit({action},env);
  if(unified){hangar.unified=true;hangar.begin();}
  const station=(id,slot)=>hangar.enterStation(id,env,slot);
  return {profile,disk,open,hangar,act,station,calls,feedback,env};
}

test('console and physical shop share purchase and mount results',()=>{
  const menu=fixture(undefined,true),walk=fixture(undefined,true);
  menu.act('shop');
  walk.hangar.setMode('roam');walk.station('shop');
  for(const session of [menu,walk])for(const action of ['slot/ra','part/cot-01','purchase-install','settle/purchase-install'])session.act(action);
  assert.ok(menu.profile.inventory.includes('cot-01'));
  assert.equal(menu.profile.assembly.ra,'cot-01');
  assert.deepEqual(walk.profile,menu.profile);
});

test('direct part preview is reversible, and owned installation goes through the common mount transaction',()=>{
  const {profile,hangar,station,act,feedback}=fixture();
  profile.inventory.push('fl-02');
  const original=profile.assembly.ra;
  station('assembly','ra');
  assert.equal(hangar.card().equipment.slot,'ra');
  act('part/fl-02');
  assert.equal(hangar.previewBuild.assembly.ra,'fl-02');
  assert.equal(profile.assembly.ra,original);
  act('back');assert.equal(hangar.previewBuild,null);
  act('part/fl-02');act('install');
  assert.equal(profile.assembly.ra,'fl-02');assert.ok(feedback.includes('actuator'));
  act('back');act('back');assert.equal(hangar.state.screen,'dock');
});

test('direct purchase requests confirmation and leaves the profile intact on cancellation',()=>{
  const {profile,hangar,station,act}=fixture();
  station('assembly','ra');act('part/cot-01');
  const balance=profile.credits;
  const price=catalog['cot-01'].price;
  act('quote');assert.equal(hangar.card().equipment.detail.actions[0].label,price.toLocaleString('ko-KR')+' CR 결제');
  act('unquote');
  assert.equal(profile.credits,balance);
  assert.ok(!profile.inventory.includes('cot-01'));
  act('quote');act('purchase-install');
  assert.equal(profile.credits,balance-price);assert.equal(profile.assembly.ra,'cot-01');
});

test('internal parts all open from one point',()=>{
  const {hangar,station,act}=fixture();
  station('assembly','internals');
  assert.deepEqual(hangar.card().equipment.slotRows.map(row=>row.id),['fcs','generator','os']);
  act('slot/fcs');
  assert.equal(hangar.card().equipment.slot,'fcs');
});

test('physical arena and operations dispatch through the same destination selection and confirmation',()=>{
  const {station,act,calls}=fixture();
  station('arena');act('duel/18');act('confirm');
  station('operations');act('orders/2');act('confirm');
  assert.deepEqual(calls,[['arena',18],['launch',false],['mission',2],['launch',false]]);
});

test('unavailable orders keep the briefing open and cannot dispatch the previous destination',()=>{
  const {hangar,station,act,calls}=fixture();
  station('operations');act('orders/2');act('back');act('orders/7');act('confirm');
  assert.equal(hangar.state.screen,'brief');
  assert.equal(hangar.card().buttons.find(row=>row.action==='confirm').disabled,true);
  assert.deepEqual(calls,[['mission',2]]);
});

test('physical and console shop share twelve slots, part filtering, comparison and remembered state',()=>{
  const {hangar,station,act}=fixture(undefined,true);
  hangar.setPartLayout(12,10,10);act('section/shop');
  const first=hangar.card();
  assert.equal(first.equipment.slotRows.length,12);
  assert.deepEqual(first.console.tabs.map(tab=>tab.key),[1,2,3,4,5]);
  assert.ok(first.equipment.detail);
  assert.equal(hangar.previewBuild.assembly[first.equipment.slot],first.equipment.detail.id);
  act('slot/ra');act('part/cot-01');act('expand');
  const selected=hangar.card().equipment;
  hangar.card().console.scroll['scroll-list']=91;
  act('section/arena');act('section/shop');
  assert.equal(hangar.card().equipment.detail.id,'cot-01');
  assert.equal(hangar.card().equipment.expanded,true);
  assert.equal(hangar.card().console.scroll['scroll-list'],91);
  assert.ok(selected.listRows.every(row=>catalog[row.id].allowed.includes('ra')));
  hangar.setMode('roam');station('shop');
  assert.deepEqual(hangar.card().equipment,selected);
  assert.equal(hangar.stack.length,2);
});

test('overload stops both launch paths and opens the causal slot',()=>{
  const {hangar,act,profile,calls,feedback,env}=fixture(undefined,true);
  profile.inventory.push('lr-01','tr-03');
  Object.assign(profile.assembly,{rs:'lr-01',ls:'api-4'});
  act('slot/ra');act('part/tr-03');act('install');
  assert.equal(profile.assembly.ra,'tr-03');
  assert.deepEqual(feedback.slice(-2),['equip','overload']);
  for(const tab of ['operations','arena']){
    act('section/'+tab);
    assert.match(hangar.card().launchReason,/적재 한도/);
    assert.ok(hangar.card().buttons.find(row=>row.action==='confirm').blocked);
    act('confirm');assert.deepEqual(hangar.card().confirmation.buttons.map(row=>row.action),['adjust','back']);
    act('launch/start');assert.deepEqual(calls,[]);
    act('adjust');assert.equal(hangar.card().equipment.slot,'ra');
    assert.equal(hangar.card().console.backTo,tab);
  }
  act('section/shop');act('slot/ra');
  const {listRows,columns}=hangar.card().equipment;
  act(listRows[Math.min(columns,listRows.length)-1].action);
  // HANGAR-SHOP: the detail column holds no controls, so right at the row end stays in the list.
  hangar.submit({key:'right'},env);
  assert.equal(hangar.card().console.focus,1);
  for(let i=0;i<2;i++)hangar.submit({key:'back'},env);
  assert.equal(hangar.card().console.focus,-1);
  assert.equal(hangar.inputs.received,hangar.inputs.processed);
  assert.ok(hangar.soundEvents.some(event=>event.name==='tabSwitch'));
  assert.ok(hangar.soundEvents.some(event=>event.name==='hangarDenied'));
});

test('checkpoint confirmation only offers the selected contract and supports controller resume',()=>{
  const {hangar,act,calls,env}=fixture(undefined,true);
  env.checkpointFor=mission=>mission===3;
  env.parked=()=>true;
  act('operations');act('orders/2');act('confirm');
  assert.deepEqual(hangar.card().confirmation.buttons.map(row=>row.action),['launch/start','back']);
  act('back');act('orders/3');act('confirm');
  assert.deepEqual(hangar.card().confirmation.buttons.map(row=>row.action),['launch/restart','launch/resume','back']);
  hangar.submit({key:'right'},env);
  assert.equal(hangar.card().confirmation.buttons.find(row=>row.selected).action,'launch/resume');
  hangar.submit({key:'confirm'},env);
  assert.deepEqual(calls.slice(-2),[['mission',3],['launch',true]]);
});

test('buffered commands all execute and console events use their own sound patches',()=>{
  const {hangar,act,env}=fixture(undefined,true);
  let queued=false;
  env.draw=()=>{
    if(queued)return;
    queued=true;
    hangar.submit({action:'section/arena'},env);
    hangar.submit({action:'section/shop'},env);
  };
  act('section/operations');
  assert.equal(hangar.area,'shop');
  assert.deepEqual(hangar.inputs,{received:3,processed:3});
  for(const cmd of ['slot/ra','part/cot-01','purchase-install','settle/purchase-install','slot/rs','part/fm-01','purchase'])
    act(cmd);
  act('section/operations');act('orders/1');act('confirm');act('back');
  const patches=['move','confirm','hangarBack','tabSwitch','shopBuy','equip','hangarDenied'];
  assert.ok(patches.every(name=>hangar.soundEvents.some(event=>event.name===name)),hangar.soundEvents);
  assert.equal(new Set(patches.map(name=>JSON.stringify(interfaceSounds[name]))).size,patches.length);
  assert.equal(hangar.inputs.received,hangar.inputs.processed);
});

test('console icons have distinct paths for 5 tabs, 12 slots, 6 management chips and 6 statuses',()=>{
  const {hangar}=fixture(undefined,true);
  const keys=[...sectionTabs,...managementTabs].map(tab=>tab.action).concat(
    hangar.card().equipment.slotRows.map(row=>row.icon),['fitted','owned','available','short','lock','fresh']);
  assert.equal(keys.length,29);
  assert.ok(keys.every(key=>menuIcons[key]));
  assert.equal(new Set(keys.map(key=>menuIcons[key])).size,29);
});

test('rail clearance measures against the entire departure path',()=>{
  assert.equal(launchClearance(3,-12),3);
  assert.equal(launchClearance(0,-10),0);
  assert.ok(launchClearance(0,-2.24)>3);
});

test('VR launch waits for the pilot to leave the rail clearance zone',()=>{
  const {hangar,act,station,calls,env}=fixture();
  env.xr=true;
  hangar.launchAreaClear=()=>false;
  station('operations');act('orders/2');act('confirm');
  assert.match(hangar.card().reason,/3m/);
  assert.deepEqual(calls,[['mission',2]]);
  hangar.launchAreaClear=()=>true;
  act('confirm');
  assert.deepEqual(calls,[['mission',2],['launch',false]]);
});

// SORTIE-SKY-SHOP: fold -> seat -> briefing -> (hold) -> door -> rail -> sky. The door waits for the field.
const brief=(seconds=4)=>({title:'출격',objective:'목표',threat:'위협',seconds,lineId:null});
test('launch briefs, holds for the field, opens the door, and skips on later visits including XR',async()=>{
  const {disk}=fixture();let now=0;
  const fx=new HangarLaunch(disk,()=>now),cues=[];
  const first=fx.start(false,name=>cues.push({name,now}),brief(4));
  assert.equal(fx.skip(),false);
  const advance=at=>{while(now<at){now=Math.min(at,now+16);fx.tick();}};
  advance(200);assert.equal(fx.active.phase,'fold');
  advance(1340);assert.equal(fx.active.phase,'briefing');assert.equal(fx.active.pose.seated,true);assert.equal(fx.active.pose.fade,0);assert.equal(fx.active.pose.door,0);assert.equal(fx.active.pose.briefing,true);
  advance(6000);assert.equal(fx.active.phase,'hold');assert.equal(fx.active.pose.seated,true);assert.equal(fx.active.pose.z,-6.55);assert.equal(fx.active.pose.wait,true);assert.equal(fx.active.pose.door,0);
  assert.deepEqual(cues,[]);
  fx.release();advance(6020);assert.notEqual(fx.active.goAt,null);
  assert.equal(fx.skipBriefing(),true);assert.equal(fx.active.pose.briefing,false);
  advance(6000+(3-filmStart)*1000);assert.equal(fx.active.phase,'door');
  advance(6000+(5.2-filmStart)*1000);assert.equal(fx.active.phase,'rail');assert.equal(fx.active.pose.door,1);
  advance(6000+(7-filmStart)*1000);assert.equal(fx.active.phase,'sky');assert.ok(fx.active.pose.outside);
  advance(6000+(launchSeconds-filmStart+.05)*1000);await first;
  assert.deepEqual([...new Set(cues.map(c=>c.name))],['unlock','latches','door','railCatch','stop','alarm','ignition','release','sky']);
  fx.clear();
  // Second visit: S2 cuts to the field as soon as it is ready (here at once), also in the headset.
  const next=fx.start(false,()=>{},brief());fx.release();
  assert.equal(fx.skip(),true);await next;
  fx.clear();fx.start(true,()=>{},brief());
  assert.equal(fx.skip(),true);assert.equal(fx.active.finished,undefined,'skip before the field is ready waits for it');
  fx.release();assert.equal(fx.active.finished,true);assert.equal(fx.active.xr,true);
  fx.clear();
});

test('a ready field still lets the briefing play to its end; a late field holds the closed cockpit',async()=>{
  for(const late of [0,3]){
    const {disk}=fixture();let now=0;
    const fx=new HangarLaunch(disk,()=>now),done=fx.start(true,()=>{},brief(5));
    const run=until=>{for(;now<until*1000;now+=1000/72)fx.tick();};
    run(1);if(!late)fx.release();
    run(seatTime+5-.02);assert.equal(fx.active.goAt,null,'the briefing runs to its end');assert.equal(fx.active.phase,'briefing');
    run(seatTime+5+late);
    if(late){assert.equal(fx.active.phase,'hold');assert.equal(fx.active.pose.wait,true);assert.equal(fx.active.pose.door,0);fx.release();}
    run(seatTime+5+late+.05);
    assert.ok(Math.abs(fx.active.goAt-(seatTime+5+late))<.05,late+' '+fx.active.goAt);
    assert.ok(Math.abs(fx.active.waited-late)<.05);
    run(seatTime+5+late+launchSeconds);await done;
    assert.equal(fx.active.pose.fade,1);
  }
});

test('each chapter briefs with its existing briefing radio line and recording; training and arena have none',()=>{
  for(const episode of [2,3,4,5,6,7,8]){
    const line=briefingLine(episode);
    assert.equal(line.id,'s0'+episode+'-t01');assert.equal(line.speaker,'실버핸드');assert.equal(line.voice,true);
    const b=launchBriefing({episode,title:'t',briefing:'x'});
    assert.equal(b.caption.text,line.text);assert.equal(b.voice.takeId,'raven-s0'+episode+'-t01');
    assert.ok(Math.abs(b.seconds-Math.min(14,.5+line.seconds+.45))<1e-9);
  }
  const first=launchBriefing({episode:1,title:'검역',briefing:'원문 그대로'});
  assert.equal(briefingLine(1),null);assert.equal(first.voice,null);assert.equal(first.caption.text,'원문 그대로');
  const training=launchBriefing({trainingId:'tr-01',title:'훈련',arena:{name:'훈련'}});
  assert.equal(training.check,true);assert.equal(training.voice,null);assert.equal(training.caption,null);
  const duel=launchBriefing({arena:{name:'상대'}});
  assert.equal(duel.pod,true);assert.equal(duel.voice,null);
});

test('sortie and pod play the cockpit bed at once, the stems and haptics from the door sequence, and the line once',async()=>{
  for(const pod of [false,true]){
    const {disk}=fixture(),pulses=[],fallback=[],play=[],voices=[];
    let now=0,disabled=false;
    const camera={},source={gamepad:{hapticActuators:[{pulse:(level,ms)=>pulses.push({now,level,ms})}]}};
    const launch=new HangarLaunch(disk,()=>now);
    const hangar={launch,settingsRows:()=>[{key:'haptics',selected:Number(disabled)}],
      launchView:()=>({getSession:()=>({inputSources:[source]}),getCamera:()=>({cameras:[camera]})})};
    const deck=hangarEntry(hangar),stage=pod?{arena:{name:'상대'}}:{episode:2,title:'출격'};
    const sound={playLaunch:(variation,at,xr)=>{
      play.push([variation,at,xr]);return {stop:early=>play.push(['stop',early]),go:film=>play.push(['go',film,now])};
    },launchListener:eye=>assert.equal(eye,camera),cue:name=>fallback.push(name),launchClip:name=>fallback.push(name),
      voice:(id,channel,onStart)=>{voices.push([id,channel,now]);onStart(11.88);},stopVoice:()=>{},radio:{buffer(){}}};
    const timing=sortieAudioTimeline(pod),done=deck.beginLaunch(true,sound,stage);
    assert.deepEqual(play,[[pod,0,true]]);
    for(;now<=2000;now+=1000/72)deck.tickHangar(true);
    if(pod)assert.deepEqual(voices,[]);
    else{assert.equal(voices.length,1);assert.deepEqual(voices[0].slice(0,2),['raven-s02-t01','briefing']);
      assert.ok(Math.abs(launch.active.briefEnd-(seatTime+.5+11.88+.45))<1e-9);}
    deck.releaseLaunch();
    for(;!launch.active.finished&&now<40000;now+=1000/72)deck.tickHangar(true);
    await done;
    const go=play.find(row=>row[0]==='go');
    assert.ok(go&&Math.abs(go[1]-launch.active.film)<.03);
    assert.deepEqual(play.at(-1),['stop',false]);assert.deepEqual(fallback,[]);
    const expected=[...timing.latches,...(timing.railCatch?[timing.railCatch]:[]),timing.stop,timing.ignition,timing.release];
    assert.equal(pulses.length,expected.length);
    pulses.forEach(({now:at},i)=>{const want=(launch.active.goAt+expected[i]-launch.active.film)*1000;assert.ok(at-want>=-1&&at-want<1000/72+1);});
    assert.deepEqual(pulses.slice(-3).map(p=>p.level),[.55,.75,.96]);
    deck.endLaunch();disabled=true;
    const next=deck.beginLaunch(true,sound,stage);deck.releaseLaunch();
    now+=timing.stop*1000;deck.tickHangar(true);
    assert.equal(pulses.length,expected.length);
    assert.equal(launch.skip(),true);await next;
    deck.endLaunch();
  }
});

test('mail and act summary follow the shared profile data contract',()=>{
  const receipt={id:'report',from:'실버핸드',face:null,subject:'기록',body:'격납고 복귀 확인.',after:'stage06'};
  const reader={
    mailbox:p=>[{...receipt,unlocked:p.clearedStages.includes(6),read:!!p.receiptRead}],
    markMailRead:p=>{p.receiptRead=true;},
    act1Summary:p=>({complete:p.clearedStages.includes(6),shown:!!p.act1Shown,totalB:200,totalCredits:560000,clearedStages:[1,2,3,4,5,6]}),
    markAct1Shown:p=>{p.act1Shown=true;}
  };
  const {profile,hangar,open,act,station}=fixture(reader);
  assert.deepEqual(mailbox(profile,{}),[]);
  assert.equal(act1Summary(profile,{}).complete,false);
  profile.clearedStages.push(3,4,5,6);hangar.begin();
  assert.equal(hangar.card().title,'제1막 완료');
  assert.deepEqual(hangar.card().facts.map(r=>r.value),['200 B','560,000 CR','01 · 02 · 03 · 04 · 05 · 06']);
  act('act1/close');
  const again=open();again.begin();assert.equal(again.state.screen,'dock');
  act('operations');assert.match(hangar.card().tabs[1].label,/미읽음 1/);act('tab/mail');
  assert.ok(hangar.card().lines[0].fresh);act('mail/report');
  assert.equal(hangar.card().message,receipt.body);
  station('mail');assert.equal(hangar.card().lines[0].fresh,false);
});

test('last mode persists separately from the explicit entry setting and movement slides around the cradle',()=>{
  const {hangar,open}=fixture();
  hangar.setMode('roam');
  const again=open();again.begin();
  assert.equal(again.preference.last,'roam');assert.equal(again.mode,'console');
  again.remember('start','roam');
  const third=open();third.begin();assert.equal(third.mode,'roam');
  const pilot=roamSpawn();
  for(let i=0;i<80;i++)movePilot(pilot,0,1,.04,true);
  // The central aisle now reaches the actual cradle instead of a boarding terminal.
  assert.ok(pilot.z>=-5.45&&pilot.z<-5.34,pilot.z);
  const station=ravenStations.find(s=>s.id==='boarding'),start=ravenApproach(station);
  assert.ok(station.x>1.8);
  moveRavenFloor(start,station.x-start.x,station.z-start.z);
  assert.ok(Math.hypot(start.x-station.x,start.z-station.z)>=.49,'terminal still blocks movement');
  for(let i=0;i<12;i++)movePilot(pilot,1,0,.04,true);
  for(let i=0;i<9;i++)movePilot(pilot,0,1,.04,true);
  for(let i=0;i<8;i++)movePilot(pilot,1,0,.04,true);
  for(let i=0;i<12;i++)movePilot(pilot,0,1,.04,true);
  assert.ok(pilot.z< -7.5);
});
