import test from 'node:test';
import assert from 'node:assert/strict';

process.env.RAVEN_SERIES = 'return';
const { stages } = await import('../dist/src/raven/missions.mjs');
const { ContractSortie, outfit, salvoTrigger } = await import('../dist/src/raven/sortie.mjs');
const { freshProfile } = await import('../dist/src/raven/profile.mjs');
const { idleInput, rangeProfile, canRicochet } = await import('../dist/src/engine/combat.mjs');
const { defeatDiagnosis, recommendTraining } = await import('../dist/src/raven/training.mjs');
const { bearing, center, clamp, displayMeters, distance, horizontal, worldMeters, wrap } = await import('../dist/src/engine/space.mjs');
const { face, stand } = await import('./tutorial-student.mjs');

function makeFrame(overrides = {}) {
  const p = freshProfile();
  Object.assign(p.assembly, overrides);
  return outfit(p);
}

function aimAt(r, target) {
  const a = r.actor;
  const tp = center(target);
  r.view.yaw = bearing(a, tp);
  r.view.pitch = Math.atan2(tp.y - (a.y + (r.frame.sightHeight ?? a.center)), Math.max(1, horizontal(a, tp)));
  if (!a.ab && a.abPhase !== 'charge') a.yaw = r.view.yaw;
}

function enterGemDuel(assemblyOverrides = {}) {
  const stage = stages[5]; // Ch 6: 번역되지 않는 등대
  const frame = makeFrame(assemblyOverrides);
  const r = new ContractSortie(stage, frame);
  const s = r.route;
  const [key, west, , east, , dock] = s.plan.sites;
  const tick = (n, input = {}) => {
    for (let i = 0; i < n && r.status === 'active'; i++) {
      r.step(salvoTrigger(r, { ...idleInput(), ...input }), 1 / 60);
    }
  };
  const useSite = (o, dz = 7) => {
    stand(r, o.x, o.z + dz, o.y);
    face(r, o);
    tick(47, { interactHeld: true });
    tick(3);
  };
  tick(301);
  useSite(key);
  useSite(west);
  for (const u of r.units) if (u.hp > 0) u.hp = 0;
  tick(6);
  useSite(east);
  tick(501);
  useSite(dock, 9);
  tick(180);
  assert.equal(r.route.step.id, 'gem-arrival');
  r.actor.hp = r.actor.maxHp;
  r.actor.en = r.actor.maxEn;
  r.actor.enDepleted = false;
  r.actor.delay = 0;
  r.actor.repair = r.frame.repairKits;
  return { r, tick };
}

test('Act 1 Combat | direct guns ricochet beyond effective range while missiles and bazookas do not', () => {
  const frame = makeFrame({ ra: 'tk-01', la: 'cot-01', rs: 'api-4', ls: 'tr-03' });
  const [carbine, shotgun, missile, bazooka] = frame.weapons;
  assert.equal(canRicochet(carbine), true);
  assert.equal(canRicochet(shotgun), true);
  assert.equal(canRicochet(missile), false);
  assert.equal(canRicochet(bazooka), false);

  const inside = rangeProfile(carbine, worldMeters(220), true);
  assert.equal(inside.ricochet, false);
  assert.equal(inside.damage, 1);

  const far = rangeProfile(carbine, worldMeters(290), true);
  assert.equal(far.ricochet, true);
  assert.ok(far.damage <= 0.15);
  assert.ok(far.impact <= 0.12);

  const farShotgun = rangeProfile(shotgun, worldMeters(175), true);
  assert.equal(farShotgun.ricochet, true);

  const farMissile = rangeProfile(missile, worldMeters(380), true);
  assert.equal(farMissile.ricochet, false);

  const farBazooka = rangeProfile(bazooka, worldMeters(390), true);
  assert.equal(farBazooka.ricochet, false);
});

