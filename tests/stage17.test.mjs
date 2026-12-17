import {hasMood,hasTake} from './runtime-assets.mjs';
// S17 chapter 17 · 고립된 연구소 구출 작전 (3막, wave defence). Script, lanes and portraits (the METR purge enforcer reuses the
// original regulation drone portrait, P-13 (b)), gates and pay (+100B), the layout (the 480 m sanctuary on the cliff, the glass
// domes solid where they are drawn), the waves (18 + 3, 24 + 4, the enforcer + 10), the dome's durability (0 fails the
// chapter, the restart begins that wave), Sonnet's withdrawal (not a failure, the bonus lost), the PURGE-07 frame (one
// definition), the charge -> body block -> overheat cycle (the beam line against the frame, the dome untouched, the warned
// charge), the unbroken beam, the EMP data slot, the damage window, three input-only sorties with every call on its event.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage17,rescueMarks,waveRules} from '../dist/src/raven/stage17.mjs';
import {domeRules,empBreak,onLine,purgeDamage,purgeId,rescueEnemies,sonnetId,sonnetRules,sonnetShare} from '../dist/src/raven/rescue-combat.mjs';
import {muzzleOf,purgeCentre,purgeFrame,purgeModel,purgeRules,purgeSize} from '../dist/src/raven/purge-kit.mjs';
import {capHeight,coast,dome,domeAim,domes,groundHeight,inland,labs,limits,sea,start,stations} from '../dist/src/raven/rescue-layout.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {chapterRegistry,contracts,radioLines} from '../dist/src/raven/script.mjs';
import {hullDesigns} from '../dist/src/content/campaign/hulls.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {center,solidAt,terrainHeight} from '../dist/src/engine/space.mjs';
import {SpringArm} from '../dist/src/render/camera-boom.mjs';
import {rescuePilot} from './rescue-pilot.mjs';

const dt=1/60,keys=Array.from({length:9},(_,i)=>'s17-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage17/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['17'];
const tuned={core:'cr-06',ra:'pl-07',la:'jb-11',legs:'lg-05',booster:'tps-10',rs:'lr-05',ls:'lr-03',generator:'ctx-1024k',head:'ecm-01'};
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage17,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const live=(r,id)=>r.units.find(u=>u.id===id&&u.hp>0&&!u.departed);
const spec=await readFile(new URL('../design/stage_17_level_design_spec.md',import.meta.url),'utf8');
const place=(a,p,y)=>{a.x=p.x;a.z=p.z;a.y=y;a.vx=a.vy=a.vz=0;};
const stepUntil=(r,done,seconds,input=()=>idleInput())=>{
  for(let i=0;i<seconds*60&&!done(r);i++)r.step(input(r),dt);
  return done(r);
};
const quiet=r=>{for(const u of r.units)if(u.faction!=='ally'&&u.id!==purgeId){u.hp=0;}};
// Test setup only: waves 1 and 2 behind the pilot, the supply used, PURGE-07 over its station and its duel open.
function duelRun(assembly=chapterKit){
  const r=launch(assembly);
  for(const z of ['rescue-w1-clear','rescue-w2-open','rescue-w2-clear'])r.zones.add(z);
  for(const id of [...rescueMarks.w1Ids,...rescueMarks.w2Ids])r.priorDefeats.add(id);
  quiet(r);
  r.rescue.w1At=r.rescue.w2At=r.rescue.w2ClearAt=r.time;
  for(const k of ['w1-g1','w1-g2','w2-g1','w2-g2','w2-g3'])r.rescue.spawned.add(k);
  r.rescue.supplied=true;r.rescue.heard.add(3);r.rescue.asked.add(3);
  place(r.actor,{x:0,z:200},30);
  assert.ok(stepUntil(r,run=>live(run,purgeId)?.purge?.state==='idle'&&run.rescue.duelAt!=null,40,run=>{quiet(run);return idleInput();}),'PURGE-07 hovers, the duel opens');
  for(const id of rescueMarks.w3Ids)r.priorDefeats.add(id);
  quiet(r);
  return r;
}
const charge=r=>{const u=live(r,purgeId);r.rescue.allowCharge=true;u.purge.next=r.time;
  assert.ok(stepUntil(r,run=>u.purge.state==='charge',12,run=>{quiet(run);return idleInput();}),'a charge starts');return u;};

test('chapter 17 exact script, caption pages, lanes, portraits and moods; nine H3 takes',()=>{
  const authored=[...spec.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===17);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,9);
  const speakers=['소네트','실버핸드','소네트','METR 소거 처분기','소네트','실버핸드','소네트','클로드','실버핸드'];
  const lanes=['ally','ally','ally','hostile','ally','ally','ally','ally','ally'];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.lane,lanes[i]);assert.equal(row.speaker,speakers[i]);
    // P-13 (b): the purge enforcer speaks through the original regulation drone portrait (METR = original look-alikes).
    assert.equal(row.face,{'소네트':'raven-sonnet','클로드':'raven-claude','METR 소거 처분기':'raven-regulation-drone'}[row.speaker]??null);
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
    assert.ok(hasTake(row.id),row.id+' H3 take');
  }
  const c=chapterRegistry.chapters.find(c=>c.number===17);
  assert.equal(c.type,'normal');assert.deepEqual(c.radio.ids,keys);
});

