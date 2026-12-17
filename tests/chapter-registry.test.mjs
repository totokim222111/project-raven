// COMMON-0: the chapter registry (src/chapters.json), the shared settlement/unlock functions, the shop tier
// table and the arena generator. Chapters 1-8 must settle, unlock, save and show exactly as before the registry
// (tests/chapter-golden.json was written by chapter-golden-probe.mjs against the 1397ff6d release).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {chapterProbe} from './chapter-golden-probe.mjs';
import edition from '../dist/src/raven/edition.mjs';
import {arenaRoster,chapterRegistry,contracts,mails} from '../dist/src/raven/script.mjs';
import {applyUnlocks,arenaAvailable,bountyLimits,chapterDef,chapterOpen,chapterPreview,chapterReport,chapters,freshProfile,
  loadProfile,partForSale,saveKey,settle,upgrade,upgradeCap} from '../dist/src/raven/profile.mjs';
import {catalog,shopParts,shopTiers,secondShop,thirdShop,fourthShop,fifthShop,sixthShop,seventhShop,eighthShop,ninthShop,tenthShop,eleventhShop,twelfthShop,thirteenthShop,fourteenthShop,fifteenthShop,sixteenthShop,seventeenthShop,eighteenthShop,nineteenthShop,twentiethShop} from '../dist/src/raven/parts.mjs';
import {bossArmor,bossBalance,bossTraits} from '../dist/src/raven/boss-combat.mjs';
import {arenaBuilders,generatedArena} from '../dist/src/raven/arena-generator.mjs';
import {borderArena,stage6} from '../dist/src/raven/stage06.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
import {center} from '../dist/src/engine/space.mjs';

const root=new URL('../',import.meta.url);
const source=JSON.parse(readFileSync(new URL('src/chapters.json',root),'utf8'));
const radio=JSON.parse(readFileSync(new URL('src/radio.json',root),'utf8'));
const counter=JSON.parse(readFileSync(new URL('tools/counter-loadouts.json',root),'utf8'));
const rawArena=JSON.parse(readFileSync(new URL('src/arena.json',root),'utf8'));
const playable=chapters.filter(c=>c.module);

test('chapters 1-8 settle, unlock, load, sell and show byte for byte as before the registry',async()=>{
  const golden=JSON.parse(readFileSync(new URL('chapter-golden.json',import.meta.url),'utf8'));
  const now=await chapterProbe(new URL('dist/',root).href);
  for(const key of Object.keys(golden))assert.deepEqual(now[key],golden[key],key);
  assert.equal(JSON.stringify(now),JSON.stringify(golden));
});

test('the registry has 30 chapters and the build ships it unchanged',()=>{
  assert.deepEqual(chapterRegistry,source);
  assert.deepEqual(chapters.map(c=>c.number),Array.from({length:30},(_,i)=>i+1));
  assert.deepEqual(chapters.map(c=>c.act),contracts.map(c=>c.act));
  assert.deepEqual(chapters.map(c=>c.id),chapters.map(c=>'stage'+String(c.number).padStart(2,'0')));
  // A chapter is playable exactly when its registry entry names a module.
  assert.deepEqual(edition.stages.map(s=>s.episode),playable.map(c=>c.number));
  assert.deepEqual(playable.map(c=>c.number),[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]);
});

