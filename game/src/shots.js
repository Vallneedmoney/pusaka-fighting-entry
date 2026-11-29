// Deterministic screenshot scenes. Each scene plays the real rules forward
// from a fresh world with scripted inputs and a fixed seed, so the frame is a
// real render and the same seed always gives the same frame. Never composited.
import { createWorld, startMatch, update } from './world.js';
import { makeFighter, resetFighter } from './combat.js';
import { TUNE } from './config.js';
import { blankIntent } from './input.js';

// Scripted P1: walk toward the opponent until in range, then press one move.
// moveKey is a move-table key; it maps onto the intent's button names.
const INTENT_KEY = {
  light: 'light', medium: 'medium', heavy: 'heavy', upper: 'upper',
  special1: 'special', special2: 'special2', super: 'super', throw: 'throw',
};
function approachAndHit(moveKey, range) {
  let pressed = false;
  return (m) => {
    const it = blankIntent();
    const dist = Math.abs(m.p1.x - m.p2.x);
    if (dist > range) {
      it[m.p2.x > m.p1.x ? 'right' : 'left'] = true;
    } else if (!pressed) {
      pressed = true;
      it[INTENT_KEY[moveKey]] = true;
    }
    return it;
  };
}

function idle() { return blankIntent(); }

function setupVersus(m, stageIdx, p1Id, p2Id, p1Hp, p2Hp, p1Meter, p2Meter, round, winsP1, winsP2, timerSec) {
  m.mode = 'versus';
  m.stageIdx = stageIdx;
  m.p1 = makeFighter(p1Id, 420, 1, false);
  m.p2 = makeFighter(p2Id, 860, -1, false);
  m.p1.hp = p1Hp; m.p2.hp = p2Hp;
  m.p1.meter = p1Meter; m.p2.meter = p2Meter;
  m.p1.roundsWon = winsP1; m.p2.roundsWon = winsP2;
  m.round = round;
  m.timer = timerSec * 60;
  m.phase = 'fight';
  m.screen = 'fight';
  m.prevWinsP1 = winsP1; m.prevWinsP2 = winsP2;
  m.displayHp = { p1: p1Hp, p2: p2Hp };
}

// Run scripted steps until `stopWhen(m)` is true (or the cap hits).
function runUntil(m, scripted, stopWhen, cap = 600) {
  for (let i = 0; i < cap; i++) {
    update(m, null, scripted);
    if (stopWhen(m)) return true;
  }
  return false;
}

export function setupShot(shot, seed = 1) {
  const m = createWorld(seed);
  if (shot === 'clash') {
    // Mid-fight, round 1, both at ~70% health: Raka lands a special on Sinta.
    setupVersus(m, 0, 'raka', 'sinta', 700, 700, 62, 55, 1, 0, 0, 45);
    runUntil(m, { p1: approachAndHit('special1', 150), p2: idle },
      (w) => w.hitstop > 0 && w.sparks.length > 0);
  } else if (shot === 'ko') {
    // Final round, 1-1, Bima nearly down: Raka's heavy ends it.
    setupVersus(m, 1, 'raka', 'bima', 800, 60, 100, 40, 3, 1, 1, 30);
    runUntil(m, { p1: approachAndHit('heavy', 130), p2: idle },
      (w) => w.phase === 'ko' && w.banner && w.banner.text === 'K.O.');
  } else if (shot === 'select') {
    m.screen = 'select';
    m.mode = 'versus';
    m.stageIdx = 0;
    m.sel = { p1: 0, p2: 1, p1Locked: false, p2Locked: false };
  } else if (shot === 'training') {
    // Training mode: Raka vs a dummy, full meter, move list on screen.
    setupVersus(m, 2, 'raka', 'sinta', 1000, 1000, 100, 0, 1, 0, 0, 60);
    m.mode = 'training';
    runUntil(m, { p1: approachAndHit('light', 80), p2: idle },
      (w) => w.p1.lastMove === 'light' && w.p1.state !== 'attack', 300);
    m.p1.meter = TUNE.maxMeter; // training refills the meter
  }
  return m;
}

export { startMatch, resetFighter };
