import {hasMood} from './runtime-assets.mjs';
// S20-A chapter 20 · 작전명 리바이어던: 무한 스크롤 웜 (4막). Script and pay, gates, layout and the kit contract (the drawn
// body is the hull), the three-cycle joint sniping raid (barrier -> Gpi's cut -> the 5 s core window -> the charge: 30 /
// 35 / 35 %, '절반 밑' after the second, one direct hit ends it), the warned burrow strikes (no strike without its
// warning), the rail mount (the sniper alternative), the vortex, radio timing over three input-only sorties, the
// standard kit clearing on the mount, the supply and cycle checkpoints.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {stage20,wormMarks} from '../dist/src/raven/stage20.mjs';
import {barrierIds,coreId,floorOf,partIds,placeFootholds,spawnDrones,vortexPull,wingmen,wormAp,wormEnemies,wormId,wormRules,
  grokId,deepId,qwenId,gpiId} from '../dist/src/raven/worm-combat.mjs';
import {groundHeight,holes,hullEntry,hullPush,insideWorm,limits,mounts,nodes,start,vortex,worm,unitOf} from '../dist/src/raven/worm-layout.mjs';
import {buildWorm,wormNodes,wormSockets} from '../dist/src/raven/worm-kit.mjs';
import {launchCheck} from '../dist/src/raven/parts-bench.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {chapterReport,freshProfile,loadProfile,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {bossArmor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {contracts,mails,radioLines} from '../dist/src/raven/script.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {boxEntry,center,terrainHeight} from '../dist/src/engine/space.mjs';
import {wormPilot} from './worm-pilot.mjs';

const dt=1/60,R=wormRules,keys=Array.from({length:12},(_,i)=>'s20-t'+String(i+1).padStart(2,'0'));
const output=new URL('../out/project-raven-review/stage20/',import.meta.url);
const radioOutput=new URL('../out/project-raven-review/latest/radio/',import.meta.url);
const kits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8'));
const chapterKit=kits.campaign['20'],tuned={...chapterKit,booster:'tps-16'};
// The proof kit the measuring tools fly (action_2_measure standardParts): no sniper or rail hands.
const standardKit={fcs:'att-m2',head:'hd-04',core:'cr-04',rs:'msl-10',generator:'ctx-512k'};
const launch=(assembly,record)=>{const p=freshProfile();Object.assign(p.assembly,assembly??{});return new ContractSortie(stage20,outfit(p),record);};
const storage=p=>({getItem:key=>key===saveKey?JSON.stringify(p):null,setItem(){}});
async function record(dir,name,value){await mkdir(dir,{recursive:true});await writeFile(new URL(name,dir),JSON.stringify(value,null,2)+'\n');}
const unit=(r,id)=>r.units.find(u=>u.id===id);
const heal=r=>{if(r.actor.hp<r.actor.maxHp*.5)r.actor.hp=r.actor.maxHp;};
function until(r,pred,seconds,input=()=>idleInput()){for(let n=0;n<60*seconds&&!pred(r);n++){r.step(input(r),dt);heal(r);}return pred(r);}
// Test setup only: the opening drones down and the joining exchange heard, the pilot south of the centre.
function raidRun(assembly=chapterKit){
  const r=launch(assembly);
  for(const id of wormMarks.aIds){r.priorDefeats.add(id);const u=unit(r,id);if(u)u.hp=0;}
  r.worm.radioDone=4;for(const n of [1,2,3,4])r.worm.heard.add(n);
  Object.assign(r.actor,{x:-60,z:300,y:groundHeight(-60,300)+20});
  assert.ok(until(r,q=>q.worm.duelAt!=null,90),'the raid opens and the duel starts');
  return r;
}
const pass=(r,v,amount,swing,action='beam')=>{v.hp=Math.max(1,v.hp);r.hit(v,amount,0,'player',center(v),1,action,center(r.actor),swing);};
const breakBarrier=r=>{const b=unit(r,barrierIds[r.worm.cycle-1]);pass(r,b,b.maxHp*3,{slot:2});r.step(idleInput(),dt);};
const direct=r=>pass(r,unit(r,coreId),5000,{slot:0,rail:true},'rail');
// Through the cut: the first cut waits for T-06/T-07 (radio in the test runs at its own pace) or the 8 s fallback.
const openCore=r=>{breakBarrier(r);assert.ok(until(r,q=>q.worm.mode==='window',12),'the core opens');};

