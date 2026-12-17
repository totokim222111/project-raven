// VR-HUD-SIZE: every glyph the headset glass paints is at least 14 eye px (E-07), inside the glass, and
// glyphs of different layers never cross — for the shared battle HUD and the chapter 7/8 status glass.
// A recording canvas follows the transform stack; ink heights use a conservative glyph model
// (Hangul .94 em, Latin with descenders or a slash .85 em, otherwise .70 em). The browser audit in
// verify_native.py measures the real fonts.
import test from 'node:test';
import assert from 'node:assert/strict';
import edition from '../dist/src/campaign-edition.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {worldMeters,worldSpeedMps} from '../dist/src/engine/space.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {coachFor} from '../dist/src/raven/tutorial.mjs';
import {defaultBindings} from '../dist/src/engine/bindings.mjs';
import {interactionIcon} from '../dist/src/ui/interaction-icon.mjs';
import {cockpitLayout,vrType} from '../dist/src/ui/visor-layout.mjs';
import {visorDepth} from '../dist/src/ui/visor-layout.mjs';
import {drawArchiveGlass} from '../dist/src/raven/archive-hud.mjs';
import {drawAbyssGlass} from '../dist/src/raven/abyss-hud.mjs';
import * as S from './tutorial-student.mjs';

const K=20.8/800/visorDepth*465,quietFloor=12;
// Hangul .94 em; strings with descenders or a slash .85 em; otherwise capitals, digits and x-height letters .70 em.
const ratio=t=>/[가-힣]/.test(t)?.94:/[gjpqy\/()\[\],;]/.test(t)?.85:.70;
function recorder(){
  const records=[],stack=[];let m=[1,0,0,1,0,0],clip=null;
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
  const state={font:'10px sans-serif',textAlign:'start'};
  const size=()=>parseFloat(/(\d+(?:\.\d+)?)px/.exec(state.font)?.[1]??10);
  const ctx=new Proxy(state,{
    get(t,p){
      if(p==='save')return ()=>stack.push([m,clip]);
      if(p==='restore')return ()=>{[m,clip]=stack.pop()??[m,clip];};
      if(p==='translate')return (x,y)=>{m=mul(m,[1,0,0,1,x,y]);};
      if(p==='scale')return (x,y)=>{m=mul(m,[x,0,0,y,0,0]);};
      if(p==='rotate')return a=>{m=mul(m,[Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0]);};
      if(p==='setTransform')return (a,b,c,d,e,f)=>{m=[a,b,c,d,e,f];};
      if(p==='rect')return (...r)=>{clip=r.map((v,i)=>i<2?v*m[i===0?0:3]+m[i===0?4:5]:v*m[i===2?0:3]);};
      if(p==='measureText')return text=>{const s=size(),w=[...String(text)].reduce((n,ch)=>n+(/[가-힣]/.test(ch)?s:/\s/.test(ch)?s*.3:s*.6),0);
        return {width:w,actualBoundingBoxAscent:s*.8,actualBoundingBoxDescent:s*.12};};
      if(p==='fillText')return (text,x,y,max)=>{
        const s=String(text);if(!/[\p{L}\p{N}]/u.test(s)||t.iconGlyphs)return;
        const w=Math.min(max??Infinity,ctx.measureText(s).width),fs=size()*m[3],ax=t.textAlign==='center'?-w/2:t.textAlign==='right'||t.textAlign==='end'?-w:0;
        const lx=(x+ax)*m[0]+m[4],baseline=t.textBaseline==='middle'?y*m[3]+m[5]+fs*.36:y*m[3]+m[5];
        const ink=fs*ratio(s);
        records.push({text:s,size:+fs.toFixed(2),eyePx:+(ink*K).toFixed(1),clip,box:[lx,baseline-ink*.88,w*m[0],ink],quiet:t.quietElement??null});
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
const cross=([x,y,w,h],[a,b,c,d])=>Math.min(x+w,a+c)-Math.max(x,a)>.5&&Math.min(y+h,b+d)-Math.max(y,b)>.5;
function check(records,label){
  for(const r of records){
    // WEAPON-CLASS (user decision 2026-12-07): only the six quiet elements (quietElements) may sit at 12 px.
    assert.ok(r.eyePx>=(r.quiet?quietFloor:14),label+': '+r.text+' '+r.eyePx+' px'+(r.quiet?' ('+r.quiet+')':''));
    const [x,y,w,h]=r.box;assert.ok(x>=0&&y>=0&&x+w<=800&&y+h<=500,label+': off the glass '+r.text+' '+r.box.map(Math.round));
    if(r.clip){const [cx,cy,cw,ch]=r.clip;assert.ok(x>=cx-1&&y>=cy-1&&x+w<=cx+cw+1&&y+h<=cy+ch+1,label+': cut by its layer '+r.text+' '+r.box.map(Math.round)+' in '+r.clip.map(Math.round));}
  }
  for(let i=0;i<records.length;i++)for(let j=i+1;j<records.length;j++){
    const a=records[i],b=records[j];
    if(a.text===b.text&&a.box.every((v,k)=>Math.abs(v-b.box[k])<.6))continue;
    assert.ok(!cross(a.box,b.box),label+': '+a.text+' × '+b.text);
    // Same row (half the shorter ink) needs 6 units between strings, or they read as one run of text.
    const [x,y,w,h]=a.box,[bx,by,bw,bh]=b.box;
    if(Math.min(y+h,by+bh)-Math.max(y,by)>=.5*Math.min(h,bh))
      assert.ok(Math.max(bx-(x+w),x-(bx+bw))>=6,label+': crowded '+a.text+' | '+b.text);
  }
}

const [stage]=edition.stages,bindings=defaultBindings(true);
async function glassFor(){
  globalThis.window={matchMedia:()=>({matches:false}),devicePixelRatio:1};
  globalThis.document={fonts:{load:()=>Promise.resolve()}};
  globalThis.Image=class{};globalThis.Path2D=class{arc(){}moveTo(){}lineTo(){}arcTo(){}closePath(){}quadraticCurveTo(){}};
  const {SightGlass}=await import('../dist/src/ui/sight-glass.mjs');
  const rec=recorder(),canvas={width:0,height:0,dataset:{},getContext:()=>rec.ctx};
  const glass=new SightGlass(canvas);glass.setLayout(cockpitLayout);
  // The glass canvas is a raster (canvas px per logical unit); records return to logical units.
  const records=()=>{const u=canvas.width/800;return rec.records.map(r=>({...r,size:r.size/u,eyePx:+(r.eyePx/u).toFixed(1),box:r.box.map(v=>v/u),clip:r.clip?.map(v=>+(v/u).toFixed(2))}));};
  return {glass,rec:{get records(){return records();}}};
}

test('headset battle glass: flight with radio, coach line, prompt, notice and the alert slot meet E-07 without crossing',async()=>{
  const r=new ContractSortie(stage,outfit(freshProfile()),null,{tutorial:true}),step=S.stepper(r);
  for(let i=0;i<60*4;i++)step();
  const {glass,rec}=await glassFor();
  glass.coach=coachFor(r,'xr',bindings)??{id:'look-move',text:'왼쪽 스틱 — 이동 · 오른쪽 스틱 — 기체 방향',companion:false,progress:[1,2]};
  glass.interaction=interactionIcon({action:'scan',seconds:.8,progress:.3},'xr',bindings);
  glass.coach={...glass.coach,companion:true};
  r.actor.ab=true;
  glass.update(r);
  check(rec.records,'flight');
  assert.ok(rec.records.some(x=>/리페어|AP|EN/.test(x.text)));
  // Long readings: a three-digit altitude and a four-digit speed beside the lower ammo labels.
  const wide=await glassFor();
  // DISPLAY-SCALE: the same printed widths, set through the ×3 cockpit scale.
  r.actor.y=worldMeters(-288);r.actor.speedMps=worldSpeedMps(1488);
  wide.glass.update(r);
  check(wide.rec.records,'long readings');
  assert.ok(wide.rec.records.some(x=>x.text==='-288 m')&&wide.rec.records.some(x=>x.text==='1488'));
  // A danger lock: WARNING in the alert slot; a notice line in the coach band.
  const second=await glassFor();
  second.glass.threats={arrows:[{id:'m',angle:-1,distance:40,label:true}],locks:[{angle:-1.2}],hits:[],bullet:null};
  second.glass.systemNotice='오른손 트리거 · 연출 건너뛰기';
  second.glass.update(r);
  check(second.rec.records,'warning');
  assert.ok(second.rec.records.some(x=>x.text==='WARNING'));
  // Chevron range labels would sit around the bore; the altitude value and minimap range are elsewhere.
  assert.ok(!second.rec.records.some(x=>/^\d+ m$/.test(x.text)&&x.box[0]+x.box[2]/2>250&&x.box[0]+x.box[2]/2<550),'no range label on the headset chevrons');
});

test('headset chapter 7 and 8 status glass meet E-07 and keep clear of each other',()=>{
  const box=cockpitLayout;
  const shooter={id:'archive-claude',x:20,y:0,z:-60,center:3,departed:false};
  const run={time:1,actor:{x:0,y:0,z:0,center:3,yaw:0},view:{yaw:0},combatComplete:false,units:[shooter],
    archive:{hypnosisUntil:9,escapeAt:0,sniper:null},stage:{}};
  const seven=recorder(),layerSeven=(id,rect,key,draw)=>{seven.ctx.save();seven.ctx.rect(...rect);draw();seven.ctx.restore();};
  drawArchiveGlass(run,seven.ctx,box,layerSeven);
  check(seven.records,'chapter 7');
  assert.ok(seven.records.some(x=>x.text==='안전 확인 요청')&&seven.records.some(x=>/ m$/.test(x.text)));
  const boss=(id,name)=>({id,hp:5000,maxHp:10000,en:80,impact:10,stability:100,bossPhase:2,spec:{name,boss:{}},departing:false});
  const eight=recorder(),layerEight=(id,rect,key,draw)=>{eight.ctx.save();eight.ctx.rect(...rect);draw();eight.ctx.restore();};
  const abyss={time:1,combatComplete:false,actor:{stagger:0},bosses:[boss('deepseek-whale','딥시크'),boss('qwen','퀜')],units:[],
    stage:{mission:{warning:()=>'부채꼴 탄막 · 옆으로 이탈'}},isThreat:()=>true};
  drawAbyssGlass(abyss,eight.ctx,box,layerEight,{locks:[{angle:0}]});
  check(eight.records,'chapter 8');
  // Headset rows carry name and AP; the boss EN is the bar under it (three E-07 strings do not fit).
  assert.ok(!eight.records.some(x=>x.text.startsWith('EN '))&&eight.records.filter(x=>x.text.endsWith('%')).length===2);
  for(const row of eight.records.filter(x=>x.box[1]<230))assert.ok(row.box[0]>=258+12&&row.box[0]+row.box[2]<=542-12,'chapter 8 row clear of the radio cards '+row.text);
  assert.ok(!eight.records.some(x=>x.text==='WARNING'),'the shared alert slot shows WARNING on the headset');
  assert.ok(vrType.body>=23&&vrType.figure>=27);
});

// FLOW-FIX B. The credit line under the bore and the totals under the mission block on the headset:
// E-07 sizes, inside the glass and their layers, clear of the alert slot, the coach line and the bore labels.
test('headset credit line and totals meet E-07 and keep clear (alone, capped, with a goal name, under a coach line)',async()=>{
  // Earlier glass tests leave a minimal window; the sortie's flow log only needs dispatchEvent.
  if(globalThis.window)globalThis.window.dispatchEvent??=()=>true;
  const r=new ContractSortie(edition.stages[1],outfit(freshProfile()));
  const step=S.stepper(r);for(let i=0;i<60*2;i++)step();
  const feed=r.credit;
  feed.bounty=12400;feed.bonus=65000;
  const cases=[
    ['bounty',{amount:1200,at:r.time,last:r.time,until:r.time+1.8,capped:false},null,null],
    ['capped',{amount:600,at:r.time,last:r.time,until:r.time+1.8,capped:true},null,null],
    ['goal',null,{amount:45000,name:'호위대장',at:r.time,until:r.time+2.4},null],
    ['coach',{amount:2200,at:r.time,last:r.time,until:r.time+1.8,capped:false},null,{id:'look-move',text:'왼쪽 스틱 — 이동 · 오른쪽 스틱 — 기체 방향',companion:false}],
  ];
  for(const [name,pop,bonusPop,coach] of cases){
    Object.assign(feed,{pop,bonusPop});
    r.actionMark={at:r.time,until:r.time+1,mark:'kill',chain:3,markSeconds:.3};r.actionClock=r.time;
    const {glass,rec}=await glassFor();
    glass.coach=coach;
    glass.update(r);
    check(rec.records,'credit '+name);
    const texts=rec.records.map(x=>x.text);
    assert.ok(texts.includes('격파 수당')&&texts.includes('12,400 / 35,000')&&texts.includes('+65,000'),name+' '+texts);
    const line=rec.records.find(x=>x.text.includes('CR'));
    assert.ok(line,name);assert.ok(line.text.startsWith('×3 · '),line.text);
    // The line sits under the bore: in the coach band, or in the alert slot when a coach line holds the band.
    const y=line.box[1]+line.box[3];
    assert.ok(coach?y>300&&y<345:y>345&&y<375,name+' '+y);
    if(name==='capped')assert.ok(texts.includes('· 격파 수당 상한'));
    if(name==='goal')assert.ok(texts.includes('· 호위대장')&&line.text.includes('+45,000 CR'));
  }
});
