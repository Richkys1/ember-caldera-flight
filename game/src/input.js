// Hands on the controls: keyboard for the stick and throttle, mouse to
// steer by pointing, wheel for fine throttle. Every binding is listed on
// the help card in game, and the same list is exported for the README.

export const BINDINGS = [
  ['↑ / W', 'nose down (push)'],
  ['↓ / S', 'nose up (pull)'],
  ['← → / A D', 'bank left / right'],
  ['Q / E', 'rudder'],
  ['Shift / Ctrl', 'throttle up / down'],
  ['Mouse drag', 'steer toward the pointer'],
  ['Wheel', 'fine throttle'],
  ['F', 'flaps'],
  ['C', 'chase / cockpit camera'],
  ['P', 'pause'],
  ['H', 'help card'],
  ['M', 'mute'],
  ['R', 'restart the sortie'],
];

export class Controls {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.dragging = false;
    this.pointer = { x: 0, y: 0 };
    this.wheelThrottle = 0;
    this.onAction = onAction;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        if (k === 'f') onAction('flaps');
        if (k === 'c') onAction('camera');
        if (k === 'p' || k === 'escape') onAction('pause');
        if (k === 'h') onAction('help');
        if (k === 'm') onAction('mute');
        if (k === 'r') onAction('restart');
        if (k === 'enter' || k === ' ') onAction('confirm');
      }
      this.keys.add(k);
      onAction('wake');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.pointer = { x: e.clientX, y: e.clientY };
      onAction('wake');
      onAction('confirm');
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (this.dragging) this.pointer = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelThrottle += e.deltaY < 0 ? 0.06 : -0.06;
      onAction('wake');
    }, { passive: false });
  }

  read(width, height) {
    const k = this.keys;
    let pitch = 0;
    let roll = 0;
    if (k.has('arrowdown') || k.has('s')) pitch += 1;   // pull: nose up
    if (k.has('arrowup') || k.has('w')) pitch -= 1;     // push: nose down
    if (k.has('arrowleft') || k.has('a')) roll -= 1;
    if (k.has('arrowright') || k.has('d')) roll += 1;
    if (this.dragging) {
      roll += clampUnit((this.pointer.x / width - 0.5) * 2.4);
      pitch += clampUnit((this.pointer.y / height - 0.5) * 2.2);
    }
    let throttleDelta = this.wheelThrottle;
    this.wheelThrottle = 0;
    if (k.has('shift')) throttleDelta += 0.55;
    if (k.has('control')) throttleDelta -= 0.55;
    const rudder = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
    return {
      pitch: clampUnit(pitch),
      roll: clampUnit(roll),
      rudder,
      throttleDelta,
    };
  }
}

// A one-line reminder that sits at the foot of the HUD while flying.
export const HUD_HINT = 'Shift throttle · ↓ pull up · ←→ bank · F flaps · C camera · H help';

function clampUnit(v) {
  return Math.max(-1, Math.min(1, v));
}
