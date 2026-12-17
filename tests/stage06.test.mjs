import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {stage6,borderArena,borderRules,bannerIntersection,shieldActive} from '../dist/src/raven/stage06.mjs';
import {advanceCollapse,borderPoint,bannerStations,collapseStations,collapseWarning,exitLine,observation,station} from '../dist/src/raven/border-layout.mjs';
import {ContractSortie,outfit,salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {act1Summary,act2BriefingAvailable,arenaAvailable,arenaPurse,borderReport,freshProfile,loadProfile,mailbox,
  markAct1Shown,markMailRead,partForSale,purchase,saveKey,settle,upgrade} from '../dist/src/raven/profile.mjs';
import {catalog,sixthShop} from '../dist/src/raven/parts.mjs';
import {archiveList,benchRows} from '../dist/src/raven/bench.mjs';
import {arenaRoster,mails,radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center} from '../dist/src/engine/space.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {missionChecklist} from '../dist/src/engine/mission-checklist.mjs';
import {collectThreats,threatDisplay} from '../dist/src/engine/threats.mjs';
import {returnFlight,tick,place,damage} from './stage01-fixture.mjs';
import {borderPilot} from './border-pilot.mjs';

const get=(r,id)=>r.units.find(u=>u.id===id);
const pose=(r,s,x=0,lift=0)=>{place(r,borderPoint(s,x,lift));tick(r,2);};
const debut=()=>Object.assign(freshProfile(),{clearedStages:[1,2,3,4,5],credits:780000,b:300});
const fitted=()=>{
  const p=debut();
  Object.assign(p.assembly,{ra:'cp-01',la:'jb-06',rs:'grn-04',legs:'kv-01',core:'cr-04',generator:'ctx-64k',fcs:'att-l1'});
  Object.assign(p.up,{atk:2,def:1});
  return outfit(p);
};
const launch=(frame=fitted())=>new ContractSortie(stage6,frame);
const duo=r=>{pose(r,621);pose(r,1102);pose(r,1212,27);return r;};
const wait=(r,when,n=10000)=>{for(let f=0;f<n&&!when()&&r.status==='active';f++)tick(r,1);assert.ok(when(),[r.time,r.reason,[...r.zones]]);};

test('each border terminal powers its matching projectile barrier and all three pay one bonus',()=>{
  const r=launch();
  assert.equal(r.units.filter(u=>u.type==='cookie').length,6);
  assert.equal(r.units.filter(u=>u.type==='spell').length,4);
  for(const s of bannerStations){
    const {z,height}=borderPoint(s);
    const a={x:0,y:height+4,z:z+2},b={...a,z:z-2};
    assert.equal(bannerIntersection(r,a,b),.5);
    assert.equal(r.trace(a,b,[],0,'player').pos.z,z);
    assert.equal(r.trace(a,b,[],0,'enemy').pos.z,b.z);
    assert.equal(bannerIntersection(r,{...a,y:a.y+20},{...b,y:b.y+20}),Infinity);
    assert.equal(bannerIntersection(r,{...a,x:38},{...b,x:38}),Infinity);
  }
  for(let n=1;n<=3;n++){
    damage(r,'cookie-terminal-'+n);tick(r);
    assert.equal(r.ledger.terminals,n===3?24000:0);
    for(const [i,s] of bannerStations.entries()){
      const {z,height}=borderPoint(s),a={x:0,y:height+3,z:z+2},b={...a,z:z-2};
      assert.equal(bannerIntersection(r,a,b),i<n?Infinity:.5);
    }
  }
  const {z,height}=borderPoint(bannerStations[0]);
  assert.equal(bannerIntersection(r,{x:0,y:height+3,z:z+2},{x:0,y:height+3,z:z-2}),Infinity);
});

test('observation is a guarded dwell with no targetable craft and persists through the courtyard anchor',()=>{
  const r=launch();
  pose(r,621);assert.equal(r.checkpointId,'border-b-checkpoint');
  pose(r,observation.s,observation.x);tick(r,100);
  assert.equal(r.ledger.observation,0);
  damage(r,'pod-spell-1');damage(r,'pod-spell-2');tick(r,100);
  assert.equal(r.ledger.observation,30000);
  assert.ok(r.comms.scheduled.has('raven-s06-t03'));
  assert.ok(!r.units.some(u=>u.type==='observation'));
  pose(r,1102);assert.equal(r.checkpointId,'border-c-checkpoint');
  const retry=new ContractSortie(stage6,fitted(),checkpointRecord(r));
  assert.equal(retry.ledger.observation,30000);
});

test('Aegis guards the front and yields to flanks, blast and CP-01 with a 6,320 mission AP floor',()=>{
  const r=duo(launch()),u=get(r,'hyperclova'),p=center(u);
  u.yaw=0;
  const front={...p,z:p.z-20},back={...p,z:p.z+20},side={...p,x:p.x+20};
  const shot=(src,action='burst',slot=undefined,amount=1000)=>{
    const start=u.hp;
    r.hit(u,amount,0,'player',p,1,action,src,{slot});
    return start-u.hp;
  };
  assert.equal(shot(front),150);
  assert.equal(u.shieldFlash.at,r.time);
  assert.ok(Math.abs(u.shieldFlash.z-(u.z-5.1))<1e-8);
  assert.equal(shot({...front,x:p.x+20*Math.sqrt(3)},'beam',undefined,100),15);
  assert.equal(shot(back),1000);
  assert.equal(shot(side,'beam'),1000);
  assert.equal(shot(front,'nova'),1000);
  const beforeBlast=u.hp;
  r.detonate({owner:'player',style:'nova',damage:1000,impact:0,vx:0,vy:-1,vz:0,weapon:{blastRadius:21,directHit:1}},
    {pos:{x:u.x,y:u.y+.5,z:u.z-7}});
  assert.ok(beforeBlast-u.hp>500);
  assert.equal(shot(front,'pulse',0),1080);
  assert.equal(u.impact,780);
  assert.ok(Math.abs(u.interferenceUntil-r.time-borderRules.shield.interferenceSeconds)<1e-8);
  assert.equal(shieldActive(r,u),false);
  tick(r,40);
  assert.equal(shieldActive(r,u),true);
  shot(back,'beam',undefined,1e6);
  assert.equal(u.hp,6320);assert.equal(u.shieldBroken,true);
  assert.equal(shot(back),0);
  assert.equal(u.hp,6320);
});

test('either defeat order starts the same descent and unlocks escape from the plaza',()=>{
  for(const first of ['mistral','hyperclova']){
    const r=duo(launch());
    damage(r,first);tick(r,120);
    assert.ok(!get(r,'c01'));
    const second=first==='mistral'?'hyperclova':'mistral';
    damage(r,second);
    wait(r,()=>r.duoCut);
    assert.equal(r.cinematic,r.duoCut);
    tick(r,1,{...idleInput(),skipCinematic:true});
    assert.equal(r.cinematic,r.borderFilm);
    assert.ok(r.dropAt-r.duoDefeatedAt<=.5);
    const start={x:r.actor.x,z:r.actor.z,yaw:r.view.yaw};
    tick(r,60,{...idleInput(),z:1,lookX:.12,ab:true});
    assert.deepEqual({x:r.actor.x,z:r.actor.z,yaw:r.view.yaw},start);
    wait(r,()=>r.escape);
    assert.ok(get(r,'c01'));
    assert.ok(r.escape.startRange>=200&&r.escape.startRange<=400);
    assert.equal(r.actor.z,start.z,'escape begins before any movement toward the runway');
    const order=[...r.comms.scheduled].filter(id=>/t(09|10|11)$/.test(id));
    assert.deepEqual(order,['raven-s06-t09','raven-s06-t10','raven-s06-t11']);
    pose(r,1652);assert.equal(r.checkpointId,'border-d-checkpoint');
    damage(r,'c01');assert.equal(get(r,'c01').hp,99999);
  }
});

test('incineration warns, sweeps, fractures the deck and restores a fresh escape on checkpoint retry',()=>{
  const r=duo(launch());
  damage(r,'mistral');damage(r,'hyperclova');
  wait(r,()=>r.zones.has('border-runway-open'));
  pose(r,1652);
  wait(r,()=>!!r.escape.beam);
  const beam=r.escape.beam,ap=r.actor.hp;
  assert.ok(beam.fire-r.time>=2&&!beam.ignited);
  pose(r,Math.max(1685,beam.s+22));
  wait(r,()=>beam.ignited);
  assert.equal(r.actor.hp,ap);
  assert.ok(r.escape.chunks.flat().some(Number.isFinite));
  place(r,borderPoint(1730,36,-19));tick(r,3);
  assert.equal(r.status,'lost');assert.match(r.reason,/추락/);
  const retry=new ContractSortie(stage6,fitted(),checkpointRecord(r));
  tick(retry,2);
  assert.equal(retry.status,'active');
  assert.equal(retry.checkpointId,'border-d-checkpoint');
  assert.equal(retry.escape.chunks.flat().filter(Number.isFinite).length,0);
  assert.match(retry.scanLabel.text,/^탈출 0:30$/);
  const rows=missionChecklist(retry);
  assert.equal(rows.find(row=>row.state==='active').id,'terminals');
  assert.deepEqual(retry.stage.mission.hudChecklist(retry,rows),[{
    id:'exit',label:'탈출 · 활주로 출구',state:'active',current:0,total:1,
  }]);
  assert.equal(retry.ledger.terminals,0);
  const c=get(retry,'c01');
  const lamp=(x,z)=>{
    Object.assign(c,{x:retry.actor.x+x,z:retry.actor.z+z,dangerLamp:true});
    retry.threats=collectThreats(retry);
    return retry.stage.mission.edgeAlert(retry,threatDisplay(retry,'minimal'));
  };
  const rear=lamp(0,116),near=lamp(0,80),left=lamp(-50,80),right=lamp(50,80);
  assert.deepEqual([rear.sector,near.sector,left.sector,right.sector],['rear','rear','leftRear','rightRear']);
  assert.ok(near.power>rear.power);
  assert.equal(lamp(0,-80),null);
});

function escapeWithDefaultGear(timeline){
  const r=launch(outfit(freshProfile())),events=watchEscape(r);
  recordEscapeRadio(r,timeline);
  duo(r);
  damage(r,'mistral');damage(r,'hyperclova');
  for(let n=0;n<6000&&get(r,'mistral').hp>0;n++)r.comms.advance(1/60);
  assert.equal(get(r,'mistral').hp,0);
  wait(r,()=>r.borderFilm);
  assert.ok(r.dropAt-r.duoDefeatedAt<=1.95);
  assert.ok(!r.bosses.some(u=>u.id==='hyperclova'));
  tick(r,1,{...idleInput(),skipCinematic:true,z:1});
  assert.equal(r.cinematic,null);
  assert.ok(r.escape&&r.comms.onAir);
  return {r,events};
}

function runEscape(acceptedHits,slow=false){
  const radio=[],{r,events}=escapeWithDefaultGear(radio),a=r.actor,c=get(r,'c01'),pilot={},hits=[],samples=[];
  const start=station(a.z),{startRange,seconds}=r.escape,dt=1/60;
  let previous=start,previousBeam,acceptedBeam,minRange=startRange,peakBoost=0,rearAlert=false;
  const range=()=>Math.hypot(a.x-c.x,a.z-c.z);
  function sample(){
    samples.push({time:r.time-r.escape.start,s:station(a.z),range:range(),spiderLead:station(c.z)-station(a.z),speed:a.speedMps});
  }
  for(let n=0;n<3600&&!r.combatComplete&&r.status==='active';n++){
    const age=r.time-r.escape.start,beam=r.escape.beam,input=borderPilot(r,pilot,borderPoint);
    previous=station(a.z);
    if(beam&&beam!==previousBeam&&hits.length<acceptedHits&&beam.s>1880&&beam.s<2250)acceptedBeam=beam;
    previousBeam=beam;
    if(beam&&beam===acceptedBeam&&!beam.hit){
      // Steer into the fixed telegraph using the same inputs as an evasion.
      input.x=Math.max(-.55,Math.min(.55,(beam.x-a.x)*.16));input.z=1;
      input.fly=input.qb=input.ab=false;
      const travel=(beam.fire-r.time)*-a.travelVelocity.z;
      if(a.ab&&(beam.s-previous<travel-9||Math.abs(a.x-beam.x)>4))input.z=-1;
    }
    // The deliberate-hit route pilots at inspection speed after a strike.
    // Throttling here is a pilot choice, so the run still exercises the deadline.
    if(hits.length&&age-hits.at(-1).time<8.2){
      input.x*=.35;input.z=a.ab?-1:input.z*.35;input.ab=input.qb=false;
    }
    if(slow&&age>23.1&&age<29.8){
      input.ab=false;
      input.x*=.75;input.z=a.ab?-1:input.z*.57;
    }
    if(n%120===0)sample();
    if(c.dangerLamp&&station(c.z)-previous< -Math.abs(c.x-a.x)/Math.sqrt(3))rearAlert=true;
    const hp=a.hp;
    r.step(salvoTrigger(r,input),dt);
    if(a.ab||a.qb>0)peakBoost=Math.max(peakBoost,a.speedMps);
    minRange=Math.min(minRange,range());
    if(a.hp<hp)hits.push({time:r.time-r.escape.start,s:station(a.z),damage:hp-a.hp,range:range()});
  }
  sample();
  const elapsed=r.time-r.escape.start,spare=r.escape.seconds-elapsed,s=station(a.z);
  if(r.combatComplete){
    returnFlight(r);
    assertFullRadio(radio);
    assertHandoff(events,radio,true);
  }
  return {start,startRange,seconds,elapsed,spare,complete:!!r.combatComplete,reason:r.reason,previous,s,
    minRange,peakBoost,rearAlert,hits,samples,events,radio};
}

test('the runway exit clears on the first crossing with default gear and continuous flight inputs',async()=>{
  const basic=runEscape(0),oneHit=runEscape(1),twoHits=runEscape(2),slow=runEscape(0,true);
  assert.ok(basic.complete,JSON.stringify(basic));
  assert.ok(basic.previous<exitLine&&basic.s>=exitLine);
  assert.equal(basic.hits.length,0);
  assert.ok(basic.spare>=6&&basic.spare<=8,JSON.stringify(basic));
  assert.equal(oneHit.hits.length,1,JSON.stringify(oneHit.events.filter(e=>e.type==='runwayBeam')));
  assert.ok(oneHit.complete&&oneHit.spare<4,JSON.stringify({oneHit:[oneHit.spare,oneHit.hits],twoHits:[twoHits.spare,twoHits.hits]}));
  assert.equal(twoHits.hits.length,2);
  assert.ok(!twoHits.complete&&twoHits.reason.includes('제한 시간'));
  assert.equal(slow.hits.length,0);
  assert.ok(slow.rearAlert&&slow.minRange<basic.minRange-12);
  for(const run of [basic,oneHit,twoHits,slow])assert.ok(run.peakBoost<=43.4+1e-8);
  const out=new URL('../out/project-raven-review/stage06-escape-d/',import.meta.url);
  await mkdir(out,{recursive:true});
  await writeFile(new URL('default-gear-escape.json',out),JSON.stringify({basic,oneHit,twoHits,slow},null,2)+'\n');
});

test('the advance fracture warns for 1.5 seconds and removes only the left lane',()=>{
  const r=duo(launch());
  damage(r,'mistral');damage(r,'hyperclova');
  wait(r,()=>r.zones.has('border-runway-open'));
  pose(r,1652);
  pose(r,advanceCollapse.trigger+1,advanceCollapse.x);
  const {row,piece}=advanceCollapse,s=collapseStations(row)[piece];
  const fall=r.escape.chunks[row][piece];
  assert.ok(s>station(r.actor.z));
  assert.ok(fall-r.time>=collapseWarning-1/60-1e-8);
  const point=x=>{const p=borderPoint(s,x);return {...p,y:p.height};};
  assert.equal(r.stage.supportHeight(point(-7.5)),point(-7.5).height);
  wait(r,()=>r.time>fall);
  assert.ok(r.stage.supportHeight(point(-7.5))<point(-7.5).height-100);
  assert.equal(r.stage.supportHeight(point(7.5)),point(7.5).height);
});

test('the incinerator damages a grounded hull once per sweep and the deadline stops a stalled escape',()=>{
  const r=duo(launch());
  damage(r,'mistral');damage(r,'hyperclova');
  wait(r,()=>r.zones.has('border-runway-open'));
  pose(r,1652);
  place(r,borderPoint(1930));
  wait(r,()=>!!r.escape.beam);
  const beam=r.escape.beam,ap=r.actor.hp;
  place(r,borderPoint(beam.s,beam.x>=0?-9:9));
  wait(r,()=>beam.ignited);
  assert.equal(r.actor.hp,ap);
  place(r,borderPoint(beam.s,beam.x));
  tick(r,1,{...idleInput(),ab:true});
  wait(r,()=>beam.hit);
  assert.ok(r.actor.hp<ap);
  assert.equal(r.actor.abPhase,'charge');
  const once=r.actor.hp;
  wait(r,()=>r.escape.beam===null);
  assert.equal(r.actor.hp,once);assert.equal(r.actor.abPhase,'burn');
  tick(r,1,{...idleInput(),ab:true});assert.equal(r.actor.abPhase,'recover');
  pose(r,2288);
  for(let n=0;n<3800&&r.status==='active';n++)tick(r,1);
  assert.equal(r.status,'lost');
  assert.match(r.reason,/제한 시간/);
});

test('act 1 mail, completion and both arena rewards survive old profiles and receipt replay',()=>{
  const p=debut(),storage={getItem:()=>JSON.stringify(p)};
  p.contracts[1].clears=1;
  // S12-A: the act 2 mails (after chapter 12) share the box; every mail is locked here.
  assert.deepEqual(mailbox(p).map(m=>[m.unlocked,m.read]),Array(mails.length).fill([false,false]));
  assert.equal(markMailRead(p,mails[0].id),false);
  assert.equal(markAct1Shown(p),false);
  assert.deepEqual(loadProfile({getItem:()=>JSON.stringify({version:1,clears:1})}).readMails,[]);
  assert.equal(arenaAvailable(p,11),false);assert.equal(arenaAvailable(p,10),false);
  const r=borderReport({id:'border-receipt',flags:{terminals:true,observation:true},bounty:98000,time:123,
    ammoCost:38000,stats:{ap:11000},p:{ap:11000,kits:3},kills:14});
  assert.equal(r.gross,444000);assert.equal(r.net,406000);
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.b,300);
  assert.equal(act1Summary(p).complete,true);
  assert.deepEqual(mailbox(p).filter(m=>m.after==='stage06').map(m=>[m.unlocked,m.read]),Array(4).fill([true,false]));
  assert.ok(mailbox(p).filter(m=>m.after!=='stage06').every(m=>!m.unlocked),'act 2 mails stay locked after chapter 6');
  assert.ok([7,8,9,10,11,12].every(n=>act2BriefingAvailable(p,n)));
  assert.equal(act2BriefingAvailable(p,13),false);
  assert.equal(markMailRead(p,mails[0].id),true);
  assert.equal(markMailRead(p,mails[0].id),false);
  assert.equal(markAct1Shown(p),true);assert.equal(markAct1Shown(p),false);
  assert.equal(mailbox(loadProfile(storage))[0].read,true);
  assert.equal(act1Summary(loadProfile(storage)).shown,true);
  assert.equal(sixthShop.length,10);
  assert.equal(partForSale(p,catalog['gr-04']),false);
  assert.equal(partForSale(p,catalog['os-tc']),false);
  for(const rank of [11,10]){
    const e=arenaRoster.find(e=>e.rank===rank),a={arenaRank:rank,id:'new-'+rank};
    assert.equal(arenaAvailable(p,rank),true);
    assert.equal(arenaPurse(p,e),e.credits);
    assert.equal(settle(p,a),true);assert.equal(settle(p,a),false);
    assert.equal(arenaPurse(p,e),0);
    assert.equal(settle(p,{...a,id:'replay-'+rank}),true);
  }
  assert.equal(p.b,600);assert.equal(p.credits,1311000);
  const pay=act1Summary(p).totalCredits;
  assert.ok(pay>=1311000);
  assert.equal(purchase(p,'gr-04'),true);assert.equal(purchase(p,'os-tc'),true);
  assert.equal(upgrade(p,'atk'),true);
  assert.ok(p.credits<1311000);
  assert.equal(act1Summary(p).totalCredits,pay,'spending does not shrink the act 1 pay total');
  assert.equal(act1Summary(loadProfile(storage)).totalB,600);
});

