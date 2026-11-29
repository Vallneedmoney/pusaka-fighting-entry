// PUSAKA hand-in program (Node 22, standard library only): copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json
// with the vendored make.fun library. Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// rest refuse an entry the scorer would refuse (too many or too big
// screenshots; too many files or bytes in game/; a path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one so a local run
  // shows the whole list before the entry is ever submitted.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal report: every rule buildDossier would refuse, one line each ----

function walkTree(root: string, rel: string, seen: { files: string[]; dirs: string[]; problems: string[] }): void {
  let entries;
  try {
    entries = readdirSync(join(root, rel), { withFileTypes: true });
  } catch {
    seen.problems.push(`dossier: ${rel || 'game/'} cannot be read`);
    return;
  }
  for (const e of entries) {
    const path = rel ? `${rel}/${e.name}` : e.name;
    if (Buffer.byteLength(path) > 1000) seen.problems.push(`dossier cap: game/${path} is a path over 1000 bytes`);
    if (e.isDirectory()) { seen.dirs.push(path); walkTree(root, path, seen); }
    else if (e.isFile()) seen.files.push(path);
    else seen.problems.push(`dossier: game/${path} is a link or special file (game/ holds plain files only)`);
  }
}

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing');
  else {
    const seen = { files: [] as string[], dirs: [] as string[], problems: [] as string[] };
    walkTree(gameDir, '', seen);
    found.push(...seen.problems);
    const entries = seen.files.length + seen.dirs.length;
    if (entries > caps.game_max_files) found.push(`dossier cap: game/ has ${entries} files and directories (max ${caps.game_max_files})`);
    const bytes = seen.files.reduce((sum, f) => sum + lstatSync(join(gameDir, f)).size, 0);
    if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/ files come to ${bytes} bytes (max ${caps.game_max_bytes})`);
    const index = seen.files.find((f) => f === 'index.html');
    if (!index) found.push('dossier: game/index.html is missing');
    else if (lstatSync(join(gameDir, 'index.html')).size > 1048576) found.push('dossier cap: game/index.html is over 1 MiB');
  }
  const shotsDir = join(dir, 'screenshots');
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!existsSync(shotsDir)) found.push('dossier: screenshots/ is missing');
  else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > caps.screenshots.max) found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name} has a bad name`);
      if (lstatSync(path).size > caps.screenshots.max_bytes) found.push(`dossier cap: screenshots/${name} is over 256 KiB`);
      const head = readFileSync(path).subarray(0, 8);
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
