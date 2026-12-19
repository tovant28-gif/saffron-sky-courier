// Headless engine tests: node tests/selftest.mjs
import assert from 'node:assert/strict';
import { createGame, startFlight, step, nextRing, headingLabel } from '../game/src/engine.js';
import { ROUTES } from '../game/src/config.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

check('three routes with rings and fuel', () => {
  assert.equal(ROUTES.length, 3);
  for (const [i, route] of ROUTES.entries()) {
    const g = createGame(i, 7);
    assert.equal(g.rings.length, route.rings);
    assert.equal(g.fuel, route.fuel);
    assert.ok(g.runwayZ > g.rings.at(-1).z);
  }
});

check('rings are deterministic per seed and ordered', () => {
  const a = createGame(0, 42);
  const b = createGame(0, 42);
  assert.deepEqual(a.rings, b.rings);
  for (let i = 1; i < a.rings.length; i++) assert.ok(a.rings[i].z > a.rings[i - 1].z);
});

check('banking moves the plane sideways and turns the heading', () => {
  const g = createGame(0, 7);
  startFlight(g);
  for (let i = 0; i < 120; i++) step(g, { bank: 1, pitch: 0 }, 1 / 60);
  assert.ok(g.x > 60, `x=${g.x}`);
  assert.ok(g.heading > 10);
  assert.match(headingLabel(g), /^\d{3}° /);
});

check('climbing gains altitude and bleeds speed; throttle adds speed', () => {
  const g = createGame(0, 7);
  startFlight(g);
  const y0 = g.y;
  for (let i = 0; i < 180; i++) step(g, { bank: 0, pitch: 1, throttleDelta: 1 }, 1 / 60);
  assert.ok(g.y > y0 + 80, `y=${g.y}`);
  assert.ok(g.speed > 62, `speed=${g.speed}`);
});

check('flying through a ring centre scores and advances the cursor', () => {
  const g = createGame(0, 7);
  startFlight(g);
  const ring = nextRing(g);
  g.x = ring.x; g.y = ring.y; g.z = ring.z - 5; g.speed = 90;
  for (let i = 0; i < 30 && g.ringCursor === 0; i++) step(g, { bank: 0, pitch: 0 }, 1 / 60);
  assert.equal(g.ringsHit, 1);
  assert.equal(g.combo, 1);
  assert.ok(g.score >= 130, `score=${g.score}`);
  assert.equal(nextRing(g).state, 'next');
});

check('missing a ring breaks the combo', () => {
  const g = createGame(0, 7);
  startFlight(g);
  const ring = nextRing(g);
  g.combo = 4;
  g.x = ring.x + 400; g.y = ring.y; g.z = ring.z - 5; g.speed = 90;
  for (let i = 0; i < 30 && g.ringCursor === 0; i++) step(g, { bank: 0, pitch: 0 }, 1 / 60);
  assert.equal(g.ringsHit, 0);
  assert.equal(g.combo, 0);
  assert.equal(ring.state, 'missed');
});

check('gear toggles and boost burns extra fuel', () => {
  const g = createGame(0, 7);
  startFlight(g);
  step(g, { bank: 0, pitch: 0, toggleGear: true }, 1 / 60);
  assert.equal(g.gearDown, true);
  const f0 = g.fuel;
  for (let i = 0; i < 120; i++) step(g, { bank: 0, pitch: 0, boost: true }, 1 / 60);
  assert.ok(f0 - g.fuel > 5, `burned=${f0 - g.fuel}`);
});

check('gentle gear-down touchdown on the runway lands and scores', () => {
  const g = createGame(0, 7);
  startFlight(g);
  g.ringCursor = g.rings.length;
  g.ringsHit = 8;
  g.x = 0; g.y = 15; g.z = g.runwayZ + 200; g.speed = 55; g.gearDown = true; g.bank = 0;
  for (let i = 0; i < 20 && g.phase === 'flying'; i++) step(g, { bank: 0, pitch: -1 }, 1 / 30);
  assert.equal(g.phase, 'landed');
  assert.ok(g.score > 500, `score=${g.score}`);
  assert.match(g.landingGrade, /landing/i);
});

check('belly landing without gear crashes', () => {
  const g = createGame(0, 7);
  startFlight(g);
  g.x = 0; g.y = 15; g.z = g.runwayZ + 200; g.speed = 55; g.gearDown = false;
  for (let i = 0; i < 20 && g.phase === 'flying'; i++) step(g, { bank: 0, pitch: -1 }, 1 / 30);
  assert.equal(g.phase, 'crashed');
});

check('ditching in the sea short of the runway crashes', () => {
  const g = createGame(0, 7);
  startFlight(g);
  g.x = 300; g.y = 15; g.z = 2000; g.speed = 55; g.gearDown = true;
  for (let i = 0; i < 20 && g.phase === 'flying'; i++) step(g, { bank: 0, pitch: -1 }, 1 / 30);
  assert.equal(g.phase, 'crashed');
});

check('a scripted autopilot can finish route 1', () => {
  const g = createGame(0, 7);
  startFlight(g);
  for (let i = 0; i < 60 * 240 && g.phase === 'flying'; i++) {
    const ring = nextRing(g);
    const tx = ring ? ring.x : g.runwayX;
    // Glide slope: be at ~30 m over the threshold, descending gently.
    const ty = ring ? ring.y : Math.max(8, (g.runwayZ + 250 - g.z) * 0.09);
    if (!ring && !g.gearDown) g.gearDown = true;
    step(g, {
      bank: Math.max(ring ? -1 : -0.4, Math.min(ring ? 1 : 0.4, (tx - g.x) / 90)),
      pitch: Math.max(-1, Math.min(1, (ty - g.y) / 70)),
      throttleDelta: g.speed < (ring ? 88 : 54) ? 1 : -1,
    }, 1 / 60);
  }
  assert.equal(g.phase, 'landed', `phase=${g.phase} rings=${g.ringsHit}/${g.rings.length} score=${g.score}`);
  assert.ok(g.ringsHit >= 7, `ringsHit=${g.ringsHit}`);
});

console.log(`\n${passed} tests passed`);
