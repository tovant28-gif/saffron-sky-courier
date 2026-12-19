// HUD, lit instrument panel, cockpit frame and the title / end overlays.
// Altitude, speed and heading stay big and readable at all times — they are
// the three numbers a pilot (and a screenshot) must never have to hunt for.

import { clamp, distanceToRunway, headingLabel, nextRing } from './engine.js';
import { CONTROLS, ROUTES, TUNING } from './config.js';

const FONT = 'system-ui, "Segoe UI", sans-serif';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(8,26,44,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,220,255,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function bigStat(ctx, x, y, label, value, unit, col = '#ffffff') {
  ctx.textAlign = 'left';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText(label, x, y);
  ctx.font = `900 42px ${FONT}`;
  ctx.fillStyle = col;
  ctx.fillText(value, x, y + 42);
  const vw = ctx.measureText(value).width;
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = '#cfe9ff';
  ctx.fillText(unit, x + vw + 7, y + 42);
}

export function drawHud(ctx, state, view, t) {
  const { w, h } = view;
  // Left: the three flight numbers.
  panel(ctx, 18, 16, 252, 196);
  bigStat(ctx, 36, 46, 'ALTITUDE', String(Math.round(state.y)), 'm');
  bigStat(ctx, 36, 112, 'SPEED', String(Math.round(state.speed)),
    'kt', state.speed < TUNING.stallSpeed + 6 ? '#ff8a7a' : '#ffffff');
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = '#9fd8ff';
  ctx.textAlign = 'left';
  ctx.fillText('HEADING', 36, 178);
  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = '#ffd60a';
  ctx.fillText(headingLabel(state), 132, 182);

  // Compass tape across the top centre.
  drawCompass(ctx, state, view);

  // Centre objective banner.
  const ring = nextRing(state);
  panel(ctx, w / 2 - 235, 58, 470, 64);
  ctx.textAlign = 'center';
  ctx.font = `900 25px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  const objective = ring
    ? `✉  RING ${ring.index + 1} OF ${state.rings.length}  ·  ${Math.max(0, Math.round(ring.z - state.z))} m`
    : `🛬  LAND ON THE RUNWAY  ·  ${Math.round(distanceToRunway(state))} m`;
  ctx.fillText(objective, w / 2, 92);
  ctx.font = `700 16px ${FONT}`;
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(ring
    ? `${state.ringsHit} rings threaded · combo ×${state.combo}`
    : state.gearDown ? 'Gear down ✓ — slow to under 86 kt, wings level' : 'Press G for landing gear!',
  w / 2, 114);

  // Right: score, time, fuel, hull.
  panel(ctx, w - 270, 16, 252, 196);
  ctx.textAlign = 'left';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText('SCORE', w - 252, 46);
  ctx.font = `900 42px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(state.score), w - 252, 88);
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = '#cfe9ff';
  const mm = String(Math.floor(state.time / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.time % 60)).padStart(2, '0');
  ctx.fillText(`⏱ ${mm}:${ss} · ${state.route.short || state.route.name}`, w - 252, 118);
  bar(ctx, w - 252, 132, 216, 18, state.fuel / 100, '#ffb703', `FUEL ${Math.round(state.fuel)}%`);
  bar(ctx, w - 252, 160, 216, 18, state.hull / 100, '#51e07a', `HULL ${Math.round(state.hull)}%`);
  ctx.font = `800 17px ${FONT}`;
  ctx.fillStyle = state.gearDown ? '#51e07a' : '#8fb6cc';
  ctx.fillText(state.gearDown ? '⚙ GEAR DOWN' : '⚙ gear up (G)', w - 252, 202);

  drawMinimap(ctx, state, view);

  // Transient message + stall warning.
  if (state.message && state.time < state.messageUntil && state.phase === 'flying') {
    ctx.font = `900 30px ${FONT}`;
    const tw = ctx.measureText(state.message).width + 56;
    panel(ctx, w / 2 - tw / 2, h * 0.185, tw, 52, 26);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe66d';
    ctx.fillText(state.message, w / 2, h * 0.185 + 36);
  }
  if (state.phase === 'flying' && state.speed < TUNING.stallSpeed && Math.sin(t * 9) > -0.3) {
    ctx.font = `900 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5147';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 5;
    ctx.strokeText('⚠ STALL — nose down, throttle up!', w / 2, h * 0.30);
    ctx.fillText('⚠ STALL — nose down, throttle up!', w / 2, h * 0.30);
  }
  if (state.phase === 'flying' && state.fuel < 18 && Math.sin(t * 6) > 0) {
    ctx.font = `900 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb703';
    ctx.fillText('⛽ LOW FUEL', w / 2, h * 0.345);
  }

  // Off-centre target arrow when the next ring is far to one side.
  if (ring && state.phase === 'flying') {
    const dx = ring.x - state.x;
    if (Math.abs(dx) > 190) {
      const ax = w / 2 + Math.sign(dx) * w * 0.30;
      const ay = h * 0.42;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(Math.sign(dx) > 0 ? 0 : Math.PI);
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath();
      ctx.moveTo(34, 0); ctx.lineTo(-16, -20); ctx.lineTo(-4, 0); ctx.lineTo(-16, 20);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function bar(ctx, x, y, w, h, frac, col, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  ctx.fillStyle = frac < 0.18 ? '#ff5147' : col;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(10, w * clamp(frac, 0, 1)), h, 8); ctx.fill();
  ctx.font = `800 14px ${FONT}`;
  ctx.fillStyle = '#10283e';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 10, y + h - 4.5);
}

function drawCompass(ctx, state, view) {
  const w = view.w;
  const cw = Math.min(560, w * 0.44);
  panel(ctx, w / 2 - cw / 2, 12, cw, 38, 12);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(w / 2 - cw / 2, 12, cw, 38, 12);
  ctx.clip();
  ctx.textAlign = 'center';
  const pxPerDeg = cw / 120;
  for (let d = -180; d <= 180; d += 15) {
    const rel = ((d - state.heading + 540) % 360) - 180;
    if (Math.abs(rel) > 62) continue;
    const x = w / 2 + rel * pxPerDeg;
    const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', '-45': 'NW', '-90': 'W', '-135': 'SW' }[d];
    ctx.fillStyle = card ? '#ffd60a' : '#9fd8ff';
    ctx.font = card ? `900 20px ${FONT}` : `700 14px ${FONT}`;
    ctx.fillText(card || String(((d % 360) + 360) % 360), x, 38);
    ctx.fillRect(x - 1, 42, 2, 6);
  }
  ctx.restore();
  ctx.fillStyle = '#ff5147';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, 12); ctx.lineTo(w / 2 + 8, 12); ctx.lineTo(w / 2, 24);
  ctx.closePath(); ctx.fill();
}

