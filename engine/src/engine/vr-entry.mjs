export function vrEnvironment(win=window,doc=document){
  if(!win.isSecureContext)return 'insecure';
  const policy=doc.permissionsPolicy||doc.featurePolicy;
  if(win.self!==win.top && policy?.allowsFeature && !policy.allowsFeature('xr-spatial-tracking'))return 'embedded';
  if(!win.navigator.xr?.requestSession)return 'missing';
  return 'available';
}

export function vrFailure(error, attaching=false){
  if(attaching)return 'graphics';
  switch(error?.name){
    case 'NotSupportedError': return 'device';
    case 'NotAllowedError': case 'SecurityError': return 'permission';
    case 'InvalidStateError': return 'occupied';
    default: return 'unavailable';
  }
}

// Trusted browser UI can suspend XR animation frames entirely. Listen to the
// session itself so the mission is already paused when drawing resumes.
export function watchXRFocus(session,interrupt,rearm){
  const events=new AbortController(),options={signal:events.signal};
  session.addEventListener('visibilitychange',()=>{
    if(session.visibilityState==='visible')rearm();else interrupt();
  },options);
  session.addEventListener('inputsourceschange',event=>{
    if([...event.removed].some(s=>s.gamepad&&(!s.hand||(s.gamepad.axes?.length??0)>=2||(s.gamepad.buttons?.length??0)>=2)&&s.handedness!=='none'))interrupt();
  },options);
  session.addEventListener('end',()=>events.abort(),{...options,once:true});
  return space=>space?.addEventListener('reset',interrupt,options);
}

export const vrMessages={
  insecure:'현재 주소는 몰입형 VR을 열 수 없는 HTTP 연결입니다. 헤드셋 브라우저에서 이 게임의 Cloudflare Pages HTTPS 주소를 열어 주세요. PC의 127.0.0.1은 헤드셋에서 같은 PC를 가리키지 않습니다.',
  embedded:'이 미리보기 창이 공간 추적을 제한하고 있습니다. 게임을 새 탭에서 직접 열고 VR로 출격을 눌러 주세요.',
  missing:'이 브라우저에는 몰입형 WebXR가 없습니다. 헤드셋의 브라우저에서 게임의 HTTPS 주소를 열거나, PC VR 헤드셋을 연결한 브라우저에서 열어 주세요.',
  device:'이 브라우저가 사용할 수 있는 VR 헤드셋을 찾지 못했습니다. Meta Quest Link 사용 시: ① Meta PC 앱 설정→일반에서 OpenXR 런타임 활성·알 수 없는 출처 켜기, ② Chrome 주소창 chrome://flags/#xr-sandbox 를 Disabled 로 바꾸고 재시작하거나 SteamVR OpenXR 런타임으로 전환해 보세요.',
  permission:'몰입형 세션을 열 권한을 받지 못했습니다. 이 사이트의 VR 권한을 허용한 뒤 다시 시도해 주세요.',
  occupied:'다른 몰입형 세션이 열려 있습니다. 해당 세션을 끝내고 다시 연결해 주세요.',
  graphics:'헤드셋과 3D 렌더러를 연결하지 못했습니다. 헤드셋 브라우저의 그래픽 가속과 연결 상태를 확인한 뒤 다시 시도해 주세요.',
  unavailable:'헤드셋 세션을 시작하지 못했습니다. 헤드셋 연결과 브라우저의 VR 권한을 확인하고 다시 시도해 주세요.',
};
