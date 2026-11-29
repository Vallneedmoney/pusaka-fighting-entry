// Match state machine: title -> select -> intro -> fight -> round end ->
// match end. Owns the match object, the effect queues (sparks, popups,
// shake, banner) and the per-screen update. The combat core owns the fighting.
import { TUNE, FIELD } from './config.js';
import { makeRng, rngInt } from './random.js';
import { makeFighter, resetFighter, stepMatch } from './combat.js';
import { makeAi, aiIntent } from './ai.js';
import { P1_KEYS, P2_KEYS, blankIntent } from './input.js';
import { FIGHTERS } from './fighters.js';
import { sfx, roundStartJingle, winJingle, setMuted, isMuted } from './audio.js';

export function createWorld(seed = 1) {
  return {
    seed, rng: makeRng(seed),
    screen: 'title', mode: 'versus', stageIdx: 0,
    p1: null, p2: null,
    round: 1, timer: TUNE.roundTime * 60, phase: 'fight',
    frame: 0, hitstop: 0, slowmo: 0, shake: 0,
    sparks: [], popups: [], projectiles: [],
    banner: null, roundEndAt: 0, roundWinner: null, pendingWinner: null,
    matchWinner: null, champion: false,
    displayHp: { p1: TUNE.maxHp, p2: TUNE.maxHp },
    titleSel: 0,
    sel: { p1: 0, p2: 1, p1Locked: false, p2Locked: false },
    arcade: { ladder: ['raka', 'sinta', 'bima', 'dewi'], idx: 0, diff: 1, startTime: 0, totalTime: 0 },
    paused: false, introT: 0,
    buttons: [],
  };
}

function fxFor(m) {
  return {
    sfx: (name, w) => sfx(name, w),
    spark: (x, y, color, n) => {
      for (let i = 0; i < n; i++) {
        const a = m.rng() * Math.PI * 2;
        const sp = 2 + m.rng() * 4;
        m.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 12, maxLife: 12, color, seed: m.rng() * 6 });
      }
    },
    popup: (text, x, y, color) => m.popups.push({ text, x, y, color, t: 0 }),
    shake: (n) => { m.shake = Math.max(m.shake, n); },
  };
}

export function startMatch(m, mode, stageIdx, p1Id, p2Id, diffIdx = 1) {
  m.mode = mode; m.stageIdx = stageIdx;
  m.p1 = makeFighter(p1Id, 420, 1, false);
  m.p2 = makeFighter(p2Id, 860, -1, mode !== 'versus');
  if (mode === 'arcade' || mode === 'training') m.p2.ai = makeAi(mode === 'training' ? 0 : diffIdx);
  m.round = 1; m.timer = TUNE.roundTime * 60; m.phase = 'fight';
  m.hitstop = 0; m.slowmo = 0; m.shake = 0;
  m.sparks = []; m.popups = []; m.projectiles = [];
  m.matchWinner = null; m.champion = false;
  m.displayHp = { p1: TUNE.maxHp, p2: TUNE.maxHp };
  m.screen = 'intro'; m.introT = 0;
  m.banner = { text: 'ROUND 1', t: 0, dur: 70 };
  roundStartJingle();
  if (mode === 'arcade' && m.arcade.idx === 0) m.arcade.startTime = m.frame;
}

function nextRound(m) {
  m.round++;
  resetFighter(m.p1, 420, 1);
  resetFighter(m.p2, 860, -1);
  m.timer = TUNE.roundTime * 60;
  m.phase = 'fight';
  m.sparks = []; m.popups = []; m.projectiles = [];
  m.displayHp = { p1: TUNE.maxHp, p2: TUNE.maxHp };
  m.screen = 'intro'; m.introT = 0;
  m.banner = { text: `ROUND ${m.round}`, t: 0, dur: 70 };
  roundStartJingle();
}

function endMatch(m, winner) {
  m.matchWinner = winner;
  m.screen = 'matchEnd';
  m.banner = null;
  if (winner) { winner.state = 'win'; winner.stateT = 0; winJingle(); }
  if (m.mode === 'arcade') {
    if (winner === m.p1) {
      m.arcade.idx++;
      if (m.arcade.idx >= m.arcade.ladder.length) {
        m.champion = true;
        m.arcade.totalTime = Math.round((m.frame - m.arcade.startTime) / 60);
      }
    }
  }
}