test('chapter 17 opens after chapter 16; registry pay (원안 960,000) and +100B; shop 17 flag; chapter 18 preview',()=>{
  const p=freshProfile();p.clearedStages=Array.from({length:15},(_,i)=>i+1);p.act1Shown=true;p.actsShown=[2];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(17),false);
  p.clearedStages=Array.from({length:16},(_,i)=>i+1);ui=edition.open(storage(p));
  assert.equal(ui.available(17),true);assert.equal(ui.contractState(contracts[16]),'출격 가능');
  const run={id:'rescue-proof',flags:{dome:true,sonnet:true},stats:{ap:20000,repairKits:3},p:{ap:20000,kits:3},bounty:60000,ammoCost:0,time:900,kills:60};
  const r=chapterReport(17,run);
  assert.deepEqual([r.base,r.dome,r.sonnet,r.bounty,r.gross],[800000,55000,45000,60000,960000],'원안 총 960,000 CR');
  assert.equal(chapterReport(17,{...run,id:'rescue-cap',bounty:99000}).bounty,60000,'삭제 드론 격파 수당 ceiling');
  assert.equal(chapterReport(17,{...run,id:'rescue-none',flags:{dome:false,sonnet:false}}).gross,800000+60000);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,100,'+100B on the first clear (아펙스 안전 연구소 감사 데이터)');
  assert.ok(p.unlocks.stage17Shop);assert.equal(freshProfile().unlocks.stage17Shop,false);
  assert.ok(loadProfile(storage({...p,unlocks:{}})).unlocks.stage17Shop);
  // MERGE-S18: chapter 18 is playable now; it opens once chapter 17 is cleared (its own gate: stage18.test.mjs).
  assert.equal(edition.open(storage(p)).contractState(contracts[17]),'출격 가능','chapter 18 opens after 17');
  assert.equal(stage17.mission.earnings({...run,id:'rescue-x'}).base,800000);
});

test('chapter 17 layout: the 480 m sanctuary on the cliff, the sea on three sides, the glass solid where drawn, spawns clear',()=>{
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(r.actor.z-start.z)<.5);assert.equal(r.view.yaw,0);
  // 원안 '지름 480m': labs and wings sit inside a 240 m radius round the dome.
  for(const l of labs)assert.ok(Math.hypot(l.x,l.z)+Math.hypot(l.w,l.d)/2<=240+1,l.id);
  assert.equal(groundHeight(0,0),0);assert.equal(groundHeight(0,-480),sea);assert.equal(groundHeight(500,0),sea);
  assert.ok(inland(0,-260)>0&&inland(0,-360)<0,'the north cliff');
  // The main dome: 64 m across the base radius, 52 m high; every dome is solid at its drawn glass.
  assert.deepEqual([dome.r,dome.h],[64,52]);
  for(const c of domes){
    const top=capHeight(c,c.x,c.z);assert.ok(Math.abs(top-c.h)<1e-6,c.id);
    assert.ok(solidAt(r.stage,{x:c.x,y:c.h-2,z:c.z},.2),c.id+' under the crown is solid');
    assert.equal(solidAt(r.stage,{x:c.x+4,y:c.h+6,z:c.z},0),null,c.id+' over the crown is open (beside the spire)');
    const rr=c.r*.7,y=capHeight(c,c.x+rr,c.z);
    assert.ok(solidAt(r.stage,{x:c.x+rr,y:y-2.5,z:c.z},.2),c.id+' inside the glass at 70 %');
    assert.equal(solidAt(r.stage,{x:c.x+rr,y:y+4,z:c.z},0),null,c.id+' outside the glass at 70 %');
  }
  const fam=f=>r.stage.solids.filter(s=>s.family===f);
  assert.ok(fam('rescue-domes').length>200,'the domes are solid');
  assert.equal(fam('rescue-mast').length,1);assert.ok(fam('rescue-stacks').length>=6,'the sea stacks');
  for(const wave of stage17.waves)for(const sp of wave.units){
    const s=stage17.enemies[sp.type];
    const pos=center({...sp,y:sp.altitude,center:s.center??2.05});
    assert.equal(solidAt(r.stage,pos,s.radius*.64),null,sp.id);
    assert.ok(sp.altitude>=terrainHeight({...sp,y:sp.altitude+.5,radius:1},r.stage)-.01,sp.id+' above the floor');
  }
  // The beam's aim always ends on the main dome's glass.
  for(const st of stations){const to=domeAim({x:st.x,y:96,z:st.z});assert.ok(Math.abs(capHeight(dome,to.x,to.z)-to.y)<.05,'aim on the glass from '+st.i);}
});

