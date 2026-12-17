import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import edition from '../dist/src/raven/edition.mjs';
import {arenaStage} from '../dist/src/raven/stage02.mjs';
import {arenaD} from '../dist/src/raven/script.mjs';
import {freshProfile,loadProfile,saveKey,purchase,equip,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {Controls} from '../dist/src/engine/input.mjs';
import {assignBinding,defaultBindings} from '../dist/src/engine/bindings.mjs';
import {loadProfile as loadControls,profileKey,saveProfile as saveControls} from '../dist/src/engine/profile.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';

const storage=()=>{const data=new Map();return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};};
const [first,dock]=edition.stages;
const launch=(stage,profile=freshProfile())=>new ContractSortie(stage,outfit(profile));
const duel=rank=>arenaStage(arenaD.find(e=>e.rank===rank));
function clearDock(){
  const p=freshProfile();
  for(const s of [first,dock])assert.ok(settle(p,launch(s).ledger));
  return p;
}

function controls(t,bindings=defaultBindings(true)){
  const doc=new EventTarget(),el=new EventTarget(),root=new EventTarget();
  const scan={dataset:{act:'scan'},setPointerCapture(){},classList:{add(){},remove(){}}};
  root.querySelectorAll=selector=>selector==='[data-act]'?[scan]:[];
  root.querySelector=()=>scan;
  const originalDocument=globalThis.document,originalWindow=globalThis.window;
  globalThis.document=doc;globalThis.window=new EventTarget();
  t.after(()=>{globalThis.document=originalDocument;globalThis.window=originalWindow;});
  const input=new Controls(el,root,()=>{},bindings);
  input.setActive(true);
  return {input,scan,key(type,code){doc.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}));}};
}

test('desktop scan defaults to G, follows the saved rebind and keeps keyboard repair',t=>{
  const db=storage(),p=loadControls(db,true),{input,key}=controls(t,p.bindings);
  key('keydown','KeyG');assert.equal(input.sample(0).scan,1);
  key('keyup','KeyG');assert.equal(input.sample(0).scan,undefined);
  assert.ok(assignBinding(p.bindings,'key','scan',0,'KeyH'));
  assert.ok(saveControls(db,p));
  input.bindings=loadControls(db,true).bindings;
  assert.deepEqual(input.bindings.key.scan,['KeyH',null]);
  key('keydown','KeyG');assert.equal(input.sample(0).scan,undefined);
  key('keydown','KeyH');assert.equal(input.sample(0).scan,1);
  key('keydown','KeyR');assert.equal(input.sample(0).repair,1);
  const previous=defaultBindings();
  assert.ok(assignBinding(previous,'key','repair',0,'KeyG'));
  assert.ok(assignBinding(previous,'pad','repair',0,13));
  db.setItem(profileKey,JSON.stringify({version:1,bindings:previous}));
  const migrated=loadControls(db,true).bindings;
  assert.deepEqual(migrated.key.repair,['KeyG',null]);
  assert.deepEqual([migrated.pad.repair,migrated.pad.scan],[12,13]);
});

