// The projection layer's resolution is chosen before setSession. Quality changes in the cockpit can update foveation live.
const pcvrOptions={
  low:{scale:.85,foveation:0},
  auto:{scale:.95,foveation:0},
  high:{scale:1.0,foveation:0}
};
const standaloneOptions={
  low:{scale:.78,foveation:.90},
  auto:{scale:.85,foveation:.75},
  high:{scale:.96,foveation:.45}
};
const reliefBoost=[0,.15,.30];
let xrProfilePref='auto';
try{
  const qp=new URLSearchParams(globalThis.location?.search).get('xrprofile');
  if(['auto','pcvr','standalone'].includes(qp))xrProfilePref=qp;
}catch{}

export function standaloneHeadset(browser=globalThis.navigator){
  if(!browser)return false;
  return Boolean(browser.userAgentData?.mobile||/\b(?:Quest|OculusBrowser|Wolvic|PicoBrowser|Android)\b/i.test(browser.userAgent??''));
}

export function setXrProfilePreference(pref){
  xrProfilePref=['auto','pcvr','standalone'].includes(pref)?pref:'auto';
  return xrProfilePref;
}

export function getXrProfilePreference(){return xrProfilePref;}

export function resolveXrMode(pref=xrProfilePref,browser=globalThis.navigator){
  if(pref==='pcvr')return 'pcvr';
  if(pref==='standalone')return 'standalone';
  return standaloneHeadset(browser)?'standalone':'pcvr';
}

export function isStandaloneXR(pref=xrProfilePref,browser=globalThis.navigator){
  return resolveXrMode(pref,browser)==='standalone';
}

export function isPcvrXR(pref=xrProfilePref,browser=globalThis.navigator){
  return resolveXrMode(pref,browser)==='pcvr';
}

export function displayModeOf(session,pref=xrProfilePref,browser=globalThis.navigator){
  if(!session)return 'desktop';
  return isStandaloneXR(pref,browser)?'standalone-vr':'pcvr';
}

export function displayModeLabel(mode){
  if(mode==='pcvr')return 'PCVR';
  if(mode==='standalone-vr'||mode==='standalone')return '단독 VR';
  return '데스크톱';
}

export function stereoConfig(quality,standalone=isStandaloneXR()){
  const table=standalone?standaloneOptions:pcvrOptions;
  return table[quality]??table.auto;
}

export function applySessionQuality(renderer,quality,session=renderer.xr.getSession(),relief=0,standalone=isStandaloneXR()){
  if(!session)return;
  const config=stereoConfig(quality,standalone);
  const bump=reliefBoost[Math.max(0,Math.min(reliefBoost.length-1,relief|0))]??0;
  const foveation=(!standalone||xrDiagnostics.flags.has('nofov'))?0:Math.min(1,config.foveation+bump);
  if(renderer.xr.getFoveation?.()!==foveation){try{renderer.xr.setFoveation(foveation);}catch{}}
  if(!standalone)return;
  const rates=session.supportedFrameRates;
  if(!rates?.length||!session.updateTargetFrameRate)return;
  if(rates.includes(72)&&session.frameRate!==72)session.updateTargetFrameRate(72).catch(()=>{});
}

export function safeStereoScale(quality,session,standalone=isStandaloneXR(),runtime=globalThis){
  if(xrDiagnostics.scale!=null)return xrDiagnostics.scale;
  let scale=stereoConfig(quality,standalone).scale;
  if(!standalone){
    scale=Math.min(1,scale);
    try{
      const nativeMax=runtime.XRWebGLLayer?.getNativeFramebufferScaleFactor?.(session);
      if(Number.isFinite(nativeMax)&&nativeMax>0)scale=Math.min(scale,nativeMax);
    }catch{}
  }
  return scale;
}