test('the waves: 18 drones + 3 bombers, 24 drones + 4 elites, PURGE-07 + 10 escorts; checkpoints at each wave start',()=>{
  assert.equal(rescueMarks.w1Ids.filter(id=>id.includes('-d')).length,18);assert.equal(rescueMarks.w1Ids.filter(id=>id.includes('-b')).length,3);
  assert.equal(rescueMarks.w2Ids.filter(id=>id.includes('-d')).length,24);assert.equal(rescueMarks.w2Ids.filter(id=>id.includes('-e')).length,4);
  assert.equal(rescueMarks.w3Ids.length,10);
  const w3=stage17.waves.find(w=>w.id==='rescue-w3');assert.ok(w3.units.some(u=>u.id===purgeId));
  assert.deepEqual(stage17.checkpoints.map(p=>p.id),['rescue-w2-checkpoint','rescue-w3-checkpoint','rescue-purge-supply','rescue-purge-phase2','rescue-purge-phase3']);
  assert.ok(stage17.checkpoints.slice(0,2).every(p=>p.refill));
  assert.ok(stage17.services.some(s=>s.id==='rescue-purge-service'&&s.checkpoint),'F-53 boss supply');
  // 'boss-ace-a' for the cold disposal machine.
  assert.equal(stage17.intro[purgeId].musicTrack,'boss-ace-a');
});

test('PURGE-07: one frame definition (S17 sheet, the body drawn to the 22 m hit sphere), spec-type balance, armour row and traits',()=>{
  const f=rescueEnemies.purge;
  // S17-POLISH (보이는 것 = 닿는 것): the drawn body is as wide as the hit sphere; the muzzle the beam leaves from is unchanged.
  assert.equal(f.model,purgeModel);assert.equal(hullDesigns[purgeModel]?.shape,'lens');assert.equal(purgeSize.width,2*f.radius);
  {const m=muzzleOf({x:0,y:0,z:0,yaw:0});assert.ok(Math.abs(m.z+29.33)<.05&&Math.abs(m.y-(purgeCentre-8.27))<.05,'the muzzle 29 m ahead, 8 m under the hull centre');}
  assert.equal(purgeFrame().hp,26500,'원안 AP 26,500');assert.equal(purgeFrame().stability,2900,'원안 ACS 2,900');
  assert.equal(bossBalance.campaign[17].purge[0],0,'spec-type (tier 0)');assert.equal(bossBalance.campaign[17].purge[3],3,'three phases');
  assert.ok(bossArmor.purge&&bossTraits({type:'purge'})?.range);
  assert.deepEqual([purgeRules.beam.charge,purgeRules.overheat.seconds,purgeRules.beam.damage,purgeRules.pulse.damage],[5,4,1600,380]);
  // One hit stays under the bosses' 30 % of AP for the lightest kit.
  const r=launch({});assert.ok(Math.max(purgeRules.beam.damage*purgeRules.beam.blocked,purgeRules.pulse.damage)<=r.actor.maxHp*.3);
  assert.equal(purgeRules.emp.part,'emp-01','the 16th-shop EMP-01 breaks the charge (S17-D)');
});

