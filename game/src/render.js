// Canvas renderer: a chase / cockpit view over a recognisable archipelago.
// Everything is drawn from the engine state — islands, volcano cones,
// lighthouse, harbour, the lit runway and the glowing mail rings ahead.

import { clamp, mulberry32, nextRing } from './engine.js';

export function makeView(w, h, state) {
  return {
    w, h,
    cx: w / 2,
    horizon: h * (0.46 + state.pitch * 0.05),
    f: h * 1.18,
    roll: -state.bank * 0.16,
  };
}

export function project(view, state, wx, wy, wz) {
  const dz = wz - state.z;
  if (dz < 6) return null;
  const scale = view.f / dz;
  let sx = view.cx + (wx - state.x) * scale;
  let sy = view.horizon - (wy - state.y) * scale * 0.92;
  // Roll the whole world a little against the bank.
  const dx = sx - view.cx;
  const dy = sy - view.horizon;
  const cos = Math.cos(view.roll);
  const sin = Math.sin(view.roll);
  sx = view.cx + dx * cos - dy * sin;
  sy = view.horizon + dx * sin + dy * cos;
  return { x: sx, y: sy, scale, dz };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawScene(ctx, state, view, t) {
  const r = state.route;
  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, view.horizon * 1.15);
  sky.addColorStop(0, r.sky[0]);
  sky.addColorStop(0.62, r.sky[1]);
  sky.addColorStop(1, r.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.w, view.h);

  // Sun with halo
  const sunX = view.w * r.sunX - state.bank * 30;
  const sunY = view.h * r.sunY + state.pitch * 18;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, view.h * 0.34);
  halo.addColorStop(0, 'rgba(255,244,200,0.95)');
  halo.addColorStop(0.18, 'rgba(255,220,150,0.45)');
  halo.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, view.w, view.horizon + 4);
  ctx.beginPath();
  ctx.arc(sunX, sunY, view.h * 0.045, 0, Math.PI * 2);
  ctx.fillStyle = r.sun;
  ctx.fill();

  drawClouds(ctx, state, view, t);
  drawDistantIsles(ctx, state, view);

  // Sea
  const sea = ctx.createLinearGradient(0, view.horizon, 0, view.h);
  sea.addColorStop(0, r.sea[0]);
  sea.addColorStop(1, r.sea[1]);
  ctx.fillStyle = sea;
  ctx.beginPath();
  ctx.moveTo(0, view.horizon + Math.sin(view.roll) * -view.cx);
  ctx.lineTo(view.w, view.horizon + Math.sin(view.roll) * view.cx);
  ctx.lineTo(view.w, view.h);
  ctx.lineTo(0, view.h);
  ctx.closePath();
  ctx.fill();

  // Sun glitter path on the water
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#ffe9b0';
  for (let i = 0; i < 46; i++) {
    const dz = 120 + i * 95 + ((state.z * 0.9) % 95);
    const p = project(view, state, (r.sunX - 0.5) * 900 + Math.sin(i * 7.3) * 90, 0, state.z + dz);
    if (!p) continue;
    const wdt = Math.max(2, 90 * p.scale * 0.16);
    ctx.fillRect(p.x - wdt / 2, p.y, wdt, Math.max(1.5, p.scale * 1.6));
  }
  ctx.restore();

  drawSeaGrid(ctx, state, view);

  // Scenery far → near, then runway, then rings.
  const items = state.scenery
    .map((s) => ({ s, dz: s.z - state.z }))
    .filter((o) => o.dz > -300 && o.dz < 5200)
    .sort((a, b) => b.dz - a.dz);
  for (const { s } of items) drawScenery(ctx, state, view, s, t);

  drawRunway(ctx, state, view, t);
  drawRings(ctx, state, view, t);
  drawBirds(ctx, state, view, t);
}

