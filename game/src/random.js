// Seeded RNG (mulberry32). The combat sim and the screenshot scenes draw only from
// here, never from Math.random, so a fixed seed always replays the same match.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer in [0, n). Deterministic for a given rng.
export function rngInt(rng, n) {
  return Math.floor(rng() * n);
}

// Pick one element of an array, deterministically.
export function rngPick(rng, arr) {
  return arr[rngInt(rng, arr.length)];
}

// A stable hash of a string, for turning shot names into seeds.
export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