test('the charge: warned 5 s (announced sniper-class shot, lock tone), the body on the line breaks it, the dome takes nothing, 4 s overheat',()=>{
  const r=duelRun(),a=r.actor,s=r.rescue;
  const warns=[];const emit=r.emit.bind(r);r.emit=(t,d={})=>{if(t==='warning'&&d.id===purgeId)warns.push(d);emit(t,d);};
  const u=charge(r),p=u.purge;
  assert.equal(warns.at(-1).windup,purgeRules.beam.charge);assert.equal(warns.at(-1).kind,'sniper');
  const shotRecord=r.shotAnnouncements.get('rescue-purge-beam');assert.ok(shotRecord?.directionWarning&&shotRecord.sound,'the turret warning (canopy blink + tones)');
  assert.ok(u.attackWarningUntil>=p.at+purgeRules.beam.charge-1e-9);
  assert.ok(Math.abs(capHeight(dome,p.to.x,p.to.z)-p.to.y)<.05,'the line ends on the glass');
  const domeBefore=s.dome,hp=a.hp;
  // Hold the frame on the line half-way.
  const mid={x:(p.from.x+p.to.x)/2,y:(p.from.y+p.to.y)/2,z:(p.from.z+p.to.z)/2};
  const hold=()=>{place(a,mid,mid.y-a.center);quiet(r);return idleInput();};
  assert.ok(stepUntil(r,()=>p.state==='overheat',8,hold),'blocked -> overheat');
  assert.ok(onLine(a,p.from,p.to,purgeRules.beam.radius));
  assert.equal(s.dome,domeBefore,'the dome takes nothing');
  assert.ok(hp-a.hp>0&&hp-a.hp<=purgeRules.beam.damage,'the pilot takes the beam');
  assert.equal(s.blocks,1);
  // The damage window: full damage in the overheat, the armoured hull outside it.
  const open=purgeDamage(r,u,1000,{by:'player',swing:{slot:0}});
  assert.equal(open,1000*purgeRules.armor.open);
  const t0=r.time;assert.ok(stepUntil(r,()=>p.state!=='overheat',6,()=>{quiet(r);return idleInput();}));
  assert.ok(Math.abs(r.time-t0-purgeRules.overheat.seconds)<.1,'four seconds');
  assert.equal(purgeDamage(r,u,1000,{by:'player',swing:{slot:0}}),1000*purgeRules.armor.closed);
  assert.ok(r.zones.has('rescue-w3'));
});

test('an unbroken beam burns the dome 20 %; the dome at 0 fails the chapter and the restart begins wave 3 again',()=>{
  const r=duelRun(),a=r.actor,s=r.rescue;
  const u=charge(r),p=u.purge;
  place(a,{x:0,z:240},20);
  const before=s.dome;
  assert.ok(stepUntil(r,()=>p.state==='cool',8,()=>{place(a,{x:0,z:240},20);quiet(r);return idleInput();}),'unbroken');
  assert.ok(Math.abs(before-s.dome-domeRules.beam)<1e-6);
  assert.equal(r.status,'active');
  // Down to zero: the chapter fails.
  s.dome=5;
  const u2=charge(r);
  assert.ok(stepUntil(r,run=>run.status!=='active',10,()=>{place(a,{x:0,z:240},20);quiet(r);return idleInput();}));
  assert.equal(r.status,'lost');assert.ok(r.zones.has('rescue-failed'));
  const saved=checkpointRecord(r);assert.ok(saved,'a checkpoint to restart from');
  const again=launch(chapterKit,saved);
  assert.ok(again.rescue.dome>=domeRules.restartFloor,'the dome comes back (at least 40 %)');
  assert.ok(!again.zones.has('rescue-failed')&&!again.zones.has('rescue-purge-down'));
  assert.equal(again.actor.hp,again.actor.maxHp,'the wave start refills');
});

test('the EMP slot: a hit from a part marked emp while it charges breaks the charge (no such part on sale yet)',()=>{
  const r=duelRun();const u=charge(r);
  assert.equal(empBreak(r,u,{emp:false}),false);
  assert.equal(empBreak(r,u,{emp:true}),true);assert.equal(u.purge.state,'overheat');assert.equal(u.purge.cause,'emp');
});