test('C-11 and B-10 rewards appear in OS tuning and the archive',()=>{
  const p=debut();
  assert.equal(benchRows('os',undefined,p).find(r=>r.action==='tune/quickTurn')?.disabled,true);
  Object.assign(p.unlocks,{meleeTuning:true,quickTurn:true,archive11:true,archive10:true});
  for(const key of ['meleeTuning','quickTurn'])assert.equal(benchRows('os',undefined,p).find(r=>r.action==='tune/'+key)?.value,'켜짐');
  assert.deepEqual(archiveList(p).map(a=>a.id).filter(id=>id===11||id===10),[11,10]);
});

test('6차 파츠의 실제 프레임 능력, 쌍발, 탄창, 방패와 터미널 아머',()=>{
  const p=debut();
  Object.assign(p.assembly,{ra:'bz-05',la:'jb-07',rs:'lr-03',ls:'gr-04',legs:'qd-02',core:'cr-05',
    arms:'ar-05',os:'os-tc',generator:'ctx-512k'});
  const frame=outfit(p),r=launch(frame),a=r.actor;
  assert.equal(frame.ap,17400);assert.equal(frame.en,4400);assert.equal(frame.restartFraction,.65);
  assert.equal(frame.stats.payload,72000);assert.equal(frame.stats.output,1.2);
  assert.deepEqual(frame.weapons.map(w=>w.projectiles),[1,2,2,1]);
  assert.equal(r.mounts[0].loaded,3);assert.equal(frame.weapons[0].damage,1180);
  r.releaseRound(3);
  const front={...center(a),z:a.z-20};
  const impact=(amount,src=front)=>r.hit(a,amount,0,'enemy',center(a),1,'beam',src);
  impact(1000);assert.equal(a.hp,17400-68);
  tick(r,20);impact(1000);assert.equal(a.hp,17400-68-213);
  impact(1000,{...front,z:a.z+20});assert.equal(a.hp,17400-68-213-850);
  impact(1e6);assert.equal(a.hp,1);
  impact(1e6);assert.equal(a.hp,1);
  tick(r,301);impact(1000);assert.equal(a.hp,0);
});

