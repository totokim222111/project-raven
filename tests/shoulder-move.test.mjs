import test from 'node:test';
import assert from 'node:assert/strict';
import edition from '../dist/src/raven/edition.mjs';
import {freshProfile,saveKey} from '../dist/src/raven/profile.mjs';
import {partList} from '../dist/src/raven/parts-bench.mjs';
import {comparisonMarkup} from '../dist/src/raven/part-panels.mjs';

// ACTION-3c / HANGAR-SHOP. Every fitted hardpoint uses its own unit. With the only API-4 on the right shoulder,
// the left shoulder offers a second unit first and moving the fitted one second, both in the list strip.
function open(xr){
  const p={...freshProfile(),credits:500000,b:120,clearedStages:[1,2,3],arenaCleared:[18,17,16,13,12]};
  const memory=new Map([[saveKey,JSON.stringify(p)],['project-raven.flight.super-ai-wars.gulf-sortie.v1',JSON.stringify({frame:'luna',quality:'low'})]]);
  const db={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
  const app=edition.open(db,false,()=>{}),hangar=app.hangar;
  const env={xr,now:()=>0,reduced:()=>true,busy:()=>false,cue(){},draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
  hangar.unified=true;
  return {hangar,action:a=>hangar.submit({action:a,source:'pad'},env),save:()=>JSON.parse(memory.get(saveKey))};
}

for(const xr of [false,true])test(`moving API-4 to the left shoulder is the strip's secondary action and announced in the note (${xr?'xr':'flat'})`,()=>{
  const {hangar,action,save}=open(xr);
  action('section/assembly');action('slot/rs');
  assert.equal(hangar.card().equipment.listNote,'방패는 왼어깨 전용');
  action('slot/ls');
  let e=hangar.card().equipment;
  assert.equal(e.listNote,'');
  assert.equal(e.listRows.find(row=>row.id==='api-4').status,'오른어깨 장착 중');
  action('part/api-4');e=hangar.card().equipment;
  assert.deepEqual(e.strip.controls.map(row=>[row.action,row.label]),[['purchase-install','구매 후 장착'],['move','옮겨 달기']]);
  assert.equal(e.strip.secondary.from,'오른어깨');
  assert.equal(e.strip.line,'API-4 · 34,000 CR → 잔액 466,000');
  if(!xr)assert.ok(!comparisonMarkup(e,()=>'').includes('data-hangar-action="move"'));
  action('move');e=hangar.card().equipment;
  assert.equal(e.note,'왼어깨에 장착 · 오른어깨 비어 있음');
  assert.equal(save().assembly.ls,'api-4');
  assert.equal(save().assembly.rs,null);
});

test('the shop sells a second unit of an owned weapon and the assembly keeps its plain owned state',()=>{
  const p={...freshProfile(),contracts:{1:{clears:1}},clearedStages:[1],credits:900000};
  const owned=partList(p,'shop','ls').find(row=>row.id==='api-4');
  assert.deepEqual([owned.status,owned.stock,owned.price],['구매 가능','보유 1 · 장착 1','34,000 CR']);
  p.inventory=[...p.inventory,'api-6'];
  assert.deepEqual(['status','stock'].map(k=>partList(p,'shop','rs').find(row=>row.id==='api-6')[k]),['구매 가능','보유 1']);
  assert.equal(partList(p,'assembly','rs').find(row=>row.id==='api-6').status,'보유');
  p.inventory=[...p.inventory,'api-6'];
  assert.deepEqual(['status','stock','price'].map(k=>partList(p,'shop','rs').find(row=>row.id==='api-6')[k]),['보유','보유 2','']);
});

// FLOW-FIX C. The headset assembly rail draws the fitted part beside every slot name, long names included.
test('every headset assembly slot draws its fitted part picture, long slot names included',async()=>{
  globalThis.Path2D??=class{moveTo(){}lineTo(){}arc(){}arcTo(){}closePath(){}quadraticCurveTo(){}roundRect(){}rect(){}bezierCurveTo(){}};
  globalThis.document??={fonts:{load:()=>Promise.resolve()}};
  const {drawUnified}=await import('../dist/src/raven/hangar-boards.mjs');
  const {hangar,action}=open(true);
  action('section/assembly');
  const card=hangar.card(),drawn=[];
  const px=t=>Number(/(\d+(?:\.\d+)?)px/.exec(t.font??'40px')?.[1]??40);
  // Hangul advances about 0.82 em with 0.8 em of ink, as the board font draws them; Latin about 0.55 em.
  const ctx=new Proxy({},{get:(t,k)=>k==='measureText'?text=>{
    const w=Array.from(String(text)).reduce((sum,ch)=>sum+px(t)*(/[가-힣]/u.test(ch)?.82:.55),0);
    return {width:w,actualBoundingBoxAscent:px(t)*.78,actualBoundingBoxDescent:px(t)*.02,actualBoundingBoxLeft:0,actualBoundingBoxRight:w};}:
    k==='drawImage'?(...a)=>drawn.push(a):
    k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
  const board={ctx,canvas:{width:1408,height:1296},regions:[],texture:{},partArtwork:true,partFont:true};
  drawUnified(board,card,'','list');
  const rails=board.qaConsole.rails;
  assert.deepEqual(rails.map(r=>r.slot),card.equipment.slotRows.map(r=>r.id));
  const meet=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
  for(const rail of rails){
    const {picture:p,name:n}=rail;
    assert.ok(p&&p.w>0&&p.h>0,rail.slot);
    // The picture stays inside its 70-unit row and never covers the slot name.
    assert.ok(p.y>=rail.y&&p.y+p.h<=rail.y+rail.height,rail.slot);
    assert.ok(!meet(p,{x:n.x,y:n.y,w:n.w,h:n.height}),rail.slot+' name under picture');
  }
  for(const id of ['rs','generator','os'])assert.ok(card.equipment.slotRows.find(r=>r.id===id).label.length>=4,id);
  assert.equal(rails.find(r=>r.slot==='rs').thumb,'api-4');
  // 오른어깨 fits beside its picture at the minimum letter size; 제너레이터 runs under a raised picture.
  assert.deepEqual(['rs','ls','generator'].map(id=>rails.find(r=>r.slot===id).beside),[true,true,false]);
});
