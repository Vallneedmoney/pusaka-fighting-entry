// Combat core: hit resolution, block, throw, counter-hit, Semangat meter,
// rounds, timer, hitstop, KO slow-mo. Pure fixed-step logic — no DOM, no audio
// objects; effects go out through the `fx` callbacks the world supplies.
import { TUNE, FIELD } from './config.js';
import { fighterById } from './fighters.js';
import { moveTable } from './moves.js';

export function makeFighter(fighterId, x, facing, isCPU) {
  const def = fighterById(fighterId);
  return {
    id: fighterId, def, moves: moveTable(fighterId),
    x, y: 0, vx: 0, vy: 0, facing, isCPU: !!isCPU,
    hp: TUNE.maxHp, meter: 0,
    state: 'idle', stateT: 0, stunFrames: 0,
    moveKey: null, moveT: 0, hitsLanded: 0, lastHitFrame: -99,
    blocking: false, crouching: false, invuln: 0, armor: 0,
    roundsWon: 0, walkAnim: 0, idleT: 0, flash: 0, lastMove: null,
    ai: null,
  };
}

export function resetFighter(f, x, facing) {
  f.x = x; f.y = 0; f.vx = 0; f.vy = 0; f.facing = facing;
  f.hp = TUNE.maxHp; f.state = 'idle'; f.stateT = 0; f.stunFrames = 0;
  f.moveKey = null; f.moveT = 0; f.hitsLanded = 0;
  f.blocking = false; f.crouching = false; f.invuln = 0; f.armor = 0; f.flash = 0;
}

const NEUTRAL = ['idle', 'walk', 'crouch', 'block'];
const BUSY = ['attack', 'hitstun', 'blockstun', 'ko', 'down', 'win', 'grabbed', 'counter', 'dash'];

function awayFrom(f, opp) { return opp.x > f.x ? 'left' : 'right'; }

function gainMeter(f, n) { f.meter = Math.min(TUNE.maxMeter, f.meter + n); }

function startMove(f, key, fx) {
  const mv = f.moves[key];
  // Dewi's counter stance is a state, not an attack animation.
  if (key === 'special2' && f.id === 'dewi') {
    f.state = 'counter'; f.stateT = 0; f.moveKey = key; f.moveT = 0;
    f.lastMove = key;
    fx.sfx('counterStance', 1);
    return;
  }
  f.state = 'attack'; f.stateT = 0; f.moveKey = key; f.moveT = 0;
  f.hitsLanded = 0; f.lastHitFrame = -99; f.lastMove = key;
  if (mv.advance) f.vx = mv.advance * 0.12 * f.facing;
  if (key === 'super') { f.meter = 0; f.armor = key === 'super' && f.id === 'dewi' ? 1 : 0; fx.sfx('super', 3); fx.shake(4); }
  else if (key === 'special1' || key === 'special2') fx.sfx('special', 2);
}

// One fighter's neutral-state decisions from an intent.
function actNeutral(f, opp, it, m, fx) {
  const dir = awayFrom(f, opp);
  const holdingBack = (dir === 'left' && it.left) || (dir === 'right' && it.right);
  const holdingFwd = (dir === 'left' && it.right) || (dir === 'right' && it.left);

  // Dash (double-tap direction).
  if (it.dash) {
    f.state = 'dash'; f.stateT = 0;
    f.vx = TUNE.dashSpeed * it.dash;
    if (it.dash !== f.facing) f.invuln = TUNE.backdashInvuln; // backdash: frames 1-4 invulnerable
    fx.sfx('dash', 1);
    return;
  }
  // Block: hold the block key. Blocks mid and low; an overhead breaks block.
  if (it.block && f.y === 0) {
    f.state = 'block'; f.stateT = 0; f.blocking = true;
    // Crouch attack: block held + light.
    if (it.light) { startMove(f, 'crouchAtk', fx); return; }
    return;
  }
  f.blocking = false;
  // Attacks, highest priority first.
  if (it.throw) { startMove(f, 'throw', fx); return; }
  if (it.super && f.meter >= TUNE.maxMeter) { startMove(f, 'super', fx); return; }
  if (it.special2) { startMove(f, 'special2', fx); return; }
  if (it.special) { startMove(f, 'special1', fx); return; }
  if (it.upper) { startMove(f, 'upper', fx); return; }
  if (it.heavy) { startMove(f, 'heavy', fx); return; }
  if (it.medium) { startMove(f, 'medium', fx); return; }
  if (it.light) { startMove(f, 'light', fx); return; }
  // Jump.
  if (it.jump && f.y === 0) {
    f.state = 'jump'; f.stateT = 0; f.vy = TUNE.jumpVel * f.def.jump;
    f.vx = (it.left ? -1 : 0) + (it.right ? 1 : 0);
    f.vx *= TUNE.walkSpeed * 0.6 * f.def.speed;
    fx.sfx('jump', 1);
    return;
  }
  // Walk.
  if (it.left || it.right) {
    f.state = 'walk'; f.stateT = 0;
    f.vx = ((it.right ? 1 : 0) - (it.left ? 1 : 0)) * TUNE.walkSpeed * f.def.speed;
    f.walkAnim += 0.22;
    return;
  }
  f.state = 'idle'; f.stateT = 0; f.vx = 0; f.idleT++;
}

