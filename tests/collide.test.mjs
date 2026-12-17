// COLLIDE-2: collider shapes, standing and take-off, shot blocking, legacy equivalence, moving authored blocks,
// placement clearance of the chapters' new solids, build connections and the physics-reader allow list.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {registerHooks} from 'node:module';
const three=new URL('../dist/vendor/three.module.js',import.meta.url).href;
registerHooks({resolve:(s,c,n)=>s==='three'?{url:three,shortCircuit:true}:n(s,c)});
const space=await import('../dist/src/engine/space.mjs');
const {boxEntry,wallEntry,moveBody,terrainHeight,flightCeiling,solidAt,forSolidsAlong,physicsRecords,touchSolids,ejectBody}=space;
const {Sortie,idleInput}=await import('../dist/src/engine/combat.mjs');
const {outfit}=await import('../dist/src/raven/sortie.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {stages}=await import('../dist/src/raven/missions.mjs');
const {placementPoints,placementHit}=await import('../tools/solids/placements.mjs');

const flat=(solids=[],blocks=[])=>({id:'collide-test',episode:1,seed:2,start:{x:0,z:60},waves:[],blocks,solids,
  limits:{x:400,z:400,ceiling:300},win:{kills:999},groundHeight:()=>0,groundEntry:()=>Infinity});
const body=(x,z,y=0)=>({id:'probe',x,y,z,radius:2,center:2.45,vx:0,vy:0,vz:0});
const dt=1/60;

test('yawed box: segments and bodies meet its turned faces, not its axis-aligned bounds',()=>{
  const s=flat([{id:'turned',shape:'box',x:0,z:0,w:20,d:4,h:10,yaw:Math.PI/4}]);
  assert.ok(wallEntry({x:-20,y:5,z:20},{x:20,y:5,z:-20},s)<1);
  assert.equal(wallEntry({x:-8,y:5,z:-8},{x:-8,y:5,z:-12},s),Infinity);
  const b=body(-12,12);moveBody(b,40,-40,1,s);
  assert.ok(!solidAt(s,{x:b.x,y:3,z:b.z},b.radius*.64-1e-6),'body stopped outside the turned wall');
  assert.ok(solidAt(s,{x:3,y:5,z:-3})&&!solidAt(s,{x:6,y:5,z:6}));
});

test('cylinder and tapered prism: radial contact and narrowing sides',()=>{
  const s=flat([{id:'pillar',shape:'cyl',x:0,z:0,r:3,h:30},{id:'tower',shape:'prism',x:60,z:0,w:20,d:20,bottom:0,h:40,taper:.25}]);
  assert.ok(wallEntry({x:-10,y:5,z:2.9},{x:10,y:5,z:2.9},s)<1);
  assert.equal(wallEntry({x:-10,y:5,z:3.2},{x:10,y:5,z:3.2},s),Infinity);
  assert.ok(solidAt(s,{x:69,y:1,z:0}));
  assert.ok(!solidAt(s,{x:69,y:39,z:0})&&solidAt(s,{x:61,y:39,z:0}));
});

test('arch: a lintel with a bottom lets a body pass under and roofs it; the piers block',()=>{
  const s=flat([{id:'pier-l',shape:'box',x:-15,z:0,w:6,d:6,h:30},{id:'pier-r',shape:'box',x:15,z:0,w:6,d:6,h:30},
    {id:'lintel',shape:'box',x:0,z:0,w:36,d:6,bottom:20,h:30}]);
  const b=body(0,20);for(let i=0;i<60;i++)moveBody(b,0,-30,dt,s);
  assert.ok(b.z<-5,'passed under the lintel: '+b.z);
  assert.ok(Math.abs(flightCeiling(body(0,0,2),s)-(20-4.9))<1e-6,'lintel underside roofs the body');
  const blocked=body(-15,20);for(let i=0;i<60;i++)moveBody(blocked,0,-30,dt,s);
  assert.ok(blocked.z>3,'pier blocks: '+blocked.z);
});

test('stand on a turned roof, then take off and move from it',()=>{
  const s=flat([{id:'roof',shape:'box',x:0,z:0,w:24,d:16,h:18,yaw:.6}]);
  const r=new Sortie('commander',{},s,null,outfit(freshProfile()));
  Object.assign(r.actor,{x:0,y:30,z:0,vy:0});
  for(let n=0;n<180;n++)r.step(idleInput(),dt);
  assert.ok(Math.abs(r.actor.y-18)<.05,'landed on the roof: '+r.actor.y);
  assert.equal(terrainHeight(r.actor,s),18);
  for(let n=0;n<40;n++)r.step({...idleInput(),fly:true},dt);
  assert.ok(r.actor.y>19,'took off: '+r.actor.y);
});

test('a top narrower than 2 m holds nobody (slides off), unless a deck carries the body at that height',()=>{
  const s=flat([{id:'mast',shape:'box',x:0,z:0,w:1.6,d:1.6,h:20}]);
  const b={...body(0,0,20),grounded:true};
  for(let i=0;i<60;i++)moveBody(b,0,0,dt,s);
  assert.ok(Math.hypot(b.x,b.z)>1.6/2+b.radius*.64-1e-3,'pushed off the mast');
  const deck={...flat([{id:'curb',shape:'box',x:0,z:0,w:1.6,d:1.6,h:2}],[{id:'deck',x:0,z:0,w:40,d:40,h:2}])},c={...body(0,0,2),grounded:true};
  for(let i=0;i<30;i++)moveBody(c,0,0,dt,deck);
  assert.ok(Math.hypot(c.x,c.z)<1e-9,'a narrow curb flush with the deck does not shove');
});

test('a body inside a low plate stands up onto it; inside a tall solid it is pushed out sideways',()=>{
  const plate=flat([{id:'plate',shape:'box',x:0,z:0,w:20,d:20,bottom:0,h:.4,yaw:.2}]),b=body(0,0,0);
  moveBody(b,0,0,dt,plate);assert.ok(Math.abs(b.y-.41)<1e-6&&b.x===0&&b.z===0,'lifted onto the plate');
  const s=flat([{id:'door',shape:'box',x:0,z:0,w:30,d:3,h:20,yaw:.3}]),c=body(1,.4,2);
  assert.ok(ejectBody(c,s));assert.ok(!solidAt(s,{x:c.x,y:4,z:c.z},c.radius*.64-.01));
});

test('legacy axis-aligned blocks give the same answers through the index',()=>{
  const blocks=Array.from({length:60},(_,i)=>({id:'b'+i,x:(i%10)*30-135,z:Math.floor(i/10)*40-100,w:8+i%5,d:6+i%7,h:5+i%9,...(i%4===0?{bottom:2}:{})}));
  const s=flat([],blocks),old=(a,b)=>{let hit=Infinity;for(const box of blocks)hit=Math.min(hit,boxEntry(a,b,box));return hit;};
  let seed=9;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(let n=0;n<4000;n++){
    const a={x:(rnd()-.5)*400,y:rnd()*16,z:(rnd()-.5)*400},b={x:a.x+(rnd()-.5)*(n%3?20:300),y:rnd()*16,z:a.z+(rnd()-.5)*(n%3?20:300)};
    assert.equal(wallEntry(a,b,s),old(a,b));
  }
});

test('authored blocks: physics:false retires a drawn block; moving (dynamic) blocks are read live; touchSolids refreshes',()=>{
  const door={id:'door',x:0,z:0,w:20,d:2,h:20},s=flat([],[]);
  assert.equal(wallEntry({x:0,y:5,z:10},{x:0,y:5,z:-10},s),Infinity);
  s.blocks.push(door);touchSolids(s);assert.ok(wallEntry({x:0,y:5,z:10},{x:0,y:5,z:-10},s)<1);
  door.physics=false;s.blocks.splice(0,1,{...door});touchSolids(s);assert.equal(wallEntry({x:0,y:5,z:10},{x:0,y:5,z:-10},s),Infinity);
  const panel={id:'panel',x:0,z:0,w:4,d:2,h:20,dynamic:true},m=flat([],[panel]);
  assert.ok(wallEntry({x:0,y:5,z:10},{x:0,y:5,z:-10},m)<1);
  panel.x=50;assert.equal(wallEntry({x:0,y:5,z:10},{x:0,y:5,z:-10},m),Infinity,'the slid panel no longer blocks');
  assert.ok(wallEntry({x:50,y:5,z:10},{x:50,y:5,z:-10},m)<1,'it blocks where it slid to');
});

test('shots stop at new solids (cover)',()=>{
  const s=flat([{id:'cover',shape:'cyl',x:0,z:20,r:4,h:12}]);
  const r=new Sortie('commander',{},s,null,outfit(freshProfile()));
  Object.assign(r.actor,{x:0,y:0,z:60});
  assert.equal(r.visible(r.actor,{x:0,y:0,z:-20,center:2.45}),false);
  const hits=[];forSolidsAlong(s,{x:0,y:5,z:60},{x:0,y:5,z:-20},.7,rec=>{hits.push(rec.source.id);});
  assert.deepEqual(hits,['cover']);
});

test('chapters: solids attached, sortie start, checkpoints, service spots, spawns and mounts clear of them',()=>{
  const left=[];
  for(const stage of stages){
    if(!stage.solids?.length)continue;
    const bare={...stage,blocks:[],solids:[],ramps:[],disks:[]};
    const ground=(x,z)=>{const g=terrainHeight({x,z,y:1e6,radius:0,center:0},bare);return Number.isFinite(g)?g:0;};
    const probe={...stage,blocks:[]};
    for(const p of placementPoints(stage,ground)){const hit=placementHit(space,probe,p);if(hit?.solid)left.push(`ch${stage.episode} ${p.kind} ${p.id}`);}
    assert.ok(physicsRecords(stage).length>=stage.solids.length);
  }
  assert.deepEqual(left,[]);
  assert.ok(stages.filter(s=>s.solids?.length).length>=2,'chapters 2-3 carry fitted solids');
});

test('every Gulf module that reads the collider index ships from the source tree (build connections)',()=>{
  const gulf=new URL('../engine/src/',import.meta.url),dist=new URL('../dist/src/',import.meta.url);
  const api=/\b(forSolidsNear|forSolidsAlong|solidEntry|solidAt|solidBetween|touchSolids|physicsRecords|ejectBody)\b/;
  const missing=[];
  const walk=dir=>{for(const e of readdirSync(new URL(dir,gulf),{withFileTypes:true})){
    const rel=dir+e.name;if(e.isDirectory()){walk(rel+'/');continue;}
    if(!rel.endsWith('.mjs'))continue;const src=readFileSync(new URL(rel,gulf),'utf8');
    if(!api.test(src))continue;
    const shipped=new URL(rel,dist);
    if(!existsSync(shipped)||!readFileSync(shipped,'utf8').includes(src.match(api)[0]))missing.push(rel);
  }};
  walk('');
  assert.deepEqual(missing,[]);
});

test('physics readers go through the index: no direct stage.blocks scans left in engine movement code',()=>{
  for(const f of ['engine/space.mjs','engine/enemy-flight.mjs','engine/melee-sweep.mjs','engine/boss-patterns.mjs','engine/formation-action.mjs']){
    const src=readFileSync(new URL('../engine/src/'+f,import.meta.url),'utf8');
    assert.ok(!/for\s*\(\s*const\s+\w+\s+of\s+(run\.)?stage\.blocks\s*\)/.test(src),f+' scans stage.blocks directly');
    assert.ok(!/stage\.blocks\.(some|every)\(/.test(src),f+' scans stage.blocks directly');
  }
});

// COLLIDE-4: the flat chase camera's spring arm (render/camera-boom.mjs, used by render/view.mjs follow()).
const {SpringArm,armClear}=await import('../dist/src/render/camera-boom.mjs');
function chase(arm,stage,a,yaw,pitch,cam,frames=1,{reset=false}={}){
  // the follow() goal (free look, no target) and its position smoothing; returns the camera point
  for(let n=0;n<frames;n++){
    const s=Math.sin(yaw),c=Math.cos(yaw),d=11.5;
    const goal={x:a.x+2.55*c-s*d*Math.cos(pitch),y:a.y+6.25-Math.sin(pitch)*d,z:a.z+2.55*s+c*d*Math.cos(pitch)};
    const pivot=arm.pivotFor(stage,a);
    arm.aim(stage,pivot,goal,dt,reset&&n===0);
    if(reset&&n===0)Object.assign(cam,goal);else{const e=1-Math.exp(-15*dt);for(const k of ['x','y','z'])cam[k]+=(goal[k]-cam[k])*e;}
    arm.settle(stage,a,pivot,cam);
  }
  return cam;
}
const frameAt=(x,y,z)=>({x,y,z,radius:2,center:2.45});

test('spring arm: standing on a pylon top with a lower step behind, the camera stays behind the frame (chapter 3 c3-stand)',()=>{
  const relay=stages.find(s=>s.episode===3&&!s.arenaRank),a=frameAt(-.2,63.89,294.2),arm=new SpringArm();
  const cam=chase(arm,relay,a,0,-.12,{x:0,y:0,z:0},90,{reset:true});
  assert.equal(solidAt(relay,cam,0),null,'camera outside every collider');
  assert.ok(Math.hypot(cam.x-a.x,cam.z-a.z)>8,'the arm is not folded into the frame: '+JSON.stringify(cam));
});

test('spring arm: a parapet behind a roof edge lifts the camera over it; a tall wall folds the arm, never into a collider',()=>{
  const roof=flat([{id:'roof',shape:'box',x:0,z:0,w:30,d:30,h:20},{id:'parapet',shape:'box',x:0,z:7,w:30,d:1,bottom:20,h:23.6}]);
  const a=frameAt(0,20,4),arm=new SpringArm(),cam=chase(arm,roof,a,0,-.12,{x:0,y:0,z:0},90,{reset:true});
  assert.equal(solidAt(roof,cam,0),null);
  assert.ok(cam.z>7.5&&cam.y>23.6,'camera beyond and above the parapet: '+JSON.stringify(cam));
  const wall=flat([{id:'wall',shape:'box',x:0,z:7,w:60,d:2,h:80}]),b=frameAt(0,0,4),arm2=new SpringArm();
  const cam2=chase(arm2,wall,b,0,-.12,{x:0,y:0,z:0},90,{reset:true});
  assert.equal(solidAt(wall,cam2,0),null);
  assert.ok(cam2.z<6-.7+1e-6,'camera stays in front of the wall: '+cam2.z);
  assert.ok(!(Math.hypot(cam2.x-b.x,cam2.z-b.z)<b.radius*.8&&cam2.y<b.y+2*b.center),'camera not inside the frame hull');
});

test('spring arm: a pillar crossing the arm pulls the camera in smoothly, never inside, and the arm returns slowly',()=>{
  const s=flat([{id:'pillar',shape:'cyl',x:0,z:8,r:2.5,h:60}]),arm=new SpringArm(),cam={x:0,y:0,z:0};
  const a=frameAt(-30,0,0);chase(arm,s,a,0,-.12,cam,30,{reset:true});
  let worst=0,inside=0,last={...cam},shortest=1;
  for(let n=0;n<240;n++){                      // the frame strafes 30 m/s: the pillar sweeps through the arm
    a.x+=30*dt;chase(arm,s,a,0,-.12,cam);
    if(solidAt(s,cam,0))inside++;
    worst=Math.max(worst,Math.hypot(cam.x-last.x-30*dt,cam.y-last.y,cam.z-last.z));last={...cam};
    shortest=Math.min(shortest,arm.fraction);
  }
  assert.equal(inside,0);
  assert.ok(shortest<.8,'the arm shortened behind the pillar: '+shortest);
  assert.ok(worst<1.2,'no frame-to-frame jump: '+worst.toFixed(2)+' m');
  // a return after the way clears takes several frames (slow return), a pull-in only a few
  const t=flat([{id:'pillar',shape:'cyl',x:0,z:8,r:2.5,h:60}]),arm3=new SpringArm(),c3={x:0,y:0,z:0},b=frameAt(0,0,0);
  chase(arm3,t,b,0,-.12,c3,60,{reset:true});
  assert.ok(arm3.fraction<.6);
  t.solids.length=0;touchSolids(t);
  chase(arm3,t,b,0,-.12,c3,6);
  assert.ok(arm3.fraction<.85,'not back after 0.1 s: '+arm3.fraction.toFixed(2));
  chase(arm3,t,b,0,-.12,c3,120);
  assert.ok(arm3.fraction>.98,'back after 2 s: '+arm3.fraction.toFixed(2));
});

// COLLIDE-5: tilted boxes (shape 'tilt') and cone / cylinder shells (shape 'shell').
const {solidTop,solidColumn,MAX_STAND_SLOPE}=space;
const deg=Math.PI/180;
const rampAt=(angle,extra={})=>({id:'ramp',shape:'tilt',x:0,y:15,z:0,sx:40,sy:1,sz:30,rx:0,ry:0,rz:angle*deg,...extra});// rises toward +x
const rec=s=>physicsRecords(s).find(r=>!r.legacy);

test('tilted box: an unturned one answers as a box; segments and bodies meet its turned faces, not its bounds',()=>{
  const A=flat([{id:'a',shape:'box',x:3,z:-2,w:20,d:6,bottom:2,h:12}]),B=flat([{id:'b',shape:'tilt',x:3,y:7,z:-2,sx:20,sy:10,sz:6}]);
  let seed=5;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(let n=0;n<3000;n++){
    const a={x:(rnd()-.5)*60,y:rnd()*20,z:(rnd()-.5)*60},b={x:a.x+(rnd()-.5)*40,y:rnd()*20,z:a.z+(rnd()-.5)*40},p=rnd()*2,q=rnd()*3;
    const ea=space.solidEntry(a,b,rec(A),p,q),eb=space.solidEntry(a,b,rec(B),p,q);
    assert.ok(ea===eb||Math.abs(ea-eb)<1e-9,`${ea} ${eb}`);
  }
  // a 30-degree plate (1 m thick) over x in [-17.3, 17.3]: its corner of the bounds is open air
  const s=flat([rampAt(30)]),r=rec(s);
  assert.ok(Math.abs(r.h-(15+20*Math.sin(30*deg)+.5*Math.cos(30*deg)))<1e-9&&r.bottom<5.1);
  assert.equal(wallEntry({x:-15,y:20,z:-20},{x:-15,y:20,z:20},s),Infinity,'over the low end, inside the bounds');
  const t=wallEntry({x:10,y:40,z:0},{x:10,y:0,z:0},s);
  assert.ok(Math.abs(40-40*t-(15+10*Math.tan(30*deg)+.5/Math.cos(30*deg)))<1e-6,'a drop meets the top face where it is');
  assert.ok(solidAt(s,{x:0,y:15,z:0})&&!solidAt(s,{x:0,y:17,z:0})&&!solidAt(s,{x:0,y:13,z:0}));
});

test('tilted box: stand on a gentle slope and walk up it; a steep one slides the body down and cannot be walked up',()=>{
  assert.equal(MAX_STAND_SLOPE,35);
  const gentle=flat([rampAt(20)]),r=new Sortie('commander',{},gentle,null,outfit(freshProfile()));
  Object.assign(r.actor,{x:4,y:40,z:0,vy:0});
  for(let n=0;n<240;n++)r.step(idleInput(),dt);
  const surface=x=>15+x*Math.tan(20*deg)+.5/Math.cos(20*deg);
  assert.ok(Math.abs(r.actor.x-4)<.05&&Math.abs(r.actor.y-surface(r.actor.x))<.05,'stands where it landed: '+JSON.stringify([r.actor.x,r.actor.y]));
  assert.ok(Math.abs(terrainHeight(r.actor,gentle)-surface(r.actor.x))<1e-6);
  const b={...body(0,0,surface(0)),grounded:true};
  for(let i=0;i<40;i++)moveBody(b,10,0,dt,gentle);
  assert.ok(b.x>6&&Math.abs(b.y-surface(b.x))<.4,'walked up the slope: '+JSON.stringify([b.x,b.y]));
  const steep=flat([rampAt(50)]),q=new Sortie('commander',{},steep,null,outfit(freshProfile()));
  Object.assign(q.actor,{x:5,y:45,z:0,vy:0});
  let landed=null;
  for(let n=0;n<300;n++){q.step(idleInput(),dt);if(landed==null&&q.actor.grounded)landed=q.actor.x;}
  assert.ok(landed!=null&&q.actor.x<landed-8,'slid downhill: landed '+landed+' now '+q.actor.x);
  const c={...body(-30,0,0),grounded:true};
  for(let i=0;i<120;i++)moveBody(c,20,0,dt,steep);
  assert.ok(c.y<.01&&c.x<-12.9+1,'a 50-degree face stops a body walking into it: '+JSON.stringify([c.x,c.y]));
});

test('tilted box: its underside roofs a body by its lowest part over the footprint; a vault of plates lets bodies under',()=>{
  const s=flat([rampAt(20)]),r=rec(s),pad=2*.64;
  const under=body(0,0,0),low=15-.5/Math.cos(20*deg)-pad*Math.tan(20*deg);
  assert.ok(Math.abs(flightCeiling(under,s)-(low-4.9))<1e-6,'roofed by the underside');
  const col=solidColumn(r,0,0,pad);assert.ok(Math.abs(col.lo-low)<1e-9);
  // a pointed vault of two plates over a 40 m wide hall: a body flies along it underneath, the plates stop it at the sides
  const vault=flat([{id:'l',shape:'tilt',x:-10,y:25,z:0,sx:24,sy:2,sz:80,rz:35*deg},{id:'r',shape:'tilt',x:10,y:25,z:0,sx:24,sy:2,sz:80,rz:-35*deg}]);
  const a=body(0,30,10);for(let i=0;i<90;i++)moveBody(a,0,-30,dt,vault);
  assert.ok(a.z<-10,'passed along under the vault: '+a.z);
  // feet at 14 m, head at 18.9 m: the left plate's underside (rising 0.7 m per metre toward the middle) comes down to
  // the head near x = -17, less the footprint's reach up the slope
  const side=body(0,0,14);for(let i=0;i<90;i++)moveBody(side,-30,0,dt,vault);
  assert.ok(side.x>-17&&side.x<-14,'the low plate stops it: '+side.x);
  assert.ok(!solidAt(vault,{x:side.x,y:side.y+2.45,z:side.z},side.radius*.64-.01),'outside the plate');
});

test('tilted box and shell: shots stop at them, the open middle of a shell does not',()=>{
  const s=flat([rampAt(30,{x:0,z:20})]),r=new Sortie('commander',{},s,null,outfit(freshProfile()));
  Object.assign(r.actor,{x:0,y:15-2.45,z:60});
  assert.equal(r.visible(r.actor,{x:0,y:15-2.45,z:-20,center:2.45}),false,'behind the plate');
  assert.equal(r.visible(r.actor,{x:0,y:40,z:-20,center:2.45}),true,'over it');
  const dome=flat([{id:'roof',shape:'shell',x:0,z:0,bottom:10,h:40,r0:60,r1:20,t:1}]),d=new Sortie('commander',{},dome,null,outfit(freshProfile()));
  Object.assign(d.actor,{x:0,y:0,z:30});
  assert.equal(d.visible(d.actor,{x:0,y:0,z:-30,center:2.45}),true,'across the open hall under the roof');
  assert.equal(d.visible(d.actor,{x:0,y:60,z:-90,center:2.45}),false,'out through the roof');
  const hits=[];forSolidsAlong(dome,{x:0,y:20,z:0},{x:0,y:20,z:-100},.7,o=>{hits.push(o.source.id);});
  assert.deepEqual(hits,['roof']);
});

test('cone shell: both faces block, the hall under it is open, a gentle face holds and a steep one slides',()=>{
  // radius 60 at y 10 to 20 at y 40 (slope 37 degrees: steeper than the stand limit), then a gentle cap band (10 degrees)
  const s=flat([{id:'roof',shape:'shell',x:0,z:0,bottom:10,h:40,r0:60,r1:20,t:1},{id:'cap',shape:'shell',x:0,z:0,bottom:40,h:43.53,r0:20,r1:0,t:1}]);
  const [roof,cap]=physicsRecords(s);
  const ht=roof.ht;
  assert.ok(Math.abs(wallEntry({x:0,y:25,z:0},{x:100,y:25,z:0},s)*100-(40-ht))<1e-6,'inner face from the hall');
  assert.ok(Math.abs(100-100*wallEntry({x:100,y:25,z:0},{x:0,y:25,z:0},s)-(40+ht))<1e-6,'outer face from outside');
  assert.ok(solidAt(s,{x:40,y:25,z:0})&&!solidAt(s,{x:10,y:25,z:0})&&!solidAt(s,{x:70,y:25,z:0}));
  // inside: a body rising under the roof is roofed by the inner face; it walks across the hall freely
  const a=body(35,0,0);
  assert.ok(Math.abs(flightCeiling(a,s)-(solidColumn(roof,35,0,a.radius*.64).lo-4.9))<1e-9&&flightCeiling(a,s)<30);
  const w=body(-30,0,0);for(let i=0;i<120;i++)moveBody(w,30,0,dt,s);
  assert.ok(w.x>27,'crossed the hall: '+w.x);
  // the steep band slides a body off it; the gentle cap holds one
  const steep=new Sortie('commander',{},s,null,outfit(freshProfile()));
  Object.assign(steep.actor,{x:40,y:45,z:0,vy:0});
  let landed=null;for(let n=0;n<300;n++){steep.step(idleInput(),dt);if(landed==null&&steep.actor.grounded)landed=steep.actor.x;}
  assert.ok(landed!=null&&steep.actor.x>landed+8,'slid down the roof: landed '+landed+' now '+steep.actor.x);
  const top=new Sortie('commander',{},s,null,outfit(freshProfile()));
  Object.assign(top.actor,{x:8,y:60,z:3,vy:0});
  for(let n=0;n<240;n++)top.step(idleInput(),dt);
  assert.ok(Math.abs(top.actor.x-8)<.05&&Math.abs(top.actor.y-solidTop(cap,top.actor.x,top.actor.z))<.05,'stands on the cap: '+JSON.stringify([top.actor.x,top.actor.y]));
});

test('cylinder shell: a drum wall blocks from inside and outside, its inside is open and its thick rim holds',()=>{
  const s=flat([{id:'drum',shape:'shell',x:0,z:0,bottom:0,h:30,r0:20,r1:20,t:2}]);
  const a=body(0,0,0);for(let i=0;i<120;i++)moveBody(a,30,0,dt,s);
  assert.ok(a.x>15&&a.x<19-1.28+1e-6,'inside stops at the inner face: '+a.x);
  const b=body(40,0,0);for(let i=0;i<120;i++)moveBody(b,-30,0,dt,s);
  assert.ok(b.x<25&&b.x>21+1.28-1e-6,'outside stops at the outer face: '+b.x);
  const c=body(0,8,0);for(let i=0;i<120;i++)moveBody(c,30,-30,dt,s);
  assert.ok(Math.hypot(c.x,c.z)<19-1.28+1e-6&&Math.hypot(c.x,c.z)>14,'slides along the inner face: '+JSON.stringify([c.x,c.z]));
  assert.equal(terrainHeight(body(20,0,31),s),30,'stands on the 2 m rim');
  assert.equal(wallEntry({x:0,y:40,z:0},{x:0,y:-1,z:0},s),Infinity,'open down the middle');
});

test('spring arm: under a tilted vault plate and inside a cone roof the camera stays out of the colliders',()=>{
  const vault=flat([{id:'l',shape:'tilt',x:-10,y:14,z:0,sx:24,sy:2,sz:80,rz:35*deg},{id:'r',shape:'tilt',x:10,y:14,z:0,sx:24,sy:2,sz:80,rz:-35*deg}]);
  for(const [x,yaw] of [[0,0],[-6,Math.PI/2],[6,-Math.PI/2]]){
    const a=frameAt(x,0,0),arm=new SpringArm(),cam=chase(arm,vault,a,yaw,-.35,{x:0,y:0,z:0},90,{reset:true});
    assert.equal(solidAt(vault,cam,0),null,'camera outside the vault plates: '+JSON.stringify(cam));
  }
  const dome=flat([{id:'roof',shape:'shell',x:0,z:0,bottom:4,h:24,r0:30,r1:10,t:1}]);
  let inside=0;
  for(let n=0;n<16;n++){
    const yaw=n*Math.PI/8,a=frameAt(Math.sin(yaw)*20,0,-Math.cos(yaw)*20),arm=new SpringArm();
    const cam=chase(arm,dome,a,yaw+Math.PI,-.3,{x:0,y:0,z:0},90,{reset:true});
    if(solidAt(dome,cam,0))inside++;
  }
  assert.equal(inside,0);
});

test('extractor fits: a turned drawn box gives a tilt collider over the same volume; a cone sheet gives one shell per band',async()=>{
  const T=await import('three');
  const {obbOf,conesOf,mergeTilts}=await import('../tools/solids/shapes.mjs');
  const {worldTriangles,triangleParts}=await import('../tools/solids/fit.mjs');
  const m=new T.Mesh(new T.BoxGeometry(12,2,30).toNonIndexed());m.position.set(5,20,-4);m.rotation.set(.3,.7,-.4);m.updateMatrixWorld();
  const tri=worldTriangles(T,m,m.matrixWorld),o=obbOf(tri,[...Array(tri.length/9).keys()]);
  assert.equal(o.upright,false);
  const s=flat([{...o,id:'fit'}]),r=rec(s),v=new T.Vector3();
  for(const p of [[5.9,.9,14.9],[-5.9,-.9,-14.9],[0,0,0]]){v.set(...p).applyMatrix4(m.matrixWorld);assert.ok(solidAt(s,v),'inside '+p);}
  for(const p of [[6.3,0,0],[0,1.3,0],[0,0,15.4]]){v.set(...p).applyMatrix4(m.matrixWorld);assert.ok(!solidAt(s,v),'outside '+p);}
  assert.ok(Math.abs(r.h-r.bottom-(o.h-o.bottom))<1e-6);
  const k=[o.sx,o.sy,o.sz].indexOf(Math.max(o.sx,o.sy,o.sz)),L=[o.sx,o.sy,o.sz][k];
  assert.ok(Math.abs(L-30)<1e-6);
  const two=mergeTilts([o,{...o,x:o.x+o.axes[k][0]*L,y:o.y+o.axes[k][1]*L,z:o.z+o.axes[k][2]*L}]);
  assert.equal(two.length,1,'a continuing plate joins');
  // a four-band cone roof as the chapter 8 dome draws it (32 slices, two triangles per band)
  const rings=[[150,-90],[140,-55],[113,-29],[78,-15],[48,-10]],sl=Math.PI/16,c=Math.cos(sl/2),sn=Math.sin(sl/2),pos=[];
  for(let n=0;n<32;n++){const a=n*sl,ca=Math.cos(a),sa=Math.sin(a),rot=(x,y,z)=>[x*ca+z*sa,y,-x*sa+z*ca];
    for(let j=0;j<4;j++){const [r0,y0]=rings[j],[r1,y1]=rings[j+1];
      pos.push(...rot(-r0*sn,y0,r0*c),...rot(r1*sn,y1,r1*c),...rot(r0*sn,y0,r0*c),...rot(-r0*sn,y0,r0*c),...rot(-r1*sn,y1,r1*c),...rot(r1*sn,y1,r1*c));}}
  const sheet=Float64Array.from(pos),parts=triangleParts(sheet);
  assert.equal(parts.length,1);
  const shells=conesOf(sheet,parts[0],{t:1});
  assert.equal(shells.length,4);
  const ds=flat(shells.map((b,i)=>({...b,id:'s'+i})));
  for(let i=0;i<sheet.length;i+=9){const x=(sheet[i]+sheet[i+3]+sheet[i+6])/3,y=(sheet[i+1]+sheet[i+4]+sheet[i+7])/3,z=(sheet[i+2]+sheet[i+5]+sheet[i+8])/3;
    assert.ok(solidAt(ds,{x,y,z}),'triangle centre inside a shell');}
  assert.equal(solidAt(ds,{x:0,y:-60,z:0}),null,'the hall under the roof is open');
});

test('spring arm: armClear reads ground, colliders and camera walls; a start inside a collider does not fold the arm',()=>{
  const s=flat([{id:'box',shape:'box',x:0,z:10,w:4,d:4,h:10}]);
  assert.ok(armClear(s,{x:0,y:5,z:0},{x:0,y:5,z:20})[1]<.5);
  assert.equal(armClear(s,{x:0,y:5,z:0},{x:0,y:5,z:-20})[1],1);
  s.cameraWalls=[{x:0,z:-10,w:10,d:1,bottom:0,h:20,yaw:0}];
  assert.ok(armClear(s,{x:0,y:5,z:0},{x:0,y:5,z:-20})[1]<.5,'camera wall');
  assert.deepEqual([...armClear(s,{x:0,y:5,z:7},{x:0,y:5,z:-5})],[1,1],'a start 1 m from a face, moving away: not folded');
  assert.deepEqual([...armClear(s,{x:0,y:5,z:10},{x:0,y:5,z:-5})],[1,1],'a start inside the collider: the segment cannot leave it, ignored');
});