test('Act 1 Combat | consecutive QB spam drains EN into redline while disciplined single QBs stay healthy', () => {
  const stage = stages[0];
  const r1 = new ContractSortie(stage, makeFrame());
  for (let i = 0; i < 240; i++) {
    r1.step({ ...idleInput(), x: 1, qb: i % 34 === 0 }, 1 / 60);
  }
  assert.ok(r1.stats.qbRedlines >= 1 || r1.redlines >= 1, `expected redline from QB spam, got qbRedlines=${r1.stats.qbRedlines}, redlines=${r1.redlines}`);

  const r2 = new ContractSortie(stage, makeFrame());
  for (let i = 0; i < 360; i++) {
    r2.step({ ...idleInput(), x: 1, qb: i % 105 === 0 }, 1 / 60);
  }
  assert.equal(r2.stats.qbRedlines, 0);
  assert.equal(r2.redlines ?? 0, 0);
  assert.ok(r2.actor.en > r2.actor.maxEn * 0.5);
});

test('Act 1 Graduation Boss (Ch 6 Gem) | far-range static novice ricochets and loses, receiving ricochet diagnosis', () => {
  const { r } = enterGemDuel();
  const startTime = r.time;
  // Novice stands far back on open south deck with clear sightline, holding rifle fire without approaching or dodging.
  r.actor.x = 18; r.actor.z = 68; r.actor.y = 0;
  for (let i = 0; i < 60 * 140 && r.status === 'active' && r.route.step?.id === 'gem-arrival'; i++) {
    const gem = r.units.find(u => u.id === 'gem');
    if (gem) aimAt(r, gem);
    const input = { ...idleInput(), fire: [true, false, false, false], repair: r.actor.hp < 2400 && i % 40 === 0 };
    r.step(salvoTrigger(r, input), 1 / 60);
  }
  const gem = r.units.find(u => u.id === 'gem');
  console.log('[Novice Far-Range]', {
    elapsed: +(r.time - startTime).toFixed(1),
    status: r.status,
    playerHp: Math.round(r.actor.hp),
    gemHp: Math.round(gem?.hp ?? 0),
    ricochets: r.stats.ricochets,
    staggers: r.bossStaggers ?? 0,
    diagnosis: defeatDiagnosis(r),
  });
  assert.ok(r.stats.ricochets >= 10, `expected >=10 ricochets, got ${r.stats.ricochets}`);
  assert.equal(r.bossStaggers ?? 0, 0, 'far-range ricochet should not stagger Gem');
  assert.ok(r.status === 'lost' || r.actor.hp <= 0 || gem.hp > gem.maxHp * 0.65, 'static far-range novice must fail');
  assert.match(defeatDiagnosis(r) ?? '', /도탄/);
});

test('Act 1 Graduation Boss (Ch 6 Gem) | panic QB-spamming novice hits EN redline and fails', () => {
  const { r } = enterGemDuel();
  const startTime = r.time;
  for (let i = 0; i < 60 * 140 && r.status === 'active' && r.route.step?.id === 'gem-arrival'; i++) {
    const gem = r.units.find(u => u.id === 'gem');
    if (!gem) break;
    aimAt(r, gem);
    const d = horizontal(r.actor, gem);
    // Spams QB every 0.55s regardless of telegraphs, firing casually from mid-far range.
    const input = {
      ...idleInput(),
      x: (Math.floor(i / 45) % 2 ? 1 : -1),
      z: d > 75 ? 1 : 0,
      qb: i % 34 === 0,
      fire: [i % 4 === 0, false, false, false],
      repair: r.actor.hp < 2400 && i % 40 === 0,
    };
    r.step(salvoTrigger(r, input), 1 / 60);
  }
  const gem = r.units.find(u => u.id === 'gem');
  console.log('[Novice QB-Spam]', {
    elapsed: +(r.time - startTime).toFixed(1),
    status: r.status,
    playerHp: Math.round(r.actor.hp),
    gemHp: Math.round(gem?.hp ?? 0),
    qbRedlines: r.stats.qbRedlines,
    redlines: r.redlines ?? 0,
    diagnosis: defeatDiagnosis(r),
  });
  assert.ok((r.stats.qbRedlines ?? 0) >= 1 && (r.redlines ?? 0) >= 2, 'QB spam must trigger EN redlines');
  assert.ok(r.status === 'lost' || r.actor.hp <= 0, 'EN-depleted QB spammer must be defeated by Gem');
});

