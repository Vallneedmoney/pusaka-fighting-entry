// Keyboard + mouse input for real local 2P on one keyboard. Keys are tracked by
// event.code (never by last key), so simultaneous presses never drop an input.
// Attack presses are buffered for TUNE.bufferFrames so inputs come out when meant.
import { TUNE } from './config.js';

export const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
  light: 'KeyF', medium: 'KeyG', heavy: 'KeyH',
  special: 'KeyT', super: 'KeyY',
};
export const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
  light: 'KeyJ', medium: 'KeyK', heavy: 'KeyL',
  special: 'KeyU', super: 'KeyI',
};

// An empty intent: no keys, no presses. AI and scripted shots build on this.
export function blankIntent() {
  return {
    left: false, right: false, jump: false, block: false,
    light: false, medium: false, heavy: false, special: false, super: false,
    throw: false, upper: false, special2: false, dash: 0,
  };
}

export class Input {
  constructor(canvas) {
    this.keys = new Set();            // codes currently held
    this.buffer = [];                 // { code, frame } presses, newest last
    this.frame = 0;
    this.mouse = { x: 0, y: 0, clicked: false, clickedAt: 0 };
    this.lastTap = new Map();         // code -> frame of last press (dash detection)
    this.dash = { p1: 0, p2: 0 };     // -1 back / +1 fwd dash request, consumed by combat
    this.canvas = canvas;
    this._onKeyDown = (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      const f = this.frame;
      const prev = this.lastTap.get(e.code);
      if (prev !== undefined && f - prev <= TUNE.dashWindow) {
        if (e.code === P1_KEYS.left || e.code === P1_KEYS.right) this.dash.p1 = e.code === P1_KEYS.right ? 1 : -1;
        if (e.code === P2_KEYS.left || e.code === P2_KEYS.right) this.dash.p2 = e.code === P2_KEYS.right ? 1 : -1;
      }
      this.lastTap.set(e.code, f);
      this.keys.add(e.code);
      this.buffer.push({ code: e.code, frame: f });
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onMouse = (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    };
    this._onClick = (e) => { this._onMouse(e); this.mouse.clicked = true; this.mouse.clickedAt = this.frame; };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    canvas.addEventListener('mousemove', this._onMouse);
    canvas.addEventListener('click', this._onClick);
  }

  // Advance one fixed step: age the press buffer out.
  tick() {
    this.frame++;
    const cut = this.frame - TUNE.bufferFrames;
    while (this.buffer.length && this.buffer[0].frame < cut) this.buffer.shift();
  }

  held(code) { return this.keys.has(code); }

  // Was `code` pressed within the buffer window? Consumes the press.
  pressed(code) {
    for (let i = this.buffer.length - 1; i >= 0; i--) {
      if (this.buffer[i].code === code) { this.buffer.splice(i, 1); return true; }
    }
    return false;
  }

  // Were two codes pressed near-simultaneously (within `gap` frames)? Used for
  // chord moves (throw, uppercut, second special) so a medium-then-heavy
  // sequence does not misfire as an uppercut.
  chord(codeA, codeB, gap = 3) {
    let fa = -1, fb = -1;
    for (let i = this.buffer.length - 1; i >= 0; i--) {
      if (fa < 0 && this.buffer[i].code === codeA) fa = this.buffer[i].frame;
      if (fb < 0 && this.buffer[i].code === codeB) fb = this.buffer[i].frame;
    }
    return fa >= 0 && fb >= 0 && Math.abs(fa - fb) <= gap;
  }

  // Peek without consuming (menus use this).
  wasPressed(code) {
    return this.buffer.some((p) => p.code === code);
  }

  consumeClick() {
    if (!this.mouse.clicked) return false;
    this.mouse.clicked = false;
    return true;
  }

  // A movement + attack intent for one player, from live keys. `keys` is P1_KEYS/P2_KEYS.
  // Attack presses are PEEKED here, not consumed: combat consumes a press only when
  // it actually starts the move, so a press during hitstun is not lost.
  intent(keys, dashSlot) {
    const it = {
      left: this.held(keys.left), right: this.held(keys.right),
      jump: this.held(keys.jump), block: this.held(keys.block),
      light: this.wasPressed(keys.light), medium: this.wasPressed(keys.medium),
      heavy: this.wasPressed(keys.heavy), special: this.wasPressed(keys.special),
      super: this.wasPressed(keys.super),
      throw: false, upper: false, special2: false, dash: 0,
    };
    // Chord moves (3-frame simultaneity): throw = light+medium, uppercut =
    // medium+heavy, second special = special+medium. Chords win over singles.
    if (this.chord(keys.light, keys.medium)) { it.throw = true; it.light = false; it.medium = false; }
    if (this.chord(keys.medium, keys.heavy)) { it.upper = true; it.medium = false; it.heavy = false; }
    if (this.chord(keys.special, keys.medium)) { it.special2 = true; it.special = false; it.medium = false; }
    if (dashSlot === 'p1' && this.dash.p1) { it.dash = this.dash.p1; this.dash.p1 = 0; }
    if (dashSlot === 'p2' && this.dash.p2) { it.dash = this.dash.p2; this.dash.p2 = 0; }
    return it;
  }

  // Consume the presses behind an intent's attack flags, once combat starts the move.
  consumeAttack(keys, it) {
    if (it.light) this.pressed(keys.light);
    if (it.medium) this.pressed(keys.medium);
    if (it.heavy) this.pressed(keys.heavy);
    if (it.special) this.pressed(keys.special);
    if (it.super) this.pressed(keys.super);
    if (it.throw) { this.pressed(keys.light); this.pressed(keys.medium); }
    if (it.upper) { this.pressed(keys.medium); this.pressed(keys.heavy); }
    if (it.special2) { this.pressed(keys.special); this.pressed(keys.medium); }
  }
}
