import test from 'node:test';
import assert from 'node:assert/strict';
import {Euler,Matrix4,Object3D,Quaternion,Vector3} from 'three';
import {WreckRest} from '../dist/src/render/wreck-rest.mjs';

// A stick machine: trunk, two legs, one arm left. Every joint carries a box of fourteen outermost points.
const parts=[[1,[0,3,0],[.8,.9,.5],[0,0,0]],[2,[0,2.1,0],[.6,.4,.4],[0,0,0]],[6,[-1,3.5,0],[.2,.6,.2],[0,-.6,0]],[7,[-1,2.3,0],[.2,.6,.2],[0,-.6,0]],
  [9,[.4,2,0],[.25,.5,.25],[0,-.5,0]],[10,[.4,1,0],[.25,.5,.3],[0,-.5,0]],[12,[-.4,2,0],[.25,.5,.25],[0,-.5,0]],[13,[-.4,1,0],[.25,.5,.3],[0,-.5,0]]];
const above={2:null,1:2,6:1,7:6,9:null,10:9,12:null,13:12};
function machine(){
  const root=new Object3D(),nodes=[],at={};
  for(const j of [2,1,6,7,9,10,12,13]){
    const seat=parts.find(p=>p[0]===j)[1],up=above[j],n=nodes[j]=new Object3D();at[j]=seat;
    (up==null?root:nodes[up]).add(n);n.position.set(...seat.map((v,i)=>v-(up==null?0:at[up][i])));
  }
  for(let j=0;j<27;j++)nodes[j]??=null;
  const joint=Uint8Array.from(parts.map(p=>p[0])),points=new Float32Array(parts.length*42);
  parts.forEach(([,,h,mid],row)=>{
    const c=[[h[0],0,0],[-h[0],0,0],[0,h[1],0],[0,-h[1],0],[0,0,h[2]],[0,0,-h[2]]];
    for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])c.push([x*h[0],y*h[1],z*h[2]]);
    c.forEach((p,k)=>p.forEach((v,i)=>{points[row*42+k*3+i]=v+mid[i];}));
  });
  const joints=nodes.map(()=>new Matrix4()),air={joints,footing:{joint,points}};
  const bind=()=>{root.updateMatrixWorld(true);const back=root.matrixWorld.clone().invert();nodes.forEach((n,j)=>{if(n)joints[j].multiplyMatrices(back,n.matrixWorld);});};
  bind();return {root,nodes,air,bind};
}
function fall(tilt,seconds=6,torn=[]){
  const m=machine(),rest=new WreckRest(m.air,m.nodes,torn.map(j=>m.nodes[j])),q=new Quaternion().setFromEuler(new Euler(tilt[0],.3,tilt[1])),slide=new Vector3();
  m.root.quaternion.copy(q);m.bind();rest.free=true;rest.last.copy(q);const last=[];
  for(let i=0;i<seconds*60;i++){
    rest.settle(q,1/60,null,slide);m.root.quaternion.copy(q);m.root.position.y=-rest.flat;m.root.updateMatrixWorld(true);
    rest.droop(q,1/60);rest.hold(new Set());m.bind();
    if(i>(seconds-1)*60)last.push(q.clone());
  }
  rest.read(q,null);
  return {...m,rest,q,turned:last[0].angleTo(last.at(-1))};
}
test('A fallen hull ends lying still with its weight over what it lies on',()=>{
  for(const tilt of [[-.21,-.9],[.4,-.7],[-.4,-1.1],[.9,-.2],[-.2,.95]]){
    const {rest,q,turned}=fall(tilt);
    const name=tilt.join('/'),lean=new Vector3(0,1,0).applyQuaternion(q);
    assert.ok([rest.low,rest.flat,rest.heart.y,...q.toArray()].every(Number.isFinite),name+' finite');
    assert.ok(Math.abs(lean.y)<.75,name+' lies down, not leaning at '+lean.y.toFixed(2));
    assert.ok(rest.heart.y-rest.flat<1.35,name+' the trunk is near the deck, '+(rest.heart.y-rest.flat).toFixed(2));
    assert.ok(Math.hypot(rest.heart.x-rest.foot.x,rest.heart.z-rest.foot.z)<.8,name+' the load is under the weight');
    assert.ok(turned<.01,name+' does not creep, '+turned.toFixed(4));
  }
});
test('Slack limbs sink, a torn one is left out, and letting go gives the joints back',()=>{
  const kept=fall([-.21,-.9]),torn=fall([-.21,-.9],6,[6]);
  assert.equal(kept.rest.rows.length,parts.length);
  assert.equal(torn.rest.rows.length,parts.length-2);
  assert.ok(kept.rest.limbs.some(l=>2*Math.acos(Math.min(1,Math.abs(l.sag.w)))>.1));
  for(const l of kept.rest.limbs)assert.ok(2*Math.acos(Math.min(1,Math.abs(l.sag.w)))<=l.limit+.02);
  assert.ok(!kept.rest.slack);
  kept.rest.letGo();for(const l of kept.rest.limbs)assert.ok(l.node.quaternion.angleTo(l.base)<1e-6);
});
test('Past the edge of a deck there is nothing to lie on',()=>{
  const m=machine(),rest=new WreckRest(m.air,m.nodes,[]),q=new Quaternion();
  rest.read(q,()=>0);const flat=rest.low;
  rest.read(q,x=>x>0?-9:0);
  assert.ok(Math.abs(rest.low-flat)<1e-5&&rest.foot.x<0);
  rest.read(q,()=>.4);assert.ok(Math.abs(flat-rest.low-.4)<1e-5);
});
