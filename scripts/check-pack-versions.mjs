#!/usr/bin/env node
/**
 * E0.2 — fail when a content pack changed but its version didn't.
 *
 * Pack version is not decoration. The runtime loader merges packs by id and
 * resolves conflicts by semver (lib/engine/loader.ts), and locally edited
 * packs record `basedOnVersion` so the admin can warn that a booth machine's
 * edit predates a newer deploy. An edited pack that keeps its old version
 * makes both of those silently wrong.
 *
 *   node scripts/check-pack-versions.mjs [baseRef]
 *
 * Defaults to origin/master, or the merge-base on a PR.
 */

import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = { red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', dim: '\x1b[2m', bold: '\x1b[1m', reset: '\x1b[0m' };

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

function resolveBase() {
  const explicit = process.argv[2] || process.env.BASE_REF;
  const candidates = [explicit, 'origin/master', 'origin/main', 'master', 'main'].filter(Boolean);
  for (const ref of candidates) {
    try {
      git('rev-parse', '--verify', `${ref}^{commit}`);
      return ref;
    } catch {
      /* try the next one */
    }
  }
  return null;
}

const base = resolveBase();
if (!base) {
  console.log(`${C.yellow}No base ref to compare against — skipping the version check.${C.reset}`);
  process.exit(0);
}

/**
 * Committed changes on the branch, plus anything sitting in the working tree.
 *
 * The first version only diffed `base...HEAD`, which made the check useless
 * locally — you would edit a pack, run it, see it pass, and only learn about
 * the missing bump from CI after pushing.
 */
function changedPacks() {
  const sets = [
    ['diff', '--name-only', `${base}...HEAD`, '--', 'content/', 'public/content/'],
    ['diff', '--name-only', 'HEAD', '--', 'content/', 'public/content/'],
    ['ls-files', '--others', '--exclude-standard', '--', 'content/', 'public/content/'],
  ];

  const files = new Set();
  for (const args of sets) {
    try {
      for (const line of git(...args).split('\n')) {
        const f = line.trim();
        if (f.endsWith('.json') && !f.endsWith('manifest.json')) files.add(f);
      }
    } catch {
      /* one of these can fail on a fresh repo; the others still apply */
    }
  }
  return [...files].sort();
}

let changed;
try {
  changed = changedPacks();
} catch {
  console.log(`${C.yellow}Could not diff against ${base} — skipping.${C.reset}`);
  process.exit(0);
}

if (changed.length === 0) {
  console.log(`${C.dim}No content packs changed against ${base}.${C.reset}`);
  process.exit(0);
}

console.log(`${C.bold}Pack version check${C.reset} ${C.dim}(vs ${base})${C.reset}\n`);

/** Packs are duplicated between content/ and public/content/; report each id once. */
const seen = new Set();
let failures = 0;

for (const file of changed) {
  let after;
  try {
    after = JSON.parse(await readFile(path.join(ROOT, file), 'utf8'));
  } catch {
    continue; // deleted, or invalid — validate-packs.mjs reports that
  }

  const id = after?.pack?.id ?? file;
  const newVersion = after?.pack?.version;

  let before = null;
  try {
    before = JSON.parse(git('show', `${base}:${file}`));
  } catch {
    console.log(`  ${C.green}+${C.reset} ${file} ${C.dim}(new pack, v${newVersion})${C.reset}`);
    continue;
  }

  const oldVersion = before?.pack?.version;

  // Compare everything except the version itself, so a version-only bump is
  // not reported as an unchanged pack.
  const strip = (p) => {
    const c = structuredClone(p);
    if (c?.pack) delete c.pack.version;
    if (c?.pack) delete c.pack.updated;
    return JSON.stringify(c);
  };

  if (strip(before) === strip(after)) {
    console.log(`  ${C.dim}=${C.reset} ${file} ${C.dim}(version-only change)${C.reset}`);
    continue;
  }

  if (oldVersion === newVersion) {
    if (!seen.has(id)) {
      failures += 1;
      seen.add(id);
      console.log(`  ${C.red}x${C.reset} ${file}`);
      console.log(`      content changed but pack.version is still ${C.bold}${newVersion}${C.reset}`);
    }
  } else {
    console.log(`  ${C.green}ok${C.reset} ${file} ${C.dim}${oldVersion} -> ${newVersion}${C.reset}`);
  }
}

console.log('');
if (failures > 0) {
  console.log(`${C.red}${C.bold}${failures} pack(s) changed without a version bump.${C.reset}`);
  console.log(`${C.dim}Bump pack.version so the loader and the admin's staleness warning stay correct.${C.reset}`);
  process.exit(1);
}
console.log(`${C.green}${C.bold}Pack versions are consistent.${C.reset}`);
