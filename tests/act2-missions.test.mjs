import test from 'node:test';
import assert from 'node:assert/strict';

process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {freshProfile,recordDecision}=await import('../dist/src/raven/profile.mjs');
const {Hangar}=await import('../dist/src/raven/hangar.mjs');
const {contracts}=await import('../dist/src/raven/season.mjs');

function makeRun(episode,opts={}){
  const stage=stages[episode-1];
  assert.ok(stage,'Stage '+episode+' must exist in Return Line');
  const frame=outfit(freshProfile());
  const r=new ContractSortie(stage,frame,null,opts);
  const events=[];
  r.step(idleInput(),0);
  const tick=(n=1,input={})=>{
    const frameIn={...idleInput(),...input};
    for(let i=0;i<n;i++){
      r.step(frameIn,1/60);
      events.push(...r.events.splice(0));
    }
  };
  const face=(o)=>{
    const dx=o.x-r.actor.x,dz=o.z-r.actor.z,dy=(o.y??2)-(r.actor.y+r.actor.center);
    r.view.yaw=r.actor.yaw=Math.atan2(dx,-dz);
    r.view.pitch=Math.atan2(dy,Math.max(.1,Math.hypot(dx,dz)));
  };
  const reach=(o,ox=0,oz=6)=>{
    r.actor.x=o.x+ox;r.actor.z=o.z+oz;r.actor.y=0;r.actor.vx=r.actor.vy=r.actor.vz=0;r.actor.grounded=true;
    face(o);
  };
  const useSite=(o,ox=0,oz=6)=>{
    reach(o,ox,oz);
    tick(46,{interactHeld:true});
    tick(3);
  };
  const dockCarrier=()=>{
    const carrier=r.route.plan.sites.find(s=>s.id==='dock'||s.kind==='service')??r.route.plan.sites.at(-1);
    tick(185);
    useSite(carrier,0,8);
    tick(175);
  };
  const clearEnemies=()=>{
    for(const u of r.units)if(u.faction!=='ally'&&u.hp>0)u.hp=0;
    tick(4);
  };
  const waitWon=(maxTicks=9000)=>{
    for(let i=0;i<maxTicks&&r.status==='active';i++)tick(1);
  };
  return {r,events,tick,face,reach,useSite,dockCarrier,clearEnemies,waitWon};
}

test('Act 2 | Ch 09 Eight Noons scans clock bells, fights Mistral ambush, and triggers GPT Astra 6.3 radio',()=>{
  const {r,events,tick,useSite,dockCarrier,clearEnemies,waitWon}=makeRun(9);
  const [bellWest,bellCenter,bellEast]=r.route.plan.sites;
  tick(240);
  useSite(bellWest,4,4);
  assert.ok(r.route.converged,'Scanning West bell locks clocks to 03:16');
  assert.equal(r.route.step.id,'early-tone');clearEnemies();
  useSite(r.route.plan.sites.find(o=>o.id==='north-chime'));
  assert.equal(r.route.step.id,'late-tone');clearEnemies();
  useSite(bellCenter,0,6);
  dockCarrier();
  assert.equal(r.route.step?.id,'ambush');
  tick(30);
  const mistral=r.units.find(u=>u.id==='mistral');
  assert.ok(mistral,'Mistral spawns in Ch 09 ambush');
  // Drop Mistral below 72% HP to verify GPT apology cue s09-g
  mistral.hp=Math.floor(mistral.maxHp*.6);
  tick(10);
  assert.ok(events.some(e=>e.type==='radio'&&e.key==='s09-g'),'GPT apology cue s09-g triggers mid-fight');
  clearEnemies();
  useSite(bellEast,-4,4);
  waitWon();
  assert.equal(r.status,'won');
});

test('Act 2 | Ch 10A Frontier Relay Defense has zero boss, fails if all 3 antennas fall, and wins after 120s survival',()=>{
  // Failure path: all 3 relay antennas destroyed
  const lose=makeRun(10,{branch:'act2-frontier'});
  lose.tick(200);
  const relays=lose.r.units.filter(u=>u.id.startsWith('relay-'));
  assert.equal(relays.length,3,'3 ally relay antennas spawn in 10A');
  assert.ok(!lose.r.units.some(u=>u.spec.boss),'10A defense has zero boss enemies');
  for(const t of relays)t.hp=0;
  lose.tick(5);
  assert.equal(lose.r.status,'lost');
  assert.match(lose.r.reason,/중계 안테나 전멸/);

  // Victory path: survive 120s with at least 1 antenna alive
  const win=makeRun(10,{branch:'act2-frontier'});
  win.tick(200);
  for(let i=0;i<130;i++){
    for(const u of win.r.units)if(u.id.startsWith('relay-'))u.hp=u.maxHp;
    win.tick(60);
  }
  win.tick(1800);
  assert.equal(win.r.status,'won');
  assert.equal(win.r.route.decision,'act2-frontier');
});

