// Saffron Sky Courier — entry point: input, game loop, shot staging.
// Keyboard + mouse, desktop Chrome, static files, zero network requests.

import { createGame, startFlight, step, clamp } from './engine.js';
import { drawPlane, drawScene, makeView } from './render.js';
import {
  drawCockpit, drawEnd, drawHud, drawInstrumentStrip, drawPauseHelp, drawTitle,
} from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');

let state = createGame(0, seed);
let cockpit = false;
let showHelp = false;
let best = Number(localStorage.getItem('saffron-sky-best') || 0);
const audio = new FlightAudio();
const keys = new Set();
const mouse = { x: 0.5, y: 0.5, active: false, down: false };
let gearQueued = false;
let lastStatus = '';

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

// --- screenshot staging: real engine state, flown forward deterministically
function stageShot(name) {
  if (name === 'title') {
    state = createGame(0, seed);
    state.phase = 'title';
    state.z = 420; state.y = 330; state.speed = 74; state.bank = 0.18; state.heading = 7;
    return;
  }
  if (name === 'cover') {
    // Mid-route: ring 4 dead ahead, volcano + islands around, gear up.
    state = createGame(0, seed);
    startFlight(state);
    const ring = state.rings[3];
    state.rings.slice(0, 3).forEach((rg) => { rg.state = 'hit'; });
    state.ringCursor = 3;
    ring.state = 'next';
    state.ringsHit = 3;
    state.combo = 3;
    state.bestCombo = 3;
    state.score = 612;
    state.x = ring.x - 26;
    state.y = ring.y + 14;
    state.z = ring.z - 430;
    state.speed = 82;
    state.throttle = 0.68;
    state.bank = 0.22;
    state.heading = 9;
    state.pitch = 0.08;
    state.time = 74;
    state.fuel = 76;
    state.message = 'Dead centre! +148';
    state.messageUntil = 999;
    return;
  }
  if (name === 'cockpit') {
    state = createGame(1, seed);
    startFlight(state);
    const ring = state.rings[3];
    state.rings.slice(0, 3).forEach((rg) => { rg.state = 'hit'; });
    state.ringCursor = 3;
    ring.state = 'next';
    state.ringsHit = 3;
    state.combo = 4;
    state.score = 1040;
    state.x = ring.x + 18;
    state.y = ring.y - 10;
    state.z = ring.z - 520;
    state.speed = 91;
    state.throttle = 0.74;
    state.bank = -0.16;
    state.heading = 352;
    state.time = 128;
    state.fuel = 63;
    cockpit = true;
    return;
  }
  if (name === 'landing') {
    // Final approach at dusk: lit runway ahead, gear down, rings done.
    state = createGame(2, seed);
    startFlight(state);
    state.rings.forEach((rg) => { rg.state = 'hit'; });
    state.ringCursor = state.rings.length;
    state.ringsHit = state.rings.length - 1;
    state.score = 1875;
    state.bestCombo = 7;
    state.x = -14;
    state.y = 78;
    state.z = state.runwayZ - 520;
    state.speed = 64;
    state.throttle = 0.34;
    state.pitch = -0.22;
    state.bank = 0.07;
    state.heading = 3;
    state.gearDown = true;
    state.time = 236;
    state.fuel = 41;
    state.message = 'Gear down ✓ — runway ahead';
    state.messageUntil = 999;
    return;
  }
  if (name === 'win') {
    state = createGame(0, seed);
    startFlight(state);
    state.rings.forEach((rg) => { rg.state = 'hit'; });
    state.ringCursor = state.rings.length;
    state.ringsHit = 9;
    state.bestCombo = 6;
    state.z = state.runwayZ + 420;
    state.y = 12;
    state.speed = 54;
    state.gearDown = true;
    state.fuel = 38;
    state.time = 258;
    state.score = 2412;
    state.phase = 'landed';
    state.landingGrade = 'Feather-soft landing';
  }
}
if (shot) stageShot(shot);

function pickRoute(i) {
  state = createGame(i, seed);
  cockpit = false;
}

