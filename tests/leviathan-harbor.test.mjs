import assert from 'node:assert/strict';
import test from 'node:test';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const {sounderPose,wormAnchor,length,ratio,hullContact,haulSeconds}=await import('../dist/src/raven/sounder.mjs');
const {center,displayMeters,distance,wallEntry}=await import('../dist/src/engine/space.mjs');
const {checkpointRecord,validCheckpoint}=await import('../dist/src/engine/checkpoints.mjs');
const {idleInput}=await import('../dist/src/engine/combat.mjs');
const stage=stages[19];

test('C03 · the spine reaches 9.576 km on the HUD and never touches the quay or the camera far plane',()=>{
  assert.equal(displayMeters(length),9576);
  const frames=sounderPose(0);
  for(let i=0;i<=160;i++){
    const t=i*.25;
    sounderPose(t,{progress:(i%81)/80,collapse:0},frames);
    let actual=0;
    for(let j=0;j<frames.length;j++){
      const f=frames[j],c=f.c;
      for(const v of [f.f,f.up,f.side])assert.ok(Math.abs(Math.hypot(v.x,v.y,v.z)-1)<1e-6);
      if(j)actual+=distance(c,frames[j-1].c)*ratio;
      const half=(f.s1-f.s0)/2;
      assert.ok((c.z+Math.abs(f.f.z)*half+Math.sqrt(1-f.f.z*f.f.z)*f.r)*ratio<-stage.limits.z, f.name+' crosses deck');
      const reach=Math.hypot(Math.abs(c.x*ratio)+stage.limits.x,Math.abs(c.y*ratio)+stage.limits.ceiling,Math.abs(c.z*ratio)+stage.limits.z);
      assert.ok(reach+ratio*(f.r+half)<stage.fieldDistance,f.name+' beyond camera');
    }
    assert.ok(actual>length*.90&&actual<length*1.03,actual);
  }
});
function start(){
 const profile=freshProfile(),frame=outfit(profile);
 let r=new ContractSortie(stage,frame,null,{campaignProfile:profile});
 const tick=(sec,cmd={})=>{
   for(let i=0;i<Math.ceil(sec*60)&&r.status==='active';i++){
     r.step({...idleInput(),...cmd},1/60);r.events.length=0;
   }
 };
 function use(d){
   const a=r.actor,o=r.route.step.site;
   Object.assign(a,{x:o.x,z:o.z+d,y:0,vx:0,vy:0,vz:0,grounded:true});
   a.yaw=r.view.yaw=0;r.view.pitch=Math.atan2(o.y-a.center,d);
   tick(.9,{interactHeld:true});tick(.2);
 }
 const clear=()=>{for(const u of r.units)if(u.faction!=='ally')u.hp=0;};
 tick(.15);clear();tick(.2);use(6);tick(3);use(8);tick(2);
 const save=JSON.parse(JSON.stringify(checkpointRecord(r)));
 assert.ok(validCheckpoint(save,stage));assert.equal(r.route.step.hauling,true);
 r=new ContractSortie(stage,frame,save,{campaignProfile:profile});
 assert.equal(r.route.step.hauling,true);assert.equal(r.serviceReceipts.size,1);
 return {r,clear,tick};
}
for(const low of [true,false])test('C03 · tow, armour rays, contact and opening after a service restart / '+(low?'compact':'desktop'),()=>{
 const {r,clear,tick}=start();
 r.stage.selectDocks(r,low);
 const spine=r.stage.spine;
 assert.ok(spine[0].c.x*ratio>-380);
 tick(haulSeconds+.4);
 assert.ok(r.stage.spine[0].c.x*ratio<-590);
 const hit=(u,i)=>{
   const target=wormAnchor(r.time,i);
   const pos=center(u);
   assert.ok(distance(target,pos)<.35,JSON.stringify([target,pos]));
   const from={x:i===1?-61:i===3?61:0,y:7,z:-88};
   assert.equal(wallEntry(from,pos,r.stage),Infinity);
   assert.ok(distance(from,pos)<120);
   const result=r.trace(from,pos,[u],0,'player');
   assert.equal(result.body,u);
   const across={x:pos.x,y:pos.y,z:-420};
   assert.ok(hullContact(spine,from,across)<1);
 };
 for(let j=1;j<=3;j++)hit(r.units.find(u=>u.id==='clasp-'+j),j);
 clear();
 for(let j=0;j<160&&!r.units.some(u=>u.id==='c03-core');j++)tick(.1);
 assert.ok(r.units.some(u=>u.id==='c03-core'),r.route.step.label);
 tick(2);
 hit(r.units.find(u=>u.id==='c03-core'),0);
 assert.equal(stage.spine,undefined);
 clear();tick(16);assert.equal(r.status,'won');
});