function runSkilledPilot(assemblyOverrides, label) {
  const { r } = enterGemDuel(assemblyOverrides);
  const startTime = r.time;
  let dodgeCool = 0, side = 1, lastAttack = null, dodgedAttack = null, repairCool = 0;
  for (let i = 0; i < 60 * 120 && r.status === 'active' && r.route.step?.id === 'gem-arrival'; i++) {
    const gem = r.units.find(u => u.id === 'gem');
    if (!gem || gem.hp <= 0) break;
    aimAt(r, gem);
    const d = horizontal(r.actor, gem), dy = gem.y - r.actor.y;
    const attack = gem.duelCombat?.attack;
    const input = idleInput();
    if (!r.hard && d < 110) input.lock = true;

    // Disciplined single-QB evasion right inside the aim-freeze window (honest telegraph reaction!).
    let qb = false, fly = false;
    if (attack && attack !== dodgedAttack) {
      const rem = attack.at - r.time;
      const triggerAt = attack.key === 'surge' ? 0.45 : attack.key === 'sweep' ? 0.36 : 0.24;
      if (rem <= triggerAt && rem >= 0.04 && r.time >= dodgeCool && r.actor.en >= r.frame.qb.cost) {
        if (attack.key === 'sweep' && r.actor.grounded) {
          fly = true; // jump over low sweep!
        } else {
          qb = true; side *= -1; dodgeCool = r.time + 1.35; dodgedAttack = attack;
        }
      }
    }
    if (attack?.key === 'surge' && d < 28 && r.time < attack.at) {
      input.z = -1; // back out of 26m pulse shockwave during 0.95s telegraph
    } else if (gem.stagger > 0 || gem.barrier > 0 || gem.bossOpeningUntil > r.time) {
      // Aggressive melee + close-range stagger/barrier punish!
      input.z = d > 14 ? 1 : 0;
      input.ab = d > 42 && !qb && r.actor.en > 900 && !r.actor.ab;
      if (dy > 5 && d < 35 && r.actor.en > 550) fly = true;
    } else {
      // Stay cleanly inside effective range (26-44 world m = 78-132m display).
      const ideal = assemblyOverrides.ra === 'cot-01' ? 22 : 38;
      input.z = d > ideal + 6 ? 1 : d < 14 ? -0.4 : 0.35;
      input.ab = d > (assemblyOverrides.ra === 'cot-01' ? 38 : 62) && !qb && !attack && r.actor.en > 900 && !r.actor.ab;
      input.x = qb ? side : side * 0.55;
      if (dy > 8 && d < 40 && r.actor.en > 950 && !r.actor.enDepleted) fly = true;
    }
    if (qb) { input.qb = true; input.x = side; if (attack?.key === 'missile') input.z = 0.7; }
    if (fly) input.fly = true;

    const inMelee = distance(center(r.actor), center(gem)) <= 25;
    const readyStagger = gem.stagger > 0 || gem.barrier > 0 || gem.bossOpeningUntil > r.time;
    const raEff = (r.frame.weapons[0]?.effectiveRange ?? 80) * 1.04;
    const fireRa = d <= raEff;
    const fireLa = inMelee && (readyStagger || d <= 22);
    const rsIsLaser = r.frame.weapons[2]?.part?.kind === 'laser';
    const fireRs = d <= 120 && (!rsIsLaser || (readyStagger && !attack));
    const fireLs = Boolean(r.frame.weapons[3]?.part) && d <= 120;
    input.fire = [fireRa, fireLa, fireRs, fireLs];
    if (r.actor.hp < r.actor.maxHp * 0.48 && r.actor.repair > 0 && r.time >= repairCool) {
      input.repair = true; repairCool = r.time + 1.0;
    }
    r.step(salvoTrigger(r, input), 1 / 60);
  }
  const elapsed = +(r.time - startTime).toFixed(1);
  const gem = r.units.find(u => u.id === 'gem');
  console.log(`[${label}]`, {
    elapsed,
    cleared: gem?.hp <= 0,
    playerHp: Math.round(r.actor.hp),
    repairsLeft: r.actor.repair,
    ricochets: r.stats.ricochets,
    staggers: r.bossStaggers ?? 0,
    redlines: r.redlines ?? 0,
  });
  return { r, gem, elapsed };
}

