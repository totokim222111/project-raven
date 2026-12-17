import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
process.env.RAVEN_SERIES='return';
const inert=()=>new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:k==='then'?undefined:inert(),
  apply:()=>inert(),construct:()=>inert(),set:()=>true});
globalThis.document??=inert();globalThis.dispatchEvent=()=>{};globalThis.window??=globalThis;globalThis.Image??=class{};
const http=globalThis.fetch;
globalThis.fetch=async()=>({ok:false,status:404});
const dist='../dist/src/';
const {BattleView}=await import(dist+'render/view.mjs');
const {ContractSortie,outfit}=await import(dist+'raven/sortie.mjs');
const {freshProfile}=await import(dist+'raven/profile.mjs');
const {trainingStage}=await import(dist+'raven/training.mjs');
const {arenaRoster}=await import(dist+'raven/season.mjs');
const {generatedArena,arenaBuilders}=await import(dist+'raven/arena-generator.mjs');
const {idleInput}=await import(dist+'engine/combat.mjs');
const {AssaultExposure}=await import(dist+'render/assault-blur.mjs');
const {ClosePassView}=await import(dist+'render/xr-close-tracking.mjs');
const {Film}=await import(dist+'render/lighting.mjs');
const {frontEpoch}=await import(dist+'render/xr-front.mjs');
const {Slipstream}=await import(dist+'render/slipstream.mjs');
globalThis.fetch=http;

function setup(which,aspect=1.78){
 const p=freshProfile();
 const e=arenaRoster.find(s=>s.rank===18);
 const stage=which==='bench'?(arenaBuilders[e.builder]??generatedArena)(e,0):trainingStage(which,p);
 const r=new ContractSortie(stage,outfit(p));
 const v={renderer:{xr:{isPresenting:false}},cabin:new T.Group(),xrHud:{mesh:{}},rig:new T.Group(),
   camera:new T.PerspectiveCamera(62,aspect,.1,2000),glass:{layout:{deck:true}},response:{x:0,y:0},closePass:new ClosePassView(),resetCamera:true,assault:new AssaultExposure()};
 const tick=(inputs={},dt=1/60)=>{
   r.step({...idleInput(),...inputs},dt);
   v.assault.update(r,dt,true);
   v.assaultVisual=v.assault.amount*Math.min(.88,v.assault.speed/86+v.assault.surge*.11);
   BattleView.prototype.follow.call(v,r,dt);
   v.camera.updateMatrixWorld(true);
 };
 return {v,r,tick};
}

