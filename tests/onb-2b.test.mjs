// ONB-2b: one vocabulary for the guide, the VR legend, the coach and the prompts; named checks;
// coach wrapping; hangar settings detail and paging; the briefing art of a contract in preparation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import edition from '../dist/src/campaign-edition.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {freshProfile,tutorialCore} from '../dist/src/raven/profile.mjs';
import {coachFor,coachLine,tutorialNotes} from '../dist/src/raven/tutorial.mjs';
import {controlsGuideModel,guideText,guideTabs} from '../dist/src/raven/controls-guide.mjs';
import {terms,stepNames} from '../dist/src/ui/control-terms.mjs';
import {interactionIcon} from '../dist/src/ui/interaction-icon.mjs';
import {wrapCoach} from '../dist/src/ui/visor-layout.mjs';
import {defaultBindings} from '../dist/src/engine/bindings.mjs';
import {Hangar} from '../dist/src/raven/hangar.mjs';
import {contracts} from '../dist/src/raven/script.mjs';
import * as S from './tutorial-student.mjs';

const [stage]=edition.stages;
const bindings=defaultBindings(true);
const old=/퀵부스트|돌입|B 회피|판독/;
const dist=path=>readFileSync(new URL('../dist/'+path,import.meta.url),'utf8');

test('one term table: the guide, the VR legend, the coach and the prompts say the same words',()=>{
  const r=new ContractSortie(stage,outfit(freshProfile()),null,{tutorial:true});
  for(const device of ['key','pad','touch','xr'])for(const id of [...tutorialCore,...tutorialNotes])for(const sub of [0,1,2]){
    const line=coachLine({id,sub},device,bindings,r);
    assert.doesNotMatch(line.text,old,device+' '+id);
    assert.ok((line.text.match(/길게/g)??[]).length<=1,'one 길게 per line: '+line.text);
  }
  // The card read names its key on every device (the desktop line used to have none).
  assert.deepEqual(['key','pad','touch','xr'].map(d=>coachLine({id:'card-scan'},d,bindings,r).text),
    ['G 길게 — 스캔','십자 ↓ 길게 — 스캔','SCAN 길게 — 스캔','X 길게 — 스캔']);
  assert.deepEqual(coachLine({id:'card-scan'},'key',bindings,r).icon,{device:'key',control:'G'});
  assert.equal(coachLine({id:'jump-qb'},'touch',bindings,r).text,'상승 버튼 — 짧게 점프 · 길게 상승');
  assert.equal(coachLine({id:'hard-lock',sub:1},'touch',bindings,r).text,'오른쪽 좌우 밀기 · 표적 버튼 — 표적 전환');
  assert.equal(coachLine({id:'assault'},'key',bindings,r).text,'F — 어설트 부스트 · S 뒤로 또는 L Shift — 해제');
  assert.equal(coachLine({id:'telegraph'},'touch',bindings,r).text,'발광 예고 — QB 퀵 부스트로 옆으로');
  // Two-hand steps name the other hand for the plate.
  assert.deepEqual(coachLine({id:'look-move'},'xr',bindings,r).hand.assist,{hand:'right',control:'stick'});
  assert.deepEqual(coachLine({id:'jump-qb',sub:1},'xr',bindings,r).hand.assist,{hand:'left',control:'stick'});
  for(const tab of guideTabs){
    const text=guideText(controlsGuideModel(tab.id,bindings,{xrHardTracking:'standard'})).join('\n');
    assert.doesNotMatch(text,/퀵부스트|돌입/,tab.id);
    if(tab.id!=='touch')assert.ok(text.includes(terms.qb)&&text.includes(terms.ab),tab.id);
  }
  const legend=dist('src/render/cockpit-instruments.mjs');
  const raven=legend.slice(legend.indexOf('showRavenControls('),legend.indexOf('  update(rows'));
  assert.doesNotMatch(raven,/돌입|회피/);assert.match(raven,/terms\.ab/);assert.match(raven,/terms\.qb/);
  assert.equal(interactionIcon({action:'scan'},'key',bindings).label,terms.scan);
  assert.equal(interactionIcon({action:'scan',seconds:.8},'xr',bindings).label,'X 길게 · '+terms.scan);
});

