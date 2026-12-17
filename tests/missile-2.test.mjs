// MISSILE-2: the single auto charge on the lock (rate and ceiling, restart on a new contact, 0 without a lock), the tap /
// hold threshold, the carry-over into the multi-lock salvo, the launch modes (hand weapons always front, the vertical
// climb-turn-dive and the front flight) and the restore ring states (orange pulse while waiting, green when ready).
import test from 'node:test';
import assert from 'node:assert/strict';
import {ContractSortie,outfit,salvoTrigger,tapSeconds} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {catalog,weaponSpecRows} from '../dist/src/raven/parts.mjs';
import {launchMode,launchModes,verticalLaunch} from '../dist/src/content/weapon-launch.mjs';
import {restoreRing,restoreWait,restoreTiming,lockCharge} from '../dist/src/ui/cockpit-glass.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {displayMeters} from '../dist/src/engine/space.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';

const dt=1/60;
function fixture(assembly={}){
  const p=freshProfile();Object.assign(p.assembly,assembly);
  const run=new ContractSortie(turretTestStage([]),outfit(p));
  Object.assign(run.actor,{x:0,y:0,z:0,vx:0,vy:0,vz:0});Object.assign(run.view,{yaw:0,pitch:0});
  run.spawnFlight({id:'targets',units:[]});
  const contact=(id,x,z,y=run.actor.y+run.frame.sightHeight-1)=>{
    const u={id,spec:{name:id},x,y,z,center:1,hp:1e6,maxHp:1e6,radius:1.4,stability:1e9,impact:0,impactRecovery:0,
      flash:0,hurt:0,stagger:0,recoil:0,contactPause:1e9,tickOrigin:{x,y,z},travelVelocity:{x:0,y:0,z:0},vx:0,vy:0,vz:0};
    run.units.push(u);return u;
  };
  const step=(slots=[],n=1)=>{for(let k=0;k<n;k++){const i=idleInput();for(const s of slots)i.fire[s]=true;run.step(i,dt);}};
  const shots=[];const shot=run.shot.bind(run);run.shot=(...a)=>{const p=shot(...a);if(p.owner==='player')shots.push(p);return p;};
  return {run,contact,step,shots};
}
const frames=s=>Math.round(s/dt);

test('a lock fills every guided weapon by itself at 0.25 s a round up to its rounds: API-12 x2 reads 24',()=>{
  const {run,contact,step}=fixture({rs:'api-12',ls:'api-12'});
  contact('t',0,-60);
  step([],1);assert.equal(run.target?.id,'t','soft lock');
  step([],frames(.5)-1);
  assert.deepEqual([run.mounts[2].auto.n,run.mounts[3].auto.n],[2,2],'two rounds each after 0.5 s');
  step([],frames(2.5));
  assert.deepEqual([run.mounts[2].auto.n,run.mounts[3].auto.n],[12,12]);
  assert.ok(run.mounts[2].auto.full&&run.mounts[3].auto.full);
  step([],frames(1));assert.equal(run.mounts[2].auto.n,12,'stays at the ceiling');
  assert.deepEqual(run.salvoMarks.map(m=>[m.id,m.n,m.done]),[['t',24,true]],'one mark, rounds added up');
  assert.equal(lockCharge(run.frame.weapons[2],run.mounts[2]),1,'the inner arc reads the same charge');
  // API-4 takes its 1 s floor for four rounds.
  const small=fixture({rs:'api-4'});small.contact('t',0,-60);small.step([],frames(.5));
  assert.equal(small.run.mounts[2].auto.n,2);small.step([],frames(.5)+1);assert.equal(small.run.mounts[2].auto.n,4);
});