// Air attack: any attack press while airborne becomes a jump attack.
function actAir(f, it, fx) {
  if (it.light || it.medium || it.heavy || it.special) {
    startMove(f, 'jumpAtk', fx);
  }
}

// Resolve one attack's active frames against the defender.
function resolveAttack(att, def, mv, m, fx) {
  const dx = Math.abs(att.x - def.x);
  const reach = mv.range + def.def.width / 2;
  if (dx > reach) return;                       // whiffed: out of range
  if (def.invuln > 0 || def.state === 'ko' || def.state === 'down' || def.state === 'grabbed') return;
  if (def.y > 12 && mv.height !== 'high' && att.moveKey !== 'jumpAtk') return; // jumped over a ground move
  if (att.y > 12 && def.y === 0 && mv.height === 'low') return; // low whiffs a standing foe from the air

  // Dewi's counter stance catches a strike and answers it.
  if (def.state === 'counter' && mv.kind === 'strike') {
    def.state = 'idle'; def.stateT = 0;
    applyHit(def, att, { damage: 140, hitstop: 8, blockstun: 14, height: 'mid', kind: 'strike' }, m, fx, true);
    fx.popup('COUNTER!', att.x, FIELD.GROUND - 260, '#ffd23f');
    fx.sfx('counter', 3);
    return;
  }
  // Armoured super absorbs one hit and keeps going.
  if (def.armor > 0 && mv.kind === 'strike') {
    def.armor--;
    fx.spark(def.x, FIELD.GROUND - 130, '#c9a227', 6);
    fx.sfx('block', 2);
    return;
  }
  // Grab: beats block, loses to jump and backdash.
  if (mv.kind === 'grab') {
    if (def.y > 0 || def.state === 'dash') return; // jumped or backdashed away
    applyHit(att, def, mv, m, fx, false);
    def.state = 'down'; def.stateT = 0;
    fx.sfx('throw', 3);
    return;
  }
  // Block: hold the block key, grounded, not in an attack. Overhead breaks block.
  const blocking = def.blocking && def.y === 0 && NEUTRAL.includes(def.state) || def.state === 'block';
  if (blocking && mv.height !== 'overhead') {
    const chip = Math.max(1, Math.round(mv.damage * TUNE.chipRate * att.def.dmg));
    def.hp = Math.max(1, def.hp - chip);         // chip never KOs
    def.state = 'blockstun'; def.stateT = 0;
    def.stunFrames = mv.blockstun;
    def.vx = TUNE.blockPushback * att.facing;
    gainMeter(att, TUNE.meterOnBlock); gainMeter(def, TUNE.meterOnBlock);
    fx.spark(def.x - def.facing * 30, FIELD.GROUND - 130, '#7fb7ff', 8);
    fx.sfx('block', 2);
    return;
  }
  // Clean hit — counter-hit if the defender was in an attack's startup.
  const counter = def.state === 'attack' && def.moveKey && def.moveT < def.moves[def.moveKey].startup;
  applyHit(att, def, mv, m, fx, counter);
}

function applyHit(att, def, mv, m, fx, counter) {
  let dmg = Math.round(mv.damage * att.def.dmg * (counter ? TUNE.counterMul : 1));
  def.hp = Math.max(0, def.hp - dmg);
  def.state = 'hitstun'; def.stateT = 0;
  def.stunFrames = 12 + mv.hitstop; // heavier hits stun longer: punish windows
  def.vx = TUNE.pushback * att.facing;
  def.flash = 4;
  m.hitstop = mv.hitstop + (counter ? TUNE.counterHitstop : 0);
  gainMeter(att, TUNE.meterOnHit); gainMeter(def, TUNE.meterOnHurt);
  fx.spark(def.x - def.facing * 20, FIELD.GROUND - 140, '#fff2a8', 12);
  fx.sfx('hit', mv.hitstop >= 7 ? 3 : mv.hitstop >= 5 ? 2 : 1);
  if (counter) fx.popup('COUNTER', def.x, FIELD.GROUND - 280, '#ffd23f');
  if (mv.damage >= 120) fx.shake(3);
}

