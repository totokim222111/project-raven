import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MechAudio, h3Families, h3Required, mechCue } from '../dist/src/engine/mech-audio.mjs';
import { ContractSortie, outfit } from '../dist/src/raven/sortie.mjs';
import { freshProfile } from '../dist/src/raven/profile.mjs';
import { idleInput } from '../dist/src/engine/combat.mjs';

function fakeParam(initial = 0) {
  return {
    value: initial,
    targets: [],
    ramps: [],
    setValueAtTime(v) { this.value = v; },
    setTargetAtTime(v, t) { this.value = v; this.targets.push([v, t]); },
    linearRampToValueAtTime(v, t) { this.value = v; this.ramps.push([v, t]); },
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {},
  };
}

function fakeCtx() {
  const started = [];
  const ctx = {
    currentTime: 10,
    started,
    createGain() { return { gain: fakeParam(1), connect(dst) { return dst; }, disconnect() {} }; },
    createBiquadFilter() { return { type: 'lowpass', frequency: fakeParam(2000), Q: fakeParam(1), connect(dst) { return dst; }, disconnect() {} }; },
    createBufferSource() {
      const node = {
        buffer: null, loop: false, loopStart: 0, loopEnd: 0,
        playbackRate: fakeParam(1),
        stopped: false,
        connect(dst) { return dst; },
        disconnect() {},
        start(when, offset, dur) { started.push({ node, when, offset, dur, loop: node.loop }); },
        stop() { node.stopped = true; node.onended?.(); },
      };
      return node;
    },
  };
  return ctx;
}

test('H3 mobility thruster bank | all 7 new MiniMax H3 clips are registered and indexed', () => {
  const bank = JSON.parse(readFileSync(new URL('../assets/audio/h3-bank.json', import.meta.url), 'utf8'));
  for (const name of ['h3GlideStart0', 'h3GlideStart1', 'h3GlideLoop0', 'h3GlideStop0', 'h3GlideStop1', 'h3JumpBoost0', 'h3JumpBoost1']) {
    assert.ok(bank.clips[name], `missing ${name} in h3-bank.json`);
    assert.ok(bank.clips[name].duration >= 0.6, `${name} duration too short`);
    assert.ok(h3Required.includes(name), `${name} missing from h3Required`);
  }
  assert.equal(h3Families.h3GlideStart, 2);
  assert.equal(h3Families.h3GlideLoop, 1);
  assert.equal(h3Families.h3GlideStop, 2);
  assert.equal(h3Families.h3JumpBoost, 2);
  assert.equal(mechCue({ type: 'jumpBoost' }), 'jumpBoost');
  assert.equal(mechCue({ type: 'boostToggle', on: true }), 'glideStart');
  assert.equal(mechCue({ type: 'boostToggle', on: false }), 'glideStop');
});

test('MechAudio mobility thrusters | ignites, loops while gliding/climbing, hands off to AB, vents on stop, silences cleanly', () => {
  const bank = JSON.parse(readFileSync(new URL('../assets/audio/h3-bank.json', import.meta.url), 'utf8'));
  const ctx = fakeCtx();
  const bus = ctx.createGain();
  const mech = new MechAudio(ctx, bus, false, false);
  mech.h3 = { clips: bank.clips, buffer: { duration: bank.samples / bank.rate } };

  // 1. Stationary -> no glide bed, no ignite
  const actor = { hp: 10000, grounded: true, glide: true, ab: false, abPhase: 'idle', poweredClimb: false, hovering: false, enDepleted: false, vx: 0, vy: 0, vz: 0 };
  mech.assault(actor, 42, false, 20);
  assert.equal(mech.glideBed ?? null, null);
  assert.equal(ctx.started.length, 0);

  // 2. Start boost-glide movement -> fires h3GlideStart one-shot + starts h3GlideLoop0 continuous loop!
  ctx.currentTime = 11.0;
  actor.vx = 18;
  mech.assault(actor, 42, false, 20);
  assert.ok(mech.glideBed, 'glideBed should be active when gliding');
  assert.equal(mech.glideBed.source.loop, true);
  assert.equal(mech.glideBed.source.loopStart, bank.clips.h3GlideLoop0.start);
  const startClip = ctx.started.find(s => !s.loop);
  assert.ok(startClip, 'expected glideStart one-shot');
  assert.equal(startClip.offset, bank.clips.h3GlideStart0.start);
  const cruiseGain = mech.glideBed.gain.gain.value;
  const cruisePitch = mech.glideBed.source.playbackRate.value;

  // 3. Vertical climb increases pitch & thrust level dynamically
  ctx.currentTime = 11.5;
  actor.grounded = false;
  actor.poweredClimb = true;
  mech.assault(actor, 42, false, 20);
  assert.ok(mech.glideBed.gain.gain.value > cruiseGain, 'poweredClimb should increase thruster gain');
  assert.ok(mech.glideBed.source.playbackRate.value > cruisePitch, 'poweredClimb should raise thruster pitch');

  // 4. Stop moving after >0.24s -> stops glideBed and plays h3GlideStop vent!
  ctx.currentTime = 12.2;
  actor.grounded = true;
  actor.poweredClimb = false;
  actor.vx = 0;
  mech.assault(actor, 42, false, 20);
  assert.equal(mech.glideBed, null, 'glideBed should stop when mech halts');
  const stopClips = ctx.started.filter(s => s.offset === bank.clips.h3GlideStop0.start || s.offset === bank.clips.h3GlideStop1.start);
  assert.equal(stopClips.length, 1, 'expected glideStop vent clip on halt');

  // 5. Jump boost event fires h3JumpBoost
  ctx.currentTime = 13.0;
  assert.equal(mech.event({ type: 'jumpBoost', pos: { x: 0, y: 0, z: 0 } }), true);
  const jumpClips = ctx.started.filter(s => s.offset === bank.clips.h3JumpBoost0.start || s.offset === bank.clips.h3JumpBoost1.start);
  assert.equal(jumpClips.length, 1, 'expected jumpBoost clip');

  // 6. Assault Boost takes over seamlessly from glideBed without playing glideStop
  ctx.currentTime = 14.0;
  actor.vx = 20;
  mech.assault(actor, 42, false, 20);
  assert.ok(mech.glideBed);
  ctx.currentTime = 14.5;
  actor.ab = true;
  mech.assault(actor, 42, false, 20);
  assert.equal(mech.glideBed, null, 'AB should take over from glideBed');
  assert.ok(mech.jet, 'AB turbine jet should be active');

  // 7. silence() cleans up everything cleanly
  mech.silence();
  assert.equal(mech.glideBed, null);
  assert.equal(mech.jet, null);
  assert.equal(mech.gliding, false);
});