function drawMinimap(ctx, state, view) {
  const { w, h } = view;
  const mw = 92;
  const mh = Math.min(330, h * 0.42);
  const x = w - mw - 20;
  const y = h * 0.30;
  panel(ctx, x, y, mw, mh, 14);
  ctx.font = `800 13px ${FONT}`;
  ctx.fillStyle = '#9fd8ff';
  ctx.textAlign = 'center';
  ctx.fillText('ROUTE', x + mw / 2, y + 20);
  const total = state.runwayZ + 500;
  const plotY = (z) => y + mh - 26 - (clamp(z, 0, total) / total) * (mh - 62);
  const plotX = (wx) => x + mw / 2 + (wx / 560) * (mw / 2 - 12);
  // Course line
  ctx.strokeStyle = 'rgba(160,220,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(plotX(0), plotY(0));
  for (const rg of state.rings) ctx.lineTo(plotX(rg.x), plotY(rg.z));
  ctx.lineTo(plotX(state.runwayX), plotY(state.runwayZ));
  ctx.stroke();
  for (const rg of state.rings) {
    ctx.fillStyle = rg.state === 'hit' ? '#51e07a' : rg.state === 'missed' ? '#7d8b96' : rg.state === 'next' ? '#ffd60a' : '#8ce6ff';
    ctx.beginPath();
    ctx.arc(plotX(rg.x), plotY(rg.z), rg.state === 'next' ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Runway tick
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(plotX(state.runwayX) - 3, plotY(state.runwayZ) - 12, 6, 24);
  // Plane marker
  const px = plotX(state.x);
  const py = plotY(state.z);
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.moveTo(px, py - 10); ctx.lineTo(px + 8, py + 8); ctx.lineTo(px, py + 3); ctx.lineTo(px - 8, py + 8);
  ctx.closePath(); ctx.fill();
}

// One round gauge with a lit face, ticks and a needle.
export function gauge(ctx, x, y, r, frac, label, value, col = '#ffd60a') {
  const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  g.addColorStop(0, '#24384c');
  g.addColorStop(0.8, '#12222f');
  g.addColorStop(1, '#060d14');
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#c8a24a';
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i > 8 ? '#ff8a7a' : '#d9ecff';
    ctx.lineWidth = Math.max(1.2, r * 0.035);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(2.4, r * 0.075);
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.16, y - Math.sin(a) * r * 0.16);
  ctx.lineTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.13, 0, Math.PI * 2);
  ctx.fillStyle = '#e8eef2'; ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `800 ${Math.max(11, r * 0.30)}px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(value, x, y + r * 0.52);
  ctx.font = `700 ${Math.max(9, r * 0.22)}px ${FONT}`;
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText(label, x, y + r * 0.78);
}

// Bottom instrument strip (chase view) — instruments lit, always visible.
export function drawInstrumentStrip(ctx, state, view, t) {
  const { w, h } = view;
  const stripH = Math.min(132, h * 0.17);
  const y = h - stripH;
  const g = ctx.createLinearGradient(0, y, 0, h);
  g.addColorStop(0, 'rgba(16,30,44,0.88)');
  g.addColorStop(1, 'rgba(6,14,22,0.96)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, w, stripH);
  ctx.fillStyle = '#c8a24a';
  ctx.fillRect(0, y, w, 3);
  const cy = y + stripH / 2 + 4;
  const r = stripH * 0.40;
  const cx = w / 2;
  const gap = r * 2.45;
  gauge(ctx, cx - gap * 2, cy, r, state.speed / 150, 'SPEED kt', String(Math.round(state.speed)));
  gauge(ctx, cx - gap, cy, r, state.y / TUNING.ceiling, 'ALTITUDE m', String(Math.round(state.y)), '#8ce6ff');
  drawAttitude(ctx, cx, cy, r, state);
  gauge(ctx, cx + gap, cy, r, state.fuel / 100, 'FUEL %', String(Math.round(state.fuel)), '#ffb703');
  gauge(ctx, cx + gap * 2, cy, r, state.throttle, 'THROTTLE', `${Math.round(state.throttle * 100)}%`, '#51e07a');

  // Warning lamps row, left and right of the gauges.
  const lamp = (x, label, on, col) => {
    ctx.beginPath(); ctx.arc(x, cy - r * 0.35, 11, 0, Math.PI * 2);
    ctx.fillStyle = on ? col : 'rgba(255,255,255,0.14)';
    ctx.fill();
    if (on) {
      ctx.save();
      ctx.shadowColor = col; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(x, cy - r * 0.35, 11, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.font = `800 13px ${FONT}`;
    ctx.fillStyle = on ? '#ffffff' : '#7d97ab';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, cy + r * 0.28);
  };
  lamp(Math.max(64, cx - gap * 3.42), 'STALL', state.speed < TUNING.stallSpeed, '#ff5147');
  lamp(Math.max(64, cx - gap * 3.42) + 80, 'GEAR', state.gearDown, '#51e07a');
  lamp(Math.min(w - 144, cx + gap * 3.42), 'BOOST', state.boost, '#ffb703');
  lamp(Math.min(w - 64, cx + gap * 3.42 + 80), 'FUEL', state.fuel < 18 && Math.sin(t * 6) > 0, '#ff8a3c');
  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = '#8fb6cc';
  ctx.textAlign = 'left';
  ctx.fillText('C cockpit · G gear · Space boost · P pause', 22, h - 14);
  ctx.textAlign = 'right';
  ctx.fillText('mouse / arrows steer · W/S throttle', w - 22, h - 14);
}

function drawAttitude(ctx, x, y, r, state) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-state.bank * 0.5);
  const pitchOff = state.pitch * r * 0.55;
  ctx.fillStyle = '#3d8bc2';
  ctx.fillRect(-r * 1.4, -r * 1.4 + pitchOff, r * 2.8, r * 1.4);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-r * 1.4, pitchOff, r * 2.8, r * 1.4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.4, pitchOff - 1.5, r * 2.8, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#c8a24a';
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = Math.max(2.6, r * 0.09);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.62, y);
  ctx.stroke();
  ctx.font = `700 ${Math.max(9, r * 0.22)}px ${FONT}`;
  ctx.fillStyle = '#d9ecff';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r * 0.78);
}

// Cockpit view: pillars, glareshield, big lit panel, yoke, nose + prop.
export function drawCockpit(ctx, state, view, t) {
  const { w, h } = view;
  // Nose and propeller blur ahead.
  ctx.save();
  ctx.translate(w / 2, h * 0.60);
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.015, w * 0.15, h * 0.04, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e6f0f6';
  ctx.fill();
  ctx.restore();
  const nose = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.78);
  nose.addColorStop(0, '#ffb703');
  nose.addColorStop(1, '#c47b12');
  ctx.beginPath();
  ctx.moveTo(w * 0.452, h * 0.78);
  ctx.quadraticCurveTo(w * 0.468, h * 0.60, w * 0.5, h * 0.585);
  ctx.quadraticCurveTo(w * 0.532, h * 0.60, w * 0.548, h * 0.78);
  ctx.closePath();
  ctx.fillStyle = nose;
  ctx.fill();

  // Windscreen pillars and top frame.
  ctx.fillStyle = '#17242f';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.10, 0); ctx.lineTo(w * 0.20, h * 0.80); ctx.lineTo(0, h * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.90, 0); ctx.lineTo(w * 0.80, h * 0.80); ctx.lineTo(w, h * 0.86);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.045);
  ctx.fillStyle = '#0e7c86';
  ctx.fillRect(0, h * 0.045, w, 4);
  // Glass sheen.
  ctx.save();
  ctx.globalAlpha = 0.10;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(w * 0.24, h * 0.05); ctx.lineTo(w * 0.42, h * 0.05);
  ctx.lineTo(w * 0.30, h * 0.72); ctx.lineTo(w * 0.18, h * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Instrument panel.
  const py = h * 0.735;
  const g = ctx.createLinearGradient(0, py, 0, h);
  g.addColorStop(0, '#22384c');
  g.addColorStop(0.12, '#12222f');
  g.addColorStop(1, '#060d14');
  ctx.beginPath();
  ctx.moveTo(w * 0.06, h);
  ctx.lineTo(w * 0.10, py + h * 0.03);
  ctx.quadraticCurveTo(w * 0.5, py - h * 0.035, w * 0.90, py + h * 0.03);
  ctx.lineTo(w * 0.94, h);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#c8a24a';
  ctx.lineWidth = 3;
  ctx.stroke();

  const cy = py + h * 0.125;
  const r = Math.min(h * 0.085, w * 0.052);
  const gap = r * 2.5;
  const cx = w / 2;
  gauge(ctx, cx - gap * 2, cy, r, state.speed / 150, 'SPEED kt', String(Math.round(state.speed)));
  gauge(ctx, cx - gap, cy, r, state.y / TUNING.ceiling, 'ALTITUDE m', String(Math.round(state.y)), '#8ce6ff');
  drawAttitude(ctx, cx, cy, r, state);
  gauge(ctx, cx + gap, cy, r, ((state.heading + 360) % 360) / 360, 'HEADING', headingLabel(state).slice(0, 4), '#ffd60a');
  gauge(ctx, cx + gap * 2, cy, r, state.fuel / 100, 'FUEL %', String(Math.round(state.fuel)), '#ffb703');

  // Yoke that turns with the bank.
  ctx.save();
  ctx.translate(cx, h * 0.985);
  ctx.rotate(state.bank * 0.7);
  ctx.strokeStyle = '#0a141e';
  ctx.lineWidth = Math.max(9, h * 0.016);
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.055, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, h * 0.05);
  ctx.stroke();
  ctx.restore();
  ctx.font = `800 15px ${FONT}`;
  ctx.fillStyle = '#ffd60a';
  ctx.textAlign = 'center';
  ctx.fillText('✉ SAFFRON SKY COURIER · SKY-7', cx, py + h * 0.028);
}

export function drawTitle(ctx, state, view, t, best) {
  const { w, h } = view;
  ctx.fillStyle = 'rgba(6,20,38,0.34)';
  ctx.fillRect(0, 0, w, h);
  // Title block, top-left so the plane and ring stay visible.
  ctx.textAlign = 'left';
  ctx.font = `900 ${Math.min(76, w * 0.058)}px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(6,30,52,0.85)';
  ctx.lineWidth = 8;
  ctx.strokeText('SAFFRON SKY', 44, h * 0.20);
  ctx.fillText('SAFFRON SKY', 44, h * 0.20);
  ctx.fillStyle = '#ffd60a';
  ctx.strokeText('COURIER ✉', 44, h * 0.20 + Math.min(76, w * 0.058) * 1.02);
  ctx.fillText('COURIER ✉', 44, h * 0.20 + Math.min(76, w * 0.058) * 1.02);
  ctx.font = `700 ${Math.min(25, w * 0.019)}px ${FONT}`;
  ctx.fillStyle = '#eaf6ff';
  ctx.strokeStyle = 'rgba(6,30,52,0.7)';
  ctx.lineWidth = 5;
  const sub = 'Thread the mail rings over the islands — then land on the harbour runway.';
  ctx.strokeText(sub, 46, h * 0.20 + Math.min(76, w * 0.058) * 1.72);
  ctx.fillText(sub, 46, h * 0.20 + Math.min(76, w * 0.058) * 1.72);
  if (best > 0) {
    ctx.font = `800 20px ${FONT}`;
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`Best score ${best}`, 46, h * 0.20 + Math.min(76, w * 0.058) * 2.12);
  }

  // Route cards along the bottom, above the instrument strip.
  const cardW = Math.min(430, w * 0.30);
  const cardH = 158;
  const y = h - cardH - Math.min(132, h * 0.17) - 26;
  const totalW = cardW * 3 + 36;
  let x = (w - totalW) / 2;
  ROUTES.forEach((route, i) => {
    const selected = i === state.routeIndex;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 18);
    ctx.fillStyle = selected ? 'rgba(255,183,3,0.94)' : 'rgba(8,26,44,0.82)';
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffffff' : 'rgba(160,220,255,0.5)';
    ctx.lineWidth = selected ? 4 : 2;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = `900 26px ${FONT}`;
    ctx.fillStyle = selected ? '#3a2400' : '#ffffff';
    ctx.fillText(`${i + 1} · ${route.name}`, x + 22, y + 42);
    ctx.font = `700 18px ${FONT}`;
    ctx.fillStyle = selected ? '#6b4a00' : '#9fd8ff';
    ctx.fillText(route.place, x + 22, y + 70);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = selected ? '#4a3200' : '#d9ecff';
    wrapText(ctx, route.blurb, x + 22, y + 96, cardW - 44, 21);
    ctx.font = `800 16px ${FONT}`;
    ctx.fillText(`${route.rings} rings · fuel ${route.fuel}%`, x + 22, y + cardH - 16);
    x += cardW + 18;
  });

  // Start prompt, pulsing.
  ctx.textAlign = 'center';
  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = Math.sin(t * 3.4) > -0.4 ? '#ffffff' : '#ffd60a';
  ctx.strokeStyle = 'rgba(6,30,52,0.85)';
  ctx.lineWidth = 6;
  const prompt = '▶  CLICK or press ENTER to take off';
  ctx.strokeText(prompt, w / 2, y - 26);
  ctx.fillText(prompt, w / 2, y - 26);
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, x, yy);
      yy += lineH;
      line = word;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
}

