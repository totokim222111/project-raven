import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {wallEntry,terrainHeight,flightCeiling,moveBody,solidAt} from '../dist/src/engine/space.mjs';
import {idleInput} from '../dist/src/engine/combat.mjs';
process.env.RAVEN_SERIES='return';
const {stages}=await import('../dist/src/raven/missions.mjs');
const {freshProfile}=await import('../dist/src/raven/profile.mjs');
const {ContractSortie,outfit}=await import('../dist/src/raven/sortie.mjs');
const start=stage=>new ContractSortie(stage,outfit(freshProfile()));
function step(r,n,input={}){
  for(let i=0;i<n;i++)r.step({...idleInput(),...input},1/60);
}
test('Return Line | physical steel for every berth and physical tops on every quay',()=>{
  for(const s of stages){
    const steel=s.solids.filter(v=>v.structure);
    assert.ok(steel.some(v=>v.id.startsWith('steel-')),s.id);
    for(const o of steel){
      assert.ok(Number.isFinite(o.x+o.z)&&o.bottom<o.h||o.shape==='tilt'&&o.sx>0&&o.sy>0&&o.sz>0,o.id);
    }
    for(const d of s.berth.decks)assert.ok(wallEntry({x:d.x,z:d.z,y:d.y+1},{x:d.x,z:d.z,y:d.y-.25},s)<1,s.id);
    for(const point of s.waves.flatMap(w=>w.units)){
      const spec=s.enemies[point.type];
      if(!spec||point.trainSocket)continue;
      const eye={x:point.x,y:(point.altitude??0)+(spec.center??2.45),z:point.z};
      assert.equal(solidAt(s,eye),null,s.id+' '+point.id+' spawn');
    }
    const low=start(s);s.selectDocks(low,true);
    for(const q of s.waves.flatMap(w=>w.units)){
      if(!s.enemies[q.type]||q.trainSocket)continue;
      assert.equal(solidAt(low.stage,{x:q.x,y:(q.altitude??0)+(s.enemies[q.type].center??2.45),z:q.z}),null,s.id+' low '+q.id);
    }
    const a=start(s).actor;
    assert.equal(solidAt(s,{x:a.x,y:a.y+a.center,z:a.z}),null,s.id+' entry clearance');
  }
});
test('Reverse Lock | both pressure contacts reject flyovers. All shutters and the basket carry a standing pilot',async()=>{
  const {listening}=await import('../dist/src/raven/reverse-lock.mjs');
  for(const low of [true,false]){
    const r=start(stages[1]);r.stage.selectDocks(r,low);
    const a=r.actor,s=r.stage;
    for(const o of r.route.plan.sites.filter(site=>site.slope)){
      Object.assign(a,{x:o.x,y:o.y+4,z:o.z,vy:-8,grounded:false});
      assert.ok(!listening({...a,y:o.y},o));
      step(r,55);
      assert.ok(a.grounded&&listening(a,o));
      if(o.id==='beam-w')assert.equal(Math.round(a.y*3),187);
      assert.ok(!listening({...a,y:a.y-7},o));
      const y=terrainHeight(a,s),top={x:a.x,z:a.z,y:y+2};
      assert.ok(Math.abs(2-wallEntry(top,{...top,y:y-2},s)*4)<.003);
    }
    const basket=s.berth.sites.find(site=>site.id==='cage');
    Object.assign(a,{x:basket.x,y:2,z:basket.z,vy:-1,grounded:false});
    step(r,50);r.route.used.cage=r.time;
    const lid=a.y;
    for(let i=0;i<100;i++){
      step(r,5);
      assert.ok(a.grounded&&Math.abs(a.y-lid-s.links['lift-basket'].origin.y)<.02);
      const ray={x:a.x,y:a.y+1,z:a.z};
      assert.ok(Math.abs(.5-wallEntry(ray,{...ray,y:a.y-1},s))<.002);
    }
    assert.ok(a.y>55.8);
    for(const id of ['lock-I','lock-II','lock-III']){
      const o=s.blocks.find(p=>p.id===id);
      Object.assign(a,{x:4.7,y:20,z:o.z,grounded:false,vy:-1});step(r,60);
      const closed=a.y;r.route.used[id]=r.time;
      for(let k=0;k<80;k++){
        step(r,3);
        assert.ok(a.grounded&&Math.abs(a.y-closed-s.links[id].origin.y)<.029);
        assert.ok(flightCeiling(a,s)>a.y+.47);
      }
      assert.ok(Math.abs(a.y-37.69)<.02);
    }
  }
});

