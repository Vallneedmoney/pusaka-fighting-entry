// PUSAKA boot: 60 Hz fixed-step loop, live play and deterministic ?shot= mode.
// In shot mode the scene is simulated synchronously and rendered once, so a
// headless screenshot always catches the same frame.
import { Input } from './input.js';
import { createWorld, update } from './world.js';
import { render } from './render.js';
import { setupShot } from './shots.js';
import { ensureAudio } from './audio.js';
import { hashSeed } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = params.get('seed') ? parseInt(params.get('seed'), 10) : hashSeed(shot || 'pusaka');

const world = createWorld(seed);
const input = new Input(canvas);

if (shot) {
  // Deterministic scene: simulate, render one frame, stop.
  const shotWorld = setupShot(shot, seed);
  render(ctx, shotWorld);
  window.__shotDone = true;
} else {
  // Live play: unlock audio on the first gesture, then run the fixed loop.
  const unlock = () => ensureAudio();
  window.addEventListener('keydown', unlock, { once: true });
  canvas.addEventListener('click', unlock, { once: true });
  let last = performance.now();
  let acc = 0;
  const STEP = 1000 / 60;
  function loop(now) {
    acc += Math.min(250, now - last);
    last = now;
    let steps = 0;
    while (acc >= STEP && steps < 4) {
      update(world, input, null);
      acc -= STEP;
      steps++;
    }
    if (steps === 4) acc = 0; // drop backlog rather than spiral
    render(ctx, world);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