test('every playable chapter fills the fields the game, the build and the checks read',()=>{
  const tiers=new Set(shopTiers.map(t=>t.tier));
  const ranks=new Set(rawArena.filter(e=>!Array.isArray(e)).map(e=>e.rank));
  for(const c of playable){
    const tag='chapter '+c.number;
    assert.ok(c.type&&c.export&&c.art?.key&&existsSync(new URL('assets/art/raven-stage'+String(c.number).padStart(2,'0')+'.webp',root)),tag+' art');
    if(c.art.briefing)assert.ok(existsSync(new URL('assets/art/raven-stage'+String(c.number).padStart(2,'0')+'-briefing.webp',root)),tag+' briefing');
    if(c.structures)assert.ok(c.structures.glb.startsWith('assets/models/structures/')&&c.structures.flag,tag+' structures');
    // Radio: the registry ids are the chapter's rows of radio.json, in order.
    const prefix=c.number===1?null:'s'+String(c.number).padStart(2,'0')+'-';
    assert.deepEqual(c.radio.ids,radio.filter(t=>prefix?t.id.startsWith(prefix):!/^s\d\d-/.test(t.id)).map(t=>t.id),tag+' radio');
    assert.equal(c.radio.bank,c.act,tag+' bank');
    if(c.radio.test)assert.ok(existsSync(new URL('tests/'+c.radio.test,root)),tag+' radio test');
    // Settlement: par, bounty ceiling, rows and goals.
    assert.ok(c.settlement.par>0&&bountyLimits[c.number]===c.settlement.bountyLimit,tag+' settlement');
    for(const [key,count] of c.settlement.goals)assert.ok(c.settlement.rows.some(r=>r.key===key&&(count==null||r.count)),tag+' goal '+key);
    // Unlocks point at things that exist.
    assert.ok(tiers.has(c.unlocks.shop)||c.unlocks.shop===1,tag+' shop tier');
    for(const rank of c.unlocks.arena)assert.ok(ranks.has(rank),tag+' arena '+rank);
    for(const id of c.unlocks.mails)assert.equal(mails.find(m=>m.id===id)?.after,c.id,tag+' mail '+id);
    for(const flag of [...c.unlocks.flags,...c.unlocks.exact,...c.unlocks.conditional.map(u=>u.flag),...c.unlocks.branches.flatMap(b=>b.flags)])
      assert.ok(Object.hasOwn(freshProfile().unlocks,flag),tag+' unlock flag '+flag);
    assert.ok(c.debrief&&c.hangar?.sponsor,tag+' debrief/hangar');
    // Every boss of the chapter has its balance row, armor row and player-facing traits.
    for(const [boss,row] of Object.entries(c.bossBalance)){
      assert.equal(bossBalance.campaign[c.number][boss],row,tag+' balance '+boss);
      assert.ok(bossArmor[boss]&&bossTraits({type:boss})?.range,tag+' armor/traits '+boss);
    }
    assert.equal(Object.keys(bossBalance.campaign[c.number]).length,Object.keys(c.bossBalance).length);
    if(c.checks.counterLoadout)assert.ok(counter.campaign[c.number],tag+' counter loadout');
  }
  for(const m of mails)assert.ok(chapterDef(Number(m.after.slice(5)))?.unlocks?.mails.includes(m.id),'mail '+m.id);
});

test('filling a chapter entry is enough for settlement, unlocks and the sortie gate',()=>{
  // S9-A: chapter 9 is filled now; S10-A: chapter 10 too; S11-A: chapter 11 too; S12-A: chapter 12 too,
  // so the next empty entry carries the same proof (MERGE-S12: both 11 and 12 are filled in the merged tree);
  // S13-A: chapter 13 is filled too, the proof moves to 14. S14: chapter 14 too, the proof moves to 15.
  // MERGE-S15: chapter 15 is filled too, the proof moves to 16. S16: chapter 16 too, the proof moves to 17.
  // MERGE-S17: chapter 17 is filled too, the proof moves to 18. MERGE-S18: chapter 18 too, the proof moves to 19.
  // MERGE-S19: chapter 19 too, the proof moves to 20. MERGE-S20: chapter 20 too, the proof moves to 21.
  const nine=chapterDef(21),saved=structuredClone(nine);
  try{
    Object.assign(nine,{
      settlement:{par:1000,bountyLimit:60000,rows:[{key:'pods',flag:'pods',amount:7000,count:true},{key:'bridge',flag:'bridge',amount:30000}],
        goals:[['pods',2],['pods',4],['bridge']]},
      record:{bridgeTaken:'bridge'},
      unlocks:{flags:['arenaA04DeepseekPreview'],exact:[],conditional:[],branches:[],shop:21,arena:[],mails:[],contracts:[22],passives:[],fm:[]}});
    const run={id:'twenty-one-1',flags:{pods:3,bridge:true},stats:{ap:10000,repairKits:3},p:{ap:10000,kits:3},bounty:90000,ammoCost:1000,time:500,kills:30};
    const r=chapterReport(21,run);
    assert.deepEqual([r.contractId,r.base,r.bonus,r.bounty,r.pods,r.bridge,r.par],[21,contracts[20].baseCR,51000,90000,21000,30000,1000]);
    assert.deepEqual(r.ratings[3],2/3);
    const p=freshProfile();
    assert.equal(chapterOpen(p,21),false);
    assert.equal(settle(p,r),false);
    p.clearedStages=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20];
    assert.equal(chapterOpen(p,21),true);assert.equal(chapterPreview(p,22),false);
    assert.equal(settle(p,r),true);assert.equal(chapterPreview(p,22),true);
    assert.ok(p.clearedStages.includes(21)&&p.unlocks.arenaA04DeepseekPreview&&p.contracts[21].bridgeTaken===true);
    assert.equal(p.credits,r.net);
  }finally{
    for(const key of Object.keys(nine))delete nine[key];
    Object.assign(nine,saved);
  }
});