export function prepareStereo(renderer,quality,session,standalone=isStandaloneXR()){
  renderer.xr.setFramebufferScaleFactor(safeStereoScale(quality,session,standalone));
  configureProjectionSamples(renderer,xrDiagnostics.flags.has('nomsaa'),ignoreXRDepth(standalone));
  applySessionQuality(renderer,quality,session,0,standalone);
}
// URL settings survive a reload without changing the saved flight profile.
export const diagnosticLabels={meter:'프레임 표시와 60초 기록',nohud:'전투 HUD 끄기',nofov:'고정 포비에이션 끄기',
  latehud:'HUD 사전 업로드 끄기',nobatch:'지형 배치 끄기',nofog:'해무 끄기',nofx:'연막·발광 효과 끄기',nomsaa:'MSAA 끄기 · VR 재입장',
  onepass:'프레임당 단일 제출 강제',nodepth:'깊이 제출 끄기 · VR 재입장',nolayers:'기본 XR 레이어 · VR 재입장',frozen:'기존 프레임 시각 사용',
  depth:'깊이 제출 켜기 · VR 재입장',terrain:'지형만 표시',nocull:'프러스텀 컬링 끄기',prebuffer:'동적 버퍼 사전 업로드',noscreen:'화면 공간 효과 끄기',autocam:'제출 직전 눈 행렬 갱신'};
export const sessionDiagnosticKeys=new Set(['nomsaa','nolayers','nodepth','depth']);
export const ignoreXRDepth=(standalone=isStandaloneXR())=>xrDiagnostics.flags.has('nodepth')||(standalone&&!xrDiagnostics.flags.has('depth'));
export const diagnosticHelp={
  meter:'양안 포즈, 드로, GL 작업과 프레임 간격을 기록합니다.',
  onepass:'한 XR 프레임에서 두 번째 렌더 요청을 막습니다.',
  frozen:'예측 표시 시각 대신 기존 애니메이션 콜백 시각을 씁니다.',
  nodepth:'재입장 후 컴포지터에 깊이를 보내지 않습니다.',
  nolayers:'재입장 후 기본 XRWebGLLayer로 그립니다.',
  nomsaa:'재입장 후 눈 버퍼의 다중 표본 처리를 끕니다.',
  latehud:'전투 HUD 캔버스를 처음 그릴 때 업로드합니다.',
  nohud:'전투 유리 HUD와 표적·비행 계기를 숨깁니다.',
  nofov:'고정 포비에이션을 0으로 설정합니다.',
  nobatch:'지형 기물을 개별적으로 그립니다.',
  nofog:'항만 해무를 숨깁니다.',
  nofx:'동적 연막·발광과 돌입 효과를 숨깁니다.',
  depth:'컴포지터 깊이 제출을 요청합니다.',terrain:'기체·탄·잔해와 콕핏을 숨깁니다.',
  nocull:'XR 장면의 카메라 프러스텀 컬링을 끕니다.',prebuffer:'정점·인스턴스 속성을 미리 올립니다.',noscreen:'주변부 속도선과 화면 기반 필터를 끕니다.',
  autocam:'Three가 전투 장면 제출 직전에 눈 행렬을 다시 계산합니다.'
};
export function readDiagnostics(search){
  const params=new URLSearchParams(search);
  const flags=new Set((params.get('xrdiag')||'').split(',').filter(key=>Object.hasOwn(diagnosticLabels,key)));
  const n=Number(params.get('xrscale'));
  return {flags,scale:n>0&&Number.isFinite(n)?Math.min(1.25,Math.max(.5,n)):null};
}
const prefKey='gulf-sortie.xr.diagnostics.v2';
const query=new URLSearchParams(globalThis.location?.search);
try{
  if(!query.has('xrdiag'))query.set('xrdiag',localStorage.getItem(prefKey)||'');
  if(!query.has('xrscale'))query.set('xrscale',localStorage.getItem(prefKey+'.scale')||'');
}catch{}
export const xrDiagnostics=readDiagnostics(query);
export let pendingDiagnostics=new Set(xrDiagnostics.flags);
function storeDiagnostic(param,key,value){
  const url=new URL(location.href);
  url.searchParams.set(param,value);
  try{localStorage.setItem(key,value);if(!value)url.searchParams.delete(param);}catch{}
  if(url.href!==location.href)try{history.replaceState(history.state,'',url);}catch{}
}
export function selectDiagnostics(keys,defer=false){
  pendingDiagnostics=readDiagnostics(new URLSearchParams({xrdiag:keys})).flags;
  if(!defer)applyPendingDiagnostics();
  storeDiagnostic('xrdiag',prefKey,[...pendingDiagnostics].join(','));
}
export function applyPendingDiagnostics(){xrDiagnostics.flags=new Set(pendingDiagnostics);}
export function applyLiveDiagnostics(){
  xrDiagnostics.flags=liveDiagnosticFlags(xrDiagnostics.flags,pendingDiagnostics);
}
export function liveDiagnosticFlags(active,pending){
  return new Set([...pending].filter(key=>!sessionDiagnosticKeys.has(key))
    .concat([...active].filter(key=>sessionDiagnosticKeys.has(key))));
}

