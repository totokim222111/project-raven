import test from 'node:test';
import assert from 'node:assert/strict';
import {collectThreats,threatBearing,threatDisplay,ThreatFeedback} from '../dist/src/engine/threats.mjs';
import {StrikeFeedback} from '../dist/src/engine/strike-feedback.mjs';
import {loadProfile,profileKey} from '../dist/src/engine/profile.mjs';
import {changeCockpitSetting,flightSettings} from '../dist/src/ui/cockpit-options.mjs';
import {radarTrack} from '../dist/src/ui/course-hud.mjs';
import {HUD_RED,hudRed,arrowPositions,paintThreats} from '../dist/src/ui/threat-glass.mjs';
import {cockpitInk} from '../dist/src/ui/cockpit-glass.mjs';
import {cockpitLayout,radioFootprint,visorLayout} from '../dist/src/ui/visor-layout.mjs';
import {repaintGlass} from '../dist/src/ui/sight-glass.mjs';
import {launch} from './stage01-fixture.mjs';
import {hudRedAllowlist} from '../tools/standard_checks.mjs';

const fighter=(id,x,y,z,more={})=>({id,x,y,z,center:0,hp:100,faction:'enemy',spec:{},...more});
function encounter(units=[],projectiles=[]){
  const run={status:'active',time:5,units,projectiles,actor:{id:'player',x:0,y:0,z:0,center:0,yaw:0,hp:1000,maxHp:1000},view:{yaw:0,pitch:0}};
  run.threats=collectThreats(run);
  return run;
}

test('contact bearing covers both sides, zenith, nadir and the aft 120-degree sector',()=>{
  const facing=v=>threatBearing(v,0);
  assert.equal(facing({x:10,y:0,z:0}).angle,0);
  assert.equal(Math.abs(facing({x:-10,y:0,z:0}).angle),Math.PI);
  assert.equal(facing({x:0,y:8,z:0}).angle,-Math.PI/2);
  assert.equal(facing({x:0,y:8,z:0}).edge,'top');
  assert.equal(facing({x:0,y:-8,z:0}).angle,Math.PI/2);
  assert.equal(facing({x:0,y:0,z:8}).sector,'rear');
  assert.equal(facing({x:0,y:0,z:8}).edge,'bottom');
  assert.equal(facing({x:-8,y:0,z:10}).sector,'leftRear');
  assert.equal(facing({x:8,y:0,z:10}).sector,'rightRear');
  assert.ok(!facing({x:18,y:0,z:10}).rear);
  assert.ok(threatBearing({x:15,y:0,z:0},-Math.PI/2).rear);
});

test('offscreen chevrons are capped and ranked with only two distance readings',()=>{
  const run=encounter([
    fighter('right',20,0,1),fighter('boss',-20,0,1,{spec:{boss:{}}}),fighter('rear',0,0,14),
    fighter('aim',40,0,0,{aim:{targetId:'player'}}),fighter('visible',0,0,-4),fighter('below',0,-21,2),
    fighter('above',0,22,-1),fighter('ally',0,0,3,{faction:'ally'}),fighter('dead',-2,0,0,{hp:0}),
  ]);
  const display=threatDisplay(run,'all',u=>u.id==='visible');
  assert.deepEqual(display.arrows.map(a=>a.id),['aim','rear','boss','right','below']);
  assert.deepEqual(display.arrows.filter(a=>a.label).map(a=>a.id),['aim','rear']);
  assert.ok(display.arrows[2].boss&&display.arrows[1].rear);
  assert.ok(display.lamps.has('right')&&display.lamps.has('rear')&&display.lamps.has('main'));
  const spread=arrowPositions(Array.from({length:5},()=>({angle:0})));
  assert.equal(new Set(spread.map(a=>a.displayAngle)).size,5);
  assert.equal(threatDisplay(run,'normal',()=>false).arrows.length,3);
  assert.equal(threatDisplay(run,'minimal',()=>false).arrows.length,0);
  run.combatComplete=true;assert.equal(threatDisplay(run),null);assert.equal(collectThreats(run),null);
});

