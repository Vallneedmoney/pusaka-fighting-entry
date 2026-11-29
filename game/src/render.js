// All drawing: stage, procedural fighters, HUD, sparks, banners, menus.
// Fighters are vector-drawn from their silhouette + colours — no sprite files.
import { FIELD, TUNE, PALETTE } from './config.js';
import { stageByIndex } from './stages.js';
import { FIGHTERS, fighterById } from './fighters.js';
import { MOVE_ORDER } from './moves.js';

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

// Attack extension 0..1 from the move's phase: windup pulls back, active
// extends fully, recovery returns. This is what makes a punch read.
function attackExt(f) {
  if (f.state !== 'attack' || !f.moveKey) return 0;
  const mv = f.moves[f.moveKey];
  const total = mv.startup + mv.active + mv.recovery;
  if (f.moveT <= mv.startup) return 0.25 * (f.moveT / Math.max(1, mv.startup));
  if (f.moveT <= mv.startup + mv.active) return 1;
  const rt = (f.moveT - mv.startup - mv.active) / Math.max(1, mv.recovery);
  return Math.max(0, 1 - rt);
}

function drawWeapon(ctx, f, hx, hy, ext) {
  if (f.id === 'sinta') {
    // Wavy keris dagger, extended along the striking arm.
    ctx.strokeStyle = '#dfe6e9'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy);
    const L = 46 + ext * 26;
    ctx.quadraticCurveTo(hx + L * 0.3, hy - 8, hx + L * 0.55, hy);
    ctx.quadraticCurveTo(hx + L * 0.75, hy + 8, hx + L, hy);
    ctx.stroke();
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(hx - 6, hy); ctx.lineTo(hx + 4, hy); ctx.stroke();
  } else if (f.id === 'bima') {
    // Curved kujang blade.
    ctx.strokeStyle = '#c9c9c9'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo(hx + 30 + ext * 22, hy - 26, hx + 52 + ext * 26, hy - 6);
    ctx.stroke();
    ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx + 26, hy - 18, hx + 44, hy - 4); ctx.stroke();
  }
}

function drawHeadItem(ctx, f, hx, hy, s, t) {
  const d = f.def;
  if (d.silhouette === 'headband') {
    ctx.fillStyle = '#c22a1e';
    ctx.fillRect(hx - 17 * s, hy - 8 * s, 34 * s, 7 * s);
    // Trailing knot ribbons, waving.
    ctx.strokeStyle = '#c22a1e'; ctx.lineWidth = 4 * s; ctx.lineCap = 'round';
    const w1 = Math.sin(t * 0.15 + f.x * 0.01) * 6;
    ctx.beginPath(); ctx.moveTo(hx - 16 * s, hy - 4 * s);
    ctx.quadraticCurveTo(hx - 30 * s, hy - 2 * s + w1, hx - 40 * s, hy + 6 * s + w1);
    ctx.stroke();
  } else if (d.silhouette === 'headdress') {
    // Tall gold headdress + plume.
    ctx.fillStyle = '#c9a227';
    ctx.beginPath();
    ctx.moveTo(hx - 12 * s, hy - 10 * s);
    ctx.lineTo(hx, hy - 46 * s);
    ctx.lineTo(hx + 12 * s, hy - 10 * s);
    ctx.closePath(); ctx.fill();
    circle(ctx, hx, hy - 48 * s, 4 * s, '#ff5d5d');
    ctx.fillStyle = d.accent;
    ctx.fillRect(hx - 9 * s, hy - 12 * s, 18 * s, 4 * s);
  } else if (d.silhouette === 'mask') {
    // Gold lion mask with a flowing mane.
    ctx.fillStyle = '#8a6d1f';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const mx = hx + Math.cos(a) * 22 * s, my = hy + Math.sin(a) * 22 * s;
      ctx.beginPath(); ctx.moveTo(hx + Math.cos(a - 0.3) * 14 * s, hy + Math.sin(a - 0.3) * 14 * s);
      ctx.lineTo(mx, my); ctx.lineTo(hx + Math.cos(a + 0.3) * 14 * s, hy + Math.sin(a + 0.3) * 14 * s);
      ctx.closePath(); ctx.fill();
    }
    circle(ctx, hx, hy, 17 * s, '#d4a017');
    circle(ctx, hx - 6 * s, hy - 3 * s, 3 * s, '#1a1a1a');
    circle(ctx, hx + 6 * s, hy - 3 * s, 3 * s, '#1a1a1a');
    ctx.fillStyle = '#c22a1e';
    ctx.fillRect(hx - 4 * s, hy + 4 * s, 8 * s, 4 * s);
  }
  // Bima's wide shoulders are drawn with the torso, not the head.
}

