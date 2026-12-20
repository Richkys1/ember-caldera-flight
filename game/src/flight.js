// How the little seaplane flies.
//
// A deliberately hands-on model: throttle makes speed, speed makes lift,
// bank makes the turn, and pulling too hard at low speed stalls the wing.
// Fuel burns, the floats drag in the water, steam vents shove you upward,
// and the ground is unforgiving in proportion to how fast you meet it.

import { terrainHeight, STEAM_VENTS } from './world.js';

export const STALL_SPEED = 26;      // m/s, about 50 knots
export const MAX_SPEED = 92;

export function newPlane() {
  return {
    x: 900, y: 6, z: -2650,         // floating at the south end of the lane
    heading: 0.5, pitch: 0, roll: 0,
    speed: 0, vy: 0, throttle: 0,
    fuel: 100, damage: 0, flaps: false,
    airborne: false, stalled: false, inThermal: false,
    splash: 0,
  };
}

// controls: { pitch: -1..1, roll: -1..1, rudder: -1..1, throttleDelta }
export function stepFlight(p, controls, dt) {
  const events = [];
  p.throttle = clamp(p.throttle + controls.throttleDelta * dt, 0, 1);
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - dt * (0.12 + p.throttle * 0.55));
  const engine = p.fuel > 0 ? p.throttle : 0;

  // Attitude answers more slowly when the air over the wing is thin.
  const authority = clamp(p.speed / 45, 0.25, 1);
  p.roll += (controls.roll * 0.95 - p.roll) * Math.min(1, dt * 3.2 * authority + dt);
  p.pitch += (controls.pitch * 0.42 - p.pitch) * Math.min(1, dt * 2.4 * authority + dt * 0.4);
  const turn = Math.tan(p.roll) * 9.81 / Math.max(18, p.speed) + controls.rudder * 0.12 * authority;
  if (p.airborne) p.heading += turn * dt;
  else p.heading += controls.rudder * 0.25 * dt * clamp(p.speed / 12, 0, 1);

  // Speed: thrust against drag, gravity along the flight path, flap drag.
  const drag = 0.0016 * p.speed * p.speed + (p.flaps ? 1.1 : 0);
  const waterDrag = p.airborne ? 0 : 0.012 * p.speed;
  p.speed += (engine * 11.5 - drag - waterDrag - Math.sin(p.pitch) * 9.81) * dt;
  p.speed = clamp(p.speed, 0, MAX_SPEED);

  p.stalled = p.airborne && p.speed < STALL_SPEED && !p.flaps || p.airborne && p.speed < STALL_SPEED - 5;
  const liftSpeed = p.flaps ? STALL_SPEED - 6 : STALL_SPEED;
  if (!p.airborne && p.speed > liftSpeed + 4 && p.pitch > 0.03) {
    p.airborne = true;
    events.push('liftoff');
  }

  // Vertical: the flight path climbs with pitch, the wing holds you up only
  // while it has air, and a stall drops the nose whether you like it or not.
  let targetVy = Math.sin(p.pitch) * p.speed;
  if (p.stalled) {
    targetVy -= 14;
    p.pitch -= dt * 0.5;
    if (Math.random() < dt * 2) events.push('stall-buffet');
  }
  p.inThermal = false;
  for (const vent of STEAM_VENTS) {
    const d = Math.hypot(p.x - vent.x, p.z - vent.z);
    if (d < 260 && p.y > vent.y && p.y < vent.y + 620) {
      targetVy += vent.strength * (1 - d / 260);
      p.inThermal = true;
    }
  }
  p.vy += (targetVy - p.vy) * Math.min(1, dt * 1.8);
  if (!p.airborne) p.vy = 0;

  p.x += Math.sin(p.heading) * p.speed * Math.cos(p.pitch) * dt;
  p.z += Math.cos(p.heading) * p.speed * Math.cos(p.pitch) * dt;
  p.y += p.vy * dt;

  // Meeting the world.
  const ground = Math.max(0, terrainHeight(p.x, p.z));
  const onWater = terrainHeight(p.x, p.z) < 1;
  if (p.y <= ground + 3) {
    const sink = -p.vy;
    if (!p.airborne) {
      p.y = ground + 3;
    } else if (onWater && sink < 4.5 && Math.abs(p.roll) < 0.35 && p.pitch > -0.12) {
      p.airborne = false;
      p.y = 3;
      p.vy = 0;
      p.splash = 1;
      events.push(sink < 1.6 ? 'greased-it' : 'splashdown');
    } else if (!onWater && sink < 2.2 && p.speed < 34 && Math.abs(p.roll) < 0.3) {
      p.airborne = false;               // a rough but survivable beach arrival
      p.y = ground + 3;
      p.damage += 18;
      events.push('beached');
    } else {
      events.push('crash');
      p.damage = 100;
    }
  }
  if (p.splash > 0) p.splash = Math.max(0, p.splash - dt * 0.7);
  return events;
}

export function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v));
}

// What the gauges show, in the units a pilot reads: knots, feet, feet a minute.
export function gauges(p) {
  return {
    knots: p.speed * 1.944,
    feet: Math.max(0, p.y) * 3.281,
    climbFpm: p.vy * 196.85,
    heading: headingDegrees(p),
  };
}

export function headingDegrees(p) {
  const deg = (p.heading * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}
