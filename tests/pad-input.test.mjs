import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultBindings,assignBinding,readBindings,padName,padFamily,setPadFamily} from '../dist/src/engine/bindings.mjs';
import {StandardPad,padLayout} from '../dist/src/engine/gamepad.mjs';
import {Controls} from '../dist/src/engine/input.mjs';
import {interactionIcon} from '../dist/src/ui/interaction-icon.mjs';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {coachFor}=await import('../dist/src/raven/tutorial.mjs');
const {controlsGuideModel}=await import('../dist/src/raven/controls-guide.mjs');
const {face,stand}=await import('./tutorial-student.mjs');
const xb='Xbox Wireless Controller (XINPUT STANDARD GAMEPAD)';
const ps='Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)';
function pad(id,index=0,mapping='standard'){
  const raw=mapping===''&&id===ps;
  return {index,id,connected:true,mapping,buttons:Array.from({length:raw?14:17},()=>({pressed:false,value:0})),
    axes:raw?[0,0,0,-1,-1,0,0,0,0,1.286]:[0,0,0,0]};
}
function controller(t){
  const doc=globalThis.document,win=globalThis.window;
  globalThis.document=new EventTarget();globalThis.window=new EventTarget();
  t.after(()=>{globalThis.document=doc;globalThis.window=win;});
  const touch=new EventTarget();touch.querySelectorAll=()=>[];
  const controls=new Controls(new EventTarget(),touch,()=>{controls.paused=true;controls.setActive(false);},defaultBindings(true));
  controls.setActive(true);
  return controls;
}
const buttons=defaultBindings(true).pad;
for(const [id,style,access,shot] of [[xb,'xbox','Y','RT'],[ps,'ps','△','R2'],['DualSense Edge','ps','△','R2'],
  ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)','switch','X','ZR'],['USB controller','xbox','Y','RT']]){
  test(id+' | menu, analog travel, remappable flight, access and legends',t=>{
    const c=controller(t),p=pad(id,2),sample=()=>{c.pollPad([null,null,p]);return c.sample(1/60);};
    p.axes=[-.04,.075,.09,-.09];assert.equal(sample().z,0);assert.equal(c.device,'key');
    p.axes=[.17,-.99,.75,-.45];const i=sample();
    assert.ok(i.z>.88&&i.x>0&&i.lookX>0&&i.lookY>0);
    assert.equal(c.device,'pad');assert.equal(padFamily(c.bindings),style);
    assert.equal(padName(7,true,c.bindings),shot);
    const guide=controlsGuideModel('pad',c.bindings);
    assert.equal(guide.rows.find(row=>row.id==='access').chip,access);
    assert.equal(guide.rows.find(row=>row.id==='w0').chip,shot);
    assert.equal(interactionIcon({action:'scan',physical:true},'pad',c.bindings).cap,access);
    assert.equal(interactionIcon({action:'return'},'pad',c.bindings).cap,access);
    p.buttons[3].pressed=true;
    assert.equal(sample().accessHeld,true);assert.equal(sample().interactHeld,false);
    assert.equal(sample().scan,undefined);p.buttons[3].pressed=false;
    p.buttons[7].value=.73;p.buttons[6].pressed=true;p.buttons[4].pressed=true;p.buttons[5].pressed=true;
    assert.deepEqual(sample().fire,[true,true,true,true]);
    p.buttons[7].value=.27;assert.equal(sample().fire[0],true);
    p.buttons[7].value=.1;assert.equal(sample().fire[0],false);
    for(const id of ['qb','ab','lock','boost','repair','scan']){
      const key=p.buttons[c.bindings.pad[id]];key.pressed=true;
      assert.equal(sample()[id],1,id);assert.ok(!sample()[id],'holding '+id+' must not repeat the edge');key.pressed=false;sample();
    }
    p.buttons[0].pressed=true;assert.equal(sample().fly,true);assert.equal(sample().fly,true);
    p.buttons[9].pressed=true;sample();assert.equal(c.paused,true);
    c.setActive(true);assert.ok(!sample().fly&&!sample().fire.some(Boolean));assert.equal(sample().x,0);
    p.buttons[9].pressed=false;p.buttons[0].pressed=false;sample();p.buttons[0].pressed=true;assert.equal(sample().fly,true);
  });
}
test('Ownership moves to a newly used slot. Unplugging stops held fire even with another pad present',t=>{
  const c=controller(t),a=pad(xb),b=pad(ps,3);
  c.pollPad([a,null,null,b]);b.buttons[7].value=.88;c.pollPad([a,null,null,b]);
  assert.ok(c.sample(0).fire[0]);assert.equal(c.pad.index,3);
  a.buttons[0].pressed=true;c.pollPad([a,null,null,b]);assert.equal(c.pad.index,0);
  const jumped=c.sample(0);assert.ok(jumped.fly&&!jumped.fire[0]);
  b.buttons[2].pressed=true;c.pollPad([a,null,null,b]);assert.equal(c.pad.index,3);
  const dash=c.sample(0);assert.ok(dash.qb&&!dash.fire[0]);
  c.pollPad([a]);assert.ok(c.paused);assert.ok(!c.sample(0).fire.some(Boolean));
});
test('Holding a direction repeats. Confirm is an edge and the XR profile cannot steal the active slot',()=>{
  const c=new StandardPad(),a=pad(xb),hand=pad('Touch',1,'xr-standard');
  hand.buttons[0].pressed=true;
  a.buttons[13].pressed=true;
  const nav=t=>c.poll([a,hand],buttons,false,false,t).menu;
  assert.deepEqual(nav(0),['down']);assert.deepEqual(nav(400),[]);assert.deepEqual(nav(420),['down']);
  a.buttons[13].pressed=false;a.buttons[0].pressed=true;
  assert.deepEqual(nav(501),['confirm']);assert.deepEqual(nav(3000),[]);
  a.buttons[0].pressed=false;a.axes[0]=.84;
  assert.deepEqual(nav(4010),['right']);a.axes[0]=-.92;assert.deepEqual(nav(4120),['left']);
  assert.equal(padLayout(hand),null);
});
test('Raw Sony report maps the hat, pressure, square, cross and separate right stick Y. Unknown axes do not fire',()=>{
  const p=pad(ps,0,''),c=new StandardPad(),read=()=>c.poll([p],buttons,true,false);
  assert.deepEqual(read().edges,[]);
  p.buttons[0].pressed=true;p.buttons[1].pressed=true;p.axes[4]=1;p.axes[5]=-.66;p.axes[9]=1/7;
  const i=read();assert.deepEqual(i.newButtons,[0,2,7,13]);assert.ok(c.look[1]<-.4);
  assert.ok(c.held.has('w0')&&c.held.has('fly')&&!c.held.has('w1'));
  p.axes[9]=-1;assert.ok(read().edges.some(([k])=>k==='repair'));
  assert.equal(padLayout({...p,id:'Racing wheel'}),null);
  assert.equal(padLayout({...p,id:'Gamepad',axes:[0,0]}),null);
});
test('Raw XInput adapter, direct input layout and a standard-compatible unlabelled controller',()=>{
  for(const [id,n,b,map] of [[xb,10,10,'combined'],['Logitech Dual Action',10,12,'direct'],['8BitDo',4,16,'standard']]){
    const p=pad(id,0,'');p.axes=Array(n).fill(0);p.buttons.length=b;
    const layout=padLayout(p);assert.equal(layout.map,map);
    p.buttons[map==='direct'?1:0].pressed=true;
    assert.deepEqual(new StandardPad().poll([p],buttons,false,false).menu,['confirm']);
  }
});
test('Old pilots who spent Y on lock keep every binding. Access falls back to D-pad down until rebound',()=>{
  const b=defaultBindings(true);delete b.pad.access;b.pad.lock=3;
  const saved=readBindings(b,true);assert.equal(saved.pad.lock,3);assert.equal(saved.pad.access,null);
  setPadFamily(saved,'ps');assert.equal(interactionIcon({action:'scan',physical:true},'pad',saved).control,13);
  assert.ok(assignBinding(saved,'pad','access',0,11));saved.symbols='switch';
  assert.equal(interactionIcon({action:'scan',physical:true},'pad',saved).control,11);
  assert.equal(padName(0,true,readBindings(saved,true)),'B');
  assert.equal(JSON.stringify(saved).includes('054c'),false);
});
test('Harbour coach changes device without blocking a single simulation step. Access never spends ammo or scan',()=>{
  const p=freshProfile(),r=new ContractSortie(stages[0],outfit(p),null,{tutorial:true});
  const b=defaultBindings(true),read=d=>coachFor(r,d,b),tick=(n,cmd={})=>{
    for(let i=0;i<n;i++)r.step({...idleInput(),interactHeld:false,...cmd},1/60);
  };
  tick(79);assert.match(read('key').text,/W A S D/);assert.ok(read('xr').hand);
  assert.deepEqual(read('touch').stick,['move','aim']);
  assert.match(read('touch').text,/왼쪽 이동.*오른쪽 시점/);
  assert.doesNotMatch(read('touch').text,/오른쪽 스틱/);
  const ticket=r.route.step.site;
  stand(r,ticket.x,ticket.z+8,0);face(r,ticket);tick(2);
  assert.equal(read('pad'),null);assert.ok(r.interaction.physical);
  const shots=[...r.shots];tick(20,{accessHeld:true});assert.equal(r.route.index,0);
  tick(1);assert.equal(r.route.read,0);
  tick(34,{accessHeld:true});assert.equal(r.route.index,1);assert.equal(r.route.lastLatch.control,'access');
  assert.deepEqual(r.shots,shots);assert.equal(r.scanHold,0);
  tick(196);setPadFamily(b,'ps');assert.ok(read('pad').text.includes('R3'));
  assert.equal(read('xr').hand.control,'stick');
  r.tutorial.stop();assert.equal(read('key'),null);assert.equal(r.route.index,2);
});
test('Only Act I supplies situational guidance',()=>{
  for(const s of stages)assert.equal(!!s.tutorial?.harbor,s.episode<=6);
});

