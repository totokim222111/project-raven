import test from 'node:test';
import assert from 'node:assert/strict';

const {
  classifyHardware,
  desktopBudget,
  DesktopGovernor,
  XRGovernor,
  isTouchOnly,
  DESKTOP_TIERS,
  XR_RELIEF_LEVELS,
  PCVR_RELIEF_LEVELS,
} = await import('../dist/src/render/perf-governor.mjs');
const {
  stereoConfig,
  safeStereoScale,
  ignoreXRDepth,
  attachStereoSession,
  standaloneHeadset,
  resolveXrMode,
  isStandaloneXR,
  isPcvrXR,
  displayModeOf,
  displayModeLabel,
  setXrProfilePreference,
} = await import('../dist/src/render/xr-budget.mjs');

test('PerfGovernor | classifies hardware tiers accurately and avoids desktop touchscreen false positive', () => {
  const desktopWithTouch = {
    navigator: { hardwareConcurrency: 12, deviceMemory: 16, maxTouchPoints: 10 },
    devicePixelRatio: 1.5,
    matchMedia: q => ({ matches: q === '(pointer: coarse)' ? false : q === '(any-pointer: fine)' }),
  };
  assert.equal(isTouchOnly(desktopWithTouch), false);
  assert.equal(classifyHardware({ name: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)', maxTextureSize: 16384, maxSamples: 4 }, desktopWithTouch).tier, 3);
  assert.equal(classifyHardware({ name: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)', maxTextureSize: 16384, maxSamples: 4 }, desktopWithTouch).tier, 1);
  assert.equal(classifyHardware({ name: 'Google SwiftShader', maxTextureSize: 8192, maxSamples: 4 }, desktopWithTouch).tier, 0);
  assert.equal(classifyHardware({ name: 'ANGLE (Intel, Intel(R) HD Graphics 520)', maxTextureSize: 8192, maxSamples: 4 }, desktopWithTouch).tier, 0);
  assert.equal(classifyHardware({ name: 'Generic GPU', maxTextureSize: 8192, maxSamples: 4 }, desktopWithTouch).tier, 2);

  const phoneLike = {
    navigator: { hardwareConcurrency: 8, deviceMemory: 8, maxTouchPoints: 5 },
    devicePixelRatio: 2,
    matchMedia: q => ({ matches: q === '(pointer: coarse)' }),
  };
  assert.equal(isTouchOnly(phoneLike), true);
  assert.equal(classifyHardware({ name: 'Generic GPU', maxTextureSize: 8192, maxSamples: 4 }, phoneLike).tier, 1);
});

test('PerfGovernor | desktop auto governor steps down rapidly under load including heavy stutters and recovers with hysteresis', () => {
  const gov = new DesktopGovernor({ name: 'NVIDIA GeForce RTX 4070', maxTextureSize: 16384, maxSamples: 4 }, {
    navigator: { hardwareConcurrency: 16, deviceMemory: 32 },
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
  });
  assert.equal(gov.tier, 3);
  assert.equal(gov.budget.filmSamples, 4);
  assert.equal(gov.budget.hbao, true);

  // Heavy stutter frames (>0.16s, previously discarded!) must still trigger rapid tier drops down to Tier 0.
  let dropped = false;
  for (let i = 0; i < 60; i++) {
    if (gov.sample(0.20)) dropped = true;
  }
  assert.ok(dropped);
  assert.equal(gov.tier, 0);
  assert.equal(gov.budget.filmMode, 'direct');
  assert.equal(gov.budget.hbao, false);
  assert.equal(gov.budget.reflectMode, 0);
  assert.equal(gov.budget.shadowMode, 0);
  assert.ok(gov.scale <= 0.72);

  // Brief 2-second recovery must NOT immediately bump tier (prevents oscillation).
  const tierAfterDrop = gov.tier;
  for (let i = 0; i < 120; i++) gov.sample(0.011);
  assert.equal(gov.tier, tierAfterDrop);

  // Sustained 18 seconds of 90+ fps headroom promotes smoothly back upward.
  for (let i = 0; i < 1600; i++) gov.sample(0.010);
  assert.ok(gov.tier > tierAfterDrop, `expected tier promotion above ${tierAfterDrop}, got ${gov.tier}`);
});

test('PerfGovernor | explicit high and low quality settings remain locked against runtime throttling', () => {
  const gov = new DesktopGovernor({ name: 'Generic GPU', maxTextureSize: 8192, maxSamples: 4 });
  gov.setQuality('high');
  assert.equal(gov.budget.filmSamples, 4);
  assert.equal(gov.budget.hbao, true);
  for (let i = 0; i < 200; i++) assert.equal(gov.sample(0.040), false);
  assert.equal(gov.tier, 3);

  gov.setQuality('low');
  assert.equal(gov.budget.filmMode, 'direct');
  for (let i = 0; i < 600; i++) assert.equal(gov.sample(0.008), false);
  assert.equal(gov.tier, 0);
  assert.equal(desktopBudget('auto', 1).airframe, 'flight');
  assert.equal(DESKTOP_TIERS.length, 4);
});

test('PerfGovernor | Quest 2 standalone stereo budget and 72Hz XR live relief stay stereo-symmetric', () => {
  const questNav = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; Quest 2) AppleWebKit/537.36 OculusBrowser/31.0' };
  const pcvrNav = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0' };
  assert.equal(standaloneHeadset(questNav), true);
  assert.equal(standaloneHeadset(pcvrNav), false);

  const qAuto = stereoConfig('auto', true);
  const pAuto = stereoConfig('auto', false);
  assert.ok(qAuto.scale < pAuto.scale, 'Quest 2 standalone uses tighter framebuffer scale than PCVR');
  assert.ok(qAuto.foveation > pAuto.foveation, 'Quest 2 standalone uses stronger default foveation than PCVR');

  const xr = new XRGovernor();
  assert.equal(xr.relief, 0);
  // Sustained 17.5ms (>72Hz 13.89ms budget) steps up relief to level 2.
  for (let i = 0; i < 250; i++) xr.sample(0.0175, 72);
  assert.equal(xr.relief, XR_RELIEF_LEVELS.length - 1);
  assert.ok(xr.budget.foveationBoost >= 0.30);
  assert.ok(xr.budget.watchCap < 10000);
  assert.ok(xr.budget.rainScale <= 0.30);
  assert.ok(xr.budget.deskInterval >= 0.24);

  // Sustained smooth 12.2ms frames relax relief back to 0.
  for (let i = 0; i < 1200; i++) xr.sample(0.0122, 72);
  assert.equal(xr.relief, 0);
});

test('PerfGovernor | 3 execution modes (Desktop, Standalone VR, PCVR) resolve accurately and PCVR unlocks high fidelity', async () => {
  const questNav = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; Quest 2) AppleWebKit/537.36 OculusBrowser/31.0' };
  const pcNav = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0' };

  // Desktop (no active XR session)
  assert.equal(displayModeOf(null, 'auto', pcNav), 'desktop');
  assert.equal(displayModeLabel('desktop'), '데스크톱');

  // Auto mode distinguishes Quest standalone vs PCVR
  assert.equal(resolveXrMode('auto', questNav), 'standalone');
  assert.equal(resolveXrMode('auto', pcNav), 'pcvr');
  assert.equal(displayModeOf({}, 'auto', questNav), 'standalone-vr');
  assert.equal(displayModeOf({}, 'auto', pcNav), 'pcvr');
  assert.equal(displayModeLabel('standalone-vr'), '단독 VR');
  assert.equal(displayModeLabel('pcvr'), 'PCVR');

  // Explicit user overrides work on any host
  assert.equal(isPcvrXR('pcvr', questNav), true);
  assert.equal(isStandaloneXR('standalone', pcNav), true);
  setXrProfilePreference('pcvr');
  const pcvrAuto = stereoConfig('auto');
  const pcvrHigh = stereoConfig('high');
  assert.ok(pcvrAuto.scale >= 0.95 && pcvrAuto.scale <= 1.0 && pcvrAuto.foveation === 0, 'PCVR auto stays within safe 1.0 OpenXR swapchain cap with zero mobile foveation');
  assert.ok(pcvrHigh.scale === 1.0 && pcvrHigh.foveation === 0, 'PCVR high uses full 1.0 native scale without over-supersampling SteamVR');
  assert.equal(ignoreXRDepth(false), false, 'PCVR keeps standard OpenXR depth handling by default');
  assert.equal(safeStereoScale('high', {}, false, { XRWebGLLayer: { getNativeFramebufferScaleFactor: () => 0.92 } }), 0.92, 'PCVR scale clamps to runtime native factor when lower');
  setXrProfilePreference('standalone');
  const standAuto = stereoConfig('auto');
  assert.ok(standAuto.scale < 0.90 && standAuto.foveation >= 0.70, 'Standalone VR preserves Quest 72Hz budget');
  assert.equal(ignoreXRDepth(true), true, 'Standalone VR skips Adreno tile depth resolve by default');
  setXrProfilePreference('auto');

  // PCVR attachStereoSession masks XRWebGLBinding.prototype.createProjectionLayer so Three r187 uses standard XRWebGLLayer (baseLayer),
  // without proxying XRWebGLLayer when no diagnostic overrides are active, and restores XRWebGLBinding afterwards.
  let directSession = null, hadCreateProjectionInside = null, layerWrappedInside = null;
  class FakeBinding { createProjectionLayer() {} }
  class FakeLayer {}
  const fakeRuntime = { XRWebGLBinding: FakeBinding, XRWebGLLayer: FakeLayer };
  const fakeRenderer = {
    xr: {
      setSession: async s => {
        directSession = s;
        hadCreateProjectionInside = 'createProjectionLayer' in fakeRuntime.XRWebGLBinding.prototype;
        layerWrappedInside = fakeRuntime.XRWebGLLayer !== FakeLayer;
        return 'ok';
      }
    },
    getContext: () => ({}),
  };
  const markerSession = { id: 'pcvr-session' };
  const attached = await attachStereoSession(fakeRenderer, markerSession, fakeRuntime, false);
  assert.equal(attached, 'ok');
  assert.equal(directSession, markerSession);
  assert.equal(hadCreateProjectionInside, false, 'PCVR hides createProjectionLayer so Three r187 uses standard XRWebGLLayer baseLayer');
  assert.equal(layerWrappedInside, false, 'PCVR does not proxy XRWebGLLayer when no diagnostic overrides are active');
  assert.equal(fakeRuntime.XRWebGLBinding, FakeBinding, 'XRWebGLBinding is restored after setSession');

  // XRGovernor PCVR mode keeps shadows ON and targets 90Hz headroom
  const gov = new XRGovernor(false);
  assert.equal(gov.standalone, false);
  assert.equal(gov.budget.shadow, true);
  assert.equal(gov.levels, PCVR_RELIEF_LEVELS);
  gov.setStandalone(true);
  assert.equal(gov.budget.shadow, false);
  assert.equal(gov.levels, XR_RELIEF_LEVELS);
});

test('mobile | adapt world resolution independently and recover at vsync without enabling desktop post',()=>{
  const env={devicePixelRatio:3,navigator:{maxTouchPoints:5,hardwareConcurrency:8},document:{documentElement:{dataset:{device:'mobile'}}}};
  const g=new DesktopGovernor({name:'Apple GPU',maxTextureSize:8192,maxSamples:4},env);
  g.setQuality('auto');
  const start=g.scale;
  assert.ok(start*g.budget.dprCap>1.3);
  for(let k=0;k<250;k++)g.sample(1/24);
  assert.ok(g.scale<start&&g.scale*g.budget.dprCap>=1);
  for(let k=0;k<1800;k++)g.sample(1/60);
  assert.ok(g.scale>start);
  assert.equal(g.budget.filmMode,'direct');
  assert.equal(g.budget.reflectMode,0);
  assert.equal(g.tier,0);
  g.setQuality('high');assert.equal(g.budget.filmMode,'full');
});