test('chapter 20 exact script, caption pages, the ally lane for all twelve, portraits and moods',async()=>{
  const source=await readFile(new URL('../design/stage_20_level_design_spec.md',import.meta.url),'utf8');
  const authored=[...source.matchAll(/^\| \*\*T-(\d\d)\*\*.*?<d>\[Korean\] (.*?) <\/d>/gm)];
  const rows=radioLines.filter(r=>r.stage===20);
  assert.deepEqual(rows.map(r=>r.id),keys);assert.equal(authored.length,12);
  const faces=['raven-grok','raven-deepseek','raven-qwen','raven-gpi','raven-grok','raven-deepseek','raven-gpi',null,'raven-grok','raven-gpi','raven-grok',null];
  for(const [i,row] of rows.entries()){
    assert.equal(row.text,authored[i][2]);assert.equal(row.pages.join(' '),row.text);
    assert.deepEqual(row.pages,row.text.split(/(?<=[.?!]) /));
    assert.equal(row.face,faces[i]);
    // 원안 4: 'HUD 우상단 (전원 아군 프레임!)': every line is on the ally lane; Silverhand has no portrait.
    assert.equal(row.lane,'ally');
    if(row.face)assert.ok(hasMood(row.face,row.mood),row.id);
    assert.ok(!/치지직|지지직|chk/i.test(row.text),'no static onomatopoeia '+row.id);
  }
  const def=JSON.parse(readFileSync(new URL('../src/chapters.json',import.meta.url),'utf8')).chapters.find(c=>c.number===20);
  assert.deepEqual(def.radio.captionOnly,[]);assert.equal(def.radio.bank,4);
});

test('chapter 20 opens after chapter 19 only; 원안 pay (1,200,000 in all), C-03 +150B, the shop flag, no mails',()=>{
  const p=freshProfile();p.clearedStages=Array.from({length:18},(_,i)=>i+1);p.act1Shown=true;p.actsShown=[2,3];
  let ui=edition.open(storage(p));
  assert.equal(ui.available(20),false,'chapter 19 first');
  p.clearedStages=Array.from({length:19},(_,i)=>i+1);ui=edition.open(storage(p));
  assert.equal(ui.available(20),true);
  const run={id:'leviathan-proof',flags:{direct:true,allies:true},stats:{ap:20000,repairKits:3},p:{ap:20000,kits:3},bounty:60000,ammoCost:0,time:600,kills:50};
  const r=chapterReport(20,run);
  assert.deepEqual([r.base,r.direct,r.allies,r.bounty,r.gross],[1000000,80000,60000,60000,1200000],'원안 총 1,200,000 CR');
  assert.equal(chapterReport(20,{...run,id:'leviathan-cap',bounty:99000}).bounty,60000,'오염 드론 수당 최대 60,000');
  assert.equal(chapterReport(20,{...run,id:'leviathan-none',flags:{direct:false,allies:false}}).gross,1000000+60000);
  const before=p.credits,b=p.b;
  assert.equal(settle(p,r),true);assert.equal(settle(p,r),false);
  assert.equal(p.credits-before,r.net);assert.equal(p.b-b,150,'C-03 +150B (A-03 +1,054B is the arena win, P-04 (a))');
  assert.ok(p.unlocks.stage20Shop&&freshProfile().unlocks.stage20Shop===false);
  assert.ok(loadProfile(storage({...p,unlocks:{}})).unlocks.stage20Shop);
  assert.equal(mails.filter(m=>m.after==='stage20').length,0);
  assert.equal(contracts[19].baseCR,1000000);
  assert.equal(stage20.mission.earnings({...run,id:'leviathan-x'}).base,1000000);
});

