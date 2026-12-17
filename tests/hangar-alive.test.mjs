import assert from 'node:assert/strict';
import test from 'node:test';
import {Hangar} from '../dist/src/raven/hangar.mjs';
import {HangarLife,hangarNews,radioLines} from '../dist/src/raven/hangar-life.mjs';
import {buildStats,freshProfile} from '../dist/src/raven/profile.mjs';
import {displaySpeedKmh} from '../dist/src/engine/space.mjs';

const environment={now:()=>0,busy:()=>false,reduced:()=>true,cue(){},draw(){},parked:()=>false};
function fixture(cleared=[1,2,3]){
  const p=freshProfile(),data=new Map(),sorties=[],launches=[];
  const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
  p.clearedStages=cleared;
  p.contracts[1].clears=Number(cleared.includes(1));
  p.contracts[2].clears=Number(cleared.includes(2));
  p.unlocks.arenaD=cleared.includes(2);
  p.b=219;p.credits=120000;
  const mount=()=>new Hangar(()=>p,n=>n<=5&&(n===1||p.clearedStages.includes(n-1)),()=>true,n=>sorties.push(n),()=>true,storage);
  const hangar=mount();
  const act=action=>hangar.submit({action},{...environment,launch:r=>launches.push(r)});
  return {p,hangar,act,mount,sorties,launches};
}
const row=(hangar,id)=>hangar.card().lines.find(r=>r.action===id);

test('hub summaries, funds and frame status read the same assembly, credits and unlocks as play',()=>{
  const {p,hangar}=fixture();
  assert.equal(row(hangar,'service').summary,'B 강화 가능 2단계');
  assert.match(row(hangar,'arena').summary,/D-18 코알라/);
  assert.equal(row(hangar,'operations').summary,'새 의뢰 1건');
  let affordable=hangar.signals().offers.filter(part=>part.price<=p.credits).length;
  assert.ok(affordable>0);
  assert.match(row(hangar,'shop').summary,new RegExp(affordable+'종 구매 가능'));
  const {ap,en,speed,assaultSpeed}=buildStats(p);
  // DISPLAY-SCALE: speeds read km/h on the ×3 cockpit scale.
  assert.deepEqual(hangar.card().frameStatus.metrics.map(metric=>metric.value),[ap,en,Math.round(displaySpeedKmh(speed)),Math.round(displaySpeedKmh(assaultSpeed))]);
  assert.deepEqual(hangar.card().frameStatus.metrics.slice(2).map(metric=>metric.unit),['km/h','km/h']);
  p.credits=0;p.b=0;
  assert.match(row(hangar,'shop').summary,/0종 구매 가능/);
  assert.equal(row(hangar,'service').summary,'보유 0 B');
});

test('opening the terminal clears the hub badge across reloads and later unlocks raise it again',()=>{
  const {p,hangar,act,mount}=fixture();
  assert.equal(row(hangar,'operations').fresh,true);
  act('operations');
  assert.ok(row(hangar,'orders/4').fresh);
  act('back');
  assert.equal(row(hangar,'operations').fresh,false);
  assert.equal(row(mount(),'operations').fresh,false);
  p.clearedStages.push(4);
  assert.equal(row(mount(),'operations').fresh,true);
  act('shop');act('back');
  assert.equal(row(mount(),'shop').fresh,false);
});

test('Silverhand queues state changes, prioritizes the sortie outcome and suppresses consecutive repeats',()=>{
  const {p,hangar}=fixture();
  const life=new HangarLife();
  const advance=(stamp,run,home=true)=>life.advance(home,stamp,p,hangar.signals(),run);
  advance(0,{status:'lost',ledger:{id:'lost-1'}});
  assert.equal(life.call,radioLines.lost);
  assert.deepEqual(life.last,{id:'lost-1',grade:'실패',net:0,damage:1});
  advance(6500);assert.equal(life.call,radioLines.operations);
  advance(13000);assert.equal(life.call,radioLines.shop);
  advance(19500);assert.equal(life.call,radioLines.arena);
  advance(26000);assert.equal(life.call,radioLines.service);
  p.credits=0;
  advance(32500);assert.equal(life.call,radioLines.low);
  advance(89999);assert.equal(life.call,undefined);
  advance(90000);assert.equal(life.call,radioLines.idle);
  advance(96500);assert.equal(life.call,undefined);
  life.activity();advance(190000);assert.equal(life.call,undefined);
  advance(191000,null,false);
  advance(192000,{status:'won',ledger:{id:'s-1',grade:'S',net:63000}});
  assert.equal(life.call,radioLines.high);
  assert.equal(life.last.net,63000);
  const quiet=new HangarLife(),empty={operations:[],arena:[],shop:[],offers:[]};
  p.b=0;
  quiet.advance(true,0,p,empty);
  assert.equal(quiet.call,radioLines.returned);
  quiet.advance(false,1,p,null);
  quiet.advance(true,2,p,empty);
  assert.equal(quiet.call,undefined);
});

