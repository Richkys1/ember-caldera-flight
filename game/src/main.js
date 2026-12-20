// Ember Caldera — the dawn sortie, tied together.
//
// States: title (the lake at first light, plane waiting on the lane),
// flying, paused, help over either, and the end card. The render loop is a
// plain requestAnimationFrame; physics steps in fixed slices so a slow
// frame never makes the wing behave differently.

import { newPlane, stepFlight, gauges } from './flight.js';
import { newSortie, checkProgress, landingVerdict, FLIGHT_NOTES } from './missions.js';
import { makeCamera, projector, drawSky, drawTerrain, drawWorldObjects, drawSeaplane, drawCockpit } from './render.js';
import { drawHud, drawTitle, drawHelp, drawEndCard } from './hud.js';
import { Controls } from './input.js';
import { DawnAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const audio = new DawnAudio();

let plane = newPlane();
let sortie = newSortie();
let state = 'title';            // title | flying | paused | ended
let showHelp = false;
let cameraMode = 'chase';       // chase | cockpit
let crashed = false;
let noteIndex = 0;

function say(message, seconds = 4.5) {
  sortie.message = message;
  sortie.messageUntil = performance.now() + seconds * 1000;
}

function restart() {
  plane = newPlane();
  sortie = newSortie();
  crashed = false;
  state = 'flying';
  say('Throttle up (Shift), pull gently (↓) at 60 knots — first ring ahead.', 6);
}

const controls = new Controls(canvas, (action) => {
  if (action === 'wake') audio.wake();
  if (action === 'confirm' && state === 'title') { restart(); audio.titleChord(); }
  if (action === 'restart' && state !== 'title') restart();
  if (action === 'pause' && (state === 'flying' || state === 'paused')) {
    state = state === 'flying' ? 'paused' : 'flying';
  }
  if (action === 'help') showHelp = !showHelp;
  if (action === 'camera') cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
  if (action === 'flaps' && state === 'flying') {
    plane.flaps = !plane.flaps;
    say(plane.flaps ? 'Flaps down — she will fly slower now.' : 'Flaps up — clean wing.', 2.5);
  }
  if (action === 'mute') say(audio.toggleMute() ? 'Sound off.' : 'Sound on.', 2);
});

function handleEvents(events, now) {
  for (const event of events) {
    if (event === 'liftoff') say('Airborne. The caldera is yours — mind the rim.', 4);
    if (event === 'stall-buffet') audio.stall();
    if (event === 'greased-it' || event === 'splashdown' || event === 'beached') {
      audio.splash();
      const verdict = landingVerdict(sortie, plane, event, now);
      if (verdict === 'sortie-complete') {
        state = 'ended';
        audio.fanfare();
      } else if (verdict === 'beached') {
        say('Beached on the shingle. Throttle up and taxi her back to deep water.', 6);
        audio.thud();
      } else if (verdict === 'down-in-lane') {
        say(sortie.ring >= 8 ? 'Down in the lane.' : 'Down in the lane — but rings remain. Take off again!', 6);
      } else {
        say('Down outside the lane. Taxi back, or take off and come round.', 6);
      }
    }
    if (event === 'crash') {
      crashed = true;
      state = 'ended';
      audio.thud();
    }
  }
  const progress = checkProgress(sortie, plane, now);
  if (progress && progress.startsWith('ring-')) {
    audio.ring();
    say(`Ring ${sortie.ringsHit} clean. ${FLIGHT_NOTES[noteIndex++ % FLIGHT_NOTES.length]}`, 4);
  }
  if (progress === 'rings-done') {
    audio.ring();
    say('All eight rings! Bring her home to the buoyed lane, gentle as you can.', 6);
  }
}

let last = performance.now();
function frame(now) {
  const width = canvas.width = window.innerWidth;
  const height = canvas.height = window.innerHeight;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (state === 'flying' && !showHelp) {
    const input = controls.read(width, height);
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      handleEvents(stepFlight(plane, input, dt / steps), now);
      if (state !== 'flying') break;
    }
    audio.update(plane);
  }

  const camMode = state === 'title' ? 'title' : cameraMode;
  const cam = makeCamera(plane, camMode, now);
  const project = projector(cam, width, height);
  drawSky(ctx, width, height, cam, now);
  drawTerrain(ctx, project, width, height, now);
  drawWorldObjects(ctx, project, plane, sortie, now);
  if (cameraMode === 'cockpit' && state !== 'title') {
    drawCockpit(ctx, width, height, plane, gauges(plane));
  } else {
    drawSeaplane(ctx, width, height, plane, now);
  }
  if (state === 'title') drawTitle(ctx, width, height, now);
  else drawHud(ctx, width, height, plane, sortie, now);
  if (state === 'paused') {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb84d';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('Paused — the dawn waits', width / 2, height * 0.42);
    ctx.font = '21px Georgia, serif';
    ctx.fillStyle = '#f7ecd2';
    ctx.fillText('P to resume · H for the help card · R to restart', width / 2, height * 0.42 + 42);
  }
  if (state === 'ended') drawEndCard(ctx, width, height, plane, sortie, crashed);
  if (showHelp) drawHelp(ctx, width, height);

  requestAnimationFrame(frame);
}

// Posed scenes for the maker's screenshots (?shot=1..4): real states of the
// real game, held still so the shutter catches the caldera at its best.
function poseShot(n) {
  state = 'flying';
  if (n === 1) {           // chase view, golden ring ahead, sun rising east
    Object.assign(plane, { x: -1620, y: 505, z: 905, heading: 1.68, pitch: 0.05, roll: -0.28, speed: 57, throttle: 0.82, airborne: true, fuel: 86 });
    sortie.ring = 2; sortie.ringsHit = 2;
    say('Through the steam — ring 3 ahead.', 60);
  } else if (n === 2) {    // cockpit, final approach to the buoyed lane
    cameraMode = 'cockpit';
    Object.assign(plane, { x: 330, y: 150, z: -2980, heading: 0.5, pitch: -0.06, roll: 0.04, speed: 39, throttle: 0.34, airborne: true, fuel: 41, flaps: true });
    sortie.ring = 8; sortie.ringsHit = 8;
    say('Final approach — flaps down.', 60);
  } else if (n === 3) {    // steep bank along the west rim
    Object.assign(plane, { x: -1500, y: 690, z: 2050, heading: 0.42, pitch: 0.1, roll: 0.72, speed: 64, throttle: 0.9, airborne: true, fuel: 63 });
    sortie.ring = 4; sortie.ringsHit = 4;
    say('North crest next — watch the rim, it bites.', 60);
  } else if (n === 4) {    // title over the lake
    state = 'title';
    Object.assign(plane, { x: 650, y: 6, z: -2150, heading: 0.62, pitch: 0, roll: 0, speed: 0, throttle: 0 });
  }
  sortie.messageUntil = performance.now() + 60000;
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) poseShot(Number(shot));

// A small handle for the maker's playtest harness; harmless in play.
window.__ember = { get plane() { return plane; }, get sortie() { return sortie; }, get state() { return state; }, restart };

requestAnimationFrame(frame);
