// HUD-DECLUTTER (2026-12-05): the user's per-element HUD picks on the built glass.
// 2 bounty / bonus totals only for a moment after they grow; 5 no boss tactic line; 1 3 8 9 12 the quiet sizes
// (still E-07 under the conservative glyph model of vr-hud.test.mjs); the five picked H3 warning cues in the atlas.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import edition from '../dist/src/campaign-edition.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {cockpitLayout,quietDefault,visorDepth,vrQuiet,vrType} from '../dist/src/ui/visor-layout.mjs';
import {drawAbyssGlass} from '../dist/src/raven/abyss-hud.mjs';
import {warningClips} from '../dist/src/engine/audio.mjs';
import * as S from './tutorial-student.mjs';

const K=20.8/800/visorDepth*465;
const ratio=t=>/[가-힣]/.test(t)?.94:/[gjpqy\/()\[\],;]/.test(t)?.85:.70;
// WEAPON-CLASS (user decision 2026-12-07): the six quiet elements (quietElements) are the only E-07 exception, 12 px
// (to a tenth, as vr-hud.test rounds); every other glyph keeps 14 px exactly.
const floorMet=x=>x.quiet?+x.eyePx.toFixed(1)>=12:x.eyePx>=14;
function recorder(){
  const records=[],stack=[];let m=[1,0,0,1,0,0];
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
  const state={font:'10px sans-serif',textAlign:'start'};
  const size=()=>parseFloat(/(\d+(?:\.\d+)?)px/.exec(state.font)?.[1]??10);
  const ctx=new Proxy(state,{
    get(t,p){
      if(p==='save')return ()=>stack.push(m);
      if(p==='restore')return ()=>{m=stack.pop()??m;};
      if(p==='translate')return (x,y)=>{m=mul(m,[1,0,0,1,x,y]);};
      if(p==='scale')return (x,y)=>{m=mul(m,[x,0,0,y,0,0]);};
      if(p==='setTransform')return (a,b,c,d,e,f)=>{m=[a,b,c,d,e,f];};
      if(p==='measureText')return text=>{const s=size();return {width:[...String(text)].reduce((n,ch)=>n+(/[가-힣]/.test(ch)?s:s*.6),0),actualBoundingBoxAscent:s*.8,actualBoundingBoxDescent:s*.12};};
      if(p==='fillText')return (text,x,y)=>{
        const s=String(text);if(!/[\p{L}\p{N}]/u.test(s)||t.iconGlyphs)return;
        const fs=size()*m[3];records.push({text:s,size:fs,eyePx:fs*ratio(s)*K,weight:parseInt(t.font),y:y*m[3]+m[5],quiet:t.quietElement??null});
      };
      if(p==='createRadialGradient'||p==='createLinearGradient')return ()=>({addColorStop(){}});
      if(p==='getTransform')return ()=>({a:m[0],b:m[1],c:m[2],d:m[3],e:m[4],f:m[5]});
      if(p in t)return t[p];
      return ()=>{};
    },
    set(t,p,v){t[p]=v;return true;},
  });
  return {ctx,records};
}
async function glassFor(){
  globalThis.window={matchMedia:()=>({matches:false}),devicePixelRatio:1,dispatchEvent:()=>true};
  globalThis.document={fonts:{load:()=>Promise.resolve()}};
  globalThis.Image=class{};globalThis.Path2D=class{arc(){}moveTo(){}lineTo(){}arcTo(){}closePath(){}quadraticCurveTo(){}};
  const {SightGlass}=await import('../dist/src/ui/sight-glass.mjs');
  const rec=recorder(),canvas={width:0,height:0,dataset:{},getContext:()=>rec.ctx};
  const glass=new SightGlass(canvas);glass.setLayout(cockpitLayout);
  const u=()=>canvas.width/800;
  const paint=run=>{rec.records.length=0;glass.dirty=true;glass.next=-1;glass.update(run);
    return rec.records.map(r=>({...r,size:r.size/u(),eyePx:r.eyePx/u(),y:r.y/u()}));};
  return {glass,paint};
}
const launch=()=>{const r=new ContractSortie(edition.stages[1],outfit(freshProfile()));const step=S.stepper(r);for(let i=0;i<60*2;i++)step();return r;};

