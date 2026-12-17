import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {catalog,isFieldCasing} from '../dist/src/raven/parts.mjs';

// Use the actual packed geometry and game build. Texture decoding and WebGL
// submission are covered separately by the isolated stereo/browser checks.
const fetchOriginal=globalThis.fetch,texture=T.TextureLoader.prototype.load;
globalThis.fetch=async input=>new Response(await readFile(new URL(input)));
T.TextureLoader.prototype.load=function(_url,ok){const value=new T.Texture();if(ok)queueMicrotask(()=>ok(value));return value;};
const {makeRig,pose}=await import('../dist/src/render/rigs.mjs');
const {prepareFieldFrame,fieldJoints}=await import('../dist/src/render/field-frame.mjs');
const {mountFieldCasing}=await import('../dist/src/raven/field-casings.mjs');
await prepareFieldFrame(true);
globalThis.fetch=fetchOriginal;T.TextureLoader.prototype.load=texture;
const cfg=(assembly={},tier='flight')=>{
  const p=freshProfile();Object.assign(p.assembly,assembly);const f=outfit(p);
  f.frameLevel=tier;
  f.attachWeapon=(mount,slot)=>mountFieldCasing(mount,f.weapons[slot].part,slot);
  return f;
};
const rigFor=(assembly,tier)=>makeRig('commander',false,cfg(assembly,tier));
const vec=(...args)=>new T.Vector3(...args);
const world=o=>o.getWorldPosition(vec());
const hash=a=>createHash('sha256').update(a).digest('hex');
const actor=()=>({x:0,y:0,z:0,yaw:0,vx:0,vy:0,vz:0,grounded:true,glide:false,qb:0});
const move=(r,b,t,dt=1/72)=>{
  b.x+=b.vx*dt;b.z+=b.vz*dt;pose(r,b,t,dt,true,b.yaw);
  r.root.updateMatrixWorld(true);
};
test('the hangar and flight shells have the same real sockets and use separate levels of detail',()=>{
  const a=rigFor({},'hangar'),b=rigFor({},'flight');
  assert.equal(a.airframe.members.size,5);assert.equal(b.airframe.members.size,5);
  assert.equal(a.grips.length,4);
  for(let i=0;i<4;i++){
    assert.ok(world(a.grips[i]).distanceTo(world(b.grips[i]))<1e-6);
    assert.equal(a.grips[i].children.length,i===3?0:1);
    assert.equal(a.grips[i].children[0]?.userData.ravenSlot,i===3?undefined:i);
  }
  let full=0,compact=0;
  for(const [slot,mesh] of a.airframe.members){
    const other=b.airframe.members.get(slot);
    full+=mesh.geometry.index.count/3;compact+=other.geometry.index.count/3;
    assert.equal(mesh.userData.partId,other.userData.partId);
    assert.ok(mesh.geometry.boundingBox.getCenter(vec()).distanceTo(other.geometry.boundingBox.getCenter(vec()))<.09,slot);
  }
  assert.ok(full>=72238&&compact>=20456&&compact<30000&&full/compact>2.5,[full,compact]);
  const snapshot=a.bind.map(m=>m.elements.slice());
  a.airframe.setLevel('flight');
  assert.deepEqual(a.bind.map(m=>m.elements),snapshot);
  const panels=a.airframe.hold();
  assert.equal(panels.children.length,5);assert.equal(panels.parent,null);
  a.airframe.dispose();b.airframe.dispose();
});

test('each external kit has unique vertex positions and changes only the requested slot',()=>{
  const r=rigFor(),air=r.airframe,active=air.members;
  const base=cfg(),orig=new Map([...active].map(([slot,m])=>[slot,m.geometry]));
  for(const slot of ['core','head','arms','legs','booster']){
    const idSet=new Map();
    const check=(key,g)=>{
      const p=g.attributes.position.array;
      assert.ok(p.length&&p.every(Number.isFinite),key+' positions');
      assert.ok(g.attributes.normal.array.every(Number.isFinite),key+' normals');
      assert.ok(g.index.array.every(i=>i<p.length/3),key+' indexing');
      assert.ok(g.attributes.hinge.array.every(i=>i<fieldJoints.length),key+' hinge');
      const digest=hash(p);
      assert.ok(!idSet.has(digest),key+' repeats '+idSet.get(digest));idSet.set(digest,key);
    };
    check(slot,orig.get(slot));
    for(const part of Object.values(catalog).filter(p=>p.allowed.includes(slot)&&!p.pending&&!['lg-06','tk-07'].includes(p.id))){
      const f=cfg({[slot]:part.id});
      air.swap(f);
      const member=active.get(slot);
      assert.equal(member.userData.partId,part.id);
      check(part.id,member.geometry);
      for(const [other,m] of active)if(other!==slot)assert.equal(m.geometry===orig.get(other),true,other+' changed');
      air.swap(base);
    }
    assert.ok(idSet.size>4,slot);
  }
  air.dispose();
});

