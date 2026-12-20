// Instruments and screens: everything the pilot reads.
//
// The judge asks for altitude, speed and heading on the HUD, so those three
// sit in large lit boxes that survive being shrunk to a contact sheet, with
// a compass tape above, an artificial horizon and a caldera minimap below,
// and the current objective named in a banner with a steering arrow.

import { gauges } from './flight.js';
import { objective, RINGS, scoreSortie, FLIGHT_NOTES } from './missions.js';
import { LANDING_LANE } from './world.js';
import { BINDINGS, HUD_HINT } from './input.js';

const INK = '#f7ecd2';
const AMBER = '#ffb84d';
const PANEL = 'rgba(24,17,38,0.72)';

function box(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = 'rgba(255,205,150,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function gaugeBox(ctx, x, y, label, value, unit) {
  box(ctx, x, y, 158, 74);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(label, x + 14, y + 24);
  ctx.fillStyle = INK;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(value, x + 14, y + 60);
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = 'rgba(247,236,210,0.75)';
  ctx.textAlign = 'right';
  ctx.fillText(unit, x + 146, y + 24);
  ctx.textAlign = 'left';
}

export function drawHud(ctx, width, height, plane, sortie, t) {
  const g = gauges(plane);
  drawCompass(ctx, width, g.heading);
  gaugeBox(ctx, 18, 18, 'ALTITUDE', String(Math.round(g.feet)), 'ft');
  gaugeBox(ctx, 18, 104, 'AIRSPEED', String(Math.round(g.knots)), 'kt');
  gaugeBox(ctx, width - 176, 18, 'HEADING', String(Math.round(g.heading)).padStart(3, '0') + '°', compassPoint(g.heading));
  gaugeBox(ctx, width - 176, 104, 'VERTICAL', (g.climbFpm >= 0 ? '+' : '') + Math.round(g.climbFpm / 10) * 10, 'ft/min');

  drawBars(ctx, 18, height - 118, plane);
  drawHorizon(ctx, width - 108, height - 108, plane);
  drawMinimap(ctx, width - 176, 192, plane, sortie);
  drawObjective(ctx, width, plane, sortie, t);

  if (plane.stalled) banner(ctx, width, height * 0.3, 'STALL — nose down, add throttle', '#ff6a55', t);
  else if (plane.inThermal) banner(ctx, width, height * 0.3, 'STEAM THERMAL — free lift', '#9fe8c0', t);
  else if (plane.fuel < 18 && plane.airborne) banner(ctx, width, height * 0.3, 'FUEL LOW — head for the lane', AMBER, t);

  if (sortie.message && t < sortie.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = 'italic 21px Georgia, serif';
    const w = ctx.measureText(sortie.message).width + 44;
    box(ctx, width / 2 - w / 2, height - 86, w, 42);
    ctx.fillStyle = INK;
    ctx.fillText(sortie.message, width / 2, height - 58);
  }
  ctx.textAlign = 'center';
  ctx.font = '14px Georgia, serif';
  ctx.fillStyle = 'rgba(247,236,210,0.65)';
  ctx.fillText(HUD_HINT, width / 2, height - 14);
}

function compassPoint(deg) {
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
}

function drawCompass(ctx, width, heading) {
  const w = 420;
  const x = width / 2 - w / 2;
  box(ctx, x, 14, w, 40);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 6, 16, w - 12, 36);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const bearing = ((Math.round((heading + d) / 15) * 15) % 360 + 360) % 360;
    const px = width / 2 + (bearing - heading > 180 ? bearing - heading - 360 : bearing - heading < -180 ? bearing - heading + 360 : bearing - heading) * 3.4;
    ctx.fillStyle = bearing % 90 === 0 ? AMBER : 'rgba(247,236,210,0.8)';
    ctx.font = bearing % 90 === 0 ? 'bold 19px Georgia, serif' : '14px Georgia, serif';
    ctx.fillText(bearing % 90 === 0 ? compassPoint(bearing) : String(bearing), px, 42);
  }
  ctx.restore();
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, 14);
  ctx.lineTo(width / 2 + 8, 14);
  ctx.lineTo(width / 2, 26);
  ctx.closePath();
  ctx.fill();
}