test('C-11 tuning increases melee damage and rear quick boost reverses the heading',()=>{
  const p=debut(),base=outfit(p);
  Object.assign(p.unlocks,{meleeTuning:true,quickTurn:true});
  const frame=outfit(p),r=launch(frame);
  assert.equal(frame.weapons[1].damage,base.weapons[1].damage*1.15);
  assert.equal(frame.weapons[0].damage,base.weapons[0].damage);
  tick(r,1,{...idleInput(),z:-1,qb:true});
  assert.ok(Math.abs(Math.abs(r.actor.yaw)-Math.PI)<1e-8);
  p.osTuning.quickTurn=false;
  const off=launch(outfit(p));
  tick(off,1,{...idleInput(),z:-1,qb:true});
  assert.equal(off.actor.yaw,0);
});

test('chapter 6 clears by input with spaced transmissions, then flies freely and holds to return',async()=>{
  const r=launch(),state={optional:true},timeline=[],events=watchEscape(r);
  recordEscapeRadio(r,timeline);
  for(let n=0;n<15000&&!r.combatComplete&&r.status==='active';n++)tick(r,1,borderPilot(r,state,borderPoint));
  assert.ok(r.combatComplete,JSON.stringify({s:station(r.actor.z),x:r.actor.x,time:r.time,reason:r.reason,
    ap:r.actor.hp,mounts:r.shots,zones:[...r.zones],duo:r.units.filter(u=>u.spec.boss).map(u=>[u.id,u.hp])}));
  assert.ok(r.time-r.escape.start<r.escape.seconds);
  assert.equal(r.ledger.terminals,24000);
  assert.equal(r.ledger.observation,30000);
  const s=station(r.actor.z);
  tick(r,30,{...idleInput(),z:1});
  assert.ok(station(r.actor.z)>s+5);
  assert.equal(r.status,'active');
  returnFlight(r);
  assertFullRadio(timeline);
  const starts=timeline.filter(e=>e.type==='start');
  assert.deepEqual(starts.filter(e=>/t(01|02|03|04|09|10|11|12|13)$/.test(e.id)).map(e=>e.id),
    ['s06-t01','s06-t02','s06-t03','s06-t04','s06-t09','s06-t10','s06-t11','s06-t12','s06-t13']);
  assert.equal(new Set(starts.map(e=>e.id)).size,starts.length);
  assertHandoff(events,timeline);
  for(let i=0;i<timeline.length;i+=2){
    assert.equal(timeline[i+1].type,'finish');
    assert.equal(timeline[i+1].id,timeline[i].id);
    assert.ok(timeline[i+1].time>=timeline[i].time);
    if(i+2<timeline.length)assert.ok(timeline[i+2].time-timeline[i+1].time>=.62-1e-8);
    assert.deepEqual(timeline[i].pages,radioLines.find(c=>c.id===timeline[i].id).pages);
    assert.ok(timeline[i].pages.every(p=>/[.!?…]$/.test(p)));
  }
  // Captions split the recorded script into pages; they never reword it.
  for(const line of radioLines.filter(c=>c.pages))assert.equal(line.pages.join(' '),line.text,line.id);
  await writeEscapeTimeline('input',events,timeline);
});

