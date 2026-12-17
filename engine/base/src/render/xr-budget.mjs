// The projection layer's resolution is chosen before setSession. Quality changes in the cockpit can update foveation live.
const options={
  low:{scale:.86,foveation:.55},
  auto:{scale:.94,foveation:.45},
  high:{scale:1,foveation:.25}
};

export function standaloneHeadset(browser){
  return Boolean(browser.userAgentData?.mobile||/\b(?:Quest|OculusBrowser|Wolvic|PicoBrowser|Android)\b/i.test(browser.userAgent??''));
}

export function applySessionQuality(renderer,quality,session=renderer.xr.getSession()){
  if(!session)return;
  const config=options[quality]??options.auto;
  renderer.xr.setFoveation(config.foveation);
  const rates=session.supportedFrameRates;
  if(rates?.includes(72)&&session.frameRate!==72&&session.updateTargetFrameRate)
    session.updateTargetFrameRate(72).catch(()=>{});
}

export function prepareStereo(renderer,quality,session){
  renderer.xr.setFramebufferScaleFactor((options[quality]??options.auto).scale);
  applySessionQuality(renderer,quality,session);
}
