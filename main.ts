// Ember Caldera — hands the finished game in.
//
// The game itself lives in game/ as plain static files (index.html plus its
// ES modules, no build step, no network). This program is only the courier:
// it copies game/ and screenshots/ from beside itself into the output
// directory and writes dossier.json there with the vendored make.fun
// library, so the judge reads exactly the files a player would open.
//
// In the grader the output directory is /output, a mount whose parent is
// read-only, so we never delete the directory itself — we clear what is
// inside it and write fresh. Outside the grader, MAKEFUN_OUTPUT_DIR stands
// in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, mirrored so a local run refuses what the gate would:
// at most four screenshots of 256 KiB, game/ within 993 entries and 48 MiB,
// paths within 1000 bytes, and a dossier text budget of 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function clearContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

function handIn(): void {
  clearContents(out);
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`ember-caldera: game, screenshots and dossier.json (${dossier.length} bytes) written to ${out}`);
}

try {
  handIn();
} catch (err) {
  console.error(`ember-caldera: hand-in refused: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
