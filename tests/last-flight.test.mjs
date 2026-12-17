import test from 'node:test';
import assert from 'node:assert/strict';
import {LastFlight,lossSeat,lastFlightSeconds} from '../dist/src/render/last-flight.mjs';
import {solidBetween,center,wallEntry} from '../dist/src/engine/space.mjs';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
function start(stage=stages[0]){return new ContractSortie(stage,outfit(freshProfile()));}

test('Last flight | choose a free side, including cut over a ledge or a deck',()=>{
  const r={actor:{x:0,y:0,z:0,yaw:0,radius:2,center:2.45},stage:{limits:{x:40,z:40},blocks:[]},units:[]};
  const open=lossSeat(r);
  r.stage.blocks=[{x:open.x,y:0,z:open.z,w:3,h:8,d:3}];
  const other=lossSeat(r);
  assert.ok(other.x*open.x<0);
  assert.equal(solidBetween(r.stage,center(r.actor),other,.6),false);
  for(const s of stages){
    const run=start(s),old=JSON.stringify(run.actor);
    for(const yaw of [-2,0,.7,1.2,2.6]){
      run.view.yaw=yaw;
      const seat=lossSeat(run),c=center(run.actor);
      assert.ok(Math.hypot(c.x-seat.x,c.z-seat.z)>=4.5,s.id);
      assert.equal(wallEntry(c,seat,run.stage),Infinity,s.id);
      assert.ok(Math.abs(Math.atan2(Math.sin(seat.yaw),Math.cos(seat.yaw))-Math.atan2(c.x-seat.x,seat.z-c.z))<.001);
    }
    assert.equal(JSON.stringify(run.actor),old);
  }
});
test('Last flight | a single black cut, no head following, two fractures, core, aftershock then result',()=>{
  for(const hz of [20,60,72,90,120]){
    const run=start(),s=new LastFlight(run,[]),bursts=[],audio=[];
    let yaw=0;
    const v={gazeOffset:()=>++yaw*.4,fx:[],optics:{emit(){}},wrecks:{reactors:{ignite:e=>bursts.push(e)}},puff(){},onWreckImpact:e=>audio.push(e.type)};
    const initial=s.seat.yaw;
    assert.equal(s.hullVisible,false);
    while(s.elapsed<lastFlightSeconds-.35){
      const was=s.external;s.advance(1/hz,v);
      if(!was&&s.external)assert.equal(s.shade,1);
      if(s.external)assert.equal(s.seat.yaw,initial-.4);
      if(s.elapsed>.55&&s.elapsed<1.5){assert.ok(s.hullVisible);assert.equal(s.shade,0);}
    }
    assert.equal(yaw,1);
    assert.deepEqual(bursts.map(b=>b.heavy),[false,false,true,false]);
    assert.deepEqual(audio,['wreckGround','wreckGround','destroy','wreckGround']);
    assert.equal(v.fx.filter(e=>e.kind==='flash').length,1);
    assert.equal(v.fx.filter(e=>e.kind==='smoke').length,10);
    assert.equal(s.shade,0);
  }
});