// The render target belongs to the compositor. Repair a mismatched pair from this
// frame only, before any world, cockpit or loading cameras derive their transforms.
const corrections=new WeakMap();
export function stereoCorrections(xr){return corrections.get(xr)??0;}
function differs(m,a){
  for(let i=0;i<16;i++)if(m.elements[i]!==a[i])return true;
  return false;
}
export function alignStereoViews(xr,views){
  const layer=xr.getBaseLayer?.(),pair=xr.getCamera?.(),eyes=pair?.cameras;
  if(eyes?.length!==2||views?.length!==2||!layer?.getViewport)return 0;
  let repaired=0;
  for(let i=0;i<2;i++){
    const view=views[i],eye=eyes[i],local=view.transform.matrix;
    if(differs(eye.matrix,local)){
      eye.matrix.fromArray(local);
      eye.matrix.decompose(eye.position,eye.quaternion,eye.scale);
      if(i===0){
        pair.matrix.copy(eye.matrix);
        pair.matrix.decompose(pair.position,pair.quaternion,pair.scale);
      }
      repaired|=1;
    }
    if(differs(eye.projectionMatrix,view.projectionMatrix)){
      eye.projectionMatrix.fromArray(view.projectionMatrix);
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      repaired|=2;
    }
    // Respect asymmetric runtime viewports. Never split the canvas in half or
    // borrow the other eye's rectangle, even during a resolution change.
    const rect=layer.getViewport(view),v=eye.viewport;
    if(rect?.width>0&&rect.height>0&&(v.x!==rect.x||v.y!==rect.y||v.z!==rect.width||v.w!==rect.height)){
      v.set(rect.x,rect.y,rect.width,rect.height);repaired|=4;
    }
  }
  if(repaired)corrections.set(xr,stereoCorrections(xr)+1);
  return repaired;
}

// Three retains the previous ArrayCamera and framebuffer when no pose was available.
export function stereoViewerPose(renderer,frame){
  const space=renderer.xr.getReferenceSpace();
  const pose=space&&frame.getViewerPose(space),views=pose?.views;
  if(views?.length!==2||views[0].eye===views[1].eye||views[0].eye==='none'||views[1].eye==='none')return null;
  alignStereoViews(renderer.xr,views);
  return pose;
}
export function saveDiagnosticScale(value){
  xrDiagnostics.scale=value;
  storeDiagnostic('xrscale',prefKey+'.scale',value?String(value):'');
}
export const layerSettings=new WeakMap();
export function presentationStamp(stamp,frame){
  return !xrDiagnostics.flags.has('frozen')&&Number.isFinite(frame?.predictedDisplayTime)?frame.predictedDisplayTime:stamp;
}

// The runtime owns the projection textures. Configure Three's multisample target
// before its first attachment, without changing the canvas context used on desktop.
export function configureProjectionSamples(renderer,disable,noDepth=false){
  const attach=renderer.setRenderTargetTextures;
  if((!disable&&!noDepth)||!attach)return;
  renderer.setRenderTargetTextures=function(target,color,depth){
    if(target.isXRRenderTarget){
      if(disable)target.samples=0;
      if(noDepth)target.resolveDepthBuffer=target.resolveStencilBuffer=target.storeMultisampledDepthBuffer=target.storeMultisampledStencilBuffer=false;
      renderer.setRenderTargetTextures=attach;
    }
    return attach.call(this,target,color,depth);
  };
  const restore=()=>{renderer.setRenderTargetTextures=attach;renderer.xr.removeEventListener('sessionend',restore);};
  renderer.xr.addEventListener('sessionend',restore);
}

