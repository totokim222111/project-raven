import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage8,abyssEnemies} from '../dist/src/raven/stage08.mjs';
import {deepId,qwenId,retreatAP} from '../dist/src/raven/abyss-combat.mjs';
import {cap,point,station,valves,zones} from '../dist/src/raven/abyss-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {abyssReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {contracts,radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {boxEntry,center} from '../dist/src/engine/space.mjs';
import {sortieReport} from '../dist/src/ui/mission-report.mjs';
import {bayDispatch} from '../dist/src/ui/bay-dispatch.mjs';
import {abyssPilot} from './abyss-pilot.mjs';

const dt=1/60,keys=Array.from({length:12},(_,i)=>'s08-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage08-fix2/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const tuned={core:'cr-06',ra:'pl-03',la:'jb-08',legs:'lg-05',booster:'tps-10',rs:'lr-03',ls:'api-12',generator:'ctx-1024k'};
// MISSILE-2: the field kit adds the chapter 8 counter loadout's MSL-10 (tools/counter-loadouts.json campaign.8),
// 958,000 CR of the 1,242,500 CR chapter-entry budget; with the API-4 auto charge the old kit lost the Qwen duel.
const fieldKit={ra:'tk-04',rs:'msl-10',ls:'lr-01',fcs:'att-m2',core:'cr-04',legs:'kv-01',generator:'ctx-512k'};
const flags=['stage08Shop','arenaA05Qwen','arenaA04DeepseekPreview'];
const launch=assembly=>{
  const p=freshProfile();Object.assign(p.assembly,assembly);
  return new ContractSortie(stage8,outfit(p));
};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){
  await mkdir(dir,{recursive:true});
  await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');
}
test('chapter 8 exact script, caption pages, lanes and portraits',async()=>{
  const source=await readFile(new URL('../design/stage_08_level_design_spec.md',import.meta.url),'utf8');
  const authored=[...source.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===8);
  assert.deepEqual(rows.map(r=>r.id),keys);
  assert.equal(authored.length,12);
  const faces=[null,'raven-doubao',null,null,'raven-deepseek','raven-qwen','raven-liang','raven-deepseek','raven-qwen','raven-qwen','raven-qwen',null];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.face,faces[i]);assert.equal(row.lane,i>=4&&i<=10?'hostile':'ally');
  }
});
test('chapter 8 field formation spawns outside collision and matches written AP and ACS',()=>{
  assert.deepEqual(stage8.waves.map(w=>w.units.length),[8,13,14,2]);
  assert.deepEqual(valves.map(p=>p.height<-19&&p.height> -111),[true,true,true]);
  for(const wave of stage8.waves)for(const spawn of wave.units){
    const spec=abyssEnemies[spawn.type],pos=center({...spawn,center:spec.center});
    assert.equal(stage8.blocks.filter(box=>boxEntry(pos,pos,box,spec.radius) !== Infinity).length,0,spawn.id);
  }
  assert.deepEqual([abyssEnemies.deepseek.hp,abyssEnemies.deepseek.stability,abyssEnemies.qwen.hp,abyssEnemies.qwen.stability],
    [18400,2300,15200,1980]);
  assert.deepEqual(zones,{A:[0,600],B:[600,1250],C:[1250,1750],D:[1750,2400]});
  const r=launch(),{radioStarted}=r.stage.mission;
  radioStarted(r,{key:'s08-t05'});
  const whale=r.units.find(u=>u.id===deepId);
  whale.hp=retreatAP;
  r.hit(whale,128,0,'player',center(whale),1,'beam');
  assert.equal(whale.hp,retreatAP-128);
  radioStarted(r,{key:'s08-t08'});
  r.hit(whale,128,0,'player',center(whale),1,'beam');
  assert.equal(whale.hp,retreatAP-256);
  assert.ok(!whale.untargetable&&!whale.departing);
});
test('water applies projectile and tier seven movement profiles and preserves the thrust cap',()=>{
  const starter=launch(),fitted=launch(tuned);
  const pose=(run,s)=>Object.assign(run.actor,{x:0,y:point(s).height,z:point(s).z});
  function fire(run,slot,s){
    pose(run,s);
    // WEAPON-CLASS: a guided pod fires the salvo its charge dealt (one round is enough to read the projectile).
    if(run.frame.weapons[slot].salvoSeconds)run.mounts[slot].salvoRelease=['charged-contact'];
    run.releaseRound(slot);
    return run.projectiles.at(-1);
  }
  const dry=fire(launch(),0,555),wet=fire(starter,0,810);
  assert.ok(Math.abs(wet.speed/dry.speed-.85)<1e-9);
  for(const [slot,assembly] of [[0,tuned],[2,undefined]]){
    const outside=fire(launch(assembly),slot,555),inside=fire(launch(assembly),slot,810);
    assert.equal(inside.speed,outside.speed);assert.equal(inside.damage,outside.damage);
  }
  for(const run of [starter,fitted]){
    pose(run,825);
    const {qSpeed,qCost,runSpeed}=(()=>({qSpeed:run.frame.qb.speed,qCost:run.frame.qb.cost,runSpeed:run.frame.speed}))();
    run.stage.mission.beforeMove(run,{fly:true},dt);
    assert.equal(run.frame.qb.speed,qSpeed*(run===fitted?1:.92));
    assert.equal(run.frame.qb.cost,qCost/(run===fitted?1:.84));
    assert.equal(run.frame.speed,runSpeed*(run===fitted?1:.92));
    run.stage.mission.afterMove(run,dt);
    for(let i=0;i<210;i++){
      run.step({...idleInput(),z:1,lookY:.003,ab:i===0,qb:i===172},dt);
      assert.ok(run.actor.speedMps<=cap+1e-6,run.actor.speedMps);
    }
  }
  const chill=launch();pose(chill,830);
  const en=chill.frame.recharge;
  chill.hit(chill.actor,140,91,'enemy',center(chill.actor),1,'chill',point(840));
  chill.stage.mission.beforeMove(chill,idleInput(),dt);
  assert.ok(chill.frame.recharge/en<.6);
  chill.stage.mission.afterMove(chill,dt);
  assert.equal(chill.frame.recharge,en);
});
test('chapter 8 pay, one ledger per run and old profile unlock derivation',()=>{
  const p=freshProfile(),r=abyssReport({id:'abyss-proof',flags:{valves:true,supply:true},stats:{ap:8200},
    p:{ap:6200,kits:2},bounty:65000,ammoCost:42000,time:960,kills:36});
  assert.equal(r.gross,530000);assert.equal(r.repair,6800);assert.equal(r.net,481200);
  assert.equal(settle(p,r),false);
  p.clearedStages=[1,2,3,4,5,6,7];p.b=650;
  const ui=edition.open(storage(p));
  assert.equal(ui.available(8),true);assert.equal(ui.available(9),false);
  // S9-A: chapter 9 is flyable after chapter 8 (locked before it).
  assert.equal(ui.contractState(contracts[8]),'미개방');
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits,r.net);assert.equal(p.b,650);
  assert.ok(flags.every(flag=>p.unlocks[flag]));
  const old={...p,unlocks:{}};
  assert.ok(flags.every(flag=>loadProfile(storage(old)).unlocks[flag]));
  const saved=storage({...old,act1Shown:true}),load=saved.getItem;
  saved.getItem=key=>key==='project-raven.hangar-entry.v1'?JSON.stringify({tab:'arena'}):load(key);
  const reopened=edition.open(saved);
  reopened.hangar.unified=true;
  reopened.hangar.begin();
  assert.equal(reopened.hangar.state.screen,'arena');
  reopened.hangar.begin(true);
  assert.equal(reopened.hangar.state.screen,'operations');
  assert.equal(reopened.contractState(contracts[8]),'출격 가능');
  assert.equal(reopened.hangar.card().buttons.some(b=>b.action==='confirm'&&!b.disabled),true);
  const winner=launch();winner.status='won';winner.completedLedger=r;
  const report=sortieReport(winner);
  reopened.report(report,winner);
  // S9-A: the 'next contract in preparation' line is only for a chapter that cannot be flown yet.
  assert.ok(!report.settlement.review.some(row=>row.label==='9장 의뢰'));
});
test('arena settlements use their duel identifier and elapsed combat clock on both displays',()=>{
  const p=freshProfile();
  p.clearedStages=[1,2,3,4,5,6,7,8];
  let stage;
  const ui=edition.open(storage(p),false,selected=>{stage=selected;});
  for(const [rank,format] of [[18,'D-18'],[13,'C-13'],[10,'B-10'],['05-EX','05-EX'],['07-EX','07-EX'],[5,'A-05']]){
    assert.ok(ui.hangar.duel(rank),format);
    const run=ui.sortie(stage);
    run.time=67.8;run.status='lost';
    const report=sortieReport(run);
    ui.report(report,run);
    assert.deepEqual(report.summary[0],{label:'결투 시간',value:'01:07'});
    assert.equal(report.kicker,format+'　/　ARENA');
    const bay=bayDispatch({screen:'result',profile:{frame:run.frame.id},frame:run.frame,report});
    assert.equal(bay.kicker,report.kicker);
  }
});

