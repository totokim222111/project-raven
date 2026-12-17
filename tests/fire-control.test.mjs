import test from 'node:test';
import assert from 'node:assert/strict';
import edition from '../dist/src/raven/edition.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,worldMeters} from '../dist/src/engine/space.mjs';
import {advanceMount,aimCorrection,intercept,ravenHardLockTime,secondaryLockTimes} from '../dist/src/engine/armament.mjs';
import {baseFcs,catalog,fcsSpecs} from '../dist/src/raven/parts.mjs';
import {XRFlightPose} from '../dist/src/render/xr-flight-pose.mjs';
import {Controls} from '../dist/src/engine/input.mjs';

const dt=1/60;
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,[actual,expected]);
const baseNear=fcsSpecs(baseFcs)[0];
const nearTime=ravenHardLockTime(baseNear.hard);
const nearFrames=Math.ceil(nearTime/dt);
function trial(scale=1,hard=false,loadout={}){
  const profile=freshProfile();Object.assign(profile.assembly,loadout);
  const frame=outfit(profile);frame.softLockScale=scale;
  const stage={...edition.stages[1],blocks:[],groundEntry:()=>Infinity};
  const r=new ContractSortie(stage,frame);
  Object.assign(r.actor,{x:0,y:50,z:0});r.units=[];r.hard=hard;
  r.spawnFlight({id:'trial',units:[{id:'crossing',type:'spam',x:0,z:-96,altitude:50}]});
  const t=r.units[0];t.y=r.actor.y+r.frame.sightHeight-t.center;
  const tick=(n=1)=>{
    for(let i=0;i<n;i++){
      const input=idleInput();
      if(i===0&&hard&&!r.fireControl.id&&r.fireControl.phase==='idle'&&t.hp>0)input.lookX=.002;
      r.updateLock(input,dt);
    }
  };
  return {r,t,tick};
}
test('soft lock changes the ring and the actual shot on the same tick, with 10% hysteresis',()=>{
  const {r,t,tick}=trial();t.x=32;tick();assert.equal(r.target,null);
  t.x=20;t.y+=24;tick();assert.equal(r.target,null);
  t.y-=24;t.z=-r.frame.captureRange-4;t.x=0;tick();assert.equal(r.target,null);
  t.z=-96;t.x=10;
  r.spawnFlight({id:'near',units:[{id:'near',type:'spam',x:4,z:-24,altitude:t.y}]});
  const b=r.units[1];
  tick(100);assert.equal(r.target,t);assert.equal(r.fireControl.phase,'ready');
  b.x=24*Math.tan(.95*Math.atan2(t.x,96));tick();assert.equal(r.target,t);
  b.x=9;
  const turn=.28;
  const i=idleInput();i.lookX=turn;i.fire[0]=true;
  r.movePlayer=()=>{};r.enemy=()=>{};r.progress=()=>{};
  const oldHp=t.hp,newHp=b.hp;
  r.step(i,dt);
  assert.equal(r.target,b);assert.equal(r.fireControl.id,b.id);
  assert.equal(r.fireControl.phase,'primary');
  close(r.fireControl.ring.yaw,Math.atan2(b.x,24));
  const shot=r.projectiles[0];
  assert.ok(shot&&shot.vx>0&&shot.target===null);
  for(let n=0;n<45;n++)r.flyShots(dt);
  assert.equal(t.hp,oldHp);assert.ok(b.hp<newHp);
  r.lockFov=[2,.08];b.y+=8;tick();assert.equal(r.target,t);
  t.y+=14;tick();assert.equal(r.target,null);
});
test('the predicted ring appears on the new contact immediately and FCS confirms on schedule',()=>{
  for(const [loadout,soft] of [[{},baseNear.soft],[{fcs:'att-m2'},fcsSpecs(catalog['att-m2'])[0].soft]]){
    const {r,t,tick}=trial(1,false,loadout);t.z=-24;t.x=5;t.travelVelocity.x=8;
    tick();assert.ok(r.fireControl.ring.yaw>r.fireControl.los.yaw);
    let frames=1;
    while(r.fireControl.phase!=='ready'&&frames<60){t.x+=8*dt;tick();frames++;}
    assert.equal(frames,Math.ceil(soft/dt));
    assert.ok(r.fireControl.ring.yaw>r.fireControl.los.yaw);
    tick(10);assert.equal(r.events.filter(e=>e.type==='sightConfirm').length,1);
    t.x=60;tick();assert.equal(r.fireControl.ring,null);assert.equal(r.target,null);
  }
});
test('soft lock clears on occlusion and range exit while hard tracking retains the covered contact',()=>{
  const {r,t,tick}=trial(1,true);tick(110);assert.ok(r.canGuide(r.frame.weapons[2]));
  const cover={x:0,z:-40,h:100,w:10,d:5};
  r.stage.blocks=[cover];tick(49);
  assert.equal(r.target,t);assert.ok(r.hard);assert.ok(!r.canGuide(r.frame.weapons[2]));
  r.stage.blocks=[];tick();assert.equal(r.fireControl.phase,'ready');
  t.z=-worldMeters(360);tick();assert.equal(r.fireControl.progress,1);assert.equal(r.target,t);
  t.z=-96;tick();assert.equal(r.fireControl.phase,'ready');
  r.updateLock({...idleInput(),lock:true},dt);assert.equal(r.target,t);
  r.stage.blocks=[cover];tick();assert.equal(r.target,null);
  r.stage.blocks=[];tick();assert.equal(r.target,t);
  t.z=-worldMeters(366);tick();assert.equal(r.target,null);
});
test('carbine misses the crossing before convergence and hits it afterwards with an unguided round',()=>{
  for(const ready of [false,true]){
    const {r,t,tick}=trial();t.travelVelocity.x=22;
    for(let i=0;i<(ready?24:1);i++){t.x+=22*dt;tick();}
    const hp=t.hp;assert.ok(r.releaseRound(0));assert.equal(r.projectiles[0].target,null);
    for(let i=0;i<50;i++){t.x+=22*dt;r.flyShots(dt);}
    assert.equal(t.hp<hp,ready);
  }
});
test('turning lead curves with measured heading and hitscan uses the present pose',()=>{
  const {r,t,tick}=trial(),origin=center(r.actor),weapon=r.frame.weapons[0];
  for(let i=0;i<32;i++){t.travelVelocity={x:20*Math.cos(i*dt),y:2,z:20*Math.sin(i*dt)};tick();}
  assert.ok(r.fireControl.turn>.85&&r.fireControl.turn<1.01);
  const curved=intercept(origin,t,weapon,r.fireControl.turn),linear=intercept(origin,t,weapon,0);
  assert.ok(curved.x<linear.x&&curved.z>linear.z&&curved.y>center(t).y);
  assert.deepEqual(intercept(origin,t,{velocity:0},2),center(t));
});
test('each direct mount uses its own projectile speed at discharge, including the charged shoulder laser',()=>{
  for(const [part,slot] of [['tk-01',0],['fl-02',0],['cot-01',0],['tr-03',0],['pl-01',0],['lr-01',2]]){
    const {r,t,tick}=trial(1,false,{[slot===2?'rs':'ra']:part});t.z=-40;t.travelVelocity.x=21;
    const input=idleInput();input.fire[slot]=true;r.updateLock(input,dt);tick(28);
    assert.equal(r.sightSlot,slot);assert.equal(r.fireControl.phase,'ready');
    const w=r.frame.weapons[slot];if(part==='lr-01')r.mounts[slot].charged=true;
    const {origin,dir}=r.releaseRound(slot);
    const hitTime=(t.z-origin.z)/dir.z;
    const arrival=w.velocity?21*hitTime/w.velocity:0;
    assert.ok(Math.abs(origin.x+dir.x*hitTime-t.x-arrival)<.01,part);
    assert.ok(r.projectiles.every(p=>p.target===null),part);
  }
});
test('hard delay clamps at both ends and directs the muzzle to the present contact until ready',()=>{
  for(const [correction,seconds] of [[48,2],[25,2.4],[100,.5],[125,.5]]){
    const {r,t,tick}=trial(1,true);t.x=8;t.travelVelocity.x=16;
    r.frame.fcs={aim:{near:correction,mid:correction,far:correction},minimum:48};
    const delay=Math.ceil(ravenHardLockTime(seconds)/dt);assert.ok(delay<=24);
    tick(delay-1);assert.equal(r.fireControl.phase,'tracking');
    const {origin,dir}=r.releaseRound(0);
    assert.ok(Math.abs(origin.x+(t.z-origin.z)*dir.x/dir.z-t.x)<.001);
    tick();assert.equal(r.fireControl.phase,'ready');
  }
});
test('hard assist picks up the current soft contact and its XR pose stays centered through high-speed passes',()=>{
  const {r,t,tick}=trial(),pose=new XRFlightPose();
  t.x=96*Math.tan(.22);tick();assert.equal(r.target,t);
  r.updateLock({...idleInput(),lock:true,lookX:.04,lookStick:[1,0]},dt);assert.equal(r.target,t);assert.ok(r.hard);
  for(const ab of [false,true]){
    r.actor.ab=ab;
    for(let n=0;n<80;n++){
      pose.beforeStep(r);
      t.z=-24+48*n/79;t.x=4*Math.cos(n/7)+8;t.y+=Math.sin(n/4)*.35;
      if(ab)r.actor.z-=43.40*dt;
      tick();
      assert.equal(r.target,t);
      for(const f of [0,.5,1]){
        const p=pose.sample(r,f),c=p.contact;
        close(p.yaw,Math.atan2(c.x-p.x,p.z-c.z));
        close(p.pitch,Math.atan2(c.y+c.center-p.y,Math.hypot(c.x-p.x,p.z-c.z)));
      }
    }
  }
});
test('XR full tracking is uncapped, weak caps to 15/11 degrees per second and off keeps manual steering',()=>{
  const ratio=180/Math.PI;
  for(const setting of ['standard','weak','off']){
    for(const ab of [false,true]){
      const {r,t,tick}=trial(1,true),pose=new XRFlightPose();r.xrHardTracking=setting;r.actor.ab=ab;
      tick(nearFrames+2);
      const startYaw=r.view.yaw;
      Object.assign(t,{x:45,z:-51,y:75});
      pose.beforeStep(r);tick();
      const display=pose.sample(r,.5);
      assert.equal(r.target,t);assert.ok(r.hard);
      if(setting==='standard'){
        close(r.view.yaw,r.fireControl.los.yaw);assert.ok(Math.abs(display.yaw)>.7);
      }else{
        const [yaw,pitch]=setting==='weak'?[15,11]:[0,0];
        close((r.view.yaw-startYaw)*ratio/dt,yaw);close(r.view.pitch*ratio/dt,pitch);
        close((display.yaw-startYaw)*ratio/(dt*.5),yaw);close(display.pitch*ratio/(dt*.5),pitch);
      }
      if(setting==='off'){
        r.updateLock({...idleInput(),lookStick:[.2,0],lookX:.004},dt);
        assert.ok(r.view.yaw>0&&r.hard&&r.target===t);
        const heading=r.view.yaw;
        Object.assign(t,{x:0,z:40,y:50});
        tick(49);assert.equal(r.target,t);
        tick();assert.equal(r.target,null);assert.ok(r.hard);close(r.view.yaw,heading);
      }
    }
    const {r,t,tick}=trial(1,true);
    r.xrHardTracking=setting;tick();
    r.spawnFlight({id:'direction',units:[
      {id:'nearest',type:'spam',x:24,z:-75,altitude:t.y},
      {id:'farther',type:'spam',x:53,z:-77,altitude:t.y},
    ]});
    r.updateLock({...idleInput(),lookStick:[.5,0],lookX:.02},dt);
    assert.equal(r.target?.id,'nearest');
  }
});
test('a deliberate flick switches once toward the nearest visible contact and restarts seeker and lock progress',()=>{
  for(const diameter of [17.56,17.145,10.747]){
    const {r,t,tick}=trial(1,true);r.hardAimRadius=diameter*Math.PI/360;
    const weapon=r.frame.weapons[2];
    const aim=.18,add=(id,d,yaw,height=0)=>{
      r.spawnFlight({id,units:[{id,type:'spam',x:d*Math.sin(yaw),z:-d*Math.cos(yaw),altitude:t.y+height}]});
    };
    add('nearest',96,aim);add('closer-in-range',65,aim+r.hardAimRadius*.55);
    add('offscreen',60,.12);add('cover',60,.13);add('above',96,.04,25);add('left',60,-.22);
    r.hardAimVisible=u=>u.id!=='offscreen';r.visible=(_a,u)=>u.id!=='cover';
    tick(Math.ceil(weapon.lockTime/dt)+1);assert.equal(r.target,t);
    assert.equal(r.fireControl.phase,'ready');assert.ok(r.releaseRound(2));const first=r.projectiles[0];assert.equal(first.target,t.id);
    r.updateLock({...idleInput(),lookStick:[.08,0],lookX:.002},dt);
    assert.equal(r.target,t);close(r.view.yaw,0);
    const flick={...idleInput(),lookStick:[.9,0],lookX:1.85*dt};
    r.updateLock(flick,dt);
    assert.equal(r.target.id,'nearest');close(r.view.yaw,aim);close(r.fireControl.ring.yaw,aim);
    assert.equal(r.fireControl.elapsed,dt);close(r.fireControl.progress,dt/ravenHardLockTime(secondaryLockTimes(aimCorrection(baseFcs.aim,r.targetDistance),48).hard));
    assert.equal(r.aimTime,dt);assert.equal(r.canGuide(weapon),false);
    const frames=Math.ceil(ravenHardLockTime(secondaryLockTimes(aimCorrection(baseFcs.aim,r.targetDistance),48).hard)/dt);
    for(let n=0;n<frames-2;n++)r.updateLock(flick,dt);
    assert.equal(r.target.id,'nearest');assert.equal(r.canGuide(weapon),false);
    tick();assert.equal(r.fireControl.phase,'ready');assert.equal(r.canGuide(weapon),false);
    tick(Math.ceil(weapon.lockTime/dt));assert.ok(r.canGuide(weapon));
    advanceMount(weapon,r.mounts[2],weapon.cycle);
    assert.ok(r.releaseRound(2));
    const second=r.projectiles.at(-1);assert.equal(second.target,'nearest');assert.equal(first.target,t.id);
    r.units[1].x+=8;r.flyShots(weapon.ignition+.08);
    assert.ok(second.vx/(-second.vz)>Math.tan(aim));
    const empty={...idleInput(),lookStick:[.9,0],lookX:.001};
    r.hardAimVisible=()=>false;
    r.updateLock(empty,dt);
    assert.ok(r.hard);assert.equal(r.target.id,'nearest');assert.equal(r.fireControl.phase,'ready');
    for(let n=0;n<40;n++)r.updateLock(empty,dt);
    assert.equal(r.target.id,'nearest');
  }
});
test('mouse gestures accumulate horizontal motion, ignore vertical motion and rearm after a pause',()=>{
  const {r,t,tick}=trial(1,true);tick();
  r.spawnFlight({id:'high',units:[{id:'high',type:'spam',x:13,z:-96,altitude:t.y+26}]});
  const mouse=(x,y)=>r.updateLock({...idleInput(),lookStick:[0,0],lookMouse:[x,y],lookX:x,lookY:y},dt);
  mouse(.025,.085);assert.equal(r.target,t);
  mouse(.065,.045);assert.equal(r.target.id,'high');
  mouse(.10,.10);assert.equal(r.target.id,'high');
  tick(8);mouse(.10,.10);assert.equal(r.target,t);assert.ok(r.hard);
});