test('Reverse Lock | 187 m west girder, three sloped landings, horizontal traversal and ceiling underneath',()=>{
  for(const i of [-1,0,1]){
    const r=start(stages[1]),a=r.actor,x=-33.5,z=i*45.84+8;
    const mid=78+Math.sin(i*.82)*15-(16+Math.sin(i*.82)*5.45)*Math.abs(x)/71;
    const top={x,y:mid+5,z},bottom={x,y:mid-3,z};
    const surface=top.y-wallEntry(top,bottom,r.stage)*8;
    if(i===-1)assert.equal(Math.round(surface*3),187);
    assert.ok(surface-mid>.94&&surface-mid<1.04);
    Object.assign(a,top,{vy:-14,grounded:false});
    step(r,78);
    assert.ok(a.grounded);
    assert.ok(Math.abs(surface-a.y)<.002,[i,surface,a.y]);
    step(r,54,{x:1});
    assert.ok(a.x>x+16&&a.y>surface+2.5&&Math.abs(a.y-terrainHeight(a,r.stage))<.005);
    const clearance=flightCeiling({...a,y:38,x,z},r.stage);
    assert.ok(clearance>38&&clearance<surface-9);
    assert.equal(wallEntry({...top,z:z+5},{...bottom,z:z+5},r.stage),Infinity);
    // Approach from the side, with the top over two metres above our feet.
    const testBody={...a,x,z:z+9,y:surface-3.71,grounded:false};
    for(let n=0;n<45;n++)moveBody(testBody,0,-22,1/60,r.stage);
    assert.ok(testBody.z>z+2.43&&testBody.z<z+4.1,testBody.z);
  }
});
test('Reverse Lock | a moving projectile stops on either face and passes through the air between rails',()=>{
  const r=start(stages[1]),x=-33.5,z=-37.84,top=terrainHeight({...r.actor,x,z,y:67},r.stage);
  r.drain();
  for(const d of [-1,1]){
    const p={x,y:top+d*3,z};
    r.shot('enemy',p,{x:0,y:-d,z:0},500,1,1,90,'test',null,0);
    r.flyShots(1/60);
    assert.equal(r.projectiles.length,0);
    const entry=r.drain().find(e=>e.type==='projectileImpact');
    assert.ok(entry);
    assert.ok(d>0?Math.abs(entry.pos.y-top)<.001:entry.pos.y<top-1.9&&entry.pos.y>top-2.1);
  }
  const open={x,y:top+3,z:z+5};
  r.shot('enemy',open,{x:0,y:-1,z:0},500,1,1,90,'test',null,0);
  r.flyShots(1/60);
  assert.equal(r.projectiles.length,1);
});
test('Reverse Lock | the rendered top is the same solid for desktop and Quest',()=>{
  const old=globalThis.document,load=T.TextureLoader.prototype.load;
  const io={noop(){},getContext(){return new Proxy({},{get(){return io.noop;}});}};
  globalThis.document={createElement:()=>({...io}),createElementNS:()=>({...io,addEventListener(){}})};
  T.TextureLoader.prototype.load=()=>new T.Texture();
  try{
    const s=stages[1];
    for(const compact of [true,false]){
      const run=start(s);s.selectDocks(run,compact);
      const root=s.buildWorld(s,compact,compact);root.updateMatrixWorld(true);
      assert.equal(run.stage.compactDocks,root.userData.dockLevel);
      assert.equal(run.stage.sightline.wire,run.stage.wire);
      const steel=root.getObjectByName('wet docks');
      for(const [x,z,y=87] of [[-33.5,-37.84],[23,8],[-35,53.84],[0,52,41],[0,52,61],[-34.31,-4.5],
        [-53.2,-37.84,77],[-55.1,-32.03,35],[55.1,-43.65,35],[-43,-34,76]]){
        const ray=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(0,-1,0));
        const hit=ray.intersectObjects([steel,root.getObjectByName('lock-III')],false)[0];
        assert.ok(hit);
        const from=ray.ray.origin;
        const contact=from.y*(1-wallEntry(from,{x,y:0,z},run.stage));
        assert.ok(Math.abs(hit.point.y-contact)<.009,[compact,x,z,hit.point.y,contact]);
      }
      // The winding deck and the gap outside the chord are separate.
      Object.assign(run.actor,{x:-53.2,z:-37.84,y:74,vy:-4,grounded:false});
      step(run,90);
      assert.ok(run.actor.grounded&&Math.abs(run.actor.y-69.1035)<.002,run.actor.y);
      assert.equal(wallEntry({x:-43,z:-34,y:76},{x:-43,z:-34,y:5},run.stage),Infinity);
      root.userData.dispose();
      const other=start(s);
      assert.equal(other.stage.wire,s.wire);
      s.selectDocks(run,false);assert.equal(run.stage.solids.length,s.solids.length);
    }
  }finally{globalThis.document=old;T.TextureLoader.prototype.load=load;}
});

