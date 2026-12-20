// The caldera: a drowned volcano at first light.
//
// One analytic heightfield shapes everything — the flat lake in the middle,
// a pine-covered island cone rising out of it, and the broken crater rim
// ringing the whole basin. The same function flies the collision check, so
// what you see is exactly what you can hit. Distances are metres, x is
// east, z is north, y is up; the lake surface sits at y = 0.

export const LAKE_RADIUS = 2650;
export const WORLD_EDGE = 5600;

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Cheap deterministic ridge noise: layered sines, no tables, same every load.
function ridge(x, z) {
  return (
    Math.sin(x * 0.0016 + z * 0.0009) * 0.45 +
    Math.sin(x * 0.0041 - z * 0.0033 + 1.7) * 0.3 +
    Math.sin((x + z) * 0.0091 + 4.2) * 0.16 +
    Math.sin(x * 0.021 - z * 0.017) * 0.09
  );
}

export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  // Crater rim: rises from the shore, crests, then falls away outside.
  const rimRise = smoothstep(2750, 4050, r);
  const rimFall = 1 - smoothstep(4400, 5800, r) * 0.55;
  const broken = 0.72 + 0.28 * Math.sin(Math.atan2(z, x) * 3 + 0.8); // a low saddle in the south-east
  let h = rimRise * rimFall * broken * (640 + ridge(x, z) * 260);
  // The island cone, off-centre so the lake reads as a crescent from above.
  const di = Math.hypot(x + 620, z - 420);
  const island = Math.max(0, 1 - di / 1250);
  h = Math.max(h, island * island * (330 + ridge(x * 1.4, z * 1.4) * 70));
  // A shoulder of old lava on the north shore.
  const dl = Math.hypot(x - 1500, z - 2350);
  h = Math.max(h, Math.max(0, 1 - dl / 900) ** 2 * 210);
  // Under the lake the bed shelves gently down; the surface itself is y = 0.
  if (h < 6) h = Math.min(h, -14 + r * 0.002);
  return h;
}

export function isWater(x, z) {
  return terrainHeight(x, z) < 1;
}

// Dawn palette by height and steepness: wet shore, pine green, warm rock,
// pale ash near the crest. Returned as [r, g, b] so fog can blend it.
export function groundColour(x, z, h) {
  const slope = Math.abs(terrainHeight(x + 60, z) - h) + Math.abs(terrainHeight(x, z + 60) - h);
  let c;
  if (h < 2) c = [196, 168, 120];            // shingle beach
  else if (h < 90) c = [86, 122, 62];        // shore meadow
  else if (h < 300) c = [52, 96, 58];        // pine forest
  else if (h < 520) c = [96, 104, 66];       // scrub and old lava
  else if (h < 700) c = [128, 102, 84];      // bare crater rock
  else c = [172, 150, 138];                  // ash-pale crest
  if (slope > 55) c = [110, 88, 76];         // cliffs read as rock at any height
  const vary = 0.965 + 0.07 * (0.5 + 0.5 * Math.sin(x * 0.004 + z * 0.0031));
  return [c[0] * vary, c[1] * vary, c[2] * vary];
}

// Seeded scatter: the same pines, houses and steam vents on every load, so a
// screenshot and a second run show the same caldera.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function scatterPines(count = 520) {
  const rand = seeded(20261220);
  const pines = [];
  let guard = 0;
  while (pines.length < count && guard++ < count * 30) {
    const a = rand() * Math.PI * 2;
    const r = 500 + rand() * 4200;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = terrainHeight(x, z);
    if (h < 12 || h > 480) continue;
    pines.push({ x, z, y: h, size: 14 + rand() * 20, tone: rand() });
  }
  return pines;
}

// Two shore villages: white walls, rust-red roofs, lamps still lit at dawn.
export function scatterHouses() {
  const rand = seeded(77120);
  const houses = [];
  const villages = [
    { x: -1420, z: 980 },   // island shore
    { x: 2280, z: -1180 },  // south-east shore
    { x: -3050, z: -1900 }, // rim shelf hamlet
  ];
  for (const v of villages) {
    for (let i = 0; i < 26; i++) {
      const x = v.x + (rand() - 0.5) * 620;
      const z = v.z + (rand() - 0.5) * 620;
      const h = terrainHeight(x, z);
      if (h < 3 || h > 420) continue;
      houses.push({ x, z, y: h, w: 26 + rand() * 22, d: 20 + rand() * 16, tall: 12 + rand() * 10, turn: rand() * Math.PI });
    }
  }
  return houses;
}

// Steam vents on the island flank and the north lava shoulder. Flying through
// the plume gives a free thermal shove — and a wobble if you are slow.
export const STEAM_VENTS = [
  { x: -980, z: 760, strength: 26 },
  { x: -260, z: 60, strength: 20 },
  { x: 1560, z: 2280, strength: 30 },
  { x: 3050, z: 1450, strength: 18 },
].map((v) => ({ ...v, y: Math.max(4, terrainHeight(v.x, v.z)) }));

// The water landing lane: a buoyed rectangle on the calm south lake.
export const LANDING_LANE = { x: 900, z: -1750, heading: 0.5, length: 1500, width: 190 };

export function laneFrame(x, z) {
  const dx = x - LANDING_LANE.x;
  const dz = z - LANDING_LANE.z;
  const s = Math.sin(LANDING_LANE.heading);
  const c = Math.cos(LANDING_LANE.heading);
  return { along: dx * s + dz * c, across: dx * c - dz * s };
}