for(const stage of ['tr-02','bench']){
  test(stage+' | QB must not copy a partial canvas into the full-screen effect',()=>{
    const {v,r}=setup(stage);
    let target,world,copies=0;
    const canvas={width:1366,height:768},film=new Film();
    Object.assign(v,{
      film,stage:r.stage,scene:new T.Scene(),combiner:{drawFlat(){}},impactBlur:0,
      optics:{sunUv:new T.Vector2(),hotUv:new T.Vector2(),hotColor:new T.Color()},
      governor:{budget:{scale:1}},response:{heat:0}
    });
    Object.assign(v.renderer,{
      domElement:canvas,capabilities:{maxSamples:2},
      setRenderTarget(dst){target=dst;},
      render(scene,camera){if(scene===v.scene){assert.equal(camera,v.camera);world=target;}},
      copyFramebufferToTexture(tex){
        copies++;
        assert.equal(tex.image.width,canvas.width);
        assert.equal(tex.image.height,canvas.height);
      }
    });
    for(const scale of [1,.96,.85,.72,.67,.62,.99,1]){
      const w=Math.floor(canvas.width*scale),h=Math.floor(canvas.height*scale);
      v.governor.budget.scale=scale;
      film.resize(w,h);
      for(const boost of [0,.5,0]){
        target=null;world=undefined;v.assaultVisual=boost;
        BattleView.prototype.renderFrame.call(v);
        assert.equal(target,null);
        assert.notEqual(world,undefined);
        if(scale<1&&(boost||scale<.98)){
          assert.equal(world,film.scaled);
          assert.deepEqual([world.width,world.height],[w,h]);
          assert.equal(film.uniforms.image.value,world.texture);
          assert.equal(film.uniforms.shutter.value,boost*.238);
        }else assert.equal(world,null);
      }
    }
    // Even a single row of difference makes framebuffer copy unsafe.
    film.resize(canvas.width,canvas.height-1);
    v.assaultVisual=.4;
    BattleView.prototype.renderFrame.call(v);
    assert.equal(world,film.scaled);
    assert.equal(copies,2);
  });

  test(stage+' | lateral QB leaves the reticle clear with free aim and hard lock',()=>{
    for(const [aspect,hz] of [[16/9,60],[844/390,30]])for(const hard of [false,true]){
      const {v,r,tick}=setup(stage,aspect);
      for(let i=0;i<(stage==='bench'?315:41);i++)tick({lock:hard&&i===(stage==='bench'?308:37)});
      assert.equal(r.hard,hard);
      const start=v.camera.quaternion.clone();
      let samples=0;
      for(let i=0;i<hz*.4;i++){
        tick({qb:i===0,x:i<hz*.17?1:0},1/hz);
        if(r.actor.qb>0)samples++;
        const a=r.actor,body=new T.Vector3(a.x,a.y+a.center,a.z).project(v.camera);
        assert.ok(body.x<-.09,'chassis across centre at '+hz+' Hz, x='+body.x);
        if(hard){
          const t=r.target,at=new T.Vector3(t.x,t.y+t.center,t.z).project(v.camera);
          assert.ok(Math.hypot(at.x,at.y)<1e-6);
        }else assert.ok(v.camera.quaternion.angleTo(start)<1e-6);
      }
      assert.ok(samples>0);
    }
  });

  test(stage+' | WebXR QB keeps both eye projections and bypasses flat postprocessing',()=>{
    const {v,r,tick}=setup(stage);
    const cameras=[-.032,.032].map(x=>{
      const eye=new T.PerspectiveCamera(93,1,.05,1500);
      eye.position.set(x,.03,.01);
      eye.projectionMatrix.elements[8]=x*2;
      return eye;
    });
    const projections=cameras.map(eye=>eye.projectionMatrix.clone());
    const scene=new T.Scene(),slipstream=new Slipstream(scene);
    let frames=0;
    Object.assign(v,{
      run:r,stage:r.stage,scene,slipstream,aperture:{fit(eyes){assert.equal(eyes,cameras);}},
      seated:true,seatAngle:0,seatEpoch:frontEpoch(),seatCorrection:new T.Quaternion()
    });
    v.cabin.userData.hull=new T.Group();
    Object.assign(v.renderer,{
      domElement:{addEventListener(){}},info:{autoReset:false,render:{calls:0}},
      xr:{isPresenting:true,getCamera:()=>({cameras}),getFrame:()=>({}),cameraAutoUpdate:true},
      properties:new WeakMap(),compile(){},
      render(world,cam){
        assert.equal(world,scene);assert.equal(cam,v.camera);
        assert.equal(this.xr.cameraAutoUpdate,false);
        frames++;
      }
    });
    for(let i=0;i<(stage==='bench'?315:41);i++)tick();
    const start=v.rig.quaternion.clone();
    let boosted=false;
    for(let i=0;i<32;i++){
      tick({qb:i===0,x:i<14?1:0},1/72);
      v.time=r.time;
      BattleView.prototype.renderFrame.call(v,true);
      boosted||=r.actor.qb>0&&slipstream.mesh.visible;
      assert.ok(v.rig.quaternion.angleTo(start)<1e-6);
      assert.equal(v.renderer.xr.cameraAutoUpdate,true);
      cameras.forEach((eye,j)=>assert.ok(projections[j].equals(eye.projectionMatrix)));
      if(slipstream.mesh.visible)assert.ok(Math.abs(slipstream.mesh.position.x)<1e-8);
    }
    assert.ok(boosted);
    assert.equal(frames,32);
  });
}

for(const drive of ['ab','qb'])for(const touchPilot of [false,true]){
  test(drive+' | passing the target at point blank cannot leave a permanent free-look offset, touch='+touchPilot,()=>{
    for(const side of [-1,1]){
      const {r,v,tick}=setup('tr-02',touchPilot?844/390:16/9);
      for(let i=0;i<42;i++)tick({lock:i===37,touchPilot});
      const t=r.target;r.units=[t];
      Object.assign(t,{x:side*.45,z:53,y:r.actor.y+r.frame.sightHeight-t.center});
      r.enemy=()=>{};r.progress=()=>{};
      for(let i=0;i<64&&r.actor.z>53.12;i++)tick({[drive]:i===0,z:1,touchPilot});
      assert.ok(r.actor.z<=53.12&&r.hard&&r.target===t);
      t.hp=0;
      for(let i=0;i<90;i++)tick({touchPilot});
      assert.ok(!r.target&&r.hard);
      const d=v.camera.getWorldDirection(new T.Vector3());
      const yaw=Math.atan2(d.x,-d.z)-r.view.yaw;
      assert.ok(Math.cos(yaw)>Math.cos(.04),'forward must match the displayed course');
      assert.ok(Math.abs(Math.asin(d.y)-r.view.pitch)<.04);
      if(touchPilot)assert.ok(Math.abs(r.view.pitch)<.03);
    }
  });
}
