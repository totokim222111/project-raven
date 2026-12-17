import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {wharfSection} from '../dist/src/raven/harbor-kit.mjs';
import {Lenses,Plates} from '../dist/src/raven/tide-surface.mjs';

test('Compact port | translated items retain normals, plates, index offsets and untinted lamp modes',()=>{
  const lead=new Plates(-1);
  lead.face(0,0,0,3,0,0,0,2,0,0x67716d);
  lead.face(0,1,0,2,0,0,0,1,0,0xffbb44,4.4);
  const geom=lead.mesh(new T.Group(),null,'test').geometry;
  const tint=new T.Color(.52,.37,.19);
  const matrix=new T.Matrix4().makeRotationY(1.02).scale(new T.Vector3(1.92,.7,3.33)).setPosition(45,26,-7);
  const packed=wharfSection([{geom,matrix,tint},{geom,matrix:new T.Matrix4()}]);
  const attr=packed.attributes,source=geom.attributes,point=new T.Vector3();
  const v=new T.Vector3(),norm=new T.Matrix3().getNormalMatrix(matrix);
  const count=source.position.count;
  assert.equal(attr.position.count,count*2);
  assert.equal(packed.index.array[geom.index.count],count);
  for(let i=0;i<count;i++){
    point.fromBufferAttribute(source.position,i).applyMatrix4(matrix);
    assert.ok(point.distanceTo(v.fromBufferAttribute(attr.position,i))<.00001);
    point.fromBufferAttribute(source.normal,i).applyNormalMatrix(norm);
    assert.ok(point.distanceTo(v.fromBufferAttribute(attr.normal,i))<.008);
    const scale=source.alloy.getW(i)>1?1:tint.r;
    assert.ok(Math.abs(attr.alloy.getX(i)-scale*source.alloy.getX(i))<.001);
    assert.ok(Math.abs(attr.alloy.getW(i)-source.alloy.getW(i))<.005);
    assert.equal(attr.plates.getZ(i),source.plates.getZ(i));
  }
  const many=wharfSection(Array.from({length:8193},()=>({geom,matrix})));
  assert.ok(many.index.array instanceof Uint32Array);
  assert.ok(many.index.array.at(-1)>65535);
});
test('Compact port | fixed lamps share the dock draw, moving lights remain on the ferry',()=>{
  const root=new T.Group(),host=new T.Group(),ferry=new T.Group(),env={uniforms:{},fixedLights:[]};
  root.add(host,ferry);root.position.y=71;host.position.set(2,3,4);host.rotation.y=Math.PI/2;
  const a=new Lenses(),deck=new Lenses();
  a.add(2,0,0,0xffcc99,3,4,true);deck.add(1,1,1,0xffcc99,1);
  a.mesh(host,env,true);
  a.mesh(ferry,env);
  deck.collect(root,env);
  assert.equal(ferry.children.length,1);assert.equal(host.children.length,0);
  assert.equal(deck.index[6],4);
  assert.ok(new T.Vector3().fromArray(deck.positions,12).distanceTo(new T.Vector3(2,3,2))<1e-6);
  assert.deepEqual(deck.extent.slice(12,15),[-3,-4,1]);
  assert.equal(env.fixedLights,null);
});
