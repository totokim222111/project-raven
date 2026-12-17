import test from 'node:test';
import assert from 'node:assert/strict';
import edition from '../dist/src/raven/edition.mjs';
import {relayArena} from '../dist/src/raven/stage03.mjs';
import {archiveList,benchChange} from '../dist/src/raven/bench.mjs';
import {freshProfile,loadProfile,saveKey,settle,arenaAvailable,purchase,equip,relayReport} from '../dist/src/raven/profile.mjs';
import {contracts,arenaRoster} from '../dist/src/raven/script.mjs';
import {catalog,thirdShop} from '../dist/src/raven/parts.mjs';
import {ContractSortie,outfit,salvoTrigger} from '../dist/src/raven/sortie.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {checkpointRecord} from '../dist/src/engine/checkpoints.mjs';
import {bearing,center,clamp,distance,horizontal,terrainHeight,wrap} from '../dist/src/engine/space.mjs';
import {returnFlight,returnInput} from './stage01-fixture.mjs';
import {retryAfterLoss} from './checkpoint-retry.mjs';
import {climbOver} from '../engine/tools/obstacle-hop.mjs';
import {dockForSupply,evadeBossFire} from './combat-pilot.mjs';

const [,,stage]=edition.stages;
const c13=arenaRoster.find(e=>e.rank===13),c12=arenaRoster.find(e=>e.rank===12);
const dt=1/60;
const boot=(s=stage,p=freshProfile(),record=null)=>new ContractSortie(s,outfit(p),record);
const tick=(r,n=1,i=idleInput())=>{for(let k=0;k<n;k++)r.step(i,dt);};
const at=(r,p)=>Object.assign(r.actor,{x:p.x,y:p.height,z:p.z,vx:0,vy:0,vz:0,grounded:true});
const get=(r,id)=>r.units.find(u=>u.id===id);
const hit=(r,u,damage=100000,impact=0)=>{
  const rear={x:u.x-Math.sin(u.yaw)*15,y:u.y+u.center,z:u.z+Math.cos(u.yaw)*15};
  r.hit(u,damage,impact,'player',center(u),1,'beam',rear);
};
function reach(r,w){at(r,w.site);tick(r,3);assert.ok(r.waves.has(w.id),w.id);}
function route(end=3){
  const r=boot(),[bridge,wall,muse,sonnet]=stage.waves;
  reach(r,bridge);reach(r,wall);
  if(end>=2)reach(r,muse);
  if(end===3){hit(r,get(r,'muse'));reach(r,sonnet);}
  return r;
}
function saved(cleared=3){
  const p=freshProfile();
  for(let n=1;n<=cleared;n++)assert.ok(settle(p,{id:'contract-'+n,contractId:n,net:120000,score:80,time:465,grade:'A'}));
  return p;
}
const entry=rank=>({id:'first-'+rank,arenaRank:rank});
const db=p=>({getItem:k=>k===saveKey?JSON.stringify(p):null,setItem:()=>{}});
function install(p,id,slot){assert.ok(purchase(p,id)&&equip(p,slot,id),id);}

test('relay tower has four gated elevations, two restart anchors and an EN-only spire fall',()=>{
  const r=boot(),[bridge,wall,muse,sonnet]=stage.waves;
  assert.deepEqual(stage.disks.map(d=>[d.height,d.radius]),[[160,100],[220,90]]);
  assert.ok(stage.venues.every(v=>Array.isArray(v.blocks)));
  assert.deepEqual(stage.checkpoints.filter(d=>d.beforeWave).map(d=>d.height),[160,220]);
  at(r,sonnet.site);tick(r,3);assert.equal(r.waves.size,0);
  reach(r,bridge);reach(r,wall);
  assert.deepEqual(bridge.units.reduce((t,u)=>(t[u.type]=(t[u.type]??0)+1,t),{}),{dm:6,soup:8});
  assert.deepEqual(wall.units.reduce((t,u)=>(t[u.type]=(t[u.type]??0)+1,t),{}),{antenna:3,dm:6,soup:12,wall:1});
  reach(r,muse);
  const resumed=boot(stage,freshProfile(),checkpointRecord(r));tick(resumed,3);
  assert.equal(resumed.actor.y,160);assert.ok(get(resumed,'muse'));assert.equal(resumed.checkpointId,'relay-checkpoint');
  hit(r,get(r,'muse'));assert.ok(!r.stage.blocks.some(box=>box.id==='relay-core'));reach(r,sonnet);
  const upper=boot(stage,freshProfile(),checkpointRecord(r));tick(upper,3);
  assert.equal(upper.actor.y,220);assert.ok(get(upper,'sonnet'));assert.equal(upper.checkpointId,'spire-checkpoint');
  at(upper,{x:94,z:0,height:224});upper.actor.vy=-6;
  tick(upper,20);assert.ok(upper.actor.en<upper.actor.maxEn);
  tick(upper,175);assert.equal(upper.actor.y,160);
  assert.equal(upper.events.filter(e=>e.type==='spireFall').length,1);
});

