import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import edition from '../dist/src/raven/edition.mjs';
import {catalog} from '../dist/src/raven/parts.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {ContractSortie,outfit} from '../dist/src/raven/sortie.mjs';
import {partComparison,partList} from '../dist/src/raven/parts-bench.mjs';
import {ContractRadio} from '../dist/src/raven/radio.mjs';
import {radioArt} from '../dist/src/raven/portraits.mjs';
import {portraits,radioLines} from '../dist/src/raven/script.mjs';
import {freshMount,mountReadout,restoreMount} from '../dist/src/engine/armament.mjs';
import {stageTransmission} from '../dist/src/engine/radio-voice.mjs';

const doubledHands=new Set(['cot-01','tr-03','pl-01','ln-01','sg-03','rl-04','bz-05','pl-03','gl-01','bz-08','rg-01','sg-05','sn-02','sn-04','hyb-01','pl-07','rl-07','bz-12','pl-09','rl-09','sg-07','sn-06']);
const handWeapons={
  'tk-01':[360,28,1.55,26],'fl-02':[540,45,1.55,18],'cot-01':[36,0,0,140],
  'tr-03':[24,0,0,290],'tk-04':[360,30,1.55,32],'pl-01':[84,0,0,130],
  'gs-01':[480,40,1.4,21],'ln-01':[144,12,1.6,85],'lz-02':[72,0,0,140],
  'smg-02':[672,56,1.45,15],'gt-01':[1300,0,0,13],'sg-03':[48,1,1.5,190],'cp-01':[280,0,0,69],
  'rl-04':[120,10,2.9,135],'bz-05':[30,3,3.2,350],
  'pl-03':[72,0,0,185],'mg-04':[360,36,1.7,43],
  'gl-01':[24,0,0,390],'mg-06':[880,160,2.4,20],
  'bz-08':[24,0,0,430],'rg-01':[40,0,0,320],
  'rf-08':[240,24,1.7,62],'sg-05':[40,1,1.25,230],
  'sn-02':[36,0,0,330],'pl-05':[800,100,2,22],'sn-04':[32,0,0,360],'hyb-01':[120,12,1.8,90],
  'shu-01':[96,8,1.9,120],'knt-09':[600,60,2,24],
  'pl-07':[72,0,0,210],
  'rl-07':[40,0,0,360],'mg-08':[300,30,1.6,40],
  'emp-01':[60,0,0,150],'bz-12':[24,2,2.8,440],
  'pl-09':[72,0,0,240],'rl-09':[32,2,3.3,390],
  // S18/19-D
  'wh-01':[360,30,1.7,45],'sg-07':[48,4,2.4,250],'sn-06':[24,0,0,480],
  // S20-D
  'rs-01':[300,30,1.8,70]
};

test('both hands receive the authored reserve and show that reserve in the HUD and menus',()=>{
  const p=freshProfile();
  assert.deepEqual(Object.values(catalog).filter(part=>part.capacity>0&&part.allowed.includes('ra')&&part.id!=='rf-05').map(part=>part.id).sort(),
    Object.keys(handWeapons).sort());
  p.inventory.push(...Object.keys(handWeapons).filter(id=>!p.inventory.includes(id)));
  for(const [id,[total,loaded,reload,fee]] of Object.entries(handWeapons)){
    const former=2*total-loaded;
    const reserve=(doubledHands.has(id)?former*2:former)-loaded;
    p.assembly.ra=p.assembly.la=id;
    const frame=outfit(p);
    for(const [i,slot] of ['ra','la'].entries()){
      const w=frame.weapons[i],mount=freshMount(w);
      assert.deepEqual([w.capacity,w.magazine,w.reload??0,w.part.fee],[reserve+loaded,loaded,reload,fee],id);
      assert.equal(mountReadout(w,mount).ammo,loaded?loaded+'/'+reserve:String(reserve),id);
      for(const mode of ['assembly','shop']){
        const row=partList(p,mode,slot).find(row=>row.id===id);
        // DISPLAY-SCALE: a weapon without a magazine shows its reserve as the total rounds row (총탄수).
        const stats=partComparison(p,mode,slot,row).stats;
        assert.equal(stats.find(spec=>spec.key===(loaded?'reserve':'capacity')).after,reserve,id);
        assert.equal(stats.find(spec=>spec.key==='capacity').after,reserve+loaded,id);
      }
    }
  }
});