test('C03 · every collar follows the head, then the winch docks on a forward pass',async()=>{
  const {period,transitSpeed}=await import('../dist/src/raven/sounder.mjs');
  const body=sounderPose(0);
  const jaw=(body[0].s0+body[0].s1)*.5;
  for(let i=0;i<60;i++){
    const t=i*period/60;
    const h=sounderPose(t)[0];
    for(const node of body){
      const arrival=t+((node.s0+node.s1)*.5-jaw)*ratio/transitSpeed;
      const following=sounderPose(arrival).find(n=>n.name===node.name);
      assert.ok(distance(h.c,following.c)<1e-6);
    }
  }
  const p=sounderPose(0)[0];
  assert.ok(p.c.y+p.r<0);
  assert.ok(sounderPose(3)[0].c.y*ratio>135);
  assert.ok(sounderPose(5.5)[0].c.y*ratio < -100);
  assert.deepEqual(sounderPose(13,{progress:1,collapse:0,reel:13}),sounderPose(13,{progress:1,collapse:0}));
});

test('C03 · distinct entrance and exit emit controller and camera impulses once at nose contact',async()=>{
  const profile=freshProfile();
  const r=new ContractSortie(stage,outfit(profile),null,{campaignProfile:profile});
  const events=[];
  for(let i=0;i<200;i++){
    r.step(idleInput(),1/30);
    for(const e of r.events)if(e.type==='breach'){
      events.push(e);assert.ok(e.feedback.power>.5&&e.feedback.both);
      const offset={x:0,y:0,z:0};
      r.stage.rift.shake(offset,r.time);
      assert.ok(Math.hypot(offset.x,offset.y,offset.z)>.01);
    }
    r.events.length=0;
  }
  assert.equal(events.length,2);
  assert.ok(events[1].pos.x-events[0].pos.x>300);
});

test('C03 · the drawn ridge, crater and shot contacts share a triangle surface',async()=>{
  const {makeShelf}=await import('../dist/src/raven/leviathan-bed.mjs');
  const bed=makeShelf(),base=bed.points.slice();
  const frames=sounderPose(2.34);
  bed.update(frames,2.34);
  let rim=0,cut=0;
  for(let i=1;i<base.length;i+=3){
    rim=Math.max(rim,bed.points[i]-base[i]);cut=Math.max(cut,base[i]-bed.points[i]);
  }
  assert.ok(rim>12&&cut>28);
  for(const [x,z] of [[-91,-270],[58.31,-229.3],[245.2,-327.8],[-346,-206]]){
    const u=bed.entry({x,y:74,z},{x,y:-66,z});
    assert.ok(u>=0&&u<=1);
    assert.ok(Math.abs((74-140*u)-bed.height(x,z))<.0002);
  }
  assert.ok(Number.isFinite(bed.entry({x:-590,y:1,z:-308},{x:599,y:1,z:-308})));
  assert.equal(bed.entry({x:0,y:51,z:97},{x:0,y:0,z:-122}),Infinity);
  const carved=bed.points.slice();
  bed.update(frames,2.34);
  assert.deepEqual(bed.points,carved);
  bed.update([],2.42);
  assert.ok(bed.points.some((v,i)=>i%3===1&&v<base[i]-12));
  bed.update([],0);assert.deepEqual(bed.points,base);
});