test('G21 keeps NEW through a tab visit and clears it only after continuous row dwell',()=>{
  const {p,hangar}=fixture();
  hangar.unified=true;hangar.begin();
  let now=10;
  const env={...environment,now:()=>now};
  const submit=action=>hangar.submit({action},env);
  const tab=kind=>hangar.card().console.tabs.find(row=>row.action==='section/'+kind);
  const selected=()=>hangar.card().console.list.lines.find(row=>row.selected);
  submit('section/operations');hangar.tick(env);
  const pending=selected().action;
  assert.equal(pending,'orders/4');
  assert.ok(selected().fresh&&tab('operations').fresh&&hangar.card().console.groups.find(group=>group.selected).fresh);
  now+=499;hangar.tick(env);assert.ok(selected().fresh&&tab('operations').fresh);
  submit('orders/3');hangar.tick(env);
  submit(pending);hangar.tick(env);
  now+=499;hangar.tick(env);assert.ok(selected().fresh&&tab('operations').fresh);
  now++;hangar.tick(env);assert.ok(!selected().fresh&&!tab('operations').fresh);
  submit('section/shop');hangar.tick(env);
  const first=hangar.state.partId,initial=[...hangar.state.news];
  assert.ok(initial.includes(first)&&initial.length>1);
  now+=500;hangar.tick(env);
  assert.ok(!hangar.state.news.includes(first)&&tab('shop').fresh);
  assert.deepEqual(hangar.state.news,initial.filter(id=>id!==first));
  p.clearedStages.push(4);submit('section/operations');
  assert.ok(tab('operations').fresh&&hangar.card().console.groups.find(group=>group.selected).fresh);
});

test('bulletins follow the latest cleared chapter and relevant arena results',()=>{
  const news=(clearedStages,arenaCleared=[],arenaExCleared=[])=>hangarNews({clearedStages,arenaCleared,arenaExCleared});
  assert.match(news([], [18]).at(-1),/데뷔전/);
  assert.ok(news([5,1]).some(line=>line.includes('국경 지대 첫눈')));
  assert.match(news([7,6], [10]).at(-1),/B-10 결투 기록/);
  assert.match(news([7,6], [10], ['07-EX']).at(-1),/안전 연구소/);
  assert.deepEqual(news([8,7], [18]),['심해 냉각 플랜트에서 회수한 코어 데이터 분석 착수.','ALL-BENCH, A-05 퀜과의 모의전 접수 개시.']);
  assert.match(news([8,7], [5,18]).at(-1),/A-05 결투 기록/);
});

test('mission preview shows key art and reward, updates on hover and preserves launch gating',()=>{
  const {hangar,act,sorties,launches}=fixture();
  act('operations');
  assert.equal(hangar.card().lines.length,7);
  const preview=hangar.card().preview;
  assert.equal(preview.sponsor,'오픈 소버린');
  assert.equal(preview.reward,'260,000 CR');
  assert.equal(preview.image,'./assets/art/raven-stage04.webp');
  assert.equal(Object.hasOwn(preview,'difficulty'),false);
  assert.equal(preview.status,'첫 클리어 전');
  assert.equal(hangar.point('orders/5'),true);
  assert.equal(hangar.card().preview.gate,'04 클리어 후 개방');
  act('orders/5');
  assert.ok(hangar.card().buttons.find(b=>b.action==='confirm').disabled);
  act('confirm');assert.deepEqual(launches,[]);
  act('back');hangar.point('orders/2');
  assert.equal(hangar.card().preview.status,'첫 클리어 완료');
  act('orders/4');act('confirm');
  assert.deepEqual(sorties,[4]);assert.deepEqual(launches,[false]);
});
