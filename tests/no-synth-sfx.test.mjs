import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { Sound, machineryPlays, uiPlays } = await import('../dist/src/engine/audio.mjs');
const { machinery, machineryClipFor } = await import('../dist/src/engine/machinery-audio.mjs');
const { patchLog } = await import('../dist/src/engine/sound-bank.mjs');

function makeMockAudioContext() {
  let oscCount = 0;
  let bufCount = 0;
  const node = () => ({
    gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} },
    frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
    Q: { value: 1 },
    positionX: { value: 0, setValueAtTime() {}, setTargetAtTime() {} },
    positionY: { value: 0, setValueAtTime() {}, setTargetAtTime() {} },
    positionZ: { value: 0, setValueAtTime() {}, setTargetAtTime() {} },
    playbackRate: { value: 1 },
    connect(dest) { return dest; },
    disconnect() {},
    start() {},
    stop() {},
  });
  return {
    get oscCount() { return oscCount; },
    get bufCount() { return bufCount; },
    state: 'running',
    currentTime: 10,
    sampleRate: 44100,
    destination: node(),
    createGain: () => node(),
    createDynamicsCompressor: () => ({ ...node(), threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 1 }, attack: { value: 0 }, release: { value: 0 } }),
    createBiquadFilter: () => node(),
    createWaveShaper: () => node(),
    createConvolver: () => node(),
    createDelay: () => ({ ...node(), delayTime: { value: 0, setValueAtTime() {} } }),
    createStereoPanner: () => ({ ...node(), pan: { value: 0, setValueAtTime() {} } }),
    createPanner: () => node(),
    listener: { positionX: { value: 0 }, positionY: { value: 0 }, positionZ: { value: 0 }, forwardX: { value: 0 }, forwardY: { value: 0 }, forwardZ: { value: -1 }, upX: { value: 0 }, upY: { value: 1 }, upZ: { value: 0 } },
    createBuffer: (ch, len, sr) => ({ numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len) }),
    createOscillator: () => { oscCount++; return node(); },
    createBufferSource: () => { bufCount++; return node(); },
    decodeAudioData: async () => ({ duration: 30, sampleRate: 44100 }),
  };
}

test('SFX-H3-3 | h3-machinery atlas exists with all required port/machinery/radio/hangar clips', () => {
  const index = JSON.parse(readFileSync('dist/assets/audio/h3-machinery.json', 'utf8'));
  assert.equal(index.rate, 44100);
  for (const key of [
    'mPortHorn0', 'mPortBell0', 'mPortBell1', 'mPortKnock0',
    'mDoorOpen0', 'mDoorLatch0', 'mClamp0', 'mRelease0', 'mKey0',
    'mFlood0', 'mMooring0', 'mValve0',
    'mApproach0', 'mDepart0',
    'mTicket0', 'mShutter0', 'mFrame0', 'mReel0', 'mSeat0',
    'mWhistle0', 'mPoints0', 'mJoin0',
    'mRadio0', 'mRadio1', 'mIntercept0', 'mHangarChime0',
    'mHangarHum0',
  ]) {
    assert.ok(index.clips[key], `missing clip ${key}`);
    assert.ok(index.clips[key].duration > 0.08, `clip ${key} too short`);
  }
  assert.ok(index.clips.mHangarHum0.loopEnd > 2.0, 'mHangarHum0 must have seamless loop points');
});

test('SFX-H3-3 | zero WebAudio oscillators play for harbor door, title cues, radio chirps, and all 20 machinery actions', () => {
  const index = JSON.parse(readFileSync('dist/assets/audio/h3-machinery.json', 'utf8'));
  const ctx = makeMockAudioContext();
  const sound = new Sound(false);
  sound.attach(ctx);
  const takes = {};
  for (const name of Object.keys(index.clips)) {
    const fam = name.replace(/\d+$/, '');
    takes[fam] = (takes[fam] ?? 0) + 1;
  }
  sound.machineryBank = { clips: index.clips, buffer: { duration: index.samples / index.rate }, takes, turn: {} };

  const beforePatch = patchLog.count;
  const beforeOsc = ctx.oscCount;
  const beforeBuf = ctx.bufCount;

  // Title harbor opening + door + radio + intercept + hangar ambience
  for (const cue of ['portHorn', 'portBell', 'launchLatch', 'launchDoor', 'launchHydraulic', 'launchAlarm', 'launchIgnition', 'launchRail', 'hangarLaunch', 'hangarChime', 'radio', 'intercept']) {
    sound.cue(cue);
  }
  const hum = sound.playMachinery('mHangarHum', sound.bus, ctx.currentTime, { loop: true, gain: 0.4 });
  assert.ok(hum && hum.source, 'hangar hum must play from H3 buffer');

  // Every diegetic machinery action (harbor, sea-gate, ticket, ferry, camera, railway)
  for (const action of ['vessel', 'pier', 'man', 'chime', 'points', 'whistle', 'join', 'key', 'ticket', 'reel', 'shutter', 'frame', 'seat', 'mooring', 'approach', 'depart', 'clamp', 'release', 'flood', 'knock', 'valve', 'hoist']) {
    assert.ok(machineryClipFor(action)[0].startsWith('m'));
    machinery(sound, { type: 'machine', action }, null);
  }

  assert.equal(ctx.oscCount, beforeOsc, 'zero WebAudio oscillators may be created in default H3 mode');
  assert.equal(patchLog.count, beforePatch, 'zero synthetic sound-bank patches may play in default H3 mode');
  assert.ok(ctx.bufCount >= beforeBuf + 30, `expected >=30 H3 buffer plays, got ${ctx.bufCount - beforeBuf}`);
  assert.ok((machineryPlays.h3.mDoorOpen ?? 0) >= 1, 'launchDoor played via H3');
  assert.ok((machineryPlays.h3.mRadio ?? 0) >= 1, 'radio played via H3');
  assert.ok((uiPlays.h3.launchDoor ?? 0) >= 1, 'uiPlays tracked launchDoor as H3');
});

test('SFX-H3-3 | title.mjs and hangar-scene.mjs contain zero createOscillator calls', () => {
  for (const file of ['native/title.mjs', 'native/hangar-scene.mjs']) {
    const src = readFileSync(file, 'utf8');
    assert.equal(/createOscillator/.test(src), false, `${file} must not create WebAudio oscillators`);
  }
});