test('K-17 | ride the shutter to full height, clear the crown and sail through underneath',()=>{
  for(const low of [false,true]){
    const r=start(stages[0]);r.stage.selectDocks(r,low);
    const s=r.stage,a=r.actor,g=s.links['sea-gate'];
    const route=(y,dir=1)=>wallEntry({x:0,y,z:-99.84+dir*8},{x:0,y,z:-99.84-dir*8},s);
    for(const dir of [-1,1]){
      assert.ok(route(6,dir)<.51);
      assert.equal(route(30,dir),Infinity);
    }
    Object.assign(a,{x:6,y:13,z:-99.84,vy:-4,grounded:false});
    step(r,48);assert.ok(a.grounded);const home=a.y;
    r.route.used.hoist=r.time;
    for(let i=0;i<130;i++){
      step(r,4);
      assert.ok(a.grounded&&Math.abs(a.y-(home+g.origin.y))<.095,[low,i,home,a.y,g.origin.y]);
      assert.ok(flightCeiling(a,s)>=a.y+.55);
    }
    assert.equal(g.origin.y,24.8);
    for(const dir of [-1,1]){
      assert.equal(route(6,dir),Infinity);
      assert.ok(route(30,dir)<.51);
    }
    // A clean restart cannot borrow the fully open leaf or moving vessel.
    const fresh=start(stages[0]);
    assert.equal(fresh.stage.links['sea-gate'].origin.y,0);
    Object.assign(a,{x:3,y:10,z:-18,vy:-1,vx:0,vz:0,grounded:false});
    r.route.used.mooring=r.time;
    let under=false;
    for(let i=0;i<282;i++){
      step(r,8);
      const v=s.links.ferry.origin;
      if(i>7){
        assert.ok(a.grounded&&Math.abs(a.y-v.y-8.515)<.04&&Math.abs(a.z-v.z+18)<.05,[i,a.x,a.y,a.z,v.z]);
        if(Math.abs(a.z+99.84)<1.2)under=true;
      }
    }
    assert.ok(under&&Math.abs(s.links.ferry.origin.z+197)<.01);
  }
});

