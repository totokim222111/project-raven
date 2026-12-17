import test from 'node:test';
import assert from 'node:assert/strict';
import {bossArmor,bossTraits,traitAttributes} from '../dist/src/raven/boss-combat.mjs';
import {bossTraitRows,traitChips} from '../dist/src/raven/hangar.mjs';
import {stages} from '../dist/src/raven/missions.mjs';
import {stage6} from '../dist/src/raven/stage06.mjs';
import {relayArena} from '../dist/src/raven/stage03.mjs';
import {arenaRoster} from '../dist/src/raven/script.mjs';
import {ContractSortie,outfit,bossScanSeconds} from '../dist/src/raven/sortie.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';

// ACTION-3c. Boss traits are generated from the armor, tier and style tables the fight reads.
const vocabulary=new Set(['실탄','폭발','에너지','충격','내성','취약','근거리','중거리','원거리','고기동','고정','돌진','방패']);
const words=text=>text.split(/[ ·]+/).filter(Boolean);

test('boss traits follow bossArmor thresholds and use the UI vocabulary only',()=>{
  for(const [key,armor] of Object.entries(bossArmor)){
    const t=bossTraits({type:key});
    assert.deepEqual(t.resist,traitAttributes.filter((_,i)=>armor[i]<=.90+1e-9),key);
    assert.deepEqual(t.weak,traitAttributes.filter((_,i)=>armor[i]>=1.10-1e-9),key);
    for(const [,text] of traitChips(t))for(const word of words(text))assert.ok(vocabulary.has(word),key+' '+word);
  }
});

test('no damage attribute is the weakness of more than 40% of the bosses',()=>{
  const keys=Object.keys(bossArmor),counts={};
  for(const key of keys)for(const w of bossTraits({type:key}).weak)counts[w]=(counts[w]??0)+1;
  for(const [attribute,count] of Object.entries(counts))assert.ok(count/keys.length<=.40,attribute+' '+count+'/'+keys.length);
});

test('every campaign contract card lists one trait line per boss',()=>{
  for(const stage of stages){
    const rows=bossTraitRows(stage);
    assert.ok(rows.length>0,stage.id);
    assert.equal(new Set(rows.map(row=>row.key)).size,rows.length,stage.id);
  }
  assert.deepEqual(bossTraitRows(stages.find(s=>s.episode===2)).map(row=>row.key).sort(),['alpaca','koala','vicuna']);
  const border=bossTraitRows(stage6);
  assert.ok(border.find(row=>row.key==='hyperclova').shield);
});

test('a scan press shows the boss traits for six seconds',()=>{
  const r=new ContractSortie(relayArena(arenaRoster.find(e=>e.rank===13)),outfit(freshProfile()));
  for(let i=0;i<600&&r.arenaCountdown;i++)r.step(idleInput(),1/60);
  assert.ok(r.bossScanReady&&r.units.some(u=>u.id==='muse'));
  r.step({...idleInput(),scan:true},1/60);
  assert.ok(r.bossScan&&r.bossScan.rows.some(row=>row.id==='muse'&&row.weak.includes('에너지')));
  assert.ok(Math.abs(r.bossScan.until-r.bossScan.at-bossScanSeconds)<1e-9);
  assert.ok(r.drain().some(e=>e.type==='bossScan'&&e.ids.includes('muse')));
});