export function drawEnd(ctx, state, view) {
  const { w, h } = view;
  const landed = state.phase === 'landed';
  ctx.fillStyle = landed ? 'rgba(6,40,30,0.45)' : 'rgba(46,12,10,0.5)';
  ctx.fillRect(0, 0, w, h);
  const bw = Math.min(720, w * 0.62);
  const bh = 430;
  const x = (w - bw) / 2;
  const y = h * 0.16;
  panel(ctx, x, y, bw, bh, 26);
  ctx.textAlign = 'center';
  ctx.font = `900 54px ${FONT}`;
  ctx.fillStyle = landed ? '#51e07a' : '#ff8a7a';
  ctx.fillText(landed ? '🛬 DELIVERED!' : '💦 DITCHED', w / 2, y + 78);
  ctx.font = `700 23px ${FONT}`;
  ctx.fillStyle = '#eaf6ff';
  wrapCenter(ctx, state.landingGrade, w / 2, y + 122, bw - 90, 30);
  const rows = [
    ['Rings threaded', `${state.ringsHit} / ${state.rings.length}`],
    ['Best combo', `×${state.bestCombo}`],
    ['Fuel left', `${Math.round(state.fuel)}%`],
    ['Flight time', `${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}`],
    ['FINAL SCORE', String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 196 + i * 42;
    ctx.font = i === rows.length - 1 ? `900 27px ${FONT}` : `700 22px ${FONT}`;
    ctx.fillStyle = '#9fd8ff';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 70, ry);
    ctx.fillStyle = i === rows.length - 1 ? '#ffd60a' : '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(value, x + bw - 70, ry);
  });
  ctx.textAlign = 'center';
  ctx.font = `900 25px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('ENTER fly again · 1/2/3 change route', w / 2, y + bh - 26);
}

function wrapCenter(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, cx, yy);
      yy += lineH;
      line = word;
    } else line = trial;
  }
  if (line) ctx.fillText(line, cx, yy);
}

export function drawPauseHelp(ctx, view, paused) {
  const { w, h } = view;
  ctx.fillStyle = 'rgba(6,20,38,0.62)';
  ctx.fillRect(0, 0, w, h);
  const bw = Math.min(640, w * 0.56);
  const bh = 120 + CONTROLS.length * 38;
  const x = (w - bw) / 2;
  const y = (h - bh) / 2;
  panel(ctx, x, y, bw, bh, 24);
  ctx.textAlign = 'center';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillStyle = '#ffd60a';
  ctx.fillText(paused ? '⏸ PAUSED' : '✈ HOW TO FLY', w / 2, y + 62);
  CONTROLS.forEach(([key, action], i) => {
    const ry = y + 116 + i * 38;
    ctx.font = `800 21px ${FONT}`;
    ctx.fillStyle = '#8ce6ff';
    ctx.textAlign = 'right';
    ctx.fillText(key, x + bw * 0.44, ry);
    ctx.font = `600 21px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(action, x + bw * 0.48, ry);
  });
}
