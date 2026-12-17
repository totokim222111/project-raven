import test from 'node:test';
import {bossBalance} from '../dist/src/raven/boss-combat.mjs';
import assert from 'node:assert/strict';
import edition from '../dist/src/raven/edition.mjs';
import {arenaStage} from '../dist/src/raven/stage02.mjs';
import {contracts,arenaD} from '../dist/src/raven/script.mjs';
import {freshProfile,loadProfile,saveKey,settle,upgrade,arenaAvailable,bProgress,purchase,equip} from '../dist/src/raven/profile.mjs';
import {secondShop,catalog,frameStats} from '../dist/src/raven/parts.mjs';
import {ContractSortie,outfit,salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {center,bearing,wrap,horizontal} from '../dist/src/engine/space.mjs';
import {bossWarning} from '../dist/src/ui/boss-hud.mjs';
import {XRControls} from '../dist/src/engine/xr-input.mjs';
import {flightPilot} from '../engine/tools/flight-pilot.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';
import {returnFlight,returnInput} from './stage01-fixture.mjs';
import {retryAfterLoss} from './checkpoint-retry.mjs';
import {readFileSync} from 'node:fs';
// ACTION-3c. Arena duels are flown with the counter assembly the 5-seed cohort uses for that rank.
const counterKits=JSON.parse(readFileSync(new URL('../tools/counter-loadouts.json',import.meta.url),'utf8')).arena;
const counterProfile=rank=>{const p=freshProfile();Object.assign(p.assembly,counterKits[rank]);return p;};
const [one,two]=edition.stages;
const launch=(s=two,record=null,p=freshProfile())=>new ContractSortie(s,outfit(p),record);
const tick=(r,n=1)=>{for(let j=0;j<n;j++)r.step(idleInput(),1/60);};
const get=(r,id)=>r.units.find(u=>u.id===id);
const kill=(r,id)=>r.hit(get(r,id),1e7,0,'player',center(get(r,id)),1,'beam');
function arrive(r,site){Object.assign(r.actor,{x:site.x,y:site.height,z:site.z});tick(r,2);}
function route(optional=false){
  const r=launch(),[a,b,c,d]=two.waves;
  for(const w of [a,b]){
    arrive(r,w.site);for(const id of w.targets)kill(r,id);
    if(w===b&&optional)for(const u of w.units.filter(u=>u.type==='server')){
      assert.equal(r.ledger.servers,0);kill(r,u.id);
    }
  }
  arrive(r,c.site);
  if(optional){
    const pad=two.services[0];arrive(r,pad);
    const guards=r.units.filter(u=>u.waveId==='siege');assert.equal(guards.length,5);
    r.actor.repair=1;r.mounts[0].remaining=10;
    for(const u of guards)kill(r,u.id);
    tick(r,58);assert.equal(r.actor.repair,2);assert.equal(r.mounts[0].remaining,10+Math.ceil(r.frame.weapons[0].capacity/2));
  }
  arrive(r,d.site);return r;
}
function store(seed){
  const m=new Map([[saveKey,JSON.stringify(seed)]]);
  return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
}
const first=(p)=>settle(p,launch(one).ledger);
const cleared=()=>{const p=freshProfile();first(p);settle(p,launch().ledger);return p;};
test('master registry has 30 contracts, five acts and independent briefing and launch gates',()=>{
  assert.equal(contracts.length,30);assert.equal(contracts[28].baseCR,2000000);assert.equal(contracts[29].maxCR,0);
  assert.deepEqual(contracts.map(c=>c.act),Array.from({length:30},(_,i)=>1+Math.floor(i/6)));
  assert.deepEqual(edition.stages.map(s=>s.episode),[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]);
  const app=edition.open(store(cleared()));assert.equal(app.contractState(contracts[2]),'출격 가능');
  assert.equal(app.available(3),true);assert.equal(app.contractState(contracts[3]),'미개방');
});
test('v1 and prior v2 migrate once with history, paint, credits and canonical extension fields',()=>{
  const p=cleared();p.paint.light='#32cbd2';
  for(const version of [1,2]){
    const saved={...p,version,b:version===1?10:49,clears:1};delete saved.arenaCleared;delete saved.clearedStages;
    if(version===1){delete saved.contracts;delete saved.unlocks;}
    const db=store(saved);edition.open(db);const q=loadProfile(db);
    assert.equal(q.version,6);assert.equal(q.b,10);assert.deepEqual(q.clearedStages,version===1?[1]:[1,2]);
    assert.deepEqual(q.history,p.history);assert.deepEqual(q.paint,p.paint);assert.equal(q.credits,p.credits);
    assert.equal(q.loopCount,1);assert.deepEqual(q.arenaExCleared,[]);assert.equal(q.overclockSlots.dualFamiliar,false);
    assert.deepEqual(q.passives,{littleStarsResonance:false,fableBlessing:false});
  }
});
test('contracts fire immediately and the duel fires after the introduction; only the graveyard has license-card objectives',()=>{
  for(const stage of [one,two,arenaStage(arenaD[0])]){
    const r=launch(stage),i=idleInput();i.fire[0]=true;
    if(stage.arenaRank){tick(r,180,i);assert.equal(r.shots[0],0);}
    r.step(i,1/60);assert.equal(r.shots[0],1);
    assert.equal(r.callsign,stage===one?'UNREGISTERED':'RAVEN-00');
    assert.equal(Boolean(r.stage.waves[0].card),stage===one);
  }
});
test('four zones, optional servers and workshop with one claimed supply and capped ledger',()=>{
  const r=route(true);assert.deepEqual([...r.waves],['cranes','maze','junction','sisters']);
  assert.deepEqual([...r.claimedServices],['workshop']);assert.equal(r.ledger.servers,20000);assert.equal(r.ledger.workshop,15000);
  assert.equal(r.ledger.gross,235000);assert.equal(r.ledger.bounty,35000);
  assert.equal(route().ledger.bonus,0);
  const ids=r.events.map(e=>e.key);for(const key of ['03','04','05'])assert.equal(ids.filter(id=>id==='s02-t'+key).length,1);
});
test('dock checkpoint survives restart with rescued workshop and no duplicate resupply',()=>{
  const r=route(true),saved=checkpointRecord(r);
  assert.equal(saved.anchor.id,'dock-entry');assert.throws(()=>launch(one,saved),/checkpoint/);
  const next=launch(two,saved);tick(next,3);assert.equal(next.ledger.bonus,35000);
  assert.deepEqual([...next.claimedServices],['workshop']);
});
test('simultaneous drop, unrestricted damage and cumulative +15% rage in any kill order',()=>{
  const r=route();assert.deepEqual(r.events.filter(e=>e.type==='radio'&&['s02-t06','s02-t07','s02-t08'].includes(e.key)).map(e=>e.key),['s02-t06','s02-t07','s02-t08']);
  const k=get(r,'koala'),speed=k.spec.speed,hp=k.hp;r.hit(k,1000,0,'player',center(k));assert.equal(k.hp,hp-1000);
  kill(r,'vicuna');assert.equal(k.spec.speed,speed*1.15);kill(r,'alpaca');assert.equal(k.spec.speed,speed*1.30);
  kill(r,'koala');tick(r);assert.ok(r.combatComplete);returnFlight(r);
});
test('three forks per 20 seconds, six concurrent and no further summons after body is destroyed',()=>{
  const r=route(),count=()=>r.units.filter(u=>u.type==='fork'&&u.hp>0).length;
  assert.equal(count(),0);for(const expected of [3,6,6]){r.time=r.nextFork;two.mission.update(r);assert.equal(count(),expected);}
  assert.ok(r.units.filter(u=>u.type==='fork').every(u=>u.spec.model===get(r,'koala').spec.model&&u.bounty===500));
  kill(r,'koala');kill(r,'fork-1');r.time+=60;two.mission.update(r);assert.equal(count(),5);
});
test('scan input marks only real koala inside fitted range, respecting cooldown',()=>{
  const r=route(),k=get(r,'koala');r.time=r.nextFork;two.mission.update(r);
  Object.assign(r.actor,{x:k.x,y:k.y,z:k.z+400});two.mission.input(r,{scan:true});assert.ok(!k.identified);
  r.actor.z-=55;two.mission.input(r,{scan:true});assert.ok(!k.identified);r.time=r.scanReady;two.mission.input(r,{scan:true});
  assert.equal(two.mission.marker(k),0xff413e);assert.equal(two.mission.marker(get(r,'fork-1')),null);
  assert.equal(r.scanReady-r.time,4.5);assert.match(r.scanLabel.text,/본체/);
  const p=cleared();p.credits=1e6;assert.ok(purchase(p,'ecm-01')&&equip(p,'head','ecm-01'));
  const a=launch(arenaStage(arenaD[0]),null,p);tick(a);const body=get(a,'koala');Object.assign(a.actor,{x:body.x,y:body.y,z:body.z+510});
  a.stage.mission.input(a,{scan:true});assert.ok(body.identified);assert.equal(a.scanReady,a.time+2.6);
});
test('Koala prompts only between the first fork deployment and the first scan',()=>{
  const r=route();assert.equal(r.interaction,null);
  r.time=r.nextFork;two.mission.update(r);
  assert.equal(r.interaction?.action,'scan');
  two.mission.input(r,{scan:true});assert.equal(r.interaction,null);
  r.time=r.nextFork;two.mission.update(r);assert.equal(r.interaction,null);
});
test('sniper telegraphs and fires two 180 damage projectiles',()=>{
  const r=route(),v=get(r,'vicuna');
  two.mission.pilot(r,v,0);
  assert.ok(!r.events.some(e=>e.key==='s02-t11'));
  while(r.comms.busy)r.comms.advance(1/60);
  Object.assign(r.actor,{x:v.x,y:v.y+1,z:v.z+50});v.cool=0;v.aim=null;
  two.mission.pilot(r,v,1/60);assert.match(bossWarning(r),/2연장 정밀 라이플/);
  for(let i=0;i<94;i++)two.mission.pilot(r,v,1/60);
  assert.equal(r.projectiles.filter(p=>p.ownerId==='vicuna'&&p.damage===180).length,2);
  assert.ok(r.events.some(e=>e.key==='s02-t11'));
});
test('arena clears in sequence pay first victories only with shared sortie receipts and rewards',()=>{
  const p=cleared();assert.equal(p.b,10);const start=p.credits;
  for(const e of arenaD){
    assert.ok(arenaAvailable(p,e.rank));assert.ok(!arenaAvailable(p,e.rank-1));
    const r=launch(arenaStage(e)).ledger;
    assert.ok(settle(p,r));assert.equal(settle(p,r),false);assert.equal(settle(p,{...r,arenaRank:null,contractId:2}),false);
    const before=p.credits;assert.ok(settle(p,{...r,id:r.id+'-retry'}));assert.equal(p.credits,before);
  }
  assert.deepEqual(p.arenaCleared,[18,17,16]);assert.equal(p.credits-start,90000);assert.equal(bProgress(p).label,'49 / 100 B');
  assert.ok(['archive18','archive16','boostKick','dRankBadge'].every(k=>p.unlocks[k]));
  p.b=80;assert.equal(upgrade(p,'atk'),false);p.b=100;assert.ok(upgrade(p,'atk'));assert.equal(p.b,0);
});
test('tier two registration, reverse joints, stats and model aliases',()=>{
  const p=freshProfile();first(p);p.credits=2e6;assert.equal(secondShop.length,10);
  for(const s of secondShop)assert.equal(purchase(p,s.id),false);
  settle(p,launch().ledger);for(const s of secondShop){assert.ok(purchase(p,s.id));assert.ok(equip(p,s.allowed[0],s.id));}
  const fitted=frameStats(p.assembly);assert.deepEqual([fitted.ap,fitted.assaultSpeed,fitted.en,fitted.efficiency,fitted.rechargeDelay,fitted.tracking,fitted.missileLock],[12220,43.4,2600,3400,.9,84,.85]);
  assert.equal(secondShop.filter(s=>s.modelStatus==='placeholder').length,5);
  assert.ok(secondShop.filter(s=>s.model).every(s=>catalog[s.model].model===s.model&&s.modelStatus==='placeholder'));
});
test('keyboard and controller can enter arena briefing, locked ranks cannot launch',()=>{
  const selected=[],app=edition.open(store(cleared()),false,i=>selected.push(i));
  const env={reduced:()=>true,busy:()=>false,cue(){},draw(){}};
  const nav=key=>app.hangar.submit({key},env);
  nav('down');nav('down');nav('confirm');
  assert.equal(app.hangar.card().screen,'arena');
  nav('down');nav('confirm');assert.equal(selected.length,0);
  nav('up');nav('confirm');assert.equal(selected[0].arenaRank,18);
});
function pilotClear(r,relaunch=null,retries=[]){
  const pilot={side:r.stage?.arenaRank===17?-1:1},seen=new Set();
  let seekerInterrupts=0;
  for(let n=0;n<72000&&(r.status==='active'||r.status==='lost'&&relaunch);n++){
    if(r.status==='lost'){
      const next=retryAfterLoss(r,relaunch,retries,pilot);
      if(!next)break;
      r=next;
    }
    if(r.combatComplete){r.step(returnInput(),1/60);continue;}
    const i=flightPilot(r,'fast',pilot);
    i.repair=r.actor.repair>0&&r.actor.hp<r.actor.maxHp*.45;
    const dock={...idleInput(),interactHeld:false};
    if(dockForSupply(r,dock,pilot)){r.step(dock,1/60);continue;}
    // WEAPON-CLASS: the salvo charge takes the locks, so the pilot no longer waits for the FCS missile lock.
    if(!r.fireControl.engaged&&r.fireControl.phase!=='ready')i.fire[0]=false;
    if(!r.waypoint){
      const targets=r.units.filter(u=>u.hp>0&&r.sector?.targets.includes(u.id)).sort((a,b)=>Number(r.visible(r.actor,b))-Number(r.visible(r.actor,a))||horizontal(a,r.actor)-horizontal(b,r.actor));
      const t=targets[0];i.scan=true;
      if(t&&(r.target!==t||!r.fireControl.engaged)){
        i.lock=r.target===t?!r.hard:r.hard;
        i.lookX=Math.max(-.08,Math.min(.08,wrap(bearing(r.actor,t)-r.view.yaw)));
        i.lookY=Math.max(-.05,Math.min(.05,Math.atan2(center(t).y-center(r.actor).y,horizontal(r.actor,t))-r.view.pitch));
        i.z=.8;i.x=.12;
      }
      if(t&&r.mounts[0].remaining===0&&r.mounts[1].remaining===null){
        const d=horizontal(r.actor,t),error=wrap(bearing(r.actor,t)-r.view.yaw);
        const reach=r.frame.weapons[1].engageRange??r.frame.weapons[1].range;
        i.x=Math.sin(error);i.z=d<reach*.62?0:Math.cos(error);i.fire[1]=d<reach;
      }
    }
    evadeBossFire(r,i,pilot);
    const wasFollowing=r.fireControl.engaged&&r.target;
    r.step(salvoTrigger(r,i),1/60);seen.add(r.sector?.id);r.drain();
    if(wasFollowing?.hp>0&&r.target===wasFollowing&&r.fireControl.engaged&&r.lockBlockedUntil>r.time&&r.fireControl.progress===0)seekerInterrupts++;
  }
  assert.equal(r.status,'won',JSON.stringify({time:r.time,hp:r.actor.hp,at:center(r.actor),wave:r.sector?.id,remaining:r.units.filter(u=>u.hp>0).map(u=>[u.id,u.hp]),shots:r.shots}));
  if([17,16].includes(r.stage.arenaRank))assert.ok(seekerInterrupts>0,'rank '+r.stage.arenaRank+' interrupted the seeker during hard tracking');
  seen.run=r;seen.retries=retries;
  return seen;
}
test('flight inputs alone clear all four dock sectors without relocation or forced damage',()=>{
  const seen=pilotClear(launch(),record=>launch(two,record)),r=seen.run;
  // FLOW-FIX: after the boss supply, each sister down leaves a later checkpoint (dock-sisters-down-n).
  const sisterAnchors=['dock-sisters-supply','dock-sisters-down-1','dock-sisters-down-2'];
  assert.ok(two.waves.every(w=>seen.has(w.id)));assert.ok(sisterAnchors.includes(r.checkpointId),r.checkpointId);
  assert.ok(seen.retries.every(retry=>sisterAnchors.includes(retry.checkpoint)),JSON.stringify(seen.retries));
});
test('flight inputs alone win rank 18 with four simultaneous replicas',()=>{
  // ACTION-3d: arena duels now use the campaign's quick entry, so the proof flies D-18's counter assembly (FL-02 + RJ-01).
  const duel=arenaStage(arenaD[0]),p=counterProfile(18);
  const seen=pilotClear(launch(duel,null,p),()=>launch(duel,null,p)),r=seen.run;
  assert.equal(r.ledger.net,25000);assert.ok(r.units.filter(u=>u.type==='fork').length>=4);
});


test('XR Y repairs once on press and X scans at the same instant with the hold still available',()=>{
  const hand=handedness=>({handedness,profiles:['generic','oculus-touch-v3'],
    gamepad:{mapping:'xr-standard',axes:[0,0,0,0],buttons:Array.from({length:8},()=>({pressed:false}))}});
  const left=hand('left'),right=hand('right'),xr=new XRControls(),session={inputSources:[left,right]};
  const read=(t,active=true,scanner=true)=>xr.poll(session,active,false,t,scanner);
  const r=launch();r.actor.hp-=200;
  const [x,y]=left.gamepad.buttons.slice(4);
  read(0);
  y.pressed=true;
  const repair=read(20);
  assert.deepEqual(repair.actions,[['repair',1]]);
  r.step(Object.assign(idleInput(),Object.fromEntries(repair.actions)),1/60);
  assert.equal(r.actor.repair,2);
  assert.deepEqual(read(700).actions,[]);assert.deepEqual(read(710).menu,[]);
  y.pressed=false;read(720);
  x.pressed=true;
  const scan=read(730);
  assert.deepEqual(scan.actions,[['scan',1]]);
  assert.equal(scan.interactHeld,true);
  r.step({...idleInput(),xrInput:true,scan:1,interactHeld:true},1/60);
  assert.ok(r.scanReady>r.time);
  assert.deepEqual(read(1100).actions,[]);assert.equal(read(1100).interactHeld,true);
  x.pressed=false;read(1120);
  x.pressed=true;
  const noScanner=read(1130,true,false);
  assert.deepEqual(noScanner.actions,[]);assert.equal(noScanner.interactHeld,false);
  assert.equal(r.actor.repair,2);
  left.gamepad.buttons[7].pressed=true;assert.deepEqual(read(1140).menu,['pause']);
  read(1150,false);x.pressed=false;read(1160,false);
  x.pressed=true;assert.deepEqual(read(1170,false).menu,['prev']);
  y.pressed=true;assert.deepEqual(read(1180,false).menu,['next']);
  assert.deepEqual(read(1190).actions,[]);
  right.gamepad.buttons[5].pressed=true;
  assert.deepEqual(read(1200).actions,[['qb',1]]);
  assert.equal(r.actor.glide,true);
});

test('X keeps hold-to-interact on scannerless sorties only when an interaction is available',()=>{
  const xr=new XRControls(),left={handedness:'left',gamepad:{axes:[0,0,0,0],
    buttons:Array.from({length:8},()=>({pressed:false}))}};
  const session={inputSources:[left]};
  const read=(now,interaction)=>xr.poll(session,true,false,now,false,interaction);
  read(0,false);
  left.gamepad.buttons[4].pressed=true;
  const noScanner=read(15,false);
  assert.deepEqual(noScanner.actions,[]);
  assert.equal(noScanner.interactHeld,false);
  const atSupply=read(30,true);
  assert.deepEqual(atSupply.actions,[]);
  assert.equal(atSupply.interactHeld,true);
  left.gamepad.buttons[4].pressed=false;
  assert.equal(read(50,true).interactHeld,false);
});

test('PCVR SteamVR controllers with synthetic XRHand, analog trigger/grip, primary axes fallback, and select/squeeze events work while bare hands stay excluded',()=>{
  const listeners=new Map();
  const makeCtrl=handedness=>({
    handedness,profiles:['oculus-touch-v3'],hand:{get:()=>null},
    gamepad:{mapping:'xr-standard',axes:[0,0,0,0],buttons:Array.from({length:8},()=>({pressed:false,value:0}))}
  });
  const left=makeCtrl('left'),right=makeCtrl('right');
  const bareHand={handedness:'right',profiles:['generic-hand-select'],hand:{get:()=>null},gamepad:{mapping:'',axes:[],buttons:[{pressed:true,value:1}]}};
  const session={
    visibilityState:'visible',
    inputSources:[left,right],
    addEventListener(type,fn){listeners.set(type,fn);},
    removeEventListener(type,fn){if(listeners.get(type)===fn)listeners.delete(type);}
  };
  const xr=new XRControls();
  xr.poll(session,true,false,0,false,false);
  // Stick on axes[0..1] fallback when axes[2..3] are 0, plus analog trigger/grip value>=0.55
  left.gamepad.axes[0]=0.8;left.gamepad.axes[1]=-0.9;
  right.gamepad.buttons[0].value=0.7; // analog trigger without pressed=true
  left.gamepad.buttons[1].value=0.8;  // analog grip without pressed=true
  const active=xr.poll(session,true,false,20,false,false);
  assert.ok(active.x>0.5&&active.z>0.5,'SteamVR controller with synthetic source.hand still reads stick input');
  assert.equal(active.fire[0],true,'analog right trigger value>=0.55 fires slot 0');
  assert.equal(active.fire[3],true,'analog left grip value>=0.55 fires slot 3');
  // Native WebXR selectstart / squeezestart fallback works even when gamepad button values stay 0
  right.gamepad.buttons[0].value=0;left.gamepad.buttons[1].value=0;
  xr.poll(session,true,false,40,false,false);
  listeners.get('selectstart')({inputSource:right});
  listeners.get('squeezestart')({inputSource:left});
  const nativeFire=xr.poll(session,true,false,60,false,false);
  assert.equal(nativeFire.fire[0],true,'selectstart fallback fires right trigger');
  assert.equal(nativeFire.fire[3],true,'squeezestart fallback fires left grip');
  listeners.get('selectend')({inputSource:right});
  listeners.get('squeezeend')({inputSource:left});
  // Bare hand tracking source (0 axes, 1 pinch button) is NOT treated as a gamepad controller
  session.inputSources=[bareHand];
  const bare=xr.poll(session,true,false,80,false,false);
  assert.deepEqual(bare.fire,[false,false,false,false]);
});

test('WatchFleet is reused on same-tier retry and disposed on tier switch so no ghost boss mesh lingers in scene',async()=>{
  const prevDoc=globalThis.document;
  if(!globalThis.document)globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){}}),createElement:()=>({getContext:()=>({fillRect(){},fillStyle:''})})};
  const T=await import('three');
  const {FlightTraffic}=await import('../dist/src/render/flight-traffic.mjs');
  const {WatchFleet}=await import('../dist/src/render/watch.mjs');
  const origPrepare=WatchFleet.prepare;
  let created=0,disposed=0;
  WatchFleet.prepare=async(parent,types,hi)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
    mesh.name='watch-foundry';mesh.count=1;mesh.visible=true;
    parent.add(mesh);created++;
    return {
      hi,warm:[mesh],
      supports:()=>true,
      begin(){mesh.count=0;},
      end(){mesh.visible=mesh.count>0;},
      dispose(){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();disposed++;}
    };
  };
  try{
    const scene=new T.Scene(),traffic=new FlightTraffic(scene);
    const stage={ravenLook:true,sounding:true,enemies:{breakwater:{model:'bulwark'}}};
    traffic.setStageLook(stage);
    await traffic.preparePilots(stage,null,true,null);
    assert.equal(created,1);assert.equal(scene.children.length,1);
    // Simulate active boss visible before game over
    scene.children[0].count=1;scene.children[0].visible=true;
    // Retry on same stage/tier: reuses WatchFleet and clears count/visibility (no ghost mesh!)
    await traffic.preparePilots(stage,null,true,null);
    assert.equal(created,1);assert.equal(scene.children.length,1);
    assert.equal(scene.children[0].visible,false);
    // Retry with different hi tier (e.g. Desktop -> VR): disposes old fleet cleanly before attaching new one
    await traffic.preparePilots(stage,null,false,null);
    assert.equal(created,2);assert.equal(disposed,1);assert.equal(scene.children.length,1);
  }finally{WatchFleet.prepare=origPrepare;if(prevDoc===undefined)delete globalThis.document;else globalThis.document=prevDoc;}
});

