// ONB-1: the controls guide (model, layout, glass colours), unified lock-on wording and the
// onboarding save fields. ONB-2 (chapter 1 tutorial) and ONB-3 (training) add their own tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import edition from '../dist/src/raven/edition.mjs';
import {freshProfile,loadProfile,saveKey,markTutorial,setTutorialMode,tutorialCore,tutorialSteps,tutorialFinished,trainingIds} from '../dist/src/raven/profile.mjs';
import {controlsGuideModel,layoutControlsGuide,drawControlsGuide,guideDevice,cycleGuideTab,guideText,guideTabs,lockTerms,
  headsetGuideModel,layoutHeadsetGuide,drawHeadsetGuide,cycleHeadsetPage,headsetSurfaces,surfacePxPerRad,e07Focal} from '../dist/src/raven/controls-guide.mjs';
import {defaultBindings,assignBinding,actions} from '../dist/src/engine/bindings.mjs';
import {drawDeviceOutline,questAnchors,padAnchors} from '../dist/src/ui/interaction-icon.mjs';
import {flightSettings,pauseChoices} from '../dist/src/ui/cockpit-options.mjs';

const dist=new URL('../dist/',import.meta.url);
const read=path=>readFileSync(new URL(path,dist),'utf8');
const db=saved=>({getItem:k=>k===saveKey&&saved?JSON.stringify(saved):null,setItem(){},removeItem(){}});
// Width model close to Malgun Gothic: Hangul 1 em, capitals and digits .62 em, spaces .28 em.
const measure=(text,size)=>[...String(text)].reduce((w,ch)=>w+(/[가-힣]/u.test(ch)?1:/[A-Z0-9]/.test(ch)?.64:/\s/.test(ch)?.3:.58)*size,0);

test('old saves load unchanged at version 5 and gain onboarding defaults',()=>{
  const fresh=loadProfile(db(null));
  assert.equal(fresh.version,6);
  assert.deepEqual(fresh.tutorial,{mode:'auto',seen:[],finishedAt:null});
  assert.deepEqual(fresh.training,{records:{},rewarded:[],recommended:null});
  // A version 5 save written before ONB-1 (no new fields, chapter 1 not cleared).
  const before={version:5,credits:42000,b:3,clearedStages:[],inventory:['fl-02'],muted:true,history:['a']};
  const p=loadProfile(db(before));
  assert.equal(p.version,6);assert.equal(p.credits,42000);assert.equal(p.b,3);assert.deepEqual(p.history,['a']);
  assert.deepEqual(p.tutorial,{mode:'auto',seen:[],finishedAt:null});
  assert.deepEqual(p.training,{records:{},rewarded:[],recommended:null});
  // Older saves that already cleared chapter 1 never meet the opening steps again.
  for(const version of [3,5]){
    const veteran=loadProfile(db({version,clearedStages:[1],contracts:{1:{clears:1}},credits:120000}));
    assert.deepEqual(veteran.tutorial.seen,tutorialCore);assert.equal(veteran.tutorial.mode,'auto');
    assert.ok(tutorialFinished(veteran));assert.equal(veteran.version,6);
  }
  // Saved values that are not ours are dropped, known ones survive.
  const messy=loadProfile(db({version:5,clearedStages:[],
    tutorial:{mode:'loud',seen:['look-move','bogus','look-move','repair'],finishedAt:'yesterday'},
    training:{records:{'tr-01':{clears:2,best:61.5,passed:true},'tr-99':{clears:9},'tr-02':{clears:-1,best:-3,passed:'yes'}},
      rewarded:['tr-01','zzz','tr-01'],recommended:'tr-09'}}));
  assert.deepEqual(messy.tutorial,{mode:'auto',seen:['look-move','repair'],finishedAt:null});
  assert.deepEqual(messy.training,{records:{'tr-01':{clears:2,best:61.5,passed:true},'tr-02':{clears:0,best:null,passed:false}},
    rewarded:['tr-01'],recommended:null});
  assert.deepEqual(trainingIds,['tr-01','tr-02','tr-03','tr-04','tr-05','tr-06','tr-07','tr-08']);
  // The edition writes the same version back with the new fields in it.
  const memory=new Map([[saveKey,JSON.stringify(before)]]);
  const app=edition.open({getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},true,()=>{});
  assert.ok(app.controlsGuide&&typeof app.controlsGuide.mount==='function');
  const persisted=loadProfile({getItem:k=>memory.get(k)??null});
  assert.equal(persisted.version,6);
});

