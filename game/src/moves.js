// Move tables: 12 moves per fighter, 48 total. Every move carries real frame
// data — startup / active / recovery — plus range, damage and hitstop, so a
// whiffed heavy is punishable and every normal has distinct reach AND recovery.
//
// Move fields: name, startup, active, recovery, range (px from centre), damage,
// hitstop (frames frozen on connect), blockstun, height (mid/low/high/overhead/throw),
// kind (strike/projectile/grab/counter/armored), hits (multi-hit count), advance
// (px the attacker steps forward on startup), proj (projectile speed, if any).
import { HITSTOP } from './config.js';

// Shared normals: light is short/fast, medium is mid, heavy is long/slow.
// Per-fighter reach tweaks come from the fighter's own range multipliers below.
const NORMALS = {
  light:     { startup: 4,  active: 3, recovery: 6,  range: 78,  damage: 45,  hitstop: HITSTOP.light,  blockstun: 8,  height: 'mid' },
  medium:    { startup: 7,  active: 4, recovery: 12, range: 104, damage: 75,  hitstop: HITSTOP.medium, blockstun: 11, height: 'mid' },
  heavy:     { startup: 12, active: 5, recovery: 20, range: 132, damage: 120, hitstop: HITSTOP.heavy,  blockstun: 14, height: 'mid' },
  upper:     { startup: 9,  active: 4, recovery: 16, range: 96,  damage: 95,  hitstop: 6, blockstun: 12, height: 'high' },
  jumpAtk:   { startup: 3,  active: 6, recovery: 8,  range: 96,  damage: 80,  hitstop: HITSTOP.medium, blockstun: 10, height: 'mid' },
  crouchAtk: { startup: 6,  active: 4, recovery: 12, range: 100, damage: 70,  hitstop: HITSTOP.medium, blockstun: 11, height: 'low' },
  throw:     { startup: 12, active: 2, recovery: 18, range: 92,  damage: 120, hitstop: 8, blockstun: 0,  height: 'throw' },
};

// Reach multipliers per fighter, applied to the normals above.
const REACH = { raka: 1.0, sinta: 1.3, bima: 0.9, dewi: 1.05 };

// Specials and supers, one identity per fighter.
const SPECIALS = {
  raka: {
    special1: { name: 'Pukulan Kilat', startup: 10, active: 4, recovery: 16, range: 150, damage: 110, hitstop: 6, blockstun: 13, height: 'mid', kind: 'strike', advance: 90 },
    special2: { name: 'Tendangan Putar', startup: 14, active: 6, recovery: 20, range: 120, damage: 90, hitstop: 6, blockstun: 12, height: 'mid', kind: 'strike', hits: 2 },
    super:    { name: 'Seribu Bayang', startup: 8, active: 20, recovery: 26, range: 170, damage: 60, hitstop: HITSTOP.super, blockstun: 16, height: 'mid', kind: 'strike', hits: 5, advance: 60 },
  },
  sinta: {
    special1: { name: 'Keris Terbang', startup: 13, active: 3, recovery: 22, range: 90, damage: 85, hitstop: 5, blockstun: 11, height: 'mid', kind: 'projectile', proj: 7.5 },
    special2: { name: 'Tusukan Kilat', startup: 11, active: 4, recovery: 18, range: 210, damage: 100, hitstop: 6, blockstun: 13, height: 'mid', kind: 'strike', advance: 40 },
    super:    { name: 'Tari Keris', startup: 9, active: 22, recovery: 24, range: 180, damage: 55, hitstop: HITSTOP.super, blockstun: 16, height: 'mid', kind: 'strike', hits: 5, advance: 110 },
  },
  bima: {
    special1: { name: 'Bantingan Bumi', startup: 10, active: 3, recovery: 24, range: 96, damage: 170, hitstop: 8, blockstun: 0, height: 'throw', kind: 'grab' },
    special2: { name: 'Hantaman Kujang', startup: 16, active: 4, recovery: 22, range: 140, damage: 140, hitstop: 7, blockstun: 15, height: 'overhead', kind: 'strike' },
    super:    { name: 'Gempa Kujang', startup: 14, active: 8, recovery: 30, range: 220, damage: 200, hitstop: HITSTOP.super, blockstun: 18, height: 'mid', kind: 'strike', shake: 10 },
  },
  dewi: {
    special1: { name: 'Auman Barong', startup: 12, active: 4, recovery: 20, range: 130, damage: 95, hitstop: 6, blockstun: 12, height: 'mid', kind: 'projectile', proj: 5.5 },
    special2: { name: 'Kuda-Kuda', startup: 4, active: 40, recovery: 14, range: 0, damage: 0, hitstop: 0, blockstun: 0, height: 'mid', kind: 'counter' },
    super:    { name: 'Penjaga Pura', startup: 10, active: 14, recovery: 22, range: 150, damage: 150, hitstop: HITSTOP.super, blockstun: 16, height: 'mid', kind: 'armored', advance: 130 },
  },
};

// Block and dash are stances, not strikes, but they sit in the table so the
// training mode can list all 12 moves with frame data.
const STANCES = {
  block: { name: 'Block', startup: 0, active: 0, recovery: 0, range: 0, damage: 0, hitstop: 0, blockstun: 0, height: 'mid', kind: 'stance' },
  dash:  { name: 'Dash', startup: 0, active: 12, recovery: 0, range: 0, damage: 0, hitstop: 0, blockstun: 0, height: 'mid', kind: 'stance' },
};

const NORMAL_NAMES = {
  light: 'Jab Cepat', medium: 'Pukulan Tengah', heavy: 'Pukulan Berat',
  upper: 'Uppercut', jumpAtk: 'Serangan Udara', crouchAtk: 'Sapuan Rendah',
  throw: 'Lemparan',
};

// Full 12-move table for one fighter id.
export function moveTable(fighterId) {
  const reach = REACH[fighterId] || 1;
  const table = {};
  for (const [key, m] of Object.entries(NORMALS)) {
    table[key] = { ...m, name: NORMAL_NAMES[key], kind: key === 'throw' ? 'grab' : 'strike', range: Math.round(m.range * reach), hits: 1 };
  }
  for (const [key, m] of Object.entries(SPECIALS[fighterId])) {
    table[key] = { ...m, hits: m.hits || 1 };
  }
  table.block = { ...STANCES.block };
  table.dash = { ...STANCES.dash };
  return table;
}

// Ordered move list for the training overlay: key, name, frames.
export const MOVE_ORDER = ['light', 'medium', 'heavy', 'upper', 'crouchAtk', 'jumpAtk',
  'special1', 'special2', 'super', 'throw', 'block', 'dash'];
