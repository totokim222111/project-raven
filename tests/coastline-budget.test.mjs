import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {coastalRange,ringGeometry,vista,foot} from '../dist/src/raven/skyline.mjs';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
// The land as the game loads it: the headset gets the lean net alone, a PC the fine one with the lean one behind it.
const files=new Map();
function land(name,compact=false){
  return (compact?['-m']:['','-m']).map(part=>{
    const key=name+part;
    if(!files.has(key)){const b=fs.readFileSync(new URL('../dist/assets/flight/tide/range-'+key+'.bin',import.meta.url));files.set(key,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));}
    return files.get(key);
  });
}
const unpackFaces=data=>new DataView(data).getUint32(8,true);
function horizon(stage,compact){
  const group=new T.Group();
  const update=coastalRange(group,{uniforms:{}},stage,compact);
  if(update)update.show(land(vista(stage.episode).land,compact),new T.Texture());
  return {mesh:group.children[0],group,update};
}
// The skyline seen from the middle of the yard, one height for each degree.
function crest(g,start,count){
  const top=new Float32Array(360).fill(-1),p=g.attributes.position,ids=g.index.array.subarray(start,start+count);
  for(let k=0;k<ids.length;k+=3){
    const a=[0,1,2].map(j=>{const i=ids[k+j],x=p.getX(i),z=p.getZ(i);return [Math.atan2(x,-z)*180/Math.PI,(p.getY(i)-6)/Math.hypot(x,z)];});
    const lo=Math.min(...a.map(q=>q[0])),hi=Math.max(...a.map(q=>q[0]));if(hi-lo>180)continue;
    for(let d=Math.ceil(lo);d<=Math.floor(hi);d++)for(let j=0;j<3;j++){
      const [u,h]=a[j],[v,q]=a[(j+1)%3];if((u-d)*(v-d)>0||u===v)continue;
      const y=h+(q-h)*(d-u)/(v-u),at=((d%360)+360)%360;if(y>top[at])top[at]=y;
    }
  }
  return top;
}
test('Coastline | the mountain ring remains beyond the playable rectangle for every yard',()=>{
  const seen=new Set();
  for(const stage of stages.slice(0,30)){
    const {mesh,update}=horizon(stage,false);
    if(stage.episode<9){assert.equal(update,null);continue;}
    const {x,z}=stage.berth.limits,{position}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++){
      assert.ok(Math.hypot(position.getX(i),position.getZ(i))>Math.hypot(x,z)+15);
      assert.ok(Number.isFinite(position.getY(i))&&position.getY(i)>=foot-.01&&position.getY(i)<300);
    }
    seen.add(JSON.stringify(vista(stage.episode)));
  }
  assert.equal(seen.size,22,'every later chapter looks out on land of its own');
});
test('Coastline | the ring is closed and faces up in both handednesses',()=>{
  for(const mirror of [1,-1])for(const name of ['alp','coast']){
    const {geometry:g,fine}=ringGeometry(land(name),{radius:204,turn:.3,mirror,tall:1});
    const p=g.attributes.position,a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();let down=0;
    for(let k=0;k<fine;k+=3){
      a.fromBufferAttribute(p,g.index.array[k]);b.fromBufferAttribute(p,g.index.array[k+1]);c.fromBufferAttribute(p,g.index.array[k+2]);
      if(b.sub(a).cross(c.sub(a)).y<=0)down++;
    }
    assert.ok(down/(fine/3)<.02,name+' '+down);
    // Here and there the sea looks through. That is a gap between hills, never most of the horizon.
    const land2=[...crest(g,0,fine)].filter(h=>h>-.02).length;
    assert.ok(land2>270&&land2<=360,name+' land over '+land2+' degrees');
  }
});
for(const compact of [true,false])test('Coastline | steady crest, buffer reuse and detail recovery '+(compact?'compact':'desktop'),()=>{
  const {mesh,update}=horizon(stages[17],compact);
  const {geometry:g,material:m}=mesh;
  const index=g.index,positions=g.attributes.position,full=g.drawRange.count;
  const at=(tier,xr=false,relief=0)=>update({renderer:{xr:{isPresenting:xr}},governor:{tier},xrGovernor:{relief}});
  at(3);
  // A PC draws eroded land down to its gullies: one net per yard, up to 66,000 triangles. The headset stays under 5,000.
  assert.ok(full/3<=(compact?5000:70000),'triangles '+full/3);
  assert.equal(m.uniforms.detail.value,compact?0:1);
  at(1);
  const reduced=g.drawRange.count;
  assert.equal(m.uniforms.detail.value,0);
  if(compact)assert.equal(reduced,full,'the headset already has the lean net');
  else{
    assert.ok(reduced/3<=5000&&g.drawRange.start===full);
    // How far the crest line itself moves when the net is swapped, along its own shape: a steep edge may slide sideways a little.
    const deg=h=>Math.atan(h)*180/Math.PI,a=[...crest(g,0,full)].map(deg),b=[...crest(g,g.drawRange.start,reduced)].map(deg);
    const gap=a.map((h,i)=>{
      let best=99;
      for(let k=-2;k<2;k++)for(let f=0;f<1;f+=.1){const p=b[(i+k+360)%360],q=b[(i+k+361)%360];best=Math.min(best,Math.hypot((k+f)*Math.cos(h*Math.PI/180),h-(p+(q-p)*f)));}
      return best;
    }).sort((p,q)=>p-q);
    assert.ok(gap[Math.floor(gap.length*.95)]<.75,'crest moves '+gap[Math.floor(gap.length*.95)].toFixed(2)+' degrees');
  }
  at(3,true,0);
  assert.equal(m.uniforms.detail.value,0);
  assert.equal(g.drawRange.count,full);
  at(3,true,1);
  assert.equal(g.drawRange.count,reduced);
  at(3);
  assert.equal(g.drawRange.start,0);assert.equal(g.drawRange.count,full);
  assert.equal(m.uniforms.detail.value,compact?0:1);
  assert.equal(index,g.index);assert.equal(positions,g.attributes.position);
  assert.equal(index.version,0);assert.equal(positions.version,0);
});
test('Coastline | the water mirrors the lean net alone and gives everything back',()=>{
  const {mesh,group,update}=horizon(stages[17],false),others=group.children.slice(1),view=tier=>({renderer:{xr:{isPresenting:false}},governor:{tier}});
  assert.deepEqual(others.map(m=>m.name).sort(),['fir woods','range beyond']);
  const lean=unpackFaces(land(vista(18).land)[1]),state=()=>[mesh.geometry.drawRange.start,mesh.geometry.drawRange.count,...others.map(m=>m.visible)];
  update(view(3));const open=state();
  assert.ok(others.every(m=>m.visible));
  update.mirrored(true);
  assert.ok(others.every(m=>!m.visible));assert.equal(mesh.geometry.drawRange.count,lean*3);assert.equal(mesh.geometry.drawRange.start,open[1]);
  update.mirrored(false);assert.deepEqual(state(),open);
  // On the light setting all of that is away already, and the mirror changes nothing.
  update(view(1));const light=state();assert.ok(others.every(m=>!m.visible));
  update.mirrored(true);update.mirrored(false);assert.deepEqual(state(),light);
  // The headset never has a second range or a wood.
  assert.equal(horizon(stages[17],true).group.children.length,1);
});