test('headset: the bounty totals stay off until the bounty grows, show for a moment, extend on a streak, then leave',async()=>{
  const r=launch(),feed=r.credit,{paint}=await glassFor();
  const totals=records=>records.some(x=>x.text==='격파 수당');
  feed.bounty=12400;feed.bonus=0;feed.pop=null;feed.bonusPop=null;
  assert.ok(!totals(paint(r)),'no totals at rest');
  r.time+=1;assert.ok(!totals(paint(r)),'still none without a gain');
  // A kill: the bounty grows and the credit pop starts.
  feed.bounty=13600;feed.pop={amount:1200,at:r.time,last:r.time,until:r.time+1.8,capped:false};
  const shown=paint(r);
  assert.ok(totals(shown)&&shown.some(x=>x.text==='13,600 / 35,000'));
  for(const x of shown)assert.ok(floorMet(x),x.text+' '+x.eyePx.toFixed(1));
  r.time+=2;assert.ok(totals(paint(r)),'2 s later it is still up');
  // A second kill extends it.
  feed.bounty=14800;feed.pop={...feed.pop,amount:2400,last:r.time,until:r.time+1.8};
  assert.ok(totals(paint(r)));
  r.time+=2;assert.ok(totals(paint(r)),'4 s after the first gain: extended by the second');
  r.time+=1;assert.ok(!totals(paint(r)),'gone after the window');
  // An optional goal opens it again with the bonus row; the credit pop (+N CR · name) is unchanged.
  feed.bonus=45000;feed.bonusPop={amount:45000,name:'호위대장',at:r.time,until:r.time+2.4};
  const goal=paint(r).map(x=>x.text);
  assert.ok(goal.includes('보너스')&&goal.includes('+45,000')&&goal.some(t=>t.includes('+45,000 CR')),goal.join(' / '));
});

test('headset: speed, altitude, heading, mission card and alert slot at the quiet sizes; the km/h unit below its figure',async()=>{
  const r=launch(),{glass,paint}=await glassFor();
  r.actor.ab=true;
  glass.threats={arrows:[],locks:[{angle:-1.2}],hits:[],bullet:null};
  const rows=paint(r);
  const at=text=>rows.find(x=>x.text===text);
  for(const x of rows)assert.ok(floorMet(x),x.text+' '+x.eyePx.toFixed(1));
  const near=(a,b)=>Math.abs(a-b)<.05,q=quietDefault;
  assert.ok(near(at('SPD').size,vrQuiet.figure*q)&&near(at('ALT').size,vrQuiet.figure*q));
  assert.ok(near(at('km/h').size,vrQuiet.unit*q)&&vrQuiet.unit<vrQuiet.figure);
  const heading=rows.find(x=>/^\d{3}°$/.test(x.text));assert.ok(near(heading.size,vrQuiet.figure*q),heading.text);
  assert.ok(near(at('WARNING').size,vrQuiet.figure*q),'alert slot');
  for(const t of ['SPD','ALT','km/h','WARNING'])assert.ok(at(t).quiet,t+' carries its quiet element');
  const count=rows.find(x=>/^\d+\/\d+$/.test(x.text)&&x.y<120);
  if(count)assert.ok(near(count.size,vrQuiet.count*q),count.text);
  assert.ok(vrQuiet.figure<vrType.value&&vrQuiet.label<vrType.body);
});

test('the boss tactic line is gone from the glass, chapter 8 included; boss rows stay',()=>{
  const rec=recorder(),layer=(id,rect,key,draw)=>{rec.ctx.save();draw();rec.ctx.restore();};
  const boss=(id,name)=>({id,hp:5000,maxHp:10000,en:80,impact:10,stability:100,bossPhase:2,spec:{name,boss:{}},departing:false});
  for(const box of [cockpitLayout,{...cockpitLayout,projected:false,scale:1}]){
    rec.records.length=0;
    drawAbyssGlass({time:1,combatComplete:false,actor:{stagger:0},bosses:[boss('deepseek-whale','딥시크'),boss('qwen','퀜')],units:[],
      stage:{mission:{warning:()=>'루미너스 코어 빔'}},isThreat:()=>true},rec.ctx,box,layer,{locks:[]});
    const texts=rec.records.map(x=>x.text);
    assert.ok(!texts.includes('루미너스 코어 빔'),texts.join(' / '));
    assert.equal(texts.filter(t=>t.endsWith('%')).length,2,'both boss rows');
  }
});

test('the atlas the game loads holds the five picked cues (IDs and format unchanged)',async()=>{
  const index=JSON.parse(await readFile(new URL('../dist/assets/audio/h3-warning.json',import.meta.url),'utf8'));
  assert.deepEqual(Object.values(warningClips).sort(),Object.keys(index.clips).sort());
  const gulf=await readFile(new URL('../assets/audio/h3-warning.json',import.meta.url),'utf8');
  assert.equal(JSON.stringify(index),JSON.stringify(JSON.parse(gulf)),'the build ships the Gulf atlas as written');
  const mp3=await readFile(new URL('../dist/assets/audio/h3-warning.mp3',import.meta.url));
  const source=await readFile(new URL('../assets/audio/h3-warning.mp3',import.meta.url));
  assert.ok(mp3.equals(source)&&mp3.length>10000);
});