test('escape transmission follows live and queued chatter and keeps the minimum gap',()=>{
  const r=duo(launch()),calls=[];
  r.comms.observe=(type,c,time)=>calls.push([type,c.key,time]);
  for(let i=0;i<60*60&&r.comms.onAir?.key!=='s06-t04';i++)r.comms.advance(1/60);
  assert.equal(r.comms.onAir?.key,'s06-t04');
  const waiting=r.comms.queue.map(c=>c.key);
  r.radio('s06-t12');
  while(r.comms.busy&&r.comms.onAir?.key!=='s06-t12')r.comms.advance(1/60);
  assert.ok(!r.comms.queue.some(c=>c.skippable));
  assert.deepEqual(calls.slice(-(2+waiting.length*2)).map(([type,key])=>[type,key]),[
    ['finish','s06-t04'],...waiting.flatMap(key=>[['start',key],['finish',key]]),['start','s06-t12'],
  ]);
  assert.ok(calls.at(-1)[2]-calls.at(-2)[2]>=.62-1e-8);
});

function assertFullRadio(timeline){
  const authored=radioLines.filter(line=>line.stage===6).map(line=>line.id);
  assert.deepEqual(timeline.filter(e=>e.type==='start').map(e=>e.id),authored);
  assert.deepEqual(timeline.filter(e=>e.type==='finish').map(e=>e.id),authored);
  assert.ok(!timeline.some(e=>e.type==='interrupt'||e.type==='finish'&&e.time+1e-8<e.voiceEnd));
}
function recordEscapeRadio(r,timeline){
  r.comms.observe=(type,c,time)=>timeline.push({type,id:c.key,time,flightTime:r.flightTime??r.time,
    voiceEnd:c.start+c.duration,pages:c.pages?.map(p=>p.text)});
}
async function writeEscapeTimeline(label,events,radio,flight){
  const out=new URL('../out/project-raven-review/stage06-escape-d/',import.meta.url);
  await mkdir(out,{recursive:true});
  await writeFile(new URL(`timeline-${label}.json`,out),JSON.stringify({events,radio,flight},null,2)+'\n');
  const standardOut=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
  await mkdir(standardOut,{recursive:true});
  const name=label==='input'?'timeline-stage06.json':'timeline-stage06-accelerated.json';
  await writeFile(new URL(name,standardOut),JSON.stringify(radio,null,2)+'\n');
}
function watchEscape(r){
  const events=[],emit=r.emit.bind(r);
  r.emit=(type,e={})=>{
    if(type==='zone'&&['border-duo-complete','border-landed','border-clear'].includes(e.id)||
      type==='radio'&&e.key==='s06-t12'||
      ['borderDescent','borderEscape','borderBeamWarning','runwayBeam','missionComplete','end'].includes(type)){
      events.push({type,id:type==='zone'?e.id:type==='radio'?e.key:undefined,time:r.flightTime??r.time,radioTime:r.comms.time,
        station:station(r.actor.z),x:r.actor.x,y:r.actor.y,aim:e.station,beamX:r.escape?.beam?.x,
        seconds:e.seconds,caption:r.comms.onAir?.key??null});
    }
    emit(type,e);
  };
  return events;
}
function assertHandoff(events,timeline,skipped=false){
  const [duo,descent,land,escape,queued,warning,beam]=events;
  assert.deepEqual(events.slice(0,7).map(e=>e.id??e.type),
    ['border-duo-complete','borderDescent','border-landed','borderEscape','s06-t12','borderBeamWarning','runwayBeam']);
  assert.ok(descent.time-duo.time<=1.95&&warning.time-land.time<=3,JSON.stringify({duo,descent,land,escape,warning}));
  assert.ok(land.time<=escape.time&&escape.time<warning.time&&warning.time<beam.time);
  const [t10,t11,t12]=['10','11','12'].map(id=>timeline.find(e=>e.type==='start'&&e.id==='s06-t'+id));
  assert.ok(t10.time<t11.time&&t11.time<t12.time);
  assert.equal(queued.time,escape.time);
  assert.ok(t12.time>escape.radioTime);
  const t12finish=timeline.find(e=>e.type==='finish'&&e.id===t12.id);
  const result=events.find(e=>e.type==='end');
  assert.equal(events.find(e=>e.id==='border-clear').time,events.find(e=>e.type==='missionComplete').time);
  assert.ok(t12finish.time>=t12.voiceEnd&&t12finish.time<result.radioTime);
  assert.equal(result.caption,null);
}

