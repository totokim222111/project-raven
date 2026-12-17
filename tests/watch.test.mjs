import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import {watchHull,WatchFleet} from '../dist/src/render/watch.mjs';
const bytes=file=>{
  const b=readFileSync(file);
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
};
const data=(model,i)=>bytes(new URL('../dist/assets/flight/watch/'+model+'-'+i+'.bin',import.meta.url));
test('Watch | every triangle belongs to one real joint, UV and material on all six shells',()=>{
  for(const model of ['foundry','tern']){
    const count=model==='foundry'?12:6;
    for(let i=0;i<3;i++){
      const g=watchHull(data(model,i)),j=g.attributes.hinge;
      const bones=new Set();
      for(let n=0;n<g.attributes.position.count;n++){
        const s=g.attributes.uv;
        assert.ok(s.getX(n)>=0&&s.getX(n)<=1&&s.getY(n)>=0&&s.getY(n)<=1);
        bones.add(j.getX(n));
      }
      assert.equal(bones.size,count);
      for(let n=0;n<g.index.count;n+=3){
        const a=g.index.getX(n),b=g.index.getX(n+1),c=g.index.getX(n+2);
        assert.equal(j.getX(a),j.getX(b));assert.equal(j.getX(a),j.getX(c));
        assert.equal(j.getY(a),j.getY(b));assert.equal(j.getY(a),j.getY(c));
      }
      assert.ok(g.index.count/3<[38500,9000,2200][i]);
      g.dispose();
    }
  }
});
async function fixture(hi=false){
  const scene=new T.Scene(),before=globalThis.fetch;
  const load=T.TextureLoader.prototype.loadAsync,urls=[];
  const dock=new T.Object3D();dock.name='wet docks';dock.material={uniforms:{field:{value:null}}};scene.add(dock);
  try{
    globalThis.fetch=async path=>{urls.push(path.pathname);return new Response(bytes(path));};
    T.TextureLoader.prototype.loadAsync=async path=>{urls.push(path);return new T.Texture();};
    const fleet=await WatchFleet.prepare(scene,['spam','bulwark','drone'],hi,scene);
    return {scene,urls,fleet};
  }finally{globalThis.fetch=before;T.TextureLoader.prototype.loadAsync=load;}
}
const unit=()=>({x:0,y:0,z:0,yaw:0,grounded:true,vx:7,vz:1,seed:1});
function fresh(){
  return {root:new T.Group(),body:new T.Group(),motor:{phase:0}};
}
test('Watch | stereo lod excludes the hangar textures, batches the two eyes together and retires the same hull',async()=>{
  const {scene,fleet,urls}=await fixture();
  assert.equal(urls.length,8);assert.ok(!urls.some(u=>u.includes('-0.')));
  const frusta=[{intersectsSphere:()=>false},{intersectsSphere:()=>true}];
  const models=['spam','drone','bulwark'],rigs=models.map(fresh),bodies=models.map(unit);
  function submit(d){
    fleet.begin();
    for(const [i,model] of models.entries())assert.ok(fleet.show(model,rigs[i],bodies[i],d*d,1,frusta,2,true));
    fleet.end();
    assert.equal(fleet.visible,3);
  }
  submit(8);assert.ok(fleet.drawn<23000);
  assert.equal(fleet.warm.filter(m=>m.visible).length,2);
  const foot=rigs[0].watched.pose[3].clone(),fan=rigs[1].watched.pose[3].clone();
  rigs[0].motor.phase=1.7;rigs[1].rotors=[{rotation:{y:.4}},{rotation:{y:.3}}];
  submit(8);assert.ok(!foot.equals(rigs[0].watched.pose[3]));assert.ok(!fan.equals(rigs[1].watched.pose[3]));
  submit(244);assert.ok(fleet.drawn<5500);
  assert.ok(rigs.every(r=>r.watched.level===2));
  fleet.begin();assert.ok(fleet.wreck({rig:rigs[1],age:.39},2,frusta,2,true));fleet.end();
  assert.equal(fleet.visible,1);
  fleet.dispose();assert.ok(!scene.children.some(m=>m.userData.watch));
});
test('Watch | the near PC patrol steps down in two stages, keeps the same articulation, and returns',async()=>{
  const {fleet}=await fixture(true);
  const rig=fresh(),b=unit();
  for(const [d,lod] of [[17,0],[127,1],[321,2],[25,0]]){
    fleet.begin();fleet.show('spam',rig,b,d*d,2,[],0,false);fleet.end();
    assert.equal(rig.watched.level,lod);
    for(const mat of rig.watched.pose)assert.ok(Math.abs(mat.determinant()-1)<1e-5);
  }
  fleet.dispose();
});
