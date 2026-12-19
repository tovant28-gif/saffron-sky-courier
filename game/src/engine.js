// Pure flight model for Saffron Sky Courier — no DOM, no canvas.
// The renderer reads this state; tests drive it headlessly.
// World: x = metres east of the course line, y = altitude, z = metres flown.

import { ROUTES, TUNING } from './config.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(routeIndex = 0, seed = 7) {
  const route = ROUTES[routeIndex] || ROUTES[0];
  const rand = mulberry32(seed * 7919 + routeIndex * 104729 + 13);
  const rings = [];
  let rx = 0;
  let ry = TUNING.startAltitude;
  for (let i = 0; i < route.rings; i++) {
    rx = clamp(rx + (rand() - 0.5) * 420, -300, 300);
    ry = clamp(ry + (rand() - 0.5) * 260, 150, 560);
    rings.push({
      index: i,
      x: Math.round(rx),
      y: Math.round(ry),
      z: TUNING.firstRingZ + i * TUNING.ringSpacing,
      radius: route.ringRadius,
      state: 'waiting', // waiting | next | hit | missed
    });
  }
  rings[0].state = 'next';
  const runwayZ = TUNING.firstRingZ + route.rings * TUNING.ringSpacing + 700;
  // Deterministic scenery anchors the renderer dresses up: islands, a cone
  // volcano, lighthouse, village, boats and terrace hills along the course.
  const scenery = [];
  for (let z = -400; z < runwayZ + 1600; z += 260) {
    const side = rand() < 0.5 ? -1 : 1;
    scenery.push({
      kind: ['island', 'island', 'hill', 'village', 'boat', 'reef'][Math.floor(rand() * 6)],
      x: side * (260 + rand() * 620),
      z: z + rand() * 160,
      size: 120 + rand() * 260,
      seed: Math.floor(rand() * 1e9),
    });
  }
  scenery.push({ kind: 'volcano', x: -920, z: runwayZ * 0.56, size: 430, seed: 41 });
  scenery.push({ kind: 'volcano', x: 820, z: runwayZ * 0.74, size: 360, seed: 97 });
  scenery.push({ kind: 'lighthouse', x: 210, z: runwayZ - 520, size: 90, seed: 7 });
  scenery.push({ kind: 'harbour', x: -720, z: runwayZ + 950, size: 270, seed: 23 });

  return {
    route,
    routeIndex,
    seed,
    phase: 'title', // title | flying | paused | landed | crashed
    x: 0,
    y: TUNING.startAltitude,
    z: 0,
    heading: 0,          // degrees, 0 = along course, + = east
    bank: 0,             // -1..1
    pitch: 0,            // -1..1, + = climbing
    speed: TUNING.startSpeed,
    throttle: 0.55,
    fuel: route.fuel,
    hull: 100,
    gearDown: false,
    boost: false,
    rings,
    ringCursor: 0,
    ringsHit: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    time: 0,
    runwayZ,
    runwayX: 0,
    scenery,
    windPhase: rand() * 10,
    message: '',
    messageUntil: 0,
    landingGrade: '',
    events: [],
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function nextRing(state) {
  return state.rings[state.ringCursor] || null;
}

export function distanceToRunway(state) {
  return Math.max(0, state.runwayZ - state.z);
}

// input: { bank:-1..1, pitch:-1..1, throttleDelta, boost, toggleGear }
export function step(state, input, dt) {
  state.events.length = 0;
  if (state.phase !== 'flying') return state;
  dt = clamp(dt, 0, 0.05);
  state.time += dt;

  // --- controls -----------------------------------------------------------
  const bankTarget = clamp(input.bank || 0, -1, 1);
  state.bank += (bankTarget - state.bank) * Math.min(1, dt * 5);
  const pitchTarget = clamp(input.pitch || 0, -1, 1);
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, dt * 4);
  state.throttle = clamp(state.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  if (input.toggleGear) {
    state.gearDown = !state.gearDown;
    state.events.push(state.gearDown ? 'gear-down' : 'gear-up');
  }
  state.boost = !!input.boost && state.fuel > 1;

  // --- airspeed: throttle pulls toward a target, climbing bleeds speed ----
  const targetSpeed = TUNING.minSpeed + state.throttle * (TUNING.maxSpeed - TUNING.minSpeed)
    + (state.boost ? 26 : 0) - state.pitch * 14 - (state.gearDown ? 6 : 0);
  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 0.9);
  state.speed = clamp(state.speed, 18, 150);
  const stalled = state.speed < TUNING.stallSpeed;

  // --- fuel ---------------------------------------------------------------
  const burn = (0.55 + state.throttle * 1.15 + (state.boost ? 2.6 : 0)) * dt;
  state.fuel = Math.max(0, state.fuel - burn);
  if (state.fuel <= 0) {
    state.throttle = Math.max(0, state.throttle - dt * 0.4);
    if (!state._fuelWarned) {
      state._fuelWarned = true;
      say(state, 'Fuel empty — glide for the runway!');
      state.events.push('fuel-empty');
    }
  }

  // --- motion -------------------------------------------------------------
  const wind = Math.sin(state.time * 0.45 + state.windPhase) * state.route.wind * 14;
  const forward = state.speed * 2.1; // metres per second along the course
  state.heading = clamp(state.bank * 38 + wind * 0.25, -60, 60);
  state.x += (state.bank * state.speed * 1.15 + wind) * dt;
  state.x = clamp(state.x, -TUNING.courseHalfWidth, TUNING.courseHalfWidth);
  const climb = stalled ? -46 : state.pitch * 58 - (state.speed < 46 ? 10 : 0);
  state.y += climb * dt;
  state.z += forward * dt;
  if (state.y > TUNING.ceiling) state.y = TUNING.ceiling;

  // --- rings --------------------------------------------------------------
  const ring = nextRing(state);
  if (ring && state.z >= ring.z) {
    const dx = state.x - ring.x;
    const dy = state.y - ring.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= ring.radius) {
      ring.state = 'hit';
      state.ringsHit += 1;
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      const centreBonus = Math.round(60 * (1 - dist / ring.radius));
      const gained = 100 + centreBonus + (state.combo - 1) * 25;
      state.score += gained;
      say(state, dist < ring.radius * 0.35
        ? `Dead centre! +${gained}`
        : `Ring ${state.ringsHit}/${state.rings.length}  +${gained}`);
      state.events.push('ring-hit');
    } else {
      ring.state = 'missed';
      state.combo = 0;
      say(state, 'Missed that ring — next one ahead');
      state.events.push('ring-miss');
    }
    state.ringCursor += 1;
    const following = nextRing(state);
    if (following) following.state = 'next';
    else say(state, 'All rings done — line up for the runway, gear down (G)');
  }

  // --- ground, sea and runway ---------------------------------------------
  const overRunway = state.z >= state.runwayZ - 60
    && state.z <= state.runwayZ + TUNING.runwayLength
    && Math.abs(state.x - state.runwayX) < 46;
  if (state.y <= 14) {
    if (overRunway && state.gearDown && state.speed <= 86 && Math.abs(state.bank) < 0.55) {
      land(state);
    } else if (overRunway && !state.gearDown) {
      crash(state, 'Belly landing — the mail got wet. Gear down with G next time.');
    } else if (overRunway) {
      crash(state, 'Too fast and crooked — the runway ran out.');
    } else {
      crash(state, state.z > state.runwayZ + TUNING.runwayLength
        ? 'You overshot the harbour and ditched in the bay.'
        : 'You ditched in the sea short of the runway.');
    }
  } else if (state.z > state.runwayZ + TUNING.runwayLength + 900) {
    crash(state, 'Past the harbour with nowhere to land.');
  }
  return state;
}