test('K-17 | boarding gap, door and gangway track the ship, leaving the old berth empty',async()=>{
  const {sail}=await import('../dist/src/raven/vessel-support.mjs');
  const old=globalThis.document,load=T.TextureLoader.prototype.load;
  const io={noop(){},getContext(){return new Proxy({},{get(){return io.noop;}});}};
  globalThis.document={createElement:()=>({...io}),createElementNS:()=>({...io,addEventListener(){}})};
  T.TextureLoader.prototype.load=()=>new T.Texture();
  try{
    const s=stages[0];
    for(const low of [false,true]){
      const r=start(s);s.selectDocks(r,low);
      const root=s.buildWorld(s,low,low),ship=root.getObjectByName('K-17 / Last Boat');
      const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);
      r.route.used.mooring=1;
      let passenger;
      for(const t of [.2,2.75,3.3,6.1,9,14]){
        r.time=t;r.flightTime=t;
        sail(r,r.route);root.userData.updateFieldObjects(r);root.updateMatrixWorld(true);
        const offset=r.stage.links.ferry.origin;
        if(passenger){
          assert.ok(Math.abs(r.actor.z-(-18+offset.z))<.001);
          assert.ok(Math.abs(r.actor.y-(7.28+offset.y))<.002);
        }
        const through=wallEntry({x:.44,y:1.73,z:-8+offset.z},{x:.44,y:1.73,z:-11.3+offset.z},r.stage);
        ray.set({x:.44,y:1.73,z:-8+offset.z},new T.Vector3(0,0,-1));
        const shut=ray.intersectObject(ship,true).some(o=>o.distance<3.3&&o.object.name==='sliding door');
        assert.equal(through<1,shut);
        if(t<=1)assert.ok(!shut);
        if(t>3.1)assert.ok(shut);
        assert.equal(r.stage.links.lines.fine.enabled,t<1.57);
        const spots=[[0,-5,4],[5,-7,4],[3,-18,15],[4.4,-20.86,15],[2,-30.6,12],[0,-2.2,8],[2,-18,20]];
        for(const [x,z,y] of spots){
          const p={x,y,z:z+offset.z};
          ray.set(p,down);
          const art=ray.intersectObject(ship,true).find(o=>o.object.geometry?.attributes.alloy)?.point.y;
          const contact=y-(y+6)*wallEntry(p,{...p,y:-6},r.stage);
          if(art==null)assert.ok(Math.abs(contact-root.getObjectByName('floodplain').position.y)<.0001);
          else assert.ok(Math.abs(art-contact)<.004,[low,t,x,z,art,contact]);
        }
        if(!passenger){
          Object.assign(r.actor,{x:3,z:-18,y:7.28+offset.y,grounded:true});passenger=true;
        }
      }
      const a={x:3,z:-18,y:6.5},b={...a,y:.4};
      assert.equal(wallEntry(a,b,r.stage),Infinity);
      assert.equal(wallEntry(a,b,r.stage.sightline),Infinity);
      const replay=start(s);
      assert.equal(wallEntry(a,b,replay.stage),0);
      assert.notEqual(r.stage.links.ferry.origin,replay.stage.links.ferry.origin);
      root.userData.dispose();
    }
  }finally{globalThis.document=old;T.TextureLoader.prototype.load=load;}
});

test('K-17 | a foot supported beyond the centre stays coupled at departure under normal gravity',()=>{
  for(const low of [true,false]){
    const r=start(stages[0]);r.stage.selectDocks(r,low);r.time=1;r.route.used.mooring=1;
    const a=r.actor;
    Object.assign(a,{x:3,y:9,z:-18,vy:-1,vx:0,vz:0,grounded:false});
    step(r,220);
    const p=r.stage.links.ferry.origin;
    assert.ok(a.grounded&&p.z< -3);
    assert.ok(Math.abs(a.y-p.y-8.515)<.01);
    assert.ok(Math.abs(a.z-p.z+18)<.01);
  }
});

test('Dock profiles | a tapered pier and a sideways hexagonal conduit keep their open corners',()=>{
  const pier={x:0,z:0,y:5,sx:8,sy:10,sz:6,shape:'tilt',profile:[0,4,2,2,0]};
  const s={solids:[pier],relief:[]};
  const through=(x,y)=>wallEntry({x,y,z:6},{x,y,z:-6},s);
  assert.equal(through(-2,9.9),Infinity);
  assert.equal(through(-2,2),.25);
  assert.equal(through(2.95,9.9),.25);
  const pipe={x:0,y:4,z:0,sx:6,sy:4,sz:6,shape:'tilt',rx:Math.PI/2,profile:[6,3,3,0,0]};
  const p={solids:[pipe],relief:[]};
  const cast=(x,y)=>wallEntry({x,y,z:88},{x,y,z:-88},p);
  assert.ok(cast(0,6.9)<1);
  assert.equal(cast(2.57,6.9),Infinity);
  assert.ok(cast(2.57,4)<1);
  assert.equal(cast(2.62,4),Infinity);
});

