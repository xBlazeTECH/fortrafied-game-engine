#!/usr/bin/env node
/**
 * E0.4 — scaffold an artifact renderer.
 *
 *   npm run new:artifact -- comms voicemail-video "Video voicemail"
 *
 * Creates the component, registers the id in both registries, and adds a
 * gallery sample — because a renderer with no sample is invisible to the QA
 * page and the gallery flags it as missing.
 */

import { readFile, writeFile, access, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = { red: '\x1b[31m', green: '\x1b[32m', cyan: '\x1b[36m', dim: '\x1b[2m', bold: '\x1b[1m', reset: '\x1b[0m' };

const GROUPS = ['comms', 'docs', 'config'];
const [group, id, ...captionParts] = process.argv.slice(2);
const caption = captionParts.join(' ') || 'TODO: describe this renderer';

if (!GROUPS.includes(group) || !id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
  console.error(`Usage: npm run new:artifact -- <${GROUPS.join('|')}> <kebab-case-id> "<caption>"\n`);
  console.error('  e.g. npm run new:artifact -- comms teams-call "Teams call invite"');
  process.exit(1);
}

const pascal = id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('') + 'View';
const file = path.join(ROOT, 'app', 'artifacts', group, `${pascal}.tsx`);

if (await access(file).then(() => true).catch(() => false)) {
  console.error(`${C.red}${path.relative(ROOT, file)} already exists.${C.reset}`);
  process.exit(1);
}

/* ---- component ------------------------------------------------------------ */

const component = `'use client';

import type { ArtifactProps } from '../types';

export interface ${pascal.replace('View', '')}Payload {
  title?: string;
  // TODO: the fields this renderer reads. Keep them flat and authorable —
  // a content author writes these by hand in JSON or in #/admin/content.
  body?: string;
}

/**
 * TODO: ${caption}
 *
 * Artifact renderers are presentational only. They know nothing about
 * answers, scoring, or which game they are used by — that is what lets the
 * same renderer serve more than one game (SPEC §8.3).
 */
export default function ${pascal}({ payload }: ArtifactProps) {
  const data = (payload ?? {}) as ${pascal.replace('View', '')}Payload;

  return (
    <div className="artifact ${id}-view">
      {data.title && <div className="${id}-title">{data.title}</div>}
      <div className="${id}-body">{data.body}</div>
    </div>
  );
}
`;

await mkdir(path.dirname(file), { recursive: true });
await writeFile(file, component);

/* ---- register in both registries ------------------------------------------ */

const idsPath = path.join(ROOT, 'lib', 'engine', 'registry-ids.ts');
let ids = await readFile(idsPath, 'utf8');
if (!ids.includes(`'${id}',`)) {
  ids = ids.replace(new RegExp(`(  // ${group}/[\\s\\S]*?)(\\n  // |\\n\\] as const;)`), (_, block, tail) => {
    return `${block}\n  '${id}',${tail}`;
  });
  await writeFile(idsPath, ids);
}

const regPath = path.join(ROOT, 'app', 'artifacts', 'registry.ts');
let reg = await readFile(regPath, 'utf8');
if (!reg.includes(`from './${group}/${pascal}'`)) {
  reg = reg.replace(
    /(import FallbackView from '\.\/FallbackView';)/,
    `import ${pascal} from './${group}/${pascal}';\n$1`,
  );
  const key = /^[a-z][a-zA-Z0-9]*$/.test(id) ? id : `'${id}'`;
  reg = reg.replace(
    new RegExp(`(  // ${group}\\n)`),
    `$1  ${key}: ${pascal},\n`,
  );
  await writeFile(regPath, reg);
}

/* ---- gallery sample ------------------------------------------------------- */

const samplesPath = path.join(ROOT, 'app', 'components', 'gallery-samples.ts');
let samples = await readFile(samplesPath, 'utf8');
if (!samples.includes(`renderer: '${id}'`)) {
  // Insert before the closing bracket WITHOUT adding a leading comma — the
  // previous entry already ends with one, and a doubled comma produces an
  // array hole that types as `undefined` (caught by tsc, but only after the
  // generator had already written the file).
  samples = samples.replace(
    /\n\];\s*$/,
    `
  {
    renderer: '${id}',
    caption: '${caption.replace(/'/g, "\\'")}',
    payload: { title: 'TODO', body: 'TODO: a representative payload for the gallery.' },
  },
];
`,
  );
  await writeFile(samplesPath, samples);
}

/* ---- styles --------------------------------------------------------------- */

const cssPath = path.join(ROOT, 'app', 'globals.css');
await writeFile(
  cssPath,
  (await readFile(cssPath, 'utf8')) +
    `
/* ===== ARTIFACT — ${id.toUpperCase()} ===== */

.${id}-view { max-width: 700px; }
.${id}-title { padding: 10px 16px; background: var(--surface-2); font-weight: 700; }
.${id}-body { padding: 16px; }
`,
);

console.log(`\n${C.green}${C.bold}Created ${id}${C.reset}\n`);
console.log(`  ${C.cyan}app/artifacts/${group}/${pascal}.tsx${C.reset}`);
console.log(`  ${C.dim}registered in registry-ids.ts and artifacts/registry.ts${C.reset}`);
console.log(`  ${C.dim}gallery sample and a style block added${C.reset}\n`);
console.log('Next:');
console.log(`  npx tsc --noEmit            ${C.dim}# confirm the registries type-check${C.reset}`);
console.log(`  npm run dev                 ${C.dim}# then open #/gallery to see it${C.reset}\n`);