test('only targeting the pilot with a heavy windup or guiding projectile raises a lock alarm',()=>{
  const run=encounter([
    fighter('sniper',-12,0,-4,{aim:{targetId:'player',volley:{ray:true}}}),
    fighter('charge',22,0,-2,{pattern:{kind:'charge'}}),
    fighter('decoy',4,0,3,{aim:{targetId:'ally',volley:{ray:true}}}),
    fighter('repair',-3,0,3,{pattern:{kind:'heal'}}),
    fighter('rival',0,0,7,{rivalId:'ally',pattern:{kind:'charge'}}),
    fighter('orbital',52,0,-70,{spec:{boss:{}}}),
  ],[{owner:'enemy',id:5,target:'player',x:5,y:0,z:1,life:.4,weapon:{turnRate:.2}},
     {owner:'enemy',id:6,target:'player',x:2,y:0,z:1,life:.4,weapon:{}}]);
  run.hazards=[{ownerId:'orbital',age:-.7,damage:420,orbital:true}];
  run.threats=collectThreats(run);
  assert.deepEqual(run.threats.locks.map(a=>a.id),['missile-5','sniper','charge','orbital']);
  const display=threatDisplay(run,'all',()=>true);
  assert.equal(display.locks[0].angle,0);
  assert.equal(display.locks[1].sector,'left');
  assert.ok(display.lamps.has('right')&&display.lamps.has('left'));
  const pilot=radarTrack(run,run.units[0],.2,8,new Set());
  assert.deepEqual(pilot,{yaw:-.2,attacking:true,altitude:-1,hostile:true});
  assert.equal(radarTrack(run,run.units[2],0,-9,new Set()).altitude,1);
});

test('rear impacts keep the bottom arc, light the rear annunciators and expire',()=>{
  const run=encounter();
  run.directionalHits=[{time:4.9,damage:800,vector:{x:-6,y:0,z:11}}];
  const display=threatDisplay(run,'minimal');
  assert.ok(display.hits[0].angle>Math.PI/2);
  assert.deepEqual([...display.lamps],['leftRear','rear']);
  run.actor.hp=300;run.time+=.5;
  assert.equal(threatDisplay(run).hits.length,0);
  assert.deepEqual([...threatDisplay(run).lamps],['main']);
});

test('an actual enemy hit records its approach direction while mission events remain active',()=>{
  const run=launch(),a=run.actor,source={x:a.x-9,y:a.y+a.center,z:a.z+13};
  run.hit(a,950,0,'enemy',{x:a.x,y:a.y+a.center,z:a.z},1,'missile',source);
  assert.ok(run.events.some(e=>e.type==='hurt'&&e.damage>0));
  assert.deepEqual(run.directionalHits[0].vector,{x:-9,y:0,z:13});
});

test('warning tones repeat at separate intervals and XR feedback pulses only the threatened hand',()=>{
  const run=encounter([fighter('rear',-20,0,30,{aim:{targetId:'player',volley:{ray:true}}})]);
  run.incoming={x:-8,y:0,z:0};
  run.directionalHits=[{time:5,damage:210,vector:{x:10,y:0,z:0}}];
  const alerts=[],pulses=[],feedback=new ThreatFeedback(),haptics=new StrikeFeedback();
  const inputSources=['left','right'].map(handedness=>({handedness,gamepad:{hapticActuators:[{pulse:()=>pulses.push(handedness)}]}}));
  const notify=(kind,_vector,bearing)=>{alerts.push(kind);haptics.warn(kind,bearing,{inputSources},run.time*1000);};
  const incoming=[{type:'incomingPing'}];
  feedback.update(run,incoming,'all',notify);
  run.time+=.08;feedback.update(run,incoming,'all',notify);
  assert.deepEqual(alerts,['hit','lock','incoming','rear']);
  assert.deepEqual(pulses,['right','left']);
  run.time+=.10;feedback.update(run,incoming,'all',notify);
  assert.equal(alerts.at(-1),'incoming');
  run.time+=1.4;feedback.update(run,[],'minimal',notify);
  assert.equal(alerts.at(-1),'lock');
  run.combatComplete=true;const count=alerts.length;
  run.time+=5;feedback.update(run,incoming,'all',notify);assert.equal(alerts.length,count);
});