test('a new lock contact starts the count over and losing the lock returns it to 0',()=>{
  const {run,contact,step}=fixture({rs:'api-8'});
  const a=contact('a',0,-60);
  step([],frames(1));assert.equal(run.mounts[2].auto.n,4);
  a.hp=0;const b=contact('b',2,-60);
  step([],2);assert.equal(run.target?.id,'b');
  assert.equal(run.mounts[2].auto.id,'b');assert.ok(run.mounts[2].auto.n<=1,'restarted on the new contact');
  b.hp=0;step([],2);
  assert.equal(run.target,null);assert.equal(run.mounts[2].auto,null);assert.deepEqual(run.salvoMarks,[]);
});

test('tap threshold: a release within 0.25 s fires the charged rounds at the lock; longer switches to multi-lock',()=>{
  assert.equal(tapSeconds,.25);
  const {run,contact,step,shots}=fixture({rs:'api-8'});
  contact('t',0,-60);
  step([],frames(1.5));assert.equal(run.mounts[2].auto.n,6);
  step([2],frames(tapSeconds));assert.equal(run.mounts[2].salvo,undefined,'still a tap at exactly 0.25 s');
  step([],1);
  for(let k=0;k<60;k++)step([],1);
  assert.ok(shots.length>=6&&shots.length<=7,'the charged rounds (6, a seventh while the tap was down)');
  assert.ok(shots.every(p=>p.target==='t'));
  // A press one frame longer is a hold: the multi-lock salvo takes over.
  const hold=fixture({rs:'api-8'});hold.contact('t',0,-60);hold.step([],frames(1.5));
  hold.step([2],frames(tapSeconds)+1);
  assert.ok(hold.run.mounts[2].salvo,'multi-lock after the threshold');assert.equal(hold.shots.length,0);
});

test('switching to multi-lock carries the single count instead of starting over, then deals across contacts',()=>{
  const {run,contact,step,shots}=fixture({rs:'api-8'});
  contact('centre',0,-60);contact('right',12,-60);
  step([],frames(1.5));assert.equal(run.mounts[2].auto.n,6);
  step([2],frames(tapSeconds)); // inside the tap window the single charge keeps filling
  const carried=run.mounts[2].auto.n;assert.ok(carried>=6);
  step([2],1);
  const s=run.mounts[2].salvo;
  assert.equal(s.from,carried);assert.ok(s.deal.length>=carried,s.deal.length+' dealt (a restart would read 1)');
  assert.deepEqual([...new Set(s.deal)].sort(),['centre','right'],'multi-lock spreads over the contacts in view');
  step([2],frames(1));assert.ok(run.mounts[2].salvo.full);
  step([],1);for(let k=0;k<60;k++)step([],1);
  assert.equal(shots.length,8);assert.ok(shots.some(p=>p.target==='right'));
});

test('a lock with nothing charged yet fires one round; no lock fires nothing and spends nothing',()=>{
  const {run,contact,step,shots}=fixture({rs:'api-4'});
  contact('t',0,-60);step([],1);
  assert.equal(run.mounts[2].auto.n,0);
  step([2],2);step([],1);for(let k=0;k<20;k++)step([],1);
  assert.equal(shots.length,1);assert.equal(shots[0].target,'t');
  const bare=fixture({rs:'api-4'}),stock=bare.run.mounts[2].remaining;
  bare.step([2],3);bare.step([],5);
  assert.equal(bare.shots.length,0);assert.equal(bare.run.mounts[2].remaining,stock);assert.equal(bare.run.shots[2],0);
});

test('both shoulders tap and hold apart: one taps while the other holds for multi-lock',()=>{
  const {run,contact,step,shots}=fixture({rs:'api-4',ls:'api-6'});
  contact('t',0,-60);step([],frames(1.5));
  const i=idleInput();i.fire[2]=true;i.fire[3]=true;run.step(i,dt); // both down
  step([3],frames(tapSeconds)+1);                               // right lets go (tap), left keeps holding
  for(let k=0;k<20;k++)step([3],1);
  assert.ok(shots.some(p=>p.slot===2),'right shoulder tapped');assert.ok(!shots.some(p=>p.slot===3));
  assert.ok(run.mounts[3].salvo,'left shoulder is in multi-lock');
});

