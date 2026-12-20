// The dawn sortie: a ring run around the caldera, then home to the water.
//
// Eight rings thread the basin — over the island cone, through the steam,
// along the rim saddle — each with a par time, and the sortie ends when the
// floats settle inside the buoyed lane. Score rewards rings, a gentle
// touchdown, fuel still in the tank and a quick circuit; damage and a
// beaching take their cut.

import { LANDING_LANE, laneFrame } from './world.js';

export const RINGS = [
  { x: 1250, y: 210, z: -900, r: 95, name: 'South shore climb' },
  { x: 350, y: 430, z: 150, r: 85, name: 'Island shoulder' },
  { x: -980, y: 560, z: 780, r: 80, name: 'Through the steam' },
  { x: -2150, y: 640, z: 1550, r: 90, name: 'West rim gate' },
  { x: -1250, y: 780, z: 2750, r: 85, name: 'North crest' },
  { x: 900, y: 720, z: 2850, r: 90, name: 'Lava shoulder' },
  { x: 2650, y: 520, z: 900, r: 85, name: 'East saddle' },
  { x: 2150, y: 300, z: -850, r: 95, name: 'Homeward gate' },
];

export function newSortie() {
  return {
    ring: 0,            // next ring to fly through
    ringsHit: 0,
    startedAt: null,
    finishedAt: null,
    touchdown: null,     // 'greased-it' | 'splashdown' | 'beached'
    message: 'Throttle up (Shift) and lift off the lane — first ring ahead.',
    messageUntil: 0,
  };
}

export function objective(sortie) {
  if (sortie.ring < RINGS.length) {
    const r = RINGS[sortie.ring];
    return { ...r, label: `Ring ${sortie.ring + 1}/${RINGS.length} — ${r.name}` };
  }
  return {
    x: LANDING_LANE.x, y: 40, z: LANDING_LANE.z,
    label: 'Bring her home: settle inside the buoyed lane',
  };
}

// Returns an event string when something worth announcing happens.
export function checkProgress(sortie, plane, now) {
  if (sortie.startedAt === null && plane.airborne) sortie.startedAt = now;
  if (sortie.ring < RINGS.length) {
    const r = RINGS[sortie.ring];
    const d = Math.hypot(plane.x - r.x, plane.y - r.y, plane.z - r.z);
    if (d < r.r) {
      sortie.ring += 1;
      sortie.ringsHit += 1;
      return sortie.ring < RINGS.length ? `ring-${sortie.ringsHit}` : 'rings-done';
    }
  }
  return null;
}

export function landingVerdict(sortie, plane, kind, now) {
  const frame = laneFrame(plane.x, plane.z);
  const inLane = Math.abs(frame.along) < LANDING_LANE.length / 2 && Math.abs(frame.across) < LANDING_LANE.width / 2;
  sortie.touchdown = kind;
  if (sortie.ring >= RINGS.length && inLane && kind !== 'beached') {
    sortie.finishedAt = now;
    return 'sortie-complete';
  }
  if (kind === 'beached') return 'beached';
  return inLane ? 'down-in-lane' : 'down-outside';
}

export function scoreSortie(sortie, plane) {
  const lines = [];
  lines.push(['Rings flown', sortie.ringsHit * 250]);
  if (sortie.touchdown === 'greased-it') lines.push(['Feather touchdown', 600]);
  else if (sortie.touchdown === 'splashdown') lines.push(['Firm splashdown', 320]);
  else if (sortie.touchdown === 'beached') lines.push(['Beached, floats bent', -250]);
  lines.push(['Fuel in reserve', Math.round(plane.fuel) * 4]);
  if (sortie.startedAt !== null && sortie.finishedAt !== null) {
    const seconds = (sortie.finishedAt - sortie.startedAt) / 1000;
    lines.push([`Circuit in ${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`,
      Math.max(0, Math.round(1400 - seconds * 2.2))]);
  }
  if (plane.damage > 0) lines.push(['Repairs', -Math.round(plane.damage) * 6]);
  const total = lines.reduce((sum, [, v]) => sum + v, 0);
  const grade = total >= 3600 ? 'Caldera ace' : total >= 2800 ? 'Dawn patrol'
    : total >= 1900 ? 'Steady hand' : total >= 900 ? 'Wet floats' : 'Lucky to be dry';
  return { lines, total, grade };
}

export const FLIGHT_NOTES = [
  'The steam vents are free lift — ride one when the rim looks tall.',
  'Flaps (F) lower the stall; use them for the last ring and the lane.',
  'Bank to turn. The rudder only tidies up; it will not save a steep bank.',
  'A greased touchdown is under 300 ft/min of sink, wings level.',
];