test('three outer lifts produce real vertical travel without consuming EN and accept lateral input',()=>{
  const r=route(1);
  for(const [index,p] of stage.catapults.slice(0,3).entries()){
    at(r,p);r.actor.en=1200;r.actor.delay=4;r.lastLift=null;
    const i=idleInput();i.x=.4;i.fly=true;
    tick(r,18,i);
    assert.equal(r.lift.id,p.id);assert.ok(r.actor.y>=p.height+12);
    assert.ok(r.actor.x>p.x+1);assert.equal(r.actor.en,1200);
    assert.equal(r.events.filter(e=>e.type==='catapult').length,index+1);
  }
});

test('each antenna sends three drones at 15-second intervals and stops on destruction',()=>{
  const r=route(1),count=id=>r.units.filter(u=>u.id.startsWith(id+'/')).length;
  at(r,{x:180,height:0,z:605});
  tick(r,900);assert.equal(count('antenna-1'),3);
  hit(r,get(r,'antenna-1'));assert.equal(r.ledger.antennas,8000);
  tick(r,901);assert.deepEqual([1,2,3].map(n=>count('antenna-'+n)),[3,6,6]);
  for(const n of [2,3])hit(r,get(r,'antenna-'+n));
  tick(r,902);assert.deepEqual([1,2,3].map(n=>count('antenna-'+n)),[3,6,6]);assert.equal(r.ledger.antennas,24000);
});

test('Muse deploys four familiars, freezes them during ACS break and jams secondary lock while controls remain live',()=>{
  const r=route(2),m=get(r,'muse');
  at(r,{x:-62,z:-22,height:160});r.centerHardTarget(m);
  tick(r,3);assert.equal(r.museFamiliars.length,4);
  const before=r.museFamiliars.map(p=>({...p}));hit(r,m,10,1480);
  assert.ok(m.stagger);tick(r,70);assert.deepEqual(r.museFamiliars,before);
  tick(r,65);assert.notDeepEqual(r.museFamiliars,before);
  r.hard=true;r.centerHardTarget(m);r.updateLock(idleInput(),dt);
  hit(r,m,Math.ceil(m.maxHp*.51));
  assert.equal(r.fireControl.phase,'lost');assert.equal(r.targetId,m.id);assert.equal(r.echoes.length,4);
  const x=r.actor.x;tick(r,12,{...idleInput(),x:1});assert.notEqual(r.actor.x,x);assert.equal(r.fireControl.progress,0);
  tick(r,130);assert.equal(r.fireControl.progress,0);
  tick(r,20);assert.ok(r.fireControl.phase!=='lost');
  assert.equal(r.events.filter(e=>e.type==='relayFlash').length,1);
});

test('Sonnet departs with 3,060 AP, including hits that would otherwise destroy the hull',()=>{
  for(const [overkill,bonus] of [[0,25000],[1,0],[10000,0]]){
    const r=route(),s=get(r,'sonnet');
    hit(r,s,s.hp-s.spec.retreatAP+Math.floor(s.maxHp*.10)+overkill);
    assert.equal(s.hp,3060);assert.ok(s.departing);
    hit(r,s,10000);assert.equal(s.hp,3060);
    tick(r,104);assert.ok(r.combatComplete);assert.ok(s.departed);returnFlight(r);
    assert.ok(!r.events.some(e=>e.type==='destroy'&&e.id==='sonnet'));
    assert.equal(r.ledger.nonlethal,bonus);
  }
  const a=boot(relayArena(c12)),s=get(a,'sonnet');
  tick(a,180);
  hit(a,s,s.maxHp-3000);assert.equal(s.hp,3000);assert.ok(!s.departing);
  hit(a,s,3000);tick(a);assert.ok(a.combatComplete);returnFlight(a);assert.equal(s.hp,0);
});