test('tutorial records accept only known steps and modes and survive a save round trip',()=>{
  const p=freshProfile();
  assert.equal(setTutorialMode(p,'never'),false);assert.equal(setTutorialMode(p,'auto'),false);
  assert.equal(setTutorialMode(p,'off'),true);assert.equal(p.tutorial.mode,'off');
  assert.equal(markTutorial(p,'bogus'),false);
  for(const [i,id] of tutorialCore.entries()){
    assert.equal(markTutorial(p,id,1000+i),true);assert.equal(markTutorial(p,id,5000),false);
  }
  assert.equal(p.tutorial.finishedAt,1006);
  assert.ok(markTutorial(p,'telegraph'));assert.equal(p.tutorial.finishedAt,1006);
  const back=loadProfile(db(JSON.parse(JSON.stringify(p))));
  assert.deepEqual(back.tutorial,{mode:'off',seen:[...tutorialCore,'telegraph'],finishedAt:1006});
  assert.deepEqual(tutorialSteps.slice(7),['repair','supply','boss-scan','telegraph']);
});

test('the controls guide reads desktop and pad names from the live bindings',()=>{
  const bindings=defaultBindings(true);
  const before=controlsGuideModel('key',bindings);
  assert.deepEqual(before.rows.find(r=>r.id==='lock').chips,['C','MMB']);
  assert.equal(before.lock.hardKey,'C · MMB');
  // Rebind the hard lock-on from C to V: the row, the lock text and the description follow.
  assert.ok(assignBinding(bindings,'key','lock',0,'KeyV'));
  const after=controlsGuideModel('key',bindings);
  assert.deepEqual(after.rows.find(r=>r.id==='lock').chips,['V','MMB']);
  assert.equal(after.lock.hardKey,'V · MMB');
  assert.ok(guideText(after).includes('V MMB '+lockTerms.hard+' 켜기 · 끄기'));
  assert.ok(!guideText(after).some(t=>/^C /.test(t)));
  // The mouse picture names whatever sits on each button.
  assert.ok(assignBinding(bindings,'key','w0',0,'KeyK'));
  const mouse=controlsGuideModel('key',bindings).mouse;
  assert.ok(!mouse.some(m=>m.button===0),'LMB is unbound once the right-hand weapon moves to K');
  // Pad: move the hard lock-on from R3 to Y.
  const pad=defaultBindings(true);
  assert.equal(controlsGuideModel('pad',pad).lock.hardKey,'R3');
  assert.ok(assignBinding(pad,'pad','lock',0,3));
  const moved=controlsGuideModel('pad',pad);
  assert.equal(moved.rows.find(r=>r.id==='lock').chip,'Y');assert.equal(moved.lock.hardKey,'Y');
});

test('four device tabs, each naming at least 13 controls, open on the device in use',()=>{
  assert.deepEqual(guideTabs.map(t=>t.id),['xr','key','pad','touch']);
  for(const tab of guideTabs){
    const model=controlsGuideModel(tab.id,defaultBindings(true),{xrHardTracking:'weak'});
    assert.ok(model.count>=13,tab.id+' '+model.count);
    assert.equal(new Set(model.rows.map(r=>r.id+'/'+(r.chip??r.chips?.join()))).size,model.rows.length);
  }
  assert.equal(guideDevice('pad'),'pad');assert.equal(guideDevice('touch'),'touch');assert.equal(guideDevice('key'),'key');
  assert.equal(guideDevice('key',true),'xr');
  assert.equal(cycleGuideTab('xr',-1),'touch');assert.equal(cycleGuideTab('touch',1),'xr');
  // The headset tab tells the truth about tracking: standard follows, weak turns 15° a second, off never turns.
  const xr=controlsGuideModel('xr',defaultBindings(true),{xrHardTracking:'weak'});
  assert.equal(xr.lock.tracking.selected,'weak');
  assert.deepEqual(xr.lock.tracking.values.map(v=>v[1]),['기본 · 표적을 따라 돎','약 · 초당 15°','끄기 · 돌지 않음']);
  // Flicks switch targets up, down, left and right on sticks; the desktop mouse flick is horizontal.
  assert.match(xr.lock.lines[1].text,/상하좌우/);
  assert.match(controlsGuideModel('key').lock.lines[1].text,/마우스 좌우로 튕기기 · Tab/);
});