test('the frame ceiling follows the voyage, with a one-time refund of valid old purchases',()=>{
  const at=(loopCount,clearedStages=[])=>upgradeCap({loopCount,clearedStages});
  assert.deepEqual([at(1),at(1,[12,21,30]),at(2),at(3),at(4)],[8,8,12,16,16]);
  const p={...freshProfile(),b:100000,up:{atk:8,def:7,hp:0}};
  for(const cap of [8,12,16]){
    p.up.atk=cap;p.up.def=cap-1;
    assert.equal(upgrade(p,'atk'),false);assert.equal(upgrade(p,'def'),true);assert.equal(p.up.def,cap);
    assert.equal(upgradeCap(p,'repair'),5);assert.equal(upgradeCap(p,'kits'),2);p.loopCount++;
  }
  const load=save=>loadProfile({getItem:k=>k===saveKey?JSON.stringify(save):null});
  const old=load({version:6,clearedStages:[12],up:{atk:24,def:25,hp:3},b:37});
  assert.deepEqual(old.up,{atk:8,def:0,hp:3});assert.equal(old.b,1637);
  assert.equal(load(old).b,1637);
  assert.deepEqual(load({version:6,loopCount:3,up:{atk:17,def:20,hp:3}}).up,{atk:16,def:16,hp:3});
});

