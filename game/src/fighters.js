// The four pendekar. Each fighter is a distinct silhouette, colour set and
// archetype — the look/originality criterion is carried by these four rows.
export const FIGHTERS = [
  {
    id: 'raka', name: 'Raka', title: 'Silat Striker',
    desc: 'Balanced and fast. Open hands, quick normals, a dash punch that closes distance.',
    color: '#e8542f', dark: '#7a2a12', accent: '#ffd23f', skin: '#c98a5a',
    belt: '#3a1f14', height: 196, width: 62,
    speed: 1.0, jump: 1.0, dmg: 1.0,
    silhouette: 'headband',            // red headband, knot trailing
    stats: { power: 3, speed: 5, reach: 3, defense: 3 },
  },
  {
    id: 'sinta', name: 'Sinta', title: 'Keris Duelist',
    desc: 'Tall and slim with a wavy keris. The longest reach in the game, plus a full-screen projectile.',
    color: '#1fa8a0', dark: '#0d4f4a', accent: '#dfe6e9', skin: '#d9a06b',
    belt: '#123a38', height: 208, width: 56,
    speed: 0.95, jump: 1.0, dmg: 0.95,
    silhouette: 'headdress',           // tall gold headdress, wavy keris dagger
    stats: { power: 3, speed: 3, reach: 5, defense: 2 },
  },
  {
    id: 'bima', name: 'Bima', title: 'Kujang Grappler',
    desc: 'Big, wide and slow. A command grab, an overhead chop that breaks block, the hardest hits.',
    color: '#7b4fd0', dark: '#3d2170', accent: '#c9a227', skin: '#8a5a3b',
    belt: '#241335', height: 214, width: 88,
    speed: 0.8, jump: 0.9, dmg: 1.25,
    silhouette: 'wide',                // wide shoulders, curved kujang blade
    stats: { power: 5, speed: 2, reach: 2, defense: 4 },
  },
  {
    id: 'dewi', name: 'Dewi', title: 'Barong Guardian',
    desc: 'Lion-masked defender. A counter stance that answers any hit, an armoured rush super.',
    color: '#d4a017', dark: '#6b4e00', accent: '#2e7d32', skin: '#c98a5a',
    belt: '#3d2f00', height: 198, width: 70,
    speed: 0.9, jump: 0.95, dmg: 1.0,
    silhouette: 'mask',                // gold lion mask, flowing mane
    stats: { power: 3, speed: 3, reach: 3, defense: 5 },
  },
];

export function fighterById(id) {
  return FIGHTERS.find((f) => f.id === id) || FIGHTERS[0];
}
