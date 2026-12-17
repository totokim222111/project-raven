import assert from 'node:assert/strict';
import test from 'node:test';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit,salvoTrigger}=await import('../dist/src/raven/sortie.mjs');
const {arenaRoster,hiddenArenaRoster}=await import('../dist/src/raven/season.mjs');
const {arenaWon,arenaAvailable,freshProfile,upgradeCap,settle,crossingReward,finishCrossing,decisionOpen,
  mailbox,markMailRead,saveKey,loadProfile,earnedB,upgrade}=await import('../dist/src/raven/profile.mjs');
const {markPressureFloor,patrolBurst,pressureAlert}=await import('../dist/src/engine/enemy-projectiles.mjs');
const {advanceBossHazards}=await import('../dist/src/engine/boss-patterns.mjs');
const {stageTransmission}=await import('../dist/src/engine/radio-voice.mjs');
const {takeLengths,reactions}=await import('../dist/src/raven/return-log.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {driver}=await import('../tools/route-pilot.mjs');

const reload=p=>loadProfile({getItem:key=>key===saveKey?JSON.stringify(p):null});
const paper=p=>mailbox(p).find(x=>x.id==='log-28');
function credit(p,id,key){
  const r={id:key,contractId:id,score:85,grade:'A',time:200,kills:8,net:1000};
  assert.equal(settle(p,r),true,'pay '+key);
  assert.equal(settle(p,r),false,'duplicate '+key);
}
test('Return Line | three voyages, no repeat rewards or early signature, sealed mail survives resets',()=>{
  let p=freshProfile();
  for(const [index,route] of ['frontier','sovereign','true-agi'].entries()){
    let bench=0,missions=0;
    const third=index===2;
    assert.equal(p.loopCount,index+1);
    assert.equal(upgradeCap(p,'atk'),[8,12,16][index]);
    assert.equal(decisionOpen(p,'act3-doseon-trace'),third);
    assert.equal(decisionOpen(p,'act4-doseon-scan'),false);
    assert.ok(!paper(p).body.includes('003'));
    for(let n=1;n<=30;n++){
      const decision=n===17?(third?'act3-doseon-trace':'act3-'+route):
        n===23?(third?'act4-doseon-scan':'act4-'+route):null;
      const before=p.b,gain=crossingReward(p,n);
      if(index)assert.equal(gain,20);
      missions+=gain;
      credit(p,n,index+'/'+n);
      assert.equal(p.b,before+gain);
      p=reload(p);
      assert.equal(crossingReward(p,n),0);
      for(const e of [...arenaRoster,...hiddenArenaRoster]){
        if(arenaWon(p,e.rank)||!arenaAvailable(p,e.rank))continue;
        const b=p.b,round={id:'bench/'+index+'/'+e.rank,arenaRank:e.rank};
        assert.equal(settle(p,round),true);assert.equal(settle(p,round),false);
        p=reload(p);bench+=p.b-b;
      }
      const after=p.b;
      assert.equal(finishCrossing(p,n,route,decision),true,'leg '+n);
      if(n===17)assert.equal(decisionOpen(p,'act4-doseon-scan'),third);
      if(n===28){
        assert.equal(paper(p).unlocked,true);
        assert.equal(paper(p).body.includes('003'),third);
        assert.equal(paper(p).sealed,undefined);
        if(third){
          assert.equal(paper(p).read,false);
          assert.match(paper(p).body,/001.*미달[\s\S]*002.*미달[\s\S]*003.*통과/);
        }
        markMailRead(p,'log-28');
      }
      if(n<30){
        credit(p,n,'repeat'+index+'/'+n);
        assert.equal(p.b,after);
      }
    }
    p=reload(p);assert.deepEqual(p.voyage,[]);
    assert.equal(missions,[1400,600,600][index]);
    assert.equal(bench,[1700,600,600][index]);
    assert.equal(earnedB(p),[3100,4300,5500][index]);
  }
  assert.deepEqual(p.endingsUnlocked,['frontier','sovereign','true-agi']);
  assert.match(paper(p).body,/선발권　도선/);
  for(const key of ['atk','hp','def','repair','kits']){
    const max=upgradeCap(p,key);
    for(let k=0;k<max;k++)assert.ok(upgrade(p,key));
    assert.ok(!upgrade(p,key));
  }
  assert.equal(p.b,0);
  assert.equal(earnedB(reload(p)),5500);
});

test('Return Line | repeat flights use private radio cues and approved voice IDs',()=>{
  const p=freshProfile(),v={...p,loopCount:3,endingsUnlocked:['frontier','sovereign'],
    altBranchesCleared:['act3-doseon-trace','act4-doseon-scan']};
  for(const [key,id] of Object.entries({'s03-e':'rx-screen','s06-d':'rx-neon','s08-c':'rx-mirror','s16-d':'rx-log','s27-tc':'rx-twins'})){
    const stage=stages[Number(key.slice(1,3))-1],base=stageTransmission(stage,key);
    const r=new ContractSortie(stage,outfit(v),null,{campaignProfile:v});
    const call=stageTransmission(r.stage,key);
    assert.equal(call.takeId,'sounding-'+id);
    assert.ok(takeLengths[call.takeId]>0);
    assert.equal(call.text,reactions[id][2]);assert.equal(call.speaker,base.speaker);
    assert.doesNotMatch(call.text,/회차|또 왔|지난번/);
    assert.deepEqual(stageTransmission(stage,key),base);
    const again=new ContractSortie(stage,outfit(p),null,{campaignProfile:p});
    assert.deepEqual(stageTransmission(again.stage,key),base);
  }
});

test('Return Line | the harbour reacts to a loss only on voyage three',()=>{
  for(const loopCount of [1,2,3]){
    const p=Object.assign(freshProfile(),{loopCount}),level=upgradeCap(p,'hp');
    p.up={atk:level,hp:level,def:level};
    const r=new ContractSortie(stages[0],outfit(p),null,{campaignProfile:p}),received=[];
    r.stage.mission.beginReel(r,null,false);r.step(idleInput(),0);
    const pilot=driver(r,{fast:true});
    r.comms.observeRequest=e=>{if(e.key==='rx-contact')received.push(e);};
    for(let i=0;i<120*60&&r.status==='active'&&r.kills<4;i++){
      r.step(salvoTrigger(r,pilot.read()),1/60);r.drain();
    }
    assert.ok(r.kills>=1);
    assert.equal(received.length,loopCount===3?1:0);
    if(loopCount===3){
      assert.equal(received[0].speaker,'외항 관제');
      assert.match(received[0].text,/AI/);assert.equal(received[0].captionOnly,false);
    }
  }
});
function field(){
  const actor={id:'player',x:0,y:0,z:0,radius:1.9,center:2,hp:10000,vx:0,vy:0,vz:0};
  const foe={...actor,id:'gunner',z:-30,type:'battery',faction:'enemy',spec:{},fieldReady:0};
  const shots=[];
  const r={actor,time:10,serial:0,hazards:[],units:[foe],stage:{sounding:true,episode:4,blocks:[],solids:[]},
    emit(){},hit(a,n){a.hp-=n;},shot(...params){const round={params};shots.push(round);return round;}};
  return {actor,foe,r,shots};
}
test('Return Line | three fixed pulses, a warning and escape by altitude or distance',()=>{
  for(const mode of ['stay','climb','leave','first','wall']){
    const {r,actor,foe}=field();
    if(mode==='first')r.stage.episode=1;
    if(mode==='wall')r.stage.groundEntry=()=>.25;
    markPressureFloor(r,foe);
    if(mode==='wall'||mode==='first'){assert.equal(r.hazards.length,0);continue;}
    assert.equal(r.hazards.length,1);
    markPressureFloor(r,{...foe,fieldReady:0});assert.equal(r.hazards.length,1);
    assert.equal(pressureAlert(r).danger,true);
    for(let i=0;i<60;i++)advanceBossHazards(r,1/60);
    assert.equal(actor.hp,10000);
    if(mode==='leave')actor.x+=17;
    if(mode==='climb')actor.y+=11;
    assert.equal(Boolean(pressureAlert(r)),mode==='stay');
    assert.equal(r.hazards[0].pos.x,0);
    for(let i=0;i<96;i++)advanceBossHazards(r,1/60);
    assert.equal(actor.hp,mode==='stay'?9085:10000);
    assert.equal(r.hazards.length,0);
  }
});
test('Return Line | pressure screens and taps stay light and have no homing target',()=>{
  for(const type of ['spam','drone']){
    const {r,actor,foe,shots}=field();foe.type=type;actor.vx=8;
    patrolBurst(r,foe,{x:0,y:2,z:-30},{damage:300,reach:90},actor);
    assert.equal(shots.length,type==='spam'?3:1);
    assert.ok(shots[0].params[2].x>0);
    for(const {pressure,params} of shots){
      assert.ok(params[4]>0&&params[4]<=122);assert.equal(params[8],null);
      assert.equal(pressure,type==='spam'?'screen':'tap');
    }
  }
});