test('chapter 20 layout: the basin inside the box, 420 m C-03, the recommended AP (120,000 / 6,000), the charges and the kit contract',()=>{
  assert.equal(nodes.at(-1).s1,420);assert.equal(worm.length,420);
  assert.equal(nodes.length,1+worm.segments+worm.tailPieces);
  assert.deepEqual([wormAp.body,wormAp.acs],[120000,6000]);
  assert.deepEqual(wormAp.charges,[.30,.35,.35]);
  assert.equal(wormEnemies.worm.hp,120000);assert.equal(wormEnemies.worm.stability,6000);
  assert.equal(bossBalance.campaign[20].worm[0],0,'spec type (P-16 (a))');
  // The charges: after the second the body is under half (T-08), the third is the rest.
  const u={maxHp:120000*bossBalance.campaign[20].worm[1]};
  assert.deepEqual([floorOf(u,1)/u.maxHp,floorOf(u,2)/u.maxHp,floorOf(u,3)],[.7,.35,0]);
  for(const h of holes)assert.ok(Math.abs(h.x)<limits.x-100&&Math.abs(h.z)<limits.z-100);
  for(const m of mounts){const h=holes.find(q=>q.id===m.hole);assert.ok(Math.abs(Math.hypot(h.x-m.x,h.z-m.z)-120)<.01);}
  // The chapter kit can launch from the hangar (payload and EN output inside the frame's limits).
  {const p=freshProfile();Object.assign(p.assembly,chapterKit);assert.equal(launchCheck(p).reason,'');}
  const r=launch(chapterKit);
  assert.ok(Math.abs(r.actor.x-start.x)<.01&&Math.abs(r.actor.z-start.z)<.5);
  assert.equal(r.view.yaw,0);
  for(const wave of stage20.waves)for(const spawn of wave.units){
    if(spawn.giantPart||spawn.id===wormId)continue;
    const spec=stage20.enemies[spawn.type],pos=center({...spawn,y:spawn.altitude,center:spec.center??2.05});
    assert.equal(stage20.blocks.filter(box=>boxEntry(pos,pos,box,spec.radius*.64)!==Infinity).length,0,spawn.id);
  }
  assert.ok(stage20.services.some(s=>s.checkpoint&&s.id==='worm-raid-service'));
  assert.deepEqual(stage20.checkpoints.map(c=>c.id),['worm-raid-supply','worm-raid-phase2','worm-raid-phase3']);
  // The kit contract a dedicated GLB keeps: 29 nodes, 5 sockets.
  assert.equal(wormNodes.length,29);assert.equal(new Set(wormNodes).size,29);
  assert.ok(['C03_Head','C03_Seg_09','C03_Petal_4','C03_Core','C03_Tail_2'].every(n=>wormNodes.includes(n)));
  assert.equal(Object.keys(wormSockets).length,5);
  // Traits: rounds and ACS resisted, blasts weak; at most 40 % of bosses weak per attribute.
  const traits=bossTraits({type:'worm'});
  assert.deepEqual([traits.resist,traits.weak,traits.range,traits.move],[['실탄','충격'],['폭발'],'원거리','돌진']);
  const rows=Object.values(bossArmor);
  for(const i of [0,1,2,3])assert.ok(rows.filter(a=>a[i]>=1.10-1e-9).length/rows.length<=.40+1e-9,'attribute '+i);
});

test('the drawn worm is its hull: each node\'s kit geometry spans the capsule radius; the ground drawn is the ground stood on',()=>{
  const kit=buildWorm(),g=kit.mesh.geometry,p=g.attributes.position,si=g.attributes.skinIndex;
  assert.ok(kit.triangles<20000,'one draw call, '+kit.triangles+' triangles');
  for(let k=1;k<=worm.segments;k++){
    const bone=wormNodes.indexOf('C03_Seg_'+String(k-1).padStart(2,'0')),n=nodes[k],radial=[];
    for(let i=0;i<p.count;i++)if(si.getX(i)===bone)radial.push(Math.hypot(p.getX(i),p.getY(i)));
    radial.sort((a,b)=>a-b);
    const p90=radial[Math.floor(radial.length*.9)];
    assert.ok(p90>n.r*.9&&p90<n.r*1.12,`segment ${k-1}: drawn ${p90.toFixed(1)} m vs hull ${n.r} m`);
  }
  // The barrier sphere drawn is scaled by the unit's own radius (worm-field barrier.scale = b.radius).
  assert.equal(wormEnemies.barrier.radius,24);
  // Ground: the height the pilot stands on is the function the field displaces its grid with.
  for(const [x,z] of [[0,200],[150,-90],[-200,300],[60,460],[-120,-120]])
    assert.ok(Math.abs(terrainHeight({x,z,y:20,radius:2},stage20)-groundHeight(x,z))<1e-9);
});

test('the raid: the held B3 card at full height, boss-giant, T-05; the shell takes nothing, the barrier the breakers and the pilot',()=>{
  const r=raidRun(),u=unit(r,wormId),w=r.worm;
  assert.equal(stage20.intro[wormId].type,'B3');assert.equal(r.scoreTrack('boss'),'boss-giant');
  assert.ok(r.comms.scheduled.has('raven-s20-t05'),'T-05 on the first rise');
  assert.equal(w.cycle,1);assert.ok(['hold'].includes(w.mode));
  const head=w.frames[0].c;assert.ok(head.y>120,'the head reared to '+head.y.toFixed(0)+' m');
  // The card was held until the rise reached full height (the 420 m body fills the card).
  assert.ok(u.intro.start>=w.raidAt+2,'card held '+(u.intro.start-w.raidAt).toFixed(1)+' s');
  assert.ok(w.cardDone-w.cardAt<=6+1e-6,'the card waits for the sight at most 6 s');
  const hp=u.hp,b=unit(r,barrierIds[0]),core=unit(r,coreId);
  pass(r,u,5000,{slot:2});r.hit(u,5000,0,'third',center(u),1,'beam');
  assert.equal(u.hp,hp,'the shell is armour');
  pass(r,core,5000,{slot:0,rail:true},'rail');assert.equal(u.hp,hp,'the core is shut');
  const bh=b.hp;r.hit(b,4000,0,'third',center(b),1,'beam');assert.ok(b.hp<bh,'Deepseek and Qwen break the barrier');
  const b2=b.hp;pass(r,b,4000,{slot:2});assert.ok(b.hp<b2,'the pilot helps');
  assert.ok(!b.untargetable&&b.radius===24&&core.untargetable);
});

