#!/usr/bin/env node
/**
 * E0.6 — stop design tokens being re-typed as raw hex *in components*.
 *
 * Scope, learned the hard way from a first version that cried wolf:
 *
 *   - Only .ts/.tsx are scanned. globals.css is the stylesheet — hex belongs
 *     there, and the light artifact chrome legitimately collides with dark
 *     theme values (#e0e0e0 is both `--text` and a light-grey border).
 *   - Only hex that duplicates an existing token is flagged. Brand colours in
 *     artifact chrome — Outlook blue, Slack aubergine, Excel green — are the
 *     point of those renderers, and flagging them would train everyone to
 *     ignore the lint.
 *   - Files that must work with no CSS loaded are exempt (see EXEMPT).
 *
 * What it catches: a component writing #4fc3f7 instead of var(--game-accent),
 * which silently opts that element out of per-game theming and the contrast
 * guard.
 *
 * Escape hatch: put `token-lint-ignore` in a comment on the same line.
 */

import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSS = path.join(ROOT, 'app', 'globals.css');
const SCAN_DIRS = ['app', 'lib'];

/**
 * Files that must name colours literally, with the reason each one has to.
 * An exemption without a reason is how a lint becomes decoration.
 */
const EXEMPT = [
  // Runs before any stylesheet has loaded — that is its entire job.
  'app/layout.tsx',
  // A QR must be pure black on pure white to scan; the match to --game-fg
  // is a coincidence, not a theme reference.
  'app/artifacts/comms/QrPromptView.tsx',
  // These compute colours rather than style with them.
  'lib/engine/contrast.ts',
  'lib/qr.ts',
  // A content pack declares game.accent as a hex string (the schema requires
  // one), so any file that builds a pack legitimately contains hex.
  'lib/engine/fixtures.ts',
];
const C = { red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', dim: '\x1b[2m', bold: '\x1b[1m', reset: '\x1b[0m' };

/* ---- read the token table from :root -------------------------------------- */

const css = await readFile(CSS, 'utf8');
const rootBlock = /:root\s*\{([\s\S]*?)\}/.exec(css)?.[1] ?? '';

const tokenByValue = new Map();
for (const m of rootBlock.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
  tokenByValue.set(m[2].toLowerCase(), m[1]);
}

if (tokenByValue.size === 0) {
  console.error('No colour tokens found in :root — has globals.css moved?');
  process.exit(1);
}

/* ---- scan ----------------------------------------------------------------- */

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    // .css is deliberately not scanned — see the header comment.
    else if (/\.(tsx|ts)$/.test(entry.name)) yield full;
  }
}

const findings = [];

for (const scanDir of SCAN_DIRS) {
  for await (const file of walk(path.join(ROOT, scanDir))) {
    const rel = path.relative(ROOT, file);
    if (EXEMPT.includes(rel) || rel.endsWith('.test.ts')) continue;

    const text = await readFile(file, 'utf8');

    text.split('\n').forEach((line, i) => {
      if (line.includes('token-lint-ignore')) return;

      for (const m of line.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
        const token = tokenByValue.get(m[0].toLowerCase());
        if (token) {
          findings.push({ file: rel, line: i + 1, hex: m[0], token, text: line.trim() });
        }
      }
    });
  }
}

/* ---- report --------------------------------------------------------------- */

console.log(
  `${C.bold}CSS token lint${C.reset} ${C.dim}(${tokenByValue.size} tokens, components only, ${EXEMPT.length} exempt files)${C.reset}\n`,
);

if (findings.length === 0) {
  console.log(`${C.green}${C.bold}No token values re-typed as raw hex.${C.reset}`);
  process.exit(0);
}

for (const f of findings) {
  console.log(`  ${C.yellow}${f.file}:${f.line}${C.reset}`);
  console.log(`      ${f.hex} is ${C.bold}var(${f.token})${C.reset} — use the token`);
  console.log(`      ${C.dim}${f.text.slice(0, 100)}${C.reset}`);
}

console.log(
  `\n${C.red}${C.bold}${findings.length} hardcoded token value(s).${C.reset} ` +
    `${C.dim}Brand colours in artifact chrome are fine; these duplicate a token.${C.reset}`,
);
process.exit(1);