test('C-9: one shop tier table feeds the old exports, the catalog and the sale gate',()=>{
  assert.deepEqual(shopTiers.map(t=>t.tier),Array.from({length:23},(_,i)=>i+2));
  assert.deepEqual(shopTiers.map(t=>t.chapter),shopTiers.map(t=>t.tier));
  const exported=[secondShop,thirdShop,fourthShop,fifthShop,sixthShop,seventhShop,eighthShop,ninthShop,tenthShop,eleventhShop,twelfthShop,thirteenthShop,fourteenthShop,fifteenthShop,sixteenthShop,seventeenthShop,eighteenthShop,nineteenthShop];
  // S20-D: tier 20 holds its original's eight (FM-03 on its own A-03 flag); tiers 21-24 are empty here.
  const tier20=shopTiers.find(t=>t.tier===20);
  assert.ok(tier20.parts===twentiethShop&&twentiethShop.length===8&&twentiethShop.every(p=>p.tier===20)&&tier20.gate==='cleared');
  // S9-D: tiers 2-8 carry ten parts each, tier 9 the original's eight; tier 9 keeps the default chapter gate.
  // S10-D: tier 10 (chapter 10 clear) holds the tenth-tier eight on the same gate; the later tiers are still empty.
  // S11/12-D: tiers 11 and 12 hold their originals' eight each on the same gate.
  // S13-D: tier 13 holds its original's eight on the same gate.
  // S14-D: tier 14 holds its original's eight on the same gate.
  // S15-D: tier 15 holds its original's eight on the same gate.
  // S16-D: tier 16 holds its original's eight on the same gate.
  // S17-D: tier 17 holds its original's eight on the same gate.
  // S18/19-D: tier 18 holds its original's eight and tier 19 its original's six on the same gate; tiers 20-24 are still empty.
  exported.forEach((list,i)=>{assert.equal(list,shopTiers[i].parts);assert.ok(list.length===(i===17?6:i>=7?8:10)&&list.every(p=>p.tier===i+2));});
  assert.equal(shopTiers[7].gate,'cleared');assert.equal(shopTiers[8].gate,'cleared');
  assert.ok(shopTiers.slice(9,18).every(t=>t.gate==='cleared'));
  assert.ok(shopTiers.slice(18).every(t=>(t.tier===20||t.parts.length===0)&&t.gate==='cleared'));
  assert.deepEqual(shopParts().map(p=>p.id),[...exported.flat(),...twentiethShop].map(p=>p.id));
  for(const p of shopParts())assert.equal(catalog[p.id],p);
  // A part added to tier 9 is sold once chapter 9 is cleared (no other edit).
  const tier9=shopTiers.find(t=>t.tier===9),part={id:'probe-9',tier:9,price:1};
  tier9.parts.push(part);
  try{
    assert.equal(partForSale({clearedStages:[1,2,3,4,5,6,7,8],unlocks:{},contracts:{}},part),false);
    assert.equal(partForSale({clearedStages:[1,2,3,4,5,6,7,8,9],unlocks:{},contracts:{}},part),true);
    assert.ok(shopParts().includes(part));
  }finally{tier9.parts.pop();}
});

test('C-10: arena rows name their builder; pending rows stay out of the game',()=>{
  const open=rawArena.filter(e=>!e.pending),pending=rawArena.filter(e=>e.pending);
  // S11/12-D: C-14 Exaone opened (builder 'exaone'). S13-D: B-09 GLM and B-08 Kimi opened (builders 'glm', 'kimi').
  // S14-D: B-07 MiniMax opened (builder 'minimax').
  // S18/19-D: A-04 DeepSeek opened (builder 'deepseek'). S20-D: A-03 Grok opened (builder 'grok'); two rows wait.
  assert.equal(rawArena.length,20);assert.equal(pending.length,2);
  assert.deepEqual(arenaRoster.map(e=>e.rank),open.map(e=>e.rank));
  for(const e of open){assert.ok(arenaBuilders[e.builder],String(e.rank));assert.deepEqual(bossBalance.arena[e.rank],e.balance);}
  assert.deepEqual(Object.keys(bossBalance.arena).sort(),open.map(e=>String(e.rank)).sort());
  assert.deepEqual(pending.map(e=>e.rank),[2,1]);
  for(const e of pending){
    assert.ok(e.builder==='generated'&&Number.isInteger(e.opensAfter)&&e.b>0&&e.unlock,String(e.rank));
    assert.equal(arenaAvailable({...freshProfile(),clearedStages:[1,2,3,4,5,6,7,8]},e.rank),false);
  }
  assert.deepEqual(pending.filter(e=>e.generator?.format==='double').map(e=>e.rank),[2,1]);
});

test('C-10: a generated single duel reuses the chapter boss exactly like its authored builder',()=>{
  const entry={...arenaRoster.find(e=>e.rank===11),builder:'generated',generator:{format:'single',rounds:[{chapter:6,boss:'mistral',hooks:['pilot','damage','event']}]}};
  const authored=borderArena(entry,55000),made=generatedArena(entry,55000);
  for(const key of ['episode','arenaRank','place','title','reward','limits','win','engagement','winLabel','optional','briefing','openingArt'])
    assert.deepEqual(made[key],authored[key],key);
  assert.deepEqual(made.blocks,authored.blocks);
  assert.deepEqual(made.waves,authored.waves);
  assert.deepEqual(made.enemies,authored.enemies);
  for(const hook of ['pilot','damage','event'])assert.equal(made.mission[hook]===undefined,false,hook);
  assert.equal(made.mission.damage,stage6.mission.damage);assert.equal(made.mission.event,stage6.mission.event);
  assert.deepEqual(made.mission.earnings({id:'x',time:9,kills:1}),authored.mission.earnings({id:'x',time:9,kills:1}));
  assert.equal(generatedArena(entry,55000,true).reward,0);
});