// Step one fighter through a frame. `getIntent` returns the intent for that side.
function stepFighter(f, opp, m, getIntent, fx) {
  if (f.flash > 0) f.flash--;
  if (f.invuln > 0) f.invuln--;
  f.stateT++;

  if (f.state === 'attack') {
    const mv = f.moves[f.moveKey];
    f.moveT++;
    // Projectile specials fire once, at the first active frame.
    if (mv.kind === 'projectile' && f.moveT === mv.startup + 1 && f.hitsLanded === 0) {
      f.hitsLanded = 1;
      m.projectiles.push({
        x: f.x + f.facing * 46, y: FIELD.GROUND - 128, vx: f.facing * mv.proj,
        owner: f, damage: mv.damage, hitstop: mv.hitstop, blockstun: mv.blockstun,
        color: f.id === 'sinta' ? '#9fe8e0' : '#ffd23f',
      });
      fx.sfx('projectile', 2);
    }
    // Melee hit checks during the active window (multi-hit re-hits every 6
    // frames, up to the move's hit count).
    const inActive = f.moveT > mv.startup && f.moveT <= mv.startup + mv.active;
    if (inActive && mv.kind !== 'projectile' && f.hitsLanded < (mv.hits || 1) && f.moveT - f.lastHitFrame >= 6) {
      const before = opp.hp;
      resolveAttack(f, opp, mv, m, fx);
      if (opp.hp < before || opp.state === 'blockstun') {
        f.hitsLanded++;
        f.lastHitFrame = f.moveT;
      }
    }
    if (f.moveT >= mv.startup + mv.active + mv.recovery) {
      f.state = 'idle'; f.stateT = 0; f.moveKey = null; f.vx = 0; f.armor = 0;
    }
    return;
  }

  if (f.state === 'hitstun' || f.state === 'blockstun') {
    const stun = f.stunFrames || (f.state === 'hitstun' ? 18 : 10);
    if (f.stateT >= stun) { f.state = 'idle'; f.stateT = 0; f.vx = 0; f.stunFrames = 0; }
    return;
  }
  if (f.state === 'dash') {
    if (f.stateT >= TUNE.dashFrames) { f.state = 'idle'; f.stateT = 0; f.vx = 0; }
    return;
  }
  if (f.state === 'counter') { if (f.stateT >= 40) { f.state = 'idle'; f.stateT = 0; } return; }
  if (f.state === 'down') { if (f.stateT >= 40) { f.state = 'idle'; f.stateT = 0; } return; }
  if (f.state === 'ko' || f.state === 'win') return;

  // Neutral or airborne: read the intent.
  const it = getIntent(f);
  if (f.y > 0 || f.state === 'jump') {
    actAir(f, it, fx);
    // Air control.
    if (f.state === 'jump') f.vx = ((it.right ? 1 : 0) - (it.left ? 1 : 0)) * TUNE.walkSpeed * 0.55 * f.def.speed;
    return;
  }
  actNeutral(f, opp, it, m, fx);
}

// Physics + facing + push-apart, after both fighters decided.
function stepPhysics(m) {
  const { p1, p2 } = m;
  for (const f of [p1, p2]) {
    if (f.y > 0 || f.vy > 0) {
      f.vy -= TUNE.gravity;
      f.y += f.vy;
      if (f.y <= 0) {
        f.y = 0; f.vy = 0;
        if (f.state === 'jump' || f.state === 'attack') {
          if (f.state === 'jump') { f.state = 'idle'; f.stateT = 0; }
          if (f.state === 'attack' && f.moveKey === 'jumpAtk') { f.state = 'idle'; f.stateT = 0; f.moveKey = null; }
        }
      }
    }
    f.x += f.vx;
    // Friction for knockback / dash decay.
    if (f.state === 'hitstun' || f.state === 'blockstun') f.vx *= 0.82;
    if (f.state === 'attack') f.vx *= 0.9;
    f.x = Math.max(FIELD.LEFT, Math.min(FIELD.RIGHT, f.x));
  }
  // Face each other when both are grounded and neutral.
  if (p1.y === 0 && p2.y === 0 && NEUTRAL.includes(p1.state) && NEUTRAL.includes(p2.state)) {
    p1.facing = p2.x >= p1.x ? 1 : -1;
    p2.facing = p1.x >= p2.x ? 1 : -1;
  }
  // Push apart on overlap.
  const minDist = (p1.def.width + p2.def.width) / 2 * 0.8;
  const dx = p2.x - p1.x;
  if (Math.abs(dx) < minDist && p1.y === 0 && p2.y === 0) {
    const push = (minDist - Math.abs(dx)) / 2 * (dx >= 0 ? 1 : -1);
    p1.x = Math.max(FIELD.LEFT, p1.x - push);
    p2.x = Math.min(FIELD.RIGHT, p2.x + push);
  }
}

