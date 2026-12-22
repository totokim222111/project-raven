const recordings=JSON.parse(readFileSync('src/sounding/recordings.json','utf8'));
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {contracts,serial,takeLengths,returning,sortieStore,pilotSignals}=await import('../dist/src/raven/season.mjs');
const {freshProfile,saveKey,loadProfile,settle,trainingAvailable,chapterOpen,mailbox}=await import('../dist/src/raven/profile.mjs');
const {ContractSortie,outfit,salvoTrigger}=await import('../dist/src/raven/sortie.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {face,stand}=await import('./tutorial-student.mjs');
const dt=1/60;
function start(episode=1,p=freshProfile()){
  const stage=stages[episode-1],r=new ContractSortie(stage,outfit(p)),events=[];
  function tick(n=1,cmd={}){
    for(let i=0;i<n&&r.status==='active';i++){
      r.step(salvoTrigger(r,{...idleInput(),...cmd,fire:[...(cmd.fire??[false,false,false,false])]}),dt);
      events.push(...r.drain());
    }
  }
  function reach(o,x=0,z=7,y=0){
    stand(r,o.x+x,o.z+z,y);face(r,o);tick();
  }
  function guards(){
    const waveId=r.route.step?.id;
    for(let i=0;i<60*80&&r.route.step?.kind==='flight'&&r.route.step?.id===waveId&&r.actor.hp>0;i++){
      const e=r.units.filter(u=>u.hp>0&&!u.departed&&u.faction!=='ally').sort((a,b)=>a.hp-b.hp)[0];
      if(e)face(r,{x:e.x,y:e.y+e.center,z:e.z});
      tick(1,{fire:[true,false,i%60<32,false]});
    }
    assert.ok(r.actor.hp>0);
    assert.notEqual(r.route.step?.id,waveId);
  }
  return {r,tick,events,guards,reach,p};
}
test('Return Line | archive keys and saves never leak into a new departure',()=>{
  assert.equal(returning,true);
  assert.equal(saveKey,'project-raven.return-line.v1');
  assert.equal(sortieStore,'project-raven.return-flight.');
  const store=new Map([['project-raven.campaign30.v1',JSON.stringify({version:6,credits:99,clearedStages:[1,2]})]]);
  const p=loadProfile({getItem:k=>store.get(k)??null});
  assert.deepEqual(p.clearedStages,[]);
  assert.equal(p.credits,0);
  assert.equal(trainingAvailable(p),false);
  assert.equal(stages.length,contracts.length);
  assert.equal(stages[0].title,'회송선');
});
for(const stage of stages)test('Return Line | '+stage.title+' arrivals, art and registered voice takes',()=>{
  const {r,tick}=start(stage.episode);
  assert.equal(stage.id,'return-'+serial(stage.episode));
  assert.ok(stage.mission.liveLaunch);
  assert.ok(stage.openingArt.includes('/sounding/'));
  assert.ok(existsSync('dist/'+stage.openingArt));
  const all=stage.sounding.radio;
  assert.ok(all.length>=3);
  for(const [id,role,line] of all){
    if(stage.sounding.pendingVoices?.includes(id)){
      assert.ok(stage.episode>=19&&stage.episode<=30);
      assert.equal(stage.radio[id][4],null);
      assert.equal(stage.radio[id][1],line);
      assert.ok(stage.radio[id][0]&&line.trim());
      assert.equal(existsSync('dist/assets/sounding/radio/'+id+'.ogg'),false);
      continue;
    }
    const rec=recordings[id];
    if(stage.episode>=19)assert.equal(rec.engine,'fish_drama3');
    const audio=readFileSync('dist/assets/sounding/radio/'+id+'.ogg');
    assert.equal(createHash('sha256').update(audio).digest('hex'),rec.sha256);
    assert.equal(role,rec.role);assert.equal(line,rec.text);
    assert.ok(rec.approved&&takeLengths[stage.radio[id][4]]>0);
  }
  tick(8);assert.ok(Number.isFinite(r.actor.y));assert.ok(r.route.step);
});
test('K-17 | real objects block the mech. Range, line of sight and continuous hold are required',()=>{
  const {r,tick,reach}=start(),[o]=r.route.plan.sites;
  tick(70,{interactHeld:true});assert.equal(r.route.index,0);
  reach(o);r.view.yaw+=Math.PI;
  tick(60,{interactHeld:true});assert.equal(r.route.index,0);
  face(r,o);tick(12,{interactHeld:true});assert.ok(r.route.read>0);
  tick(1);assert.equal(r.route.read,0);
  tick(47,{z:1});
  const hull=r.stage.solids.find(s=>s.id==='station-ticket');
  assert.ok(r.actor.z>=hull.z+hull.d*.5+r.actor.radius*.64-1e-5);
  assert.equal(r.route.index,0);
  tick(1);
  const before=r.shots[1];
  r.view.yaw+=Math.PI;
  for(let i=0;i<40;i++){
    r.receiver={id:o.id,stamp:r.time,hand:'left'};
    tick(1,{xrInput:true,fire:[false,true,false,false]});
  }
  assert.equal(r.shots[1],before);
  assert.equal(r.route.index,1);
  assert.ok(r.route.used.ticket>0);
});
for(const cargo of [true,false])test('K-17 | first completion and settlement, receipt '+cargo,async()=>{
  const {r,tick,reach,events,guards,p}=start();
  const [ticket,,lost]=r.route.plan.sites;
  tick(340);
  // Optional cargo receipt bonus stays collectable on the deck during non-combat steps.
  reach(lost,4,5);tick(10);
  if(cargo){tick(37,{fire:[true,false,false,false]});tick(10);}
  assert.equal(r.route.log.receipt,cargo);
  reach(ticket);tick(40,{interactHeld:true});tick(125);
  assert.equal(r.units.length,3);
  guards();
  const {driver}=await import('../tools/route-pilot.mjs');
  const pilot=driver(r,{first:cargo?0:1});
  const stops=[];
  for(let n=0;n<60*450&&!r.combatComplete&&r.status==='active';n++){
    tick(1,pilot.read());
    if(r.checkpointId&&!stops.includes(r.checkpointId)){
      const saved=JSON.parse(JSON.stringify(checkpointRecord(r)));
      assert.ok(validCheckpoint(saved,stages[0]));
      const again=new ContractSortie(stages[0],r.frame,saved);
      assert.equal(again.route.log.receipt,cargo);
      assert.equal(again.actor.hp,saved.anchor.actor.hp);
      assert.equal(again.route.step.id,r.checkpointId==='breakwater'?'boarding':r.checkpointId==='moored'?'horizon':'ballast');
      assert.equal(again.serviceReceipts.size,0);
      assert.equal(again.stage.links['sea-gate'].origin.y,r.checkpointId==='customs'?0:24.8);
      // Reconstruct pre-weighbridge saves. No ferry should sail early at customs,
      // and a retried boss must never require going through the gate again.
      const old=structuredClone(saved);
      old.signature='1y4l7p';
      const count={customs:3,moored:5,breakwater:7}[r.checkpointId];
      old.ledger.zones=old.ledger.zones.filter(x=>!/^leg-/.test(x))
        .concat(Array.from({length:count},(_,i)=>'leg-'+i));
      assert.ok(validCheckpoint(old,stages[0]));
      const migrated=new ContractSortie(stages[0],r.frame,old);
      assert.equal(migrated.route.step.id,again.route.step.id);
      assert.equal(migrated.stage.links['sea-gate'].origin.y,again.stage.links['sea-gate'].origin.y);
      assert.equal(migrated.route.log.receipt,cargo);
      stops.push(r.checkpointId);
    }
  }
  assert.deepEqual(stops,['customs','moored','breakwater'],JSON.stringify([pilot.report.at(-1),r.actor.hp,r.actor.x,r.actor.y,r.actor.z,r.units.filter(u=>u.hp>0).map(o=>[o.id,o.x,o.y,o.z])]));
  assert.ok(r.combatComplete,JSON.stringify([pilot.report.at(-1),r.actor.hp]));
  assert.equal(r.ledger.kills,14);assert.equal(r.ledger.bounty,12200);assert.equal(r.ledger.salvage,cargo?20000:0);
  assert.equal(r.ledger.gross,contracts[0].maxCR-(cargo?0:20000));
  const lines=events.filter(e=>e.type==='radio').map(e=>e.key);
  assert.deepEqual(lines,['s01-a','s01-b','s01-c','s01-d','s01-m','s01-e','s01-f','s01-h','s01-i','s01-n','s01-o','s01-p','s01-q','s01-j','s01-k']);
  tick(78,{interactHeld:true});assert.equal(r.status,'won');
  assert.ok(settle(p,r.ledger));
  assert.equal(p.credits,r.ledger.net);
  assert.equal(trainingAvailable(p),true);
  assert.deepEqual(p.clearedStages,[1]);
  assert.ok(mailbox(p).find(m=>m.id==='log-01')?.unlocked);
  assert.ok(chapterOpen(p,2));
  assert.equal(settle(p,r.ledger),false);
  assert.equal(p.credits,r.ledger.net);
  const saved=JSON.stringify(p),q=loadProfile({getItem:k=>k===saveKey?saved:null});
  assert.equal(q.credits,p.credits);
  assert.deepEqual(q.clearedStages,[1]);
  assert.equal(q.contracts[1].receipt,cargo);
});

const {checkpointRecord,validCheckpoint}=await import('../dist/src/engine/checkpoints.mjs');
const {wallEntry}=await import('../dist/src/engine/space.mjs');
const {completeService}=await import('../dist/src/engine/fieldwork.mjs');
const {driver:routePilot}=await import('../tools/route-pilot.mjs');
function flyTo(r,tick,until,setup=()=>{},limit=495){
  const pilot=routePilot(r);
  for(let i=0;i<60*limit&&!until()&&!r.combatComplete&&r.status==='active';i++){
    setup();
    tick(1,pilot.read());
  }
  assert.ok(until(),JSON.stringify([r.actor.hp,r.actor.x,r.actor.y,r.actor.z,pilot.report.slice(-2)]));
}
function reachS09(){
  const f=start(2),{r,tick,reach,guards}=f,[post,upper]=r.route.plan.sites;
  const a={x:0,y:3,z:61},b={x:0,y:3,z:43};
  assert.ok(wallEntry(a,b,r.stage)<1);
  tick(130);reach(post);tick(46,{interactHeld:true});tick(185);
  guards();reach(upper,4,7);tick(44,{interactHeld:true});
  assert.equal(r.route.step.kind,'approach');
  let fired=false;
  flyTo(r,tick,()=>r.route.step?.kind==='service',()=>{
    if(r.route.step?.id==='eddy'&&!fired){
      // Model an inefficient early magazine, not a free supply at the first wheel.
      r.mounts[0].remaining=Math.min(263,r.mounts[0].remaining);fired=true;
    }
  });
  assert.ok(fired&&r.route.used['beam-w']>r.route.used['beam-e']);
  assert.equal(r.checkpointId,'sling');
  assert.equal(r.serviceReceipts.size,0);
  assert.equal(r.route.step.kind,'service');
  const feed=r.route.step.site;
  reach(feed);
  assert.equal(r.interaction?.physical,undefined);
  tick(217);
  assert.equal(wallEntry(a,b,r.stage),Infinity);
  assert.ok(wallEntry(a,b,stages[1])<1);
  assert.ok(r.interaction.physical);
  return {...f,feed};
}
test('S-09 | no passive refill. Cancel on departure, accept one receipt, restore raised gate and next objective',()=>{
  const {r,feed,tick,reach,events}=reachS09();
  r.actor.hp-=610;r.actor.repair=0;
  const health=r.actor.hp;
  tick(118);
  assert.equal(r.actor.hp,health);
  assert.equal(r.checkpointId,'sling');
  tick(48,{xrInput:true,fire:[true,false,false,false]});
  assert.notEqual(r.route.haul.insert,null);
  stand(r,feed.x-4,feed.z+10);
  tick(28,{xrInput:true,fire:[true,false,false,false]});
  assert.match(r.stage.mission.scanLabel(r).text,/뗐다/);
  tick(148);
  assert.equal(r.actor.hp,health);
  assert.equal(r.route.haul.insert,null);
  assert.equal(r.serviceReceipts.size,0);
  reach(feed);
  tick(49,{interactHeld:true});
  assert.equal(r.actor.hp,health);
  tick(122);
  assert.equal(r.actor.hp,r.actor.maxHp);
  assert.equal(r.actor.repair,r.frame.repairKits);
  assert.equal(r.serviceReceipts.size,1);
  assert.ok(r.serviceReceipts.get(feed.id).amounts[0]>0);
  assert.equal(completeService(r,feed),null);
  const served=events.filter(e=>e.type==='service');
  assert.equal(served.length,1);
  const saved=JSON.parse(JSON.stringify(checkpointRecord(r)));
  assert.ok(validCheckpoint(saved,r.stage));
  assert.ok(!validCheckpoint(saved,stages[0]));
  const again=new ContractSortie(stages[1],r.frame,saved);
  assert.ok(again.resumedCheckpoint);assert.ok(again.claimedServices.has(feed.id));
  assert.equal(again.route.step.site.id,'lock-II');
  assert.equal(again.stage.blocks.find(b=>b.id==='lock-III').bottom,19.2);
  assert.equal(again.stage.blocks.find(b=>b.id==='lock-II').bottom,-1);
  assert.equal(again.ledger.bounty,r.ledger.bounty);
  assert.equal(events.filter(e=>e.type==='radio'&&e.key==='s02-e').length,1);
  if(pilotSignals['gdn-dock'])assert.equal(events.filter(e=>e.type==='radio'&&e.key==='gdn-dock').length,1);
});
test('Reverse Lock | stock mounts can clear the five patrols and recover the brass tag',()=>{
  const {r,tick,guards,reach,events}=reachS09();
  const [,three,two,one,pipe,brass]=r.route.plan.sites;
  tick(44,{interactHeld:true});tick(137);
  reach(two,-4,7);tick(48,{interactHeld:true});tick(214);
  assert.equal(r.route.step.kind,'flight');
  assert.equal(r.units.find(u=>u.id==='foreman').spec.model,'rival-dredge');
  flyTo(r,tick,()=>r.route.step?.site===one);
  tick(72);reach(brass,4,5);tick(43,{interactHeld:true});tick(14);
  assert.equal(r.route.log.receipt,true);
  reach(one,4,7);tick(48,{interactHeld:true});tick(224);
  reach(pipe);tick(45,{interactHeld:true});tick(422);
  assert.ok(r.combatComplete);
  assert.equal(r.ledger.kills,21);assert.equal(r.ledger.gross,contracts[1].maxCR);
  assert.equal(r.ledger.salvage,28000);
  assert.equal(events.filter(e=>e.type==='machine'&&e.action==='knock').map(e=>e.id).join('/'),'beam-e/beam-w/valve');
  assert.equal(events.filter(e=>e.type==='machine'&&e.action==='flood').map(e=>e.id).join('/'),'lock-III/cage/lock-II/lock-I');
  const expected=r.stage.sounding.radio.map(row=>row[0]==='s02-e'&&pilotSignals['gdn-dock']?'gdn-dock':row[0]);
  assert.deepEqual(events.filter(e=>e.type==='radio').map(e=>e.key),expected);
});

const {projection}=await import('../dist/src/raven/exposure.mjs');
test('Frame 97 | movement resets exposure, the stored frame survives resupply, Muse changes her orbit and leaves a seat',()=>{
  const {r,tick,guards,reach,events}=start(3);
  const [reel,iris,print,seat,negative,feed,right,left,takeup]=r.route.plan.sites;
  const hold=()=>{tick(43,{interactHeld:true});tick(3);};
  assert.equal(projection(r.route,r.time),0);
  tick(92);reach(reel);hold();tick(201);
  assert.equal(projection(r.route,r.time),1);
  const finish=()=>flyTo(r,tick,()=>r.route.step?.kind!=='flight');
  finish();
  reach(right,1,7,27.23);hold();
  assert.equal(r.checkpointId,'gate97');
  assert.equal(r.serviceReceipts.size,0);
  finish();
  tick(4,{x:.96,qb:true});tick(39);
  assert.equal(r.route.roll.length,60);
  assert.ok(r.route.evade);
  reach(iris);hold();assert.equal(r.route.step.kind,'still');
  tick(66);assert.ok(r.route.still>1);
  tick(17,{x:1});assert.equal(r.route.still,0);assert.equal(projection(r.route,r.time),0);
  tick(370);assert.ok(r.route.log.exposed);assert.equal(projection(r.route,r.time),1);
  reach(left,1,7,36.34);hold();
  assert.equal(r.checkpointId,'negative97');
  assert.equal(r.serviceReceipts.size,0);
  tick(160);
  const flash=r.route.splice;
  assert.ok(flash);
  const [direct,memory]=flash.beams;
  assert.ok(Math.abs(Math.hypot(direct.q.x-memory.q.x,direct.q.z-memory.q.z)-12.3)<.0001);
  const before=JSON.stringify(memory.q);
  tick(19,{x:-1});
  assert.equal(JSON.stringify(memory.q),before);
  finish();reach(takeup,1,-7,29.74);hold();
  finish();
  assert.equal(r.route.step.kind,'service');
  tick(182);reach(feed);hold();tick(136);
  assert.equal(r.route.step.site.id,'print');
  const cp=JSON.parse(JSON.stringify(checkpointRecord(r)));
  assert.ok(validCheckpoint(cp,stages[2]));
  const resumed=new ContractSortie(stages[2],r.frame,cp);
  assert.ok(resumed.route.log.exposed);
  assert.equal(resumed.route.roll.length,60);
  assert.ok(Math.abs(resumed.route.roll.at(-1).x-r.route.roll.at(-1).x)<.051);
  assert.equal(resumed.route.step.site.id,'print');
  assert.equal(resumed.claimedServices.size,1);
  reach(print);hold();tick(74);
  const muse=r.units.find(u=>u.id==='muse');
  assert.equal(muse.spec.model,'rival-muse');
  assert.ok(muse.bossBalance);assert.equal(r.museFamiliars.length,3);
  const position=[muse.x,muse.y,muse.z];
  finish();
  assert.notDeepEqual([muse.x,muse.y,muse.z],position);
  assert.ok(Number.isFinite(r.route.jumpCut));assert.equal(r.museFamiliars.length,0);
  assert.ok(events.some(e=>e.type==='warning'&&e.id==='muse'));
  assert.ok(events.some(e=>e.type==='enemyBoost'&&e.id==='muse'));
  tick(208);reach(negative,4);hold();reach(seat);hold();tick(2700);
  assert.equal(r.status,'won');
  assert.equal(r.ledger.kills,18);
  assert.equal(r.ledger.gross,contracts[2].maxCR);
  assert.equal(r.ledger.salvage,35000);
  assert.deepEqual(events.filter(e=>e.type==='radio'&&e.key.startsWith('s03-')).map(e=>e.key),r.stage.sounding.radio.map(row=>row[0]));
});
test('Pilotage | only complete signed takes, no portraits or invented speakers',()=>{
  assert.deepEqual(pilotSignals['gdn-trace'].slice(0,3),['도선','회피 다섯 회 확인. 훈련을 마칩니다. 기록은 제가 인계하겠습니다.',null]);
  for(const [key,signal] of Object.entries(pilotSignals)){
    const record=recordings[key];
    const data=readFileSync('dist/assets/sounding/radio/'+key+'.ogg');
    assert.ok(record.approved&&record.bounds_ok&&record.pitch_ok);
    assert.equal(record.role,'doseon');assert.equal(signal[1],record.text);
    assert.equal(createHash('sha256').update(data).digest('hex'),record.sha256);
    assert.equal(record.reference_sha256,'badb0eb47a10cc37d73be7486ae81229f551278cdc897dac7db7a6c14ebe9596');
    assert.equal(takeLengths[signal[4]],record.seconds);
  }
});

for(const first of [0,1])test('Return Line | first shutter '+first+' persists into the binocular checkpoint and controls the pair',async()=>{
  const {duty}=await import('../dist/src/raven/parallax.mjs');
  const {r,tick,guards,reach,events}=start(4);
  const sensors=r.route.plan.sites;
  const [,,deck,slip,boat,supply]=sensors;
  const hold=()=>{tick(44,{interactHeld:true});tick(3);};
  tick(368);
  reach(sensors[first]);assert.equal(r.stage.mission.contact(r).id,sensors[first].id);
  tick(7,{interactHeld:true});reach(sensors[1-first]);tick(10,{interactHeld:true});
  assert.equal(r.route.index,0,'the held time never transfers');
  const finish=()=>flyTo(r,tick,()=>r.route.step?.kind!=='flight');
  const transfer=(k,jump)=>{
    assert.equal(r.route.step.kind,'stamp');
    const site=r.route.step.marker(r.route);
    assert.equal(site,r.route.loads[k]);
    reach(site,0,0,site.y+.12);tick(70);
    const a=r.actor,ap=a.hp;
    assert.ok(site.departure>0&&a.grounded);
    for(let i=0;i<600&&site.z>9.4;i++)tick();
    assert.ok(r.route.aperture);
    assert.ok(Math.abs(a.z-site.z)<.2);
    if(jump)tick(4,{fly:true});
    tick(85);
    if(jump)assert.equal(a.hp,ap);
    else assert.ok(a.hp<ap);
    assert.ok(Math.abs(a.z-site.z)<1.64,JSON.stringify([k,a.z,a.y,site.z]));
    for(let i=0;i<680&&r.route.step.kind==='stamp';i++)tick();
    assert.equal(r.route.step.kind,'flight');
    assert.ok(r.zones.has(site.id)&&a.grounded&&site.arrived);
    tick(2);
  };
  reach(sensors[first]);hold();finish();
  assert.equal(r.route.firstLens,first);
  transfer(first,true);
  assert.equal(r.checkpointId,'brass');
  const early=new ContractSortie(stages[3],r.frame,JSON.parse(JSON.stringify(checkpointRecord(r))));
  assert.ok(early.route.loads[first].arrived&&!early.route.loads[1-first].arrived);
  assert.equal(early.route.used[sensors[1-first].id],undefined);
  assert.equal(early.serviceReceipts.size,0);
  finish();
  reach(sensors[first]);hold();assert.equal(r.route.index,4,'a second pull on the same shutter cannot advance');
  reach(sensors[1-first]);hold();tick(218);
  reach(sensors[6],1,-7,20.31);hold();
  assert.equal(r.checkpointId,'fingerprint');
  finish();
  transfer(1-first,false);
  finish();
  if(first===0){
    assert.equal(r.route.step.kind,'service');
    reach(boat,5,5);hold();
    assert.ok(r.route.log.receipt,'a physical retrieval stays usable as the tender approaches');
    assert.ok(!r.serviceReceipts.size);
    assert.equal(r.route.step.kind,'service');
    tick(180);
  }else tick(389);
  reach(supply);hold();tick(150);
  const cp=JSON.parse(JSON.stringify(checkpointRecord(r)));
  assert.ok(validCheckpoint(cp,stages[3]));
  const q=new ContractSortie(stages[3],r.frame,cp);
  assert.equal(q.route.firstLens,first);assert.equal(q.route.step.kind,'weigh');
  assert.ok(q.route.used.east!=null&&q.route.used.west!=null);
  assert.equal(q.serviceReceipts.size,1);
  reach(deck,0,0);tick(104);assert.equal(r.route.step.kind,'release');
  tick(154);assert.equal(r.route.step.kind,'release','player must clear both optical axes');
  reach(deck,-9,11);tick(240);
  assert.equal(r.route.step.kind,'flight');
  assert.equal(duty(r.route,r.time),first);
  assert.equal(duty(r.route,r.time+5.48),1-first);
  finish();assert.equal(duty(r.route,r.time),-1);
  reach(boat,4);hold();reach(slip);hold();tick(2700);
  assert.equal(r.status,'won');assert.equal(r.ledger.gross,contracts[3].maxCR);
  assert.deepEqual(events.filter(e=>e.type==='radio'&&e.key.startsWith('s04-')).map(e=>e.key),r.stage.sounding.radio.map(row=>row[0]));
});

test('K-17 | the hand operating a control must own the ray and keep its grip',()=>{
  const {r,tick,events,reach}=start();
  const o=r.route.plan.sites.find(o=>o.id==='ticket');
  reach(o);r.trackedGaze=true;
  function press(aim,button,n){
    for(let i=0;i<n;i++){
      r.receiver=aim?{id:o.id,stamp:r.time,hand:aim}:null;
      tick(1,{xrInput:true,fire:[button==='right',button==='left',false,false]});
    }
  }
  press('left','right',41);assert.equal(r.route.read,0);
  press('right','left',41);assert.equal(r.route.read,0);
  press('left','left',21);assert.ok(r.route.read>.3);
  press('right','right',21);assert.equal(r.route.index,0);
  assert.equal(r.shots[0]+r.shots[1],0);
  press('right','right',21);assert.equal(r.route.index,1);
  assert.deepEqual(r.route.lastLatch,{id:'ticket',ray:'right',control:'right'});
  assert.equal(events.filter(e=>e.type==='station').length,1);
});
test('Return Line | no archived assignment or recording can enter the launch rail',async()=>{
  const {launchBriefing}=await import('../dist/src/raven/hangar-launch.mjs');
  for(const stage of stages){
    const b=launchBriefing(stage),d=stage.sounding;
    assert.equal(b.orbit,true);assert.equal(b.lineId,null);
    assert.match(b.voice.takeId,/^sounding-/);
    assert.ok(['도선','실버핸드'].includes(b.voice.speaker));
    assert.equal(b.caption.text,b.voice.text);assert.equal(b.caption.speaker,b.voice.speaker);
    assert.ok(b.seconds>=b.voice.seconds);
    assert.ok(b.objective.endsWith(d.focus)&&b.threat.endsWith(d.cast));
  }
});
test('S-09 | a queued docking hint expires, ongoing and subsequent story still play',()=>{
  const {r}=start(2);
  const comm=r.comms;
  r.route.step={kind:'service'};r.route.haul={insert:null,release:null};
  r.radio('s02-a');r.radio('gdn-dock');r.radio('s02-b');comm.advance(.016);
  assert.equal(comm.active.key,'s02-a');
  assert.deepEqual(comm.queue.map(c=>c.key),['gdn-dock','s02-b']);
  r.route.haul.insert=1;comm.advance(.016);
  assert.equal(comm.active.key,'s02-a');
  comm.advance(16);comm.advance(.5);
  assert.equal(comm.active?.key,'s02-b');
});

test('Landfall | radio-only glass clears all four hardware reload arcs, including the ready flare',async()=>{
  const {OpticalCombiner}=await import('../dist/src/render/optical-combiner.mjs');
  const {Vector4}=await import('three');
  const {r}=start(5);
  const uniforms=Object.fromEntries(['remaining','spent','ringAlpha','ringFill','ringReady'].map(name=>[name,{value:new Vector4(1,1,1,1)}]));
  const glass={uniforms};
  r.route.step=r.route.plan.steps.at(-1);
  OpticalCombiner.prototype.cool.call(glass,r);
  assert.ok(Object.values(uniforms).every(slot=>slot.value.lengthSq()===0));
  r.route.step=r.route.plan.steps[0];
  OpticalCombiner.prototype.cool.call(glass,r);
  assert.strictEqual(glass.ringRun,r);
});

test('Landfall | the entire straight-in coupling lane and saved pose stand on the quay',()=>{
  const {r}=start(5),o=r.route.plan.sites.find(site=>site.carrier);
  for(let dz=3;dz<=o.reach;dz+=.5){
    assert.equal(r.stage.supportHeight({x:o.x,z:o.z+dz}),o.y-2.62);
  }
  assert.equal(r.stage.supportHeight(r.stage.checkpoints.find(cp=>cp.afterService===o.id)),0);
  assert.equal(r.stage.mission.hudOff(r),false);
});

for(const late of [false,true])test('Landfall | same vector, moving opponent, '+(late?'missed turn':'early finish')+' and one key',async()=>{
  const {translateBetween,skipperTime}=await import('../dist/src/raven/leg05/mission.mjs');
  const {r,tick,events,reach}=start(5);
  const finish=()=>{flyTo(r,tick,()=>r.route.step?.kind!=='flight');tick(52);};
  const at=id=>r.route.plan.sites.find(o=>o.id===id);
  const door=at('home');
  assert.deepEqual(translateBetween(at('vessel'),at('pier'),at('man')),{x:door.x,z:door.z});
  function use(id,y=0){reach(at(id),0,7,y);tick(47,{interactHeld:true});tick(4);}
  tick(300);use('vessel');finish();
  use('echo',6.09);
  assert.equal(r.checkpointId,'reply');finish();
  use('pier');tick(247);
  const hook=at('yoke');
  const {FirstActGuide}=await import('../dist/src/raven/primer.mjs');
  const {defaultBindings,setPadFamily}=await import('../dist/src/engine/bindings.mjs');
  const guide=new FirstActGuide(r),keys=defaultBindings(true);
  guide.tick();tick(50);guide.tick();
  setPadFamily(keys,late?'ps':'xbox');
  assert.match(guide.hint('pad',keys).text,late?/R2.*걸쇠/:/RT.*걸쇠/);
  if(late){
    reach(hook,0,18,29.81);
    assert.equal(r.stage.mission.inspection(r),null);
    tick(21,{fire:[true,false,false,false]});tick(9);
    assert.ok(r.route.log.cut);
  }else use('yoke',29.17);
  assert.equal(r.checkpointId,'crossing');
  const east=new ContractSortie(stages[4],r.frame,JSON.parse(JSON.stringify(checkpointRecord(r))));
  assert.equal(!!east.route.log.cut,late);assert.equal(east.serviceReceipts.size,0);
  finish();
  const marker=r.route.step.marker(r.route);
  reach(marker,0,0,marker.y+.14);tick(91);
  const before=marker.y;
  assert.ok(before<28&&before>12);
  reach(marker,11,5,marker.y+2);tick(51);
  assert.equal(marker.y,before,'the drum brakes when the pilot jumps off');
  reach(marker,0,0,marker.y+.14);tick(249);
  assert.equal(r.checkpointId,'bell');
  const west=new ContractSortie(stages[4],r.frame,JSON.parse(JSON.stringify(checkpointRecord(r))));
  assert.equal(west.stage.links.weight.origin.y,marker.y);
  assert.equal(west.serviceReceipts.size,0);
  finish();tick(370);
  use('leash');use('sherpa');tick(144);
  assert.equal(r.checkpointId,'anchor-sherpa');
  use('man');
  const rival=r.units.find(u=>u.id==='grok');
  assert.equal(rival.sortieReady,false);
  const here=rival.x;
  tick(late?310:11);
  assert.ok(rival.x>here);
  assert.equal(r.route.step.kind,'cross');
  if(late)assert.match(r.stage.mission.scanLabel(r).text,/문지방/);
  for(let n=0;n<360&&r.route.step?.kind==='cross';n++){
    face(r,{x:door.x,z:door.z});tick(1,{z:1,ab:!late&&n===5});
  }
  assert.equal(r.route.log.first,!late);
  assert.equal(r.route.finishAt-r.route.raceAt>skipperTime,late);
  assert.equal(r.route.step.kind,'flight');
  tick(7);
  assert.equal(r.units.filter(u=>u.id==='grok').length,1);
  assert.equal(rival.bossOpeningUntil>r.time,!late);
  finish();assert.ok(r.route.doorAt>r.route.finishAt);
  use('key');assert.equal(r.stage.mission.hudOff(r),true);
  tick(1800);assert.equal(r.stage.mission.hudOff(r),false);
  assert.equal(r.status,'won');
  assert.equal(r.ledger.gross,contracts[4].maxCR);
  assert.equal(events.filter(e=>e.type==='station'&&e.id==='key').length,1);
  assert.deepEqual(events.filter(e=>e.type==='radio'&&e.key.startsWith('s05-')).map(e=>e.key),r.stage.sounding.radio.map(row=>row[0]));
});

test('Return Line | three receiver strengths produce one bearing, even for saturated inputs',async()=>{
  const {listen,bearingOf,phrases}=await import('../dist/src/raven/leg06/mission.mjs');
  const {r}=start(6),sites=r.route.plan.receivers;
  assert.deepEqual(listen([10000,10000,10000]),[1/3,1/3,1/3]);
  for(const [i,weights] of phrases.entries()){
    assert.ok(weights.every(x=>x>0&&x<1));
    assert.ok(Math.abs(1-weights.reduce((a,b)=>a+b))<1e-14);
    const bearing=bearingOf(sites,weights);
    assert.ok(Math.abs(bearing.x)<48&&bearing.z>-52&&bearing.z<29);
    assert.ok([bearing.x<-32,bearing.x>32,bearing.z<-43][i]);
  }
});

test('Return Line | the wrong receiver stays live, and the surviving voice returns after a blackout',async()=>{
  const {checkpointRecord,validCheckpoint}=await import('../dist/src/engine/checkpoints.mjs');
  const {r,tick,events,guards,reach}=start(6),s=r.route;
  const [key,west,relay,east,glove,dock]=s.plan.sites;
  const take=(o,x=0,z=7)=>{reach(o,x,z);tick(47,{interactHeld:true});tick(3);};
  tick(301);
  take(key);assert.equal(s.phrase,0);
  take(east);assert.match(s.flash.text,/약한 신호/);
  assert.equal(s.index,1);assert.equal(s.used.east,undefined);
  take(west);guards();assert.equal(s.phrase,1);
  take(glove,5,5);assert.ok(s.log.receipt);
  take(east);tick(501);
  take(dock,0,9);tick(180);
  const cp=JSON.parse(JSON.stringify(checkpointRecord(r)));
  assert.ok(validCheckpoint(cp,stages[5]));
  const q=new ContractSortie(stages[5],r.frame,cp);
  assert.equal(q.route.step.id,'gem-arrival');
  for(const id of ['west','east','mitt'])assert.ok(q.route.used[id]!=null,id);
  assert.equal(q.route.phrase,1);
  assert.ok(!q.route.used.relay);
  const seen=new Set();
  let dodgeAt=0,side=1,dodged=null;
  for(let i=0;i<6400&&s.step.kind==='flight'&&r.actor.hp>0;i++){
    const u=r.units.find(u=>u.id==='gem');seen.add(s.phrase);
    if(!u)break;
    face(r,{x:u.x,y:u.y+u.center,z:u.z});
    const d=Math.hypot(u.x-r.actor.x,u.z-r.actor.z),atk=u.duelCombat?.attack;
    let qb=false;
    if(atk&&atk!==dodged&&atk.at-r.time<=.26&&atk.at-r.time>=.04&&r.time>=dodgeAt&&r.actor.en>=r.frame.qb.cost){
      qb=true;side*=-1;dodgeAt=r.time+1.35;dodged=atk;
    }
    const near=Math.hypot(u.x-r.actor.x,u.y-r.actor.y,u.z-r.actor.z)<=25;
    const punish=u.stagger>0||u.barrier>0||u.bossOpeningUntil>r.time;
    tick(1,{lock:!r.hard&&d<110,x:qb?side:side*.55,z:atk?.key==='surge'&&d<28?-1:punish?(d>14?1:0):(d>40?1:0),
      qb,ab:d>55&&!qb&&!atk&&r.actor.en>950&&!r.actor.ab,
      fly:u.y-r.actor.y>5&&d<35&&r.actor.en>600,
      fire:[d<=85,near&&(punish||d<=22),d<=120,false],repair:r.actor.hp<4000&&i%45===0});
  }
  assert.ok(r.actor.hp>0);assert.equal(seen.size,2);
  assert.ok(s.split&&s.lightsOut);assert.equal(s.step.kind,'wait');
  tick(143);assert.equal(s.phrase,2);
  take(relay);tick(1600);
  assert.ok(r.combatComplete);assert.equal(r.ledger.bounty,64200);
  assert.deepEqual(events.filter(e=>e.type==='radio'&&/^s06-/.test(e.key)).map(e=>e.key),'abcdefhg'.split('').map(k=>'s06-'+k));
});

test('First act | show five remaining subjects and the next grant, then select just that subject',async()=>{
  const {Hangar}=await import('../dist/src/raven/hangar.mjs');
  const p=freshProfile();
  for(let n=1;n<=6;n++)settle(p,{id:'return-act-'+n,contractId:n,net:36000,score:1});
  for(const id of ['tr-01','tr-02','tr-04'])settle(p,{trainingId:id,id:'test-'+id,time:51,passed:true});
  const h=new Hangar(()=>p,()=>true,()=>true,()=>{},()=>{},null);
  h.unified=true;h.begin(true);
  const a=h.card();
  assert.equal(a.title,'제1막 완료');
  assert.match(a.message,/5개 남았습니다/);
  assert.doesNotMatch(a.message,/미수령/);
  assert.equal(a.facts.at(-2).value,'TR-03 예고 보고 회피');
  assert.match(a.facts.at(-1).value,/GR-01.*20,000 CR/);
  const before=structuredClone(p.training.rewarded);
  h.submit({key:'confirm'},{now:()=>16,busy:()=>false,reduced:()=>true,parked:()=>false,cue:()=>{},draw:()=>{}});
  assert.equal(h.card().training,'tr-03');
  assert.deepEqual(p.training.rewarded,before);
  assert.equal(p.act1Shown,true);
});

function railway(){
  const run=start(7),{r,tick,guards,reach}=run,s=r.route;
  const [points,signal,bell,clip,dock]=s.plan.sites;
  const take=(o,x=0,z=7)=>{reach(o,x,z);tick(46,{interactHeld:true});tick(3);};
  tick(247);
  assert.equal(r.actor.hp,r.frame.ap??8200);assert.equal(r.units.length,0);
  tick(25);guards();take(clip,1,7);assert.ok(s.log.receipt);
  take(s.plan.sites.find(o=>o.id==='west-switch'),1,7);
  assert.equal(s.step.id,'turnout');
  guards();
  take(points,-3,8);
  assert.equal(s.step.kind,'escort');
  return {...run,take,signal,bell,dock,car:r.stage.blocks[0],s,a:r.actor};
}
test('Railway | jump aboard through normal controls, carry the pilot through a turnout and leave the view alone',async()=>{
  const {checkpointRecord,validCheckpoint}=await import('../dist/src/engine/checkpoints.mjs');
  const {tick,r,events,s,car,a,guards,take,bell,dock}=railway();
  assert.notEqual(car,stages[6].blocks[0]);
  assert.equal(car,r.stage.sightline.blocks[0]);
  face(r,{x:33.2,z:46});
  for(let i=0;i<165&&s.rider==null;i++)tick(1,{z:a.x<31.5?1:0,fly:i<27});
  assert.equal(s.rider,0);
  tick(42);
  const yaw=r.view.yaw,offset=[a.x-car.x,a.z-car.z];
  tick(720);
  assert.ok(s.joined);assert.equal(s.rider,0);
  assert.equal(r.view.yaw,yaw);assert.equal(car.z,-95);
  assert.equal(car.x,16.5);assert.equal(a.y,car.h);
  assert.ok(Math.abs(offset[0]-(a.x-car.x))<.02);
  assert.ok(Math.abs(offset[1]-(a.z-car.z))<.02);
  assert.equal(stages[6].blocks[0].z,57);
  assert.equal(s.step.id,'outriders');
  assert.equal(s.astra.faction,'ally');
  assert.ok(!r.projectileTargets({owner:'player'}).includes(s.astra));
  r.hit(s.astra,6000,0,'player');assert.equal(s.astra.hp,4800);
  guards();assert.equal(s.step.id,'tailguard');
  // Pursuers approach on both sides of the tracks. Fly off the moving roof
  // and clear them under normal fire, without changing HP or enemy states.
  const {driver}=await import('../tools/route-pilot.mjs');
  const wing=driver(r,{fast:true});
  for(let i=0;i<60*80&&s.step.id==='tailguard'&&a.hp>0;i++)tick(1,wing.read());
  assert.ok(a.hp>0);assert.equal(s.step.kind,'service');
  tick(179);take(dock,0,8);tick(166);
  assert.ok(s.astra.departed&&r.zones.has('saved-62'));
  const cp=JSON.parse(JSON.stringify(checkpointRecord(r)));
  assert.ok(validCheckpoint(cp,stages[6]));
  const q=new ContractSortie(stages[6],r.frame,cp);
  assert.ok(!q.units.some(u=>u.id==='lost-62'&&!u.departed));
  assert.ok(q.route.joined);assert.equal(q.route.step.id,'interceptor');
  assert.ok(q.route.log.receipt);assert.equal(q.route.trail,14.7);
  assert.deepEqual(q.stage.blocks.slice(0,3),r.stage.blocks.slice(0,3));
  assert.notEqual(q.stage.blocks[0],car);
  const old=structuredClone(cp);
  old.signature='6detnh';
  old.ledger.zones=old.ledger.zones.filter(x=>!/^leg-/.test(x)&&!/^alarm-(turnout|tailguard)$/.test(x))
    .concat(Array.from({length:6},(_,i)=>'leg-'+i));
  assert.ok(validCheckpoint(old,stages[6]));
  const migrated=new ContractSortie(stages[6],r.frame,old);
  assert.equal(migrated.route.step.id,'interceptor');
  assert.ok(migrated.route.joined&&migrated.route.log.receipt);
  for(let i=0;i<60*125&&s.step.id==='interceptor'&&a.hp>0;i++)tick(1,wing.read());
  assert.ok(a.hp>0);assert.equal(s.step.site,bell);
  take(bell,-6,5);tick(1600);
  assert.equal(r.status,'won');assert.equal(r.ledger.bounty,60200);
  assert.equal(r.ledger.gross,contracts[6].maxCR);
  assert.deepEqual(events.filter(e=>e.type==='radio'&&/^s07-/.test(e.key)).map(e=>e.key),'abcghdef'.split('').map(k=>'s07-'+k));
  assert.equal(events.filter(e=>e.type==='machine'&&e.action==='join').length,1);
});
test('Railway | ignoring the distress call lets the outriders destroy the stranded pilot',()=>{
  const {r,s,tick,reach,signal}=railway();
  reach(signal,-8,0);tick(930);
  assert.equal(s.step.id,'outriders');
  tick(180);assert.ok(s.astra.hp>0&&s.astra.hp<4800);
  assert.match(s.plan.hint(r,s).text,/아스트라 6.2.+AP/);
  tick(60*50);
  assert.ok(r.zones.has('mission-failed')&&!r.zones.has('saved-62'));
  assert.equal(r.status,'lost');
});
test('Railway | train waits for a pilot on the bridge and resumes with no boarding requirement',()=>{
  const {tick,s,r,car,a}=railway();
  tick(567);const z=car.z;
  tick(120);assert.ok(Math.abs(z-car.z)<.1);assert.ok(!s.joined);
  assert.match(s.plan.hint(r,s).text,/대기/);
  r.view.yaw=a.yaw=r.view.pitch=0;
  for(let i=0;i<940&&a.z>-74;i++)tick(1,{z:1});
  assert.ok(a.z<-74);assert.equal(a.y,0);assert.equal(s.rider,null);
  tick(534);
  assert.ok(s.joined);assert.equal(s.step.id,'outriders');
});
test('Railway | flying from a moving roof immediately releases the passenger',()=>{
  const {tick,s,r,car,a}=railway();
  tick(180);
  stand(r,car.x,car.z,car.h);tick(2);
  assert.equal(s.rider,0);const z=a.z;
  tick(3,{fly:true});assert.equal(s.rider,null);
  tick(15,{fly:true,qb:true,x:1});
  assert.ok(a.y>car.h+.6);assert.ok(Math.abs(a.z-car.z)>1.55);
  assert.ok(Math.abs(car.z-z)>1.5);
});

test('Byoyomi | one move removes the surrounded chain and its mirror defends before capture',async()=>{
  const {review,tryStone}=await import('../dist/src/raven/leg08/mission.mjs');
  for(const first of [0,1]){
    const [a,b]=review(first);
    assert.equal(a.taken.length,3);assert.equal(b.taken.length,0);
    assert.equal(a.i,first?-4:4);assert.equal(a.i,-b.i);assert.equal(a.side,b.side);
    assert.equal(tryStone(b.board,b.i,b.j,-b.side),null);
    assert.equal(tryStone(b.board,10,0,1),null);
    const q=new Int8Array(361);for(const i of [161,179,181,199])q[i]=-1;
    assert.equal(tryStone(q,0,0,1),null);
  }
});
test('Byoyomi | a fresh frame can pass the tender junction. An exhausted one has one service anchor',async()=>{
  const {needsTender}=await import('../dist/src/raven/carrier.mjs');
  const {r}=start(8),s=r.route;
  const gate=s.plan.steps.find(st=>st.kind==='service');
  assert.equal(gate.skip(r,s),true);
  assert.equal(needsTender(r),false);
  r.mounts[0].remaining=117;
  assert.equal(gate.skip(r,s),false);
  assert.deepEqual(r.stage.checkpoints.map(p=>p.afterService),[undefined,'sherpa']);
});
for(const first of [0,1])test('Byoyomi | full input route, saved clock, raised stones, both duels and the empty chair '+first,async()=>{
  const {checkpointRecord,validCheckpoint}=await import('../dist/src/engine/checkpoints.mjs');
  const {driver}=await import('../tools/route-pilot.mjs');
  const {terrainHeight,wallEntry}=await import('../dist/src/engine/space.mjs');
  const {liftAt,topOfPress}=await import('../dist/src/raven/leg08/mission.mjs');
  const {r}=start(8),s=r.route;
  r.stage.selectDocks(r,!!first);
  const device=driver(r,{first,fast:false});
  const calls=[],rests=[],sides=new Set(),active=r.stage.berth;
  let count=0,risen=0,plungers=0,last=null;
  for(let i=0;i<60*515&&!r.combatComplete&&r.status==='active';i++){
    r.step(salvoTrigger(r,device.read()),1/60);
    for(const e of r.drain()){
      if(e.type==='radio'&&e.key.startsWith('s08-'))calls.push(e.key);
      if(e.type==='checkpoint'){
        const saved=JSON.parse(JSON.stringify(checkpointRecord(r)));
        assert.ok(validCheckpoint(saved,stages[7]));
        const q=new ContractSortie(stages[7],r.frame,saved);
        assert.equal(q.route.first,first);assert.equal(q.route.quadrant,s.quadrant);
        assert.ok(q.route.quadrant>=0&&q.route.quadrant<=3);
        assert.equal(q.route.move,s.move);
        if(e.id==='review'){
          assert.equal(q.route.step.id,'review');
          assert.equal(q.actor.hp,saved.anchor.actor.hp);
          assert.ok(q.mounts[0].remaining<q.frame.weapons[0].capacity);
          assert.equal(q.serviceReceipts.size,0);
        }else{
          assert.equal(e.id,'anchor-sherpa');
          assert.equal(q.actor.hp,q.actor.maxHp);
          assert.equal(q.mounts[0].remaining,q.frame.weapons[0].capacity);
          assert.equal(q.serviceReceipts.size,1);
        }
        rests.push(e.id);
      }
    }
    const side=first?1:-1;
    if(s.step?.id==='sente'||s.step?.id==='gote'){
      const k=s.step.id==='sente'?'game-a':'game-b';
      sides.add(active.livery(r,k).id);
    }
    if(s.net!==last&&s.net){last=s.net;count++;}
    if(s.move===2&&r.time-s.stoneAt>.95&&r.time-s.stoneAt<1.1){
      const floor=terrainHeight({x:36*side,z:18,y:10,radius:.3},r.stage);
      assert.ok(Math.abs(floor-4.27)<.004);
      risen++;
    }
    if(i%39===0&&liftAt(s.net,r.time)>.45){
      const high=liftAt(s.net,r.time)*topOfPress;
      for(const hole of s.net.holes){
        if(!hole)continue;
        const {x,z}=hole;
        const y=terrainHeight({x,z,y:24,radius:.01},r.stage);
        assert.ok(Math.abs(high-y)<.008,JSON.stringify({x,z,y,high}));
        const h=wallEntry({x,y:22,z},{x,y:.27,z},r.stage);
        assert.ok(Math.abs(22-h*21.73-high)<.008);
        plungers++;
      }
    }
  }
  assert.ok(r.combatComplete,JSON.stringify([device.report,r.actor.hp]));
  assert.deepEqual(calls,'abcgdef'.split('').map(k=>'s08-'+k));
  assert.deepEqual(rests,['review','anchor-sherpa']);
  assert.equal(s.move,2);assert.equal(s.first,first);
  assert.equal(s.quadrant,s.loss.indexOf(Math.max(...s.loss)));
  assert.equal(sides.size,2);
  assert.ok(s.loss.reduce((u,v)=>u+v,0)>15000);
  assert.ok(count>=2&&risen>0&&plungers>5);
  assert.ok(r.stage.links['go-drop-'+(first?'w':'e')].body.enabled===false);
  assert.equal(r.serviceReceipts.size,1);
});

test('Byoyomi | wait through the arrival call without taking fire before entering the bridge',()=>{
  const {tick,r,events}=start(8);
  tick(22*60);
  assert.equal(r.actor.hp,r.actor.maxHp);
  assert.equal(r.units.filter(u=>u.hp>0).length,0);
  assert.equal(r.route.step.kind,'approach');
  assert.equal(events.filter(e=>e.type==='radio'&&e.key==='s08-a').length,1);
  tick(60*3,{z:1});
  assert.equal(r.route.step.id,'witnesses');
});
