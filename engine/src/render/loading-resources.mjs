import {DefaultLoadingManager,DirectionalLight,Mesh,MeshStandardMaterial,PerspectiveCamera,PlaneGeometry,
  NoToneMapping,Scene,SRGBColorSpace,WebGLRenderer,WebGLRenderTarget} from 'three';
import './plain-tone.mjs';
import {LoadingCard} from './loading-card.mjs';
import {prepareStereo as configureStereo} from './xr-budget.mjs';

const warmedContexts=new WeakSet();
export async function prepareStereo(renderer,quality,session){
  const gl=renderer.getContext();
  if(!gl.getContextAttributes()?.xrCompatible)await gl.makeXRCompatible();
  if(!warmedContexts.has(renderer)){
    // r187 binds its internal 16x16 RG16F DFG lookup on the first physical
    // material draw. compile() alone cannot upload it. Prime it before setSession.
    const scene=new Scene(),camera=new PerspectiveCamera(60,1,.1,2);
    const mesh=new Mesh(new PlaneGeometry(1,1),new MeshStandardMaterial());
    const light=new DirectionalLight();light.position.z=1;camera.position.z=1;scene.add(mesh,light);
    const target=new WebGLRenderTarget(1,1),previous=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      warmedContexts.add(renderer);
      renderer.domElement.addEventListener('webglcontextrestored',()=>warmedContexts.delete(renderer),{once:true});
    }finally{
      renderer.setRenderTarget(previous);target.dispose();mesh.material.dispose();mesh.geometry.dispose();
    }
  }
  configureStereo(renderer,quality,session);
}

// plain-tone folds the film's curve into the materials; it has to be in place before the first program is linked.
export function createSortieRenderer(){
  const renderer=new WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=SRGBColorSpace;renderer.toneMapping=NoToneMapping;renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');
  renderer.xr.setFramebufferScaleFactor(.9);
  renderer.domElement.setAttribute('aria-label','제1 로그인 게이트 3D 전투 화면');
  return renderer;
}

// This camera can present a headset frame while the Blender parts are still being fetched by the main scene module.
export function createLoadingSeat(){
  const camera=new PerspectiveCamera(65,1,.12,20),panel=new LoadingCard();
  return {panel,async warm(renderer,card){
    const target=new WebGLRenderTarget(32,32,{colorSpace:renderer.outputColorSpace});
    const previous=renderer.getRenderTarget();
    target.isXRRenderTarget=true;
    panel.place(camera,[]);
    try{
      await panel.prepare(renderer,camera,card);
      renderer.setRenderTarget(target);panel.everything(()=>renderer.render(panel.scene,camera));
    }finally{
      renderer.setRenderTarget(previous);target.dispose();
    }
  },draw(renderer,card,veil=0,shutter=null){
    panel.draw(renderer,camera,card,veil,shutter);
  }};
}

// Track starts as well as completions. The manager's public onStart only fires for the first item of an idle batch.
export function trackSceneAssets(optional=[]){
  const manager=DefaultLoadingManager,start=manager.itemStart,end=manager.itemEnd,error=manager.itemError;
  const pending=new Map(),errors=new Set();
  const fallbacks=new Set(optional.filter(Boolean).map(url=>new URL(url,document.baseURI).href));
  let total=0,completed=0,report=null,done=null,fail=null;
  const progress=()=>{
    if(!report)return;
    if(total!==completed){report(completed/total);return;}
    detach();
    if(errors.size){fail(new Error('Scene resources failed: '+[...errors].join(', ')));return;}
    report(1);done();
  };
  const observeStart=url=>{
    total++;pending.set(url,(pending.get(url)||0)+1);start.call(manager,url);
  };
  const observeEnd=url=>{
    end.call(manager,url);
    const left=pending.get(url)||0;
    if(left){pending.set(url,left-1);completed++;progress();}
  };
  const observeError=url=>{if(pending.get(url)&&!fallbacks.has(new URL(url,document.baseURI).href))errors.add(url);error.call(manager,url);};
  function detach(){
    if(manager.itemStart===observeStart)manager.itemStart=start;
    if(manager.itemEnd===observeEnd)manager.itemEnd=end;
    if(manager.itemError===observeError)manager.itemError=error;
  }
  manager.itemStart=observeStart;manager.itemEnd=observeEnd;manager.itemError=observeError;
  return {detach,finish(publish){
    return new Promise((resolve,reject)=>{report=publish;done=resolve;fail=reject;progress();});
  }};
}