test('Traffic | car ends on the curve, lifting sluices and a banking tender match both visual tiers',async()=>{
  const {syncTraffic}=await import('../dist/src/raven/vessel-support.mjs');
  const old=globalThis.document,load=T.TextureLoader.prototype.load;
  const io={noop(){},getContext(){return new Proxy({},{get(){return io.noop;}});}};
  globalThis.document={createElement:()=>({...io}),createElementNS:()=>({...io,addEventListener(){}})};
  T.TextureLoader.prototype.load=()=>new T.Texture();
  try{
    for(const s of [stages[1],stages[6]])for(const low of [false,true]){
      const r=start(s);s.selectDocks(r,low);
      const root=s.buildWorld(s,low,low),state=r.route;
      function pose(t){
        r.time=t;syncTraffic(r,state);root.userData.updateFieldObjects(r);root.updateMatrixWorld(true);
      }
      function trace(name,mesh,start,finish,miss=false){
        const item=r.stage.links[name];
        const stage={movers:[item.body],rigging:{movers:[item.fine]},relief:[]};
        const a=new T.Vector3(...start).applyMatrix4(mesh.matrixWorld);
        const b=new T.Vector3(...finish).applyMatrix4(mesh.matrixWorld);
        const ray=new T.Raycaster(a,b.clone().sub(a).normalize(),0,a.distanceTo(b));
        const drawn=ray.intersectObject(mesh,true).find(h=>{
          const paint=h.object.geometry?.attributes.alloy;
          return paint&&paint.getW(h.face.a)<2;
        });
        const ab=wallEntry(a,b,stage);
        if(miss){assert.ok(!drawn);assert.equal(ab,Infinity);return;}
        assert.ok(drawn,[low,name,r.time,start]);
        const shot=ab*a.distanceTo(b);
        assert.ok(Math.abs(shot-drawn.distance)<.006,[low,name,r.time,start,drawn.distance,shot]);
      }
      if(s.episode===2){
        state.used['lock-III']=.5;
        const gate=root.getObjectByName('lock-III');
        for(const t of [.4,1.63,2.86,5.1]){
          r.time=t;state.plan.tick(r,state,1/60);pose(t);
          trace('lock-III',gate,[.7,7.1,54],[.7,7.1,-58]);
          trace('lock-III',gate,[9.84,7.1,54],[9.84,7.1,-58]);
          const z=gate.position.z;
          const near=wallEntry({x:0,y:3,z:z+4},{x:0,y:3,z:z-4},r.stage);
          if(t===.4)assert.ok(near<.5);
          if(t>4)assert.equal(near,Infinity);
        }
      }else{
        const train=root.getObjectByName('rail shuttle 0');
        for(const t of [0,4.87,6.31,8.44,14.7]){
          state.trail=t;pose(t);
          trace('car-0',train,[1.01,13,-10.35],[1.01,-2,-10.35]);
          trace('car-0',train,[-2.02,13,11.4],[-2.02,-2,11.4]);
          trace('car-0',train,[4,8,-9.84],[4,.2,-9.84],true);
          trace('car-0',train,[-68,3.12,3.17],[68,3.12,3.17]);
        }
      }
      const tender=root.getObjectByName('tender / lift fans and fuselage');
      const link=r.stage.links.supply;
      const site=state.plan.sites.find(o=>o.carrier);
      assert.ok(!link.body.enabled);
      state.haul={site,since:22,insert:null,release:null};
      for(const t of [22.25,23.41,25.21,27.71,30.71]){
        if(t>26)state.haul.release=26;
        pose(t);assert.ok(link.body.enabled);
        trace('supply',tender,[.21,7,.42],[.21,-7,.42]);
        trace('supply',tender,[.08,7,-3],[.08,-7,-3]);
      }
      pose(31.33);assert.ok(!link.body.enabled);
      assert.ok(!tender.parent.parent.visible);
      root.userData.dispose();
    }
  }finally{globalThis.document=old;T.TextureLoader.prototype.load=load;}
});

