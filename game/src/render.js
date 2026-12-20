// Drawing the caldera at dawn.
//
// A small hand-rolled 3D projector over a low-poly heightfield: quads sorted
// back to front, dawn fog blended by distance, steam and pines and villages
// as billboards, rings as real circles in space. No engine, no assets —
// every pixel is drawn from the heightfield in world.js.

import { terrainHeight, groundColour, scatterPines, scatterHouses, STEAM_VENTS, LANDING_LANE, laneFrame } from './world.js';
import { RINGS } from './missions.js';

const PINES = scatterPines();
const HOUSES = scatterHouses();
const HORIZON = [247, 183, 140];   // peach where the sun is coming up
const FOG = [232, 176, 152];

export function makeCamera(plane, mode, t) {
  const sway = mode === 'title' ? Math.sin(t * 0.00016) * 0.35 : 0;
  const heading = plane.heading + sway;
  const pitch = plane.pitch * 0.55;
  const back = mode === 'cockpit' ? 2 : 46;
  const up = mode === 'cockpit' ? 4.5 : 15;
  const fwd = [Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch)];
  let right = [Math.cos(heading), 0, -Math.sin(heading)];
  let camUp = cross(fwd, right);
  // Roll the whole view a little with the bank, so a turn feels like a turn.
  const rollTilt = plane.roll * 0.55;
  const cr = Math.cos(rollTilt);
  const sr = Math.sin(rollTilt);
  const r2 = right.map((v, i) => v * cr + camUp[i] * sr);
  const u2 = camUp.map((v, i) => v * cr - right[i] * sr);
  right = r2; camUp = u2;
  return {
    x: plane.x - fwd[0] * back,
    y: plane.y - fwd[1] * back + up,
    z: plane.z - fwd[2] * back,
    fwd, right, up: camUp, heading,
  };
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function projector(cam, width, height) {
  const focal = height * 0.92;
  return (x, y, z) => {
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    const cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
    if (cz < 4) return null;
    const cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    return {
      x: width / 2 + (cx / cz) * focal,
      y: height / 2 - (cy / cz) * focal,
      depth: cz,
      scale: focal / cz,
    };
  };
}

function fogged(colour, depth) {
  const t = Math.min(1, Math.max(0, (depth - 900) / 6500));
  const m = t * t * 0.82;
  return `rgb(${Math.round(colour[0] + (FOG[0] - colour[0]) * m)},${Math.round(colour[1] + (FOG[1] - colour[1]) * m)},${Math.round(colour[2] + (FOG[2] - colour[2]) * m)})`;
}