test('the three cycles: the cut opens the core 5 s, a direct hit takes the charge (30 %, 35 %: under half, T-08), one more ends it',()=>{
  const r=raidRun(),u=unit(r,wormId),w=r.worm;
  // Cycle 1: barrier -> T-06 -> T-07 starts Gpi's beam -> the window.
  openCore(r);
  assert.ok(r.comms.scheduled.has('raven-s20-t06')&&r.comms.scheduled.has('raven-s20-t07'));
  assert.ok(w.windowEnd-r.time>4.5&&w.windowEnd-r.time<=R.coreSeconds+1e-6);
  assert.match(stage20.mission.scanLabel(r).text,/코어 노출 \d\.\d초/);
  direct(r);r.step(idleInput(),dt);
  assert.ok(Math.abs(u.hp/u.maxHp-.70)<1e-6,'-30 %: '+(u.hp/u.maxHp));
  assert.equal(u.raidPhase,2);assert.ok(r.zones.has('worm-c1'));assert.equal(r.checkpointId,'worm-raid-phase2');
  // Cycle 2: the breaches, the rim run (Grok cut off), the rise at hole B; hits that are not direct count up to the charge.
  for(let n=0;n<60*80&&r.worm.trap==null;n++){r.step(idleInput(),dt);heal(r);}
  assert.ok(r.worm.trap&&r.worm.trap.ids.length===R.rim.trap,'six drones round Grok');
  for(const id of r.worm.trap.ids){const d=unit(r,id);if(d)pass(r,d,d.maxHp*3,{slot:2});}
  assert.ok(until(r,q=>q.worm.mode==='hold'&&q.worm.cycle===2,90),'the second rise');
  assert.equal(r.worm.hole,'b');
  const core2=r.worm.frames[1+worm.coreSeg].c;assert.ok(core2.y>80,'the second core is high: '+core2.y.toFixed(0)+' m');
  openCore(r);
  const before=u.hp;pass(r,unit(r,coreId),3000,{slot:2});
  assert.ok(u.hp<before&&u.hp>floorOf(u,2),'a laser hit counts toward the charge');
  direct(r);r.step(idleInput(),dt);
  assert.ok(Math.abs(u.hp/u.maxHp-.35)<1e-6,'-35 %');assert.ok(u.hp<u.maxHp*.5,'절반 밑');
  assert.ok(r.comms.scheduled.has('raven-s20-t08'),'T-08 on the second hit');
  assert.equal(u.raidPhase,3);assert.equal(r.checkpointId,'worm-raid-phase3');
  // Cycle 3: the leap out of the vortex into the arch (the core near 250 m), the footholds, the vortex, one direct hit.
  assert.ok(until(r,q=>q.worm.mode==='hang',90),'the hang');
  assert.ok(r.comms.scheduled.has('raven-s20-t09'),'T-09 on the leap');
  const core3=r.worm.frames[1+worm.coreSeg].c;assert.ok(Math.abs(core3.y-250)<15,'the core at '+core3.y.toFixed(0)+' m');
  assert.ok(Math.hypot(core3.x-vortex.x,core3.z-vortex.z)<60);
  assert.equal(r.stage.disks.length,4);
  const top=r.stage.disks.at(-1);
  assert.ok(Math.abs(terrainHeight({x:top.x,z:top.z,y:top.height+.2,radius:2},r.stage)-top.height)<1e-6,'the footholds stand');
  assert.match(stage20.mission.hudAlert(r).text,/도파민 소용돌이 폭발 \d+초/);
  openCore(r);
  direct(r);for(let n=0;n<30;n++)r.step(idleInput(),dt);
  assert.equal(u.hp,0);assert.ok(r.zones.has('worm-down'));
  assert.ok(r.comms.scheduled.has('raven-s20-t10'),'T-10 on the fall');
});

