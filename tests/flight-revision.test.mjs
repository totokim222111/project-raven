import test from 'node:test';
import assert from 'node:assert/strict';

process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {carrier,carrierSave}=await import('../dist/src/raven/carrier.mjs');
const {checkpointSignature,checkpointRecord,validCheckpoint}=await import('../dist/src/engine/checkpoints.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {center}=await import('../dist/src/engine/space.mjs');
const {giantPose,axle,socket}=await import('../dist/src/raven/cast-rig.mjs');
const {threatLabel}=await import('../dist/src/ui/threat-glass.mjs');
const {targetTactic}=await import('../dist/src/ui/target-sight.mjs');

function tick(r,count=1,interactHeld=false){
  for(let i=0;i<count;i++){r.step({...idleInput(),interactHeld},1/60);r.drain();}
}
for(const [n,z,boss] of [[12,52,'c01-raid'],[18,50,'c02-raid']]){
  test('Departure '+n+' saves the approach, with no refill or repeated escort on retry',()=>{
    const stage=stages[n-1],p=freshProfile(),frame=outfit(p);
    const r=new ContractSortie(stage,frame,null,{campaignProfile:p});
    r.step(idleInput(),0);tick(r,210);
    assert.equal(r.route.step.id,boss);
    assert.ok(!r.route.steps.some(s=>s.kind==='service'));
    assert.equal(r.serviceReceipts.size,0);
    const rec=JSON.parse(JSON.stringify(checkpointRecord(r)));
    for(const previous of [false,true]){
      if(previous){
        rec.signature=checkpointSignature({...stage,checkpoints:[carrierSave(carrier(0,z))]});
        rec.ledger.zones.push('leg-1');
      }
      assert.ok(validCheckpoint(rec,stage));
      const resume=new ContractSortie(stage,frame,rec,{campaignProfile:p,retryBuild:p});
      tick(resume,4);
      assert.equal(resume.route.step.id,boss);
      assert.equal(resume.actor.hp,resume.actor.maxHp);
      const ids=resume.units.map(u=>u.id);
      assert.equal(new Set(ids).size,ids.length);
      assert.ok(ids.includes(n===12?'c01-boss':'c02-camel'));
    }
  });
}

test('A destroyed actuator lowers the actual shared core socket. Shooting the head can still end the encounter.',()=>{
  const p=Object.assign(freshProfile(),{loopCount:3,endingsUnlocked:['frontier','sovereign'],altBranchesCleared:['act3-doseon-trace','act4-doseon-scan']});
  const r=new ContractSortie(stages[27],outfit(p),null,{campaignProfile:p});
  r.step(idleInput(),0);
  for(let i=0;i<10&&!r.route.step.cast;i++){
    const step=r.route.step;
    if(step.site){
      const o=step.site;
      Object.assign(r.actor,{x:o.x,z:o.z+6,y:0,vx:0,vy:0,vz:0,grounded:true});
      r.view.yaw=r.actor.yaw=0;r.view.pitch=Math.atan2(o.y-r.actor.center,6);
      tick(r,65,true);tick(r,9);
    }else{
      for(const u of r.units)if(u.faction==='enemy')u.hp=0;
      tick(r,2);
    }
  }
  assert.ok(r.route.step.cast);
  const duel=r.stage.checklist.find(x=>x.label.includes('머리 또는 코어'));
  assert.ok(duel);
  assert.equal(duel.progress(r),null,'a shared health bar must not report two kills');
  tick(r,247);
  const get=id=>r.units.find(u=>u.id===id);
  const knee=get('cast-left'),core=get('cast-core'),head=get('cast-head');
  const expected=axle(giantPose(r.route.elapsed),-1);
  assert.ok(Math.abs(center(knee).y-expected.y)<1);
  const hit=u=>r.hit(u,1e7,0,'player',center(u),1,'plasma',center(r.actor),{});
  hit(knee);
  assert.ok(knee.hp<=0&&r.route.failedDrive>0);
  while(r.route.elapsed<10.75&&r.status==='active'&&r.route.step.cast)tick(r);
  const t=r.route.elapsed;
  assert.ok(center(core).y<socket(t,false).y-10);
  assert.ok(Math.abs(center(core).y-socket(t,false,0,r.route.failedDrive).y)<1);
  hit(head);tick(r,4);
  assert.equal(head.hp,core.hp);
  assert.ok(r.route.step.cut&&get('cast-right').departed);
});
test('Attack and lock text names the counter and actual selected socket',()=>{
  for(const [kind,action] of [['laser','측면 QB'],['proximity','범위 이탈'],['ring','상승'],['read','방향 전환']])
    assert.equal(threatLabel({kind}),action);
  const armor={guard:{front:.5}};
  for(const [type,label] of [['shell','외피 걸쇠'],['castAxle','구동축'],['c01Leg','냉각 관절']])
    assert.equal(targetTactic({type,spec:armor},{}),label);
});

const {failureReview,recordLoss}=await import('../dist/src/raven/flight-record.mjs');
test('The loss screen remembers the largest recent hit in view space and expires it',()=>{
  const r={time:4,actor:{hp:0,x:0,z:0,yaw:-1,en:524},view:{yaw:Math.PI/2},stage:{episode:1}};
  const result=()=>failureReview(r,{summary:[{}],details:[]}).review.map(v=>v.value).join(' ');
  recordLoss(r,1900,null,'beam',false,{x:0,z:48});
  r.view.yaw=0;r.actor.en=90;
  recordLoss(r,29,null,'rapid',false,{x:0,z:-16});
  assert.match(result(),/우측.*EN 524/);
  r.time=11;assert.doesNotMatch(result(),/EN 524/);
  r.lossTape.forecast={at:11,type:'boost'};
  assert.match(result(),/같은 쪽 QB/);
  r.time=17;assert.doesNotMatch(result(),/같은 쪽 QB/);
});
test('Hovering over freight and landing on the wrong deck give different instructions',()=>{
  const testRead=stages[3].mission.scanLabel;
  const actor={x:3,y:9,z:1,hovering:true};
  const route={step:{kind:'stamp',marker:()=>({x:0,y:0,z:0}),choices:()=>[]},elapsed:4};
  const run={actor,route,time:4};
  assert.match(testRead(run).text,/호버 해제.*화차/);
  actor.y=.8;
  assert.match(testRead(run).text,/호버 해제/);
  actor.y=9;actor.hovering=false;actor.grounded=true;
  assert.match(testRead(run).text,/아래층/);
});

test('Both open archive wells admit a frame and a clear shot while their roof edges remain solid',async()=>{
  const {wallEntry}=await import('../dist/src/engine/space.mjs');
  const stage=stages[21];
  const r=new ContractSortie(stage,outfit(freshProfile()),null,{campaignProfile:freshProfile()});
  for(const compact of [false,true]){
    r.stage.selectDocks(r,compact);
    assert.equal(r.stage.compactDocks,compact);
    for(const z of [-78,-42]){
      const shot=x=>wallEntry({x,y:76,z},{x,y:35,z},r.stage);
      for(const x of [-6,0,6])assert.equal(shot(x),Infinity);
      assert.ok(shot(24)<1);
      Object.assign(r.actor,{x:0,y:69,z,hovering:false,grounded:false,vy:-10});
      tick(r,108);
      assert.ok(r.actor.y<50,'frame held over open hatch '+z+' at '+r.actor.y);
    }
  }
});

test('Sights keep the bearing clear of the evade message at low and high elevations',async()=>{
  const {clearAimReading}=await import('../dist/src/ui/sight-glass.mjs');
  for(const [scale,sight] of [[1.44,.85],[.78,.83],[.556,.83]]){
    const box={scale,sightScale:sight};
    const size=Math.max(13,10/(scale*sight));
    for(let i=80;i<=240;i++){
      const point={x:394,y:250+(i-250)*sight};
      const y=clearAimReading(box,point,150,224,size);
      const edge=19/(scale*sight);
      assert.ok(i+edge<y-size||i-edge>y+size*.35,[scale,i,y].join(' '));
    }
    assert.equal(clearAimReading(box,{x:660,y:170},150,224,size),150);
    assert.equal(clearAimReading({...box,projected:true},{x:400,y:170},150,224,size),150);
  }
});

test('C-03 counts the three clasps and two escorts needed to advance',()=>{
  const row=stages[19].checklist.find(row=>row.label.includes('걸쇠'));
  assert.match(row.label,/걸쇠 3개와 호위기 2기/);
  assert.deepEqual(row.progress({units:[],priorDefeats:new Set(['clasp-2','clasp-3'])}),{current:2,total:5});
});