export function drawSky(ctx, width, height, cam, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#2b2a5e');
  grad.addColorStop(0.34, '#6a4a7d');
  grad.addColorStop(0.55, '#c96f6a');
  grad.addColorStop(0.72, '#f7b78c');
  grad.addColorStop(1, '#f9cf9e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Last stars up top, fading as the light comes.
  ctx.fillStyle = 'rgba(255,244,220,0.75)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173) % width);
    const sy = ((i * 97) % Math.floor(height * 0.3));
    ctx.globalAlpha = 0.25 + 0.5 * ((i * 37) % 10) / 10;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // The sun, low in the east: it slides across the sky as you turn.
  const sunBearing = Math.PI / 2; // east
  let rel = sunBearing - cam.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.15) {
    const sx = width / 2 + Math.tan(rel) * height * 0.92;
    const sy = height * 0.56;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, height * 0.55);
    glow.addColorStop(0, 'rgba(255,236,190,0.95)');
    glow.addColorStop(0.18, 'rgba(255,196,130,0.55)');
    glow.addColorStop(1, 'rgba(255,170,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff3d0';
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slow dawn cloud bands.
  ctx.fillStyle = 'rgba(255,205,180,0.17)';
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 331 + t * 0.004 * (1 + i % 3)) % (width + 420)) - 210;
    const cy = height * (0.1 + (i % 4) * 0.09);
    ellipse(ctx, cx, cy, 150 + (i % 3) * 70, 13 + (i % 3) * 5);
    ellipse(ctx, cx + 90, cy + 9, 100, 10);
  }
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The heightfield itself. One grid, quads painted far to near; lake quads
// get a dawn-glint colour instead of ground.
export function drawTerrain(ctx, project, width, height, t) {
  const step = 210;
  const edge = 5700;
  const quads = [];
  for (let gx = -edge; gx < edge; gx += step) {
    for (let gz = -edge; gz < edge; gz += step) {
      const cx = gx + step / 2;
      const cz = gz + step / 2;
      const centre = project(cx, Math.max(0, terrainHeight(cx, cz)), cz);
      if (!centre) continue;
      if (centre.x < -width * 0.7 || centre.x > width * 1.7 || centre.y < -height || centre.y > height * 1.8) continue;
      quads.push({ gx, gz, depth: centre.depth });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const corners = [
      [q.gx, q.gz], [q.gx + step, q.gz], [q.gx + step, q.gz + step], [q.gx, q.gz + step],
    ];
    const pts = [];
    let ok = true;
    for (const [x, z] of corners) {
      const h = terrainHeight(x, z);
      const p = project(x, Math.max(0, h), z);
      if (!p) { ok = false; break; }
      pts.push(p);
    }
    if (!ok) continue;
    const cx = q.gx + step / 2;
    const cz = q.gz + step / 2;
    const ch = terrainHeight(cx, cz);
    let colour;
    if (ch < 1) {
      // Lake: deep teal in shadow, a copper path where the sun touches it.
      const glint = Math.max(0, 1 - Math.abs(cx - cz * 0.35) / 2400) * (0.82 + 0.18 * Math.sin(t * 0.0016 + (cx + cz) * 0.0016));
      colour = [36 + glint * 104, 88 + glint * 56, 110 + glint * 18];
    } else {
      colour = groundColour(cx, cz, ch);
    }
    ctx.fillStyle = fogged(colour, q.depth);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  }
}

// Everything that stands on the ground, depth-sorted together so a pine in
// front of a house hides it and a ring behind the rim waits its turn.
export function drawWorldObjects(ctx, project, plane, sortie, t) {
  const items = [];
  for (const pine of PINES) {
    const p = project(pine.x, pine.y, pine.z);
    if (p && p.depth < 5200) items.push({ depth: p.depth, draw: () => drawPine(ctx, p, pine) });
  }
  for (const house of HOUSES) {
    const p = project(house.x, house.y, house.z);
    if (p && p.depth < 5200) items.push({ depth: p.depth, draw: () => drawHouse(ctx, p, house) });
  }
  for (const vent of STEAM_VENTS) {
    const p = project(vent.x, vent.y, vent.z);
    if (p) items.push({ depth: p.depth, draw: () => drawSteam(ctx, project, vent, t) });
  }
  RINGS.forEach((ring, i) => {
    const p = project(ring.x, ring.y, ring.z);
    if (p) items.push({ depth: p.depth, draw: () => drawRing(ctx, project, ring, i, sortie, t) });
  });
  // Lane buoys, blinking amber down both edges of the water strip.
  for (let i = 0; i <= 10; i++) {
    for (const side of [-1, 1]) {
      const along = -LANDING_LANE.length / 2 + (i / 10) * LANDING_LANE.length;
      const s = Math.sin(LANDING_LANE.heading);
      const c = Math.cos(LANDING_LANE.heading);
      const x = LANDING_LANE.x + along * s + side * (LANDING_LANE.width / 2) * c;
      const z = LANDING_LANE.z + along * c - side * (LANDING_LANE.width / 2) * s;
      const p = project(x, 0, z);
      if (p) items.push({ depth: p.depth, draw: () => drawBuoy(ctx, p, t, i, side) });
    }
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();

  // The plane's shadow, so height over the water can be judged at a glance.
  const groundY = Math.max(0, terrainHeight(plane.x, plane.z));
  const shadow = project(plane.x + 14, groundY + 1, plane.z + 10);
  if (shadow && plane.y - groundY < 700) {
    const fade = 0.4 * (1 - (plane.y - groundY) / 700);
    ctx.fillStyle = `rgba(20,16,40,${fade.toFixed(3)})`;
    ellipse(ctx, shadow.x, shadow.y, 9 * shadow.scale * 0.55, 3.2 * shadow.scale * 0.55);
  }
}

function drawPine(ctx, p, pine) {
  const h = pine.size * p.scale;
  if (h < 2) return;
  const w = h * 0.34;
  ctx.fillStyle = pine.tone > 0.5 ? '#274d33' : '#1f4229';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - h);
  ctx.lineTo(p.x - w, p.y);
  ctx.lineTo(p.x + w, p.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,190,140,0.20)';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - h);
  ctx.lineTo(p.x + w * 0.25, p.y);
  ctx.lineTo(p.x + w, p.y);
  ctx.closePath();
  ctx.fill();
}

function drawHouse(ctx, p, house) {
  const w = house.w * p.scale;
  const h = house.tall * p.scale;
  if (w < 2) return;
  ctx.fillStyle = '#e8dcc4';
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = '#9c4a34';
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h);
  ctx.lineTo(p.x, p.y - h - w * 0.34);
  ctx.lineTo(p.x + w * 0.62, p.y - h);
  ctx.closePath();
  ctx.fill();
  if (w > 9) {
    ctx.fillStyle = '#ffd98a';   // a lamp still burning
    ctx.fillRect(p.x - w * 0.18, p.y - h * 0.62, Math.max(2, w * 0.16), Math.max(2, h * 0.3));
  }
}