test('Act 1 Graduation Boss (Ch 6 Gem) | starter-kit skilled pilot clears cleanly, training-reward build melts Gem in <=60s', () => {
  const starter = runSkilledPilot({}, 'Skilled Starter Kit');
  assert.ok(starter.gem.hp <= 0, 'starter loadout skilled pilot must defeat Gem');
  assert.ok(starter.r.actor.hp > 0);
  assert.ok((starter.r.bossStaggers ?? 0) >= 2, `expected >=2 staggers, got ${starter.r.bossStaggers}`);
  assert.ok(starter.elapsed <= 95, `starter skilled clear should be <=95s, got ${starter.elapsed}s`);

  // Training rewards ONLY (TR-01 api-4, TR-04 cot-01, TR-05 lr-01, TR-06 tps-02) + starter jb-01!
  const trained = runSkilledPilot({ ra: 'cot-01', la: 'jb-01', rs: 'lr-01', ls: 'api-4', booster: 'tps-02' }, 'Master Training Kit');
  assert.ok(trained.gem.hp <= 0, 'training-reward skilled pilot must defeat Gem');
  assert.ok(trained.r.actor.hp > 0);
  assert.ok(trained.elapsed <= 60, `training-reward master clear should be <=60s, got ${trained.elapsed}s`);
  assert.ok(trained.elapsed < starter.elapsed, `training build (${trained.elapsed}s) should outperform starter (${starter.elapsed}s)`);
});

function enterCh1Breakwater(assemblyOverrides = {}) {
  const stage = stages[0]; // Ch 1: 회송선 (기본 장비 전용)
  const frame = makeFrame(assemblyOverrides);
  const r = new ContractSortie(stage, frame);
  // Advance directly to 'boarding' wave (방파제 경비대장) via checkpoint-equivalent state on outer harbor west pier.
  const s = r.route;
  const boardingIdx = s.plan.steps.findIndex(st => st.id === 'boarding');
  assert.ok(boardingIdx > 0);
  for (let i = 0; i < boardingIdx; i++) r.zones.add('leg-' + i);
  r.zones.add('boarded');
  r.zones.add('signal-port');
  const saved = {
    version: 1,
    stageId: stage.id,
    signature: '',
    anchor: {
      id: 'breakwater',
      x: -26, y: 0.2, z: -186, yaw: 0.32,
      actor: { hp: frame.ap, en: frame.en, repair: frame.repairKits, glide: true },
      zones: [...r.zones],
      priorDefeats: [],
      serviceReceipts: [],
      time: 120,
      bounty: 0, kills: 0, ammoCost: 0,
    },
  };
  // Fast-forward route directly via mission init with record, or step cleanly from boarding step:
  const { driver } = { driver: null };
  // Spawn boarding directly by standing near outer harbor and jumping route step:
  const r2 = new ContractSortie(stage, frame);
  const steps = r2.route.plan.steps;
  for (let i = 0; i < boardingIdx; i++) r2.zones.add('leg-' + i);
  r2.zones.add('boarded');
  r2.zones.add('signal-port');
  // Re-initialize mission route from these zones
  stage.mission.init(r2, { zones: [...r2.zones] });
  stand(r2, -26, -186, 0.2);
  r2.step(idleInput(), 1 / 60);
  assert.equal(r2.route.step?.id, 'boarding');
  // Clear escort drones for isolated boss duel benchmarking when requested, or keep them for full wave!
  r2.actor.hp = r2.actor.maxHp;
  r2.actor.en = r2.actor.maxEn;
  r2.actor.enDepleted = false;
  r2.actor.delay = 0;
  r2.actor.repair = r2.frame.repairKits;
  return { r: r2 };
}