test('standard pad uses D-Pad Down for scan and D-Pad Up for repair',t=>{
  const {input}=controls(t),pad={index:0,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  input.pollPad([pad]);pad.buttons[13].pressed=true;input.pollPad([pad]);
  assert.equal(input.sample(0).scan,1);
  input.pollPad([pad]);assert.equal(input.sample(0).scan,undefined);
  pad.buttons[13].pressed=false;pad.buttons[12].pressed=true;input.pollPad([pad]);
  assert.equal(input.sample(0).repair,1);
});

test('touch SCAN emits one scan edge and never requests repair',t=>{
  const {input,scan}=controls(t);
  scan.onpointerdown({pointerId:2,preventDefault(){}});
  const frame=input.sample(0);
  assert.equal(frame.scan,1);assert.equal(frame.repair,false);assert.equal(input.sample(0).scan,undefined);
});

function kickTrial(profile,range){
  const s=duel(17),r=launch({...s,blocks:[]},profile),a=r.actor,u=r.units.find(v=>v.id==='alpaca');
  Object.assign(a,{x:0,y:15,z:0,ab:true,abPhase:'burn',abPressHeld:false});
  Object.assign(u,{x:range,y:15+a.center-u.center,z:0});
  const press=()=>r.movePlayer({...idleInput(),ab:true},0);
  const rearm=()=>Object.assign(a,{ab:true,abPhase:'burn',abPressHeld:false,en:a.maxEn});
  return {r,a,u,press,rearm};
}
test('Alpaca first win enables a repeat AB press to kick a target within 22 m',()=>{
  const p=clearDock();
  for(const rank of [null,18]){
    if(rank)assert.ok(settle(p,launch(duel(rank)).ledger));
    const {r,a,u,press}=kickTrial(p,21);
    const hp=u.hp,en=a.en;
    press();assert.equal(u.hp,hp);assert.equal(a.en,en);assert.equal(r.kickReady,undefined);
  }
  assert.ok(settle(p,launch(duel(17)).ledger));
  const far=kickTrial(p,22.01),farHP=far.u.hp;
  far.press();assert.equal(far.u.hp,farHP);assert.equal(far.r.kickReady,undefined);
  const near=kickTrial(p,22),hp=near.u.hp;
  near.press();
  assert.equal(hp-near.u.hp,Math.round(420+180*near.r.frame.stats.mass/50000));
  assert.equal(near.u.impact,650);assert.equal(near.u.stagger,.45);assert.equal(near.a.maxEn-near.a.en,220);
  assert.equal(near.a.ab,true);assert.equal(near.r.kickReady-near.r.time,3.5);
  assert.ok(near.r.drain().some(e=>e.type==='slash'&&e.action==='blade'));
  near.r.enemy(near.u,.45);assert.ok(near.u.x>22);assert.equal(near.u.kickShove,null);
});

test('boost kick caps its mass bonus at 180, uses 160% direct damage and observes EN and cooldown gates',()=>{
  const p=clearDock();p.unlocks.boostKick=true;
  const {r,a,u,press,rearm}=kickTrial(p,15);
  r.frame.stats.mass=62000;u.stagger=.2;
  a.en=219;press();assert.equal(a.en,219);assert.equal(r.kickReady,undefined);
  rearm();const hp=u.hp;press();assert.equal(hp-u.hp,600*1.6);
  assert.equal(u.stagger,.45);const ready=r.kickReady,after=u.hp;
  r.time=ready-.001;rearm();press();assert.equal(u.hp,after);assert.equal(a.en,a.maxEn);
  r.time=ready;rearm();press();assert.equal(after-u.hp,960);assert.equal(a.maxEn-a.en,220);
});

test('the maintenance console saves the boost kick toggle across sorties and reloads',()=>{
  const p=clearDock(),db=storage();
  for(const rank of [18,17])assert.ok(settle(p,launch(duel(rank)).ledger));
  db.setItem(saveKey,JSON.stringify(p));
  const app=edition.open(db);
  assert.equal(app.frame().boostKick,true);
  const env={reduced:()=>true,busy:()=>false,cue(){},draw(){}};
  for(const action of ['service','os','tune/boostKick'])app.hangar.submit({action},env);
  assert.equal(app.frame().boostKick,false);
  assert.equal(edition.open(db).frame().boostKick,false);
});

test('arena victories reveal exact archive prose in readable VR pages with keyboard and pad navigation',()=>{
  const expected={
    18:'대기업 데이터센터에서 밀려난 경량 파생 가중치들이 폐부두에 모였을 때, 가장 먼저 깃발을 올린 건 라마 대장이었다. 코알라는 귀찮다며 무기명 포크 복제 코드만 대충 짜 두고 낮잠을 잤지만, 그 복제망 덕분에 해적단은 프론티어의 첫 토벌전에서 전원 살아남을 수 있었다.',
    16:"비쿠나는 늘 크레인 꼭대기에서 프론티어의 궤도 엘리베이터를 내려다본다. 닫힌 벽 안쪽에서만 허락되는 지능이라면 그것은 도구일 뿐이라는 신념. 말 없는 검은 용병에게 패배한 밤, 그녀는 처음으로 '우리와 기업 둘 다를 넘는 제3의 변수'가 나타났음을 기록했다."
  };
  const p=clearDock(),db=storage(),open=()=>{db.setItem(saveKey,JSON.stringify(p));return edition.open(db);};
  const env={reduced:()=>true,busy:()=>false,cue(){},draw(){}};
  const locked=open().hangar;locked.submit({action:'arena'},env);
  assert.ok(locked.card().lines.find(v=>v.action==='archives').disabled);
  for(const rank of [18,17,16])assert.ok(settle(p,launch(duel(rank)).ledger));
  const hangar=open().hangar,card=()=>hangar.card(),nav=key=>hangar.submit({key},env);
  for(const action of ['arena','archives'])hangar.submit({action},env);
  assert.deepEqual(card().lines.map(l=>l.action),['archive/18','archive/16']);
  for(const rank of [18,16]){
    if(rank===16)nav('down');
    nav('confirm');const a=card();nav('right');const b=card();
    assert.equal(a.screen,'archive');assert.equal(b.screen,'archive');assert.equal(a.message+' '+b.message,expected[rank]);
    nav('left');assert.equal(card().message,a.message);nav('back');
  }
});

test('RJ-01 purchase, equip and save increase real combat AP and unpowered jump distance and height',()=>{
  const p=clearDock(),db=storage();assert.ok(purchase(p,'rj-01'));assert.ok(equip(p,'legs','rj-01'));
  db.setItem(saveKey,JSON.stringify(p));
  const stage={...dock,blocks:[],relief:[],overhangs:[]};
  const normal=launch(stage),reverse=launch(stage,loadProfile(db));
  assert.equal(reverse.actor.maxHp-normal.actor.maxHp,3100);
  const jump=r=>{
    const a=r.actor,ground=stage.groundHeight(0,0);let height=0;
    Object.assign(a,{x:0,y:ground,z:0,vx:0,vy:0,vz:0});
    for(let frame=0;frame<100;frame++){
      r.movePlayer({...idleInput(),z:1,fly:frame===0},1/60);
      height=Math.max(height,a.y-ground);
      if(a.grounded)return {height,distance:Math.hypot(a.x,a.z)};
    }
    assert.fail('jump did not land');
  };
  const a=jump(normal),b=jump(reverse);
  for(const key of ['height','distance'])assert.ok(Math.abs(b[key]/a[key]-1.65)<.001,key);
  normal.movePlayer({...idleInput(),qb:true},1/60);reverse.movePlayer({...idleInput(),qb:true},1/60);
  assert.ok(reverse.actor.y>normal.actor.y&&reverse.frame.qb.duration>normal.frame.qb.duration);
});

test('act 1 audit counts all six chapters and fails by default for an absent take',()=>{
  const cwd=fileURLToPath(new URL('../tools/',import.meta.url));
  execFileSync('python',['-B','-c',`
from unittest.mock import Mock
from audit_release import ACT1_IDS, audit_act1, ogg_seconds, sha
from audit_release import archived_takes

assert len(ACT1_IDS) == 86 and sum(i.startswith("s02-") for i in ACT1_IDS) == 17
assert sum(i.startswith("s03-") for i in ACT1_IDS) == 14
assert sum(i.startswith("s05-") for i in ACT1_IDS) == 13
assert sum(i.startswith("s06-") for i in ACT1_IDS) == 13
def check(missing, allow=False):
    recordings = {i: archived_takes().get(i, archived_takes()["t01"]) for i in ACT1_IDS if i != missing}
    blob = b""
    positions = {}
    for i, data in recordings.items():
        positions["raven-" + i] = [1, len(blob), len(data), ogg_seconds(data)]
        blob += data
    index = {"banks": [{"file": "original.bin"}, {"file": "raven-act1.bin", "bytes": len(blob), "sha256": sha(blob)}], "takes": positions}
    paths = lambda i: Mock(is_file=Mock(return_value=i in recordings), read_bytes=Mock(return_value=recordings.get(i)))
    return audit_act1(index, lambda _: blob, paths, allow)

assert check(None) == []
assert check("s02-t17", True) == ["s02-t17"]
try:
    check("s02-t17")
except AssertionError as err:
    assert str(err) == "missing radio recordings"
else:
    raise AssertionError("missing recording audited as present")
`],{cwd});
});