test('launch modes: the table, the 8-round rule, and a hand-held guided weapon always fires from the front',()=>{
  const guided=Object.values(catalog).filter(p=>p.trajectory==='guided');
  const table=Object.fromEntries(guided.map(p=>[p.id,launchMode(p)]));
  assert.deepEqual(table,{'api-4':'front','api-6':'vertical','api-8':'vertical','plm-03':'front','msl-10':'vertical','api-12':'vertical','msl-16':'vertical','msl-12':'vertical','msl-08':'vertical','msl-14':'vertical','msl-18':'vertical','msl-20':'vertical'});
  for(const p of guided)if(p.id!=='api-6')assert.equal(launchMode(p),p.burst>=8?'vertical':'front',p.id+' follows the 8-round rule');
  for(const p of guided)for(const slot of ['ra','la',0,1])assert.equal(launchMode(p,slot),'front',p.id+' in a hand');
  for(const p of guided)assert.equal(launchMode(p,'rs'),launchModes[p.id]);
  // A new hand-only rack (chapter 9 on) is front even with 12 tubes; a new shoulder rack without a row follows the rule.
  assert.equal(launchMode({id:'x-hand',trajectory:'guided',allowed:['ra','la'],burst:12}),'front');
  assert.equal(launchMode({id:'x-back',trajectory:'guided',allowed:['rs','ls'],burst:9}),'vertical');
  assert.equal(launchMode({id:'x-back2',trajectory:'guided',allowed:['rs','ls'],burst:4}),'front');
  assert.equal(launchMode(catalog['tk-01']),null);
  assert.deepEqual(['api-6','plm-03'].map(id=>weaponSpecRows(catalog[id])[0].text),['유도 · 수직','유도 · 정면']);
  // In play: API-12 fitted to a hand leaves forward (no climb).
  const {run,contact,step,shots}=fixture({ra:'api-12'});
  contact('t',0,-60);step([],frames(3));step([0],2);step([],3);
  assert.ok(shots.length>0);assert.ok(shots.every(p=>!p.vls&&p.vy<p.speed*.5),'front launch from the hand');
});

function flight(id){
  const {run,contact,step,shots}=fixture({rs:id});
  const t=contact('t',0,-110);
  step([],frames(4));step([2],2);
  const launch=run.mountOrigin(2).y;
  const trace=[];let hit=null;
  const emit=run.emit.bind(run);run.emit=(type,data)=>{if((type==='hit'||type==='blast')&&data.pos&&!hit)hit={...data.pos,time:run.time};emit(type,data);};
  for(let k=0;k<240&&!hit;k++){step([],1);const p=shots[0];if(p&&run.projectiles.includes(p))trace.push({t:run.time,y:p.y,vy:p.vy,vls:p.vls?.phase??null});}
  return {run,t,trace,launch,hit,shots};
}

test('a vertical launch climbs, turns over and dives onto the target; a front launch flies straight at it',()=>{
  const v=flight('api-12');
  const apex=v.trace.reduce((best,s)=>s.y>best.y?s:best);
  assert.ok(apex.y>=v.launch+verticalLaunch.rise,'climbs at least the rise ('+(apex.y-v.launch).toFixed(1)+' m)');
  const climb=v.trace.filter(s=>s.vls==='climb');assert.ok(climb.length>0&&climb.every(s=>s.vy>0));
  assert.ok(v.trace.some(s=>s.vls==='turn'),'turns over');
  const after=v.trace.filter(s=>s.t>apex.t);
  assert.ok(after.length>3&&after.every((s,k)=>k===0||s.y<=after[k-1].y+1e-6),'then only descends');
  assert.ok(v.hit,'reaches the target');assert.ok(v.trace.at(-1).vy<0,'from above');
  // Guidance itself is the weapon's own (the homing rate is untouched; MISSILE-2 only holds it through the climb).
  assert.equal(v.shots[0].guidance.rate,catalog['api-12'].turnRate*Math.PI/180);
  const f=flight('api-4');
  const top=Math.max(...f.trace.map(s=>s.y));
  assert.ok(top<f.launch+3,'front launch stays low ('+(top-f.launch).toFixed(1)+' m)');
  assert.ok(f.trace.every(s=>s.vls===null));assert.ok(f.hit);
  console.log('vertical apex',displayMeters(apex.y-v.launch).toFixed(1),'display m at',apex.t.toFixed(2),'s; front top',displayMeters(top-f.launch).toFixed(1));
});

