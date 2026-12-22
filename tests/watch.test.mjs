import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import {watchHull,WatchFleet,familyRoles,familyJoints} from '../dist/src/render/watch.mjs';
const bytes=file=>{
  const b=readFileSync(file);
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
};
const data=(model,i)=>bytes(new URL('../dist/assets/flight/watch/'+model+'-'+i+'.bin',import.meta.url));
test('Watch | every role draws only its own kit, one joint and one finish per triangle, on all six shells',()=>{
  for(const [model,roles] of Object.entries(familyRoles)){
    const count=familyJoints[model];
    for(let i=0;i<3;i++){
      const union=new Set();
      for(const [name,role] of Object.entries(roles)){
        const g=watchHull(data(model,i),role),j=g.attributes.hinge,s=g.attributes.uv,bones=new Set();
        for(let n=0;n<g.index.count;n+=3){
          const a=g.index.getX(n),b=g.index.getX(n+1),c=g.index.getX(n+2);
          assert.equal(j.getX(a),j.getX(b));assert.equal(j.getX(a),j.getX(c));
          assert.equal(j.getY(a),j.getY(b));assert.equal(j.getY(a),j.getY(c));
          for(const v of [a,b,c])assert.ok(s.getX(v)>=0&&s.getX(v)<=1&&s.getY(v)>=0&&s.getY(v)<=1);
          bones.add(j.getX(a));union.add(j.getX(a));
        }
        // A moving hull keeps its whole skeleton at every distance. An empty shoulder is the only allowed gap.
        if(name!=='fixture')assert.ok(bones.size>=count-1,model+' '+name+' '+i+' '+bones.size);
        assert.ok(g.index.count/3<[11000,6500,2200][i],model+' '+name+' '+i+' '+g.index.count/3);
        g.dispose();
      }
      assert.equal(union.size,count);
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
  // Two hulls at two levels and the one trim sheet they share.
  assert.equal(urls.length,5);assert.ok(!urls.some(u=>u.includes('-0.')));
  const frusta=[{intersectsSphere:()=>false},{intersectsSphere:()=>true}];
  const models=['spam','drone','bulwark'],rigs=models.map(fresh),bodies=models.map(unit);
  function submit(d){
    fleet.begin();
    for(const [i,model] of models.entries())assert.ok(fleet.show(model,rigs[i],bodies[i],d*d,1,frusta,2,true));
    fleet.end();
    assert.equal(fleet.visible,3);
  }
  submit(8);assert.ok(fleet.drawn<23000);
  // One draw per role in view, never one per unit.
  assert.equal(fleet.warm.filter(m=>m.visible).length,3);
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
const run=(rig,u,fleet,from,to,each=()=>{})=>{
  for(let k=from;k<to;k++){each(k);fleet.begin();fleet.show('spam',rig,u,20**2,k/60,[],0,false);fleet.end();}
};
const at=(rig,j)=>new T.Vector3().setFromMatrixPosition(rig.watched.pose[j]);
test('Watch | a shot drives the barrel back and it returns to battery',async()=>{
  const {fleet}=await fixture(true),rig=fresh(),u={...unit(),vx:0,vz:0};
  run(rig,u,fleet,0,90);
  const local=()=>{const m=rig.watched.pose[9].clone().invert().multiply(rig.watched.pose[15]);return m.elements[14];};
  assert.ok(Math.abs(local())<.002);
  rig.patrolKick=1;let back=0;
  run(rig,u,fleet,90,102,()=>{rig.patrolKick=Math.max(0,rig.patrolKick-.1);back=Math.min(back,rig.watched.pose&&local());});
  assert.ok(back<-.02,'recoil '+back);
  rig.patrolKick=0;run(rig,u,fleet,102,220);
  assert.ok(Math.abs(local())<.004);
  fleet.dispose();
});
test('Watch | a blow throws the head and torso away from it, flashes the armour and settles',async()=>{
  const {fleet}=await fixture(true),rig=fresh(),u={...unit(),vx:0,vz:0,hp:100,maxHp:100};
  run(rig,u,fleet,0,90);
  const calm=rig.watched.pose[0].clone();
  rig.reaction={x:0,y:0,z:1,force:1};u.hp=70;
  let turned=0,flash=0;
  run(rig,u,fleet,90,110,()=>{turned=Math.max(turned,Math.abs(rig.watched.pose[0].elements[6]-calm.elements[6]));flash=Math.max(flash,rig.watched.struck);});
  assert.ok(turned>.02,'throw '+turned);assert.ok(flash>.4);
  run(rig,u,fleet,110,330);
  assert.ok(Math.abs(rig.watched.pose[0].elements[6]-calm.elements[6])<.02);assert.equal(rig.watched.struck,0);
  assert.ok(Math.abs(rig.watched.hurt-.3)<1e-6);
  fleet.dispose();
});
test('Watch | the drive bells swing away from the turn before the hull has finished leaning',async()=>{
  const {fleet}=await fixture(true),rig=fresh(),u={...unit(),vx:0,vz:0,grounded:false,y:12};
  rig.motor.flying=1;run(rig,u,fleet,0,60);
  const yaw=j=>Math.atan2(rig.watched.pose[j].elements[8],rig.watched.pose[j].elements[10])-Math.atan2(rig.watched.pose[0].elements[8],rig.watched.pose[0].elements[10]);
  const rest=[yaw(16),yaw(17)];
  run(rig,u,fleet,60,72,k=>{u.vx=(k-59)*2.2;});
  const right=[yaw(16)-rest[0],yaw(17)-rest[1]];
  assert.ok(Math.sign(right[0])===Math.sign(right[1])&&Math.abs(right[0])>.08,JSON.stringify(right));
  run(rig,u,fleet,72,84,k=>{u.vx=26-(k-71)*4.6;});
  const left=[yaw(16)-rest[0],yaw(17)-rest[1]];
  assert.ok(left[0]<right[0]===right[0]>0,'reverses '+JSON.stringify([right,left]));
  fleet.dispose();
});
