// The three stages. Each has a warm sky, two parallax background layers and a
// clean floor line — the palette never fights the sprites. Drawn with canvas
// shapes only; no image files.
import { FIELD } from './config.js';

function sky(ctx, top, mid, bottom) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.H);
  g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.W, FIELD.H);
}

function floor(ctx, color, line) {
  ctx.fillStyle = color;
  ctx.fillRect(0, FIELD.GROUND, FIELD.W, FIELD.H - FIELD.GROUND);
  ctx.fillStyle = line;
  ctx.fillRect(0, FIELD.GROUND - 2, FIELD.W, 4);
  // Stone seams.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = 40; x < FIELD.W; x += 130) ctx.fillRect(x, FIELD.GROUND + 26, 3, FIELD.H - FIELD.GROUND - 26);
}

function stupa(ctx, x, baseY, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 46 * s, baseY);
  ctx.lineTo(x - 30 * s, baseY - 70 * s);
  ctx.lineTo(x - 18 * s, baseY - 96 * s);
  ctx.lineTo(x + 18 * s, baseY - 96 * s);
  ctx.lineTo(x + 30 * s, baseY - 70 * s);
  ctx.lineTo(x + 46 * s, baseY);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(x, baseY - 108 * s, 14 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(x - 3 * s, baseY - 138 * s, 6 * s, 22 * s);
}

function gate(ctx, x, baseY, s, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 70 * s, baseY - 150 * s, 26 * s, 150 * s);
  ctx.fillRect(x + 44 * s, baseY - 150 * s, 26 * s, 150 * s);
  ctx.fillRect(x - 84 * s, baseY - 168 * s, 168 * s, 20 * s);
  ctx.fillRect(x - 60 * s, baseY - 196 * s, 120 * s, 16 * s);
  ctx.beginPath();
  ctx.moveTo(x - 46 * s, baseY - 212 * s); ctx.lineTo(x, baseY - 248 * s); ctx.lineTo(x + 46 * s, baseY - 212 * s);
  ctx.closePath(); ctx.fill();
}

function torch(ctx, x, baseY, t, s) {
  ctx.fillStyle = '#3a2a18';
  ctx.fillRect(x - 3 * s, baseY - 52 * s, 6 * s, 52 * s);
  const flick = Math.sin(t * 0.25 + x) * 4;
  ctx.fillStyle = '#ff9d00';
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, baseY - 52 * s);
  ctx.quadraticCurveTo(x + flick, baseY - 84 * s, x, baseY - 96 * s);
  ctx.quadraticCurveTo(x - flick, baseY - 84 * s, x + 9 * s, baseY - 52 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath(); ctx.arc(x, baseY - 62 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
}

export const STAGES = [
  {
    id: 'borobudur', name: 'Borobudur Dawn',
    draw(ctx, t) {
      sky(ctx, '#ff9a56', '#ffd9a0', '#8a5a3b');
      // Sun glow.
      const g = ctx.createRadialGradient(960, 190, 10, 960, 190, 260);
      g.addColorStop(0, 'rgba(255,236,180,0.9)'); g.addColorStop(1, 'rgba(255,236,180,0)');
      ctx.fillStyle = g; ctx.fillRect(640, 0, 640, 480);
      // Far stupas (parallax layer 1), near stupas (layer 2).
      for (let i = 0; i < 5; i++) stupa(ctx, 120 + i * 260, 470, 0.8, 'rgba(122,74,43,0.55)');
      for (let i = 0; i < 3; i++) stupa(ctx, 40 + i * 560, 560, 1.35, 'rgba(94,54,30,0.85)');
      // Drifting mist.
      ctx.fillStyle = 'rgba(255,220,180,0.20)';
      for (let i = 0; i < 4; i++) {
        const mx = ((t * 0.12 + i * 330) % 1400) - 60;
        ctx.beginPath(); ctx.ellipse(mx, 520 + i * 18, 190, 16, 0, 0, Math.PI * 2); ctx.fill();
      }
      floor(ctx, '#6b4a33', '#8a6a4a');
    },
  },
  {
    id: 'jakarta', name: 'Jakarta Rooftop Rain',
    draw(ctx, t) {
      sky(ctx, '#0e1a3a', '#1c3a6e', '#2a4a6e');
      // Skyline windows (cool blue, fighters lit warm against it).
      for (let i = 0; i < 9; i++) {
        const bx = 30 + i * 140, bh = 150 + ((i * 67) % 130);
        ctx.fillStyle = '#0a1226';
        ctx.fillRect(bx, 470 - bh, 110, bh);
        ctx.fillStyle = 'rgba(255,214,120,0.75)';
        for (let wy = 0; wy < 5; wy++) for (let wx = 0; wx < 4; wx++) {
          if ((i * 7 + wy * 3 + wx) % 3 === 0) ctx.fillRect(bx + 12 + wx * 24, 470 - bh + 16 + wy * 26, 12, 16);
        }
      }
      // Neon signs.
      ctx.fillStyle = '#ff4d6d'; ctx.fillRect(180, 300, 90, 26);
      ctx.fillStyle = '#22d3ee'; ctx.fillRect(980, 260, 110, 26);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(560, 330, 80, 22);
      // Rain streaks (deterministic from the frame counter).
      ctx.strokeStyle = 'rgba(180,210,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 70; i++) {
        const rx = (i * 173 + t * 3) % 1320 - 20;
        const ry = (i * 97 + t * 14) % 560;
        ctx.moveTo(rx, ry); ctx.lineTo(rx - 6, ry + 22);
      }
      ctx.stroke();
      floor(ctx, '#232a3a', '#3d4a63');
    },
  },
  {
    id: 'bali', name: 'Bali Temple Dusk',
    draw(ctx, t) {
      sky(ctx, '#2a1050', '#6b2d6e', '#c96a3b');
      // Carved gates, far and near.
      gate(ctx, 200, 480, 0.8, 'rgba(46,20,60,0.7)');
      gate(ctx, 1080, 480, 0.8, 'rgba(46,20,60,0.7)');
      gate(ctx, 90, 570, 1.25, '#241233');
      gate(ctx, 1190, 570, 1.25, '#241233');
      // Torches with flickering flames.
      torch(ctx, 320, FIELD.GROUND, t, 1);
      torch(ctx, 960, FIELD.GROUND, t + 40, 1);
      torch(ctx, 640, FIELD.GROUND, t + 80, 0.8);
      // Fireflies / embers.
      ctx.fillStyle = 'rgba(255,210,110,0.8)';
      for (let i = 0; i < 24; i++) {
        const ex = (i * 211 + Math.sin(t * 0.05 + i) * 30 + 1280) % 1280;
        const ey = 300 + ((i * 53) % 200) + Math.cos(t * 0.07 + i) * 12;
        ctx.fillRect(ex, ey, 3, 3);
      }
      floor(ctx, '#4a2f45', '#7a4a68');
    },
  },
];

export function stageByIndex(i) { return STAGES[i % STAGES.length]; }