test('a missed window: the shell knits back (35 % of the barrier), the worm dives and the cycle runs again',()=>{
  const r=raidRun(),u=unit(r,wormId);
  openCore(r);
  assert.ok(until(r,q=>q.worm.mode!=='window',6));
  assert.equal(r.worm.misses,1);assert.equal(u.hp,u.maxHp,'nothing taken');
  const b=unit(r,barrierIds[0]);assert.ok(Math.abs(b.hp/b.maxHp-R.regen)<.01);
  assert.ok(until(r,q=>q.worm.mode==='hold'&&q.worm.cycle===1,90),'it rises again');
  assert.deepEqual(stage20.mission.flags(r).direct,false,'the 3-in-a-row bonus is gone');
});

test('no burrow strike lands without its warning: the ring and the warning event come first, a pilot who leaves is spared',()=>{
  const r=raidRun(),warnings=[],w=r.worm,watchFrom=r.time;
  const emit=r.emit.bind(r);r.emit=(type,d={})=>{if(type==='warning'&&d.strike)warnings.push({id:d.strike,at:r.time,pos:d.pos});emit(type,d);};
  // Stand still for strikes, then step out of the next ring as soon as it shows.
  let stood=0,left=0,dodged=null;
  for(let n=0;n<60*80&&(stood<2||left<1);n++){
    const s=w.strikes.find(q=>!q.done);
    let input=idleInput();
    if(s&&stood>=2&&!dodged){dodged=s.id;}
    if(s&&dodged===s.id){const out=Math.atan2(r.actor.x-s.x,s.z-r.actor.z);input={...idleInput(),x:Math.sin(out-r.view.yaw),z:Math.cos(out-r.view.yaw),qb:true};}
    r.step(input,dt);heal(r);
    stood=w.strikeLog.filter(q=>q.hit).length;
    if(dodged&&w.strikeLog.some(q=>q.id===dodged))left=1;
  }
  assert.ok(w.strikeLog.length>=3,'strikes '+w.strikeLog.length);
  for(const s of w.strikeLog){
    // Every strike has its warning (the log), the warning event for those planned after the watch started, the lead.
    const log=w.warnLog.find(q=>q.id===s.id),warn=warnings.find(q=>q.id===s.id);
    assert.ok(log,'warned '+s.id);assert.ok(s.landed-log.at>=R[s.kind].tell-1e-6,'lead '+s.id);
    if(log.at>=watchFrom){assert.ok(warn,'warning event '+s.id);assert.ok(Math.hypot(warn.pos.x-log.x,warn.pos.z-log.z)<1e-6,'the ring is where it lands');}
    assert.equal(s.warned,true);
  }
  assert.ok(stood>=2,'a pilot who stays is hit');
  assert.equal(w.strikeLog.find(q=>q.id===dodged)?.hit,false,'a pilot who leaves the ring is spared');
});

test('the rail mount: boarding by standing on the pad, the trigger fires the slug (the hands stay quiet), a direct hit on the open core',()=>{
  const r=raidRun(standardKit),u=unit(r,wormId),m=mounts.find(q=>q.hole===r.worm.hole);
  assert.ok(m,'a mount for the hole');
  // Board before the cut: Gpi cuts the side that faces the pilot.
  const seat=()=>Object.assign(r.actor,{x:m.x,z:m.z,y:m.top+.3,vx:0,vy:0,vz:0});
  seat();
  assert.ok(until(r,q=>q.worm.rail.on===m.id,2),'boarded');
  assert.match(stage20.mission.scanLabel(r).text,/레일포/);
  breakBarrier(r);
  assert.ok(until(r,q=>q.worm.mode==='window',12,q=>{seat();return idleInput();}),'the core opens');
  seat();
  until(r,q=>q.worm.rail.on===m.id&&q.time>=q.worm.rail.readyAt,3);
  const core=unit(r,coreId),c=center(core),eye={x:r.actor.x,y:r.actor.y+(r.frame.sightHeight??r.actor.center),z:r.actor.z};
  // Look at the core (the sight assist takes it inside 8 degrees; no lock needed beyond 350 m).
  r.view.yaw=Math.atan2(c.x-eye.x,eye.z-c.z);r.view.pitch=Math.atan2(c.y-eye.y,Math.hypot(c.x-eye.x,c.z-eye.z));r.hard=false;r.clearTarget?.();
  const shots=r.shots.slice(),fired=r.worm.rail.shots;
  r.step({...idleInput(),fire:[true,true,true,true]},dt);
  assert.equal(r.worm.rail.shots,fired+1,'the mount fired');assert.deepEqual(r.shots,shots,'the frame held its own fire');
  r.step(idleInput(),dt);
  assert.ok(Math.abs(u.hp/u.maxHp-.70)<1e-6,'the rail took the charge: '+(u.hp/u.maxHp));
  assert.equal(r.worm.directs.at(-1).rail,true);
  // Drones in the line do not stop the slug.
  const d=spawnDrones(r,1,{x:(m.x+c.x)/2,y:(m.top+c.y)/2,z:(m.z+c.z)/2})[0];r.step(idleInput(),dt);
  const drone=unit(r,d.id);Object.assign(drone,{x:(m.x+c.x)/2,y:(m.top+5.6+c.y)/2-drone.center,z:(m.z+c.z)/2});
  r.worm.rail.readyAt=0;const hit=r.worm.rail.hits;r.step({...idleInput(),fire:[true,false,false,false]},dt);
  assert.ok(r.worm.rail.hits>hit);
});