async function sortie(mode){
  const fast=mode!=='factory',shortest=mode==='shortest';
  const r=launch(shortest?{...tuned,booster:'tps-04'}:fast?tuned:fieldKit),a=r.actor,
    state={fast,shortest,live:true,waitForRival:!fast,dodgeWindow:shortest?.26:undefined};
  const timeline=[],events=[],field={},squadronKills=[],duel={shots:0,hits:0,visibility:0,hidden:0};
  const lastAction={time:0,station:0},gaps=[];
  let centerError=0,duelReceived=0;
  let minGap=Infinity,peak=0,bossPeak=0,minAP=a.hp,crossfireDamage=0;
  r.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,
    lane:call.team,stageTime:r.time,chainOf:call.chainOf});
  const emit=r.emit.bind(r),hit=r.hit.bind(r);
  r.emit=(type,data={})=>{
    const {id,slot,kind,target,ap,damage}=data;
    if(type==='destroy'&&id===qwenId&&r.abyss.qwenDown==null){emit(type,data);return;}
    if(type.startsWith('abyss')||['zone','missionComplete','end','destroy','spawn','hit','fire','hurt','enemyFire','bossPhase'].includes(type))
      events.push({type,...(type.startsWith('abyss')?data:{id,slot,kind,target,ap,damage,action:data.action}),time:r.time,voice:r.comms.time});
    if(['fire','enemyFire','enemyRay','hurt','hit','destroy','meleeStart'].includes(type)&&!r.combatComplete){
      const current=station(a.z),seconds=r.time-lastAction.time;
      if(seconds>3)gaps.push({from:lastAction.time,to:r.time,seconds,stations:[lastAction.station,current]});
      Object.assign(lastAction,{time:r.time,station:current});
    }
    if(type==='hurt'&&r.abyss.duelAt)duelReceived+=damage;
    if(type==='hit'&&slot===0&&r.frame.weapons[0].family==='rifle'&&r.bosses.some(u=>u.id===id))duel.hits++;
    if(type==='fire'&&slot===0&&r.frame.weapons[0].family==='rifle'&&r.abyss.duelAt)duel.shots+=data.count;
    if(type==='destroy'&&data.squadron)squadronKills.push(id);
    if(type==='destroy'&&!data.squadron&&!data.boss&&id!==a.id){
      const {waveId,type:spec}=r.units.find(u=>u.id===id);
      const group=field[waveId]??={count:0,byType:{},first:r.time,last:r.time};
      group.count++;group.byType[spec]=(group.byType[spec]??0)+1;group.last=r.time;
    }
    emit(type,data);
  };
  r.hit=(victim,...args)=>{
    const before=victim.hp;
    hit(victim,...args);
    if(victim.spec?.boss&&args[2]==='third')crossfireDamage+=before-victim.hp;
  };
  for(let n=0;n<39000&&r.status==='active';n++){
    const incoming=abyssPilot(r,state);
    const before=r.time;
    r.step(incoming,dt);
    minAP=Math.min(minAP,a.hp);
    if(r.time>before&&r.abyss.duelAt&&!r.cinematic){
      if(r.hard&&r.target){
        const {yaw,pitch}=r.view,u=r.target,x=u.x-a.x,y=u.y+u.center-a.y-r.frame.sightHeight,z=u.z-a.z;
        const cosine=(x*Math.sin(yaw)*Math.cos(pitch)+y*Math.sin(pitch)-z*Math.cos(yaw)*Math.cos(pitch))/Math.hypot(x,y,z);
        centerError=Math.max(centerError,Math.acos(Math.min(1,cosine))*180/Math.PI);
      }
      for(const u of r.bosses){
        if(!u.departing){
          const v=u.travelVelocity;bossPeak=Math.max(bossPeak,Math.hypot(v.x,v.y,v.z));
          duel.visibility+=dt;
          if(!r.visible(a,u))duel.hidden+=dt;
        }
      }
    }
    if(r.time>before)peak=Math.max(peak,a.speedMps);
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  for(let i=1;i<starts.length&&i<=ends.length;i++)minGap=Math.min(minGap,starts[i].time-ends[i-1].time);
  const rivalry=Object.fromEntries([deepId,qwenId].map(id=>{
    const u=r.units.find(u=>u.id===id),hits=events.filter(e=>e.type==='abyssRivalHit'&&e.target===id);
    const received=u?u.maxHp-u.hp:0,damage=hits.reduce((total,e)=>total+e.damage,0);
    return [id,{received,damage,ratio:received?damage/received:0,hits:hits.length,
      tells:events.filter(e=>e.type==='abyssTell'&&e.target===id).length}];
  }));
  const first=(type,id)=>events.find(e=>e.type===type&&(id==null||e.id===id));
  const dive=first('abyssDive'),left=first('abyssLeft'),arrival=first('abyssCut'),duelStart=first('abyssDuel');
  const moments=[
    ['T-02','보급',first('abyssSupply')],
    ['T-03','수압 경고',first('zone','abyss-pressure')],
    ['T-04','고래 그림자',first('abyssWhaleReveal')],
    ['T-05','두 보스 등장',arrival],
    ['T-06','첫 비트 전개',events.find(e=>e.type==='abyssBits'&&e.kind==='bits')],
    ['T-08','잠항 시작',dive],
    ['T-09','퀜 2페이즈',first('bossPhase',qwenId)],
    ['T-10','올레인지 첫 발사',first('abyssAllrangeFire',qwenId)],
    ['T-11','퀜 격파',first('destroy',qwenId)],
    ['T-12','회수 확인',first('abyssDebrief')],
  ].map(([line,event,e])=>{
    const call=starts.find(s=>s.id==='s08-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,
      delta:from!=null&&call?call.time-from:null};
  });
  const disabled=first('abyssQwenDisabled');
  const defeatDelay=first('destroy',qwenId)?.voice-disabled?.voice;
  const soloDelay=starts[8]?.time-starts[7]?.voiceEnd;
  const retreatOrder={request:first('zone','abyss-dive-order')?.voice,start:starts[6]?.time};
  const report={status:r.status,ap:a.hp,minAP,maxAP:a.maxHp,received:r.stats.received,peak,bossPeak,crossfireDamage,minGap,
    moments,defeatDelay,soloDelay,retreatOrder,threeWaySeconds:dive&&duelStart?dive.time-duelStart.time:null,withdrawalSeconds:left&&dive?left.time-dive.time:null,
    field,rivalry,gaps,duel:{...duel,received:duelReceived,centerError,seconds:r.time-r.abyss.duelAt,soloSeconds:r.time-r.abyss.solo,
      contact:duel.shots?duel.hits/duel.shots:null,occluded:duel.hidden/duel.visibility,
      evades:events.filter(e=>e.type==='abyssEvade'),feints:events.filter(e=>e.type==='abyssFeint'),
      covers:events.filter(e=>e.type==='abyssCover')},ledger:r.ledger,events};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(output,'sync'+suffix+'.json',{mode,moments,threeWaySeconds:report.threeWaySeconds,withdrawalSeconds:report.withdrawalSeconds,
    minGap,started:starts.length,finished:ends.length,maxSpeed:peak,rivalry,defeatDelay,soloDelay,retreatOrder});
  await record(radioOutput,'timeline-stage08'+suffix+'.json',timeline);
  assert.deepEqual(starts.map(e=>e.id),keys);
  assert.deepEqual(ends.map(e=>e.id),keys);
  assert.ok(ends.every((e,i)=>e.time+1e-8>=starts[i].voiceEnd));
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(events.find(e=>e.type==='end').voice>=ends.at(-1).time);
  assert.equal(r.status,'won');
  assert.ok(minAP>0&&minAP<a.maxHp);
  const emplacementKills=events.filter(e=>e.type==='destroy'&&stage8.emplacementDeployments?.some(d=>d.units.some(u=>u.id===e.id)));
  assert.deepEqual(['abyss-a','abyss-b','abyss-c'].map(id=>field[id]?.count),[8,13,14]);
  assert.equal(field['abyss-c-emplacements']?.count??0,emplacementKills.length);
  assert.equal(r.kills,36+squadronKills.length+emplacementKills.length);assert.equal(new Set(squadronKills).size,squadronKills.length);
  assert.equal(r.ledger.gross,530000+1800*emplacementKills.length);
  assert.ok(peak<=cap+1e-6,peak);
  assert.ok(bossPeak<=cap+1e-6,bossPeak);
  assert.equal(r.ledger.valves,30000);assert.equal(r.ledger.supply,25000);
  assert.ok(moments.every(m=>m.delta!=null&&(m.chainOf?m.delta>=.2&&m.delta<=1:Math.abs(m.delta)<=2)),
    JSON.stringify(moments));
  assert.ok(defeatDelay>=0&&defeatDelay<=3,defeatDelay);
  assert.ok(dive.ap<=retreatAP&&dive.ap>0,dive.ap);
  assert.ok(report.threeWaySeconds>=20,report.threeWaySeconds);
  assert.ok(left.voice>=ends[7].time&&starts[7].time<left.voice);
  assert.ok(soloDelay>=.2&&soloDelay<=1,soloDelay);
  assert.ok(retreatOrder.request<=retreatOrder.start&&retreatOrder.start<=dive.voice);
  assert.ok(starts[6].stageTime<=dive.time,starts[6].stageTime-dive.time);
  assert.ok(events.some(e=>e.type==='abyssRelease'));
  assert.ok(events.some(e=>e.type==='abyssCrossfire'&&e.id===deepId&&e.target===qwenId));
  assert.ok(events.some(e=>e.type==='abyssCrossfire'&&e.id===qwenId&&e.target===deepId));
  assert.ok(crossfireDamage>0);
  assert.ok(Object.values(rivalry).every(rival=>rival.ratio>=.10&&rival.ratio<=.20),JSON.stringify(rivalry));
  assert.ok(Object.values(rivalry).every(rival=>rival.ratio>=.15&&rival.ratio<=.17),JSON.stringify(rivalry));
  assert.ok(!events.some(e=>e.type==='abyssShield'));
  assert.ok(report.duel.seconds>=80&&report.duel.seconds<=220,report.duel.seconds);
  assert.ok(centerError<=2,centerError);
  assert.ok(gaps.every(gap=>gap.seconds<=10),JSON.stringify(gaps));
  if(fast)assert.ok(r.stats.received>=a.maxHp*.30,r.stats.received/a.maxHp);
  assert.ok(events.filter(e=>e.type==='abyssAggro'&&e.id===qwenId).every((e,i,list)=>
    i===0||e.time-list[i-1].time>=2.5-1e-8||e.time>=r.abyss.diveAt));
  assert.ok(events.some(e=>e.type==='abyssBits'&&e.kind==='allrange'&&e.count===6));
  assert.ok(events.some(e=>e.type==='abyssAggro'&&e.target==='player'&&e.pressure>=640));
  assert.ok(events.some(e=>e.type==='abyssSupply'&&(e.ap>0||e.kits>0)));
}
test('chapter 8 chapter-entry equipment clears the field and bosses, collecting all bonuses',()=>sortie('factory'));
test('chapter 8 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 8 short booster route ties the action to every call',()=>sortie('shortest'));
