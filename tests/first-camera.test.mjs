// Exercise the real chase camera on the first interactive frame of every
// crossing, including stages whose floor is a method of a live instance.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
process.env.RAVEN_SERIES='return';
const inert=()=>new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:k==='then'?undefined:inert(),
  apply:()=>inert(),construct:()=>inert(),set:()=>true});
globalThis.document??=inert();globalThis.window??=globalThis;globalThis.Image??=class{};
const http=globalThis.fetch;
globalThis.fetch=async()=>({ok:false,status:404});
const {BattleView}=await import('../dist/src/render/view.mjs');
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
globalThis.fetch=http;

test('Return Line | chase floor has the live stage receiver on launch, through the sluices and on the west beam',()=>{
  const craft=outfit(freshProfile());
  for(const stage of stages)for(const compact of [false,true]){
    const r=new ContractSortie(stage,craft);
    stage.selectDocks(r,compact);
    const s=r.stage;
    const view={renderer:{xr:{isPresenting:false}},cabin:{},xrHud:{mesh:{}},rig:new T.Group(),
      camera:new T.PerspectiveCamera(63,1.78,.1,2000),glass:{layout:{deck:true}},response:{x:0,y:0},closePass:{clear(){}},resetCamera:true};
    const terrain=s.groundHeight;
    let calls=0;
    s.groundHeight=function(...args){assert.equal(this,s);calls++;return terrain.apply(this,args);};
    const follow=()=>{
      BattleView.prototype.follow.call(view,r,1/60);
      assert.ok(view.camera.position.toArray().every(Number.isFinite),s.id);
      assert.ok(view.camera.quaternion.toArray().every(Number.isFinite),s.id);
    };
    try{
      follow();
      assert.ok(calls>0,s.id);
      if(stage.episode===2){
        assert.ok(Math.abs(s.groundHeight()+2.193)<.01);
        assert.equal(s.groundHeight(3,71,r.actor),0);
        for(const o of s.blocks)if(o.dynamic){o.bottom=19.2;follow();}
        assert.ok(Math.abs(s.groundHeight()+.585)<.01);
        Object.assign(r.actor,{x:-33.5,y:62.337,z:-37.84});
        for(let i=0;i<24;i++){r.view.yaw=i*Math.PI/12;follow();}
      }
    }finally{s.groundHeight=terrain;}
  }
});