test('the hull: the pilot is pushed out of every body capsule, rounds stop on the body but reach the core window; the camera walls',()=>{
  const r=raidRun(),w=r.worm,a=r.actor;
  const fr=w.frames[5];Object.assign(a,{x:fr.c.x,z:fr.c.z,y:fr.c.y-a.center});
  stage20.mission.afterMove(r,dt);
  assert.equal(insideWorm(w.hull,{x:a.x,y:a.y+a.center,z:a.z}),null,'pushed out');
  assert.ok(r.stage.cameraWalls.length>=10);
  // A round through segment 5 stops on it; the core segment is open (its spheres are the targets).
  const f5=w.frames[5],from={x:f5.c.x+f5.side.x*80,y:f5.c.y,z:f5.c.z+f5.side.z*80},to={x:f5.c.x-f5.side.x*80,y:f5.c.y,z:f5.c.z-f5.side.z*80};
  const t=hullEntry(w.hull,from,to);assert.ok(t>.3&&t<.5,'stops at the body '+t);
  const fc=w.frames[1+worm.coreSeg],cf={x:fc.c.x+fc.side.x*80,y:fc.c.y,z:fc.c.z+fc.side.z*80},ct={x:fc.c.x,y:fc.c.y,z:fc.c.z};
  assert.equal(hullEntry(w.hull,cf,ct),null,'the core segment is open to the window');
  assert.ok(hullPush(w.hull,fc.c.x,fc.c.z,fc.c.y-2,fc.c.y+2,2),'but solid to the pilot');
});

test('the vortex: an unmounted pilot drifts toward the centre (at most 5 m/s), a mounted one holds; the burst spares the high pilot',()=>{
  const r=raidRun(),w=r.worm;
  w.vortex={chargeAt:r.time,at:r.time+R.vortex.charge,bursts:0,log:[]};
  Object.assign(r.actor,{x:300,z:0,y:30,grounded:false});
  const p=vortexPull(r);assert.ok(p&&p.x<0&&Math.hypot(p.x,p.z)<=R.vortex.pull+1e-9);
  const m=mounts[0];Object.assign(r.actor,{x:m.x,z:m.z,y:m.top});w.rail.on=m.id;assert.equal(vortexPull(r),null);w.rail.on=null;
  Object.assign(r.actor,{x:900,z:0});assert.equal(vortexPull(r),null);
  // The burst: high above the stair, nothing; low by the centre, the hit.
  w.vortex.at=r.time;Object.assign(r.actor,{x:40,z:40,y:200});const hp=r.actor.hp;
  w.mode='hang';stage20.mission.update(r,dt);r.step(idleInput(),dt);
  assert.equal(w.vortex.log.at(-1).caught,false);assert.ok(r.actor.hp>=hp-1);
  w.vortex.at=r.time;Object.assign(r.actor,{x:40,z:40,y:groundHeight(40,40)+2});
  r.step(idleInput(),dt);assert.equal(w.vortex.log.at(-1).caught,true);
});

