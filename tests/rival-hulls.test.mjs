import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
process.env.RAVEN_SERIES='return';
// Only names are read here; no picture has to load.
const blank=()=>({addEventListener(){},removeEventListener(){},setAttribute(){},style:{}});
globalThis.document??={createElementNS:blank,createElement:blank};
const {stages}=await import('../dist/src/raven/missions.mjs');
const {headline,entranceCamera,hushSeconds}=await import('../dist/src/raven/boss-hush.mjs');
const {hullCatalog,emblemCell,lineHull}=await import('../dist/src/render/rival-catalog.mjs');
const {pilotFrames}=await import('../dist/src/raven/adversaries.mjs');
const {parseHull}=await import('../dist/src/render/rival-hull.mjs');
const home=new URL('../dist/assets/flight/rivals/',import.meta.url),ids=[...new Set(Object.values(hullCatalog).map(row=>row.hull))];

test('Every named hull ships whole at three ranges, inside the headset budget',async()=>{
  const most=[28500,9200,3100];
  for(const id of ids){
    let heavy=0;
    for(const level of [0,1,2]){
      const data=await readFile(new URL(id+'-'+level+'.bin',home)),{head,geometry,pictures}=parseHull(data.buffer.slice(data.byteOffset,data.byteOffset+data.length));
      assert.equal(head.id,id);assert.ok(head.indices/3<=most[level],id+' '+head.indices/3);
      const at=geometry.attributes.position;for(let i=0;i<at.count;i+=97)assert.ok([at.getX(i),at.getY(i),at.getZ(i)].every(v=>Math.abs(v)<=1),id);
      assert.ok(geometry.index.array.every(i=>i<at.count),id);
      if(!level)assert.ok(head.lamps.length>=1&&head.lamps.length<=14,id+' lamps '+head.lamps.length);
      // Colour, relief and surface travel behind the mesh in the same file. The far level carries colour alone.
      assert.equal(pictures.length,level===2?1:3,id);
      for(const p of pictures)assert.deepEqual([p.subarray(0,4),p.subarray(8,12)].map(b=>String.fromCharCode(...b)),['RIFF','WEBP'],id+'-'+level);
      heavy+=data.length;
    }
    assert.ok(heavy<6e6,id+' '+heavy);
  }
});
test('No named hull is left out of the pilot roster, where an older machine would be drawn in its place',()=>{
  for(const model of Object.keys(hullCatalog))assert.ok(pilotFrames.has(model),model);
});
test('Every named pilot of the campaign brings a machine and a mark of its own',()=>{
  const cells=new Set();
  for(const model of Object.keys(hullCatalog))assert.ok(emblemCell(model),model);
  for(const id of ids)cells.add(emblemCell(Object.keys(hullCatalog).find(m=>hullCatalog[m].hull===id)).join());
  assert.equal(cells.size,ids.length);
  for(const s of stages)for(const w of s.waves??[])for(const u of w.units){
    const spec=s.enemies[u.type];
    if(!spec||spec.giant||!spec.ace&&spec.model!=='rival-breakwater')continue;
    if(headline({...u,hp:1,faction:'enemy',spec,radius:u.radius??spec.radius}))assert.ok(hullCatalog[spec.model],s.episode+' '+spec.name+' '+spec.model);
  }
});
test('Every line machine that holds a gate wears its own hull, inside the space its rules let a round reach',()=>{
  const worn=new Set();
  for(const s of stages)for(const w of s.waves??[])for(const u of w.units){
    const spec=s.enemies[u.type];
    if(!spec?.boss||spec.model!=='bulwark'||spec.giant||spec.fieldModel)continue;
    const own=lineHull(u.type,spec);
    if(!(spec.speed>0)){assert.equal(own,null,s.episode+' '+spec.name);continue;}
    assert.ok(own,s.episode+' '+spec.name);worn.add(own);
    assert.ok(hullCatalog[own].stature<=2*(u.center??spec.center??5.1),own);
  }
  assert.deepEqual([...worn].sort(),['line-battery','line-customs','line-hauler']);
});
test('The entrance camera takes the other flank when a building stands in the way, and keeps it',()=>{
  const wall=entry=>({groundEntry:(a,b)=>entry(a,b)?.5:Infinity,solids:[],ramps:[],decks:[]});
  const shot=(stage,age)=>{
    const unit={id:'boss',x:0,y:0,z:0,center:4.2,radius:4.3,spec:{}},r={stage,actor:{x:0,y:0,z:-60},route:{hush:{age,cast:[unit]}}};
    return {r,view:()=>entranceCamera(r,{unit},{x:.6,z:.4})};
  };
  let one;try{one=shot(wall(()=>false),hushSeconds+.2);one.view();}catch(e){assert.fail(e.stack);}
  const open=one.view(),side=Math.sign(open.x),other=shot(wall(a=>Math.sign(a.x)===side),hushSeconds+.2),moved=other.view();
  assert.equal(Math.sign(moved.x),-side);
  other.r.stage.groundEntry=()=>Infinity;other.r.route.hush.age+=1;
  assert.equal(Math.sign(other.view().x),-side,'the flank never flips inside one entrance');
  for(const v of [open,moved])assert.ok([v.x,v.y,v.z,v.aim.x,v.aim.y,v.aim.z,v.fov,v.key.w].every(Number.isFinite));
});