// Draw one fighter. Local space: origin at the feet, +x toward the opponent
// (the context is pre-flipped by facing), +y down.
export function drawFighter(ctx, f, t) {
  const d = f.def;
  const s = d.height / 200;
  const baseY = FIELD.GROUND - f.y;
  ctx.save();
  ctx.translate(f.x, baseY);
  ctx.scale(f.facing, 1);

  // KO / down: the whole figure lies on the ground.
  if (f.state === 'ko' || f.state === 'down') ctx.rotate(-1.35);
  // Screen shake is applied by the caller; hit flash tints the figure white.
  const flash = f.flash > 0;

  const ext = attackExt(f);
  const mv = f.moveKey ? f.moves[f.moveKey] : null;
  const isKick = mv && ['heavy', 'crouchAtk', 'jumpAtk'].includes(f.moveKey) ||
    (mv && f.moveKey === 'special2' && f.id === 'raka');
  const isPunch = mv && ['light', 'medium', 'upper', 'special1'].includes(f.moveKey) ||
    (mv && f.moveKey === 'super');

  // Pose: crouch amount, lean, bob.
  let crouch = 0, lean = 0, bob = 0;
  const idleBob = Math.sin(t * 0.08 + (f.id === 'sinta' ? 2 : 0)) * 3;
  if (f.state === 'idle') bob = idleBob;
  if (f.state === 'walk') bob = Math.abs(Math.sin(f.walkAnim)) * -4;
  if (f.state === 'block' || f.state === 'blockstun') crouch = 0.45;
  if (f.state === 'hitstun') lean = -0.22;
  if (f.state === 'attack') lean = 0.14;
  if (f.state === 'dash') lean = 0.3;
  if (f.state === 'jump') lean = -0.08;
  if (f.state === 'counter') { crouch = 0.3; lean = 0.05; }
  if (f.state === 'win') bob = -Math.abs(Math.sin(t * 0.12)) * 8;

  const hipY = -92 * s + crouch * 24 * s + bob;
  const shoulderY = -150 * s + crouch * 24 * s + bob;
  const headY = -172 * s + crouch * 24 * s + bob;
  const leanX = lean * 40 * s;

  // Feet.
  let fFoot = [26 * s, 0], bFoot = [-24 * s, 0];
  if (f.state === 'walk') {
    const sw = Math.sin(f.walkAnim) * 16 * s;
    fFoot = [26 * s + sw, -Math.max(0, Math.cos(f.walkAnim)) * 6 * s];
    bFoot = [-24 * s - sw, -Math.max(0, -Math.cos(f.walkAnim)) * 6 * s];
  } else if (f.state === 'jump') {
    fFoot = [16 * s, -30 * s]; bFoot = [-16 * s, -20 * s];
  } else if (f.state === 'attack' && isKick) {
    fFoot = [24 * s + ext * 54 * s, -34 * s - ext * 14 * s];
  } else if (crouch > 0) {
    fFoot = [34 * s, 0]; bFoot = [-32 * s, 0];
  }
  const hipX = 0, hipBX = -8 * s;

  // Legs (back leg darker).
  limb(ctx, hipBX, hipY, bFoot[0], bFoot[1], 13 * s, d.dark);
  limb(ctx, hipX, hipY, fFoot[0], fFoot[1], 13 * s, d.color);
  // Torso.
  limb(ctx, hipX + leanX * 0.3, hipY, leanX, shoulderY, 34 * s, flash ? '#ffffff' : d.color);
  // Belt / sash.
  limb(ctx, hipX + leanX * 0.3 - 14 * s, hipY + 4 * s, hipX + leanX * 0.3 + 14 * s, hipY + 4 * s, 8 * s, d.belt);
  // Bima's wide shoulder pads.
  if (d.silhouette === 'wide') {
    circle(ctx, leanX - 6 * s, shoulderY + 4 * s, 16 * s, d.dark);
    circle(ctx, leanX + 6 * s, shoulderY + 4 * s, 16 * s, d.dark);
  }
  // Arms.
  const shX = leanX, shY = shoulderY + 2 * s;
  if (f.state === 'block' || f.state === 'blockstun') {
    // Guard crossed in front, blue flash on a fresh block.
    limb(ctx, shX, shY, shX + 30 * s, shY + 14 * s, 11 * s, flash ? '#ffffff' : d.skin);
    limb(ctx, shX, shY, shX + 26 * s, shY - 6 * s, 11 * s, d.dark);
    if (f.state === 'blockstun') {
      ctx.strokeStyle = 'rgba(127,183,255,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(shX + 30 * s, shY + 4 * s, 26 * s, -1.2, 1.2); ctx.stroke();
    }
  } else if (f.state === 'counter') {
    // Open ready stance, gold ring under the feet.
    ctx.strokeStyle = 'rgba(255,210,63,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 2, 46 * s, 8 * s, 0, 0, Math.PI * 2); ctx.stroke();
    limb(ctx, shX, shY, shX + 22 * s, shY + 22 * s, 11 * s, d.skin);
    limb(ctx, shX, shY, shX + 20 * s, shY - 18 * s, 11 * s, d.skin);
  } else if (f.state === 'attack' && isPunch) {
    const hx = shX + 16 * s + ext * 52 * s;
    const hy = shY - 6 * s - (f.moveKey === 'upper' ? ext * 34 * s : ext * 4 * s);
    limb(ctx, shX, shY, hx, hy, 11 * s, flash ? '#ffffff' : d.skin);
    limb(ctx, shX, shY, shX + 8 * s, shY + 24 * s, 11 * s, d.dark);
    drawWeapon(ctx, f, hx, hy, ext);
  } else if (f.state === 'attack' && f.moveKey === 'special2' && f.id === 'bima') {
    // Overhead chop: arm raised high, then down.
    const hy = shY - 30 * s - ext * 10 * s;
    limb(ctx, shX, shY, shX + 20 * s, hy, 11 * s, d.skin);
    drawWeapon(ctx, f, shX + 20 * s, hy, ext);
    limb(ctx, shX, shY, shX + 8 * s, shY + 24 * s, 11 * s, d.dark);
  } else if (f.state === 'win') {
    limb(ctx, shX, shY, shX + 10 * s, shY - 44 * s, 11 * s, d.skin);
    limb(ctx, shX, shY, shX + 22 * s, shY + 18 * s, 11 * s, d.dark);
  } else {
    // Guard: front arm up, back arm low.
    const sway = Math.sin(t * 0.08) * 2;
    limb(ctx, shX, shY, shX + 24 * s, shY + 6 * s + sway, 11 * s, d.skin);
    limb(ctx, shX, shY, shX + 14 * s, shY + 26 * s, 11 * s, d.dark);
    if (f.id === 'sinta' || f.id === 'bima') drawWeapon(ctx, f, shX + 14 * s, shY + 26 * s, 0);
  }
  // Head + silhouette item.
  circle(ctx, leanX, headY, 16 * s, flash ? '#ffffff' : d.skin);
  drawHeadItem(ctx, f, leanX, headY, s, t);
  ctx.restore();

  // Name tag under the fighter in training mode is drawn by the overlay.
}