function retryable(mode){
  const shortest=mode==='shortest',standard=mode==='standard';
  return {assembly:standard?standardKit:shortest?{...tuned,booster:'tps-04'}:mode==='accelerated'?tuned:chapterKit,state:{fast:mode!=='factory',shortest,live:true}};
}
async function sortie(mode){
  const {assembly,state}=retryable(mode);
  let r=launch(assembly),retries=0;
  const timeline=[],events=[];
  const watch=run=>{
    run.comms.observe=(type,call,time)=>timeline.push({type,id:call.key,time,voiceEnd:call.start+call.duration,stageTime:run.time,chainOf:call.chainOf,attempt:retries});
    const emit=run.emit.bind(run);
    run.emit=(type,data={})=>{
      if(type.startsWith('worm')||type.startsWith('wing')||['zone','missionComplete','destroy','bossPhase','checkpoint'].includes(type))
        events.push({type,id:data.id,kind:data.kind,cycle:data.cycle,phase:data.phase,time:run.time,voice:run.comms.time,attempt:retries});
      emit(type,data);
    };
  };
  watch(r);
  let peak=0;const hullSamples={count:0,inside:[]};
  for(let n=0;n<60*1100;n++){
    if(r.status==='lost'&&retries<3){const saved=checkpointRecord(r);retries++;r=launch(assembly,saved);watch(r);continue;}
    if(r.status!=='active')break;
    const before=r.time;
    r.step(wormPilot(r,state),dt);
    if(r.time>before){
      peak=Math.max(peak,r.actor.speedMps);
      const a=r.actor,hull=r.worm?.hull;
      if(hull?.capsules.length&&n%6===0){hullSamples.count++;
        for(const y of [a.y+(r.frame.sightHeight??a.center),a.y+a.center]){const part=insideWorm(hull,{x:a.x,y,z:a.z});if(part)hullSamples.inside.push({time:r.time,part,y});}}
    }
  }
  const starts=timeline.filter(e=>e.type==='start'),ends=timeline.filter(e=>e.type==='finish');
  let minGap=Infinity;
  for(let k=0;k<=retries;k++){const st=starts.filter(e=>e.attempt===k),en=ends.filter(e=>e.attempt===k);
    for(let i=1;i<st.length&&i<=en.length;i++)minGap=Math.min(minGap,st[i].time-en[i-1].time);}
  const final=retries;
  const first=(type,extra=()=>true)=>events.find(e=>e.type===type&&e.attempt===final&&extra(e))??events.find(e=>e.type===type&&extra(e));
  const moments=[
    ['T-02','T-01 연쇄',null],['T-03','T-02 연쇄',null],['T-04','T-03 연쇄',null],
    ['T-05','첫 수직 돌출 · 카드',first('wormCard')],
    ['T-06','1차 방벽 파쇄',first('wormBarrierBroken',e=>e.cycle===1)],
    ['T-07','궤도 레이저 절개',first('wormCut',e=>e.cycle===1)],
    ['T-08','2차 코어 직격 · 절반 밑',first('wormChargeBroken',e=>e.cycle===2)],
    ['T-09','250m 도약',first('wormLeap')],
    ['T-10','C-03 격파',first('destroy',e=>e.id===wormId)],
    ['T-11','T-10 연쇄',null],['T-12','T-11 연쇄',null],
  ].map(([line,event,e])=>{
    const call=[...starts].reverse().find(s=>s.id==='s20-t'+line.slice(2));
    const parent=starts.find(s=>'raven-'+s.id===call?.chainOf);
    const from=parent?.voiceEnd??e?.voice;
    return {line,event,eventTime:e?.voice??null,start:call?.time??null,chainOf:call?.chainOf,delta:from!=null&&call?call.time-from:null};
  });
  const t01=starts.find(s=>s.id==='s20-t01'),w=r.worm;
  const report={mode,status:r.status,retries,time:r.time,peak,minGap,moments,t01:t01?.stageTime,
    raid:{open:w.raidAt,duel:w.duelAt,down:w.downAt,misses:w.misses,directs:w.directs,rail:w.rail,strikes:w.strikeLog.length,
      struck:w.strikeLog.filter(s=>s.hit).length,unwarned:w.strikeLog.filter(s=>!s.warned).length,vortex:w.vortex?.log??null,trap:w.trap??null},
    ledger:r.ledger,hull:{samples:hullSamples.count,inside:hullSamples.inside.length},events};
  const suffix=mode==='factory'?'':'-'+mode;
  await record(output,'input'+suffix+'.json',report);
  await record(output,'radio'+suffix+'.json',timeline);
  if(mode!=='standard')await record(radioOutput,'timeline-stage20'+suffix+'.json',timeline);
  assert.equal(r.status,'won',JSON.stringify({retries,time:r.time}));
  const lastStarts=[];for(const k of keys){const s=[...starts].reverse().find(c=>c.id===k);if(s)lastStarts.push(s);}
  assert.deepEqual(lastStarts.map(e=>e.id),keys);
  assert.ok(keys.every(k=>ends.some(e=>e.id===k)),'every line finishes');
  assert.ok(ends.every(e=>{const s=starts.find(c=>c.id===e.id&&c.attempt===e.attempt);return !s||e.time+1e-8>=s.voiceEnd;}),'no line is cut');
  assert.ok(minGap>=.62-1e-8,minGap);
  assert.ok(t01.stageTime>=0&&t01.stageTime<=3,'T-01 within 3 s of control');
  assert.ok(peak<=43.4+1e-6,peak);
  for(const m of moments)assert.ok(m.delta!=null&&(m.chainOf?m.delta>=.2-1e-6&&m.delta<=1+1e-6:Math.abs(m.delta)<=2),JSON.stringify(m));
  assert.equal(report.raid.unwarned,0,'no strike without its warning');
  assert.ok(hullSamples.count>300,'hull samples '+hullSamples.count);
  assert.deepEqual(hullSamples.inside.slice(0,5),[],'cockpit inside the drawn C-03');
  // P-06 / brief 9: the chapter is 40~50 % of the 원안 13~17 min (312~510 s) with the chapter kit.
  if(mode==='factory'){assert.ok(r.time>=312&&r.time<=510,'chapter '+r.time);assert.equal(retries,0);}
  if(mode==='standard')assert.ok(w.directs.filter(d=>d.rail).length>=2,'the standard kit makes its hits on the rail mount');
  const l=r.ledger;
  assert.ok(Number.isFinite(l.gross)&&Number.isFinite(l.net)&&l.bounty<=60000,JSON.stringify(l));
  assert.equal(l.gross,1000000+l.direct+l.allies+l.bounty);
  const p=freshProfile();p.clearedStages=Array.from({length:19},(_,i)=>i+1);const before=p.credits;
  assert.equal(settle(p,l),true);assert.equal(settle(p,l),false);assert.equal(p.credits-before,l.net);
  return report;
}
test('chapter 20 chapter-entry equipment clears with inputs only, every call uncut and on its event',()=>sortie('factory'));
test('chapter 20 accelerated equipped sortie keeps every event and uncut call',()=>sortie('accelerated'));
test('chapter 20 short booster route ties the action to every call',()=>sortie('shortest'));
test('chapter 20 without sniper or rail hands clears on the rail mounts (the sniper alternative)',()=>sortie('standard'));