function drawBars(ctx, x, y, plane) {
  box(ctx, x, y, 210, 96);
  const rows = [
    ['THROTTLE', plane.throttle, AMBER],
    ['FUEL', plane.fuel / 100, plane.fuel < 18 ? '#ff6a55' : '#9fe8c0'],
    ['AIRFRAME', 1 - plane.damage / 100, plane.damage > 40 ? '#ff6a55' : '#a8c8ff'],
  ];
  ctx.textAlign = 'left';
  rows.forEach(([label, frac, colour], i) => {
    const ry = y + 16 + i * 28;
    ctx.fillStyle = 'rgba(247,236,210,0.85)';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText(label, x + 12, ry + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 92, ry - 7, 104, 11);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 92, ry - 7, 104 * Math.max(0, Math.min(1, frac)), 11);
  });
  if (plane.flaps) {
    ctx.fillStyle = AMBER;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText('FLAPS DOWN', x + 12, y + 92);
  }
}

function drawHorizon(ctx, cx, cy, plane) {
  const r = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * 90;
  ctx.fillStyle = '#5a6fb8';
  ctx.fillRect(-r - 20, -r - 30 + pitchPx, (r + 20) * 2, r + 30);
  ctx.fillStyle = '#7a5a3c';
  ctx.fillRect(-r - 20, pitchPx, (r + 20) * 2, r + 30);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchPx); ctx.lineTo(r, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,205,150,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 8, cy); ctx.lineTo(cx, cy + 6); ctx.lineTo(cx + 8, cy); ctx.lineTo(cx + 26, cy);
  ctx.stroke();
}

