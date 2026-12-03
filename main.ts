// Lumen Night GP — entrypoint.
//
// Copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR and writes
// dossier.json with the kit's buildDossier, byte for byte. Never touches
// the output directory itself, only the entries inside it.
//
// Run: MAKEFUN_OUTPUT_DIR=/output node main.ts

import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const ROOT = dirname(fileURLToPath(import.meta.url));
const GAME_SRC = join(ROOT, 'game');
const SHOTS_SRC = join(ROOT, 'screenshots');

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

/** Recursively make a tree writable: directories 0o755, files 0o644. Symlinks are skipped entirely. */
function makeWritable(path: string): void {
  const st = lstatSync(path);
  if (st.isSymbolicLink()) return;
  if (st.isDirectory()) {
    chmodSync(path, 0o755);
    for (const entry of readdirSync(path)) makeWritable(join(path, entry));
  } else if (st.isFile()) {
    chmodSync(path, 0o644);
  }
}

/** Clear only the entries inside `dir` (never the directory itself). */
function clearInside(dir: string): void {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const st = lstatSync(path);
    if (st.isSymbolicLink()) {
      rmSync(path, { force: true });
    } else {
      makeWritable(path);
      rmSync(path, { recursive: true, force: true });
    }
  }
}

/** Copy a directory tree recursively, skipping symlinks. Directories 0o755, files 0o644. Returns the file count. */
function copyTree(src: string, dest: string): number {
  mkdirSync(dest, { recursive: true, mode: 0o755 });
  chmodSync(dest, 0o755);
  let files = 0;
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      files += copyTree(from, to);
    } else if (entry.isFile()) {
      copyFileSync(from, to);
      chmodSync(to, 0o644);
      files++;
    }
  }
  return files;
}

/** Count the regular files under a directory tree (no symlink following). */
function countFiles(dir: string): number {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) n += countFiles(join(dir, entry.name));
    else if (entry.isFile()) n++;
  }
  return n;
}

function main(): void {
  const out = process.env.MAKEFUN_OUTPUT_DIR;
  if (out === undefined || out === '') {
    fail('MAKEFUN_OUTPUT_DIR is not set');
  }
  const OUT: string = out;

  try {
    // Never remove, rename, recreate or chmod OUT itself: only its entries.
    if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
    clearInside(OUT);

    const gameFiles = copyTree(GAME_SRC, join(OUT, 'game'));
    const shotFiles = copyTree(SHOTS_SRC, join(OUT, 'screenshots'));

    // The dossier, byte for byte as the kit writes it: no re-encoding, no trimming.
    const dossier = buildDossier(OUT, {
      text_max_bytes: 163840,
      screenshots: { max: 4, max_bytes: 262144 },
      game_max_files: 993,
      game_max_bytes: 50331648,
      game_path_max_bytes: 1000,
    });
    const dossierPath = join(OUT, 'dossier.json');
    writeFileSync(dossierPath, dossier);
    chmodSync(dossierPath, 0o644);

    console.log(`dossier.json: ${dossier.length} bytes`);
    console.log(`game files: ${gameFiles}`);
    console.log(`screenshots: ${shotFiles}`);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
}

main();