test('19 headset scan chip in a two-boss column: name and traverse fit the full slot without squeezing (E-07)',async()=>{
  const {drawTopColumn}=await import('../dist/src/ui/forward-aux.mjs');
  const {topColumnLayout}=await import('../dist/src/ui/visor-layout.mjs');
  const {cockpitInk}=await import('../dist/src/ui/cockpit-glass.mjs');
  const col=topColumnLayout(cockpitLayout,{rows:2}),rec=recorder(),widths=[];
  const ctx=new Proxy(rec.ctx,{get(t,p){if(p==='fillText')return (text,x,y,max)=>{widths.push([String(text),max,t.measureText(text).width]);t.fillText(text,x,y,max);};return t[p];},
    set(t,p,v){t[p]=v;return true;}});
  const boss=(id,name)=>({id,hp:5000,maxHp:10000,impact:0,stability:100,bossPhase:1,spec:{name,boss:{phases:[{at:0}]}}});
  const row={id:'fuse-turret',name:'근접신관 포대',emplacement:{yawRange:[-75*Math.PI/180,75*Math.PI/180],pitchRange:[-5*Math.PI/180,60*Math.PI/180]}};
  drawTopColumn(ctx,{time:10,actor:{x:0,z:0,yaw:0,stagger:0}},cockpitInk(0x85d8d3),col,{bosses:[boss('a','미드저니'),boss('b','SD')],status:null,scan:row,lock:null});
  const chip=widths.filter(([t])=>t.includes('포대')||t.includes('선회'));
  assert.deepEqual(chip.map(([t])=>t.trim()),['근접신관 포대','선회 ±75°']);
  // drawBossTraits squeezes by `max`; at the full slot the text keeps (nearly) its own width.
  for(const [text,max,width] of chip)assert.ok(max>=width*.9-4,text+' '+max+' / '+width);
  assert.ok(col.slotWidth>=270);
});

test('round 2: chapter hazards fill the headset alert slot (danger red, E-07); 7장 security leads the reading line',async()=>{
  const r=launch(),{glass,paint}=await glassFor();
  const mission=r.stage.mission;
  r.stage.mission={...mission,hudAlert:()=>({text:'소각 빔 예고 · 좌우 회피',danger:true})};
  try{
    const rows=paint(r),line=rows.find(x=>x.text==='소각 빔 예고 · 좌우 회피');
    assert.ok(line,'in the alert slot');assert.ok(Math.abs(line.y-336)<.5&&Math.abs(line.size-vrQuiet.label*quietDefault)<.05);
    assert.ok(floorMet(line)&&line.quiet==='vr-alert');
    // A WARNING (locked or announced shot) keeps its priority over the chapter notice.
    glass.threats={arrows:[],locks:[{angle:-1}],hits:[],bullet:null};
    assert.ok(paint(r).some(x=>x.text==='WARNING')&&!paint(r).some(x=>x.text==='소각 빔 예고 · 좌우 회피'));
  }finally{r.stage.mission=mission;}
  const six=edition.stages.find(s=>s.episode===6).mission,seven=edition.stages.find(s=>s.episode===7).mission;
  assert.deepEqual(six.hudAlert({time:1,escape:{beam:{ignited:false}}}),{text:'소각 빔 예고 · 좌우 회피',danger:true});
  assert.deepEqual(six.hudAlert({time:1,escape:{driveShockUntil:2}}),{text:'소각 빔 피격',danger:false});
  assert.equal(six.hudAlert({time:1}),null);
  assert.deepEqual(seven.hudAlert({archive:{sniper:{}}}),{text:'정밀 저격 예고',danger:true});
  assert.equal(seven.hudAlert({archive:{}}),null);
  const sneaking={combatComplete:false,archive:{detect:{source:'drone'}},zones:new Set(),time:1};
  assert.equal(seven.scanLabel(sneaking).text,'보안 감지');
});

test('round 2: the dev size trial (?dev=1&hudSmall) scales the quiet glyphs by one ratio; 85 % is the release',async()=>{
  const {setQuietTrial}=await import('../dist/src/ui/visor-layout.mjs');
  const r=launch(),{paint}=await glassFor();
  const base=paint(r),at=(rows,t)=>rows.find(x=>x.text===t)?.size;
  try{
    setQuietTrial(.7);
    const small=paint(r);
    for(const t of ['SPD','ALT','km/h'])assert.ok(Math.abs(at(small,t)-.7/quietDefault*at(base,t))<.05,t);
    // Elements outside the trial keep their size (AP figures, radio, ammo).
    assert.equal(at(small,'AP'),at(base,'AP'));
  }finally{setQuietTrial(quietDefault);}
  assert.deepEqual(paint(r).map(x=>[x.text,x.size]),base.map(x=>[x.text,x.size]));
});