test('shoulder stock doubles for grenades, missiles and rail weapons; melee and per-round cost remain unchanged',()=>{
  const unchanged={'lr-01':48,'gr-01':0,'agt-01':0,'fm-01':0,'jb-01':0,'jb-02':0,'jb-03':0,'jb-04':0,'jb-05':0,
    'sh-02':0,'jb-08':0,'fm-02':0,'sh-04':0,'lr-05':32};
  for(const [id,capacity] of Object.entries(unchanged)){
    assert.equal(catalog[id].capacity,capacity,id);
    assert.equal(catalog[id].previousCapacity,undefined,id);
  }
  const p=freshProfile();p.assembly.la='cot-01';
  const r=new ContractSortie(edition.stages[1],outfit(p));
  assert.equal(r.ledger.ammo,0);
  r.releaseRound(0);r.releaseRound(1);
  // WEAPON-CLASS: a guided pod fires the salvo its charge dealt (here four rounds, as if fully charged).
  r.mounts[2].salvoRelease=Array(4).fill('charged-contact');r.releaseRound(2);
  assert.equal(r.stats.ammunition,26+140+4*85);
  assert.equal(r.ledger.ammo,r.stats.ammunition);
  assert.deepEqual(r.shots,[1,1,1,0]);
  assert.equal(r.mounts[2].remaining,236);
  assert.equal(r.mounts[1].remaining,143);
});

test('restoring an old checkpoint adds the new reserve once while preserving the loaded magazine',()=>{
  const weapon=outfit(freshProfile()).weapons[0];
  const saved={remaining:340,loaded:8,cool:0,duration:0,mode:'ready'};
  const mount=restoreMount(weapon,saved);
  assert.equal(mount.remaining,672);
  assert.equal(mount.loaded,8);
  assert.equal(mount.stockCapacity,692);
  assert.deepEqual(restoreMount(weapon,mount),mount);
  const depleted=restoreMount(weapon,{remaining:0,loaded:0,mode:'empty'});
  assert.equal(depleted.remaining,332);
  assert.equal(depleted.mode,'reload');
  assert.equal(depleted.cool,weapon.reload);
});

test('the authored expression arrives in the ally or enemy packet with its selected atlas rectangle',()=>{
  const run={stage:edition.stages[1],time:0};
  const crops=[];
  for(const [id,team,face,mood] of [
    ['s02-t06','enemy','raven-alpaca','laugh'],['s02-t10','enemy','raven-alpaca','attack'],
    ['s02-t15','ally','raven-copilot','smile']
  ]){
    const channel=new ContractRadio(run);
    channel.event({type:'radio',...stageTransmission(run.stage,id)},run);
    channel.advance(0);
    const call=channel.onAir;
    assert.deepEqual([call.team,call.face,call.mood],[team,face,mood]);
    assert.equal(call.crop,portraits.tiles[face+'--'+mood]);
    if(call.crop)crops.push(call.crop);
  }
  assert.equal(new Set(crops).size,crops.length);
});

test('the atlas contains only available dialogue combinations and keeps safe defaults for other lines',()=>{
  const available=new Set(JSON.parse(readFileSync(new URL('./portrait-moods.json',import.meta.url),'utf8')));
  const packaged=new Set(portraits.defaults);
  const pairs=new Set(radioLines.filter(line=>line.mood&&packaged.has(line.face)).map(({face,mood})=>face+'--'+mood));
  assert.deepEqual(Object.keys(portraits.tiles).sort(),[...pairs].filter(key=>available.has(key)).sort());
  for(const [id,face] of Object.entries({
    t07:'raven-spam',t08:'survivor',t09:'raven-clippy',t10:'raven-saw-shrimp',t12:'deckhand',
    'ace-down':'raven-saw-shrimp','s02-t02':'raven-derived-llama','s04-t09':'raven-demis'
  }))assert.equal(radioLines.find(line=>line.id===id).face,face);
  assert.deepEqual(radioArt('서술자','raven-narrator','default'),{image:null});
  assert.deepEqual(radioArt('실버핸드','raven-handler','smile'),{image:'./assets/radio/raven-handler.webp'});
  for(const face of packaged)assert.deepEqual(radioArt('',face,'absent'),{image:'./assets/radio/'+face+'.webp'});
});

test('all Act 1 voiced speakers resolve to packaged portraits or the two intentional signal slots',()=>{
  for(const line of radioLines){
    const channel=new ContractRadio({stage:edition.stages[(line.stage??1)-1]});
    const art=channel.portrait(line.speaker,line.face,line.mood);
    if(line.voice==='silverhand'||line.voice==='narrator'){
      assert.ok(art.image===null||art.image.endsWith('/raven-handler.webp'),line.id);
      continue;
    }
    assert.ok(art.image&&!art.image.endsWith('/raven-handler.webp'),line.id);
    assert.ok(existsSync(new URL(art.image,new URL('../dist/',import.meta.url))),line.id);
    if(line.face.startsWith('raven-'))assert.ok(portraits.defaults.includes(line.face),line.id);
    if(line.voice==='fieldnet')assert.deepEqual(art,radioArt('항만 경비망','raven-spam','default'));
  }
});