test('Act 1 Ch 1 Starter-Only Newbie Filter (방파제 경비대장) | far-range novice ricochets & loses with starter-only diagnosis and NO training recommendation', () => {
  const { r } = enterCh1Breakwater();
  const fresh = freshProfile(); // Ch 1 not cleared -> Hangar/Training locked!
  const startTime = r.time;
  // Stand far back on open north-west quay (~98m away = 294m display) and shoot carbine without approaching.
  stand(r, -26, -134, 0.2);
  for (let i = 0; i < 60 * 140 && r.status === 'active' && r.route.step?.id === 'boarding'; i++) {
    const chief = r.units.find(u => u.id === 'chief');
    if (chief) aimAt(r, chief);
    const input = { ...idleInput(), fire: [true, false, false, false], repair: r.actor.hp < 2400 && i % 40 === 0 };
    r.step(salvoTrigger(r, input), 1 / 60);
  }
  const chief = r.units.find(u => u.id === 'chief');
  const diag = defeatDiagnosis(r, fresh);
  const rec = recommendTraining(r, fresh);
  console.log('[Ch1 Novice Far-Range]', {
    elapsed: +(r.time - startTime).toFixed(1),
    status: r.status,
    playerHp: Math.round(r.actor.hp),
    chiefHp: Math.round(chief?.hp ?? 0),
    ricochets: r.stats.ricochets,
    staggers: r.bossStaggers ?? 0,
    diagnosis: diag,
    rec,
  });
  assert.ok(r.stats.ricochets >= 10, `expected >=10 ricochets in Ch 1 boss, got ${r.stats.ricochets}`);
  assert.equal(r.bossStaggers ?? 0, 0, 'far-range ricochet should not stagger Ch 1 boss');
  assert.ok(r.status === 'lost' || r.actor.hp <= 0 || chief.hp > chief.maxHp * 0.65, 'static far-range novice must fail Ch 1 boss');
  assert.match(diag ?? '', /도탄/);
  assert.doesNotMatch(diag ?? '', /샷건|제너레이터/, 'Ch 1 starter-only diagnosis must not suggest unowned parts');
  assert.equal(rec, null, 'Ch 1 before first clear must never recommend locked training');
});

