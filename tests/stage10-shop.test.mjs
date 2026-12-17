// S10-D: the tenth shop tier (design/stage_10 4) and the chapter 10 C-01 core (+100 B).
import test from 'node:test';
import assert from 'node:assert/strict';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center,displayMeters} from '../dist/src/engine/space.mjs';
import {launchMode} from '../dist/src/content/weapon-launch.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {catalog,damageAttribute,frameStats,shopTiers,tenthShop,weaponSpecRows,baseFcs} from '../dist/src/raven/parts.mjs';
import {chapterDef,equip,freshProfile,loadProfile,purchase,saveKey,settle} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {turretTestStage} from '../dist/src/raven/stage-turret-test.mjs';
import edition from '../dist/src/raven/edition.mjs';

const dt=1/60,frames=s=>Math.round(s/dt);
function profile(clear=false){
  const p=freshProfile();
  p.clearedStages=[1,2,3,4,5,6,7,8,9];
  p.contracts[1].clears=1;p.b=1675;p.credits=4000000;
  if(clear)assert.ok(settle(p,{contractId:10,id:'incinerator-clear',net:500000,score:90,grade:'A'}));
  return p;
}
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
  const step=(n=1)=>{for(let k=0;k<n;k++)run.step(idleInput(),dt);};
  const shots=[];const shot=run.shot.bind(run);run.shot=(...a)=>{const s=shot(...a);if(s.owner==='player'){s.launch={vx:s.vx,vy:s.vy,vz:s.vz};shots.push(s);}return s;};
  return {run,contact,step,shots};
}

test('tier 10: the original eight (names, slots, prices) open on the chapter 10 clear and persist',()=>{
  assert.deepEqual(tenthShop.map(p=>[p.id,p.name,p.price,p.allowed]),[
    ['rf-08','RF-08 스텔라 트윈 펄스 라이플',295000,['ra','la']],
    ['sg-05','SG-05 컨텍스트 브레이커 샷건',278000,['ra','la']],
    ['msl-12','MSL-12 크로스 호밍 미사일',285000,['rs','ls']],
    ['sh-05','SH-05 옴니 디플렉터 실드',290000,['ls']],
    ['cr-09','CR-09 스텔라 카본 프로토 코어',320000,['core']],
    ['ar-07','AR-07 궤도 동기화 정밀 팔',275000,['arms']],
    ['tps-14','TPS-14 에이스 전방위 부스터',290000,['booster']],
    ['att-s1','ATT-S1 슈퍼 어텐션 FCS',265000,['fcs']],
  ]);
  assert.equal(shopTiers.find(t=>t.tier===10).gate,'cleared');
  assert.ok(tenthShop.every(p=>p.tier===10&&catalog[p.id]===p));
  const locked=profile(),open=profile(true);
  for(const part of tenthShop){
    const slot=part.allowed[0],offer=p=>partList(p,'shop',slot).find(row=>row.id===part.id);
    assert.equal(offer(locked).gate,'10장 완료 후 개방',part.id);
    assert.equal(purchase(locked,part.id),false,part.id);
    const detail=partComparison(open,'shop',slot,offer(open));
    assert.ok(detail.stats.length&&detail.actions.some(a=>a.action==='purchase-install'&&!a.disabled),part.id);
    // The weapons wear a borrowed (tinted) model and say so, like the seventh and eighth tiers.
    if(part.kind)assert.deepEqual([part.modelStatus,detail.placeholder],['placeholder',true],part.id);
    const cash=open.credits;
    assert.ok(purchase(open,part.id),part.id);
    assert.equal(open.credits,cash-part.price);
    assert.ok(equip(open,slot,part.id),part.id);
  }
  const store=new Map([[saveKey,JSON.stringify(open)]]);
  const back=loadProfile({getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)});
  for(const part of tenthShop)assert.ok(back.inventory.includes(part.id),part.id);
  assert.deepEqual(['ra','ls','core','arms','booster','fcs'].map(s=>back.assembly[s]),['sg-05','sh-05','cr-09','ar-07','tps-14','att-s1']);
});

test('tier 10 weapon data: EN load, notes from the numbers, one attribute, ballistic class and launch',()=>{
  const [rf,sg,msl,sh]=['rf-08','sg-05','msl-12','sh-05'].map(id=>catalog[id]);
  for(const p of [rf,sg,msl,sh])assert.ok(p.load>0&&p.mass>0&&typeof p.note==='string'&&p.note.length,p.id);
  assert.match(rf.note,/공격 210 × 2 · 충격 125 × 2/);assert.match(sg.note,/공격 780 · 충격 740/);
  assert.match(msl.note,/공격 125 × 12/);assert.match(sh.note,/95% 경감 \+ EN \+400/);
  assert.deepEqual([rf,sg,msl].map(damageAttribute),[2,0,1],'펄스 = 에너지, 샷건 = 실탄, 미사일 = 폭발');
  assert.deepEqual([rf,sg,msl,sh].map(p=>p.trajectory),['direct','direct','guided','auto']);
  assert.equal(launchMode(msl,'rs'),'vertical');assert.equal(launchMode(msl,'ls'),'vertical');
  assert.equal(weaponSpecRows(msl)[0].text,'유도 · 수직');
  assert.equal(weaponSpecRows(rf)[0].text,'직사');
  // DISPLAY-SCALE: the ranges are display (cockpit) metres; the world value is a third of it.
  assert.deepEqual([rf,sg,msl].map(p=>[displayMeters(p.effectiveRange),displayMeters(p.maxRange)]),[[320,460],[140,215],[380,580]]);
  assert.ok(Math.abs(rf.maxRange-460/3)<1e-9);
  assert.equal(displayMeters(msl.trackingRange),435);
});