// Three r187 copies the desktop context's antialias bit into XRWebGLLayerInit.
// The legacy layer has no setter. Override that single construction during this
// diagnostic session, leaving the shared desktop context and other sessions alone.
export async function attachStereoSession(renderer,session,runtime=globalThis,standalone=isStandaloneXR()){
  const xr=renderer.xr,flags=xrDiagnostics.flags;
  // Three r187 switches to XRWebGLBinding.createProjectionLayer whenever Chrome exposes it on the prototype,
  // even when 'layers' was not negotiated on the session. On Desktop PCVR (SteamVR / Meta Link OpenXR),
  // XRProjectionLayer stalls before frame 1 while standard XRWebGLLayer (baseLayer) submits frames cleanly.
  // Quest uses the browser-owned stereo framebuffer. Keep the previous
  // projection path available for a hardware A/B via ?xrlayer=projection.
  const quest=/Quest|OculusBrowser/i.test(runtime.navigator?.userAgent??'');
  const baseOnQuest=quest&&!!runtime.XRWebGLLayer&&query.get('xrlayer')!=='projection';
  const legacy=flags.has('nolayers')||!standalone||baseOnQuest;
  const noDepth=ignoreXRDepth(standalone),noAA=flags.has('nomsaa');
  const Binding=runtime.XRWebGLBinding,Layer=runtime.XRWebGLLayer;
  const projection=!!Binding?.prototype?.createProjectionLayer;
  const undo=[];
  function replace(owner,key,value){
    const descriptor=Object.getOwnPropertyDescriptor(owner,key);
    Object.defineProperty(owner,key,{configurable:descriptor?.configurable??true,enumerable:descriptor?.enumerable??false,
      writable:descriptor?.writable??true,value});
    undo.push(()=>{if(descriptor)Object.defineProperty(owner,key,descriptor);else delete owner[key];});
  }
  try{
    if(legacy&&projection){
      // r187 checks the constructor prototype even when layers were not requested.
      replace(runtime,'XRWebGLBinding',function(...args){return new Binding(...args);});
    }
    if(!legacy&&projection){
      const get=xr.getBinding;
      replace(xr,'getBinding',function(){
        const binding=get.call(this),create=binding.createProjectionLayer;
        replace(binding,'createProjectionLayer',init=>{
          const options=noDepth?{...init,depthFormat:0}:init;
          const layer=create.call(binding,options);
          layerSettings.set(layer,{depthFormat:options.depthFormat,scale:options.scaleFactor});
          return layer;
        });
        return binding;
      });
    }else if(Layer&&(noAA||noDepth)&&(legacy||!projection)){
      const gl=renderer.getContext();
      replace(runtime,'XRWebGLLayer',new Proxy(Layer,{construct(target,args,newTarget){
        if(args[0]===session&&args[1]===gl)
          args[2]={...args[2],...(noAA?{antialias:false}:{}),ignoreDepthValues:noDepth};
        return Reflect.construct(target,args,newTarget);
      }}));
    }
    return await xr.setSession(session);
  }finally{for(const restore of undo.reverse())restore();}
}

const uploaded=new WeakMap();
export function prepareCanvas(renderer,texture){
  if(!texture?.isCanvasTexture)return;
  let versions=uploaded.get(renderer);
  if(!versions){
    versions=new WeakMap();uploaded.set(renderer,versions);
    renderer.domElement?.addEventListener('webglcontextrestored',()=>uploaded.delete(renderer),{once:true});
  }
  if(versions.get(texture)===texture.version)return;
  renderer.initTexture(texture);
  versions.set(texture,texture.version);
}