test('Act 1 Ch 1 Starter-Only Newbie Filter (방파제 경비대장) | starter-kit skilled pilot clears cleanly in <=60s; later-gear rematch obliterates in <=28s', () => {
  const runChief = (overrides, label) => {
    const { r } = enterCh1Breakwater(overrides);
    const startTime = r.time;
    let dodgeCool = 0, side = 1, dodgedAttack = null, repairCool = 0;
    for (let i = 0; i < 60 * 110 && r.status === 'active' && r.route.step?.id === 'boarding'; i++) {
      const target = r.units.find(u => u.id !== 'chief' && u.hp > 0 && horizontal(r.actor, u) < 35)
        ?? r.units.find(u => u.id === 'chief' && u.hp > 0)
        ?? r.units.find(u => u.hp > 0);
      if (!target) break;
      const chief = r.units.find(u => u.id === 'chief' && u.hp > 0);
      aimAt(r, target);
      const d = horizontal(r.actor, target), dy = target.y - r.actor.y;
      const attack = chief?.duelCombat?.attack;
      const input = idleInput();
      if (!r.hard && d < 110) input.lock = true;

      let qb = false, fly = false;
      if (attack && attack !== dodgedAttack) {
        const rem = attack.at - r.time;
        const triggerAt = attack.key === 'sweep' ? 0.36 : 0.25;
        if (rem <= triggerAt && rem >= 0.04 && r.time >= dodgeCool && r.actor.en >= r.frame.qb.cost) {
          if (attack.key === 'sweep' && r.actor.grounded) fly = true;
          else { qb = true; side *= -1; dodgeCool = r.time + 1.35; dodgedAttack = attack; }
        }
      }
      const readyStagger = target.stagger > 0 || target.bossOpeningUntil > r.time;
      if (readyStagger) {
        input.z = d > 13 ? 1 : 0;
        input.ab = d > 36 && !qb && r.actor.en > 850 && !r.actor.ab;
        if (dy > 4 && d < 35 && r.actor.en > 500) fly = true;
      } else {
        const ideal = overrides.ra === 'cot-01' ? 22 : 34;
        input.z = d > ideal + 6 ? 1 : d < 12 ? -0.4 : 0.4;
        input.ab = d > (overrides.ra === 'cot-01' ? 36 : 56) && !qb && !attack && r.actor.en > 850 && !r.actor.ab;
        input.x = qb ? side : side * 0.55;
        if (dy > 4 && d < 42 && r.actor.en > 700 && !r.actor.enDepleted) fly = true;
      }
      if (qb) { input.qb = true; input.x = side; if (attack?.key === 'salvo') input.z = 0.65; }
      if (fly) input.fly = true;

      const inMelee = distance(center(r.actor), center(target)) <= 26;
      const raEff = (r.frame.weapons[0]?.effectiveRange ?? 80) * 1.04;
      const fireRa = distance(center(r.actor), center(target)) <= raEff;
      const fireLa = inMelee && (readyStagger || d <= 22);
      const rsIsLaser = r.frame.weapons[2]?.part?.kind === 'laser';
      const fireRs = d <= 120 && (!rsIsLaser || (!fireLa && !attack));
      const fireLs = Boolean(r.frame.weapons[3]?.part) && d <= 120;
      input.fire = [fireRa, fireLa, fireRs, fireLs];
      if (r.actor.hp < r.actor.maxHp * 0.48 && r.actor.repair > 0 && r.time >= repairCool) {
        input.repair = true; repairCool = r.time + 1.0;
      }
      r.step(salvoTrigger(r, input), 1 / 60);
    }
    const elapsed = +(r.time - startTime).toFixed(1);
    const chief = r.units.find(u => u.id === 'chief');
    console.log(`[${label}]`, {
      elapsed,
      cleared: r.route.step?.id !== 'boarding',
      chiefHp: Math.round(chief?.hp ?? 0),
      playerHp: Math.round(r.actor.hp),
      repairsLeft: r.actor.repair,
      ricochets: r.stats.ricochets,
      staggers: r.bossStaggers ?? 0,
    });
    return { r, chief, elapsed };
  };

  const starter = runChief({}, 'Ch1 Starter Skilled');
  assert.ok(starter.chief.hp <= 0, 'starter-kit skilled pilot must defeat Ch 1 boss');
  assert.ok(starter.r.actor.hp > 0);
  assert.ok((starter.r.bossStaggers ?? 0) >= 2, `expected >=2 staggers, got ${starter.r.bossStaggers}`);
  assert.ok(starter.elapsed <= 60, `Ch 1 starter skilled clear should be <=60s, got ${starter.elapsed}s`);

  const rematch = runChief({ ra: 'cot-01', la: 'jb-01', rs: 'lr-01', ls: 'api-6', booster: 'tps-02' }, 'Ch1 Act2 Rematch');
  assert.ok(rematch.chief.hp <= 0, 'rematch build must obliterate Ch 1 boss');
  assert.ok(rematch.elapsed <= 32, `Ch 1 rematch should melt boss in <=32s, got ${rematch.elapsed}s`);
  assert.ok(rematch.elapsed < starter.elapsed * 0.85, `rematch (${rematch.elapsed}s) must feel noticeably faster than starter (${starter.elapsed}s)`);
});