test('every flat guide layout fits its surface: no clipped labels, no overlaps, no crossing leaders',()=>{
  const surfaces=[['touch panel',800,1],['desktop panel',990,1]];
  const rebound=defaultBindings(true);
  assignBinding(rebound,'key','lock',0,'ShiftRight');assignBinding(rebound,'key','qb',0,'KeyC');
  for(const bindings of [defaultBindings(true),rebound])for(const tab of guideTabs)for(const [name,width,fontScale] of surfaces){
    const out=layoutControlsGuide(controlsGuideModel(tab.id,bindings,{xrHardTracking:'off',current:'xr'}),measure,{width,fontScale});
    assert.deepEqual(out.problems,[],tab.id+' on '+name);
    assert.ok(out.labels.length>=13);
    // Flat type follows the hangar sizes (desktop 12 px and up, landscape touch 10 px and up).
    const smallest=Math.min(...Object.entries(out.font).filter(([k,v])=>typeof v==='number'&&k!=='scaleUnit').map(([,v])=>v));
    assert.ok(smallest>=(width>=900?12:10),name+' '+smallest);
  }
});

test('headset guides show VR controls alone on 왼손 · 오른손 · 록온 pages, plus 격납고 on the hangar card',()=>{
  const cockpit=headsetGuideModel(undefined,{xrHardTracking:'weak'});
  assert.deepEqual(cockpit.pages.map(p=>p.label),['왼손','오른손','록온']);assert.equal(cockpit.page,'left');
  const board=headsetGuideModel('hangar',{hangar:true});
  assert.deepEqual(board.pages.map(p=>p.label),['왼손','오른손','록온','격납고']);
  assert.equal(headsetGuideModel('hangar').page,'left','the cockpit has no hangar page');
  // Stick or X/Y turn the page; it wraps both ways.
  assert.equal(cycleHeadsetPage(cockpit,-1),'lock');assert.equal(cycleHeadsetPage(headsetGuideModel('lock'),1),'left');
  assert.equal(cycleHeadsetPage(board,1),'left');
  assert.deepEqual(headsetGuideModel('left').rows.map(r=>r.chip),['스틱','L3','X','Y','≡ 메뉴','트리거','그립']);
  assert.deepEqual(headsetGuideModel('right').rows.map(r=>r.chip),['스틱','R3','A','B','트리거','그립']);
  const lock=headsetGuideModel('lock',{xrHardTracking:'weak'}).lock;
  assert.equal(lock.tracking.selected,'weak');assert.deepEqual(lock.tracking.values.map(v=>v[1]),['기본','약 15°/초','끄기']);
  assert.match(lock.lines[0],/상하좌우/);
});