test('an enemy firing the same guided weapon follows the same launch rule',()=>{
  const {run}=fixture({});
  const w={...run.frame.weapons[0],part:catalog['api-12'],turnRate:200};
  const p=run.shot('enemy',{x:0,y:5,z:-80},{x:0,y:0,z:1},60,100,50,400,'missile',run.actor.id,null,0,w);
  assert.equal(p.vls?.phase,'climb');assert.equal(p.target,null,'boss steering waits for the turn-over');
  for(let k=0;k<90&&p.vls;k++)run.flyShots(dt);
  assert.equal(p.vls,null);assert.equal(p.target,run.actor.id,'target handed back');
  const q=run.shot('enemy',{x:0,y:5,z:-80},{x:0,y:0,z:1},60,100,50,400,'missile',run.actor.id,null,0,{...w,part:catalog['api-4']});
  assert.equal(q.vls,undefined);
});

test('restore ring: orange pulse while a weapon waits, green flare then a faint trace when ready',()=>{
  const rifle={action:'burst'},pod={action:'seeker'};
  // Waiting (reload): fill is the share done, the alpha pulses at 2 Hz and never goes out.
  const memo={};
  const reload={mode:'reload',cool:.5,duration:2};
  const a=restoreRing(rifle,reload,0,memo),b=restoreRing(rifle,reload,.25,memo),c=restoreRing(rifle,reload,.5,memo);
  assert.equal(a.ready,false);assert.equal(a.fill,.75);
  assert.equal(a.alpha,1);assert.equal(b.alpha,restoreTiming.pulseLow);assert.equal(c.alpha,1,'2 Hz');
  for(let t=0;t<1;t+=.01)assert.ok(restoreRing(rifle,reload,t,memo).alpha>=restoreTiming.pulseLow-1e-12);
  // Ready: a short flare, then it settles to the faint rest level.
  const done={mode:'ready',cool:0,duration:0};
  const f0=restoreRing(rifle,done,10,memo);assert.deepEqual([f0.ready,f0.alpha,f0.fill],[true,1,1]);
  assert.equal(restoreRing(rifle,done,10+restoreTiming.flare,memo).alpha,1);
  const rest=restoreRing(rifle,done,10+restoreTiming.flare+restoreTiming.settle+.01,memo);
  assert.equal(rest.alpha,restoreTiming.rest);assert.ok(rest.alpha<.35,'faint when ready');
  // A weapon ready from the start shows the rest level with no flare.
  assert.equal(restoreRing(rifle,done,0,{}).alpha,restoreTiming.rest);
  // Every wait counts: pod cooldown, heat vent, melee chain reset; a rifle's shot-to-shot cycle does not.
  assert.ok(restoreWait(pod,{mode:'cycle',cool:2,duration:4.8})>0);
  assert.ok(restoreWait(rifle,{mode:'vent',cool:1,duration:2.25})>0);
  assert.ok(restoreWait({action:'blade'},{mode:'chainReset',cool:2,duration:4})>0);
  assert.equal(restoreWait(rifle,{mode:'cycle',cool:.1,duration:.14}),0);
  // Empty or vacant: no ring.
  assert.equal(restoreRing(rifle,{mode:'empty',cool:0,duration:0},0,{}).alpha,0);
  assert.equal(restoreRing({action:'empty'},{mode:'ready',cool:0,duration:0},0,{}).alpha,0);
  // In play: an API-4 volley puts its slot into the orange wait, which turns green when the pod is ready again.
  const {run,contact,step}=fixture({rs:'api-4'});contact('t',0,-60);
  const slotMemo={};
  step([],frames(1.2));step([2],1);step([],2);
  const w=run.frame.weapons[2],m=run.mounts[2];
  const waiting=restoreRing(w,m,run.time,slotMemo);assert.equal(waiting.ready,false);assert.ok(waiting.fill<.1);
  step([],frames(w.cycle)+2);
  const ready=restoreRing(w,m,run.time,slotMemo);assert.equal(ready.ready,true);assert.equal(ready.alpha,1,'flare on becoming ready');
});