test('a finished step shows its name for 1.2 s, then the next line',()=>{
  const r=new ContractSortie(stage,outfit(freshProfile()),null,{tutorial:true}),step=S.stepper(r);
  S.waitStart(r,step);
  for(let k=0;k<150&&!r.tutorial.completed.includes('look-move');k++)step({z:1,lookX:k%60<30?.022:-.022});
  const at=r.time,check=coachFor(r,'key',bindings);
  assert.equal(check.text,'✓ '+stepNames['look-move']);assert.ok(check.check);
  step({},60);assert.equal(coachFor(r,'key',bindings).text,'✓ 이동 · 시점');
  step({},20);assert.ok(r.time-at>1.2);assert.equal(coachFor(r,'key',bindings).id,'jump-qb');
});

test('long coach lines wrap once at the separator nearest the middle',()=>{
  const measure=t=>t.length*10;
  assert.deepEqual(wrapCoach('짧은 줄',measure,300),['짧은 줄']);
  assert.deepEqual(wrapCoach('왼쪽 스틱 — 이동 · 오른쪽 스틱 — 기체 방향',measure,200),['왼쪽 스틱 — 이동','오른쪽 스틱 — 기체 방향']);
  assert.deepEqual(wrapCoach('F — 어설트 부스트 · S 뒤로 또는 L Shift — 해제',measure,200),['F — 어설트 부스트','S 뒤로 또는 L Shift — 해제']);
  assert.equal(wrapCoach('a · b · c · d',measure,30,1).length,1);
});

function hangar(profile,available){
  const h=new Hangar(()=>profile,available,()=>true,()=>true,()=>true,{getItem(){return null;},setItem(){}});
  h.unified=true;h.begin();
  return h;
}

test('a contract in preparation shows its briefing art; a chapter without art still opens',()=>{
  const six=contracts.find(c=>c.number===6);assert.ok(six.briefingArt);
  const p={...freshProfile(),clearedStages:[1,2,3,4,5]};
  const h=hangar(p,n=>n<=5);
  assert.equal(h.status(six),'작전 준비 중');
  h.open('brief',6);
  assert.equal(h.card().image??h.rawCard?.({})?.image,six.briefingArt);
  // S9-A: chapter 9 is now playable with art; S10-A: chapter 10 too; S11-A: chapter 11 too; S12-A: chapter 12 too;
  // S13-A: chapter 13 too; S14: chapter 14 too; S15: chapter 15 too; S16: chapter 16 too; MERGE-S17: chapter 17 too;
  // MERGE-S18: chapter 18 too; MERGE-S19: chapter 19 too; MERGE-S20: chapter 20 too, so chapter 21 is the chapter in preparation
  // without art.
  const ten=contracts.find(c=>c.number===21);assert.equal(ten.briefingArt,undefined);
  const q={...freshProfile(),clearedStages:[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]};
  const g=hangar(q,n=>n<=20);
  assert.equal(g.status(ten),'작전 준비 중');
  g.open('brief',21);
  const card=g.card();assert.equal(card.image,undefined);assert.equal(card.status,'작전 준비 중');
});

test('settings: the tutorial detail shows only itself; a short touch screen pages settings by 6',()=>{
  const p=freshProfile(),h=hangar(p,()=>true),env={xr:false,now:()=>0,reduced:()=>true,busy:()=>false,cue(){},draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
  h.settingsRows=()=>[{key:'haptics',label:'피격·타격 진동',labels:['켜짐','꺼짐'],selected:0},{key:'muted',label:'음향',labels:['켜짐','꺼짐'],selected:0},
    ...['quality','optics','xrHardTracking','hudBrightness','warningLevel'].map(key=>({key,label:key,labels:['a','b'],selected:0}))];
  h.submit({action:'section/settings'},env);
  assert.equal(h.state.screen,'preferences');
  const rows=h.rows();assert.equal(rows[1].action,'setting/tutorialMode','next to 조작 · 접근성');
  assert.equal(h.pages()[0].length,Math.min(10,rows.length));
  h.compactList=true;
  assert.equal(h.pages()[0].length,6);assert.ok(h.pages().every(page=>page.length<=6));assert.equal(h.pages().flat().length,rows.length);
  h.compactList=false;
  h.submit({action:'setting/tutorialMode'},env);
  const detail=h.card().preferenceDetail??h.card().detail?.preferenceDetail;
  assert.ok(detail);assert.deepEqual(detail.related,[]);assert.deepEqual(detail.labels,['처음 한 번','항상','끄기']);
});