function begin() {
  audio.ensure();
  if (state.phase === 'title' || state.phase === 'landed' || state.phase === 'crashed') {
    const routeIndex = state.routeIndex;
    state = createGame(routeIndex, seed);
    startFlight(state);
  } else if (state.phase === 'paused') {
    state.phase = 'flying';
  }
}

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  audio.ensure();
  if (k === 'enter') begin();
  if (k === '1' || k === '2' || k === '3') {
    if (state.phase !== 'flying') { pickRoute(Number(k) - 1); }
  }
  if (k === 'g' && state.phase === 'flying') gearQueued = true;
  if (k === 'c') cockpit = !cockpit;
  if (k === 'm') audio.toggleMute();
  if (k === 'h') showHelp = !showHelp;
  if (k === 'p') {
    if (state.phase === 'flying') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'flying';
  }
  if (k === 'r' && state.phase !== 'title') {
    const routeIndex = state.routeIndex;
    state = createGame(routeIndex, seed);
    startFlight(state);
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX / innerWidth;
  mouse.y = e.clientY / innerHeight;
  mouse.active = true;
});
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  mouse.down = true;
  if (state.phase === 'title') {
    // Route cards sit along the bottom; a click there picks, elsewhere flies.
    const cardY = innerHeight - 148 - Math.min(132, innerHeight * 0.17) - 26;
    if (e.clientY > cardY && e.clientY < cardY + 148) {
      const cardW = Math.min(430, innerWidth * 0.30);
      const totalW = cardW * 3 + 36;
      const x0 = (innerWidth - totalW) / 2;
      const idx = Math.floor((e.clientX - x0) / (cardW + 18));
      if (idx >= 0 && idx < 3) { pickRoute(idx); return; }
    }
    begin();
  } else if (state.phase === 'landed' || state.phase === 'crashed') {
    begin();
  }
});
addEventListener('pointerup', () => { mouse.down = false; });

function readInput() {
  let bank = 0;
  let pitch = 0;
  if (keys.has('arrowleft') || keys.has('a')) bank -= 1;
  if (keys.has('arrowright') || keys.has('d')) bank += 1;
  if (keys.has('arrowup')) pitch += 1;
  if (keys.has('arrowdown')) pitch -= 1;
  if (bank === 0 && pitch === 0 && mouse.active && state.phase === 'flying') {
    bank = clamp((mouse.x - 0.5) * 2.6, -1, 1);
    pitch = clamp((0.52 - mouse.y) * 2.4, -1, 1);
    if (Math.abs(bank) < 0.07) bank = 0;
    if (Math.abs(pitch) < 0.07) pitch = 0;
  }
  let throttleDelta = 0;
  if (keys.has('w') || keys.has('shift')) throttleDelta += 0.85;
  if (keys.has('s') || keys.has('control')) throttleDelta -= 0.85;
  const input = {
    bank,
    pitch,
    throttleDelta,
    boost: keys.has(' ') || mouse.down,
    toggleGear: gearQueued,
  };
  gearQueued = false;
  return input;
}

function handleEvents() {
  for (const ev of state.events) {
    if (ev === 'ring-hit') audio.ring(state.combo);
    else if (ev === 'ring-miss') audio.miss();
    else if (ev === 'gear-down' || ev === 'gear-up') audio.gear();
    else if (ev === 'landed') {
      audio.landed();
      if (state.score > best) {
        best = state.score;
        localStorage.setItem('saffron-sky-best', String(best));
      }
    } else if (ev === 'crashed') audio.crashed();
    else if (ev === 'fuel-empty') audio.warn();
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (!shot) {
    step(state, readInput(), dt);
    handleEvents();
  }
  audio.setEngine(state.throttle, state.speed, state.phase === 'flying');

  const view = makeView(innerWidth, innerHeight, state);
  drawScene(ctx, state, view, t);
  if (cockpit) drawCockpit(ctx, state, view, t);
  else {
    drawPlane(ctx, state, view, t, state.phase === 'title' ? -innerHeight * 0.19 : 0);
    drawInstrumentStrip(ctx, state, view, t);
  }
  if (state.phase === 'title') drawTitle(ctx, state, view, t, best);
  else {
    drawHud(ctx, state, view, t);
    if (state.phase === 'landed' || state.phase === 'crashed') drawEnd(ctx, state, view);
    if (state.phase === 'paused' || showHelp) drawPauseHelp(ctx, view, state.phase === 'paused');
  }

  const line = state.phase === 'flying'
    ? `Altitude ${Math.round(state.y)} metres, speed ${Math.round(state.speed)} knots, rings ${state.ringsHit} of ${state.rings.length}. ${state.message}`
    : `Saffron Sky Courier, ${state.phase}. Score ${state.score}.`;
  if (line !== lastStatus) {
    lastStatus = line;
    status.textContent = line;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
