import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import * as T from 'three';
import {stage7,archiveRules} from '../dist/src/raven/stage07.mjs';
import {archiveZones,archiveClutter,archiveMotion,shutters,shutterState,station,terminals} from '../dist/src/raven/archive-layout.mjs';
import {attachArchive} from '../dist/src/raven/archive-field.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {archiveReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {boxEntry,center} from '../dist/src/engine/space.mjs';
import {archivePilot} from './archive-pilot.mjs';

const output=process.env.RAVEN_STAGE07_REVIEW_OUT;
const review=output?pathToFileURL(output+'/'):new URL('../out/project-raven-review/stage07/',import.meta.url);
const fixReview=output?review:new URL('../out/project-raven-review/stage07-fix/',import.meta.url);
const shared=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const dt=1/60,ids=Array.from({length:12},(_,i)=>'s07-t'+String(i+1).padStart(2,'0'));
const launch=(heavy=false,factory=false)=>{
  const p=freshProfile();
  if(!factory)Object.assign(p.assembly,{core:'cr-05',la:'jb-07',generator:'ctx-512k',...(heavy&&{ra:'rl-04',rs:'lr-03',ls:'api-8'})});
  return new ContractSortie(stage7,outfit(p));
};
const claude=r=>r.units.find(u=>u.id===archiveRules.bossId);
test('archive rack bounds follow the packed instance rows and their distance fade',()=>{
  const r=launch(),root=new T.Group(),field=attachArchive(root,stage7);
  const rack=root.getObjectByName('archive-server-modules');
  const coverage=rack.geometry.getAttribute('rackCoverage'),matrix=new T.Matrix4();
  const move=at=>{r.actor.z=1080-at;field.update(r);};
  const boundsContainActiveRows=()=>{
    assert.ok(rack.frustumCulled);
    assert.ok(rack.boundingSphere?.radius>0);
    for(let i=0;i<rack.count;i++){
      rack.getMatrixAt(i,matrix);
      const instance=rack.geometry.boundingSphere.clone().applyMatrix4(matrix);
      assert.ok(rack.boundingSphere.center.distanceTo(instance.center)+instance.radius<=rack.boundingSphere.radius+1e-5);
    }
  };
  try{
    move(406.99);assert.equal(rack.count,0);
    move(407.01);assert.equal(rack.count,14);assert.ok(coverage.getX(0)>0&&coverage.getX(0)<1e-6);
    boundsContainActiveRows();
    const uploads=rack.instanceMatrix.version;
    move(410);assert.ok(coverage.getX(0)>.01);assert.equal(rack.instanceMatrix.version,uploads);
    const first=rack.boundingSphere.center.z;
    move(1363);assert.equal(rack.count,14);boundsContainActiveRows();
    assert.ok(rack.boundingSphere.center.z<first-350);
    move(1490);assert.equal(rack.count,0);assert.ok(rack.boundingSphere.isEmpty());
  }finally{field.dispose();}
});
test('archive enclosure keeps distinct trim depths and continuous structural submissions',()=>{
  const r=launch(),root=new T.Group(),field=attachArchive(root,stage7);
  const group=root.getObjectByName('guardrail-archive');
  const district=s=>group.children.find(mesh=>mesh.userData.districts?.some(cell=>cell.s===s));
  const depths=(station,origin,axis,near,far)=>{
    const ray=new T.Raycaster(new T.Vector3(...origin),new T.Vector3(...axis),near,far);
    return ray.intersectObject(district(station)).map(hit=>hit.distance);
  };
  try{
    const caps=depths(120,[37.8,5.11,1000],[0,0,-1],9.9,10.2);
    const trims=depths(0,[57.82,10,1053.57],[0,-1,0],1.9,2.01);
    assert.equal(caps.length,2);assert.ok(caps[1]-caps[0]>.13);
    assert.equal(trims.length,2);assert.ok(trims[1]-trims[0]>.08);
    const railRay=new T.Raycaster(new T.Vector3(60,43,70),new T.Vector3(1,0,0),0,23);
    const railDepths=railRay.intersectObjects(group.children.filter(
      mesh=>mesh.name==='archive-upper-gallery')).map(hit=>hit.distance);
    assert.ok(railDepths.length>=2);
    assert.ok(railDepths.every((depth,i)=>!i||depth-railDepths[i-1]>.1));
    const bridge=group.getObjectByName('archive-gallery-bridge');
    for(const s of [295.96,296.04,657.96,658.04]){
      r.actor.z=1080-s;
      field.update(r);
      assert.ok(bridge.visible&&district(1080).visible);
    }
  }finally{field.dispose();}
});
function journal(r){
  const timeline=[],events=[],emit=r.emit.bind(r);
  r.comms.observe=(type,c,time)=>timeline.push({type,id:c.key,time,voiceEnd:c.start+c.duration,
    stageTime:r.flightTime??r.time,lane:c.team,pages:c.pages?.map(p=>p.text)});
  r.emit=(type,data={})=>{
    if(type.startsWith('archive')||type==='missionComplete'||type==='end')
      events.push({type,time:r.time,radioTime:r.comms.time,...data});
    if(['fire','hit','destroy','repair','hurt','enemyFire','spawn','zone'].includes(type)){
      const {id,slot,damage,action,count}=data;
      events.push({type,id,slot,damage,action,count,time:r.time,ap:r.actor.hp,station:station(r.actor.z)});
    }
    if(type==='incomingPing'&&r.archive.sniper){
      const {start,fire}=r.archive.sniper;
      events.push({type:'archiveSniperPing',time:r.time,telegraphAt:start,eta:fire-r.time});
    }
    emit(type,data);
  };
  return {timeline,events};
}
function drive(r,state,stop=()=>r.status!=='active'){
  let peak=0,bossPeak=0,over=0,shots=0,hits=0,stall=0,combat=0,occluded=0,covered=0,streak=0,longest=0;
  let coverStreak=0,longestCover=0;
  let lowest=r.actor.hp,escapeLow=Infinity,escapeAP=null;
  for(let n=0;n<34000&&!stop();n++){
    const u=claude(r),a=r.actor,t0=r.time,oldShots=r.shots[0],damage0=r.stats.damage;
    // ACTION-3d: no shipped kit breaks the duel inside 30 s after the RL-04/LR-03 cut, so the rapid-combat
    // case takes half of the breakable AP in one hit when the duel opens (as the chapter 6 accelerated test does).
    if(state.accelerate&&u&&r.archive.duelAt!=null&&!state.accelerated){
      state.accelerated=true;
      r.hit(u,(u.hp-archiveRules.threshold)*state.accelerate,0,'player',center(u),1,'beam',{...center(u),y:u.y+110});
    }
    const i=archivePilot(r,state);
    r.step(i,dt);
    if(r.time<t0+dt/2)continue;
    if(u&&r.archive.duelAt!=null&&!r.archive.cut&&r.archive.escapeAt==null){
      const v=u.travelVelocity;
      bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));
      combat+=dt;
      if(u.archiveCover&&r.time<u.archiveCover.start+archiveRules.coverSeconds){
        covered+=dt;coverStreak+=dt;longestCover=Math.max(longestCover,coverStreak);
      }else coverStreak=0;
      if(!r.visible(u,a)){
        occluded+=dt;streak+=dt;longest=Math.max(longest,streak);
      }else streak=0;
      shots+=r.shots[0]-oldShots;
      if(r.stats.damage>damage0)hits++;
    }
    if(i.fly||i.qb||i.ab||a.ab||a.poweredClimb){
      peak=Math.max(peak,a.speedMps);
      if(a.speedMps>43.42)over++;
    }
    lowest=Math.min(lowest,a.hp);
    if(r.archive.escapeAt!=null){escapeAP??=a.hp;escapeLow=Math.min(escapeLow,a.hp);}
    if(r.archive.escapeAt!=null&&i.z>.5&&a.speedMps<2)stall+=dt;
  }
  const a=r.actor,u=claude(r);
  return {status:r.status,reason:r.reason,time:r.time,x:a.x,y:a.y,station:station(a.z),peak,bossPeak,over,shots,hits,
    ap:a.hp,lowest,repairKits:a.repair,kills:r.kills,escapeAP,escapeLow:Number.isFinite(escapeLow)?escapeLow:null,
    duel:{seconds:r.archive.duelSeconds,received:r.archive.duelDamage,maxAP:a.maxHp,
      damagePct:100*r.archive.duelDamage/a.maxHp,occludedPct:100*occluded/combat,coverPct:100*covered/combat,
      longestCover,longestOcclusion:longest,hp:u?.hp,cause:r.archive.breakCause},stall,
    escDamage:r.archive.escapeDamageStart==null?null:r.stats.received-r.archive.escapeDamageStart};
}
async function save(dir,name,data){
  await mkdir(dir,{recursive:true});
  await writeFile(new URL(name,dir),JSON.stringify(data,null,2)+'\n');
}
function checkRadio(timeline,events){
  const labels=timeline.filter(e=>e.type==='start').map(e=>e.id);
  assert.deepEqual(labels,ids);
  assert.deepEqual(timeline.filter(e=>e.type==='finish').map(e=>e.id),ids);
  for(let n=0;n<timeline.length;n+=2){
    const [start,finish,next]=timeline.slice(n,n+3);
    assert.equal(start.type,'start');assert.equal(finish.type,'finish');
    assert.equal(start.id,finish.id);
    assert.ok(finish.time>=start.voiceEnd-1e-8);
    if(next)assert.ok(next.time-finish.time>=archiveRules.minGap-1e-8);
  }
  const start=n=>timeline.find(e=>e.type==='start'&&e.id===ids[n-1]).stageTime;
  const event=(type,kind)=>events.find(e=>e.type===type&&(!kind||e.kind===kind)).time;
  assert.ok(start(6)>=event('archiveCutStart','arrival')&&start(6)<=event('archiveCutEnd','arrival'));
  assert.ok(start(8)-event('archiveRefusal')<=.16&&start(8)>=event('archiveRefusal'));
  assert.ok(start(9)-event('archiveCrabbi')<=2*dt&&start(9)>=event('archiveCrabbi'));
}
test('chapter 7 uses the written script, exact pages, lane and original portraits',async()=>{
  const spec=await readFile(new URL('../design/stage_07_level_design_spec.md',import.meta.url),'utf8');
  const rows=radioLines.filter(line=>line.stage===7);
  assert.deepEqual(rows.map(l=>l.id),ids);
  const faces=[null,null,'raven-carbon-dan','raven-carbon-grandma',null,'raven-claude','raven-amodei','raven-claude','raven-claude',null,'raven-claude',null];
  for(const [i,match] of [...spec.matchAll(/^\| \*\*T-\d+\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)].entries()){
    const row=rows[i];assert.equal(row.text,match[1]);
    assert.equal(row.pages.join(' '),row.text);
    assert.equal(row.face,faces[i]);assert.equal(row.lane,row.face?'hostile':'ally');
  }
});
test('all three hacks and stealth bonus are reached with flight inputs',async()=>{
  const r=launch(true),{timeline,events}=journal(r),result=drive(r,{strafe:.88});
  assert.equal(result.status,'won',JSON.stringify(result));
  assert.deepEqual(terminals.map(p=>r.zones.has(p.id)),[true,true,true]);
  assert.equal(r.ledger.terminals,30000);assert.equal(r.ledger.stealth,40000);
  assert.equal(result.duel.cause,'AP');assert.ok(result.bossPeak<=43.4+1e-7,result.bossPeak);
  assert.equal(result.over,0);
  assert.ok(result.duel.longestCover<=2.5&&result.duel.longestOcclusion<=2.5&&result.duel.coverPct<=25,JSON.stringify(result.duel));
  const rifleDodge=events.filter(e=>e.type==='archiveEvade'&&e.kind==='reaction');
  assert.ok(rifleDodge.length);
  assert.ok(rifleDodge.every(e=>e.delay>=.18-1e-8&&e.delay<=.30+1e-8&&e.cooldown>=1.2-1e-8&&e.cooldown<=2.5+1e-8));
  assert.ok(events.some(e=>e.type==='archiveSniperTell')&&events.some(e=>e.type==='archiveSniper'));
  assert.ok(events.some(e=>e.type==='archiveShutter'&&e.closed));
  assert.ok(result.station>=2150&&result.y>=179);
  checkRadio(timeline,events);
  assert.ok(timeline.at(-1).time<events.findLast(e=>e.type==='end').radioTime);
  await save(review,'timeline-input.json',{timeline,events,result});
  await save(shared,'timeline-stage07.json',timeline);
});
test('rapid combat, an alarm and skipped cuts still play all 12 takes once',async()=>{
  const r=launch(true),{timeline,events}=journal(r),result=drive(r,{fast:true,forceMelee:true,alarm:true,accelerate:.5});
  assert.equal(result.status,'won',JSON.stringify(result));
  const seen=events.find(e=>e.type==='archiveDetection'),alarm=events.find(e=>e.type==='archiveAlarm');
  assert.ok(['drone','laser'].includes(seen.source));assert.ok(alarm.time-seen.time>=1.9999&&alarm.time-seen.time<=2+dt);
  assert.equal(r.units.filter(u=>u.id.startsWith('archive-jailbreak-alarm-')).length,4);
  assert.equal(r.ledger.stealth,0);assert.equal(result.over,0);
  assert.equal(result.duel.cause,'AP');
  assert.ok((events.find(e=>e.type==='archiveBreachPending')?.elapsed??result.duel.seconds)<30,String(events.find(e=>e.type==='archiveBreachPending')?.elapsed??result.duel.seconds));
  const breakAt=events.find(e=>e.type==='archiveBreak').radioTime;
  const handoff=timeline.find(e=>e.type==='start'&&e.id==='s07-t10').time;
  assert.ok(handoff-breakAt>=0&&handoff-breakAt<=.62+2*dt+1e-9,handoff-breakAt);
  checkRadio(timeline,events);
  assert.ok(timeline.at(-1).time<events.findLast(e=>e.type==='end').radioTime);
  await save(review,'timeline-accelerated.json',{timeline,events,result});
  await save(shared,'timeline-stage07-accelerated.json',timeline);
});
test('stalling the duel reaches the exact 180-second handoff with intact boss AP',async()=>{
  const r=launch(true),{events,timeline}=journal(r),result=drive(r,{noFire:true,fast:true});
  assert.equal(result.status,'won',JSON.stringify(result));
  assert.equal(result.duel.cause,'time');
  assert.ok(result.duel.seconds>=180&&result.duel.seconds<=180+dt);
  assert.equal(claude(r).hp,claude(r).maxHp);
  checkRadio(timeline,events);
  await save(review,'timeline-time-limit.json',{timeline,events,result});
});
test('the fitted loadout survives the AP and 180-second routes with lethal damage enabled',async()=>{
  const receipts={};
  for(const [branch,state] of [['AP',{}],['time',{noFire:true}]]){
    const r=launch(true),{events,timeline}=journal(r),result=drive(r,{...state,fast:true});
    const shots=events.filter(e=>e.type==='archiveSniper');
    const start=events.find(e=>e.type==='archiveEscapeAP');
    const duelStart=events.find(e=>e.type==='archiveCutEnd'&&e.kind==='arrival').time;
    const duelEnd=duelStart+result.duel.seconds;
    const combat=events.filter(e=>e.time>=duelStart&&e.time<duelEnd);
    const carbine= combat.filter(e=>e.type==='fire'&&e.slot===0).reduce((n,e)=>n+e.count,0);
    const contacts=combat.filter(e=>e.type==='hit'&&e.slot===0&&e.id===archiveRules.bossId).length;
    assert.equal(result.status,'won',JSON.stringify(result));
    assert.equal(result.duel.cause,branch);
    assert.ok(result.lowest>0&&result.ap>0);
    assert.ok(shots.some(s=>s.hit)&&shots.some(s=>!s.hit));
    assert.ok(result.ap>825);
    checkRadio(timeline,events);
    receipts[branch]={result,start,shots:shots.length,sniperHits:shots.filter(e=>e.hit).length,carbine,contacts,
      evasions:combat.filter(e=>e.type==='archiveEvade'&&['reaction','read'].includes(e.kind)).length,timeline,events};
  }
  const fatal=launch(false,true);
  const a=fatal.actor;
  fatal.hit(a,a.maxHp*4,0,'enemy',center(a),1,'beam',{x:a.x,y:a.y,z:a.z+10});
  fatal.step(idleInput(),dt);
  assert.equal(fatal.status,'lost');
  receipts.lethalControl={status:fatal.status,ap:a.hp,reason:fatal.reason};
  await save(fixReview,'survival.json',receipts);
});
test('an engagement route reaches all archive squads and shaft turrets',async()=>{
  const r=launch(true),{events,timeline}=journal(r),result=drive(r,{engage:true,alarm:true});
  assert.equal(result.status,'won',JSON.stringify(result));
  const zone=id=>events.find(e=>e.type==='zone'&&e.id==='archive-'+id).time;
  const segments=[
    {zone:'A',waves:['archive-a','archive-alarm'],start:0,end:zone('b')},
    {zone:'B',waves:['archive-b'],start:zone('b'),end:zone('duel')},
    {zone:'D',waves:['archive-d'],start:zone('d'),end:zone('clear')},
  ];
  for(const segment of segments){
    const units=r.units.filter(u=>segment.waves.includes(u.waveId));
    segment.units=units.map(u=>{
      const fire=events.filter(e=>e.type==='enemyFire'&&e.id===u.id).length;
      const first=events.find(e=>e.type==='hit'&&e.id===u.id&&e.damage>0)?.time;
      const killed=events.find(e=>e.type==='destroy'&&e.id===u.id)?.time;
      const spawn=stage7.waves.find(w=>w.id===u.waveId).units.find(v=>v.id===u.id);
      const point={...spawn,y:spawn.y+u.center};
      const collisions=stage7.blocks.filter(b=>boxEntry(point,point,b,u.radius*.64)!==Infinity).map(b=>b.id);
      return {id:u.id,fire,first:first??null,killed:killed??null,ttk:first!=null&&killed!=null?killed-first:null,
        spawn:{x:spawn.x,y:spawn.y,station:station(spawn.z)},collisions};
    });
    const ttks=segment.units.flatMap(u=>u.ttk==null?[]:[u.ttk]).sort((a,b)=>a-b);
    segment.kills=ttks.length;
    segment.killsPerMinute=60*segment.kills/(segment.end-segment.start);
    segment.medianTtk=ttks.length?(ttks[Math.floor((ttks.length-1)/2)]+ttks[Math.floor(ttks.length/2)])/2:null;
  }
  assert.deepEqual(segments.map(s=>s.units.length),[12,14,4]);
  for(const segment of segments)for(const unit of segment.units){
    assert.deepEqual(unit.collisions,[],unit.id);
    assert.ok(unit.first!=null||unit.fire>0,unit.id);
  }
  assert.ok(segments[2].kills>0);
  await save(fixReview,'engagement.json',{result,segments,timeline,events,loadout:r.frame.build.assembly});
});
test('closed shutter panels leave a physical slot and reopen on a 15-second cycle',()=>{
  const r=launch();
  r.archive.escapeAt=0;
  const [bottom]=shutters;
  r.time=0;assert.equal(shutterState(r,bottom).width,39);
  for(const time of [12,27]){
    r.time=time;assert.deepEqual(shutterState(r,bottom),{close:1,gap:-19,width:12});
  }
  r.time=15;assert.equal(shutterState(r,bottom).width,39);
});
test('hypnosis scales current lock time for four seconds and a rear ambush kills the watcher',()=>{
  const r=launch(),a=r.actor;
  r.hit(a,65,28,'enemy',center(a),1,'hypnosis',{x:0,y:3,z:a.z-18});
  assert.equal(r.archive.hypnosisUntil-r.time,4);
  const target=r.units.find(u=>u.type==='watcher');
  r.hit(target,1,0,'player',center(target),1,'rapid',
    {x:target.x-Math.sin(target.yaw)*10,y:target.y,z:target.z+Math.cos(target.yaw)*10});
  assert.equal(target.hp,0);assert.equal(r.bountyEarned,1600);
});
test('settlement caps gross at 495,000 CR and deposits first-clear 50B exactly once',()=>{
  const r=archiveReport({id:'s7-settlement',time:1000,kills:32,flags:{terminals:true,stealth:true},
    bounty:65000,ammoCost:35000,stats:{ap:14500},p:{ap:0,kits:0}});
  assert.equal(r.gross,495000);assert.equal(r.bounty,45000);
  assert.equal(r.ammo,35000);assert.equal(r.repair,39950);assert.equal(r.net,420050);
  const p=freshProfile();
  p.clearedStages.push(1,2,3,4,5);
  assert.equal(settle(p,r),false);
  p.clearedStages.push(6);p.b=600;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.b,650);assert.equal(p.credits,r.net);
  assert.deepEqual(p.clearedStages,[1,2,3,4,5,6,7]);
  const reload=loadProfile({getItem:key=>key===saveKey?JSON.stringify(p):null});
  assert.equal(reload.unlocks.stage07Shop,true);assert.equal(reload.unlocks.guardrailChallenge2,true);
  assert.equal(settle(reload,r),false);assert.equal(settle(reload,{...r,id:'s7-replay'}),true);assert.equal(reload.b,650);
});
test('each archive zone carries three motion types and props in every 100 metre bucket',()=>{
  for(const [zone,[start,end]] of Object.entries(archiveZones)){
    const props=archiveClutter.filter(p=>p.zone===zone);
    assert.ok(archiveMotion[zone].length>=3);
    assert.ok(props.length*100/(end-start)>=2);
    for(let at=start;at<end;at+=100)assert.ok(props.some(p=>p.s>=at&&p.s<at+100),zone+':'+at);
  }
});