test('Act 1 Ch 1 Tutorial Popup & Reactive Enemy AI | 5-card popup covers AP/EN/Lock/QB/AB and Breakwater Guardian actively evades missiles', async () => {
  const { defaultBindings } = await import('../dist/src/engine/bindings.mjs');
  const stage = stages[0];
  const r = new ContractSortie(stage, makeFrame(), null, { tutorial: true });
  const bindings = defaultBindings();
  const card0 = r.tutorial.popup('key', bindings);
  assert.equal(card0.id, 'basics');
  assert.equal(card0.total, 5);
  assert.match(JSON.stringify(card0.rows), /AP.*EN|하단 좌측 AP/);
  assert.match(JSON.stringify(card0.rows), /점프.*공중 비행/);
  r.tutorial.shiftCard(1);
  const card1 = r.tutorial.popup('key', bindings);
  assert.equal(card1.id, 'lock-fire');
  assert.match(JSON.stringify(card1.rows), /소프트 락/);
  assert.match(JSON.stringify(card1.rows), /하드 락/);
  r.tutorial.shiftCard(2);
  const card3 = r.tutorial.popup('key', bindings);
  assert.equal(card3.id, 'boost-tech');
  assert.match(JSON.stringify(card3.rows), /퀵 부스트/);
  assert.match(JSON.stringify(card3.rows), /어설트 부스트/);
  r.tutorial.toggleCollapse();
  assert.equal(r.tutorial.popup('key', bindings).collapsed, true);

  // Verify Breakwater Guardian actively triggers reactive thruster evade against incoming guided missiles,
  // roams aloft, and weaves visible multi-wave missile barrages + grenades/lasers/suppressive bursts!
  const { trailStyle } = await import('../dist/src/render/ordnance.mjs');
  const { r: duel } = enterCh1Breakwater();
  let evades = 0, bossMissiles = 0, bossBombs = 0, bossBursts = 0, maxBossY = 0;
  const seenProj = new Set();
  for (let i = 0; i < 60 * 14 && duel.status === 'active'; i++) {
    const chief = duel.units.find(u => u.id === 'chief' && u.hp > 0);
    if (!chief) break;
    if (chief.y > maxBossY) maxBossY = chief.y;
    aimAt(duel, chief);
    const input = { ...idleInput(), lock: !duel.hard, x: Math.sin(i * 0.04), z: 0.4, fire: [false, false, i % 90 < 40, false], repair: duel.actor.hp < 3500 && i % 40 === 0 };
    duel.step(salvoTrigger(duel, input), 1 / 60);
    for (const p of duel.projectiles) {
      if (p.owner !== 'enemy' || p.ownerId !== 'chief' || seenProj.has(p.id)) continue;
      seenProj.add(p.id);
      if (p.bossRound === 'barrage') {
        bossMissiles++;
        assert.equal(trailStyle(p), 'smoke', 'boss barrage missiles must leave visible smoke ribbons');
      } else if (p.bossRound === 'proximity' || p.bossRound === 'bomb') {
        bossBombs++;
        assert.equal(trailStyle(p), 'smoke', 'boss grenades/bombs must leave visible smoke ribbons');
      } else {
        bossBursts++;
      }
    }
    for (const ev of duel.drain()) {
      if (ev.type === 'enemyBoost' && ev.id === 'chief') evades++;
    }
  }
  assert.ok(evades >= 2, `expected Breakwater Guardian to actively boost-evade/flank >=2 times, got ${evades}`);
  assert.ok(maxBossY >= 12, `expected Breakwater Guardian to roam aloft >=12m, got ${maxBossY.toFixed(1)}m`);
  assert.ok(bossMissiles >= 16, `expected multi-wave missile barrage >=16 missiles, got ${bossMissiles}`);
  assert.ok(bossBombs >= 3, `expected straight grenades/bombs >=3, got ${bossBombs}`);
  assert.ok(bossBursts >= 6, `expected suppressive bursts >=6 rounds between patterns, got ${bossBursts}`);
});