function canAct(f) {
  return ['idle', 'walk', 'crouch', 'block', 'jump'].includes(f.state);
}

// One fixed step. `input` is the live Input (null in scripted shots, where
// `scripted` supplies both intents). Returns nothing; the world is mutated.
export function update(m, input, scripted) {
  m.frame++;
  if (m.banner) { m.banner.t++; if (m.banner.t > m.banner.dur) m.banner = null; }
  for (const s of m.sparks) { s.x += s.vx; s.y += s.vy; s.vy += 0.2; s.life--; }
  m.sparks = m.sparks.filter((s) => s.life > 0);
  for (const p of m.popups) p.t++;
  m.popups = m.popups.filter((p) => p.t < 40);
  m.shake *= 0.85;
  if (m.shake < 0.3) m.shake = 0;
  if (m.p1) m.displayHp.p1 += (m.p1.hp - m.displayHp.p1) * 0.12;
  if (m.p2) m.displayHp.p2 += (m.p2.hp - m.displayHp.p2) * 0.12;

  // Global keys.
  if (input) {
    if (input.pressed('KeyM')) setMuted(!isMuted());
    input.tick();
  }

  if (m.screen === 'title') return updateTitle(m, input);
  if (m.screen === 'select') return updateSelect(m, input);
  if (m.screen === 'pause') return updatePause(m, input);
  if (m.screen === 'matchEnd') return updateMatchEnd(m, input);
  if (m.screen === 'intro') {
    m.introT++;
    if (m.introT === 70) m.banner = { text: 'FIGHT!', t: 0, dur: 40 };
    if (m.introT >= 95) { m.screen = 'fight'; m.banner = null; }
    return;
  }
  if (m.screen !== 'fight') return;

  // Training: the meter refills itself; R resets the positions.
  if (m.mode === 'training') {
    m.p1.meter = TUNE.maxMeter;
    if (input && input.pressed('KeyR')) {
      resetFighter(m.p1, 420, 1);
      resetFighter(m.p2, 860, -1);
      m.p1.meter = TUNE.maxMeter;
    }
  }
  // Pause.
  if (input && (input.pressed('Escape') || input.pressed('KeyP'))) {
    m.screen = 'pause';
    return;
  }

  const fx = fxFor(m);
  let it1, it2;
  if (scripted) {
    it1 = scripted.p1(m);
    it2 = scripted.p2(m);
  } else {
    it1 = input.intent(P1_KEYS, 'p1');
    if (m.mode === 'versus') it2 = input.intent(P2_KEYS, 'p2');
    else if (m.mode === 'training') it2 = blankIntent();
    else it2 = aiIntent(m.p2, m.p1, m);
    // Consume attack presses only when the fighter can actually act, so a
    // press during hitstun stays buffered instead of being lost.
    if (canAct(m.p1)) input.consumeAttack(P1_KEYS, it1);
    if (m.mode === 'versus' && canAct(m.p2)) input.consumeAttack(P2_KEYS, it2);
  }
  stepMatch(m, (f) => (f === m.p1 ? it1 : it2), fx);
  if (m.phase === 'roundEnd' && m.frame >= m.roundEndAt) {
    // Who won the round? The one whose roundsWon just increased.
    const w = m.p1.roundsWon > (m.prevWinsP1 || 0) ? m.p1
      : m.p2.roundsWon > (m.prevWinsP2 || 0) ? m.p2 : null;
    m.prevWinsP1 = m.p1.roundsWon; m.prevWinsP2 = m.p2.roundsWon;
    if (!w) { nextRound(m); return; } // draw: replay the round
    if (w.roundsWon >= 2) { endMatch(m, w); return; }
    nextRound(m);
  }
}

function clickAction(m, input) {
  if (!input || !input.consumeClick()) return null;
  const { x, y } = input.mouse;
  for (const b of m.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.action;
  }
  return null;
}