test('Stick clicks step through desktop controls only in menus. Held buttons cannot cross into a sortie',()=>{
  for(const id of [xb,ps,'Nintendo Switch Pro Controller']){
    const c=new StandardPad(),p=pad(id);
    c.poll([p],buttons,false,false);
    for(const [n,menu,battle] of [[10,'previousControl','ab'],[11,'nextControl','lock']]){
      p.buttons[n].pressed=true;
      assert.deepEqual(c.poll([p],buttons,false,false).menu,[menu]);
      assert.deepEqual(c.poll([p],buttons,false,false).menu,[]);
      c.suppress();
      assert.deepEqual(c.poll([p],buttons,true,false).edges,[]);
      p.buttons[n].pressed=false;c.poll([p],buttons,true,false);
      p.buttons[n].pressed=true;
      const r=c.poll([p],buttons,true,false);
      assert.deepEqual(r.menu,[]);assert.deepEqual(r.edges,[[battle,1]]);
      p.buttons[n].pressed=false;c.poll([p],buttons,false,false);
    }
  }
});
test('Pause rebound to the south button still confirms a menu instead of resuming behind it',t=>{
  const c=controller(t),p=pad(xb),events=[];
  assignBinding(c.bindings,'pad','pause',0,0);
  c.onPadMenu=keys=>events.push(...keys);
  c.onResume=()=>{throw Error('unexpected menu bypass');};
  c.pollPad([p]);p.buttons[0].pressed=true;c.pollPad([p]);
  assert.equal(c.paused,true);c.pollPad([p]);assert.deepEqual(events,[]);
  p.buttons[0].pressed=false;c.pollPad([p]);p.buttons[0].pressed=true;c.pollPad([p]);
  assert.deepEqual(events,['confirm']);
});
test('Directional geometry respects aligned controls and linear navigation covers unusual layouts',async()=>{
  const {padNeighbor,navigatePad}=await import('../dist/src/ui/controller-settings.mjs');
  const rect=(x,y,width=80)=>({getBoundingClientRect:()=>({x,y,width,height:30})});
  const list=[rect(0,0),rect(85,0),rect(0,38,172),rect(800,64)];
  assert.equal(padNeighbor(list,list[0],'right'),list[1]);
  assert.equal(padNeighbor(list,list[1],'down'),list[2]);
  for(let i=0;i<list.length;i++){
    const next=padNeighbor(list,list[i],'nextControl');
    assert.equal(next,list[(i+1)%list.length]);
    assert.equal(padNeighbor(list,next,'previousControl'),list[i]);
  }
  let closed=0;
  navigatePad(['confirm','back'],{querySelectorAll:()=>[]},null,()=>closed++);
  assert.equal(closed,1);
});