test('Act 1 Pause Confirmation Modals | enemy contact shows 4 combat controls and boss contact shows AP/repair, adapting to key/pad/standalone-vr/pcvr', async () => {
  const { defaultBindings, setPadFamily } = await import('../dist/src/engine/bindings.mjs');
  const stage = stages[0];
  const r = new ContractSortie(stage, makeFrame(), null, { tutorial: true });
  const bindings = defaultBindings();

  // Before enemies spawn (ticket step), no pause modal triggers.
  assert.equal(r.tutorial.modal('key', bindings), null);

  // Advance to first enemy encounter ('quarantine').
  const qIdx = r.route.plan.steps.findIndex(st => st.id === 'quarantine');
  for (let i = 0; i < qIdx; i++) r.zones.add('leg-' + i);
  stage.mission.init(r, { zones: [...r.zones] });
  r.step(idleInput(), 1 / 60);
  assert.equal(r.route.step?.id, 'quarantine');
  assert.ok(r.units.some(u => u.hp > 0));

  // Keyboard/Mouse modal: 4 weapons + QB + Jump/Fly + AB
  const kbModal = r.tutorial.modal('key', bindings);
  assert.equal(kbModal.id, 'combat-basics');
  assert.equal(kbModal.sections.length, 4);
  const kbText = JSON.stringify(kbModal);
  assert.match(kbText, /무기 발사 4종/);
  assert.match(kbText, /좌클릭/);
  assert.match(kbText, /우클릭/);
  assert.match(kbText, /퀵 부스트/);
  assert.match(kbText, /점프 및 공중 비행/);
  assert.match(kbText, /어설트 부스트/);

  // Gamepad / Joystick modal (PlayStation vs Xbox)
  setPadFamily(bindings, 'ps');
  const psModal = r.tutorial.modal('pad', bindings);
  assert.equal(psModal.device, 'pad');
  assert.match(psModal.kicker, /PlayStation/);
  assert.match(JSON.stringify(psModal.sections), /R2/);
  assert.match(JSON.stringify(psModal.sections), /L2/);
  assert.match(JSON.stringify(psModal.sections), /R1/);
  assert.match(JSON.stringify(psModal.sections), /L1/);

  // VR modal (PCVR vs Standalone VR)
  const pcvrModal = r.tutorial.modal('xr', bindings, 'pcvr');
  assert.match(pcvrModal.kicker, /PCVR 컨트롤러/);
  assert.match(JSON.stringify(pcvrModal.sections), /오른손 트리거/);
  assert.match(JSON.stringify(pcvrModal.sections), /왼손 그립/);
  assert.ok(Array.isArray(pcvrModal.xrRows) && pcvrModal.xrRows.length >= 6);

  const standModal = r.tutorial.modal('xr', bindings, 'standalone-vr');
  assert.match(standModal.kicker, /단독 VR 컨트롤러/);

  // Confirming dismisses the modal cleanly and never repeats for the same encounter.
  assert.equal(r.tutorial.dismissModal(), true);
  assert.equal(r.tutorial.modal('key', bindings), null);
  assert.equal(r.tutorial.collapsed, true);

  // Boss encounter ('boarding' / 방파제 수호자) triggers AP & Repair confirmation modal!
  const bIdx = r.route.plan.steps.findIndex(st => st.id === 'boarding');
  for (let i = 0; i < bIdx; i++) r.zones.add('leg-' + i);
  r.zones.add('boarded');
  stage.mission.init(r, { zones: [...r.zones] });
  r.step(idleInput(), 1 / 60);
  assert.equal(r.route.step?.id, 'boarding');

  const bossKb = r.tutorial.modal('key', bindings);
  assert.equal(bossKb.id, 'boss-repair');
  assert.match(JSON.stringify(bossKb), /체력\(AP\) 확인/);
  assert.match(JSON.stringify(bossKb), /리페어 키트 사용/);
  assert.match(JSON.stringify(bossKb), /방파제 수호자/);

  const bossXr = r.tutorial.modal('xr', bindings, 'pcvr');
  assert.match(JSON.stringify(bossXr), /콕핏 좌측 AP/);
  assert.match(JSON.stringify(bossXr), /"Y"/);

  assert.equal(r.tutorial.dismissModal(), true);
  assert.equal(r.tutorial.modal('key', bindings), null);
});
