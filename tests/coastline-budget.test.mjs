import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {coastalRange} from '../dist/src/raven/skyline.mjs';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');

function horizon(stage,compact){
  const group=new T.Group();
  const update=coastalRange(group,{uniforms:{}},stage,compact);
  return {mesh:group.children[0],update};
}
test('Coastline | second horizon remains beyond the playable rectangle for every yard',()=>{
  for(const stage of stages.slice(0,30)){
    const {mesh,update}=horizon(stage,false);
    if(stage.episode<9){assert.equal(update,null);continue;}
    const {x,z}=stage.berth.limits;
    const {position,normal}=mesh.geometry.attributes;
    assert.equal(mesh.geometry.attributes.alloy,undefined);
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(position.getX(i),position.getZ(i))>Math.hypot(x,z)+15);
      assert.ok(Number.isFinite(position.getY(i))&&Number.isFinite(normal.getY(i)));
    }
  }
});
for(const compact of [true,false])test('Coastline | constant crest, buffer reuse and detail recovery '+(compact?'compact':'desktop'),()=>{
  const {mesh,update}=horizon(stages[17],compact);
  const {geometry:g,material:m}=mesh;
  const index=g.index,positions=g.attributes.position,full=g.drawRange.count;
  const at=(tier,xr=false,relief=0)=>update({renderer:{xr:{isPresenting:xr}},governor:{tier},xrGovernor:{relief}});
  const ridge=()=>{
    const ids=new Set(index.array.subarray(g.drawRange.start,g.drawRange.start+g.drawRange.count));
    const row=compact?5:9;
    return [...ids].filter(i=>i%row===row-1).sort((a,b)=>a-b);
  };
  at(3);
  const outline=ridge();
  assert.equal(full/3,compact?2560:12288);
  assert.equal(outline.length,compact?322:770);
  for(const attr of [positions,g.attributes.normal]){
    const start=outline[0],end=outline[outline.length/2-1];
    for(const axis of ['getX','getY','getZ'])assert.equal(attr[axis](start),attr[axis](end));
  }
  at(1);
  assert.deepEqual(ridge(),outline);
  const reduced=g.drawRange.count;
  assert.equal(reduced/3,compact?1280:3072);
  assert.equal(m.uniforms.detail.value,0);
  at(3,true,0);
  assert.equal(m.uniforms.detail.value,0);
  assert.equal(g.drawRange.count,full);
  at(3,true,1);
  at(3,true,2);
  assert.equal(g.drawRange.count,reduced);
  assert.deepEqual(ridge(),outline);
  at(3);
  assert.equal(g.drawRange.start,0);assert.equal(g.drawRange.count,full);
  assert.equal(m.uniforms.detail.value,compact?0:1);
  assert.equal(index,g.index);assert.equal(positions,g.attributes.position);
  assert.equal(index.version,0);assert.equal(positions.version,0);
});