// ---- HUD ----

function barColor(frac) {
  return frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffc93c' : '#ff4d4d';
}

function drawHealthBar(ctx, x, y, w, frac, dispFrac, flip) {
  ctx.fillStyle = PALETTE.barBack;
  ctx.fillRect(x, y, w, 26);
  // Trailing damage (white-yellow) eases toward the real value.
  ctx.fillStyle = '#ffe9a8';
  const dw = w * dispFrac;
  if (flip) ctx.fillRect(x + w - dw, y, dw, 26); else ctx.fillRect(x, y, dw, 26);
  ctx.fillStyle = barColor(frac);
  const rw = w * frac;
  if (flip) ctx.fillRect(x + w - rw, y, rw, 26); else ctx.fillRect(x, y, rw, 26);
  ctx.strokeStyle = PALETTE.hudEdge; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, 26);
}

function drawMeter(ctx, x, y, w, frac, flip) {
  ctx.fillStyle = PALETTE.meterBack;
  ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = frac >= 1 ? '#ffe27a' : PALETTE.meterFill;
  const rw = w * frac;
  if (flip) ctx.fillRect(x + w - rw, y, rw, 12); else ctx.fillRect(x, y, rw, 12);
  ctx.strokeStyle = 'rgba(245,215,110,0.7)'; ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, 12);
  if (frac >= 1) {
    ctx.fillStyle = '#1a140e'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SUPER READY', x + w / 2, y + 10);
  }
}

