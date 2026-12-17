import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {Scene, Vector3} from '../dist/vendor/three.module.js';
import {boostSpeed, movementScale} from '../dist/src/engine/assault-drive.mjs';
import {HUD_RED} from '../dist/src/ui/threat-glass.mjs';
import {cockpitLayout, radioFootprint, visorLayout} from '../dist/src/ui/visor-layout.mjs';
import {cockpitSettings} from '../dist/src/ui/cockpit-options.mjs';
import {SightGlass} from '../dist/src/ui/sight-glass.mjs';
import {bossMarkers} from '../dist/src/render/boss-markers.mjs';
import {Slipstream} from '../dist/src/render/slipstream.mjs';
import {ContractRadio} from '../dist/src/raven/radio.mjs';
import {radioArt} from '../dist/src/raven/portraits.mjs';
import {freshProfile, saveKey} from '../dist/src/raven/profile.mjs';
import {arenaRoster, radioLines, portraits} from '../dist/src/raven/script.mjs';
import {HangarLaunch, launchPose, launchSeconds, filmStart, doorTime, skySeconds, seatTime, railStart, railEnd} from '../dist/src/raven/hangar-launch.mjs';
import {grokRushSpeed} from '../dist/src/raven/stage05.mjs';
import edition from '../dist/src/campaign-edition.mjs';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const source = name => readFileSync(new URL(name, root), 'utf8');
const shipped = name => readFileSync(new URL(name, dist), 'utf8');
const episode = id => Number(/^s(\d+)-/.exec(id)?.[1] ?? 1);
export const hudRedAllowlist = Object.freeze(['dangerArc', 'warning', 'rearThreatArrow', 'dangerDirectionLamp', 'secondaryLockRing']);

