import test from 'node:test';
import assert from 'node:assert/strict';
import {helmetVitals,helmetMount} from '../dist/src/ui/helmet.mjs';
import {freshProfile} from '../dist/src/raven/profile.mjs';
import {outfit} from '../dist/src/raven/sortie.mjs';
function canvas(rows){
  return new Proxy({fillText:(value,x,y)=>rows.push({value,x,y})},{get:(t,k)=>t[k]??(()=>{})});
}
test('XR cockpit | quick boost reserve follows the fitted drive, low energy and the hover latch',()=>{
  const pilot=freshProfile(),rows=[],c=canvas(rows),costs=new Set();
  for(const drive of [null,'tps-06','tps-08','tps-14','tps-18']){
    pilot.assembly.booster=drive;
    const frame=outfit(pilot),cost=frame.qb.cost;
    costs.add(cost);
    const actor={hp:4733,maxHp:frame.ap,maxEn:frame.en,repair:2,stability:800,impact:95};
    for(const en of [actor.maxEn,cost*2,cost*2-.1,cost-.15,0]){
      rows.length=0;actor.en=en;actor.hovering=false;
      helmetVitals(c,{actor,frame});
      assert.equal(rows.find(t=>t.x===568).value,''+Math.floor(en/cost));
      assert.ok(rows.some(t=>t.value==='04733'));
      rows.length=0;actor.hovering=true;
      helmetVitals(c,{actor,frame});
      assert.ok(rows.some(t=>t.value==='HOV'));
    }
  }
  assert.ok(costs.size>1);
});
test('XR cockpit | the forward figure switches from live magazine to reload seconds',()=>{
  const rows=[],c=canvas(rows),lever={x:510,y:300,side:1,top:false};
  helmetMount(c,lever,{magazine:28},{loaded:25,remaining:367},{ammo:'25/342'},1,false,0);
  helmetMount(c,lever,{magazine:28},{loaded:0,remaining:342,cool:.532},{ammo:'0/342'},.6,true,0);
  assert.deepEqual(rows.map(t=>t.value),['25','0.6s']);
});
