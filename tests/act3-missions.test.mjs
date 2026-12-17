import test from 'node:test';
import assert from 'node:assert/strict';

process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {freshProfile,recordDecision,completeEnding}=await import('../dist/src/raven/profile.mjs');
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
    const carrier=r.route.plan.sites.find(s=>s.id==='sherpa'||s.carrier)??r.route.plan.sites.at(-1);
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

test('Act 3 | Ch 13 Neutral Hub clears saboteurs, scans Grey Logout Button, and defeats Exaone Elysion',()=>{
  const {r,events,tick,useSite,dockCarrier,clearEnemies,waitWon}=makeRun(13);
  tick(200);
  assert.equal(r.route.step?.id,'hub-saboteurs');
  clearEnemies();
  const btn=r.route.plan.sites.find(s=>s.id==='logout-btn');
  useSite(btn,0,6);
  assert.ok(r.route.blackout,'Scanning Grey Logout Button triggers blackout log flag');
  assert.equal(r.route.step.id,'blackout');clearEnemies();
  useSite(r.route.plan.sites.find(o=>o.id==='memory-west'),3,6);
  assert.equal(r.route.step.id,'erase-east');clearEnemies();
  useSite(r.route.plan.sites.find(o=>o.id==='memory-east'),-3,6);
  assert.equal(r.route.step.id,'erase-return');clearEnemies();
  dockCarrier();
  assert.equal(r.route.step?.id,'exaone-duel');
  tick(20);
  assert.ok(r.units.some(u=>u.id==='exaone'),'Exaone Elysion spawns');
  clearEnemies();
  waitWon();
  assert.equal(r.status,'won');
  assert.ok(events.some(e=>e.type==='radio'&&e.key==='s13-d'),'GPT reset log discovery plays');
});

test('Act 3 | Ch 14 Mirror Ambush scans 3 forged beacons and clears 2v1 GLM & Kimi duel',()=>{
  const {r,events,tick,useSite,dockCarrier,clearEnemies,waitWon}=makeRun(14);
  tick(200);
  const beacons=r.route.plan.sites.filter(s=>s.id.startsWith('decoy-'));
  assert.equal(beacons.length,3);
  for(const b of beacons)useSite(b,0,5);
  assert.equal(r.route.step.id,'mirror-relay');clearEnemies();
  useSite(r.route.plan.sites.find(o=>o.id==='true-beacon'));
  assert.equal(r.route.step.id,'mirror-reverse');clearEnemies();
  dockCarrier();
  assert.equal(r.route.step?.id,'mirror-ambush');
  tick(20);
  const glm=r.units.find(u=>u.id==='glm'),kimi=r.units.find(u=>u.id==='kimi');
  assert.ok(glm&&kimi,'Both GLM and Kimi spawn in 2v1 ambush');
  kimi.hp=Math.floor(kimi.maxHp*.5);
  tick(10);
  assert.ok(events.some(e=>e.type==='radio'&&e.key==='s14-c'),'Grok mid-fight callout fires');
  clearEnemies();
  waitWon();
  assert.equal(r.status,'won');
});

test('Act 3 | Ch 15 Patchwork Dome destroys 4 jammers and tests MiniMax adaptive damage resistance',()=>{
  const {r,tick,useSite,dockCarrier,clearEnemies,waitWon}=makeRun(15);
  tick(200);
  assert.equal(r.route.step?.id,'jammer-towers');
  assert.equal(r.units.filter(u=>u.id.startsWith('jammer-')).length,4);
  clearEnemies();
  assert.equal(r.route.step.id,'first-track');
  useSite(r.route.step.choices()[0]);
  assert.equal(r.route.step.id,'monitors');
  assert.ok(r.zones.has('mix-0'));clearEnemies();
  dockCarrier();
  assert.equal(r.route.step?.id,'minimax-duel');
  tick(20);
  const queen=r.units.find(u=>u.id==='minimax');
  assert.ok(queen,'MiniMax Patchwork Queen spawns');
  // Default adaptMode is ballistic -> ballistic is resisted (0.55x), energy is boosted (1.12x)
  const ballistic={by:'player',action:'burst',impact:100},energy={by:'player',action:'plasma',impact:100};
  const balDmg=r.stage.mission.damage(r,queen,1000,ballistic);
  const engDmg=r.stage.mission.damage(r,queen,1000,energy);
  assert.equal(ballistic.impact,65);
  assert.equal(Math.round(energy.impact),110);
  assert.ok(balDmg<600&&engDmg>1050,'MiniMax adaptive resistance mitigates matched kind and rewards switching');
  clearEnemies();
  waitWon();
  assert.equal(r.status,'won');
});

test('Act 3 | Ch 16 Prophet of the Snowfield clears by 120s survival OR early 50% JEPA breakthrough',()=>{
  // 1) Pure 120s survival without defeating JEPA
  const surv=makeRun(16);
  surv.tick(200);
  assert.equal(surv.r.route.step?.id,'survive-jepa');
  assert.ok(surv.r.units.some(u=>u.id==='jepa-prophet'));
  for(let i=0;i<126;i++){
    surv.r.actor.hp=surv.r.actor.maxHp;
    surv.tick(60);
  }
  surv.waitWon();
  assert.equal(surv.r.status,'won');

  // 2) Aggressive early breakthrough (JEPA HP <= 50%)
  const agg=makeRun(16);
  agg.tick(200);
  const jepa=agg.r.units.find(u=>u.id==='jepa-prophet');
  jepa.hp=Math.floor(jepa.maxHp*.45);
  agg.tick(10);
  assert.ok(agg.r.route.earlyBreak,'Breaking JEPA below 50% triggers early breakthrough');
  assert.ok(agg.r.route.log.receipt,'Early breakthrough awards bonus telemetry receipt');
  agg.waitWon();
  assert.equal(agg.r.status,'won');
});