test('Act 2 | Ch 10B Sovereign Supply Raid has zero boss, fails on 150s timeout, and wins on 4-pod extraction',()=>{
  // Failure path: 150s countdown expires
  const lose=makeRun(10,{branch:'act2-sovereign'});
  lose.tick(200);
  assert.ok(!lose.r.units.some(u=>u.spec.boss),'10B salvage raid has zero boss enemies');
  lose.r.route.timer=.05;
  lose.tick(10);
  assert.equal(lose.r.status,'lost');
  assert.match(lose.r.reason,/제한 시간 초과/);

  // Victory path: scan all 4 cargo pods then activate south extraction pad
  const win=makeRun(10,{branch:'act2-sovereign'});
  win.tick(200);
  const pods=win.r.route.plan.sites.filter(s=>s.id.startsWith('cargo-'));
  const extract=win.r.route.plan.sites.find(s=>s.id==='extract-pad');
  assert.equal(pods.length,4);
  for(const pod of pods)win.useSite(pod,0,5);
  assert.ok(win.events.some(e=>e.type==='radio'&&e.key==='s10-g'),'DeepSeek pursuit alert fires mid-raid');
  win.useSite(extract,0,5);
  win.waitWon();
  assert.equal(win.r.status,'won');
  assert.equal(win.r.route.decision,'act2-sovereign');
});

test('Act 2 | Hangar Ch 10 card switches cleanly between 10A Frontier and 10B Sovereign branches',()=>{
  const p=freshProfile();
  p.clearedStages=[1,2,3,4,5,6,7,8,9];
  const chosen=[];
  const h=new Hangar(()=>p,n=>n<=10,()=>true,()=>true,()=>true,null);
  h.unified=true;
  h.chooseBranch=(n,id)=>chosen.push([n,id]);
  h.missionData=n=>stages[n-1];
  const env={busy:()=>false,cue:()=>{},draw:()=>{},now:()=>1000,reduced:()=>true,xr:false,spatial:false,parked:()=>false,launch:()=>{},settings:()=>{},retryResume:()=>{},retryCancel:()=>{}};
  const st=h.restoreTab('operations');
  st.act=2;
  h.jump('orders/10');
  const cardA=h.presentation();
  assert.match(cardA.title,/프론티어/);
  assert.ok(cardA.buttons.some(b=>b.action==='branch-next'),'Branch toggle button rendered on Ch 10');
  h.submit({action:'branch-next'},env);
  const cardB=h.presentation();
  assert.match(cardB.title,/소버린/);
  assert.deepEqual(chosen.at(-1),[10,'act2-sovereign']);
});

test('Act 2 | Ch 11 Deep-Sea Cooling Plant scans 4 valves and clears Qwen ambush duel',()=>{
  const {r,events,tick,useSite,dockCarrier,clearEnemies,waitWon}=makeRun(11);
  tick(220);
  const valves=r.route.plan.sites.filter(s=>s.id.startsWith('valve-'));
  assert.equal(valves.length,4);
  for(const v of valves)useSite(v,0,5);
  assert.ok(events.some(e=>e.type==='radio'&&e.key==='s11-b'),'DeepSeek valve flow analysis fires');
  dockCarrier();
  assert.equal(r.route.step?.id,'qwen-ambush');
  tick(30);
  const qwen=r.units.find(u=>u.id==='qwen');
  assert.ok(qwen,'Qwen spawns after 4-valve scan');
  qwen.hp=Math.floor(qwen.maxHp*.45);
  tick(10);
  assert.ok(events.some(e=>e.type==='radio'&&e.key==='s11-d'),'Doubao phase 2 callout fires');
  clearEnemies();
  waitWon();
  assert.equal(r.status,'won');
});

test('Act 2 | Ch 12 C-01 Giant Boss deploys branch-matched ally, breaks leg joints for stagger, and reveals Doseon imprint',()=>{
  // 1) Frontier branch -> Gemini ally
  const pf=freshProfile();recordDecision(pf,'act2-frontier');
  const f=makeRun(12,{campaignProfile:pf});
  f.tick(200);
  f.dockCarrier();
  f.tick(20);
  assert.ok(f.r.units.some(u=>u.id==='ally-gemini'&&u.faction==='ally'),'Frontier decision deploys Gemini ally');
  const boss=f.r.units.find(u=>u.id==='c01-boss');
  const leg=f.r.units.find(u=>u.id==='c01-leg-fl');
  assert.ok(boss&&leg,'C-01 main body and cooling leg joints spawn');
  const hpBefore=boss.hp;
  leg.hp=0;
  f.tick(5);
  assert.ok(boss.hp<hpBefore,'Breaking a cooling leg joint deals direct shock damage to C-01');
  assert.ok(boss.stagger>0,'Breaking a leg joint staggers C-01');
  boss.hp=0;
  f.tick(15);
  const wreck=f.r.route.plan.sites.find(s=>s.id==='wreck-core');
  f.useSite(wreck,0,6);
  f.waitWon();
  assert.equal(f.r.status,'won');
  assert.ok(f.events.some(e=>e.type==='radio'&&e.key==='s12-e'),'GPT discovers DOSEON-CTRL-0316 imprint');
  assert.ok(f.events.some(e=>e.type==='radio'&&e.key==='s12-h'),'Doseon calm Act 2 closing radio plays');

  // 2) Sovereign branch -> Llama ally
  const ps=freshProfile();recordDecision(ps,'act2-sovereign');
  const s=makeRun(12,{campaignProfile:ps});
  s.tick(200);
  s.dockCarrier();
  s.tick(20);
  assert.ok(s.r.units.some(u=>u.id==='ally-llama'&&u.faction==='ally'),'Sovereign decision deploys Llama ally');
});