test('the restore ring shader declares its uniforms and avoids GLSL reserved words',async()=>{
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../dist/src/render/optical-combiner.mjs',import.meta.url),'utf8');
  const shader=source.slice(source.indexOf('#ifdef COOLDOWNS'),source.indexOf('#endif',source.indexOf('#ifdef COOLDOWNS')));
  for(const name of ['ringAlpha','ringFill','ringReady','ringGap','ringWait','ringDone'])assert.match(shader,new RegExp('\\b'+name+'\\b'),name);
  // Reserved in GLSL ES (a declaration with one of these names fails to compile and the whole glass disappears).
  for(const word of ['half','fixed','input','output','filter','sample','active','common','partition'])
    assert.doesNotMatch(shader,new RegExp('(float|int|vec[234]|bool)\\s+([\\w,=.()*+\\-\\s]*,\\s*)?'+word+'\\s*[=;,]'),word);
});

// MISSILE-2: no glass text crosses the ring band (weapon arcs + restore ring), flat and headset; the out-of-range label of
// a far contact next to the bore moves off the ring (the capture showed "락 범위 밖" cut by the lower-right ring).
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
      if(p==='rotate')return a=>{m=mul(m,[Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0]);};
      if(p==='setTransform')return (a,b,c,d,e,f)=>{m=[a,b,c,d,e,f];};
      if(p==='measureText')return text=>{const s=size(),w=[...String(text)].reduce((n,ch)=>n+(/[가-힣]/.test(ch)?s:/\s/.test(ch)?s*.3:s*.6),0);
        return {width:w,actualBoundingBoxAscent:s*.8,actualBoundingBoxDescent:s*.12};};
      if(p==='fillText')return (text,x,y,max)=>{
        const str=String(text);if(!/[\p{L}\p{N}]/u.test(str))return;
        const w=Math.min(max??Infinity,ctx.measureText(str).width),fs=size()*m[3],ax=t.textAlign==='center'?-w/2:t.textAlign==='right'||t.textAlign==='end'?-w:0;
        const ink=fs*(/[가-힣]/.test(str)?.94:.85);
        records.push({text:str,box:[(x+ax)*m[0]+m[4],y*m[3]+m[5]-ink*.88,w*m[0],ink]});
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
async function glassFor(layout){
  globalThis.window={matchMedia:()=>({matches:false}),devicePixelRatio:1};
  globalThis.document={fonts:{load:()=>Promise.resolve()}};
  globalThis.Image=class{};globalThis.Path2D=class{arc(){}moveTo(){}lineTo(){}arcTo(){}closePath(){}quadraticCurveTo(){}};
  const {SightGlass}=await import('../dist/src/ui/sight-glass.mjs');
  const rec=recorder(),canvas={width:0,height:0,dataset:{},getContext:()=>rec.ctx};
  const glass=new SightGlass(canvas);glass.setLayout(layout);
  // Canvas px back to glass units (the flat glass is wider than 800 and starts at layout.x).
  return {glass,records:()=>{const u=canvas.width/layout.width,ox=layout.x??0,oy=layout.y??0;
    return rec.records.map(r=>({...r,box:[r.box[0]/u+ox,r.box[1]/u+oy,r.box[2]/u,r.box[3]/u]}));}};
}
test('no glass text crosses the ring band; a far contact label next to the bore moves off the ring (flat and headset)',async()=>{
  const {cockpitLayout,visorLayout}=await import('../dist/src/ui/visor-layout.mjs');
  const {restoreRingBand,crossesRingBand,clearOfRing}=await import('../dist/src/ui/cockpit-glass.mjs');
  const {worldMeters}=await import('../dist/src/engine/space.mjs');
  const flat=visorLayout({width:1280,height:720,left:0,top:0});
  // The helper: every label rect around the bore clears the band after its shift.
  for(const box of [cockpitLayout,flat]){
    const band=restoreRingBand(box);
    for(let x=230;x<=570;x+=7)for(let y=150;y<=350;y+=7){
      const rect=[x-45,y,90,34],dy=clearOfRing(rect,box);
      assert.ok(!crossesRingBand([rect[0],rect[1]+dy,rect[2],rect[3]],band),[x,y,dy].join());
    }
  }
  for(const [name,layout] of [['headset',cockpitLayout],['flat',flat]]){
    const band=restoreRingBand(layout);
    for(const [fx,fy] of [[474,262],[452,300],[340,296],[468,190],[420,250],[486,270],[500,300]]){
      const {run,contact,step}=fixture({rs:'api-12',ls:'api-8'});
      contact('t',0,-60);step([],2);
      const g=await glassFor(layout);
      g.glass.update(run,['1','2','3','4'],null,0,{far:{id:'far',x:fx,y:fy,distance:worldMeters(430),side:18},locks:[],radius:0,side:24});
      const recs=g.records();
      assert.ok(recs.some(r=>r.text==='430 m'),name+' far label drawn');
      for(const r of recs)assert.ok(!crossesRingBand(r.box,band),name+' '+[fx,fy]+': '+r.text+' crosses the ring '+r.box.map(Math.round));
      // The moved label does not land on another glass text (the ammo figures beside the bore).
      const cross=([x,y,w,h],[a,b,c,d])=>Math.min(x+w,a+c)-Math.max(x,a)>.5&&Math.min(y+h,b+d)-Math.max(y,b)>.5;
      const far=recs.filter(r=>r.text==='430 m'||/범위/.test(r.text));
      for(const f of far)for(const r of recs)if(!far.includes(r))assert.ok(!cross(f.box,r.box),name+' '+[fx,fy]+': '+f.text+' × '+r.text);
    }
  }
});

test('the automatic pilot taps a full single charge on the lock and holds for multi-lock without a lock',()=>{
  const {run,contact,step,shots}=fixture({rs:'api-4'});
  contact('t',0,-60);step([],1); // the lock first
  const pilot=()=>{const i=idleInput();i.fire[2]=true;run.step(salvoTrigger(run,i),dt);};
  let first=null;
  for(let k=0;k<120&&first==null;k++){pilot();if(shots.length)first=run.time;}
  assert.ok(first>=1&&first<1.1,first);assert.ok(!run.mounts[2].salvo,'it tapped');
  for(let k=0;k<30;k++)step([],1);assert.equal(shots.length,4,'a full four-round volley');
  // The count fills again through the cooldown, so the next full volley leaves the moment the pod is ready.
  const cycle=run.frame.weapons[2].cycle;let second=null;
  for(let k=0;k<frames(cycle)+30&&second==null;k++){pilot();if(shots.length>4)second=run.time;}
  assert.ok(second-first<cycle+.1,String(second-first));
  for(let k=0;k<30;k++)step([],1);assert.equal(shots.length,8);
  // Beyond the FCS lock (350 m) but inside the pod's tracking range (390 m): no lock, so the pilot holds for multi-lock.
  const far=fixture({rs:'api-4'});far.contact('far',0,-125);
  let held=false;
  for(let k=0;k<120&&!far.shots.length;k++){const i=idleInput();i.fire[2]=true;far.run.step(salvoTrigger(far.run,i),dt);held||=Boolean(far.run.mounts[2].salvo);}
  assert.equal(far.run.target,null);assert.ok(held,'multi-lock charge');assert.ok(far.shots.length>0&&far.shots[0].target==='far');
});