function drawSteam(ctx, project, vent, t) {
  for (let i = 0; i < 7; i++) {
    const rise = ((t * 0.045 + i * 95) % 620);
    const drift = Math.sin(t * 0.0007 + i * 1.7) * 26 + rise * 0.22;
    const p = project(vent.x + drift, vent.y + 16 + rise, vent.z + drift * 0.4);
    if (!p) continue;
    const r = (26 + rise * 0.16) * p.scale;
    const alpha = 0.22 * (1 - rise / 620);
    ctx.fillStyle = `rgba(255,238,226,${alpha.toFixed(3)})`;
    ellipse(ctx, p.x, p.y, r, r * 0.62);
  }
}

function drawBuoy(ctx, p, t, i, side) {
  const s = Math.max(2, 3.4 * p.scale);
  const lit = Math.sin(t * 0.006 + i * 0.9 + side) > 0.2;
  ctx.fillStyle = lit ? '#ffb84d' : '#b96a2e';
  ctx.beginPath();
  ctx.arc(p.x, p.y - s * 0.5, s * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ellipse(ctx, p.x, p.y, s * 1.15, s * 0.3);
}

// A ring is a circle standing in space, turned to face the leg that leads
// to it. The next ring burns gold; the rest wait pale; flown rings fade.
function drawRing(ctx, project, ring, index, sortie, t) {
  const prev = index === 0 ? { x: 900, z: -2650 } : RINGS[index - 1];
  const dx = ring.x - prev.x;
  const dz = ring.z - prev.z;
  const len = Math.hypot(dx, dz) || 1;
  const sideX = dz / len;
  const sideZ = -dx / len;
  const pulse = index === sortie.ring ? 1 + Math.sin(t * 0.006) * 0.045 : 1;
  const pts = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const px = ring.x + Math.cos(a) * ring.r * pulse * sideX;
    const pz = ring.z + Math.cos(a) * ring.r * pulse * sideZ;
    const py = ring.y + Math.sin(a) * ring.r * pulse;
    const p = project(px, py, pz);
    if (!p) return;
    pts.push(p);
  }
  const state = index < sortie.ring ? 'done' : index === sortie.ring ? 'next' : 'waiting';
  const centre = project(ring.x, ring.y, ring.z);
  if (state === 'next' && centre) {
    const glow = ctx.createRadialGradient(centre.x, centre.y, 4, centre.x, centre.y, ring.r * centre.scale * 1.5);
    glow.addColorStop(0, 'rgba(255,196,84,0.30)');
    glow.addColorStop(1, 'rgba(255,196,84,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(centre.x - ring.r * centre.scale * 1.5, centre.y - ring.r * centre.scale * 1.5,
      ring.r * centre.scale * 3, ring.r * centre.scale * 3);
  }
  ctx.lineWidth = Math.max(2, (state === 'next' ? 7.5 : 4.5) * (centre ? centre.scale : 1));
  ctx.strokeStyle = state === 'done' ? 'rgba(150,220,190,0.35)'
    : state === 'next' ? '#ffc454' : 'rgba(255,230,200,0.55)';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.4);
  ctx.strokeStyle = state === 'next' ? '#fff0c8' : 'rgba(255,255,255,0.5)';
  ctx.stroke();
  if (centre && centre.depth < 3400) {
    ctx.fillStyle = state === 'next' ? '#ffe9b0' : 'rgba(255,240,220,0.75)';
    ctx.font = `bold ${Math.max(13, 30 * centre.scale)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(index + 1), centre.x, centre.y - ring.r * centre.scale - 8);
  }
}

// The seaplane herself, seen from behind and above: cream fuselage, rust
// cheatline, high wing, twin floats, prop a translucent disc. She banks
// with the roll and dips with the pitch so the attitude reads at a glance.
export function drawSeaplane(ctx, width, height, plane, t) {
  const cx = width / 2;
  const cy = height * 0.62 - plane.pitch * 46;
  const s = Math.min(width, height) / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.92);
  ctx.scale(s, s);

  // Propeller disc, ahead of the nose.
  ctx.fillStyle = 'rgba(40,32,48,0.20)';
  ellipse(ctx, 0, -34, 62, 15);
  ctx.strokeStyle = 'rgba(255,240,215,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -34, 62, 15, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Tailplane and fin.
  ctx.fillStyle = '#c65a36';
  poly(ctx, [[-72, 58], [72, 58], [58, 74], [-58, 74]]);
  ctx.fillStyle = '#a8482a';
  poly(ctx, [[-6, 62], [6, 62], [4, 18], [-4, 18]]);
  ctx.fillStyle = '#f3e3c2';
  poly(ctx, [[-4, 30], [4, 30], [4, 44], [-4, 44]]);

  // Main wing, slight dihedral, rust tips.
  ctx.fillStyle = '#e9d9b8';
  poly(ctx, [[-238, -6], [-30, -26], [30, -26], [238, -6], [228, 12], [30, -4], [-30, -4], [-228, 12]]);
  ctx.fillStyle = '#c65a36';
  poly(ctx, [[-238, -6], [-196, -11], [-192, 8], [-228, 12]]);
  poly(ctx, [[238, -6], [196, -11], [192, 8], [228, 12]]);
  ctx.fillStyle = 'rgba(120,84,52,0.55)';
  for (const x of [-170, -120, -70, 70, 120, 170]) ctx.fillRect(x, -18 + Math.abs(x) * 0.045, 3, 22);

  // Fuselage, tapering to the tail.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#d9c49c');
  body.addColorStop(0.45, '#f7ecd2');
  body.addColorStop(1, '#cbb086');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-30, -38);
  ctx.quadraticCurveTo(-36, 18, -13, 66);
  ctx.lineTo(13, 66);
  ctx.quadraticCurveTo(36, 18, 30, -38);
  ctx.quadraticCurveTo(0, -52, -30, -38);
  ctx.fill();
  ctx.fillStyle = '#c65a36';
  ctx.fillRect(-31, 8, 62, 9);

  // Canopy glass with dawn on it.
  const glass = ctx.createLinearGradient(0, -44, 0, -6);
  glass.addColorStop(0, '#ffe2ae');
  glass.addColorStop(0.5, '#7d86b8');
  glass.addColorStop(1, '#3c4470');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -24, 21, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ellipse(ctx, -7, -31, 7, 4);

  // Floats and their struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#6b5638';
    ctx.lineWidth = 5;
    line(ctx, side * 22, 26, side * 62, 74);
    line(ctx, side * 14, 2, side * 58, 70);
    ctx.fillStyle = '#b5502f';
    ctx.beginPath();
    ctx.ellipse(side * 64, 84, 15, 34, side * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e9d9b8';
    ctx.beginPath();
    ctx.ellipse(side * 64, 74, 10, 22, side * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  // Navigation lights, blinking against the dawn.
  const blink = Math.sin(t * 0.008) > 0.55;
  ctx.fillStyle = '#ff5a4d';
  ctx.beginPath(); ctx.arc(-236, 2, blink ? 6 : 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#52e08a';
  ctx.beginPath(); ctx.arc(236, 2, blink ? 6 : 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? '#fff6da' : '#cbb98f';
  ctx.beginPath(); ctx.arc(0, 70, 4, 0, Math.PI * 2); ctx.fill();

  // Spray when the floats are planing on the lake.
  if (!plane.airborne && plane.speed > 9) {
    ctx.fillStyle = 'rgba(255,246,230,0.75)';
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? -1 : 1;
      const px = side * (58 + ((i * 37 + t * 0.12) % 46));
      const py = 96 + ((i * 23 + t * 0.09) % 30);
      ctx.fillRect(px, py, 3, 3);
    }
  }
  ctx.restore();
}

function poly(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// Cockpit view: a lit panel under the windscreen, needles alive.
export function drawCockpit(ctx, width, height, plane, gauges) {
  const panelY = height * 0.74;
  ctx.fillStyle = '#241c2e';
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, panelY + 30);
  ctx.quadraticCurveTo(width / 2, panelY - 46, width, panelY + 30);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a6a44';
  ctx.lineWidth = 3;
  ctx.stroke();
  const dials = [
    ['KNOTS', gauges.knots, 180], ['FEET', gauges.feet % 10000, 10000],
    ['CLIMB', gauges.climbFpm, 2000], ['FUEL', plane.fuel, 100],
  ];
  dials.forEach(([label, value, max], i) => {
    const x = width * (0.3 + i * 0.135);
    const y = height * 0.885;
    const r = height * 0.062;
    ctx.fillStyle = '#171221';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9b878';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    const a = Math.PI * 0.75 + Math.max(0, Math.min(1, value / max)) * Math.PI * 1.5;
    ctx.strokeStyle = '#ffb84d';
    ctx.lineWidth = 3.5;
    line(ctx, x, y, x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.fillStyle = '#f3e5cf';
    ctx.font = `bold ${Math.round(height * 0.02)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + r * 0.62);
  });
  ctx.fillStyle = 'rgba(255,205,150,0.9)';
  ctx.font = `${Math.round(height * 0.022)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBER CALDERA AIR SERVICE', width / 2, height * 0.775);
}
