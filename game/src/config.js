// PUSAKA tuning numbers and palettes. Every frame-data and feel number lives here,
// so balancing is one edit, not a hunt through the combat code.
export const FIELD = { W: 1280, H: 720, GROUND: 600, LEFT: 70, RIGHT: 1210 };

export const TUNE = {
  fps: 60,
  roundTime: 60,          // seconds on the clock
  maxHp: 1000,
  maxMeter: 100,
  walkSpeed: 3.4,
  jumpVel: 13.8,
  gravity: 0.78,
  bufferFrames: 6,        // input buffer: inputs come out when you mean them
  dashWindow: 12,         // frames for a double-tap dash
  dashSpeed: 9.5,
  dashFrames: 12,
  backdashInvuln: 4,      // backdash frames 1-4 invulnerable
  meterOnHit: 8,          // Semangat gained dealing a hit
  meterOnHurt: 5,         // ... taking a hit
  meterOnBlock: 3,        // ... on a blocked hit (both sides)
  chipRate: 0.10,         // chip damage on block
  counterMul: 1.25,       // counter-hit damage multiplier
  counterHitstop: 4,      // extra hitstop frames on a counter-hit
  koSlowmo: 30,           // KO slow-motion frames
  roundEndDelay: 100,     // frames from KO/timeout to the next round banner
  throwDamage: 120,
  throwRange: 92,
  pushback: 3.2,
  blockPushback: 2.2,
};

// Hitstop by move weight — the action freezes on connect (feel criterion).
export const HITSTOP = { light: 3, medium: 5, heavy: 7, super: 10 };

export const PALETTE = {
  hudBg: 'rgba(12, 8, 6, 0.72)',
  hudEdge: '#f5d76e',
  barBack: '#2b1d16',
  meterBack: '#241a12',
  meterFill: '#ffb400',
  timerRing: '#f5d76e',
  text: '#f7ead2',
  muted: '#c9a98a',
};