function drawPips(ctx, cx, y, won, total = 2) {
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < won ? '#ffd23f' : 'rgba(247,234,210,0.25)';
    ctx.beginPath(); ctx.arc(cx + (i - (total - 1) / 2) * 22, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f5d76e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx + (i - (total - 1) / 2) * 22, y, 7, 0, Math.PI * 2); ctx.stroke();
  }
}

export function drawHUD(ctx, m) {
  const { p1, p2 } = m;
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(p1.def.name.toUpperCase(), 40, 22);
  ctx.textAlign = 'right';
  ctx.fillText(p2.def.name.toUpperCase(), 1240, 22);
  // Health bars.
  drawHealthBar(ctx, 40, 30, 520, p1.hp / TUNE.maxHp, m.displayHp.p1 / TUNE.maxHp, false);
  drawHealthBar(ctx, 720, 30, 520, p2.hp / TUNE.maxHp, m.displayHp.p2 / TUNE.maxHp, true);
  // Timer.
  ctx.fillStyle = PALETTE.hudBg;
  ctx.beginPath(); ctx.arc(640, 43, 27, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.timerRing; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(640, 43, 27, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.max(0, Math.ceil(m.timer / 60))), 640, 52);
  // Semangat meters + labels (light text with a dark edge so they read on any sky).
  ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,12,8,0.85)';
  ctx.strokeText('SEMANGAT', 40, 72);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('SEMANGAT', 40, 72);
  ctx.textAlign = 'right';
  ctx.strokeText('SEMANGAT', 1240, 72);
  ctx.fillText('SEMANGAT', 1240, 72);
  drawMeter(ctx, 40, 76, 300, p1.meter / TUNE.maxMeter, false);
  drawMeter(ctx, 940, 76, 300, p2.meter / TUNE.maxMeter, true);
  // Round pips.
  drawPips(ctx, 300, 96, p1.roundsWon);
  drawPips(ctx, 980, 96, p2.roundsWon);
  // Round label.
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,12,8,0.85)';
  ctx.strokeText(`ROUND ${m.round}`, 640, 96);
  ctx.fillText(`ROUND ${m.round}`, 640, 96);
}

function drawSparks(ctx, m) {
  for (const s of m.sparks) {
    const life = s.life / s.maxLife;
    ctx.save();
    ctx.globalAlpha = life;
    ctx.translate(s.x, s.y);
    ctx.strokeStyle = s.color; ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + s.seed;
      const r = 34 + (1 - life) * 14; // big at the hit frame, then it blooms
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    circle(ctx, 0, 0, 8 + (1 - life) * 6, '#ffffff');
    circle(ctx, 0, 0, 5, '#fff2a8');
    ctx.restore();
  }
}

function drawProjectiles(ctx, m) {
  for (const pr of m.projectiles) {
    const g = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, 26);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, pr.color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pr.color;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, 9, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPopups(ctx, m) {
  ctx.textAlign = 'center';
  for (const p of m.popups) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / 40);
    ctx.font = 'bold 30px sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = '#1a140e';
    ctx.strokeText(p.text, p.x, p.y - p.t * 1.2);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y - p.t * 1.2);
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, m) {
  if (!m.banner) return;
  const b = m.banner;
  const pop = Math.min(1, b.t / 8);
  ctx.save();
  ctx.translate(640, 300);
  ctx.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
  ctx.globalAlpha = b.t > b.dur - 15 ? Math.max(0, (b.dur - b.t) / 15) : 1;
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 10; ctx.strokeStyle = '#1a140e';
  ctx.strokeText(b.text, 0, 0);
  ctx.fillStyle = b.text === 'K.O.' ? '#ff4d4d' : '#ffd23f';
  ctx.fillText(b.text, 0, 0);
  ctx.restore();
}

