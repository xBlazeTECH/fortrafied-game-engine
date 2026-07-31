#!/usr/bin/env node
/**
 * Prints which target the build just produced.
 *
 * The two builds emit visually identical folders but only one works from
 * file://. Saying so at the end of the build is cheaper than anyone
 * rediscovering it by double-clicking a dead page.
 */
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'out', 'index.html');
const C = { cyan: '\x1b[36m', yellow: '\x1b[33m', dim: '\x1b[2m', bold: '\x1b[1m', reset: '\x1b[0m' };

if (!existsSync(INDEX)) process.exit(0);

const html = await readFile(INDEX, 'utf8');
const relative = /src="\.\/_next\//.test(html);

console.log('');
if (relative) {
  console.log(`${C.bold}Offline build${C.reset} ${C.dim}(relative asset paths)${C.reset}`);
  console.log(`  Open ${C.cyan}out/index.html${C.reset} directly — no server needed.`);
  console.log(`  ${C.dim}Do not deploy this to Pages; use \`npm run build\`.${C.reset}`);
} else {
  console.log(`${C.bold}Server build${C.reset} ${C.dim}(absolute asset paths)${C.reset}`);
  console.log(`  For GitHub Pages, or any host serving ${C.cyan}out/${C.reset} as a site root.`);
  console.log(`  ${C.yellow}Double-clicking out/index.html will NOT work${C.reset} — run \`npm run build:offline\` for that.`);
}
console.log('');
