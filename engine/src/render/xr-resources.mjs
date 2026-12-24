import {DoubleSide,Group,WebGLRenderTarget} from 'three';
import {xrDiagnostics} from './xr-budget.mjs';
import {frameSubmitted,pace} from './frame-budget.mjs';

const caches = new WeakMap();
const submitted = new WeakMap();
const afterSubmission = new WeakMap();
function sceneCache(renderer, scene) {
  let scenes = caches.get(renderer);
  if (!scenes) {
    scenes = new WeakMap();
    caches.set(renderer, scenes);
    renderer.domElement.addEventListener('webglcontextrestored', () => caches.delete(renderer), {once:true});
  }
  let cache = scenes.get(scene);
  if (!cache) {
    cache = {materials:new WeakMap(), batch:new Group(), skeletons:new Map(),twoSided:[],indices:new Set(),vertices:new Set(),serial:0};
    scenes.set(scene, cache);
  }
  return cache;
}

function upload(renderer, texture, lateHUD) {
  if (!texture?.isTexture || texture.isRenderTargetTexture || texture.isDepthTexture || !texture.version) return;
  if (lateHUD && lateHUD.has(texture)) return;
  if (renderer.properties.get(texture).__version !== texture.version && texture.image)
    renderer.initTexture(texture);
}

// Keep scene traversal in the preparation phase. New assets, LOD swaps and
// newly visible effects use the same path as the first frame of a new room.
export function renderStereoScene(renderer, scene, camera, hudPanels=null,prepareAll=false) {
  if (!renderer.xr.isPresenting) return renderer.render(scene,camera);
  const frame=renderer.xr.getFrame();
  if (frame && xrDiagnostics.flags.has('onepass') && submitted.get(renderer)===frame) return;
  if (frame) submitted.set(renderer,frame);
  const culled=xrDiagnostics.flags.has('nocull')?[]:null;
  if(culled)scene.traverseVisible(obj=>{if(obj.frustumCulled){obj.frustumCulled=false;culled.push(obj);}});
  try{
    return prepareScene(renderer,scene,camera,hudPanels,prepareAll,true);
  }finally{
    if(culled)for(const object of culled)object.frustumCulled=true;
    const pending=afterSubmission.get(renderer);
    if(pending?.size){
      afterSubmission.delete(renderer);
      for(const resume of pending)setTimeout(resume,0);
    }
    frameSubmitted();
  }
}

// XR-WAIT: a headset that stops drawing (taken off, system menu) must not hold the preparation; the work
// behind it does not need the frame itself, only a gap between frames.
export const frameLimit=250;
export function afterLoadingFrame(renderer,session,limit=frameLimit){
  // Keep the headset framebuffer owned by Three's animation callback.
  return new Promise(resolve=>{
    let pending=afterSubmission.get(renderer);
    if(!pending)afterSubmission.set(renderer,pending=new Set());
    const finish=()=>{
      clearTimeout(timer);
      pending.delete(finish);
      session.removeEventListener('end',finish);
      resolve();
    },timer=setTimeout(finish,limit);
    session.addEventListener('end',finish,{once:true});
    pending.add(finish);
  });
}