test('every headset page meets E-07 (14 eye px) from its surface geometry, with a clean layout',()=>{
  // Surface geometry: the cockpit plate may grow to 1.15x the 1.21 m menu plate; the hangar card keeps the board.
  const cockpit=headsetSurfaces.cockpit,board=headsetSurfaces.board;
  assert.ok(cockpit.plate<=1.21*1.15+1e-9&&cockpit.distance>=1.29);
  assert.match(read('src/render/cockpit-instruments.mjs'),/this\.guide=screen\(1024,592,1\.21\*1\.15,1\.21\*1\.15\*592\/1024\)/);
  // Canvas pixels per radian at the eye, then the ink a string needs for 14 px in the 1024 x 930 E-07 frame.
  assert.equal(Math.round(surfacePxPerRad(cockpit)),950);assert.equal(Math.round(surfacePxPerRad(board)),1730);
  const ink=(text,size)=>(/[가-힣]/u.test(text)?.9:.72)*size;
  const measured=Object.assign((t,size,weight)=>measure(t,size,weight),{ink});
  for(const [name,surface] of Object.entries(headsetSurfaces)){
    const pxPerRad=surfacePxPerRad(surface);
    const [width,height]=surface.canvas?[surface.canvas[0]-2*surface.inset[0],surface.canvas[1]-2*surface.inset[1]]:[surface.width,surface.height];
    const model=headsetGuideModel('left',{hangar:name==='board'});
    for(const page of model.pages){
      for(const tracking of ['standard','weak','off']){
        const out=layoutHeadsetGuide(headsetGuideModel(page.id,{hangar:name==='board',xrHardTracking:tracking}),measured,{width,height,pxPerRad,hint:surface.hint});
        assert.deepEqual(out.problems,[],name+' '+page.id);
        assert.ok(out.used<=height,name+' '+page.id+' '+out.used);
        assert.ok(out.glyphs.length>=5);
        for(const g of out.glyphs){
          const eyePx=ink(g.text,g.font)/pxPerRad*e07Focal;
          assert.ok(eyePx>=14,name+' '+page.id+' '+g.text+' '+eyePx.toFixed(2));
        }
        if(page.id==='left'||page.id==='right')assert.equal(out.labels.length,page.id==='left'?7:6);
      }
    }
  }
});

test('headset pages paint only cyan and amber light, outlines and leaders scale with the type',()=>{
  globalThis.Path2D??=class{moveTo(){}lineTo(){}arc(){}arcTo(){}closePath(){}quadraticCurveTo(){}roundRect(){}};
  const pxPerRad=surfacePxPerRad(headsetSurfaces.cockpit);
  for(const page of ['left','right','lock']){
    const {ctx,colors}=recorder();const widths=[];
    const tracked=new Proxy(ctx,{get:(t,k)=>t[k],set:(t,k,v)=>{if(k==='lineWidth')widths.push(v);t[k]=v;return true;}});
    const out=drawHeadsetGuide(tracked,headsetGuideModel(page),{width:980,height:570,pxPerRad});
    for(const color of colors){const {h,s}=hue(color);assert.ok(!(s>.35&&(h<22||h>335)),page+' uses red '+color);}
    // Strokes thicken with the headset type (about 2.4 px for the thinnest at the cockpit size).
    assert.ok(Math.min(...widths.filter(w=>w>=1))>=2,page+' '+Math.min(...widths));
    assert.ok(out.scale>2);
  }
});

function recorder(){
  const colors=new Set(),state={};
  const ctx=new Proxy(state,{
    get(target,key){
      if(key==='measureText')return text=>({width:measure(text,parseFloat(/(\d+(?:\.\d+)?)px/.exec(target.font??'12px')[1]))});
      if(key in target)return target[key];
      return ()=>{};
    },
    set(target,key,value){if(['fillStyle','strokeStyle','shadowColor'].includes(key)&&value!=='transparent')colors.add(value);target[key]=value;return true;},
  });
  return {ctx,colors};
}
function hue(color){
  let r,g,b;
  const hex=/^#([0-9a-f]{6})/i.exec(color),rgba=/rgba?\(([^)]+)\)/.exec(color);
  if(hex)[r,g,b]=[0,2,4].map(i=>parseInt(hex[1].slice(i,i+2),16)/255);
  else if(rgba)[r,g,b]=rgba[1].split(',').slice(0,3).map(v=>Number(v)/255);
  else throw new Error('unparsed colour '+color);
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
  if(!d)return {h:0,s:0};
  const h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
  return {h:(h*60+360)%360,s:d/max};
}