for(const device of ['xr','mouse','touch']){
  test(device+' horizontal input prefers a visible half-plane and falls back across the sightline',()=>{
    const {r,t,tick}=trial(1,true);tick();
    r.spawnFlight({id:'switch',units:[
      {id:'outside-old-sector',type:'spam',x:1,z:-96,altitude:t.y+21},
      {id:'left-only',type:'spam',x:-6,z:-96,altitude:t.y},
      {id:'further-right',type:'spam',x:30,z:-96,altitude:t.y+17},
    ]});
    const formerSector=r.units.find(unit=>unit.id==='outside-old-sector');
    const far=r.units.find(unit=>unit.id==='further-right');
    const left=r.units.find(unit=>unit.id==='left-only');
    const previousDocument=globalThis.document,previousWindow=globalThis.window;
    const surface=new EventTarget(),host=new EventTarget();
    const stick={dataset:{stick:'aim'},firstElementChild:{style:{}},setPointerCapture(){},
      getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
    surface.querySelectorAll=selector=>selector==='[data-stick]'?[stick]:[];
    globalThis.document=new EventTarget();globalThis.document.pointerLockElement=host;
    globalThis.window=new EventTarget();
    try{
      const controls=new Controls(host,surface,()=>{});controls.setActive(true);
      const controller={handedness:'right',gamepad:{axes:[0,0,0,0],buttons:[]}},session={inputSources:[controller]};
      if(device==='xr'){controls.immersive=true;controls.readXR(session,0);}
      const sample=()=>r.updateLock(controls.sample(dt),dt);
      let touching=false,count=0;
      function move(x,y=0){
        if(device==='xr'){
          controller.gamepad.axes.splice(2,2,x,y);controls.readXR(session,++count*1000/60);
        }else if(device==='mouse'){
          if(x||y)window.dispatchEvent(Object.assign(new Event('mousemove'),{movementX:x*42,movementY:y*42}));
        }else{
          const event={pointerId:1,preventDefault(){},clientX:50+x*42,clientY:50+y*42};
          if(!x&&!y){controls.releaseTouch(1);touching=false;}
          else if(touching)stick.onpointermove(event);
          else{stick.onpointerdown(event);touching=true;}
        }
        sample();
      }
      move(0,1);assert.equal(r.target,t);
      move(1);assert.equal(r.target,formerSector);assert.equal(r.fireControl.id,formerSector.id);
      close(r.view.yaw,r.fireControl.los.yaw);
      assert.ok(r.hard);
      for(let i=0;i<23;i++)move(1);
      assert.equal(r.target,formerSector);
      if(device==='mouse'){
        move(1);assert.equal(r.target,formerSector);
        for(let i=0;i<8;i++)move(0);
        move(1);
      }else move(1);
      assert.equal(r.target,far);
      r.visible=(_a,unit)=>unit===far||unit===left;
      for(let i=0;i<8;i++)move(0);
      move(1);assert.equal(r.target,left);
      r.visible=(_a,unit)=>unit===left;
      for(let i=0;i<8;i++)move(0);
      move(-1);assert.equal(r.target,left);assert.ok(r.hard);
    }finally{
      globalThis.document=previousDocument;globalThis.window=previousWindow;
    }
  });
}
test('switching to hard after soft completion starts the hard delay with the seeker already warm',()=>{
  const {r,t,tick}=trial();t.z=-28;tick(96);assert.ok(r.canGuide(r.frame.weapons[2]));
  r.updateLock({...idleInput(),lock:true},dt);
  assert.ok(r.aimTime>1.5);assert.equal(r.fireControl.phase,'primary');
  tick(nearFrames-2);assert.equal(r.canGuide(r.frame.weapons[2]),false);
  tick();assert.ok(r.canGuide(r.frame.weapons[2]));
});

test('FCS aim blends across both 40 display m transitions and uses the authored peaks',()=>{
  const aim={near:82,mid:64,far:52};
  for(const [distance,value] of [[0,82],[100,82],[110,79.1875],[120,73],[140,64],[240,64],[260,58],[280,52],[350,52]]){
    close(aimCorrection(aim,worldMeters(distance)),value);
  }
  for(const boundary of [100,140,240,280]){
    close(aimCorrection(aim,worldMeters(boundary-.0001)),aimCorrection(aim,worldMeters(boundary+.0001)));
  }
  assert.deepEqual(baseFcs.aim,{near:58,mid:54,far:48});
  for(const [part,band,value] of [['att-c1','near',82],['att-m2','mid',84],['att-l1','far',88]]){
    assert.equal(catalog[part].aim[band],value);
    assert.ok(Object.entries(catalog[part].aim).every(([key,n])=>key===band||n<value));
  }
  for(const [correction,hard,soft] of [[-10,2.4,.45],[48,2,.35],[74,1.25,.225],[100,.5,.1],[140,.5,.1]]){
    const times=secondaryLockTimes(correction,48);close(times.hard,hard);close(times.soft,soft);
  }
});

test('hard HUD progress follows FCS time as range changes, without dropping a completed lock',()=>{
  for(const [fcs,distance] of [['att-c1',32],['att-m2',65],['att-l1',103],[null,103]]){
    const {r,t,tick}=trial(1,true,{fcs});t.z=-distance;
    const aim=r.frame.fcs.aim,duration=ravenHardLockTime(secondaryLockTimes(aimCorrection(aim,distance),48).hard);
    tick(3);close(r.fireControl.progress,3*dt/duration);
    const before=r.fireControl.progress;
    t.z=-worldMeters(260);tick();
    close(r.fireControl.progress,before+dt/ravenHardLockTime(secondaryLockTimes(aimCorrection(aim,worldMeters(260)),48).hard));
    tick(150);assert.equal(r.fireControl.phase,'ready');
    t.z=-worldMeters(130);tick();assert.equal(r.fireControl.phase,'ready');
  }
});

test('soft convergence reaches both clamps and does not alter the fitted missile timers',()=>{
  for(const [correction,seconds] of [[25,.45],[100,.1]]){
    const {r,t,tick}=trial();t.x=23;
    r.frame.fcs={aim:{near:correction,mid:correction,far:correction},minimum:48};
    tick(Math.round(seconds/dt)-1);assert.equal(r.fireControl.phase,'tracking');
    tick();assert.equal(r.fireControl.phase,'ready');
    assert.equal(r.canGuide(r.frame.weapons[2]),seconds>=r.frame.weapons[2].lockTime);
  }
  for(const [fcs,seconds] of [[null,1.5],['att-c1',1.1],['att-m2',.85],['att-l1',150/115]]){
    const {r}=trial(1,true,{fcs});
    close(r.frame.weapons[2].lockTime,.40*seconds/1.5);
  }
});
test('fast motion displaces the secondary ring alone and recovers it within 0.3 seconds',()=>{
  const {r,t,tick}=trial(1,true);tick(125);
  for(let n=1;n<=9;n++){
    const angle=n*.045;t.x=96*Math.sin(angle);t.z=-96*Math.cos(angle);
    tick();assert.ok(r.fireControl.engaged&&r.fireControl.ring.displaced);
    close(r.view.yaw,angle);assert.equal(r.fireControl.progress,1);
  }
  tick(18);assert.ok(!r.fireControl.ring.displaced);
  assert.equal(r.fireControl.phase,'ready');assert.equal(r.target,t);
});
test('missiles gate secondary lock and seeker time independently, with parallel acquisition',()=>{
  for(const hard of [false,true]){
    const {r,t,tick}=trial(1,hard),w=r.frame.weapons[2];w.lockTime=.85;
    // WEAPON-CLASS (user decision 2026-12-07): without the missile lock the pod does not fire.
    tick(35);assert.equal(r.canGuide(w),false);assert.equal(r.releaseRound(2),null);
    assert.ok(r.projectiles.every(p=>p.slot!==2));
    assert.equal(r.fireControl.phase,'ready');tick(17);assert.ok(r.canGuide(w));
    assert.ok(r.projectiles.every(p=>p.target===null));tick(68);assert.ok(r.canGuide(w));
    assert.equal(r.target,t);
  }
});

test('a missile keeps the fired contact through unlock and offscreen flight until the tracking radius',()=>{
  const {r,t,tick}=trial(1,true,{ra:'fl-02'}),w=r.frame.weapons[2];t.z=-worldMeters(345);
  tick(125);assert.equal(r.target,t);assert.ok(r.canGuide(w));
  assert.equal(r.targetDistance>r.frame.weapons[0].range,true);
  const gun=r.releaseRound(0);close(gun.origin.x+gun.dir.x*(t.z-gun.origin.z)/gun.dir.z,t.x);
  r.releaseRound(2);const p=r.projectiles.find(p=>p.slot===2);
  r.updateLock({...idleInput(),lock:true,lookX:1.1},dt);tick(24);
  assert.equal(r.target,null);assert.equal(p.target,t.id);
  t.x=65;r.flyShots(w.ignition+.08);
  assert.ok(p.vx>1&&Math.abs(Math.hypot(p.vx,p.vy,p.vz)-w.velocity)<1e-8);
  t.x=1300;while(p.target)r.flyShots(dt);
  assert.ok(r.projectiles.includes(p));const velocity=[p.vx,p.vy,p.vz];
  r.flyShots(p.life-.001);assert.ok(r.projectiles.includes(p));assert.deepEqual([p.vx,p.vy,p.vz],velocity);
  r.flyShots(.002);assert.ok(!r.projectiles.includes(p));
});

test('the fitted missile turn rates produce distinct headings, and a killed target leaves a coasting rocket',()=>{
  for(const id of ['api-4','api-6','api-8']){
    const {r,t}=trial(1,false,{rs:id}),w=r.frame.weapons[2];
    const p=r.shot('player',center(r.actor),{x:0,y:0,z:-1},w.velocity,w.damage,w.impact,w.range,w.action,t.id,2,0,w);
    // MISSILE-2: a vertical launcher (API-6, API-8) climbs and turns over first; the homing starts from the handover.
    for(let k=0;k<120&&p.vls;k++)r.flyShots(dt);
    const initial=[p.vx,p.vy,p.vz];
    t.x=1000;p.age=Math.max(p.age,w.ignition);r.flyShots(.1);
    const heading=Math.acos((p.vx*initial[0]+p.vy*initial[1]+p.vz*initial[2])/w.velocity**2)*180/Math.PI;
    assert.ok(Math.abs(heading-w.turnRate*.1)<.01,[id,heading]);
    const v=[p.vx,p.vy,p.vz];t.hp=0;r.flyShots(dt);
    assert.equal(p.target,null);assert.deepEqual([p.vx,p.vy,p.vz],v);
    r.flyShots(p.life);assert.ok(!r.projectiles.includes(p));
  }
});

test('API-8 clears the old selection on switch while launched seekers keep their assignments',()=>{
  const {r,t,tick}=trial(1,false,{rs:'api-8'}),w=r.frame.weapons[2];
  r.spawnFlight({id:'formation',units:Array.from({length:7},(_,i)=>({id:'wing-'+i,type:'spam',x:17+i*15,z:-96,altitude:t.y}))});
  const drainSalvo=()=>{for(let i=0;i<60;i++){r.time+=dt;r.advanceMissileSalvos();}};
  tick(100);r.releaseRound(2);drainSalvo();
  assert.equal(r.projectiles.length,8);assert.ok(r.projectiles.some(p=>p.target!==t.id));
  const first=r.projectiles.slice(),b=r.units[1];
  r.updateLock({...idleInput(),lookX:Math.atan2(b.x,96)},dt);
  assert.equal(r.target,b);assert.ok(!r.canGuide(w));
  tick(100);advanceMount(w,r.mounts[2],w.cycle);r.releaseRound(2);drainSalvo();
  const second=r.projectiles.slice(8);
  assert.equal(second.length,8);assert.equal(second[0].target,b.id);assert.equal(first[0].target,t.id);
  t.hp=0;
  for(let i=0;i<16;i++)r.flyShots(dt);
  assert.equal(first[0].target,null);
  assert.equal(second[0].target,b.id);assert.equal(second[0].guidance.rate,w.turnRate*Math.PI/180);
});

test('hard mode waits after destruction and cover, reacquires on manual look, and changes only on toggle',()=>{
  const {r,t}=trial();
  const tick=(i=idleInput())=>r.updateLock(i,dt);
  t.x=57;
  tick({...idleInput(),lock:true});assert.ok(r.hard);assert.equal(r.target,null);
  tick({...idleInput(),lookX:.31});assert.equal(r.target,t);assert.ok(r.fireControl.engaged);
  r.spawnFlight({id:'replacement',units:[{id:'near',type:'spam',x:-9,z:14,altitude:t.y},
    {id:'far',type:'spam',x:-58,z:-96,altitude:t.y}]});
  const oldHeading=r.view.yaw;
  t.hp=0;tick();assert.equal(r.target,null);assert.equal(r.fireControl.phase,'lost');close(r.view.yaw,oldHeading);
  for(let n=0;n<65;n++)tick();
  assert.ok(r.hard);assert.equal(r.target,null);close(r.view.yaw,oldHeading);
  tick({...idleInput(),lookX:-1});assert.equal(r.target.id,'far');
  const tracked=r.target,heading=r.view.yaw;
  r.visible=(_a,b)=>b!==tracked;
  for(let n=0;n<49;n++)tick();
  assert.equal(r.target,tracked);assert.ok(r.fireControl.engaged);close(r.view.yaw,heading);
  tick();assert.equal(r.target,null);assert.ok(r.hard);close(r.view.yaw,heading);
  for(const u of r.units)u.hp=0;
  tick({...idleInput(),lookX:.13});assert.ok(r.hard);close(r.view.yaw,heading+.13);
  assert.deepEqual(r.events.filter(e=>e.type==='lock').map(e=>e.hard),[true]);
  tick({...idleInput(),lock:true});assert.equal(r.target,null);assert.ok(!r.hard);
});