test('HUD brightness and warning preferences cycle and survive an older profile',()=>{
  const storage={getItem:k=>k===profileKey?JSON.stringify({version:1,hudBrightness:'bad'}):null};
  const p=loadProfile(storage);
  assert.equal(p.hudBrightness,'standard');assert.equal(p.warningLevel,'all');
  for(const [key,expected] of [['hudBrightness','high'],['warningLevel','normal']]){
    const index=flightSettings.findIndex(s=>s.key===key);
    assert.deepEqual(changeCockpitSetting(p,index,1,flightSettings),[key,expected]);
  }
  const loaded=loadProfile({getItem:()=>JSON.stringify({version:1,hudBrightness:'low',warningLevel:'minimal'})});
  assert.equal(loaded.hudBrightness,'low');assert.equal(loaded.warningLevel,'minimal');
});

test('glass repaints only changed footprints, and warns with glowing strokes and rear chevrons',()=>{
  const cleared=[],painted=[],paths=[];
  const c={save(){},restore(){},beginPath(){},rect(){},clip(){},clearRect(...r){cleared.push(r);},
    moveTo(){},lineTo(){},arc(...a){paths.push(a);},closePath(){},translate(){},rotate(){},stroke(){},strokeText(){},fillText(){}};
  const panel=(key,rect)=>({key,rect,draw:()=>painted.push(key)});
  const old=new Map([['ap',panel('100',[2,3,4,5])],['radio',panel('abc',[40,30,40,50])]]);
  const curr=new Map(old);curr.set('ap',panel('99',[2,3,4,5]));
  assert.ok(repaintGlass(c,old,curr,{}));
  assert.deepEqual(painted,['99']);assert.ok(cleared.every(r=>r[2]===4));
  assert.equal(repaintGlass(c,curr,curr,{}),false);
  const run=encounter([fighter('rear',0,0,30,{spec:{boss:{}}})]);
  run.directionalHits=[{time:4.9,damage:1700,vector:{x:0,y:0,z:20}}];
  const view=threatDisplay(run);
  assert.ok(view.arrows[0].rear&&view.arrows[0].boss);
  paintThreats(c,view,89,5,false);
  assert.equal(c.shadowBlur,4);
  assert.ok(paths.some(a=>a[2]===97&&a[3]<Math.PI/2&&a[4]>Math.PI/2));
});

test('HUD red allows only the specified threat marks and the secondary lock ring',()=>{
  assert.ok(Object.isFrozen(HUD_RED));
  assert.ok(Object.keys(HUD_RED).every(mark=>hudRedAllowlist.includes(mark)));
  for(const mark of ['dangerArc','warning','secondaryLockRing'])assert.ok(HUD_RED[mark]);
  const labels=new Map(),strokes=[];
  const c={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},arc(){},translate(){},rotate(){},
    stroke(){strokes.push(this.strokeStyle);},strokeText(){},fillText(text){labels.set(text,this.fillStyle);}};
  const ink=cockpitInk(0x85d8d3);
  paintThreats(c,{arrows:[{angle:0,distance:127,label:true}],locks:[{angle:0}],hits:[{angle:1,age:.1,damage:20}],
    bullet:{angle:2,period:.4}},74,0,true,false,false,ink);
  // DISPLAY-SCALE: a 127 world-metre arrow reads 381 m (×3).
  assert.equal(labels.get('381 m'),ink.bright);
  assert.equal(labels.has('127 m'),false);
  assert.equal(labels.get('WARNING'),hudRed('warning',.92));
  assert.equal(strokes.filter(color=>color===hudRed('dangerArc',.92)).length,2);
  assert.equal(hudRed('secondaryLockRing'),'rgba(255,59,48,1)');
});

test('radio lanes flank the reticle and boss gauge in desktop, touch and XR',()=>{
  for(const layout of [visorLayout({width:1280,height:720}),visorLayout({width:896,height:414},{touch:true,radioRadar:true}),cockpitLayout]){
    const [ex,,ew]=radioFootprint(layout,'enemy'),[ax]=radioFootprint(layout,'ally');
    for(const kind of ['reticle','threats']){
      const [x,,w]=layout.footprints.find(item=>item.kind===kind).rect;
      assert.ok(ex+ew<x&&x+w<ax,kind);
    }
  }
});