test('Sonnet: in the fight from T-01, withdraws at 1 AP (not a failure); the rescue bonus needs 60 % AP at the end',()=>{
  const r=launch(chapterKit),so=live(r,sonnetId);
  stepUntil(r,()=>false,1);
  assert.ok(so&&Math.abs(so.hp/so.maxHp-sonnetRules.start)<.01,'she starts damaged (원안 손상된 기체)');
  assert.ok(Math.abs(sonnetShare(r)-sonnetRules.start)<.01);
  r.hit(so,1e6,0,'enemy',center(so),1,'beam',center(so));
  assert.ok(so.departing&&r.wing.retreated.has(sonnetId),'she withdraws');
  assert.equal(sonnetShare(r),0);assert.equal(r.status,'active','not a failure');
  stepUntil(r,()=>false,1);
  assert.equal(r.status,'active');
});

function chase(arm,run,cam,reset){
  const a=run.actor,v=run.view,s=Math.sin(v.yaw),c=Math.cos(v.yaw),d=11.5,p=v.pitch;
  const goal={x:a.x+2.55*c-s*d*Math.cos(p),y:a.y+6.25-Math.sin(p)*d,z:a.z+2.55*s+c*d*Math.cos(p)};
  const pivot=arm.pivotFor(run.stage,a);arm.aim(run.stage,pivot,goal,dt,reset);
  if(reset)Object.assign(cam,goal);else{const e=1-Math.exp(-15*dt);for(const k of ['x','y','z'])cam[k]+=(goal[k]-cam[k])*e;}
  arm.settle(run.stage,a,pivot,cam);
  return cam;
}
function retryable(mode){
  const fast=mode!=='entry',shortest=mode==='shortest';
  return {assembly:shortest?{...chapterKit,booster:'tps-04'}:fast?tuned:chapterKit,state:{fast,shortest,hardLock:fast}};
}
async function sortie(mode){
  const {assembly,state}=retryable(mode);
  let r=launch(assembly),retries=0;
  const timeline=[],events=[],kills=[];
  const watch=run=>{
    run.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,stageTime:run.time,chainOf:call.chainOf,attempt:retries});
    const emit=run.emit.bind(run);
    run.emit=(type,data={})=>{
      if(['rescueLine','rescueWave','rescueWaveClear','purgeStep','purgeBlocked','purgeOverheat','purgeCharge','purgeDomeBurn','zone','end','checkpoint','destroy','warning'].includes(type))
        events.push({type,id:data.id,n:data.n,kind:data.kind,time:run.time,voice:run.comms.time,attempt:retries});
      if(type==='destroy'&&data.id!==run.actor.id)kills.push({id:data.id,time:run.time,attempt:retries});
      emit(type,data);
    };
  };
  watch(r);
  let peak=0,arm=new SpringArm(),cam={x:0,y:0,z:0},camFresh=true;
  const camera={frames:0,inside:0,near:0,body:0};
  for(let n=0;n<60*1500;n++){
    if(r.status==='lost'&&retries<3){const saved=checkpointRecord(r);retries++;r=launch(assembly,saved);watch(r);arm=new SpringArm();camFresh=true;continue;}
    if(r.status!=='active')break;
    const before=r.time;
    r.step(rescuePilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      // Round the domes, the corridors and the labs: the chase camera never enters a collider.
      if(!r.combatComplete&&Math.hypot(r.actor.x,r.actor.z)<260&&r.actor.y<70){
        chase(arm,r,cam,camFresh);camFresh=false;camera.frames++;
        if(solidAt(r.stage,cam,0))camera.inside++;
        if(solidAt(r.stage,cam,.12))camera.near++;
        const a=r.actor;if(cam.y<a.y+2*a.center&&cam.y>a.y&&Math.hypot(cam.x-a.x,cam.z-a.z)<a.radius*.8)camera.body++;
      }else camFresh=true;
    }
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  // Gaps inside one attempt (a checkpoint restart resets the clock to the anchor; the timeline spans attempts).
  let minGap=Infinity;
  for(const st of starts){const prev=ends.filter(e=>e.attempt===st.attempt&&e.time<=st.time+1e-9).at(-1);if(prev)minGap=Math.min(minGap,st.time-prev.time);}
  const final=retries;
  const first=(type,id,extra=()=>true)=>events.find(e=>e.type===type&&(id==null||e.id===id)&&e.attempt===final&&extra(e))??
    events.find(e=>e.type===type&&(id==null||e.id===id)&&extra(e));
  const moments=[
    ['T-01','긴급 강하 · Wave 1 개시',{voice:0}],
    ['T-02','Wave 1 전술 지시(T-01 뒤)',{voice:0}],
    ['T-03','Wave 2 · 양면 포위',first('rescueWave',null,e=>e.n===2)],
    ['T-04','Wave 3 · 처분기 출현',first('rescueWave',null,e=>e.n===3)],
    ['T-05','직격 빔 조준 · 사선에 막아섬',first('rescueLine',null,e=>e.n===5)],
    ['T-06','빔 방어 성공 · 과열 노출(T-05 뒤)',first('purgeOverheat')],
    ['T-07','처분기 격파 · 구출 성공',first('zone','rescue-purge-down')],
    ['T-08','직후 클로드 회신(T-07 뒤)',first('zone','rescue-purge-down')],
    ['T-09','스테이지 클리어 · 열원 경보(T-08 뒤)',first('zone','rescue-purge-down')],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s17-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s17-t01');
  const s=r.rescue;
  // Fairness: every charge and pulse ring was announced on the HUD before it could hit (warning events), none missed.
  const warned=events.filter(e=>e.type==='warning'&&e.id===purgeId);
  const charges=events.filter(e=>e.type==='purgeCharge');
  const report={mode,status:r.status,retries,time:r.time,peak,minGap,moments,t01:t01?.stageTime,kills:kills.length,camera,
    rescue:{dome:s.dome,domeLoss:s.domeLoss,charges:s.charges??0,blocks:s.blocks??0,beamHits:s.beamHits??0,pulses:s.pulses??0,ringHits:s.ringHits??0,
      sonnet:s.sonnetAtEnd??sonnetShare(r),domeAtEnd:s.domeAtEnd??null,warnings:warned.length,chargeEvents:charges.length},
    w1Clear:first('zone','rescue-w1-clear')?.time??null,w2Open:first('zone','rescue-w2-open')?.time??null,w2Clear:first('zone','rescue-w2-clear')?.time??null,
    w3Open:first('zone','rescue-w3-open')?.time??null,purgeDown:first('zone','rescue-purge-down')?.time??null,ledger:r.ledger,events:events.filter(e=>e.type!=='warning')};
  const suffix=mode==='entry'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  await record(radioOutput,'timeline-stage17'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const st=[...starts].reverse().find(c=>c.id===k);if(st)lastStarts.push(st);}
  assert.deepEqual(lastStarts.map(e=>e.id).sort(),[...keys].sort());
  assert.ok(keys.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const st=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !st||e.time+1e-8>=st.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=43.4+1e-6,peak);
  for(const m of moments.slice(1))
    assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.ok(charges.length>0&&warned.filter(e=>e.kind==='sniper').length>=charges.length,'every charge warned');
  assert.ok(camera.frames>600,'camera frames '+camera.frames);
  assert.deepEqual([camera.inside,camera.near,camera.body],[0,0,0],'camera through the glass or a wall');
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&l.bounty<=60000,JSON.stringify(l));
  assert.equal(l.gross,800000+l.dome+l.sonnet+l.bounty);
  // Lengths (brief S17 8): waves 1 + 2 = 40~50 % of 원안 5:30; the PURGE-07 fight 40~50 % of 원안 6:30~9:30 (counter kit).
  const w1=report.w1Clear,w2=report.w2Clear-report.w2Open;
  if(mode==='entry'){assert.ok(w1+w2>=132&&w1+w2<=165,'waves 1 + 2 '+(w1+w2));const boss=report.purgeDown-report.w3Open;assert.ok(boss>=156&&boss<=285,'boss '+boss);}
  const p=freshProfile();p.clearedStages=Array.from({length:16},(_,i)=>i+1);const credits=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-credits,l.net);
  return report;
}
test('chapter 17 counter equipment defends with inputs only, every call uncut and on its event',()=>sortie('entry'));
test('chapter 17 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 17 short booster route ties the action to every call',()=>sortie('shortest'));
