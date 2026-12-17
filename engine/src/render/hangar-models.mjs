import * as T from 'three';
import {frameOrder} from '../content/frames.mjs';

// Static hulls keep the joint poses, weapons and palette from the combat rigs.
// Retain compressed-size source buffers between visits; GPU geometry belongs to each visit.
const sources=new Map();
const linear=Array.from({length:256},(_,i)=>{
  const s=i/255;return Math.round(255*(s<=.04045?s/12.92:((s+.055)/1.055)**2.4));
});
export function berthBuffers(){
  return Promise.all(frameOrder.map(id=>{
    if(!sources.has(id))sources.set(id,fetch(new URL('../../assets/models/hangar/'+id+'.bin',import.meta.url)).then(r=>{
      if(!r.ok)throw Error('정비 기체를 읽을 수 없습니다 · '+id);return r.arrayBuffer();
    }).catch(e=>{sources.delete(id);throw e;}));
    return sources.get(id);
  }));
}
export function berthedHull(bytes,material){
  const s=new DataView(bytes),count=s.getUint32(4,true),near=s.getUint32(8,true),far=s.getUint32(12,true);
  if(s.getUint32(0)!==0x47534231||16+16*count+2*(near+far)!==bytes.byteLength)throw Error('Incomplete hangar hull');
  const pos=new Float32Array(count*3),n=new Int8Array(count*3),col=new Uint8Array(count*3),emit=new Uint8Array(count),baked=new Uint8Array(count*2);
  for(let i=0;i<count;i++){
    const o=16+i*16;
    for(let k=0;k<3;k++){pos[i*3+k]=s.getInt16(o+2*k,true)/2000;n[i*3+k]=s.getInt8(o+6+k);col[i*3+k]=linear[s.getUint8(o+9+k)];}
    emit[i]=s.getUint8(o+12);
    baked[2*i]=s.getUint8(o+13);baked[2*i+1]=s.getUint8(o+14);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(n,3,true));
  g.setAttribute('tint',new T.BufferAttribute(col,3,true));g.setAttribute('glow',new T.BufferAttribute(emit,1,true));
  g.setAttribute('baked',new T.BufferAttribute(baked,2,true));
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes,16+16*count,near+far),1));g.setDrawRange(0,near);
  g.computeBoundingSphere();const mesh=new T.Mesh(g,material);
  const root=new T.Group();root.add(mesh);
  return {root,mesh,near,far,close:true};
}