test('Sonnet’s six landfall missiles open the shield and GS-01 disrupts the frontal guard',()=>{
  const p=saved(2);p.credits=3e5;install(p,'gs-01','ra');
  const r=boot(relayArena(c12),p),s=get(r,'sonnet');
  tick(r,180);
  const landing=s.altitude-30;
  at(r,{x:39,z:46,height:landing});Object.assign(s,{x:39,z:-3,y:landing});
  s.yaw=bearing(s,r.actor);s.shieldUntil=r.time+.5;
  r.hit(s,64,24,'player',center(s),1,'rapid',center(r.actor),{slot:0});
  // ACTION-3c: Sonnet takes ACS impact at 1.20 (impact weak), so the GS-01 round adds 24 x 1.20 to 520.
  assert.equal(s.shieldUntil,0);assert.equal(s.impact,548.8);
  s.nextMissiles=r.time+.03;tick(r,4);
  const volley=r.projectiles.filter(p=>p.ownerId==='sonnet'&&p.target==='player');
  assert.equal(volley.length,6);
  assert.ok(volley.every(p=>p.damage===85&&p.weapon.turnRate>0));
  assert.ok(s.y<=landing+1.5&&s.landingUntil>r.time&&s.flight.exposed>.75);
});

test('relay settlement caps gross at 299,000, keeps costs and contributes no B',()=>{
  const r=relayReport({id:'relay-pay',stats:{ap:10000},p:{ap:9000,kits:2},flags:{antennas:3,nonlethal:true},bounty:90000,ammoCost:1000,time:900,kills:41});
  assert.deepEqual([r.base,r.bonus,r.bounty,r.gross,r.ammo,r.repair,r.net],[210000,49000,40000,299000,1000,4500,293500]);
  const p=saved(2);assert.ok(settle(p,r));assert.equal(p.b,10);assert.ok(!settle(p,r));
  const menu=edition.open(db(p));
  assert.equal(menu.contractState(contracts[3]),'출격 가능');assert.equal(menu.available(4),true);
});

test('ranks 13 and 12 award the C payouts once, and v3 reload restores the unlocks and OS state',()=>{
  const p=saved(2);
  assert.ok(!arenaAvailable(p,13));
  for(const rank of [18,17,16])assert.ok(settle(p,entry(rank)));
  assert.equal(p.b,49);
  assert.ok(settle(p,{id:'relay',contractId:3,net:240000,time:720,score:81,grade:'A'}));
  assert.ok(arenaAvailable(saved(),13));
  assert.ok(!arenaAvailable(p,12));assert.ok(!purchase(p,'fm-01'));
  const balance=p.credits;
  assert.ok(settle(p,entry(13)));assert.ok(!settle(p,entry(13)));
  assert.equal(p.b,129);assert.equal(p.credits,balance+45000);
  assert.ok(p.unlocks.archive13&&p.unlocks.familiarPod);assert.ok(arenaAvailable(p,12));
  assert.ok(settle(p,{id:'retry',arenaRank:13}));assert.equal(p.b,129);assert.equal(p.credits,balance+45000);
  assert.ok(settle(p,entry(12)));assert.equal(p.b,219);assert.equal(p.credits,balance+95000);
  assert.ok(benchChange('os',null,'tune','tpsOverclock',p));assert.equal(p.osTuning.tpsOverclock,false);
  const resumed=loadProfile(db(p));
  assert.deepEqual(resumed.arenaCleared,[18,17,16,13,12]);assert.ok(resumed.unlocks.archive12);
  const normal=outfit(resumed).qb.cost;assert.ok(benchChange('os',null,'tune','tpsOverclock',resumed));
  assert.equal(outfit(resumed).qb.cost,normal*.88);
  assert.equal(archiveList(resumed).find(a=>a.id===12).pages[0],'본문 준비 중');
});

test('all tier-3 parts obey sale gates and fitted internals change movement, lock and damage',()=>{
  assert.equal(thirdShop.length,10);
  const p=saved(2);p.credits=2e6;
  const base=outfit(p);assert.ok(!purchase(p,'ln-01'));
  assert.ok(settle(p,{id:'relay',contractId:3,net:0,time:780,grade:'A'}));assert.ok(!purchase(p,'fm-01'));
  for(const [id,slot] of [['qd-01','legs'],['cr-02','core'],['ctx-128k','generator'],['att-l1','fcs'],['lz-02','ra'],['grn-02','rs']])install(p,id,slot);
  const f=outfit(p);
  assert.equal(f.ap,15000);assert.equal(f.en,3200);
  assert.ok(Math.abs(f.flightDrain/base.flightDrain-.45/1.12)<1e-8);
  assert.ok(Math.abs(f.recharge/base.recharge-1.08)<1e-8);
  assert.equal(f.weapons[0].damage,310*1.14);assert.equal(f.noHeavyRecoil,true);
  assert.equal(f.weapons[2].blastRadius,18);assert.equal(f.weapons[2].projectiles,2);
  assert.equal(f.captureRange,350/3);assert.equal(f.fcs.aim.far,88);assert.equal(base.captureRange,350/3);
  const lockTime=(p)=>{
    const r=boot(stage,p);r.spawnFlight({id:'test',units:[{id:'distant',type:'dm',x:0,z:r.actor.z-104,altitude:22}]});
    const t=get(r,'distant');r.centerHardTarget(t);
    r.updateLock({...idleInput(),lock:true,lookX:.001},dt);assert.equal(r.target,t);
    let n=1;while(r.fireControl.phase!=='ready'&&n<200){r.updateLock(idleInput(),dt);n++;}
    assert.equal(r.fireControl.phase,'ready');
    return n;
  };
  assert.ok(lockTime(p)<lockTime(freshProfile()));
  assert.ok(thirdShop.filter(v=>v.kind).every(v=>v.modelStatus==='placeholder'&&catalog[v.model]));
});

