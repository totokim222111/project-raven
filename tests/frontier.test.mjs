import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {hiddenArenaRoster}=await import('../dist/src/raven/script.mjs');
const {hiddenArena}=await import('../dist/src/raven/hidden-arena.mjs');
const {aceStep}=await import('../dist/src/raven/boss-combat.mjs');
const {center}=await import('../dist/src/engine/space.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const frame=outfit(freshProfile());

test('Frontier | light rounds trigger physical displacement, never a dodge during a punish window',()=>{
  for(const entry of hiddenArenaRoster){
    const r=new ContractSortie(hiddenArena(entry,entry.credits,false),frame);
    const u=r.units.find(u=>u.id==='hidden-'+entry.id);
    Object.assign(u,{x:0,y:12,z:-28,vx:0,vy:0,vz:0,sortieReady:true});
    const shot=r.shot('player',{x:0,y:center(u).y,z:22},{x:0,y:0,z:-1},200,110,0,190,'kinetic',null,0,0,{part:{kind:'carbine'}});
    const dodge=()=>aceStep(r,u,1/60,1,entry.rank==='H-07'?'astra':'neon');
    u.bossOpeningUntil=r.time+.5;assert.equal(dodge(),false);u.bossOpeningUntil=0;
    u.stagger=1;assert.equal(dodge(),false);u.stagger=0;
    shot.vz=200;assert.equal(dodge(),false);shot.vz=-200;
    for(let i=0;i<15;i++){assert.ok(dodge(),entry.rank);r.time+=1/60;}
    assert.ok(Math.hypot(u.x,u.y-12)>u.radius&&Math.abs(u.x)<16);
    assert.equal(shot.vz,-200);assert.ok(!u.untargetable);
    const hp=u.hp;
    r.hit(u,450,0,'player',center(u),1,'plasma',center(r.actor),{});
    assert.ok(u.hp<hp);
    u.stagger=1;assert.equal(dodge(),false);
  }
});

test('Return Line | named midgame pilots arm their own first pattern and actually release shots',()=>{
  for(const [n,type] of [[9,'mistral'],[11,'qwen'],[13,'exaone'],[14,'glm'],[14,'kimi'],[15,'minimax'],[16,'jepa']]){
    const id=n===16?'jepa-prophet':type;
    const r=new ContractSortie(stages[n-1],frame);
    r.step(idleInput(),0);
    if(!r.units.some(v=>v.id===id))r.spawnFlight({id:'test-pilot',units:[{id,type,x:0,z:0,altitude:12,faction:'enemy'}]},null,false);
    const u=r.units.find(v=>v.id===id);
    assert.ok(u.spec.customDuel,id);
    let fired=0;
    const shot=r.shot.bind(r);
    r.shot=(...args)=>{fired++;return shot(...args);};
    for(let i=0;i<60*10;i++){
      r.time+=1/60;
      r.stage.mission.pilot(r,u,1/60);
    }
    assert.ok(fired>0,id);
  }
});


test('Return | the survival sphere, barrier encounter and H-06 use the armor of the deployed frame',async()=>{
  const {bossArmorFor,bossTraits}=await import('../dist/src/raven/boss-combat.mjs');
  const {bossTraitRows}=await import('../dist/src/raven/hangar.mjs');
  const {catalog}=await import('../dist/src/raven/parts.mjs');
  const h6=hiddenArenaRoster.find(e=>e.rank==='H-06');
  for(const stage of [stages[15],stages[20],hiddenArena(h6,0)]){
    const r=new ContractSortie(stage,frame);
    r.step(idleInput(),0);
    if(stage.episode===16){
      for(let i=0;i<200;i++)r.step(idleInput(),1/60);
    }else if(!r.units.some(v=>v.type==='jepa')){
      const step=r.route.steps.find(s=>s.units?.some(u=>u.type==='jepa'));
      r.spawnFlight(step,null,false);
    }
    const boss=r.units.find(v=>v.type==='jepa'),hp=boss.hp;
    const traits=bossTraits(boss),brief=bossTraitRows(stage).find(row=>row.key==='jepa');
    assert.deepEqual(brief?.resist,traits.resist,stage.id);
    assert.deepEqual(brief?.weak,traits.weak,stage.id);
    for(const id of ['tk-01','api-4','pl-09']){
      const armor=bossArmorFor(boss,catalog[id]);
      assert.ok(armor.damage>0&&armor.impact>0,stage.id+' '+id);
    }
    if(boss.spec.model==='rival-jepa')assert.ok(traits.weak.includes('폭발'));
    r.hit(boss,420,90,'player',center(boss),1,'kinetic',center(r.actor),{slot:0});
    assert.ok(boss.hp<hp,stage.id+' rounds pass the actual hit pipeline');
  }
  assert.equal(bossArmorFor({type:'jepa',bossBalance:{}},catalog['tk-01']).damage,0);
});

test('Frontier | a barrier resets the old stagger, its break opens a finite punish window',async()=>{
  const {bossGuardImpact}=await import('../dist/src/raven/boss-combat.mjs');
  for(const entry of hiddenArenaRoster.filter(e=>['H-02','H-04','H-06','H-07'].includes(e.rank))){
    const stage=hiddenArena(entry,0),r=new ContractSortie(stage,frame);
    const u=r.units[0],before=u.hp;
    u.stagger=1.5;u.impact=330;u.hp=Math.floor(before*.49);
    stage.mission.afterHit(r,u,before);
    assert.equal(u.stagger,0);
    assert.ok(u.barrier>0&&u.duelCombat.attack.at>r.time);
    assert.equal(bossGuardImpact(r,u,100),0);
    stage.mission.damage(r,u,16000,{by:'player',swing:{slot:1}});
    assert.equal(u.barrier,0);
    assert.ok(u.stagger>1&&u.stagger<2&&!u.duelCombat.attack);
    r.time+=u.stagger+.01;u.stagger=0;
    const slowed=bossGuardImpact(r,u,100);
    assert.ok(slowed>0&&slowed<100);
    r.time+=2;
    assert.equal(bossGuardImpact(r,u,100),100);
  }
});

