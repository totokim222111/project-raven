import {DefaultLoadingManager,PerspectiveCamera,SRGBColorSpace,WebGLRenderer} from 'three';
import {LoadingCard} from './loading-card.mjs';
export {prepareStereo} from './xr-budget.mjs';

export function createSortieRenderer(){
  const renderer=new WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=SRGBColorSpace;renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');
  renderer.xr.setFramebufferScaleFactor(.9);
  renderer.domElement.setAttribute('aria-label','제1 로그인 게이트 3D 전투 화면');
  return renderer;
}

// This camera can present a headset frame while the Blender parts are still being fetched by the main scene module.
export function createLoadingSeat(){
  const camera=new PerspectiveCamera(65,1,.12,20),panel=new LoadingCard();
  return {panel,draw(renderer,card){
    if(renderer.xr.getCamera().cameras.length)renderer.xr.updateCamera(camera);
    panel.draw(renderer,camera,card);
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