test('checkpoints: the supply refills and rebuilds the raid whole; a cycle-3 restart keeps the charges and wins with inputs',async()=>{
  const r=launch(chapterKit);
  const port=stage20.services.find(s=>s.id==='worm-raid-service');assert.ok(port);
  Object.assign(r.actor,{x:port.x,z:port.z,y:port.height});r.actor.hp=r.actor.maxHp*.4;r.actor.repair=0;
  let saved=null;
  for(let i=0;i<60*3&&!saved;i++){r.step({...idleInput(),interactHeld:true},dt);if(r.checkpointId==='worm-raid-supply')saved=checkpointRecord(r);}
  assert.ok(saved,'supply anchor captured');
  saved.ledger.zones.push('worm-raid');
  const again=launch(chapterKit,saved);
  assert.equal(again.actor.hp,again.actor.maxHp);assert.equal(again.actor.repair,again.frame.repairKits);
  assert.equal(again.view.yaw,0,'resume faces the route');
  assert.ok(again.wing?.joined,'allies stay joined');
  assert.ok(!again.zones.has('worm-raid')&&!again.priorDefeats.has(wormId),'the raid starts whole');
  assert.deepEqual(wingmen.map(w=>w.id),[grokId,deepId,qwenId,gpiId]);
  // Cycle 3: take the first two charges, save at the phase-3 anchor, restart there and finish with the test pilot.
  const q=raidRun();
  openCore(q);direct(q);q.step(idleInput(),dt);
  assert.ok(until(q,x=>x.worm.mode==='hold'&&x.worm.cycle===2,150,x=>{for(const id of x.worm.trap?.ids??[]){const d=unit(x,id);if(d&&d.hp>0)pass(x,d,d.maxHp*3,{slot:2});}return idleInput();}),'cycle 2 rise');
  openCore(q);direct(q);q.step(idleInput(),dt);
  assert.equal(q.checkpointId,'worm-raid-phase3');
  const rec=checkpointRecord(q),back=launch(chapterKit,rec);
  assert.equal(back.checkpointId,'worm-raid-phase3');
  const u=unit(back,wormId);
  assert.ok(Math.abs(u.hp/u.maxHp-.35)<1e-6,'the body as it was');assert.equal(back.actor.hp,back.actor.maxHp);
  const state={live:true};
  for(let n=0;n<60*400&&back.status==='active';n++)back.step(wormPilot(back,state),dt);
  assert.equal(back.status,'won');
});