// ---- Menus ----

function button(ctx, m, x, y, w, h, label, sub, action, selected) {
  ctx.fillStyle = selected ? '#e8542f' : 'rgba(20,12,8,0.85)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = selected ? '#ffd23f' : '#f5d76e';
  ctx.lineWidth = selected ? 3 : 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#f7ead2';
  ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 38);
  if (sub) {
    ctx.fillStyle = '#c9a98a'; ctx.font = '16px sans-serif';
    ctx.fillText(sub, x + w / 2, y + 62);
  }
  m.buttons.push({ x, y, w, h, action });
}

export function drawTitle(ctx, m) {
  ctx.fillStyle = '#14100c';
  ctx.fillRect(0, 0, FIELD.W, FIELD.H);
  // Decorative stage wash.
  stageByIndex(0).draw(ctx, m.frame);
  ctx.fillStyle = 'rgba(10,6,4,0.55)';
  ctx.fillRect(0, 0, FIELD.W, FIELD.H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 110px sans-serif';
  ctx.lineWidth = 12; ctx.strokeStyle = '#1a140e';
  ctx.strokeText('PUSAKA', 640, 190);
  ctx.fillText('PUSAKA', 640, 190);
  ctx.fillStyle = '#f7ead2';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('DUEL PENDEKAR NUSANTARA', 640, 236);
  ctx.fillStyle = '#c9a98a';
  ctx.font = '18px sans-serif';
  ctx.fillText('4 fighters · 48 moves · 3 stages · best-of-3 rounds', 640, 272);
  const modes = [
    { label: 'VERSUS', sub: 'Local 2P — one keyboard', action: 'versus' },
    { label: 'ARCADE', sub: 'vs CPU ladder · 3 difficulties', action: 'arcade' },
    { label: 'TRAINING', sub: 'Free dummy · move list · frame data', action: 'training' },
  ];
  modes.forEach((md, i) => button(ctx, m, 240 + i * 280, 330, 260, 84, md.label, md.sub, md.action, m.titleSel === i));
  ctx.fillStyle = '#c9a98a'; ctx.font = '16px sans-serif';
  ctx.fillText('P1: A/D move · W jump · S block · F/G/H attacks · T special · Y super', 640, 470);
  ctx.fillText('P2: Arrows move · J/K/L attacks · U special · I super · F+G / J+K throw', 640, 496);
  ctx.fillText('Enter to confirm · Esc pause · M mute · R rematch', 640, 522);
  ctx.fillStyle = '#8a6a4a'; ctx.font = '14px sans-serif';
  ctx.fillText('Original fighters, stages and sounds — drawn and synthesized in code.', 640, 680);
}

function statBar(ctx, x, y, w, v, label) {
  ctx.fillStyle = '#c9a98a'; ctx.font = '13px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 11);
  ctx.fillStyle = '#2b1d16';
  ctx.fillRect(x + 62, y, w - 62, 10);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(x + 62, y, (w - 62) * (v / 5), 10);
}

export function drawSelect(ctx, m) {
  stageByIndex(m.stageIdx).draw(ctx, m.frame);
  ctx.fillStyle = 'rgba(10,6,4,0.6)';
  ctx.fillRect(0, 0, FIELD.W, FIELD.H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('PILIH PENDEKAR', 640, 70);
  ctx.fillStyle = '#c9a98a'; ctx.font = '17px sans-serif';
  const hint = m.mode === 'versus'
    ? 'P1: A/D to move, F to lock in · P2: ←/→ to move, J to lock in'
    : m.mode === 'arcade'
      ? 'Pick your fighter — the CPU ladder awaits · A/D to move, F to lock in'
      : 'Pick your fighter — the dummy waits · A/D to move, F to lock in';
  ctx.fillText(hint, 640, 100);
  const cardW = 280, gap = 20, x0 = (FIELD.W - (cardW * 4 + gap * 3)) / 2;
  FIGHTERS.forEach((fd, i) => {
    const x = x0 + i * (cardW + gap);
    const y = 130;
    const p1Here = m.sel.p1 === i, p2Here = m.mode === 'versus' && m.sel.p2 === i;
    ctx.fillStyle = 'rgba(20,12,8,0.88)';
    ctx.fillRect(x, y, cardW, 480);
    ctx.strokeStyle = p1Here ? '#ff4d4d' : p2Here ? '#4d8dff' : '#f5d76e';
    ctx.lineWidth = p1Here || p2Here ? 4 : 2;
    ctx.strokeRect(x, y, cardW, 480);
    // Portrait: the fighter, idle, drawn big. Map the fighter's feet
    // (fake.x, FIELD.GROUND) onto the card centre at feetY.
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, cardW, 480); ctx.clip();
    const fake = {
      id: fd.id, def: fd, x: x + cardW / 2, y: 0, facing: 1,
      state: 'idle', stateT: 0, moveKey: null, moveT: 0, walkAnim: 0,
      flash: 0, moves: {},
    };
    ctx.translate(x + cardW / 2, y + 250);
    ctx.scale(1.05, 1.05);
    ctx.translate(-fake.x, -FIELD.GROUND);
    drawFighter(ctx, fake, m.frame);
    ctx.restore();
    // Name + archetype + stats.
    ctx.textAlign = 'center';
    ctx.fillStyle = fd.color;
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText(fd.name.toUpperCase(), x + cardW / 2, y + 300);
    ctx.fillStyle = '#f7ead2'; ctx.font = '17px sans-serif';
    ctx.fillText(fd.title, x + cardW / 2, y + 328);
    ctx.fillStyle = '#c9a98a'; ctx.font = '14px sans-serif';
    const words = fd.desc.split(' ');
    let line = '', ly = y + 356;
    for (const w of words) {
      if ((line + ' ' + w).trim().length > 30) { ctx.fillText(line.trim(), x + cardW / 2, ly); ly += 18; line = w; }
      else line += ' ' + w;
    }
    ctx.fillText(line.trim(), x + cardW / 2, ly);
    statBar(ctx, x + 24, y + 404, cardW - 48, fd.stats.power, 'Power');
    statBar(ctx, x + 24, y + 424, cardW - 48, fd.stats.speed, 'Speed');
    statBar(ctx, x + 24, y + 444, cardW - 48, fd.stats.reach, 'Reach');
    statBar(ctx, x + 24, y + 464, cardW - 48, fd.stats.defense, 'Defense');
    // Player cursors.
    ctx.font = 'bold 18px sans-serif';
    if (p1Here) { ctx.fillStyle = '#ff4d4d'; ctx.fillText(m.sel.p1Locked ? 'P1 ✓' : 'P1', x + 40, y + 30); }
    if (p2Here) { ctx.fillStyle = '#4d8dff'; ctx.fillText(m.sel.p2Locked ? 'P2 ✓' : 'P2', x + cardW - 40, y + 30); }
    m.buttons.push({ x, y, w: cardW, h: 480, action: `pick:${i}` });
  });
  // Arcade difficulty row.
  if (m.mode === 'arcade') {
    ctx.fillStyle = '#f7ead2'; ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Difficulty:  ← →  ' + ['Mudah', 'Sedang', 'Sulit'][m.arcade.diff] + '  (1/2/3 keys work too)', 640, 650);
  }
}

export function drawTrainingOverlay(ctx, m) {
  const f = m.p1;
  ctx.fillStyle = 'rgba(12,8,6,0.82)';
  ctx.fillRect(24, 130, 330, 460);
  ctx.strokeStyle = '#f5d76e'; ctx.lineWidth = 2;
  ctx.strokeRect(24, 130, 330, 460);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`TRAINING — ${f.def.name.toUpperCase()}`, 40, 158);
  ctx.fillStyle = '#c9a98a'; ctx.font = '14px sans-serif';
  ctx.fillText('Startup / Active / Recovery / Dmg', 40, 180);
  ctx.font = '15px sans-serif';
  let y = 204;
  for (const key of MOVE_ORDER) {
    const mv = f.moves[key];
    const active = f.lastMove === key;
    if (active) { ctx.fillStyle = 'rgba(255,210,63,0.18)'; ctx.fillRect(32, y - 15, 314, 20); }
    ctx.fillStyle = active ? '#ffd23f' : '#f7ead2';
    ctx.fillText(mv.name, 40, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c9a98a';
    ctx.fillText(`${mv.startup} / ${mv.active} / ${mv.recovery} / ${mv.damage}`, 340, y);
    ctx.textAlign = 'left';
    y += 22;
  }
  ctx.fillStyle = '#c9a98a'; ctx.font = '14px sans-serif';
  ctx.fillText('R — reset positions · meter refills itself', 40, y + 12);
  // Dummy panel (right side).
  ctx.fillStyle = 'rgba(12,8,6,0.82)';
  ctx.fillRect(926, 130, 330, 120);
  ctx.strokeStyle = '#f5d76e'; ctx.strokeRect(926, 130, 330, 120);
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 18px sans-serif';
  ctx.fillText('DUMMY — ' + m.p2.def.name.toUpperCase(), 942, 158);
  ctx.fillStyle = '#c9a98a'; ctx.font = '14px sans-serif';
  ctx.fillText(`State: ${m.p2.state} · HP ${m.p2.hp}`, 942, 184);
  ctx.fillText('Stands still. Practice punishes:', 942, 206);
  ctx.fillText('whiff a heavy, then answer it.', 942, 228);
}

export function drawPause(ctx, m) {
  ctx.fillStyle = 'rgba(10,6,4,0.7)';
  ctx.fillRect(0, 0, FIELD.W, FIELD.H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 64px sans-serif';
  ctx.fillText('PAUSED', 640, 330);
  ctx.fillStyle = '#f7ead2'; ctx.font = '20px sans-serif';
  ctx.fillText('Esc / P — resume · M — mute · Q — quit to title', 640, 380);
}

export function drawMatchEnd(ctx, m) {
  ctx.fillStyle = 'rgba(10,6,4,0.55)';
  ctx.fillRect(0, 0, FIELD.W, FIELD.H);
  ctx.textAlign = 'center';
  const w = m.matchWinner;
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 72px sans-serif';
  ctx.fillText(w ? `${w.def.name.toUpperCase()} WINS!` : 'DRAW', 640, 280);
  ctx.fillStyle = '#f7ead2'; ctx.font = '22px sans-serif';
  if (m.mode === 'arcade' && m.champion) {
    ctx.fillText(`CHAMPION OF THE LADDER — all 4 fighters beaten in ${m.arcade.totalTime}s`, 640, 330);
  } else if (m.mode === 'arcade') {
    ctx.fillText(`Ladder: ${m.arcade.idx} of 4 beaten — ${m.arcade.idx >= 4 ? 'complete!' : 'next: ' + fighterById(m.arcade.ladder[m.arcade.idx]).name}`, 640, 330);
  } else {
    ctx.fillText(`${m.p1.def.name} ${m.p1.roundsWon} — ${m.p2.roundsWon} ${m.p2.def.name} · best-of-3`, 640, 330);
  }
  ctx.fillStyle = '#c9a98a'; ctx.font = '18px sans-serif';
  ctx.fillText('R — rematch · Esc — title screen', 640, 380);
  if (m.mode === 'arcade' && !m.champion) {
    button(ctx, m, 490, 420, 300, 64, 'NEXT FIGHT', '', 'arcadeNext', false);
  }
}

// ---- Main render entry ----

export function render(ctx, m) {
  ctx.clearRect(0, 0, FIELD.W, FIELD.H);
  m.buttons = [];
  const t = m.frame;
  if (m.screen === 'title') { drawTitle(ctx, m); return; }
  if (m.screen === 'select') { drawSelect(ctx, m); return; }

  // Fight screens: stage, fighters, HUD, effects.
  ctx.save();
  if (m.shake > 0.5) {
    const s = m.shake;
    ctx.translate(Math.sin(t * 1.7) * s * 0.6, Math.cos(t * 2.3) * s * 0.5);
  }
  stageByIndex(m.stageIdx).draw(ctx, t);
  if (m.p1) drawFighter(ctx, m.p1, t);
  if (m.p2) drawFighter(ctx, m.p2, t);
  drawProjectiles(ctx, m);
  drawSparks(ctx, m);
  ctx.restore();
  if (m.p1 && m.p2) drawHUD(ctx, m);
  drawPopups(ctx, m);
  drawBanner(ctx, m);
  if (m.mode === 'training' && m.screen === 'fight') drawTrainingOverlay(ctx, m);
  if (m.screen === 'pause') drawPause(ctx, m);
  if (m.screen === 'matchEnd') drawMatchEnd(ctx, m);
}

export { fighterById };
