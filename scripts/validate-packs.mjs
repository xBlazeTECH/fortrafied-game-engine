#!/usr/bin/env node
/**
 * Content pack CI gate. SPEC.md §8.4.
 *
 * An invalid pack should fail the build, not the booth.
 *
 * Validates every JSON pack in content/ and public/content/, and checks that
 * the two stay in sync — a pack bundled for the offline build but missing
 * from the runtime manifest (or vice versa) means the two deployment targets
 * would show different games, which is exactly the kind of drift nobody
 * notices until an attendee is standing there.
 */

import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = path.join(ROOT, 'content');
const PUBLIC_DIR = path.join(ROOT, 'public', 'content');
/** Alternate configurations of a shipped game — not loaded by default, but
 *  validated so a swap-in at a booth can't be the first time anyone tries. */
const VARIANTS_DIR = path.join(ROOT, 'content', 'variants');

const { validatePack } = await import('../lib/engine/schema.ts');

const C = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
};

let errorCount = 0;
let warningCount = 0;

async function jsonFilesIn(dir) {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir);
  return entries.filter((f) => f.endsWith('.json') && f !== 'manifest.json').sort();
}

async function validateFile(file, label) {
  const raw = await readFile(file, 'utf8');
  const rel = path.relative(ROOT, file);

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    console.log(`${C.red}✗${C.reset} ${rel} ${C.dim}(${label})${C.reset}`);
    console.log(`  ${C.red}invalid JSON: ${e.message}${C.reset}`);
    errorCount += 1;
    return null;
  }

  const { errors, warnings } = validatePack(parsed);
  errorCount += errors.length;
  warningCount += warnings.length;

  const mark = errors.length ? `${C.red}✗${C.reset}` : `${C.green}✓${C.reset}`;
  const rounds = parsed?.game?.rounds?.length ?? 0;
  console.log(
    `${mark} ${rel} ${C.dim}(${label}, ${rounds} round${rounds === 1 ? '' : 's'})${C.reset}`,
  );

  for (const e of errors) console.log(`  ${C.red}error${C.reset}   ${e}`);
  for (const w of warnings) console.log(`  ${C.yellow}warn${C.reset}    ${w}`);

  return parsed;
}

console.log(`${C.bold}Validating content packs${C.reset}\n`);

const bundled = await jsonFilesIn(CONTENT_DIR);
const runtime = await jsonFilesIn(PUBLIC_DIR);

if (bundled.length === 0 && runtime.length === 0) {
  console.log(`${C.yellow}No content packs found yet.${C.reset}`);
  console.log(`${C.dim}Expected in content/ and public/content/ — see MVP.md M7.${C.reset}`);
  process.exit(0);
}

const variants = await jsonFilesIn(VARIANTS_DIR);

for (const f of bundled) await validateFile(path.join(CONTENT_DIR, f), 'bundled');
for (const f of runtime) await validateFile(path.join(PUBLIC_DIR, f), 'runtime');
for (const f of variants) await validateFile(path.join(VARIANTS_DIR, f), 'variant');

/* ---- cross-target sync check ------------------------------------------- */

const manifestPath = path.join(PUBLIC_DIR, 'manifest.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const listed = Array.isArray(manifest.packs) ? manifest.packs : [];

  for (const f of listed) {
    if (!runtime.includes(f)) {
      console.log(`${C.red}error${C.reset}   manifest.json lists '${f}' but public/content/${f} does not exist`);
      errorCount += 1;
    }
  }
  for (const f of runtime) {
    if (!listed.includes(f)) {
      console.log(`${C.yellow}warn${C.reset}    public/content/${f} exists but is not listed in manifest.json — it will never load`);
      warningCount += 1;
    }
  }
  for (const f of bundled) {
    if (!listed.includes(f)) {
      console.log(`${C.yellow}warn${C.reset}    content/${f} is bundled for offline but missing from manifest.json — the two builds would show different games`);
      warningCount += 1;
    }
  }
} else if (runtime.length > 0) {
  console.log(`${C.red}error${C.reset}   public/content/manifest.json is missing — no runtime pack can load`);
  errorCount += 1;
}

/* ---- summary ------------------------------------------------------------ */

console.log('');
if (errorCount > 0) {
  console.log(`${C.red}${C.bold}${errorCount} error(s)${C.reset}, ${warningCount} warning(s)`);
  process.exit(1);
}
console.log(`${C.green}${C.bold}All packs valid${C.reset}${warningCount ? `, ${warningCount} warning(s)` : ''}`);
