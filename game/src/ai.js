// CPU opponent: 3 difficulties, four states — approach, attack, block, retreat.
// The AI re-decides every `reaction` frames from distance and meter, so the
// three difficulties feel different instead of one AI with different damage.
import { blankIntent } from './input.js';

export const DIFFICULTIES = [
  { name: 'Mudah',  reaction: 26, aggression: 0.35, blockChance: 0.15, jumpChance: 0.05, specialChance: 0.15 },
  { name: 'Sedang', reaction: 15, aggression: 0.55, blockChance: 0.30, jumpChance: 0.12, specialChance: 0.30 },
  { name: 'Sulit',  reaction: 8,  aggression: 0.75, blockChance: 0.45, jumpChance: 0.20, specialChance: 0.45 },
];

export function makeAi(difficultyIndex) {
  return { diff: DIFFICULTIES[difficultyIndex] || DIFFICULTIES[1], nextThink: 0, plan: null, planT: 0 };
}

// Decide the next plan for fighter `f` against `opp`. Plans run for a few
// frames, then the AI thinks again — this is what makes it feel human.
function think(f, opp, m) {
  const d = f.ai.diff;
  const dist = Math.abs(f.x - opp.x);
  const toward = opp.x > f.x ? 'right' : 'left';
  const away = toward === 'right' ? 'left' : 'right';
  const r = m.rng();
  const it = blankIntent();

  // Full meter? Fire the super when in range.
  if (f.meter >= 100 && dist < 220 && r < 0.7) { it.super = true; return it; }
  // Opponent winding up a heavy up close: block sometimes.
  if (opp.state === 'attack' && opp.moveKey && ['heavy', 'special1', 'special2', 'super'].includes(opp.moveKey) && dist < 200 && r < d.blockChance) {
    it.block = true; return it;
  }
  // Too far: walk or dash in; occasionally jump in.
  if (dist > 260) {
    if (r < d.jumpChance) { it.jump = true; it[toward] = true; return it; }
    if (r < 0.25) { it.dash = toward === 'right' ? 1 : -1; return it; }
    it[toward] = true; return it;
  }
  // In poke range: medium / heavy / special.
  if (dist > 130) {
    if (r < d.specialChance * 0.5) { it.special = true; return it; }
    it[r < 0.5 ? 'medium' : 'heavy'] = true; return it;
  }
  // Close: light strings, throws, specials, or a step back.
  if (r < d.aggression) {
    const pick = m.rng();
    if (pick < 0.4) it.light = true;
    else if (pick < 0.6) it.medium = true;
    else if (pick < 0.75) it.special = true;
    else if (pick < 0.85) it.throw = true;
    else if (pick < 0.93) it.special2 = true;
    else it.heavy = true;
    return it;
  }
  if (r < d.aggression + 0.15) { it[away] = true; return it; }
  it.block = true;
  return it;
}

// Build one frame's intent for a CPU fighter. Called by the world each step;
// returns a fresh intent the combat core consumes like a player's.
export function aiIntent(f, opp, m) {
  if (!f.ai) f.ai = makeAi(1);
  if (m.frame >= f.ai.nextThink) {
    f.ai.plan = think(f, opp, m);
    f.ai.planT = 0;
    f.ai.nextThink = m.frame + f.ai.diff.reaction + Math.floor(m.rng() * 8);
  }
  f.ai.planT++;
  // A plan lasts at most 10 frames; attacks are one-frame presses.
  const it = { ...f.ai.plan };
  if (f.ai.planT > 1) {
    it.light = it.medium = it.heavy = it.special = it.special2 = it.super = it.throw = it.upper = false;
    it.jump = false; it.dash = 0;
  }
  if (f.ai.planT > 10) f.ai.nextThink = m.frame;
  return it;
}