function drawClouds(ctx, state, view, t) {
  const rand = mulberry32(1234);
  ctx.fillStyle = state.route.cloud;
  for (let i = 0; i < 26; i++) {
    const baseZ = rand() * 6000;
    const dz = ((baseZ - state.z * 0.92) % 6000 + 6000) % 6000 + 260;
    const wx = (rand() - 0.5) * 2600;
    const wy = 620 + rand() * 260;
    const p = project(view, state, wx, wy, state.z + dz);
    if (!p) continue;
    const s = clamp(120 * p.scale, 8, 165);
    ctx.save();
    ctx.globalAlpha = clamp(1.15 - dz / 6000, 0.25, 0.95);
    for (const [ox, oy, rr] of [[0, 0, 1], [-0.8, 0.18, 0.68], [0.85, 0.15, 0.74], [0.25, -0.3, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s + Math.sin(t * 0.1 + i) * 4, p.y + oy * s * 0.4, s * rr, s * rr * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawDistantIsles(ctx, state, view) {
  // Layered headlands on the horizon so the terrain reads at a glance.
  const layers = [
    { col: 'rgba(46,94,120,0.55)', amp: 46, off: 0 },
    { col: 'rgba(34,110,92,0.75)', amp: 70, off: 900 },
  ];
  for (const layer of layers) {
    ctx.beginPath();
    ctx.moveTo(0, view.horizon + 2);
    for (let x = 0; x <= view.w; x += 24) {
      const n = Math.sin((x + state.z * 0.12 + layer.off) * 0.006) * 0.6
        + Math.sin((x - state.z * 0.05 + layer.off) * 0.017) * 0.4;
      const y = view.horizon - Math.max(0, n) * layer.amp - 4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(view.w, view.horizon + 2);
    ctx.closePath();
    ctx.fillStyle = layer.col;
    ctx.fill();
  }
}

function drawSeaGrid(ctx, state, view) {
  ctx.save();
  ctx.strokeStyle = 'rgba(190,235,255,0.16)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i < 14; i++) {
    const dz = i * i * 26 + ((state.z % 180) / 180) * 52;
    const a = project(view, state, -1500, 0, state.z + dz);
    const b = project(view, state, 1500, 0, state.z + dz);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  for (const wx of [-900, -550, -260, 260, 550, 900]) {
    const a = project(view, state, wx, 0, state.z + 90);
    const b = project(view, state, wx, 0, state.z + 4200);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  ctx.restore();
}

function islandBase(ctx, state, view, s, lift = 0) {
  const c = project(view, state, s.x, lift, s.z);
  if (!c) return null;
  const rx = s.size * c.scale;
  const ry = rx * 0.20;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rx * 1.08, ry * 1.25, 0, 0, Math.PI * 2);
  ctx.fillStyle = state.route.sand;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(c.x, c.y - ry * 0.35, rx, ry * 1.5, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(c.x + rx, c.y);
  ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, c.y - ry * 2, 0, c.y + ry);
  g.addColorStop(0, state.route.land);
  g.addColorStop(1, state.route.landDark);
  ctx.fillStyle = g;
  ctx.fill();
  return { c, rx, ry };
}

function palm(ctx, x, y, s, lean) {
  ctx.strokeStyle = '#6b4a2b';
  ctx.lineWidth = Math.max(1.4, s * 0.09);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * s * 0.3, y - s * 0.6, x + lean * s * 0.55, y - s);
  ctx.stroke();
  ctx.strokeStyle = '#1e7d46';
  ctx.lineWidth = Math.max(1.2, s * 0.07);
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.08 + i * 0.17);
    ctx.beginPath();
    ctx.moveTo(x + lean * s * 0.55, y - s);
    ctx.quadraticCurveTo(
      x + lean * s * 0.55 + Math.cos(a) * s * 0.55,
      y - s - Math.sin(a) * s * 0.4,
      x + lean * s * 0.55 + Math.cos(a) * s * 0.85,
      y - s - Math.sin(a) * s * 0.12 + s * 0.18,
    );
    ctx.stroke();
  }
}

function houses(ctx, c, rx, ry, seed, count) {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const hx = c.x + (rand() - 0.5) * rx * 1.25;
    const hy = c.y - ry * (0.15 + rand() * 0.7);
    const hw = clamp(rx * (0.10 + rand() * 0.08), 3, 54);
    const hh = hw * 0.72;
    ctx.fillStyle = ['#fff4dd', '#ffe3c2', '#f7f7f2', '#ffd9d2'][i % 4];
    ctx.fillRect(hx - hw / 2, hy - hh, hw, hh);
    poly(ctx, [
      { x: hx - hw * 0.62, y: hy - hh },
      { x: hx, y: hy - hh - hw * 0.48 },
      { x: hx + hw * 0.62, y: hy - hh },
    ], ['#c94f38', '#a83e2c', '#d97b4f'][i % 3]);
    ctx.fillStyle = 'rgba(255,214,110,0.95)';
    ctx.fillRect(hx - hw * 0.14, hy - hh * 0.62, hw * 0.28, hh * 0.4);
  }
}

function drawScenery(ctx, state, view, s, t) {
  const r = state.route;
  if (s.kind === 'boat' || s.kind === 'reef') {
    const p = project(view, state, s.x, 0, s.z);
    if (!p) return;
    const u = clamp(s.size * p.scale * 0.16, 2, 90);
    if (s.kind === 'reef') {
      ctx.fillStyle = 'rgba(120,240,230,0.5)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, u * 2.4, u * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    // Fishing boat with a cream sail and a wake.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, u * 0.08);
    ctx.beginPath(); ctx.moveTo(p.x - u, p.y + u * 0.3); ctx.lineTo(p.x - u * 2.6, p.y + u * 0.75); ctx.stroke();
    poly(ctx, [
      { x: p.x - u, y: p.y }, { x: p.x + u, y: p.y },
      { x: p.x + u * 0.62, y: p.y + u * 0.42 }, { x: p.x - u * 0.62, y: p.y + u * 0.42 },
    ], '#8a4b2a');
    poly(ctx, [
      { x: p.x, y: p.y - u * 1.7 }, { x: p.x, y: p.y - u * 0.1 }, { x: p.x + u * 0.95, y: p.y - u * 0.1 },
    ], '#fff6e0');
    return;
  }

  if (s.kind === 'volcano') {
    const base = project(view, state, s.x, 0, s.z);
    if (!base) return;
    const wdt = s.size * base.scale;
    const hgt = wdt * 0.78;
    poly(ctx, [
      { x: base.x - wdt, y: base.y },
      { x: base.x - wdt * 0.16, y: base.y - hgt },
      { x: base.x + wdt * 0.16, y: base.y - hgt },
      { x: base.x + wdt, y: base.y },
    ], '#4a5d68');
    poly(ctx, [
      { x: base.x - wdt * 0.16, y: base.y - hgt },
      { x: base.x + wdt * 0.16, y: base.y - hgt },
      { x: base.x + wdt * 0.27, y: base.y - hgt * 0.80 },
      { x: base.x - wdt * 0.25, y: base.y - hgt * 0.81 },
    ], '#e8eef2');
    // Green skirts + a lava thread.
    poly(ctx, [
      { x: base.x - wdt, y: base.y },
      { x: base.x - wdt * 0.42, y: base.y - hgt * 0.42 },
      { x: base.x - wdt * 0.1, y: base.y },
    ], r.landDark);
    poly(ctx, [
      { x: base.x + wdt, y: base.y },
      { x: base.x + wdt * 0.45, y: base.y - hgt * 0.4 },
      { x: base.x + wdt * 0.12, y: base.y },
    ], r.land);
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = clamp(wdt * 0.02, 1.5, 7);
    ctx.beginPath();
    ctx.moveTo(base.x + wdt * 0.03, base.y - hgt * 0.97);
    ctx.quadraticCurveTo(base.x + wdt * 0.16, base.y - hgt * 0.6, base.x + wdt * 0.1, base.y - hgt * 0.3);
    ctx.stroke();
    // Smoke puffs drifting from the crater.
    ctx.fillStyle = 'rgba(245,248,250,0.85)';
    for (let i = 0; i < 5; i++) {
      const px = base.x + i * wdt * 0.11 + Math.sin(t * 0.5 + i * 1.7) * wdt * 0.02;
      const py = base.y - hgt - i * hgt * 0.09;
      ctx.beginPath();
      ctx.ellipse(px, py, wdt * (0.10 + i * 0.035), wdt * (0.05 + i * 0.02), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (s.kind === 'lighthouse') {
    const isle = islandBase(ctx, state, view, { ...s, size: 130 });
    if (!isle) return;
    const { c, rx } = isle;
    const th = clamp(rx * 1.15, 10, 260);
    const tw = th * 0.20;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f4f6f8' : '#d64541';
      const y0 = c.y - (th / 5) * i;
      const w0 = tw * (1 - i * 0.07);
      ctx.fillRect(c.x - w0 / 2, y0 - th / 5, w0, th / 5 + 1);
    }
    ctx.fillStyle = '#22303c';
    ctx.fillRect(c.x - tw * 0.42, c.y - th - tw * 0.5, tw * 0.84, tw * 0.55);
    const lampOn = Math.sin(t * 2.2) > -0.2;
    ctx.fillStyle = lampOn ? '#ffe66d' : '#c9a94e';
    ctx.beginPath();
    ctx.arc(c.x, c.y - th - tw * 0.22, tw * 0.30, 0, Math.PI * 2);
    ctx.fill();
    if (lampOn) {
      ctx.save();
      ctx.globalAlpha = 0.30;
      poly(ctx, [
        { x: c.x, y: c.y - th - tw * 0.22 },
        { x: c.x - th * 1.7, y: c.y - th - tw * 1.1 },
        { x: c.x - th * 1.7, y: c.y - th + tw * 0.7 },
      ], '#ffe66d');
      ctx.restore();
    }
    return;
  }

  const isle = islandBase(ctx, state, view, s);
  if (!isle) return;
  const { c, rx, ry } = isle;
  const rand = mulberry32(s.seed);
  if (s.kind === 'hill') {
    // Rice-terrace arcs stepping down the hill.
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y - ry * 0.2, rx * (0.92 - i * 0.16), ry * (1.25 - i * 0.2), 0, Math.PI * 1.05, Math.PI * 1.95);
      ctx.strokeStyle = i % 2 ? '#7ec850' : '#b8e986';
      ctx.lineWidth = clamp(ry * 0.16, 1.5, 12);
      ctx.stroke();
    }
  }
  if (s.kind === 'village' || s.kind === 'harbour') houses(ctx, c, rx, ry, s.seed, s.kind === 'harbour' ? 14 : 8);
  if (s.kind === 'harbour') {
    // Cranes and container stacks by the water.
    ctx.strokeStyle = '#e4572e';
    ctx.lineWidth = clamp(rx * 0.018, 1.6, 5);
    for (const ox of [-0.55, 0.3]) {
      const bx = c.x + rx * ox;
      ctx.beginPath();
      ctx.moveTo(bx, c.y);
      ctx.lineTo(bx, c.y - ry * 2.6);
      ctx.lineTo(bx + rx * 0.5, c.y - ry * 2.6);
      ctx.stroke();
    }
    const cols = ['#2a9d8f', '#e9c46a', '#e76f51', '#457b9d'];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = cols[i % 4];
      const cw = rx * 0.16;
      ctx.fillRect(c.x - rx * 0.7 + (i % 4) * cw * 1.05, c.y - ry * 0.28 - Math.floor(i / 4) * ry * 0.3, cw, ry * 0.28);
    }
  }
  const palms = s.kind === 'village' ? 5 : 8;
  for (let i = 0; i < palms; i++) {
    const px = c.x + (rand() - 0.5) * rx * 1.5;
    const py = c.y - ry * (0.05 + rand() * 0.55);
    palm(ctx, px, py, clamp(rx * (0.16 + rand() * 0.12), 4, 92), rand() < 0.5 ? -1 : 1);
  }
}

export function drawRunway(ctx, state, view, t) {
  const z0 = state.runwayZ - 60;
  const z1 = state.runwayZ + 900;
  const half = 46;
  const corners = [
    project(view, state, state.runwayX - half, 0, z0),
    project(view, state, state.runwayX + half, 0, z0),
    project(view, state, state.runwayX + half, 0, z1),
    project(view, state, state.runwayX - half, 0, z1),
  ];
  if (corners.some((p) => !p)) {
    // Still far away: show the airfield island + a beacon so it reads early.
    const p = project(view, state, state.runwayX, 0, state.runwayZ + 300);
    if (p && p.dz < 6000) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 340 * p.scale, 60 * p.scale, 0, 0, Math.PI * 2);
      ctx.fillStyle = state.route.land;
      ctx.fill();
      ctx.restore();
    }
    return;
  }
  // Airfield island apron under the strip.
  const apron = [
    project(view, state, state.runwayX - 255, 0, z0 - 160),
    project(view, state, state.runwayX + 255, 0, z0 - 160),
    project(view, state, state.runwayX + 340, 0, z1 + 420),
    project(view, state, state.runwayX - 340, 0, z1 + 420),
  ];
  if (apron.every(Boolean)) {
    poly(ctx, apron, state.route.sand);
    const inner = apron.map((p, i) => ({
      x: p.x + (corners[i % 4].x - p.x) * 0.12,
      y: p.y + (corners[i % 4].y - p.y) * 0.12,
    }));
    poly(ctx, inner, state.route.land);
  }
  poly(ctx, corners, '#39424e');
  // Threshold piano keys + centreline dashes + runway number.
  for (let i = 0; i < 6; i++) {
    const x = state.runwayX - half + 10 + i * ((half * 2 - 20) / 6);
    const a = project(view, state, x, 0, z0 + 26);
    const b = project(view, state, x + 7, 0, z0 + 26);
    const c2 = project(view, state, x + 7, 0, z0 + 150);
    const d = project(view, state, x, 0, z0 + 150);
    if (a && b && c2 && d) poly(ctx, [a, b, c2, d], '#f5f7fa');
  }
  for (let z = z0 + 220; z < z1 - 60; z += 130) {
    const a = project(view, state, state.runwayX - 3.4, 0, z);
    const b = project(view, state, state.runwayX + 3.4, 0, z);
    const c2 = project(view, state, state.runwayX + 3.4, 0, z + 62);
    const d = project(view, state, state.runwayX - 3.4, 0, z + 62);
    if (a && b && c2 && d) poly(ctx, [a, b, c2, d], '#ffffff');
  }
  // Edge lights, approach strobes and PAPI boxes — lit instruments for the strip.
  for (let z = z0; z <= z1; z += 110) {
    for (const side of [-1, 1]) {
      const p = project(view, state, state.runwayX + side * (half + 7), 4, z);
      if (!p) continue;
      const rr = clamp(4.6 * p.scale, 1.6, 13);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr * 3.2);
      glow.addColorStop(0, 'rgba(255,230,150,0.95)');
      glow.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(p.x, p.y, rr * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = 0; i < 5; i++) {
    const p = project(view, state, state.runwayX, 3, z0 - 90 - i * 120);
    if (!p) continue;
    const on = Math.floor(t * 2.4 - i) % 5 === 0;
    ctx.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(5 * p.scale, 1.6, 12), 0, Math.PI * 2);
    ctx.fill();
  }
  // Tower + hangar beside the strip.
  const tower = project(view, state, state.runwayX + 150, 0, state.runwayZ + 380);
  if (tower) {
    const u = clamp(46 * tower.scale, 3, 150);
    ctx.fillStyle = '#eef2f5';
    ctx.fillRect(tower.x - u * 0.16, tower.y - u * 1.5, u * 0.32, u * 1.5);
    ctx.fillStyle = '#1d3557';
    ctx.fillRect(tower.x - u * 0.34, tower.y - u * 1.86, u * 0.68, u * 0.38);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(tower.x - u * 0.28, tower.y - u * 1.78, u * 0.56, u * 0.2);
    ctx.fillStyle = '#c94f38';
    ctx.beginPath();
    ctx.ellipse(tower.x - u * 1.5, tower.y, u * 1.05, u * 0.52, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  }
}

function drawRings(ctx, state, view, t) {
  // Guide dots from the plane toward the next ring.
  const ring = nextRing(state);
  if (ring && state.phase === 'flying') {
    ctx.save();
    for (let i = 1; i <= 9; i++) {
      const f = i / 10;
      const p = project(view, state,
        state.x + (ring.x - state.x) * f,
        state.y + (ring.y - state.y) * f,
        state.z + (ring.z - state.z) * f);
      if (!p) continue;
      ctx.globalAlpha = 0.25 + f * 0.55;
      ctx.fillStyle = '#ffe66d';
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(3.2 * p.scale, 1.6, 7), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const sorted = [...state.rings]
    .filter((rg) => rg.z - state.z > -80 && rg.z - state.z < 3400)
    .sort((a, b) => b.z - a.z);
  for (const rg of sorted) {
    const p = project(view, state, rg.x, rg.y, rg.z);
    if (!p) continue;
    const rr = rg.radius * p.scale;
    const isNext = rg.state === 'next';
    const pulse = isNext ? 1 + Math.sin(t * 4.2) * 0.045 : 1;
    const col = rg.state === 'hit' ? '#51e07a'
      : rg.state === 'missed' ? 'rgba(190,200,210,0.55)'
        : isNext ? '#ffd60a' : 'rgba(140,230,255,0.85)';
    ctx.save();
    if (isNext) {
      ctx.shadowColor = '#ffd60a';
      ctx.shadowBlur = clamp(rr * 0.5, 8, 46);
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = clamp(rr * 0.14, 2.5, 30);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rr * pulse, rr * 0.94 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = clamp(rr * 0.045, 1.2, 9);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rr * 0.86 * pulse, rr * 0.81 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Chevrons around the hoop + its number, readable in a screenshot.
    ctx.fillStyle = col;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * (isNext ? 0.35 : 0);
      const cxp = p.x + Math.cos(a) * rr * 1.13;
      const cyp = p.y + Math.sin(a) * rr * 1.06;
      const s = clamp(rr * 0.13, 2, 22);
      poly(ctx, [
        { x: cxp, y: cyp - s }, { x: cxp + s * 0.8, y: cyp + s * 0.7 }, { x: cxp - s * 0.8, y: cyp + s * 0.7 },
      ], col);
    }
    if (rr > 26) {
      ctx.font = `900 ${clamp(rr * 0.52, 14, 72)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(10,30,50,0.55)';
      ctx.fillText(String(rg.index + 1), p.x + 2, p.y + 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(rg.index + 1), p.x, p.y);
    }
    ctx.restore();
  }
}

function drawBirds(ctx, state, view, t) {
  ctx.strokeStyle = 'rgba(20,40,60,0.75)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 7; i++) {
    const bx = view.w * (0.16 + i * 0.045) + Math.sin(t * 0.4 + i) * 26 + t * 6 % 60;
    const by = view.h * 0.20 + Math.sin(t * 1.3 + i * 1.9) * 12 + (i % 3) * 22;
    const flap = Math.sin(t * 7 + i * 2.1) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by - flap);
    ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
    ctx.quadraticCurveTo(bx + 4, by + 3, bx + 13, by - flap);
    ctx.stroke();
  }
}

// The saffron courier plane, chase view: big in frame, lights lit.
export function drawPlane(ctx, state, view, t, yOffset = 0) {
  const w = view.w;
  const h = view.h;
  const px = view.cx + state.bank * w * 0.03;
  const py = h * 0.665 + yOffset - state.pitch * h * 0.035 + Math.sin(t * 2.1) * 3;
  const u = Math.min(w, h) / 100; // unit

  // Shadow on the sea far below.
  const shadow = project(view, state, state.x, 0, state.z + 240);
  if (shadow) {
    ctx.save();
    ctx.globalAlpha = clamp(0.42 - state.y / 2200, 0.08, 0.4);
    ctx.fillStyle = '#06263f';
    ctx.beginPath();
    ctx.ellipse(shadow.x, Math.min(shadow.y, h * 0.97), u * 13, u * 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.bank * 0.42);

  // Main wing (behind fuselage), saffron with cream tips and teal stripes.
  const wing = (side) => {
    const g = ctx.createLinearGradient(0, 0, side * u * 27, 0);
    g.addColorStop(0, '#f59e0b');
    g.addColorStop(0.72, '#ffb703');
    g.addColorStop(1, '#fff3d6');
    poly(ctx, [
      { x: side * u * 2.2, y: -u * 1.2 },
      { x: side * u * 27, y: u * 3.4 },
      { x: side * u * 27.6, y: u * 6.4 },
      { x: side * u * 3.2, y: u * 5.6 },
    ], g);
    poly(ctx, [
      { x: side * u * 17, y: u * 1.7 },
      { x: side * u * 20.4, y: u * 2.5 },
      { x: side * u * 20.7, y: u * 5.6 },
      { x: side * u * 17.2, y: u * 4.9 },
    ], '#0e7c86');
    // Aileron hinge line.
    ctx.strokeStyle = 'rgba(120,60,0,0.45)';
    ctx.lineWidth = Math.max(1.4, u * 0.22);
    ctx.beginPath();
    ctx.moveTo(side * u * 8, u * 3.6);
    ctx.lineTo(side * u * 26.4, u * 5.6);
    ctx.stroke();
  };
  wing(-1);
  wing(1);

  // Tailplane + fin.
  poly(ctx, [
    { x: -u * 10.5, y: u * 10.6 }, { x: u * 10.5, y: u * 10.6 },
    { x: u * 9, y: u * 13.4 }, { x: -u * 9, y: u * 13.4 },
  ], '#ffb703');
  poly(ctx, [
    { x: -u * 1.1, y: u * 12.6 }, { x: u * 1.1, y: u * 12.6 },
    { x: u * 0.9, y: u * 3.2 }, { x: -u * 0.9, y: u * 3.2 },
  ], '#0e7c86');
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${u * 2.5}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('✉', 0, u * 8.6);

  // Fuselage: cream belly, saffron spine, teal cheatline.
  const body = ctx.createLinearGradient(-u * 4, 0, u * 4, 0);
  body.addColorStop(0, '#e8dcc4');
  body.addColorStop(0.5, '#fff8ea');
  body.addColorStop(1, '#d9c9a8');
  ctx.beginPath();
  ctx.ellipse(0, u * 3.4, u * 4.1, u * 10.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, u * 1.2, u * 2.5, u * 8.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffb703';
  ctx.fill();
  ctx.fillStyle = '#0e7c86';
  ctx.fillRect(-u * 4.05, u * 5.4, u * 8.1, u * 1.15);

  // Canopy glass with a sky reflection + pilot silhouette.
  const glass = ctx.createLinearGradient(0, -u * 6, 0, u * 2);
  glass.addColorStop(0, '#bfe9ff');
  glass.addColorStop(0.55, '#3d7ea6');
  glass.addColorStop(1, '#173f5c');
  ctx.beginPath();
  ctx.ellipse(0, -u * 2.6, u * 2.55, u * 4.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -u * 3.4, u * 1.25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(24,36,48,0.85)';
  ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.arc(0, -u * 3.75, u * 1.28, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(1.4, u * 0.3);
  ctx.beginPath();
  ctx.ellipse(-u * 0.8, -u * 3.4, u * 1.15, u * 2.7, 0.25, Math.PI * 1.05, Math.PI * 1.55);
  ctx.stroke();

  // Propeller disc ahead of the nose, blurred with two blade ghosts.
  ctx.save();
  ctx.globalAlpha = 0.30;
  ctx.beginPath();
  ctx.ellipse(0, -u * 8.6, u * 8.6, u * 2.15, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#dfeaf2';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(0, -u * 8.6);
  const bladeA = (t * 34) % (Math.PI * 2);
  ctx.strokeStyle = 'rgba(40,48,58,0.8)';
  ctx.lineWidth = Math.max(2.4, u * 0.85);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeA) * u * 8.2, Math.sin(bladeA) * u * 2.0);
  ctx.lineTo(-Math.cos(bladeA) * u * 8.2, -Math.sin(bladeA) * u * 2.0);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, -u * 8.6, u * 1.15, 0, Math.PI * 2);
  ctx.fillStyle = '#c94f38';
  ctx.fill();

  // Exhaust wisps / boost flames.
  if (state.boost) {
    for (const side of [-1, 1]) {
      const fl = u * (5 + Math.sin(t * 40 + side) * 1.6);
      const g = ctx.createLinearGradient(side * u * 3, u * 12, side * u * 3, u * 12 + fl);
      g.addColorStop(0, 'rgba(255,214,110,0.95)');
      g.addColorStop(1, 'rgba(255,110,40,0)');
      poly(ctx, [
        { x: side * u * 2.2, y: u * 12.4 },
        { x: side * u * 3.9, y: u * 12.4 },
        { x: side * u * 3.05, y: u * 12.4 + fl },
      ], g);
    }
  }

  // Landing gear.
  if (state.gearDown) {
    ctx.strokeStyle = '#39424e';
    ctx.lineWidth = Math.max(2, u * 0.55);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * u * 3.4, u * 7.5);
      ctx.lineTo(side * u * 5.4, u * 13.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(side * u * 5.6, u * 14.3, u * 1.35, u * 1.85, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#1c232c';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * u * 5.6, u * 14.3, u * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = '#cfd8e0';
      ctx.fill();
    }
  }

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = Math.sin(t * 5.2) > 0.55;
  const light = (x, y, col, on = true) => {
    if (!on) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, u * 3.4);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, u * 3.4, 0, Math.PI * 2); ctx.fill();
  };
  light(-u * 27.2, u * 4.8, 'rgba(255,70,70,0.95)');
  light(u * 27.2, u * 4.8, 'rgba(80,255,150,0.95)');
  light(0, u * 13.6, 'rgba(255,255,255,0.95)', blink);

  // Registration on the right wing.
  ctx.save();
  ctx.translate(u * 12.5, u * 4.6);
  ctx.rotate(0.055);
  ctx.font = `900 ${u * 2.6}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(90,45,0,0.8)';
  ctx.textAlign = 'center';
  ctx.fillText('SKY-7', 0, 0);
  ctx.restore();

  ctx.restore();
}