export const checks = {
  'A-03'() {
    const {frame} = edition.open(null).sortie(edition.stages[0]);
    const result = {walkScale: movementScale, baseMps: frame.speed, capMps: boostSpeed(frame.speed),
      abMps: frame.assaultSpeed, qbMps: frame.qb.speed, grokPoweredRushMps: grokRushSpeed};
    assert.equal(result.baseMps, 21.7);
    assert.equal(result.capMps, 43.4);
    assert.ok(Math.max(result.abMps, result.qbMps) <= 43.42, result);
    return result;
  },
  'C-24'() {
    const scene = new Scene(), batch = bossMarkers(scene, new Vector3());
    const geo = batch.mesh.geometry;
    const {position, chevron} = geo.attributes;
    assert.equal(position.count, chevron.count);
    let rings = 0, arrows = 0;
    for (let i = 0; i < position.count; i++) {
      if (chevron.getX(i) === 0) {
        assert.ok(Math.abs(position.getY(i)) < 1e-6);
        rings++;
      } else {
        assert.equal(chevron.getX(i), 1);
        assert.equal(position.getZ(i), 0);
        arrows++;
      }
    }
    assert.ok(rings > 0 && arrows > 0 && scene.children.length === 1);
    assert.equal(geo.type, 'BufferGeometry');
    assert.match(shipped('src/render/view.mjs'), /this\.bossMarkers\.add\(b\.x,markerY,b\.z,/);
    return {cylinders: 0, ringVertices: rings, chevronVertices: arrows};
  },
  'C-25'() {
    // S11/12-D: chapters 1-12 cleared so C-14 (opens on the chapter 12 clear) is one of the duels checked.
    // S13-D: chapters 1-13 cleared so B-09 and B-08 (open on the chapter 13 clear) are checked too.
    // S14-D: chapters 1-14 cleared so B-07 (opens on the chapter 14 clear) is checked too.
    // S18/19-D + S20-D: chapters 1-20 cleared so A-04 (chapter 18 clear) and A-03 (chapter 20 clear) are checked too.
    const profile = {...freshProfile(), clearedStages: Array.from({length: 20}, (_, i) => i + 1),
      arenaCleared: [18, 17, 16, 15, 13, 12, 11], unlocks: {arenaD: true}};
    let stage;
    const api = edition.open({getItem: key => key === saveKey ? JSON.stringify(profile) : null,
      setItem() {}}, true, value => { stage = value; });
    for (const {rank} of arenaRoster) {
      api.hangar.reset();
      assert.ok(api.hangar.duel(rank));
      const run = api.sortie(stage);
      assert.deepEqual([run.actor.repair, run.frame.repairKits], [0, 0]);
      assert.equal(run.units.length, 1);
      assert.ok(run.units[0].spec.boss);
      assert.deepEqual(stage.waves.map(wave => wave.units.length), [1]);
      assert.equal(stage.services.length + stage.checkpoints.length + stage.zones.length, 0);
    }
    return {duels: arenaRoster.length, repairs: 0, otherPlacedEnemies: 0};
  },
  'E-01'() {
    const backgrounds = [];
    const noop = () => {};
    const canvas = new Proxy({fillRect() { backgrounds.push(this.globalAlpha); },
      createLinearGradient: () => ({addColorStop: noop}), measureText: () => ({width: 1})},
    {get: (target, key) => target[key] ?? noop});
    for (const enemy of [false, true]) {
      SightGlass.prototype.radio.call({layout: cockpitLayout, radios: cockpitLayout.radios, radioAge: 0}, canvas,
        {packet: {speaker: 'HUD', text: 'RADIO', start: 0}, light: 1, reveal: 1}, enemy);
    }
    const css = shipped('style.css');
    const toast = /background:\s*linear-gradient\(90deg, transparent, rgb\(8 18 27 \/ ([.\d]+)\)/.exec(css);
    assert.ok(toast && backgrounds.length === 2);
    const maxAlpha = Math.max(...backgrounds, Number(toast[1]));
    assert.ok(maxAlpha <= .35);
    return {radioBackplate: Math.max(...backgrounds), toastBackplate: Number(toast[1]), maxAlpha};
  },
  'E-02'() {
    const marks = Object.keys(HUD_RED);
    assert.ok(Object.isFrozen(HUD_RED));
    assert.ok(marks.every(mark => hudRedAllowlist.includes(mark)));
    for (const mark of ['dangerArc', 'warning', 'secondaryLockRing']) assert.ok(HUD_RED[mark]);
    const used = [...shipped('src/ui/sight-glass.mjs').matchAll(/hudRed\('([^']+)'/g),
      ...shipped('src/ui/threat-glass.mjs').matchAll(/hudRed\('([^']+)'/g)].map(match => match[1]);
    assert.ok(used.every(mark => marks.includes(mark)));
    assert.match(shipped('src/ui/sight-glass.mjs'), /hudRed\('secondaryLockRing'\)/);
    return {allowed: hudRedAllowlist, declared: marks, used: [...new Set(used)], outsideAllowlist: 0};
  },
  'F-01'() {
    assert.deepEqual(radioLines, JSON.parse(source('src/radio.json')));
    const coverage = {};
    for (const line of radioLines) {
      const stage = edition.stages.find(s => s.episode === episode(line.id));
      assert.ok(stage, line.id);
      const transcript = line.pages ?? [line.text];
      assert.ok(transcript.length && transcript.every(page => typeof page === 'string' && page.length), line.id);
      assert.equal(transcript.join(' '), line.text, line.id);
      const channel = new ContractRadio({stage});
      const call = {key: line.id, text: line.text, team: 'ally', duration: 1};
      channel.atStart(call);
      assert.deepEqual(call.pages?.map(page => page.text) ?? [channel.current.text], transcript, line.id);
      const row = coverage[stage.episode] ??= {takes: 0, explicitPages: 0};
      row.takes++;
      row.explicitPages += Number(line.pages !== undefined);
    }
    assert.equal(Object.keys(coverage).length, edition.stages.length);
    return coverage;
  },
  'F-03'() {
    const overlaps = (a,b) => a[0] < b[0]+b[2] && b[0] < a[0]+a[2] && a[1] < b[1]+b[3] && b[1] < a[1]+a[3];
    const layouts = [visorLayout({width: 1280, height: 720}),
      visorLayout({width: 896, height: 414}, {touch: true, radioRadar: true}), cockpitLayout];
    return layouts.map((layout, i) => {
      const enemy = radioFootprint(layout, 'enemy'), ally = radioFootprint(layout, 'ally');
      assert.ok(enemy[0]+enemy[2] < 400 && ally[0] > 400);
      const central = layout.footprints.filter(({kind}) => kind === 'reticle' || kind === 'threats');
      assert.equal(central.length, 2);
      assert.ok(central.every(({rect}) => !overlaps(enemy, rect) && !overlaps(ally, rect)));
      return {mode: ['desktop', 'touch', 'xr'][i], enemy, ally, overlaps: 0};
    });
  },
  'F-04'() {
    const original = JSON.parse(source('art-source/portraits/original-based/map.json'));
    const legacy = new Set(['deckhand', 'survivor', 'intercept-contact']);
    const omitted = new Set(['silverhand', 'narrator']);
    let mapped = 0, exceptions = 0;
    for (const line of radioLines) {
      if (omitted.has(line.voice)) { exceptions++; continue; }
      const {image} = radioArt(line.speaker, line.face, line.mood);
      assert.ok(image && existsSync(new URL(image, dist)), line.id);
      const face = line.face;
      assert.ok(legacy.has(face) || (original[face?.replace(/^raven-/, '')] && portraits.defaults.includes(face)), line.id);
      mapped++;
    }
    return {mapped, waveformExceptions: exceptions, missing: 0};
  },
  // SORTIE-SKY-SHOP (user decision 2026-12-03): fold 0.3 s -> seated in the closed cockpit -> the chapter briefing
  // (its recorded line, played to the end even when the field is ready first) -> hold before the door only while the
  // field is still being prepared (no loading card) -> door 2.75 s -> latches -> rail <= 2.5 s -> open sky -> fade.
  async 'G-04'() {
    let seconds = 0;
    const phases = [], run = until => { for (; seconds < until; seconds = Math.round((seconds + 1 / 72) * 1e6) / 1e6) { release.tick(); const p = release.active.phase; if (phases.at(-1) !== p) phases.push(p); } };
    const release = new HangarLaunch(null, () => seconds * 1000);
    const film = release.start(true, () => {}, {title: 't', objective: 'o', threat: 'h', seconds: 5, lineId: null});
    assert.equal(seatTime, .30);
    assert.ok(railEnd - railStart <= 2.5 && doorTime - filmStart < 1 && skySeconds <= 3);
    run(seatTime + 5 + 2);
    assert.equal(release.active.pose.door, 0); assert.equal(release.active.pose.wait, true); assert.equal(release.active.phase, 'hold');
    release.release();
    const readyAt = seconds;
    run(seatTime + 5 + 2 + launchSeconds);
    await film;
    assert.ok(Math.abs(release.active.goAt - readyAt) < 2 / 72);
    assert.deepEqual(phases, ['fold', 'briefing', 'hold', 'door', 'rail', 'exit', 'sky']);
    assert.equal(release.active.pose.fade, 1);
    assert.equal(launchPose(railStart).door, 1);
    assert.equal(launchPose(railStart).release, 1);
    assert.equal(launchPose(railStart).briefing, false);
    assert.equal(launchPose(railStart).z, launchPose(seatTime).z);
    assert.equal(launchPose(railStart + .5).vignette, .30);
    // A field ready early: the briefing still runs to its end, then the door.
    seconds = 0;
    const early = new HangarLaunch(null, () => seconds * 1000);
    early.start(true, () => {}, {title: 't', objective: 'o', threat: 'h', seconds: 5, lineId: null});
    early.release();
    for (; seconds < seatTime + 5 + .1; seconds += 1 / 72) early.tick();
    assert.ok(Math.abs(early.active.goAt - (seatTime + 5)) < 2 / 72);
    early.clear();
    return {phases, briefingSeconds: 5, holdSeconds: Math.round(release.active.waited * 100) / 100,
      filmSeconds: Math.round((launchSeconds - filmStart) * 100) / 100, railSeconds: railEnd - railStart, skySeconds,
      endZ: Math.round(release.active.pose.z * 10) / 10, loadingCard: false};
  },
  'I-08'() {
    const rootPath = fileURLToPath(dist);
    const files = readdirSync(rootPath, {recursive: true, withFileTypes: true}).filter(entry => entry.isFile());
    const maxBytes = Math.max(...files.map(entry => statSync(join(entry.parentPath, entry.name)).size));
    // COMMON-0 P-01: the release file guard is 2,000 (tools/build.py FILE_LIMIT); 25 MB per file stays.
    assert.ok(files.length > 0 && files.length <= 2000 && maxBytes <= 25 * 1024 * 1024);
    return {files: files.length, maxBytes, fileLimit: 2000, byteLimit: 25 * 1024 * 1024};
  },
};

function optionalMeasurements() {
  const slipstream = new Slipstream(new Scene());
  const finish = shipped('src/render/semireal-finish.mjs');
  const atlasNames = [...new Set([...finish.matchAll(/assets\/art\/([^'"`]+\.webp)/g)].map(match => match[1]))];
  return {
    'D-01': {wisps: slipstream.mesh.geometry.index.count / 6},
    'H-05': {speedLineLevels: cockpitSettings.find(option => option.key === 'speedLines')?.values ?? [],
      haptics: cockpitSettings.find(option => option.key === 'haptics')?.values ?? []},
    'A-04/텍스처': {atlasNames},
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = {};
  for (const [id, check] of Object.entries(checks)) {
    try { results[id] = {value: await check()}; }
    catch (error) { results[id] = {error: error.message}; }
  }
  process.stdout.write(JSON.stringify({checks: results, optional: optionalMeasurements()}));
}
