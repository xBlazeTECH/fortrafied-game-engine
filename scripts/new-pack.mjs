#!/usr/bin/env node
/**
 * E0.4 — scaffold a content pack.
 *
 *   npm run new:pack -- my-game "My Game"
 *
 * Emits a pack that is valid on the first run, wires it into both delivery
 * targets, and stops if anything already exists. The generated round is
 * deliberately complete rather than a stub: the fastest way to learn the
 * schema is to edit something that already works.
 */

import { readFile, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = { red: '\x1b[31m', green: '\x1b[32m', cyan: '\x1b[36m', dim: '\x1b[2m', bold: '\x1b[1m', reset: '\x1b[0m' };

const [id, ...titleParts] = process.argv.slice(2);
const title = titleParts.join(' ');

if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
  console.error(`Usage: npm run new:pack -- <kebab-case-id> "<Title>"\n`);
  console.error('  e.g. npm run new:pack -- insider-threat "Insider Threat"');
  process.exit(1);
}

const exists = async (p) => access(p).then(() => true).catch(() => false);
const target = path.join(ROOT, 'content', `${id}.json`);
if (await exists(target)) {
  console.error(`${C.red}content/${id}.json already exists.${C.reset}`);
  process.exit(1);
}

const pack = {
  schemaVersion: 1,
  pack: {
    id,
    name: title || id,
    version: '0.1.0',
    author: 'Fortrafied',
    updated: new Date().toISOString().slice(0, 10),
    description: 'TODO: one line for the hub card.',
  },
  game: {
    id,
    title: title || id,
    tagline: 'TODO: under 60 characters.',
    howToPlay: ['TODO: step one', 'TODO: step two', 'TODO: what earns points'],
    icon: '🎯',
    accent: '#4fc3f7',
    rules: {
      mode: 'fixed-rounds',
      roundCount: 1,
      shuffleRounds: true,
      shuffleOptions: false,
      difficultyRamp: true,
    },
    timing: { perRoundSeconds: 15, warnAtSeconds: 5, countdownBeforeStart: 3 },
    scoring: {
      basePoints: 100,
      difficultyMultiplier: { easy: 1, medium: 1.25, hard: 1.5 },
      speedBonus: { maxBonus: 50 },
      streak: { enabled: true, bonusPerStep: 0.1, maxMultiplier: 2 },
      penalty: { wrong: 0, timeout: 0, hint: 25 },
      floorAtZero: true,
    },
    bonus: {
      enabled: true,
      kind: 'indicators',
      windowSeconds: 8,
      pointsPerCorrect: 15,
      penaltyPerFalsePositive: 5,
      requireAll: false,
      skippable: true,
      floorAtZero: true,
      showTermDescriptions: true,
    },
    feedback: { revealMs: 0, showExplanation: true, showCorrectAnswer: true },
    vocabulary: {
      indicators: [
        { id: 'tell-one', label: 'First Tell', description: 'TODO: what this means.' },
        { id: 'tell-two', label: 'Second Tell', description: 'TODO: what this means.' },
        { id: 'tell-three', label: 'Third Tell', description: 'TODO: a distractor.' },
        { id: 'tell-four', label: 'Fourth Tell', description: 'TODO: a distractor.' },
      ],
    },
    rounds: [
      {
        id: `${id.split('-').map((w) => w[0]).join('')}-001`,
        interaction: 'verdict',
        difficulty: 'easy',
        tags: ['todo'],
        prompt: { instruction: 'Phish or legit?', bonusInstruction: 'Which tells did you spot?' },
        artifact: {
          renderer: 'email',
          chrome: 'microsoft',
          payload: {
            from: { display: 'Example Sender', address: 'sender@example-lookalike.com' },
            to: 'you@contoso.com',
            subject: 'TODO: a subject that carries the puzzle',
            receivedAt: 'Mon 09:00',
            externalBanner: true,
            body: 'TODO: the body. Put the evidence here, not in the prompt.',
            links: [{ text: 'TODO link text', href: 'https://example-lookalike.com/verify' }],
            attachments: [],
          },
          metadata: {
            properties: [{ label: 'SPF', value: 'fail', suspect: true }],
          },
        },
        answer: { primary: 'suspicious', bonus: ['tell-one', 'tell-two'] },
        bonusOptions: ['tell-one', 'tell-two', 'tell-three', 'tell-four'],
        explanation: {
          headline: 'TODO: under 80 characters',
          detail: 'TODO: one to three sentences. This is the teaching moment.',
          indicators: ['TODO: the first tell', 'TODO: the second tell'],
        },
      },
    ],
  },
};

await writeFile(target, JSON.stringify(pack, null, 2) + '\n');
await writeFile(path.join(ROOT, 'public', 'content', `${id}.json`), JSON.stringify(pack, null, 2) + '\n');

/* ---- wire into both delivery targets -------------------------------------- */

const manifestPath = path.join(ROOT, 'public', 'content', 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
if (!manifest.packs.includes(`${id}.json`)) {
  manifest.packs.push(`${id}.json`);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

const indexPath = path.join(ROOT, 'content', 'index.ts');
let index = await readFile(indexPath, 'utf8');
const varName = id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
if (!index.includes(`./${id}.json`)) {
  index = index.replace(
    /(import [^\n]+\.json';\n)(?![\s\S]*import [^\n]+\.json';)/,
    `$1import ${varName} from './${id}.json';\n`,
  );
  index = index.replace(/(BUNDLED_PACKS: unknown\[\] = \[)([^\]]*)\]/, (_, head, body) => {
    const items = body.split(',').map((s) => s.trim()).filter(Boolean);
    items.push(varName);
    return `${head}${items.join(', ')}]`;
  });
  await writeFile(indexPath, index);
}

console.log(`\n${C.green}${C.bold}Created ${id}${C.reset}\n`);
console.log(`  ${C.cyan}content/${id}.json${C.reset}              bundled for the offline build`);
console.log(`  ${C.cyan}public/content/${id}.json${C.reset}       fetched at runtime over HTTP`);
console.log(`  ${C.dim}manifest.json and content/index.ts updated${C.reset}\n`);
console.log('Next:');
console.log(`  npm run validate            ${C.dim}# it already passes${C.reset}`);
console.log(`  npm run dev                 ${C.dim}# then open #/admin/content to edit it${C.reset}`);
console.log(`  ${C.dim}Search the file for TODO.${C.reset}\n`);
