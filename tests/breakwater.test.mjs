import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {berthFinish,movingShadows} from '../dist/src/raven/quay-skin.mjs';
import {dockAir} from '../dist/src/raven/tide-surface.mjs';

test('Breakwater | headsets, entry GPUs and compact flight never request the scan set',async()=>{
  const u={},start=berthFinish(u);
  const io={xr:{isPresenting:true},capabilities:{maxTextureSize:8192}};
  const load=T.TextureLoader.prototype.loadAsync;
  let calls=0;
  T.TextureLoader.prototype.loadAsync=async()=>{calls++;return new T.Texture();};
  try{
    await start(false,io);
    io.xr.isPresenting=false;
    await start(true,io);
    io.capabilities.maxTextureSize=2048;
    await start(false,io);
    assert.equal(calls,0);assert.equal(u.skinLevel.value,0);
  }finally{T.TextureLoader.prototype.loadAsync=load;}
});
test('Breakwater | PC uploads three charts once and reuses them across berths',async()=>{
  const u={},v={},start=berthFinish(u),next=berthFinish(v);
  const load=T.TextureLoader.prototype.loadAsync,raf=globalThis.requestAnimationFrame;
  let uploaded=[];
  const io={xr:{isPresenting:false},capabilities:{maxTextureSize:4096},initTexture:t=>uploaded.push(t.name)};
  T.TextureLoader.prototype.loadAsync=async()=>new T.Texture();
  globalThis.requestAnimationFrame=k=>k();
  try{
    await Promise.all([start(false,io),next(false,io)]);
    assert.deepEqual(uploaded,['quay/breakwater','quay/breakwater-nr','quay/hatching']);
    assert.equal(v.skin.value,u.skin.value);
    assert.equal(v.skinLevel.value,1);
    assert.equal(u.diamond.value.flipY,false);
    await next(true,io);assert.equal(v.skinLevel.value,0);
    assert.equal(u.skinLevel.value,1);
  }finally{
    T.TextureLoader.prototype.loadAsync=load;
    if(raf)globalThis.requestAnimationFrame=raf;else delete globalThis.requestAnimationFrame;
  }
});
test('Breakwater | animated hinges project once and a failed depth pass restores all live materials and layers',()=>{
  const uniforms={sunDir:{value:new T.Vector3(.25,.4,-1).normalize()}},s=movingShadows(uniforms);
  let target='old',count=0;
  const scene=new T.Scene(),actor={x:-33.5,y:62.337,z:-37.84};
  const paint=new T.ShaderMaterial({name:'sortie-rigid-arm-hangar',uniforms:{joints:{value:[new T.Matrix4()]}}});
  const frame=new T.Mesh(new T.BoxGeometry(1,1,1),paint);frame.layers.enable(6);
  const ground=new T.Mesh(frame.geometry,new T.ShaderMaterial({name:'quay'}));
  const mask=frame.layers.mask;
  scene.add(ground,frame);
  const io={xr:{isPresenting:true},setRenderTarget:o=>target=o,getRenderTarget:()=>target,
    render(c,cam){
      assert.ok(cam.layers.test(frame.layers)&&!cam.layers.test(ground.layers));
      assert.equal(frame.material.uniforms.joints,paint.uniforms.joints);
      assert.equal(frame.material.vertexShader,paint.vertexShader);
      assert.equal(frame.material.colorWrite,false);
      if(++count===2)throw Error('Lost device');
    }};
  s.update(io,scene,actor,true);assert.equal(count,0);
  io.xr.isPresenting=false;s.update(io,scene,actor,true);
  assert.equal(count,1);assert.ok(uniforms.casterZ.value.isDepthTexture);
  assert.equal(uniforms.casterOn.value,1);assert.equal(frame.material,paint);
  assert.throws(()=>s.update(io,scene,actor,true),/Lost device/);
  assert.equal(target,'old');assert.equal(frame.material,paint);assert.equal(frame.layers.mask,mask);
  s.clear();assert.equal(uniforms.casterZ.value,null);assert.equal(uniforms.casterOn.value,0);
});
test('Breakwater | mirror shader cannot sample its own active framebuffer',()=>{
  const load=T.TextureLoader.prototype.load;
  T.TextureLoader.prototype.load=()=>new T.Texture();
  try{
    const scene=new T.Scene(),group=new T.Group(),camera=new T.PerspectiveCamera(60,1.62,.12,680);
    const env=dockAir(group,false,{berthLight:new T.Texture(),berthBlend:1});
    camera.position.set(0,5,18);camera.lookAt(0,.4,0);scene.add(group);
    let target=null,count=0;
    const io={xr:{isPresenting:false},extensions:{has:()=>true},domElement:{width:1280},
      setRenderTarget:t=>target=t,getRenderTarget:()=>target,render(sc,cam){
        assert.ok(!env.water.visible&&target.isWebGLRenderTarget);
        assert.equal(env.uniforms.lake.value,null);
        assert.equal(env.uniforms.reflectance.value,0);
        assert.ok(new T.Vector3(0,-1,0).project(cam).z< -1);
        assert.ok(new T.Vector3(0,2,0).project(cam).z> -1);
        count++;
      }};
    for(let i=0;i<2;i++){
      env.reflect(io,scene,camera,-2.19);
      assert.ok(env.uniforms.lake.value.isTexture);
      assert.equal(env.uniforms.reflectance.value,1);
      assert.ok(env.water.visible);assert.equal(target,null);
    }
    assert.equal(count,2);env.clearMirror();
    assert.equal(env.uniforms.lake.value,null);
  }finally{T.TextureLoader.prototype.load=load;}
});