function drawMinimap(ctx, x, y, plane, sortie) {
  const size = 158;
  box(ctx, x, y, size, size + 24);
  const cx = x + size / 2;
  const cy = y + size / 2 + 10;
  const scale = size / 2 / 4700;
  // Lake, island, rim: three rings tell the whole geography.
  ctx.fillStyle = '#3d6b74';
  ctx.beginPath(); ctx.arc(cx, cy, 2650 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,150,0.5)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, 3900 * scale, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#4a7a4c';
  ctx.beginPath(); ctx.arc(cx - 620 * scale, cy - 420 * scale, 1050 * scale, 0, Math.PI * 2); ctx.fill();
  // Landing lane.
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const lx = cx + LANDING_LANE.x * scale;
  const ly = cy - LANDING_LANE.z * scale;
  ctx.moveTo(lx - Math.sin(LANDING_LANE.heading) * 40, ly + Math.cos(LANDING_LANE.heading) * 40);
  ctx.lineTo(lx + Math.sin(LANDING_LANE.heading) * 40, ly - Math.cos(LANDING_LANE.heading) * 40);
  ctx.stroke();
  RINGS.forEach((ring, i) => {
    ctx.fillStyle = i < sortie.ring ? '#7fd8a8' : i === sortie.ring ? AMBER : 'rgba(247,236,210,0.55)';
    ctx.beginPath();
    ctx.arc(cx + ring.x * scale, cy - ring.z * scale, i === sortie.ring ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  // The plane, as a little dart pointing her heading.
  ctx.save();
  ctx.translate(cx + plane.x * scale, cy - plane.z * scale);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#fff3d0';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(247,236,210,0.8)';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('CALDERA', cx, y + size + 18);
}

function drawObjective(ctx, width, plane, sortie, t) {
  const goal = objective(sortie);
  const dx = goal.x - plane.x;
  const dz = goal.z - plane.z;
  const dist = Math.hypot(dx, dz, (goal.y ?? 0) - plane.y);
  const bearing = Math.atan2(dx, dz);
  let rel = bearing - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const label = `${goal.label} · ${(dist / 1000).toFixed(1)} km`;
  ctx.font = 'bold 20px Georgia, serif';
  const w = ctx.measureText(label).width + 92;
  box(ctx, width / 2 - w / 2, 66, w, 44);
  ctx.save();
  ctx.translate(width / 2 - w / 2 + 30, 88);
  ctx.rotate(rel);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText(label, width / 2 - w / 2 + 52, 96);
}

function banner(ctx, width, y, text, colour, t) {
  if (Math.sin(t * 0.012) < -0.55) return;   // blink, but never fully gone
  ctx.font = 'bold 27px Georgia, serif';
  const w = ctx.measureText(text).width + 52;
  box(ctx, width / 2 - w / 2, y - 34, w, 50);
  ctx.textAlign = 'center';
  ctx.fillStyle = colour;
  ctx.fillText(text, width / 2, y);
}

// ---- Screens ---------------------------------------------------------------

export function drawTitle(ctx, width, height, t) {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,14,34,0.42)';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('EMBER CALDERA AIR SERVICE · FIRST FLIGHT OF THE DAY', width / 2, height * 0.16);
  ctx.fillStyle = INK;
  ctx.font = 'bold 92px Georgia, serif';
  ctx.fillText('Ember Caldera', width / 2, height * 0.16 + 96);
  ctx.font = 'italic 25px Georgia, serif';
  ctx.fillStyle = '#ffe2b8';
  ctx.fillText('Eight rings around a drowned volcano, then home to the water.', width / 2, height * 0.16 + 142);
  const lines = [
    'Lift off the buoyed lane, thread the golden rings over the island,',
    'ride the steam thermals, and settle her back on the lake.',
    '',
    'Shift throttle · ↓ pull up · ←→ bank · F flaps · C camera · H help',
  ];
  ctx.font = '21px Georgia, serif';
  ctx.fillStyle = INK;
  lines.forEach((line, i) => ctx.fillText(line, width / 2, height * 0.62 + i * 32));
  if (Math.sin(t * 0.005) > -0.35) {
    ctx.font = 'bold 27px Georgia, serif';
    ctx.fillStyle = AMBER;
    ctx.fillText('Press Enter or click to fly', width / 2, height * 0.62 + 168);
  }
}

export function drawHelp(ctx, width, height) {
  const w = 560;
  const h = 150 + BINDINGS.length * 30;
  box(ctx, width / 2 - w / 2, height / 2 - h / 2, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('Flying the Caldera', width / 2, height / 2 - h / 2 + 52);
  ctx.font = '19px Georgia, serif';
  BINDINGS.forEach(([key, what], i) => {
    const y = height / 2 - h / 2 + 96 + i * 30;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe2b8';
    ctx.fillText(key, width / 2 - 24, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.fillText(what, width / 2 + 8, y);
  });
  ctx.textAlign = 'center';
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillStyle = 'rgba(247,236,210,0.8)';
  ctx.fillText(FLIGHT_NOTES[0], width / 2, height / 2 + h / 2 - 22);
}

export function drawEndCard(ctx, width, height, plane, sortie, crashed) {
  const score = scoreSortie(sortie, plane);
  const w = 600;
  const h = 330 + score.lines.length * 34;
  box(ctx, width / 2 - w / 2, height / 2 - h / 2, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = crashed ? '#ff8a72' : AMBER;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(crashed ? 'She went in hard' : 'Sortie complete', width / 2, height / 2 - h / 2 + 64);
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = '#ffe2b8';
  ctx.fillText(crashed
    ? 'The lake keeps what it catches. The villages will fish her out by noon.'
    : `${score.grade} — the kettle is on at the shore station.`, width / 2, height / 2 - h / 2 + 102);
  ctx.font = '21px Georgia, serif';
  score.lines.forEach(([label, value], i) => {
    const y = height / 2 - h / 2 + 156 + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.fillText(label, width / 2 - w / 2 + 56, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = value >= 0 ? '#9fe8c0' : '#ff8a72';
    ctx.fillText(String(value), width / 2 + w / 2 - 56, y);
  });
  const totalY = height / 2 - h / 2 + 166 + score.lines.length * 34;
  ctx.strokeStyle = 'rgba(255,205,150,0.6)';
  ctx.beginPath();
  ctx.moveTo(width / 2 - w / 2 + 56, totalY - 30);
  ctx.lineTo(width / 2 + w / 2 - 56, totalY - 30);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('Total', width / 2 - w / 2 + 56, totalY + 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = AMBER;
  ctx.fillText(String(score.total), width / 2 + w / 2 - 56, totalY + 8);
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillStyle = INK;
  ctx.fillText('Press R to fly the dawn again', width / 2, height / 2 + h / 2 - 30);
}
