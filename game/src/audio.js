// WebAudio-synthesized sound only: gamelan-style pentatonic plucks, hit thumps,
// block clinks, super sweeps. Zero audio files. Everything is guarded — a
// missing or suspended AudioContext just means silence, never a crash.
let ctx = null;
let muted = false;
let noiseBuf = null;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

// Call once from a user gesture (keydown / click) — browsers need it.
export function ensureAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* silence */ }
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  try {
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  } catch { /* silence */ }
}

function noise(dur, vol, filterFreq) {
  if (!ctx || muted || !noiseBuf) return;
  try {
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0); src.stop(t0 + dur + 0.02);
  } catch { /* silence */ }
}

// Pentatonic scale (C D E G A) — the gamelan-ish colour of the game.
const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];

export function pluck(step, vol = 0.16) {
  tone(PENTA[step % PENTA.length], 0.5, 'triangle', vol);
  tone(PENTA[step % PENTA.length] * 2.01, 0.22, 'sine', vol * 0.4);
}

// Round-start arpeggio, then the win jingle — both pentatonic plucks.
export function roundStartJingle() {
  [0, 2, 4, 5, 4, 2].forEach((s, i) => setTimeout(() => pluck(s, 0.18), i * 90));
}
export function winJingle() {
  [0, 2, 4, 2, 4, 5].forEach((s, i) => setTimeout(() => pluck(s, 0.2), i * 110));
}

export function sfx(name, weight = 1) {
  if (!ctx || muted) return;
  switch (name) {
    case 'hit':      // thump + noise burst; heavier hits thump lower and harder
      tone(90, 0.12, 'sine', 0.5 * weight / 2 + 0.15);
      noise(0.08, 0.25 * weight, 1800);
      break;
    case 'block':    // metallic clink
      tone(1240, 0.09, 'square', 0.10);
      tone(1860, 0.07, 'triangle', 0.08);
      break;
    case 'jump': tone(280, 0.16, 'sine', 0.10, 560); break;
    case 'dash': noise(0.10, 0.10, 900); break;
    case 'special': tone(180, 0.25, 'sawtooth', 0.12, 720); break;
    case 'super':   // rising saw sweep + noise wash
      tone(120, 0.5, 'sawtooth', 0.16, 1200);
      noise(0.4, 0.14, 2400);
      break;
    case 'projectile': tone(520, 0.2, 'sine', 0.12, 180); break;
    case 'throw': tone(70, 0.2, 'sine', 0.4); noise(0.12, 0.2, 700); break;
    case 'counter': tone(660, 0.12, 'square', 0.14); tone(990, 0.18, 'square', 0.12); break;
    case 'counterStance': tone(392, 0.3, 'triangle', 0.10); break;
    case 'ko':       // low boom
      tone(55, 0.6, 'sine', 0.55);
      noise(0.4, 0.25, 300);
      break;
    case 'roundWin': [0, 2, 4].forEach((s, i) => setTimeout(() => pluck(s, 0.16), i * 100)); break;
    case 'select': pluck(2, 0.14); break;
    default: break;
  }
}