function stepProjectiles(m, fx) {
  for (const pr of m.projectiles) {
    pr.x += pr.vx;
    const target = pr.owner === m.p1 ? m.p2 : m.p1;
    if (Math.abs(pr.x - target.x) < 52 && target.y < 40 && target.state !== 'ko' && target.state !== 'down') {
      const mv = { damage: pr.damage, hitstop: pr.hitstop, blockstun: pr.blockstun, height: 'mid', kind: 'projectile' };
      const blocking = target.blocking && target.y === 0;
      if (blocking) {
        const chip = Math.max(1, Math.round(pr.damage * TUNE.chipRate));
        target.hp = Math.max(1, target.hp - chip);
        target.state = 'blockstun'; target.stateT = 0;
        target.stunFrames = pr.blockstun;
        gainMeter(pr.owner, TUNE.meterOnBlock); gainMeter(target, TUNE.meterOnBlock);
        fx.spark(target.x, FIELD.GROUND - 130, '#7fb7ff', 8);
        fx.sfx('block', 2);
      } else {
        applyHit(pr.owner, target, mv, m, fx, false);
      }
      pr.dead = true;
    }
    if (pr.x < 0 || pr.x > FIELD.W) pr.dead = true;
  }
  m.projectiles = m.projectiles.filter((p) => !p.dead);
}

// One fixed step of the match. `getIntent(f)` returns the intent for fighter f.
// Returns 'fight' | 'roundOver' | 'matchOver'.
export function stepMatch(m, getIntent, fx) {
  m.frame++;
  if (m.hitstop > 0) { m.hitstop--; return 'fight'; }
  if (m.slowmo > 0) { m.slowmo--; if (m.slowmo === 0) m.roundOverAt = m.frame + 40; return 'fight'; }

  // Timer.
  if (m.phase === 'fight') {
    m.timer--;
    if (m.timer <= 0) {
      endRound(m, m.p1.hp === m.p2.hp ? null : (m.p1.hp > m.p2.hp ? m.p1 : m.p2), fx, true);
      return 'roundOver';
    }
  }

  stepFighter(m.p1, m.p2, m, getIntent, fx);
  stepFighter(m.p2, m.p1, m, getIntent, fx);
  stepPhysics(m);
  stepProjectiles(m, fx);

  // KO check.
  if (m.phase === 'fight') {
    const p1ko = m.p1.hp <= 0, p2ko = m.p2.hp <= 0;
    if (p1ko || p2ko) {
      const winner = p1ko && p2ko ? null : (p1ko ? m.p2 : m.p1);
      const loser = p1ko && p2ko ? null : (p1ko ? m.p1 : m.p2);
      if (loser) { loser.state = 'ko'; loser.stateT = 0; loser.vx = 0; }
      if (winner) { winner.state = 'win'; winner.stateT = 0; winner.vx = 0; }
      m.slowmo = TUNE.koSlowmo;
      m.banner = { text: 'K.O.', t: 0, dur: 90 };
      m.shake = 8;
      fx.sfx('ko', 3);
      m.pendingWinner = winner;
      m.phase = 'ko';
      return 'fight';
    }
  }
  if (m.phase === 'ko' && m.frame >= (m.roundOverAt || Infinity)) {
    endRound(m, m.pendingWinner, fx, false);
    return 'roundOver';
  }
  return 'fight';
}

function endRound(m, winner, fx, timeout) {
  m.phase = 'roundEnd';
  m.roundEndAt = m.frame + TUNE.roundEndDelay;
  if (!winner) {
    m.banner = { text: 'DRAW', t: 0, dur: 90 };
    m.roundWinner = null;
  } else {
    winner.roundsWon++;
    m.roundWinner = winner;
    m.banner = { text: timeout ? 'TIME UP' : `ROUND ${m.round} — ${winner.def.name.toUpperCase()} WINS`, t: 0, dur: 90 };
    fx.sfx('roundWin', 2);
  }
}
