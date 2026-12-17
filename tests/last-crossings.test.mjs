import {terrainHeight} from '../dist/src/engine/space.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {freshProfile,decisionOpen,resolveEndingRoute,finishCrossing,voyageClears,loadProfile,saveKey}=await import('../dist/src/raven/profile.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {checkpointRecord,validCheckpoint}=await import('../dist/src/engine/checkpoints.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');

function pilot(path){
  const p=freshProfile();
  if(path==='true-agi'){
    p.loopCount=3;p.endingsUnlocked=['frontier','sovereign'];p.altBranchesCleared=['act3-doseon-trace'];
  }
  if(path)p.altBranchesCleared.push(path==='true-agi'?'act4-doseon-scan':'act4-'+path);
  return p;
}
function play(n,path='frontier',p=pilot(path)){
  const r=new ContractSortie(stages[n-1],outfit(p),null,{campaignProfile:p,branch:n===23?(path==='true-agi'?'act4-doseon-scan':'act4-'+path):null});
  r.step(idleInput(),0);
  const tick=(seconds,input={})=>{
    for(let j=0;j<Math.ceil(seconds*30)&&r.status==='active';j++){
      const front=r.route.surge;
      const dodge=front&&!front.crossed&&Math.hypot(r.actor.x-front.x,r.actor.z-front.z)-front.radius<44;
      r.step({...idleInput(),fly:!!dodge,repair:r.actor.hp<2200,...input},1/30);
      r.events.length=0;
      assert.ok(Number.isFinite(r.actor.y));
    }
  };
  function face(o,d=6){
    const a=r.actor;
    // The elevated switch panels in the rail yard are operated from the
    // upper deck. Sample the same physical surface used by the player.
    const y=o.id?.startsWith('tap-')?terrainHeight({...a,x:o.x,z:o.z+d,y:o.y},r.stage):0;
    if(o.id?.startsWith('tap-'))assert.ok(Math.abs(o.y-y-2)<.6,'access height '+o.id);
    Object.assign(a,{x:o.x,z:o.z+d,y,vx:0,vy:0,vz:0,grounded:true});
    r.view.yaw=a.yaw=0;r.view.pitch=Math.atan2(o.y-a.y-a.center,d);
  }
  const clear=()=>{for(const u of r.units)if(u.faction!=='ally')u.hp=0;};
  return {r,tick,face,clear};
}
for(let n=19;n<=30;n++)for(const path of n<23?['frontier']:['frontier','sovereign','true-agi']){
 test('Return Line '+n+' · '+path+' · physical access, objectives and exit',()=>{
  const {r,tick,face,clear}=play(n,path);
  const lines=[];
  r.comms.observe=(event,call)=>{if(event==='start'&&call.key.startsWith('s'+n+'-'))lines.push(call.key);};
  if(n>=24)assert.equal(r.route.branch,path);
  if(n===23)assert.equal(r.route.decision,path==='true-agi'?'act4-doseon-scan':'act4-'+path);
  for(let j=0;j<25&&r.status==='active';j++){
    const step=r.route.step,idx=r.route.index;
    if(!step){tick(20);break;}
    if(step.kind==='guard'){
      while(r.route.index===idx&&r.status==='active'&&r.route.elapsed<step.duration+3){
        if(step.escort){
          const boat=r.units.find(u=>u.type==='lifeboat');
          face(boat,9);
        }
        clear();tick(.75);
      }
    }else if(step.kind==='flight'){
      tick(6.3);clear();tick(.25);
    }else if(step.kind==='use'||step.kind==='service'){
      if(step.kind==='service')tick(4);
      // Interactions are disabled during an ACS break. Wait out the actual
      // stagger from the last salvo before testing the one-second input.
      if(r.actor.stagger>0)tick(r.actor.stagger+1/30);
      assert.ok(!(r.actor.stagger>0));
      face(step.site,step.kind==='service'?8:step.site.y>10?10:6);
      tick(1,{interactHeld:true});tick(step.kind==='service'?4:.1);
      if(step.kind==='service'){
        const saved=JSON.parse(JSON.stringify(checkpointRecord(r)));
        assert.ok(validCheckpoint(saved,stages[n-1]));
        const again=new ContractSortie(stages[n-1],r.frame,saved,{campaignProfile:pilot(path)});
        assert.equal(again.route.index,idx+1);
        assert.equal(again.route.branch,r.route.branch);
        assert.equal(again.serviceReceipts.size,1);
      }
     }else{
      for(let k=0;k<220&&r.route.index===idx&&r.status==='active';k++)tick(.1);
    }
    assert.notEqual(r.route.index,idx,JSON.stringify({n,path,step:step.id??step.label,idx,status:r.status,time:r.time,fail:r.stage.failMessage}));
  }
  assert.equal(r.status,'won');assert.equal(r.ledger.contractId,n);
  const prefix='s'+n+'-'+(n<23?'':path==='true-agi'?'t':path[0]);
  assert.deepEqual(lines,Object.keys(r.stage.radio).filter(id=>id.startsWith(prefix)));
 });
}
test('19 · pending captions stay silent and completed recordings use their voyage cue',()=>{
  const {r}=play(19),played=[];
  r.comms.attach({radio:{buffer:id=>played.push(id)},playStory:(call,start)=>{played.push(call.key);start(3);}});
  for(let j=0;j<40;j++){r.step(idleInput(),1/30);r.comms.advance(1/30);}
  const cue=r.stage.radio['s19-a'][4];
  assert.equal(r.comms.current.text,r.stage.radio['s19-a'][1]);
  if(cue){assert.equal(cue,'sounding-s19-a');assert.ok(played.includes('s19-a'));return;}
  assert.deepEqual(played,[]);assert.equal(r.comms.current.captionOnly,true);
});
test('30 · dispatch, debrief, save and reload return to the first pier',async()=>{
  const {default:edition}=await import('../dist/src/raven/edition.mjs');
  const p=pilot('sovereign');p.clearedStages=Array.from({length:29},(_,i)=>i+1);
  const store=new Map([[saveKey,JSON.stringify(p)]]);
  const db={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  const app=edition.open(db),profile={campaign:{records:{}},paidRuns:[]};
  assert.equal(app.latestStage().episode,30);assert.equal(app.available(30),true);
  const r=app.sortie(app.latestStage());
  assert.equal(r.route.branch,'sovereign');
  for(let i=0;i<1500&&r.status==='active';i++){
    const target=r.route.step?.site,cmd=idleInput();
    if(target){
      Object.assign(r.actor,{x:target.x,z:target.z+6,vx:0,vy:0,vz:0,y:0,grounded:true});
      r.view.yaw=r.actor.yaw=0;r.view.pitch=Math.atan2(target.y-r.actor.center,6);
      cmd.interactHeld=i%60<45;
    }
    cmd.fire.fill(i%60<45);r.step(cmd,1/30);
    assert.ok(!r.events.some(e=>e.type==='playerFire'));r.events.length=0;
  }
  assert.equal(r.status,'won');assert.ok(app.settle(profile,r));assert.equal(r.ending,'sovereign');
  assert.deepEqual(profile.campaign.completed,[]);assert.deepEqual(loadProfile(db).endingsUnlocked,['sovereign']);
  const reloaded=edition.open(db);assert.equal(reloaded.latestStage().episode,1);assert.equal(reloaded.available(30),false);
  assert.equal(loadProfile(db).loopCount,2);
});
test('19 · losing one cable ends the sortie',()=>{
 const {r,tick,face,clear}=play(19);face(r.route.step.site);tick(1,{interactHeld:true});tick(.4);clear();tick(.4);
 const relay=r.units.find(u=>u.type==='relay');assert.ok(relay);relay.hp=0;tick(2);assert.equal(r.status,'lost');
});
test('23 · scanner cannot bypass the earlier trace, capture has a deadline',()=>{
 const {r,tick,face}=play(23,'true-agi',freshProfile());assert.equal(r.route.decision,'act4-frontier');
 const t=play(23,'true-agi');t.face(t.r.route.step.site);t.tick(1,{interactHeld:true});t.tick(87);assert.equal(t.r.status,'lost');
});
test('26 · the rescue boat waits for an escort and can be lost',()=>{
 const {r,tick,face}=play(26,'sovereign');face(r.route.step.site);tick(1,{interactHeld:true});tick(.3);
 r.actor.x=73;tick(1);const s=r.route.distance;tick(2);assert.equal(s,r.route.distance);
 r.units.find(u=>u.type==='lifeboat').hp=0;tick(1);assert.equal(r.status,'lost');
});
test('30 · all three campaigns and loop progress survive serialization independently of lifetime clears',()=>{
 let p=freshProfile();p.credits=321000;p.arenaCleared=['A-01'];
 for(const path of ['sovereign','frontier','true-agi']){
   for(let n=1;n<=30;n++){
     if(!p.clearedStages.includes(n))p.clearedStages.push(n);
     const id=n===17&&path==='true-agi'?'act3-doseon-trace':n===23?(path==='true-agi'?'act4-doseon-scan':'act4-'+path):null;
     if(id)assert.ok(decisionOpen(p,id));
     if(n>=24)assert.equal(resolveEndingRoute(p),path);
     assert.ok(finishCrossing(p,n,path,id));
     p=loadProfile({getItem:k=>k===saveKey?JSON.stringify(p):null});
   }
   assert.deepEqual(voyageClears(p),[]);assert.ok(p.endingsUnlocked.includes(path));
   assert.equal(p.clearedStages.length,30);assert.equal(p.credits,321000);
   assert.equal(finishCrossing(p,30,path),false);
 }
 assert.equal(p.loopCount,3);
});