test('accelerated combat and early exit with full booster inputs preserve all chapter 6 takes',async()=>{
  const p=debut();
  Object.assign(p.assembly,{booster:'tps-04',generator:'ctx-512k',core:'cr-05'});
  const r=launch(outfit(p)),timeline=[],events=watchEscape(r);
  let mistralAt;
  recordEscapeRadio(r,timeline);
  const emit=r.emit.bind(r);
  r.emit=(type,e={})=>{
    if(type==='destroy'&&e.id==='mistral')mistralAt=r.comms.time;
    emit(type,e);
  };
  pose(r,621);
  duo(r);
  assert.equal(r.ledger.observation,0);
  const hitAt=r.comms.time;
  damage(r,'mistral');damage(r,'hyperclova');
  assert.equal(get(r,'mistral').hp,0);
  assert.ok(r.comms.scheduled.has('raven-s06-t08'));
  wait(r,()=>r.duoCut);
  assert.equal(mistralAt,hitAt);
  const forward={...idleInput(),z:1};
  for(let n=0;n<1600&&!r.borderFilm;n++){
    const s=station(r.actor.z),lane=s<1380?27:7.5,x=Math.max(-.5,Math.min(.5,(lane-r.actor.x)*.09));
    tick(r,1,{...forward,x,z:s<1480?1:0,skipCinematic:true});
  }
  assert.ok(r.borderFilm&&r.dropAt-r.duoDefeatedAt<=.5);
  tick(r,1,{...forward,skipCinematic:true});
  assert.ok(r.escape);
  let previous,runwayApproachAt,peak=0;
  for(let n=0;n<2000&&!r.combatComplete&&r.status==='active';n++){
    previous=station(r.actor.z);
    if(previous>=1450)runwayApproachAt??=r.time;
    const a=r.actor,beam=r.escape.beam;
    const lane=previous<1360?27:7.5, yaw=Math.atan2(lane-a.x,55);
    tick(r,1,{...forward,lookX:Math.max(-.09,Math.min(.09,yaw-r.view.yaw)),
      ab:a.abPhase==='idle'&&a.en>a.maxEn*.25,
      fly:beam&&beam.fire-r.time<.5&&beam.s-previous<25&&beam.s-previous>0});
    if(a.ab||a.qb>0)peak=Math.max(peak,a.speedMps);
  }
  const atExit=station(r.actor.z),c=get(r,'c01'),stop=[c.x,c.y,c.z,c.gait];
  assert.ok(r.combatComplete&&previous<exitLine&&atExit>=exitLine,JSON.stringify({previous,atExit,reason:r.reason,events}));
  assert.ok(peak>43.3&&peak<=43.4+1e-8);
  const elapsed=r.time-r.escape.start;
  assert.ok(elapsed<r.escape.seconds&&r.time-runwayApproachAt<=22,
    JSON.stringify({elapsed,fromApproach:r.time-runwayApproachAt}));
  assert.equal(r.clearPresentationReady,false);
  assert.equal(r.interaction.action,'return');
  assert.ok(!r.escape.beam&&!c.dangerLamp&&c.departed);
  tick(r,60,{...forward,interactHeld:true});
  assert.ok(r.returnRequested&&r.status==='active'&&station(r.actor.z)>atExit+5);
  assert.deepEqual([c.x,c.y,c.z,c.gait],stop);
  assert.ok(!r.clearPresentationReady);
  wait(r,()=>r.clearPresentationReady);
  assert.equal(r.comms.onAir,null);
  assert.equal(r.status,'active');
  returnFlight(r);
  assertFullRadio(timeline);
  assertHandoff(events,timeline,true);
  await writeEscapeTimeline('fastest-boost',events,timeline,{previous,atExit,peak,elapsed,spare:r.escape.seconds-elapsed});
});

test('C-11 and B-10 are both winnable through pilot inputs',()=>{
  for(const e of arenaRoster.filter(e=>[11,10].includes(e.rank))){
    const r=new ContractSortie(borderArena(e,e.credits),fitted()),state={};
    for(let n=0;n<3600&&!r.combatComplete&&r.status==='active';n++)tick(r,1,borderPilot(r,state,borderPoint));
    assert.ok(r.combatComplete,e.name);assert.equal(r.ledger.net,e.credits);
    returnFlight(r);
  }
});