test('The railway | a shot crosses zero and travels below the road until the tide, deck or a pylon',()=>{
  const r=start(stages[6]);r.drain();
  r.shot('enemy',{x:-39,y:3,z:111},{x:0,y:-1,z:0},360,1,1,90,'test',null,0);
  r.flyShots(1/60);
  assert.equal(r.projectiles.length,1);assert.ok(r.projectiles[0].y<0);
  r.flyShots(1/60);assert.equal(r.projectiles.length,1);
  r.flyShots(1/60);assert.equal(r.projectiles.length,0);
  const hit=r.drain().find(o=>o.type==='projectileImpact');
  assert.ok(hit&&Math.abs(hit.pos.y+14.036)<.001);
  const stage=r.stage;
  assert.equal(wallEntry({x:-4,y:-7,z:10},{x:4,y:-7,z:10},stage),Infinity);
  assert.equal(terrainHeight({x:0,z:10,y:-7,radius:.5},stage),-12.1);
  assert.equal(terrainHeight({x:0,z:10,y:8,radius:.5},stage),0);
  assert.ok(wallEntry({x:7,y:-6,z:-136},{x:14,y:-6,z:-136},stage)<1);
});

test('The railway | submerged roof clearance holds a climbing frame below the bridge slab',()=>{
  for(const compact of [false,true]){
    const r=start(stages[6]),a=r.actor;
    r.stage.selectDocks(r,compact);
    Object.assign(a,{x:0,y:-11.81,z:10,vy:0,grounded:false});
    const limit=flightCeiling(a,r.stage);
    assert.ok(limit< -3.6&&limit>a.y,String(limit));
    step(r,44,{fly:true});
    assert.ok(Math.abs(a.y-limit)<.005&&a.vy===0,String(a.y));
    assert.ok(a.y+2*a.center<=-3.624);
  }
});