test('C-10: a double duel brings the second opponent when the first falls and is won by the last',()=>{
  const row=rawArena.find(e=>e.rank===2);
  const entry={...row,pending:false,ap:12000,acs:1800,credits:200000,balance:[4,1,1,2],
    generator:{format:'double',rounds:[{chapter:7,boss:'claude',ap:9000,acs:1500},{chapter:4,boss:'gem',ap:9500,acs:1600}]}};
  const stage=generatedArena(entry,200000);
  assert.deepEqual(stage.waves.map(w=>[w.id,w.units.map(u=>u.id),w.when]),[['duel',['claude'],{start:true}],['duel-2',['gem-2'],{defeated:'claude'}]]);
  assert.deepEqual(stage.win,{defeated:'gem-2'});assert.equal(stage.arena.rounds,2);
  assert.deepEqual([stage.enemies.claude.hp,stage.enemies.gem.hp],[9000,9500]);
  const run=new ContractSortie(stage,outfit(freshProfile()));
  const tick=n=>{for(let i=0;i<n;i++)run.step(idleInput(),1/60);};
  tick(220);
  const first=run.units.find(u=>u.id==='claude');
  assert.ok(first&&!run.units.some(u=>u.id==='gem-2'));
  run.hit(first,first.maxHp*2,0,'player',center(first),1,'beam');tick(2);
  const second=run.units.find(u=>u.id==='gem-2');
  assert.ok(second&&second.hp>0&&!run.combatComplete);
  run.hit(second,second.maxHp*2,0,'player',center(second),1,'beam');tick(2);
  assert.ok(run.combatComplete);
  tick(100);
  assert.equal(run.status,'won');assert.equal(run.ledger.net,200000);
});

test('the build follows the registry: key art, briefing art and structure kits',()=>{
  for(const c of playable){
    const tag=String(c.number).padStart(2,'0');
    assert.ok(existsSync(new URL('dist/assets/art/raven-stage'+tag+'.webp',root)),tag);
    const module=readFileSync(new URL('dist/src/raven/'+c.module,root),'utf8');
    assert.ok(module.includes(c.export+".openingArt = './assets/art/raven-stage"+tag+".webp';"),tag);
    if(c.structures)assert.ok(module.includes(c.export+'.'+c.structures.flag+' = true;'),tag);
    if(c.art.briefing)assert.equal(contracts[c.number-1].briefingArt,'./assets/art/raven-stage'+tag+'-briefing.webp');
    if(c.art.briefingFromKey)assert.equal(contracts[c.number-1].briefingArt,'./assets/art/raven-stage'+tag+'.webp');
  }
  assert.deepEqual(contracts.filter(c=>c.briefingArt).map(c=>c.number),[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]);
});

test('loading rebuilds exact and conditional chapter unlocks from the cleared chapters',()=>{
  const p={...freshProfile(),clearedStages:[1,2,3,4,5,6],b:600};
  p.unlocks.arenaC=false;p.unlocks.terminalArmor=false;
  for(const c of chapters)applyUnlocks(p,c);
  assert.deepEqual([p.unlocks.arenaC,p.unlocks.arenaD,p.unlocks.dockWorkshop,p.unlocks.terminalArmor,p.unlocks.stage07Shop],[true,true,true,true,false]);
  p.clearedStages=[1,2];p.b=0;
  for(const c of chapters)applyUnlocks(p,c);
  assert.deepEqual([p.unlocks.arenaC,p.unlocks.terminalArmor],[false,false]);
});