test('weapon casings are individual meshes, mirrored at the right hand and independent of the frame',()=>{
  let count=0;
  const ids=new Map();
  for(const p of Object.values(catalog).filter(isFieldCasing)){
    const slot=['ra','la','rs','ls'].indexOf(p.allowed[0]);
    const socket=new T.Group(),piece=mountFieldCasing(socket,p,slot);
    assert.equal(socket.children.length,1);
    assert.equal(piece.userData.hardpoint,p.id);
    const g=piece.geometry;
    assert.ok(g.attributes.position.array.every(Number.isFinite),p.id);
    const key=hash(g.attributes.position.array)+'/'+piece.scale.toArray().join('/');
    assert.ok(!ids.has(key),p.id+' identical to '+ids.get(key));
    ids.set(key,p.id);count++;g.dispose();
  }
  assert.ok(count>=65,count);
});
test('two-bone IK keeps both soles level in stance and holds the contact point through a stride',()=>{
  for(const speed of [1.8,3.8,6,9,12.7])for(const legs of [null,'kv-01','rj-01','qd-01','lg-07','lg-10']){
    const r=rigFor({legs}),b=actor(),foot=new Map(),limbs=[...r.legs,...(r.legKind==='quad'?r.rearLegs:[])];
    const v=vec();let longest=0,locked=0,peak=0,yErr=0,contact=0,ground=0;
    for(let i=0;i<240;i++){
      b.vz=i<40?0:-speed;
      move(r,b,i/72);
      for(const leg of limbs){
        const pos=world(leg.ankle);
        assert.ok(Number.isFinite(pos.y));
        assert.ok(Math.abs(world(leg.hip).distanceTo(world(leg.shin))-leg.calf.length())<1e-5);
        assert.ok(Math.abs(world(leg.shin).distanceTo(pos)-leg.heel.length())<1e-5);
        if(i===20)assert.ok(Math.abs(pos.y-r.footHeight)<.005,legs+' idle sole '+pos.y);
        if(leg.planted&&i>80){
          contact++;
          if(foot.has(leg)){
            const error=v.subVectors(foot.get(leg),pos).length();
            longest=Math.max(longest,error);locked++;
          }
          foot.set(leg,pos);yErr=Math.max(yErr,Math.abs(pos.y-r.footHeight));
          if(Math.abs(pos.y-r.footHeight)<.009)ground++;
        }else foot.delete(leg);
        peak=Math.max(peak,pos.y-r.footHeight);
      }
    }
    assert.ok(locked>60&&peak>.21,legs+' '+[locked,peak]);
    assert.ok(longest<.001&&yErr<.001&&ground/contact>.94,legs+' speed '+speed+' slip '+[longest,yErr,ground/contact]);
    if(r.legKind==='quad')assert.equal(limbs.length,4);
    r.airframe.dispose();
  }
});
test('braking, quick bursts, sustained thrust, flight and compression change the skeleton, keeping the grip fixed',()=>{
  const r=rigFor(),b=actor(),modes=new Set(),poses=new Set();
  const ride=[];
  const touched=new Set();
  const local=r.grips.map(g=>g.position.clone());
  for(let i=0;i<360;i++){
    if(i===40)Object.assign(b,{vz:-11,glide:false});
    if(i===90)Object.assign(b,{vz:-30,glide:true});
    if(i===105)Object.assign(b,{vz:0,vx:55,qx:1,qz:0,qb:.2});
    if(i===121)Object.assign(b,{vx:0,qb:0,abPhase:'charge',abCharge:.8});
    if(i===145)Object.assign(b,{vz:-64,ab:true,abPhase:'thrust',abCharge:0});
    if(i===199)Object.assign(b,{ab:false,abPhase:'idle',grounded:false,vy:-16,y:4});
    if(i===224)Object.assign(b,{vz:0,grounded:true,vy:0,y:0,glide:false});
    move(r,b,i/72);
    modes.add(r.motor.mode);
    const joints=r.airframe.members.get('head').material.uniforms.joints.value;
    for(const [idx,m] of joints.entries()){
      assert.ok(m.elements.every(Number.isFinite),idx);
      if(!m.equals(new T.Matrix4()))touched.add(idx);
    }
    if([36,73,102,119,143,179,219,230,358].includes(i))poses.add(joints.slice(0,15).map(m=>m.elements.map(v=>v.toFixed(3)).join(' ')).join(':'));
    for(let j=0;j<4;j++)assert.ok(local[j].distanceTo(r.grips[j].position)<1e-6);
    if(i>=224)ride.push(r.body.position.y);
  }
  assert.ok(poses.size>=8);
  assert.ok(touched.size>=15);
  for(const k of ['walk','glide','quick','assault','charge','air','land','idle'])assert.ok(modes.has(k),k);
  assert.ok(Math.min(...ride)<ride.at(-1)-.12);
  r.airframe.dispose();
});