function updateTitle(m, input) {
  const action = clickAction(m, input);
  const modes = ['versus', 'arcade', 'training'];
  if (input) {
    if (input.pressed('ArrowDown') || input.pressed('KeyS')) m.titleSel = (m.titleSel + 1) % 3;
    if (input.pressed('ArrowUp') || input.pressed('KeyW')) m.titleSel = (m.titleSel + 2) % 3;
    if (input.pressed('Enter')) {
      m.mode = modes[m.titleSel];
      toSelect(m);
      return;
    }
  }
  if (action) { m.mode = action; toSelect(m); }
}

function toSelect(m) {
  m.screen = 'select';
  m.sel = { p1: 0, p2: 1, p1Locked: false, p2Locked: false };
  sfx('select', 1);
}

function updateSelect(m, input) {
  if (input && input.pressed('Escape')) { m.screen = 'title'; return; }
  const action = clickAction(m, input);
  if (action && action.startsWith('pick:')) {
    const i = Number(action.slice(5));
    if (!m.sel.p1Locked) { m.sel.p1 = i; m.sel.p1Locked = true; sfx('select', 1); }
    else if (m.mode === 'versus' && !m.sel.p2Locked) { m.sel.p2 = i; m.sel.p2Locked = true; sfx('select', 1); }
  }
  if (input) {
    if (!m.sel.p1Locked) {
      if (input.pressed('KeyD')) m.sel.p1 = (m.sel.p1 + 1) % 4;
      if (input.pressed('KeyA')) m.sel.p1 = (m.sel.p1 + 3) % 4;
      if (input.pressed('KeyF')) { m.sel.p1Locked = true; sfx('select', 1); }
    } else if (m.mode === 'versus' && !m.sel.p2Locked) {
      if (input.pressed('ArrowRight')) m.sel.p2 = (m.sel.p2 + 1) % 4;
      if (input.pressed('ArrowLeft')) m.sel.p2 = (m.sel.p2 + 3) % 4;
      if (input.pressed('KeyJ')) { m.sel.p2Locked = true; sfx('select', 1); }
    }
    if (m.mode === 'arcade') {
      if (input.pressed('ArrowLeft') || input.pressed('Digit1')) m.arcade.diff = Math.max(0, m.arcade.diff - 1);
      if (input.pressed('ArrowRight') || input.pressed('Digit3')) m.arcade.diff = Math.min(2, m.arcade.diff + 1);
      if (input.pressed('Digit2')) m.arcade.diff = 1;
    }
  }
  const p1Done = m.sel.p1Locked;
  const p2Done = m.mode === 'versus' ? m.sel.p2Locked : true;
  if (p1Done && p2Done) {
    const p1Id = FIGHTERS[m.sel.p1].id;
    let p2Id;
    if (m.mode === 'versus') p2Id = FIGHTERS[m.sel.p2].id;
    else if (m.mode === 'arcade') { m.arcade.idx = 0; p2Id = m.arcade.ladder[0]; }
    else p2Id = FIGHTERS[(m.sel.p1 + 1) % 4].id; // training dummy: next fighter
    startMatch(m, m.mode, m.stageIdx, p1Id, p2Id, m.arcade.diff);
  }
}

function updatePause(m, input) {
  if (input && (input.pressed('Escape') || input.pressed('KeyP'))) m.screen = 'fight';
  if (input && input.pressed('KeyQ')) { m.screen = 'title'; m.p1 = null; m.p2 = null; }
}

function updateMatchEnd(m, input) {
  if (input && input.pressed('KeyR')) {
    if (m.mode === 'arcade' && !m.champion && m.matchWinner === m.p1) {
      // Next ladder fight.
      startMatch(m, 'arcade', (m.stageIdx + 1) % 3, m.p1.id, m.arcade.ladder[m.arcade.idx], m.arcade.diff);
    } else {
      startMatch(m, m.mode, m.stageIdx, m.p1.id, m.p2.id, m.arcade.diff);
    }
    return;
  }
  if (input && input.pressed('Escape')) { m.screen = 'title'; m.p1 = null; m.p2 = null; return; }
  const action = clickAction(m, input);
  if (action === 'arcadeNext' && m.mode === 'arcade' && !m.champion && m.matchWinner === m.p1) {
    startMatch(m, 'arcade', (m.stageIdx + 1) % 3, m.p1.id, m.arcade.ladder[m.arcade.idx], m.arcade.diff);
  }
}