test('the new guns commit charge, dual grenades, 14 rps and a physical two-strike whip',()=>{
  const p=saved();p.credits=2e6;
  for(const [id,slot] of [['ln-01','ra'],['jb-04','la'],['grn-02','rs']])install(p,id,slot);
  const r=boot(stage,p),i=idleInput();
  i.fire[0]=true;tick(r,48,i);assert.equal(r.shots[0],0);
  tick(r);const line=r.projectiles.find(p=>p.owner==='player');
  assert.deepEqual([line.speed,line.damage,line.impact],[780,560,420]);
  i.fire=[false,true,true,false];tick(r,114,i);
  assert.equal(r.shots[1],2);assert.equal(r.shots[2],1);
  assert.ok(r.events.some(e=>e.type==='fire'&&e.slot===2&&e.count===2));
  install(p,'smg-02','ra');const smg=boot(stage,p),fire=idleInput();fire.fire[0]=true;
  tick(smg,60,fire);assert.equal(smg.shots[0],14);
});

test('FM-01 releases four autonomous lasers for 15 seconds after C-13',()=>{
  const p=saved();p.credits=1e6;assert.ok(settle(p,entry(13)));install(p,'fm-01','rs');
  const r=boot(relayArena(c13),p),i=idleInput();
  tick(r,180);
  i.fire[2]=true;tick(r,1,i);
  assert.equal(r.playerFamiliars.length,4);assert.equal(r.mounts[2].familiarUntil-r.time,15);
  const bolts=r.projectiles.filter(p=>p.owner==='player'&&p.color===0xf878c4);
  assert.equal(bolts.length,4);assert.ok(bolts.every(p=>p.target==='muse'&&p.guidance&&p.speed===220));
  tick(r,895);assert.equal(r.playerFamiliars.length,4);
  tick(r,9);assert.equal(r.playerFamiliars.length,0);
});