test('TK-04 uses three paid rounds per tap and API-8 launches all eight seekers and spreads assignments across acquired contacts',()=>{
  const p=cleared();p.credits=500000;
  for(const [id,slot] of [['tk-04','ra'],['api-8','rs']])assert.ok(purchase(p,id)&&equip(p,slot,id));
  const r=launch(two,null,p),i=idleInput();i.fire[0]=true;r.step(i,1/60);tick(r,22);
  assert.equal(r.shots[0],3);assert.equal(r.mounts[0].loaded,27);assert.equal(r.stats.ammunition,96);
  r.spawnFlight({id:'targets',units:Array.from({length:8},(_,n)=>({id:'lock-'+n,type:'spam',x:(n-4)*6,z:1950,altitude:8}))});
  r.centerHardTarget(get(r,'lock-0'));
  for(let n=0;n<130;n++)r.updateLock(idleInput(),1/60);
  assert.ok(r.canGuide(r.frame.weapons[2]));assert.ok(r.releaseRound(2));
  assert.equal(r.projectiles.filter(p=>p.slot===2).length,1);
  for(let n=0;n<42;n++){r.time+=1/60;r.advanceMissileSalvos();}
  const missiles=r.projectiles.filter(p=>p.slot===2);assert.equal(missiles.length,8);
  assert.equal(missiles[0].target,r.targetId);assert.equal(new Set(missiles.map(p=>p.target)).size,8);
});
test('plasma stays on impact, pile bunker charges on release, and pulse interference breaks a live shield',()=>{
  const p=cleared();p.credits=500000;
  for(const [id,slot] of [['pl-01','ra'],['jb-03','la']])assert.ok(purchase(p,id)&&equip(p,slot,id));
  const r=launch(two,null,p);
  r.view.pitch=-.35;const hold=idleInput();hold.fire[0]=true;
  for(let n=0;n<56;n++)r.step(hold,1/60);
  assert.equal(r.shots[0],0);tick(r,70);
  assert.equal(r.shots[0],1);assert.equal(r.frame.weapons[0].damage,890);
  assert.equal(r.plasmaFields.length,1);tick(r,200);assert.equal(r.plasmaFields.length,0);
  hold.fire=[false,true,false,false];for(let n=0;n<55;n++)r.step(hold,1/60);
  tick(r);assert.equal(r.frame.weapons[1].damage,3400);assert.equal(r.swings[1].action,'smash');
  assert.ok(purchase(p,'gs-01')&&equip(p,'ra','gs-01'));
  const g=launch(two,null,p);g.spawnFlight({id:'shield',units:[{id:'shield',type:'llama',x:0,z:1970}]});
  const foe=get(g,'shield');foe.shieldUntil=20;g.hit(foe,64,24,'player',center(foe),1,'rapid',center(g.actor),{slot:0});
  assert.equal(foe.shieldUntil,0);assert.equal(foe.impact,544);
});

test('all combat spawns and optional servers have space outside opaque scenery',()=>{
  for(const w of two.waves)for(const u of w.units){
    const spec=two.enemies[u.type],y=(u.altitude??0)+(spec.center??2.05);
    const blocked=two.blocks.find(b=>b.h>y&&(b.bottom??0)<y&&Math.abs(b.x-u.x)<b.w/2+1&&Math.abs(b.z-u.z)<b.d/2+1);
    assert.ok(!blocked,u.id+' overlaps '+blocked?.id);
  }
});

test('the two later arena simulations use the ranked hulls and also yield to flight inputs',()=>{
  for(const entry of arenaD.slice(1)){
    const p=counterProfile(entry.rank);
    const duel=arenaStage(entry),r=launch(duel,null,p);tick(r,2);const boss=get(r,entry.id);
    const ap=Math.round(entry.ap*bossBalance.arena[entry.rank][1]*bossBalance.length);
    assert.deepEqual([boss.maxHp,boss.stability],[ap,entry.acs]);
    const won=pilotClear(r,()=>launch(duel,null,p)).run;
    assert.equal(won.ledger.net,entry.credits);
  }
});