test('Branch | the outer profile stops incoming and outbound rounds on the same triangles as the view',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {iceProfile}=await import('../dist/src/raven/leg07/cirque.mjs');
  const {Vector3,Raycaster,Mesh,MeshBasicMaterial}=T;
  for(const compact of [false,true]){
    const file=await readFile(new URL('../dist/assets/flight/tide/basin'+(compact?'-m':'')+'.bin',import.meta.url));
    const profile=iceProfile(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),compact);
    const mesh=new Mesh(profile.geometry,new MeshBasicMaterial());
    let count=0;
    function check(a,b){
      const dir=b.clone().sub(a),far=dir.length();
      const hit=new Raycaster(a,dir.normalize(),0,far).intersectObject(mesh,false)[0];
      const t=profile.entry(a,b);
      if(!hit){assert.equal(t,Infinity,String([a.toArray(),b.toArray()]));return;}
      assert.ok(Math.abs(t*far-hit.distance)<.001,String([a.toArray(),b.toArray(),t*far,hit.distance]));
      count++;
    }
    for(let j=0;j<44;j++){
      const theta=j*2.399831;
      const x=Math.cos(theta),z=Math.sin(theta);
      const a=new Vector3(x*11,5+(j%7)*11,z*37);
      const b=new Vector3(x*300,1+(j%9)*17,z*380);
      check(a,b);
      check(new Vector3(x*197,296,z*259),new Vector3(x*197,-5,z*259));
    }
    assert.ok(count>=64,String(count));
    const r=start(stages[6]);r.stage.selectDocks(r,compact);
    const slot=compact?1:0;r.stage.berth.ranges[slot]=profile;
    try{
      const a={x:65,y:45,z:2},b={x:284,y:45,z:2};
      const t=wallEntry(a,b,r.stage);assert.ok(t>0&&t<1);
      assert.ok(Math.abs(t-profile.entry(a,b))<.00001);
      assert.equal(profile.entry({x:-66,y:-12,z:-148},{x:66,y:-12,z:148}),Infinity);
    }finally{r.stage.berth.ranges[slot]=null;}
    mesh.geometry.dispose();mesh.material.dispose();
  }
});
test('Branch | both profiles support a drop on the broken ledge and block a horizontal volley',()=>{
  for(const compact of [false,true]){
    const r=start(stages[6]);r.stage.selectDocks(r,compact);
    const a=r.actor;
    Object.assign(a,{x:-61,y:14,z:84,vy:-7,grounded:false});
    const floor=terrainHeight(a,r.stage);
    assert.ok(floor>=10&&floor<=14,String(floor));
    step(r,44);
    assert.ok(a.grounded&&Math.abs(a.y-floor)<.006,String([a.y,floor]));
    assert.ok(wallEntry({x:-38,y:3,z:84},{x:-64,y:3,z:84},r.stage)<.94);
  }
});
test('Opening handles, reels, shutters, buoys and lenses use the visible local frame for both collision layers',async()=>{
  const {syncTraffic}=await import('../dist/src/raven/vessel-support.mjs');
  const old=globalThis.document,load=T.TextureLoader.prototype.load,read=globalThis.fetch;
  const io={noop(){},getContext(){return new Proxy({},{get(){return io.noop;}});}};
  globalThis.document={createElement:()=>({...io}),createElementNS:()=>({...io,addEventListener(){}})};
  T.TextureLoader.prototype.load=()=>new T.Texture();
  globalThis.fetch=(url,opts)=>String(url).startsWith('file:')?
    Promise.resolve(new Response(readFileSync(new URL(url)))):read(url,opts);
  try{
    for(const compact of [false,true]){
      const found=new Set();
      for(const stage of stages.slice(0,8)){
        const r=start(stage);stage.selectDocks(r,compact);
        const s=r.stage,root=s.buildWorld(s,compact,compact);
        for(const t of [1.12,9.47,15.15]){
          r.time=t;
          if(t>2)for(const o of s.berth.sites)r.route.used[o.id]=9.15;
          syncTraffic(r,r.route);
          root.userData.updateFieldObjects(r);
          root.updateMatrixWorld(true);
          if(s.episode===4&&t===9.47){
            // The last peg on the west crank was mistaken for ground paint
            // because its local centre lies at y=0 before rotating.
            const edge={x:-36,y:1.76244,z:40.95539};
            assert.ok(wallEntry(edge,{...edge,x:-41},s)<1);
            const paper={x:-62.064,z:-10.33,y:6},beam={...paper,y:3.8};
            assert.ok(wallEntry(paper,beam,s)<1);
            r.route.log.receipt=true;syncTraffic(r,r.route);
            assert.equal(wallEntry(paper,beam,s),Infinity);
            root.userData.updateFieldObjects(r);
          }
          root.traverseVisible(o=>{
            const key=o.userData.solidJoint;
            if(!key)return;
            const link=s.links[key],which=[s.id,compact,t,key].join('/');
            assert.ok(link?.body.enabled!==false&&link?.fine.enabled!==false&&link?.base.some(v=>v.length),which);
            const p=link.origin,a=o.matrixWorld.elements;
            found.add(key);
            for(const i of [0,1,2,4,5,6,8,9,10,12,13,14]){
              const b=i<12?(p.axes?.[i]??(i%5===0?1:0)):[p.x,p.y,p.z][i-12];
              assert.ok(Math.abs(a[i]-b)<.0001,which+' '+i+' '+[a[i],b]);
            }
          });
        }
        root.userData.dispose?.();
      }
      for(const key of ['seat-00','reel0','reel1','latch','beacon'])assert.ok(found.has(key),key);
      assert.ok(found.size>=16,[...found]);
    }
  }finally{globalThis.document=old;T.TextureLoader.prototype.load=load;globalThis.fetch=read;}
});