function pilotInput(r,state){
  const i=idleInput(),a=r.actor,route=r.stage.mission.contact(r);
  const target=r.units.find(u=>u.spec.boss&&u.hp>0&&!u.departed&&!u.departing);
  i.repair=a.repair>0&&a.hp<a.maxHp*.58;
  if(route){
    let dx=route.x-a.x,dz=route.z-a.z;
    const lift=r.lift;
    if(lift&&a.y<route.height-3){dx=lift.x-a.x;dz=lift.z-a.z;}
    const length=Math.hypot(dx,dz),heading=Math.atan2(dx,-dz),speed=Math.min(1,length/10);
    const relative=wrap(heading-r.view.yaw);
    i.lookX=clamp(relative,-.07,.07);i.lookY=clamp(-r.view.pitch,-.04,.04);
    i.x=Math.sin(relative)*speed;i.z=Math.cos(relative)*speed;
    i.fly=!lift&&length<18&&a.y<route.height-2&&a.en>r.frame.en*.13;
    // COLLIDE-2: a dish or array now standing on the straight line to the next route point: lift and veer round it.
    return lift?i:climbOver(r,i);
  }
  if(!target)return i;
  const eye={...a,y:a.y+a.center},p=center(target),range=horizontal(a,target);
  const t=distance(p,eye)/r.frame.weapons[0].velocity;
  const pose={x:p.x+target.vx*t*.72,y:p.y+target.vy*t*.5,z:p.z+target.vz*t*.72};
  const visible=r.visible(a,target),ring=r.stage.arenaRank?target.id==='sonnet'?5:14:target.id==='sonnet'?220:160;
  const yaw=bearing(a,visible?pose:target),turn=wrap(yaw-r.view.yaw);
  i.lookX=clamp(turn,-.12,.12);
  i.lookY=clamp(Math.atan2(pose.y-eye.y,Math.max(1,horizontal(a,pose)))-r.view.pitch,-.08,.08);
  const moveAngle=bearing(a,target)-r.view.yaw,fromTower=Math.hypot(a.x,a.z);
  // COLLIDE-2: the arrays and dishes on the ring deck are solid now; an orbit that stalls against one turns around
  // and lifts (as a player would), instead of grinding into it.
  if(state.stallAt==null||r.time-state.stallAt>=1.2){
    if(state.stallFrom&&Math.hypot(a.x-state.stallFrom.x,a.z-state.stallFrom.z)<2){state.side=-(state.side??1);state.lift=r.time+1;}
    state.stallFrom={x:a.x,z:a.z};state.stallAt=r.time;
  }
  const side=(state.side??=1);
  const inward=clamp((range-51)/23,-.45,.65),bound=bearing(a,{x:0,z:0})-r.view.yaw;
  const edge=Math.max(0,(fromTower-62)/15);
  i.x=Math.sin(moveAngle)*inward+Math.cos(moveAngle)*side*.82+Math.sin(bound)*edge;
  i.z=Math.cos(moveAngle)*inward-Math.sin(moveAngle)*side*.82+Math.cos(bound)*edge;
  if(!visible)i.fly=a.y<ring+34&&a.en>r.frame.en*.30;
  if(r.time<(state.lift??0)&&a.en>r.frame.en*.2)i.fly=true;
  if(a.y<ring-1)i.fly=true;
  const rifle=Math.abs(turn)<.15&&visible&&range<140;
  i.fire=[rifle,rifle&&range<30,rifle,false]; // WEAPON-CLASS: the salvo charge takes the locks
  if(r.frame.weapons[3].part?.charged&&visible){
    state.chargeUntil??=r.time+.76;
    i.fire[3]=r.time<state.chargeUntil;
    if(!i.fire[3])state.chargeUntil=r.time+2.65;
  }
  return i;
}
function inputClear(r,relaunch=null,retries=[]){
  const state={};
  const traversed=new Set();const lifts=new Set();
  for(let n=0;n<60*1020&&(r.status==='active'||r.status==='lost'&&relaunch);n++){
    if(r.status==='lost'){
      const next=retryAfterLoss(r,relaunch,retries,state);
      if(!next)break;
      r=next;
    }
    if(r.combatComplete){r.step(returnInput(),dt);continue;}
    // ACTION-3c. The verification pilot takes the boss supply and dodges telegraphed casts.
    const dock={...idleInput(),interactHeld:false};
    if(dockForSupply(r,dock,state)){r.step(dock,dt);continue;}
    const input=pilotInput(r,state);
    evadeBossFire(r,input,state);
    r.step(salvoTrigger(r,input),dt);
    for(const w of r.waves)traversed.add(w);
    if(r.lift)lifts.add(r.lift.id);
    if(r.time>400&&r.waves.size<3)break;
  }
  const a=r.actor,t=r.stage.mission.contact(r);
  const diagnostic={status:r.status,waves:[...r.waves],lifts:[...lifts],position:[a.x,a.y,a.z].map(Math.round),
    hp:a.hp,time:r.time,en:a.en,target:t?.id,boss:r.boss?.hp,ammo:r.rounds,input:r.shots};
  assert.equal(r.status,'won',JSON.stringify({...diagnostic,retries}));
  return {traversed:[...traversed],lifts:[...lifts],run:r,retries};
}
function relayBuild(){
  const p=saved(2);
  for(const rank of [18,17,16])settle(p,entry(rank));
  for(const [id,slot] of [['tk-04','ra'],['api-8','rs'],['lr-01','ls']])install(p,id,slot);
  return p;
}
test('normal flight, lift and weapon inputs clear relay tower without position or damage overrides',()=>{
  const build=relayBuild(),r=boot(stage,build);
  const path=inputClear(r,record=>boot(stage,build,record));
  assert.deepEqual(path.traversed,stage.waves.map(w=>w.id));
  assert.deepEqual(path.lifts,stage.catapults.map(p=>p.id));
  assert.ok(path.retries.every(retry=>retry.checkpoint?.startsWith('relay-')),JSON.stringify(path.retries));
  assert.equal(get(path.run,'sonnet').hp,3060);
});
test('normal weapon and movement inputs defeat both implemented C-rank opponents',()=>{
  for(const opponent of [c13,c12]){
    const r=boot(relayArena(opponent),relayBuild());inputClear(r);
    assert.equal(r.ledger.net,opponent.credits);assert.equal(get(r,opponent.id).hp,0);
  }
});
