import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Vector3} from 'three';
import {Plates} from '../dist/src/raven/tide-surface.mjs';

function solid(batch,center=new Vector3()){
  const {index,vertices,normals}=batch;
  assert.equal(normals.length,vertices.length);
  const edges=new Map(),token=v=>v.toArray().map(q=>Math.round(q*10000)).join(',');
  for(let i=0;i<index.length;i+=3){
    const ids=index.slice(i,i+3),p=ids.map(k=>new Vector3().fromArray(vertices,3*k));
    const n=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
    assert.ok(n.length()>1e-7,'no zero-area faces');
    assert.ok(n.dot(p[0].clone().sub(center))>0,'outward winding');
    for(let j=0;j<3;j++){
      const vn=new Vector3().fromArray(normals,3*ids[j]);
      assert.ok(Math.abs(vn.length()-1)<1e-5&&vn.dot(n)>0,'unit outward normal');
      const key=[token(p[j]),token(p[(j+1)%3])].sort().join('/');
      edges.set(key,(edges.get(key)||0)+1);
    }
  }
  for(const [edge,count] of edges)assert.equal(count,2,edge);
}
test('Quay | closed, outward-facing bevels on rotated tapered columns, diagonal bracing and drums',()=>{
  const q=new Plates(1).box(0,0,0,4,14,7,0x224477,0,.36,1.2,.73);
  assert.equal(q.index.length,44*3);
  solid(q);
  solid(new Plates(1).beam(2,6,-7,-2,-6,7,.4,0xffaadd,0,.73));
  solid(new Plates(1).tube(0,0,0,4,6,0x444444,12,0,3));
});
test('Quay | the mobile batch limits bevels and preserves span and footprint',()=>{
  const mobile=new Plates(0),hd=new Plates(1);
  for(const batch of [mobile,hd]){
    for(let i=0;i<90;i++)batch.box(0,0,0,6,19,7,0xcccccc);
    const span=[0,1,2].map(k=>Math.max(...batch.vertices.filter((v,i)=>i%3===k)));
    assert.deepEqual(span,[3,9.5,3.5]);
  }
  assert.equal(mobile.bevels,0);assert.ok(mobile.index.length<hd.index.length);
});
test('Quay | thirty episode probe atlases and two shadow resolutions ship with the return line',()=>{
  for(let episode=1;episode<=30;episode++){
    const id=String(episode).padStart(2,'0');
    // Ten probes share one released sheet; tools/audit_release.py compares every cell with its source, pixel for pixel.
    for(const [name,w,h,home='../dist/'] of [['radiance'+id,512,256,'../'],['probes'+Math.floor((episode-1)/10),1024,1280],
      ['exposure'+id,2048,2048],['exposure'+id+'-m',1024,1024]]){
      const bin=fs.readFileSync(new URL(home+'assets/flight/tide/'+name+'.webp',import.meta.url));
      assert.equal(bin.toString('ascii',12,16),'VP8L',name);
      const bits=bin.readUInt32LE(21);
      assert.equal((bits&16383)+1,w,name);
      assert.equal(((bits>>>14)&16383)+1,h,name);
    }
  }
});