// XR-TRANSITION: behind the shutter the warm-up advances in small mesh groups and
// yields to the next frame once the frame's work budget is spent (frame-budget.mjs).
const warmGroup=12;
export async function warmStereoScene(renderer,scene,camera,hudPanels=null,{paced=false}={}){
  if((!hudPanels&&!paced)||!renderer.xr.getFrame())return prepareScene(renderer,scene,camera,null,true,false);
  const session=renderer.xr.getSession();
  if(!hudPanels){
    const meshes=[],materials=new WeakMap();
    scene.traverse(mesh=>{if(mesh.geometry&&mesh.layers.mask)meshes.push(mesh);});
    await afterLoadingFrame(renderer,session);
    const compiling=[];
    for(let i=0;i<meshes.length;i+=warmGroup){
      await pace();
      if(renderer.xr.getSession()!==session)return;
      compiling.push(prepareScene(renderer,scene,camera,null,true,false,meshes.slice(i,i+warmGroup),materials));
    }
    await Promise.all(compiling);
    return;
  }
  const headsetTarget=renderer.getRenderTarget();
  const colorSpace=headsetTarget?.texture.colorSpace??renderer.outputColorSpace;
  const eyes=renderer.xr.getCamera().cameras;
  const staged=hudPanels.length>0;
  const cameras=(eyes.length?(staged?eyes:eyes.slice(0,1)):[camera]).map(eye=>{
    const clone=eye.clone(false);clone.matrixWorldAutoUpdate=false;return clone;
  });
  if(staged){
    const meshes=[],materials=new WeakMap();
    scene.traverse(mesh=>{if(mesh.geometry&&mesh.layers.mask)meshes.push(mesh);});
    await afterLoadingFrame(renderer,session);
    const compiling=[];
    for(let i=0;i<meshes.length;i+=warmGroup){
      await pace();
      if(renderer.xr.getSession()!==session)return;
      compiling.push(prepareScene(renderer,scene,camera,null,true,false,meshes.slice(i,i+warmGroup),materials));
    }
    await Promise.all(compiling);
  }else{
    await prepareScene(renderer,scene,camera,null,true,false);
  }
  // Reuse the headset's shader color space. The scratch image is discarded,
  // so it needs no multisample resolve into an XR-formatted color texture.
  const size=staged?128:64,target=new WebGLRenderTarget(size,size,{colorSpace});
  target.isXRRenderTarget=true;
  try{
    for(const eye of cameras){
      if(staged)await afterLoadingFrame(renderer,session);
      else await new Promise(resolve=>setTimeout(resolve,0));
      if(renderer.xr.getSession()!==session)return;
      await primeStereoEye(renderer,scene,eye,hudPanels,target);
    }
  }finally{target.dispose();}
}

function primeStereoEye(renderer,scene,camera,hudPanels,target){
  const previous=renderer.getRenderTarget(),enabled=renderer.xr.enabled;
  const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
  const activeSession=renderer.xr.getSession?.();
  try{
    renderer.xr.enabled=false;
    renderer.setRenderTarget(target);
    prepareScene(renderer,scene,camera,hudPanels,true,true);
  }finally{
    // The WebXR manager binds the active XR swapchain in its next callback.
    // Outside that callback the headset's opaque framebuffer is unavailable.
    renderer.setRenderTarget(previous?.isXRRenderTarget?null:previous,face,level);
    renderer.xr.enabled=enabled;
  }
  const gl=renderer.getContext(),fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!fence)return Promise.resolve();
  gl.flush();
  const deadline=(globalThis.performance?.now?.()??Date.now())+2500;
  return new Promise(resolve=>{
    const poll=()=>{
      const now=globalThis.performance?.now?.()??Date.now();
      if(gl.isContextLost?.()||now>=deadline||(activeSession&&renderer.xr.getSession?.()!==activeSession)){
        try{gl.deleteSync(fence);}catch{}
        resolve();return;
      }
      if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){setTimeout(poll,8);return;}
      gl.deleteSync(fence);
      resolve();
    };
    poll();
  });
}