test('the guide paints in cyan and amber light only, red stays reserved for danger',()=>{
  globalThis.Path2D??=class{moveTo(){}lineTo(){}arc(){}arcTo(){}closePath(){}quadraticCurveTo(){}roundRect(){}};
  for(const tab of guideTabs){
    const {ctx,colors}=recorder();
    const out=drawControlsGuide(ctx,controlsGuideModel(tab.id,defaultBindings(true),{xrHardTracking:'standard',current:'key'}),{width:990});
    assert.ok(out.labels.length>=13&&colors.size>=3);
    for(const color of colors){
      const {h,s}=hue(color);
      assert.ok(!(s>.35&&(h<22||h>335)),tab.id+' uses red '+color);
    }
  }
});

test('interaction icons share their outlines and draw an L3/R3 press',()=>{
  let strokes=0;
  const ctx=new Proxy({},{get:(t,k)=>k==='stroke'?()=>{strokes++;}:k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
  drawDeviceOutline(ctx,{device:'xr',hand:'right',control:'stick'},0);
  const plain=strokes;strokes=0;
  drawDeviceOutline(ctx,{device:'xr',hand:'right',control:'stick',click:true},0);
  assert.equal(strokes,plain+2,'press arrow');
  strokes=0;drawDeviceOutline(ctx,{device:'pad',control:11,click:true},0);
  const pressed=strokes;strokes=0;drawDeviceOutline(ctx,{device:'pad',control:11},0);
  assert.equal(pressed,strokes+2);
  assert.deepEqual(questAnchors('left').stick,[28,16]);assert.deepEqual(questAnchors('right').stick,[52,16]);
  assert.equal(padAnchors().length,16);
});

test('one lock-on vocabulary on every Raven screen: 하드 록온 · 소프트 록온',()=>{
  const old=/타깃 어시스트|하드락|하드록|소프트락|소프트록|하드 록(?!온)|소프트 록(?!온)|록 전환|R3 어시스트/;
  for(const tab of guideTabs){
    const text=guideText(controlsGuideModel(tab.id,defaultBindings(true),{xrHardTracking:'standard'})).join('\n');
    assert.ok(text.includes(lockTerms.hard)&&text.includes(lockTerms.soft),tab.id);
    assert.doesNotMatch(text,old);
  }
  // Raven's own modules, and the Gulf surfaces the Raven build ships with its patches.
  for(const name of readdirSync(new URL('src/raven/',dist)).filter(n=>n.endsWith('.mjs')&&n!=='script.mjs'))
    assert.doesNotMatch(read('src/raven/'+name),old,name);
  assert.equal(actions.lock[0],lockTerms.hard);assert.equal(actions.cycle[0],'표적 전환');
  assert.equal(flightSettings.find(s=>s.key==='xrHardTracking').label,'VR 하드 록온 자동 추적 세기');
  assert.deepEqual(pauseChoices.find(([id])=>id==='help'),['help','조작 안내']);
  assert.match(read('src/ui/controller-settings.mjs'),/하드 록온 중 오른쪽 스틱을 튕기면/);
  assert.doesNotMatch(read('src/ui/controller-settings.mjs'),old);
  // ONB-2b: the VR legend reads the shared term table (ui/control-terms.mjs) instead of its own words.
  assert.match(read('src/render/cockpit-instruments.mjs'),/R3 '\+terms\.hard/);assert.match(read('src/ui/control-terms.mjs'),/hard:'하드 록온'/);
  const html=read('index.html');
  assert.match(html,/data-act="lock" aria-label="하드 록온 켜기·끄기">LOCK</);assert.doesNotMatch(html,/타깃 어시스트/);
  // The settings panel and the headset hangar card use the guide; Gulf's own text stays behind the edition guard.
  const main=read('src/main.mjs');
  assert.match(main,/edition\?\.controlsGuide\?\.mount\(by\('panel-body'\)/);
  assert.match(main,/rows\.guide=xrGuide\(/);
  assert.match(main,/guide:edition\.controlsGuide\?xrGuide\(/);
});