function say(state, text) {
  state.message = text;
  state.messageUntil = state.time + 3.2;
}

function land(state) {
  state.phase = 'landed';
  state.y = 12;
  const ringPoints = state.ringsHit * 40;
  const fuelPoints = Math.round(state.fuel * 4);
  const smooth = state.speed <= 58 && Math.abs(state.bank) < 0.2;
  const landingPoints = smooth ? 400 : state.speed <= 72 ? 260 : 140;
  state.landingGrade = smooth ? 'Feather-soft landing' : state.speed <= 72 ? 'Firm but tidy landing' : 'Bouncy arrival';
  state.score += ringPoints + fuelPoints + landingPoints;
  state.events.push('landed');
}

function crash(state, reason) {
  state.phase = 'crashed';
  state.y = Math.max(8, state.y);
  state.hull = Math.max(0, state.hull - 70);
  state.landingGrade = reason;
  state.events.push('crashed');
}

export function startFlight(state) {
  if (state.phase === 'title' || state.phase === 'landed' || state.phase === 'crashed') {
    const fresh = createGame(state.routeIndex, state.seed);
    Object.assign(state, fresh);
  }
  state.phase = 'flying';
  say(state, `Thread ring 1 — mouse or arrows to steer`);
  return state;
}

export function headingLabel(state) {
  const deg = Math.round((state.heading + 360) % 360);
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return `${String(deg).padStart(3, '0')}° ${points[Math.round(deg / 45) % 8]}`;
}
