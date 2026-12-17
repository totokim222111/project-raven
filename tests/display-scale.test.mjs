// DISPLAY-SCALE: every distance and speed the player reads is the cockpit reading (world m × 3, km/h on the
// same scale) from engine/space.mjs; the spec rows come from the part model; a contact beyond the display 350 m
// capture range reads apart from a lockable one; pod salvos ring per round; night clouds; scrolling lists.
import assert from 'node:assert/strict';
import test from 'node:test';
import edition from '../dist/src/campaign-edition.mjs';
import {displayMeters,displaySpeedKmh,worldMeters} from '../dist/src/engine/space.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile,saveKey} from '../dist/src/raven/profile.mjs';
import {catalog,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {flightTelemetry} from '../dist/src/ui/flight-tapes.mjs';
import {hudTerms} from '../dist/src/ui/control-terms.mjs';
import {cockpitLayout} from '../dist/src/ui/visor-layout.mjs';
import {ravenLockRange} from '../dist/src/engine/armament.mjs';
import {h3Swap,salvoTone,salvoVoice} from '../dist/src/engine/mech-audio.mjs';
import {skyPresets} from '../dist/src/raven/launch-sky.mjs';
import {trainingSubjects} from '../dist/src/raven/training.mjs';
import * as S from './tutorial-student.mjs';

function recorder(){
  const texts=[],stack=[];
  const state={font:'10px sans-serif',textAlign:'start',fillStyle:'#000'};
  const ctx=new Proxy(state,{
    get(t,p){
      if(p==='fillText')return text=>{texts.push({text:String(text),color:t.fillStyle});};
      if(p==='measureText')return text=>({width:String(text).length*6,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2});
      if(p==='createRadialGradient'||p==='createLinearGradient')return ()=>({addColorStop(){}});
      if(p==='getTransform')return ()=>({a:1,b:0,c:0,d:1,e:0,f:0});
      if(p==='save')return ()=>stack.push(1);
      if(p==='restore')return ()=>stack.pop();
      if(p in t)return t[p];
      return ()=>{};
    },
    set(t,p,v){t[p]=v;return true;},
  });
  return {ctx,texts};
}
async function glassFor(){
  globalThis.window={matchMedia:()=>({matches:false}),devicePixelRatio:1,dispatchEvent(){},addEventListener(){},removeEventListener(){}};
  globalThis.document={fonts:{load:()=>Promise.resolve()}};
  globalThis.Image=class{};globalThis.Path2D=class{arc(){}moveTo(){}lineTo(){}arcTo(){}closePath(){}quadraticCurveTo(){}};
  const {SightGlass}=await import('../dist/src/ui/sight-glass.mjs');
  const rec=recorder(),canvas={width:0,height:0,dataset:{},getContext:()=>rec.ctx};
  const glass=new SightGlass(canvas);glass.setLayout(cockpitLayout);
  return {glass,rec};
}
const [stage]=edition.stages;

test('the speed and altitude tapes read km/h and m on the x3 cockpit scale',async()=>{
  const r=new ContractSortie(stage,outfit(freshProfile()),null,{tutorial:true}),step=S.stepper(r);
  for(let i=0;i<60*3;i++)step();
  r.actor.speedMps=20;r.actor.y=10;
  assert.deepEqual([flightTelemetry(r).speed,flightTelemetry(r).altitude],[216,30]);
  const {glass,rec}=await glassFor();
  glass.update(r);
  const texts=rec.texts.map(t=>t.text);
  assert.ok(texts.includes('216'),texts.join('|'));
  assert.ok(texts.includes('30 m'),texts.join('|'));
  assert.ok(!texts.includes('72')&&!texts.includes('10 m'));
});

test('a contact beyond the display 350 m capture range shows its range and the out-of-range word; pod locks are numbered',async()=>{
  assert.equal(Math.round(displayMeters(ravenLockRange)),350);
  const r=new ContractSortie(stage,outfit(freshProfile()),null,{tutorial:true}),step=S.stepper(r);
  for(let i=0;i<60*3;i++)step();
  assert.ok(r.fireControl,'the two-stage fire control runs');
  const far={id:'far',x:470,y:226,distance:worldMeters(412),side:26};
  const marks={bore:{x:400,y:250},radius:60,primary:null,side:26,ring:null,ringRadius:9,far,
    locks:[{id:'a',x:338,y:238,n:2,done:true,progress:1},{id:'b',x:452,y:282,n:3,done:false,progress:.5}],outOfRange:false};
  const {glass,rec}=await glassFor();
  glass.update(r,undefined,null,r.actor.yaw,marks);
  const texts=rec.texts.map(t=>t.text);
  assert.ok(texts.includes('412 m'),texts.join('|'));
  assert.ok(texts.includes(hudTerms.outOfRange),texts.join('|'));
  assert.ok(texts.includes('2')&&texts.includes('3'),texts.join('|'));
  // Glass red stays for danger: neither the far bracket text nor the lock numbers are red.
  for(const t of rec.texts.filter(t=>['412 m',hudTerms.outOfRange,'2','3'].includes(t.text)))
    assert.ok(!/255,\s*(59|83)/.test(String(t.color))&&!/#f[0-9a-f]{2}0{2}/i.test(String(t.color)),t.text+' '+t.color);
});

const shop=()=>{
  const p={...freshProfile(),credits:1e9,clearedStages:[1,2,3,4,5,6,7,8]};
  p.unlocks={...p.unlocks,stage07Shop:true,stage08Shop:true};
  return p;
};
const rowsFor=(p,id)=>{
  const part=catalog[id],slot=part.allowed.includes('rs')?'rs':part.allowed.includes('ra')?'ra':part.allowed[0];
  const row=partList(p,'shop',slot).find(r=>r.id===id)??{id,label:part.name};
  return Object.fromEntries(partComparison(p,'shop',slot,row).stats.filter(s=>s.after!=null).map(s=>[s.key,s.candidate]));
};
test('shop spec rows print the part model rows in cockpit metres (ranges, blast radius, missile salvo, total rounds)',()=>{
  const p=shop();
  const api12=rowsFor(p,'api-12');
  assert.deepEqual([api12.effectiveRange,api12.maxRange,api12.trackingRange,api12.salvo,api12.launchInterval,api12.lockTime,api12.targets,api12.capacity],
    // WEAPON-CLASS (addendum B): the lock row is the full-salvo charge, 0.25 s a round inside 1-3 s (12 rounds: 3 s).
    ['390m','600m','445m','12 발','0.08 초','3 초','12 기','360 발']);
  assert.equal(api12.blastRadius,undefined,'API pods have no blast radius');
  const tr03=rowsFor(p,'tr-03'),grn02=rowsFor(p,'grn-02'),pl03=rowsFor(p,'pl-03'),bz05=rowsFor(p,'bz-05');
  assert.deepEqual([tr03.blastRadius,grn02.blastRadius,pl03.blastRadius,bz05.blastRadius],['78m','54m','45m','54m']);
  assert.deepEqual([rowsFor(p,'tk-01').effectiveRange,rowsFor(p,'tk-01').maxRange,rowsFor(p,'jb-01').maxRange],['250m','355m','80m']);
  // The rows are the model's own (keys, values, units): no screen multiplies by three again.
  for(const id of ['api-4','api-12','tr-03','tk-01','jb-01']){
    const model=Object.fromEntries(weaponSpecRows(catalog[id]).map(r=>[r.key,r.value]));
    const shown=rowsFor(p,id);
    assert.equal(parseFloat(shown.maxRange.replace(/,/g,'')),model.maxRange,id);
  }
  assert.ok(Object.values(catalog).every(part=>!/m\/s/.test(part.note??'')),'no part note prints world m/s');
  assert.match(catalog['ecm-01'].note,/1,680m/);
  assert.match(catalog['tps-10'].note,new RegExp(Math.round(displaySpeedKmh(43.4))+'km/h'));
  assert.ok(trainingSubjects[0].checks.some(c=>c.includes('고도 45m')));
});

test('a pod salvo rings the H3 launch clip per round with a capped overlap and per-round pitch and level',()=>{
  assert.ok(salvoVoice.gap<Math.min(...Object.values(catalog).filter(p=>p.launchInterval).map(p=>p.launchInterval)));
  assert.equal(salvoVoice.overlap,3);
  const tones=Array.from({length:12},(_,i)=>salvoTone(i));
  for(let i=1;i<12;i++)assert.notEqual(tones[i].pitch,tones[i-1].pitch);
  assert.ok(tones.every(t=>t.pitch>=.95&&t.pitch<=1.05&&t.level>=.8&&t.level<=1));
  assert.equal(h3Swap('bitMissile',{type:'fire',salvoCount:12,salvoIndex:4}),'h3VentMissile0');
  // SFX-H3-2: a boss barrage keeps its own family (small missile launch), now in H3 too.
  assert.equal(h3Swap('bitMissile',{type:'bossMissile'}),'h3BitMissile0');
});

test('night launch clouds are moonlit dark blue-grey with soft edges; the other presets are unchanged',()=>{
  const lum=v=>.2126*v.x+.7152*v.y+.0722*v.z;
  assert.equal(skyPresets.night.soft,1);
  assert.ok(lum(skyPresets.night.cloudLight)<.25);
  assert.ok(skyPresets.night.cloudLight.z>skyPresets.night.cloudLight.x,'blue-grey');
  for(const key of ['dawn','day','dusk'])assert.equal(skyPresets[key].soft,undefined,key);
});

test('mission, arena and mail lists are one scrolling list on the unified console',()=>{
  const p={...freshProfile(),credits:500000,b:120,clearedStages:[1,2,3,4,5,6,7],arenaCleared:[18,17,16,15,13,12,11,10]};
  const memory=new Map([[saveKey,JSON.stringify(p)]]);
  const app=edition.open({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},false,()=>{});
  const hangar=app.hangar;hangar.unified=true;
  const env={xr:true,now:()=>0,reduced:()=>true,busy:()=>false,cue(){},draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
  hangar.submit({action:'section/arena'},env);
  const card=hangar.card();
  assert.equal(card.pageCount,1);
  assert.ok(card.lines.length>8,'more rows than the old page of 8');
  assert.ok(!card.buttons.some(b=>b.action==='next'||b.action==='prev'));
  hangar.state.listOffsetMax=300;
  assert.equal(hangar.scrollList(120),true);assert.equal(hangar.state.listOffset,120);
  assert.equal(hangar.scrollList(1000),true);assert.equal(hangar.state.listOffset,300);
  assert.equal(hangar.scrollList(10),false,'stops at the end');
  const row=hangar.state.row;
  hangar.submit({key:'down',source:'pad'},env);
  assert.equal(hangar.state.row,row,'the headset stick scrolls instead of stepping the choice');
});
