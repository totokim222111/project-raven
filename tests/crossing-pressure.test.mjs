import test from 'node:test';
import assert from 'node:assert/strict';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const {facingPlate,bossGuardImpact,advanceLunge,startLunge}=await import('../dist/src/raven/boss-combat.mjs');
const {releaseFront,advanceFront,frontReadout}=await import('../dist/src/raven/footfall.mjs');
function sortie(n){
  const p=freshProfile(),r=new ContractSortie(stages[n-1],outfit(p),null,{campaignProfile:p});
  r.step(idleInput(),0);return r;
}
test('12 & 18 · waves cross once at the visible edge and jumping or boosting beats them',()=>{
  for(const cold of [false,true]){
    for(const mode of ['hit','jump','qb','range','dead']){
      const s={},boss={id:'hull',x:0,z:0,hp:100};
      let damage=0,hits=0;
      const r={time:10,route:s,actor:{x:mode==='range'?120:32,y:0,z:0,center:4,qb:0},
        emit(){},hit(a,n){damage+=n;hits++;}};
      releaseFront(r,boss,{phase:1},cold);
      boss.x=12;r.time+=.4;advanceFront(r,s,boss);
      assert.equal(hits,0);assert.equal(s.deckFront.x,0);
      if(mode!=='range')assert.match(frontReadout(r,s,boss).text,/충격파/);
      if(mode==='jump')r.actor.y=7;
      if(mode==='qb')r.actor.qb=.1;
      if(mode==='dead')boss.hp=0;
      r.time+=.5;advanceFront(r,s,boss);
      r.actor.y=0;r.actor.qb=0;r.time+=.22;advanceFront(r,s,boss);
      assert.equal(hits,mode==='hit'?1:0);
      assert.equal(damage,mode==='hit'?(cold?1820:1750):0);
      r.time+=3;advanceFront(r,s,boss);
      assert.equal(s.deckFront,null);
    }
  }
});
test('15 · a replay of each sampler choice seeds the opening defense without changing other sorties',()=>{
  for(const [i,mode] of ['ballistic','energy','explosive'].entries()){
    const r=sortie(15),s=r.route,step=s.steps.find(x=>x.id==='first-track');
    step.perform(r,s,step.choices()[i]);assert.equal(s.adaptMode,mode);
    s.adaptMode=null;
    s.plan.init(r,s);
    assert.equal(s.adaptMode,mode);
  }
});
test('15 · absorbing a burst leaves the other channels and stagger punishment available',()=>{
  const r=sortie(15),s=r.route,queen={id:'minimax',maxHp:26400,stagger:0,x:0,y:5,z:0,center:3};
  const dmg=action=>s.plan.damage(r,queen,2700,{by:'player',action,impact:100});
  s.nextAdapt=r.time+10;
  assert.ok(dmg('plasma')>2700);assert.equal(s.adaptMode,'ballistic');
  assert.ok(dmg('plasma')>2700);assert.equal(s.adaptMode,'energy');
  assert.ok(dmg('plasma')<650);assert.ok(dmg('burst')>2700);
  queen.stagger=1;assert.ok(dmg('plasma')>1400);
  queen.stagger=0;r.time+=3.3;assert.ok(dmg('plasma')>1400);
});
test('The armored arc follows the current heading and releases on aim freeze, ACS or recovery',()=>{
  const r=sortie(9),u={x:0,z:0,yaw:0,spec:r.route.plan.enemies.mistral};
  const front={x:0,z:-20};
  assert.equal(facingPlate(r,u,front),.44);
  assert.equal(facingPlate(r,u,{x:20,z:0}),1);
  assert.equal(bossGuardImpact(r,u,100,front),62);
  u.duelCombat={attack:{tracksUntil:r.time}};
  assert.equal(facingPlate(r,u,front),1);
  u.duelCombat=null;u.stagger=.2;
  assert.equal(facingPlate(r,u,front),1);
  u.stagger=0;u.bossOpeningUntil=r.time+.2;
  assert.equal(facingPlate(r,u,front),1);
  u.bossOpeningUntil=0;u.inbound={};
  assert.equal(bossGuardImpact(r,u,100,front),17);
});
test('A sweep travels down its committed lane and cannot turn into a sidestep',()=>{
  const sweep=(sidestep,occluded=false)=>{
    const r=sortie(9),a=r.actor;
    Object.assign(a,{x:0,y:10,z:26});
    const u={x:0,y:10,z:54,radius:4.3,center:a.center,id:'mistral',spec:r.route.plan.enemies.mistral};
    let hits=0;r.hit=()=>hits++;r.visible=()=>!occluded;
    startLunge(r,u,{point:{x:0,y:10+a.center,z:26},recovery:1.4},76,1680,460);
    assert.equal(hits,0);
    if(sidestep)a.x=20;
    for(let i=0;i<60;i++){r.time+=1/60;advanceLunge(r,u,1/60);}
    assert.ok(u.z<40);assert.equal(u.lunge,null);assert.ok(u.bossOpeningUntil>r.time);
    return hits;
  };
  assert.equal(sweep(false),1);assert.equal(sweep(true),0);assert.equal(sweep(false,true),0);
});
test('25 · either rail controls the first key and switches on the ninth second',()=>{
  const r=sortie(25),s=r.route;
  const pick=s.steps.find(st=>st.choices),right=pick.choices()[1];
  pick.perform(r,s,right);
  const st=s.steps.find(x=>x.units?.some(u=>u.type==='inspector'));
  const units=[1,2].map(id=>({id,type:'inspector',hp:900}));r.units.push(...units);
  s.elapsed=8.99;assert.equal(st.mark(r,s,units[1]).color,0x71fbe5);
  s.elapsed=9;assert.equal(st.mark(r,s,units[0]).color,0x71fbe5);
});
test('27 · a key breaks one side of the link, interrupting a pilot breaks both',()=>{
  for(const i of [0,1]){
    const r=sortie(27),s=r.route;
    const pick=s.steps.find(st=>st.choices),dock=s.steps.findIndex(st=>st.kind==='service');
    assert.ok(dock>3);
    pick.perform(r,s,pick.choices()[i]);
    const st=s.steps[dock+1],pair=['deep','qwen'].map(type=>({type,hp:1}));
    r.units.push(...pair);
    assert.deepEqual(st.formation,['deep','qwen']);
    const damage=j=>st.adjust(r,pair[j],100,{by:'player',impact:100});
    assert.equal(damage(i),100);assert.equal(damage(1-i),32);
    assert.equal(st.mark(r,s,pair[i]).color,0x76efde);
    pair[i].stagger=1;
    assert.equal(damage(1-i),100);assert.equal(st.mark(r,s,pair[1-i]).color,0x76efde);
    pair[i].stagger=0;pair[i].hp=0;
    assert.equal(damage(1-i),100);
  }
});