function prepareScene(renderer,scene,camera,hudPanels,prepareAll,submit,meshes=null,warmMaterials=null){
  const cache=sceneCache(renderer,scene),serial=++cache.serial;
  const {batch,skeletons,twoSided} = cache;
  // The loading cover can use different light visibility and render targets.
  // Warm GPU resources there, then validate the live program variants before
  // the first submission under the actual stereo scene state.
  const materials=submit?cache.materials:warmMaterials??new WeakMap();
  const lateHUD = hudPanels && xrDiagnostics.flags.has('latehud') ?
    new Set(hudPanels.map(mesh=>mesh.material?.map??mesh.material?.uniforms?.marks?.value)) : null;
  const visit = (mesh,material) => {
    if (!material?.visible) return;
    let slots = materials.get(material);
    const properties=renderer.properties.get(material);
    if (!slots || slots.version!==material.version || slots.properties!==properties || slots.uniforms !== material.uniforms) {
      slots = {properties, version:material.version,variants:new Set(), maps:Object.keys(material).filter(key => key==='map' || key.endsWith('Map')),
        uniforms:material.uniforms, samplers:Object.values(material.uniforms??{}).filter(u => u.value?.isTexture || u.value==null || Array.isArray(u.value))};
      materials.set(material,slots);
    }
    if (slots.serial!==serial) {
      slots.serial=serial;
      if(material.transparent&&material.side===DoubleSide&&!material.forceSinglePass)twoSided.push(material);
      for (const key of slots.maps) upload(renderer,material[key],lateHUD);
      for (const uniform of slots.samplers) {
        if (Array.isArray(uniform.value)) {
          for (const value of uniform.value) upload(renderer,value,lateHUD);
        } else upload(renderer,uniform.value,lateHUD);
      }
    }
    const attributes=mesh.geometry.attributes;
    const variant=Number(!!mesh.isSkinnedMesh) | Number(!!mesh.isInstancedMesh)<<1 |
      Number(!!mesh.instanceColor)<<2 | Number(!!attributes.color)<<3 | Number(!!attributes.tangent)<<4;
    if (!slots.variants.has(variant)) {
      slots.variants.add(variant);batch.children.push(mesh);
    }
  };
  try {
    const traverse=submit?scene.traverseVisible:scene.traverse;
    const prepare=mesh=>{
      if (!mesh.geometry || !mesh.layers.mask) return;
      if (mesh.geometry.index) cache.indices.add(mesh.geometry.index);
      if (prepareAll||xrDiagnostics.flags.has('prebuffer')) {
        const attrs=mesh.geometry.attributes;
        for (const key in attrs) cache.vertices.add(attrs[key]);
        if (mesh.instanceMatrix) cache.vertices.add(mesh.instanceMatrix);
        if (mesh.instanceColor) cache.vertices.add(mesh.instanceColor);
      }
      if (Array.isArray(mesh.material)) mesh.material.forEach(m => visit(mesh,m));
      else visit(mesh,mesh.material);
      if (!mesh.isSkinnedMesh || skeletons.has(mesh.skeleton)) return;
      // Three computes the final palette in projectObject, after world matrices
      // update and before either eye draws. Upload that exact palette there.
      const skeleton=mesh.skeleton, update=skeleton.update;
      skeletons.set(skeleton,Object.hasOwn(skeleton,'update')?update:null);
      skeleton.update=function () {
        if (!this.boneTexture) this.computeBoneTexture();
        update.call(this);
        upload(renderer,this.boneTexture,false);
      };
    };
    const health=submit&&renderer.xr.enabled&&renderer.userDataXRHealth;
    if(health){
      health.startScene();
      traverse.call(scene,mesh=>{health.inspect(mesh);prepare(mesh);});
      health.endScene();
    }else if(meshes)meshes.forEach(prepare);else traverse.call(scene,prepare);
    renderer.prepareXRBuffers?.(cache.indices,cache.vertices);
    if(!submit){
      if(batch.children.length)return renderer.compileAsync(batch,renderer.xr.getCamera(),scene);
      return Promise.resolve();
    }
    if(batch.children.length)renderer.compile(batch,renderer.xr.getCamera(),scene);
    renderer.render(scene,camera);
  } finally {
    batch.children.length=0;
    cache.indices.clear();cache.vertices.clear();
    // Three changes the material version internally when drawing back/front
    // faces. Preserve that version so the next application edit is detectable.
    for(const material of twoSided)materials.get(material).version=material.version;
    twoSided.length=0;
    for (const [skeleton,update] of skeletons) {
      if(update)skeleton.update=update;else delete skeleton.update;
    }
    skeletons.clear();
  }
}
