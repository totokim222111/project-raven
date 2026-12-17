import test from 'node:test';
import assert from 'node:assert/strict';
import edition from '../dist/src/raven/edition.mjs';
import {freshProfile,saveKey} from '../dist/src/raven/profile.mjs';
import {catalog,partTypes,partSummary,damageAttribute,damageAttributes} from '../dist/src/raven/parts.mjs';
import {launchCheck} from '../dist/src/raven/parts-bench.mjs';
import {bossArmor,bossArmorFor} from '../dist/src/raven/boss-combat.mjs';

// ACTION-3d. Weapon data: one attribute for the label and the boss resistance, an EN load on every
// weapon, notes written from the numbers, and an over-budget old save that still opens.
const weapons=Object.values(catalog).filter(p=>p.kind&&p.kind!=='shield');
const categories={근접:['blade','pile','lance','lash','wave'],지원:['orbit','familiar']};

test('every weapon shows the same attribute the boss resistance reads',()=>{
  const boss={type:'claude',bossBalance:{tier:4}};
  for(const p of weapons){
    const shown=partTypes[p.id].attribute,attribute=damageAttributes[damageAttribute(p)];
    if(damageAttributes.includes(shown))assert.equal(shown,attribute,p.id);
    else assert.ok(categories[shown]?.includes(p.kind),p.id+' '+shown);
    assert.equal(bossArmorFor(boss,p).damage,bossArmor.claude[damageAttribute(p)],p.id);
  }
  assert.equal(partTypes['api-6'].attribute,'폭발');
});

test('every weapon and shield carries an EN load',()=>{
  for(const p of Object.values(catalog).filter(p=>p.kind))assert.ok(p.load>0,p.id);
});

test('weapon notes are written from the current numbers',()=>{
  const n=v=>Math.round(v).toLocaleString('en-US');
  const expect={
    'rl-04':p=>[n(p.damage),n(p.charged),n(p.impact),n(p.chargedImpact)],
    'lr-03':p=>[n(p.damage),n(p.charged),n(p.effectiveRange*3)],
    'rf-05':p=>[n(p.damage),n(p.impact),n(p.capacity)],
    'msl-10':p=>[n(p.damage),String(p.burst)],
    'gt-01':p=>[n(p.damage),n(p.impact)],
    'jb-04':p=>[n(p.damage),n(p.impact)],
    'jb-06':p=>[n(p.charged),n(p.chargedImpact)],
    'sg-03':p=>[n(p.damage),String(p.reload)],
  };
  for(const [id,values] of Object.entries(expect)){
    const p=catalog[id];
    for(const value of values(p))assert.ok(p.note.includes(value),id+' '+value+' '+p.note);
    assert.equal(partSummary(p),p.note);
  }
  for(const p of Object.values(catalog))assert.equal(typeof p.note==='function',false,p.id);
});

test('an old save over the EN budget still opens and the hangar shows the usual EN warning',()=>{
  const part=catalog['lr-05'],load=part.load;
  part.load=3000;
  try{
    const p={...freshProfile(),credits:500000,b:120,clearedStages:[1,2,3,4,5,6,7,8],
      inventory:[...freshProfile().inventory,'lr-05']};
    p.assembly={...p.assembly,ls:'lr-05'};
    const memory=new Map([[saveKey,JSON.stringify(p)],['project-raven.flight.super-ai-wars.gulf-sortie.v1',JSON.stringify({frame:'luna',quality:'low'})]]);
    const db={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
    const app=edition.open(db,false,()=>{}),hangar=app.hangar;
    const env={xr:false,now:()=>0,reduced:()=>true,busy:()=>false,cue(){},draw(){},pulse(){},parked:()=>false,launch(){},settings(){}};
    hangar.unified=true;
    hangar.submit({action:'section/assembly',source:'pad'},env);
    const saved=JSON.parse(memory.get(saveKey));
    assert.equal(saved.assembly.ls,'lr-05');
    const check=launchCheck(saved);
    assert.equal(check.energy,true);
    assert.match(check.reason,/EN 출력 .+ 초과/);
    assert.match(hangar.card().equipment.overload,/EN 출력 .+ 초과/);
  }finally{part.load=load;}
});