test('SH-05: an omnidirectional just guard takes 95% less and returns 400 EN once; the rest of the guard 60% less',()=>{
  const {run}=fixture({ls:'sh-05'}),a=run.actor,g=catalog['sh-05'].guard;
  const blow=(from)=>{const hp=a.hp;run.hit(a,2000,0,'enemy',center(a),1,'beam',from);const lost=hp-a.hp;a.hp=a.maxHp;return lost;};
  const behind={x:a.x,y:a.y+a.center,z:a.z+20};
  const open=blow(behind);
  assert.ok(open>0);
  a.en=1000;
  assert.ok(run.releaseRound(3));
  assert.equal(run.playerGuard,g);
  const just=blow(behind);
  assert.ok(Math.abs(just/open-g.justDamage)<.02,`just guard ${just}/${open}`);
  assert.equal(a.en,1400,'+400 EN');
  blow(behind);assert.equal(a.en,1400,'once per guard');
  run.guardUntil=run.time+g.seconds-g.initial-.05;
  const late=blow(behind);
  assert.ok(Math.abs(late/open-g.allDamage)<.02,`late guard ${late}/${open}`);
  run.guardUntil=run.time-.01;
  assert.equal(blow(behind),open,'no guard');
});

test('MSL-12: twelve vertical rounds lean alternately to both sides of the target line and all track it',()=>{
  const {run,contact,step,shots}=fixture({rs:'msl-12'});
  contact('t',0,-80);
  step(1);assert.equal(run.target?.id,'t');
  step(frames(3.2));
  assert.equal(run.mounts[2].auto.n,12);
  run.releaseSalvo(2,run.frame.weapons[2]);
  step(frames(1.2));
  assert.equal(shots.length,12);
  const sides=shots.map(s=>Math.sign(s.launch.vx));
  assert.ok(shots.every(s=>s.launch.vy>Math.hypot(s.launch.vx,s.launch.vz)),'every round leaves climbing');
  assert.ok(sides.every((s,i)=>s!==0&&(i===0||s===-sides[i-1])),'alternating sides '+sides.join(''));
  assert.ok(shots.every(s=>s.target==='t'));
});

test('CR-09, AR-07, ATT-S1 and TPS-14 use the engine fields; every TPS-14 build stays under the speed ceiling',()=>{
  const base=frameStats({}),core=frameStats({core:'cr-09'});
  assert.equal(core.ap,base.ap+4300);
  assert.ok(Math.abs(core.boostCost-100/122)<1e-9&&Math.abs(core.output-1.22)<1e-9);
  assert.ok(Math.abs(frameStats({arms:'ar-07'}).tracking-baseFcs.handling*1.52)<1e-9);
  const fcs=frameStats({fcs:'att-s1'});
  assert.deepEqual(fcs.fcs.aim,{near:88,mid:88,far:88});assert.equal(fcs.missileLock,.8);
  for(const legs of [null,'rj-01','lg-03','kv-01','qd-01','tk-07'])for(const core of [null,'cr-02','cr-09']){
    const p=freshProfile();Object.assign(p.assembly,{booster:'tps-14',legs,core});
    const f=outfit(p);
    assert.ok(f.speed<=21.70+1e-9&&f.assaultSpeed<=43.40+1e-9&&f.qb.speed<=43.40+1e-9,`${legs}/${core}`);
  }
});

test('C-01 core: the first chapter 10 clear pays +100 B once and the debrief names it',()=>{
  const p=profile();
  assert.ok(settle(p,{contractId:10,id:'c01-a',net:500000,score:90,grade:'A'}));
  assert.equal(p.b,1775);
  assert.ok(settle(p,{contractId:10,id:'c01-b',net:500000,score:90,grade:'A'}));
  assert.equal(p.b,1775,'no second payment');
  const debrief=chapterDef(10).debrief;
  assert.deepEqual(debrief.rows,[{label:'C-01 잔해 코어',first:'+100 B',repeat:'이미 획득'}]);
  assert.ok(debrief.unlockLine.includes('C-01 코어 +100B'));
});

test('C-01 core on the settlement screen: the first win shows the row, the banner and 누적 B with the 100 B',()=>{
  const stage=edition.stages.find(s=>s.episode===10);
  const show=p=>{
    const store=new Map([[saveKey,JSON.stringify(p)]]);
    const app=edition.open({getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)},false,()=>{});
    const ledger={id:'c01-screen',contractId:10,score:90,grade:'A',ratings:[1,1,1,1],par:1200,time:600,kills:80,
      gross:600000,base:520000,bonus:80000,bounty:0,ammo:0,repair:0,net:600000,town:45000,allies:35000};
    const report={won:true,summary:[{label:'시간',value:'1'},{label:'격파',value:'2'},{label:'피해',value:'3'},{label:'획득',value:'4'}],
      details:[{label:'a',value:'1'}]};
    app.report(report,{stage,ledger,frame:{repairKits:3},actor:{repair:1},receivedAttacks:[]});
    return report;
  };
  const first=show(profile()),row=r=>[...r.settlement.payout,...r.settlement.review].find(x=>x.label==='C-01 잔해 코어');
  assert.equal(row(first)?.value,'+100 B');
  assert.ok(first.settlement.banners.includes('C-01 코어 +100B'));
  assert.equal(first.settlement.payout.find(x=>x.label==='누적 B').value,'1,775 B');
  const repeat=show(profile(true));
  assert.equal(row(repeat)?.value,'이미 획득');
  assert.deepEqual(repeat.settlement.banners,[]);
});
