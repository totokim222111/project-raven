import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const EXPECTED_FAMILIES = [
  'k17_ferry_hull', 'k17_ferry_door', 'k17_ferry_ramp',
  'gantry_crane',
  'bldg_warehouse_long', 'bldg_customs_tower', 'bldg_customs_pad', 'bldg_shed_compact',
  'seagate_tower', 'seagate_leaf',
  'floodlight_mast', 'bollard_heavy',
  'kiosk_terminal', 'capstan_winch',
  'container_40', 'container_20', 'cargo_tanks', 'barrier_jersey',
  'skyline_refinery', 'skyline_silo', 'skyline_tower',
];

function parseGlbJson(filePath) {
  const buf = readFileSync(filePath);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'valid GLB magic');
  assert.equal(buf.readUInt32LE(4), 2, 'glTF version 2');
  const jsonLen = buf.readUInt32LE(12);
  assert.equal(buf.toString('ascii', 16, 20), 'JSON', 'JSON chunk first');
  return { size: buf.length, gltf: JSON.parse(buf.toString('utf8', 20, 20 + jsonLen)) };
}

test('HARBOR-KIT | harbor-kit.glb ships with all 21 Blender asset families in both LOD0 and LOD1', () => {
  const { size, gltf } = parseGlbJson('dist/assets/flight/tide/harbor-kit.glb');
  assert.ok(size > 500_000 && size < 8_000_000, `unexpected GLB size: ${size}`);
  const nodeNames = new Set((gltf.nodes ?? []).map(n => n.name));
  for (const fam of EXPECTED_FAMILIES) {
    assert.ok(nodeNames.has(`${fam}_lod0`), `missing ${fam}_lod0`);
    assert.ok(nodeNames.has(`${fam}_lod1`), `missing ${fam}_lod1`);
  }
});

test('HARBOR-KIT | every material in harbor-kit.glb maps cleanly into KIT_MATERIALS env.alloy table', async () => {
  const { KIT_MATERIALS } = await import('../dist/src/raven/harbor-kit.mjs');
  const { gltf } = parseGlbJson('dist/assets/flight/tide/harbor-kit.glb');
  for (const mat of gltf.materials ?? []) {
    const clean = (mat.name ?? '').replace(/\.\d+$/, '');
    assert.ok(KIT_MATERIALS[clean], `unmapped Blender material: ${mat.name}`);
  }
});

test('HARBOR-KIT | Ch 1 Outer Harbor registers full Blender kit placements and preserves wet docks & A/B toggle', async () => {
  process.env.RAVEN_SERIES = 'return';
  const prevDoc = globalThis.document;
  const noop = () => {};
  const io = { noop, getContext: () => new Proxy({}, { get: () => noop }) };
  globalThis.document = { createElement: () => ({ ...io }), createElementNS: () => ({ ...io, addEventListener: noop }) };
  try {
    const T = await import('three');
    const prevLoad = T.TextureLoader.prototype.load;
    T.TextureLoader.prototype.load = () => new T.Texture();
    try {
      const { stages } = await import('../dist/src/raven/missions.mjs');
      const { classicScenery } = await import('../dist/src/raven/harbor-kit.mjs');
      assert.equal(classicScenery(), false);
      const ep1 = stages[0];
      const root = ep1.buildWorld(ep1, false, false);
      assert.ok(root.getObjectByName('wet docks'), 'wet docks mesh must remain intact');
      const kit = root.userData.harborKit;
      assert.ok(kit, 'harborKit placer attached');
      const placedNames = new Set([...kit.buckets.values()].map(b => b.name));
      const upgradedNames = new Set(kit.upgrades.map(u => u.kitName));
      for (const req of ['gantry_crane', 'bldg_warehouse_long', 'bldg_customs_pad', 'bldg_shed_compact', 'seagate_tower', 'floodlight_mast', 'bollard_heavy', 'container_40', 'cargo_tanks', 'barrier_jersey', 'skyline_refinery', 'capstan_winch']) {
        assert.ok(placedNames.has(req), `expected instanced placement ${req}`);
      }
      for (const req of ['k17_ferry_hull', 'k17_ferry_door', 'k17_ferry_ramp', 'seagate_leaf', 'kiosk_terminal']) {
        assert.ok(upgradedNames.has(req), `expected upgraded hero mesh ${req}`);
      }
      assert.ok(kit.replacements.length >= 3, 'legacy meshes registered for swap');
      root.userData.dispose?.();
    } finally {
      T.TextureLoader.prototype.load = prevLoad;
    }
  } finally {
    globalThis.document = prevDoc;
  }
});