test('Act 3 | Ch 17 3-Route Decision (17A Defense, 17B Blacksite Heist, 17C Loop-3 Doseon Trace) and Hangar gating',()=>{
  // 17A Frontier Archive Defense: fail if archive-core falls, win on 120s survival
  const loseA=makeRun(17,{branch:'act3-frontier'});
  loseA.tick(200);
  const core=loseA.r.units.find(u=>u.id==='archive-core');
  assert.ok(core&&core.faction==='ally');
  core.hp=0;loseA.tick(5);
  assert.equal(loseA.r.status,'lost');
  assert.match(loseA.r.reason,/격리 서고 붕괴/);

  const winA=makeRun(17,{branch:'act3-frontier'});
  winA.tick(200);
  for(let i=0;i<126;i++){
    const c=winA.r.units.find(u=>u.id==='archive-core');
    if(c)c.hp=c.maxHp;
    winA.r.actor.hp=winA.r.actor.maxHp;
    winA.tick(60);
  }
  winA.waitWon();
  assert.equal(winA.r.status,'won');
  assert.equal(winA.r.route.decision,'act3-frontier');

  // 17B Sovereign Blacksite Heist: fail on timeout, win on 3 relays + vault + escape
  const loseB=makeRun(17,{branch:'act3-sovereign'});
  loseB.tick(200);
  loseB.r.route.timer=.05;loseB.tick(10);
  assert.equal(loseB.r.status,'lost');
  assert.match(loseB.r.reason,/탈출 시간 초과/);

  const winB=makeRun(17,{branch:'act3-sovereign'});
  winB.tick(200);
  for(const s of winB.r.route.plan.sites.filter(x=>x.id.startsWith('sec-')))winB.useSite(s,0,5);
  winB.useSite(winB.r.route.plan.sites.find(x=>x.id==='vault-core'),0,5);
  winB.useSite(winB.r.route.plan.sites.find(x=>x.id==='escape-17b'),0,5);
  winB.waitWon();
  assert.equal(winB.r.status,'won');
  assert.equal(winB.r.route.decision,'act3-sovereign');

  // 17C Loop-3 Doseon Sherpa Trace: covert 4-waypoint BERTH-00 extraction
  const winC=makeRun(17,{branch:'act3-doseon-trace'});
  winC.tick(200);
  for(const tr of winC.r.route.plan.sites.filter(x=>x.id.startsWith('trace-')))winC.useSite(tr,0,5);
  winC.waitWon();
  assert.equal(winC.r.status,'won');
  assert.equal(winC.r.route.decision,'act3-doseon-trace');

  // Hangar gating: Loop 1 only toggles 17A <-> 17B; Loop 3 (after Frontier + Sovereign) unlocks 17C!
  const p=freshProfile();
  p.clearedStages=Array.from({length:16},(_,i)=>i+1);
  const env={busy:()=>false,cue:()=>{},draw:()=>{},now:()=>1000,reduced:()=>true,xr:false,spatial:false,parked:()=>false,launch:()=>{},settings:()=>{},retryResume:()=>{},retryCancel:()=>{}};
  const h=new Hangar(()=>p,n=>n<=17,()=>true,()=>true,()=>true,null);
  h.unified=true;h.missionData=n=>stages[n-1];
  const st=h.restoreTab('operations');st.act=3;h.jump('orders/17');
  assert.match(h.presentation().title,/프론티어/);
  h.submit({action:'branch-next'},env);
  assert.match(h.presentation().title,/소버린/);
  h.submit({action:'branch-next'},env);
  assert.match(h.presentation().title,/프론티어/,'17C stays locked before Loop 3');

  completeEnding(p,'frontier');completeEnding(p,'sovereign');
  h.submit({action:'branch-next'},env); // -> 17B
  h.submit({action:'branch-next'},env); // -> 17C!
  assert.equal(h.presentation().title,'빈 보급선','17C unlocks under its in-world title after both endings');
  assert.equal(h.activeBranch(contracts[16],p)?.id,'act3-doseon-trace');
});

test('Act 3 | Ch 18 Giant Mobile Fortress C-02 deploys allies, breaks suspension legs for stagger, and completes Act 3',()=>{
  const ps=freshProfile();recordDecision(ps,'act3-sovereign');
  const {r,events,tick,dockCarrier,waitWon}=makeRun(18,{campaignProfile:ps});
  tick(200);
  dockCarrier();
  tick(20);
  assert.ok(r.units.some(u=>u.id==='ally-llama'&&u.faction==='ally'),'Llama ally deploys');
  assert.ok(r.units.some(u=>u.id==='ally-clova'&&u.faction==='ally'),'Sovereign branch deploys HyperCLOVA ally');
  const boss=r.units.find(u=>u.id==='c02-camel');
  const fl=r.units.find(u=>u.id==='c02-leg-fl'),fr=r.units.find(u=>u.id==='c02-leg-fr');
  assert.ok(boss&&fl&&fr);
  const hp0=boss.hp;
  fl.hp=0;tick(5);
  assert.ok(boss.hp<hp0&&boss.stagger>0,'Breaking first leg damages and staggers C-02');
  fr.hp=0;tick(5);
  assert.ok(boss.coreOpen,'Breaking 2 legs exposes dorsal core');
  assert.ok(events.some(e=>e.type==='radio'&&e.key==='s18-d'),'Claude dorsal core callout plays');
  boss.hp=0;tick(10);
  waitWon();
  assert.equal(r.status,'won');
  assert.ok(events.some(e=>e.type==='radio'&&e.key==='s18-e'),'GPT Astra 6.3 countdown radio plays');
});
