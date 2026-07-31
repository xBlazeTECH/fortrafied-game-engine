/**
 * Extracts every JSON round example from docs/AUTHORING.md and validates it
 * inside a real pack. A guide whose examples don't validate is worse than no
 * guide — an author copies it, hits an error, and stops trusting the doc.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { validatePack } = await import('../lib/engine/schema.ts');

const md = await readFile(path.join(ROOT, 'docs', 'AUTHORING.md'), 'utf8');
const blocks = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]);

const base = {
  schemaVersion: 1,
  pack: { id: 'doc-check', name: 'Doc check', version: '1.0.0' },
  game: {
    id: 'doc-check', title: 'Doc check', tagline: 'x', howToPlay: ['x'],
    icon: '📘', accent: '#4fc3f7',
    rules: { mode: 'fixed-rounds', roundCount: 1, shuffleRounds: false, shuffleOptions: false, difficultyRamp: false },
    timing: { perRoundSeconds: 15, warnAtSeconds: 5, countdownBeforeStart: 3 },
    scoring: { basePoints: 100, difficultyMultiplier: { easy: 1, medium: 1.25, hard: 1.5 },
      speedBonus: { maxBonus: 50 }, streak: { enabled: true, bonusPerStep: 0.1, maxMultiplier: 2 },
      penalty: { wrong: 0, timeout: 0, hint: 0 }, floorAtZero: true },
    bonus: { enabled: true, kind: 'indicators', windowSeconds: 8, pointsPerCorrect: 10,
      penaltyPerFalsePositive: 5, requireAll: false, skippable: true, floorAtZero: true },
    feedback: { revealMs: 0, showExplanation: true, showCorrectAnswer: true },
    vocabulary: {},
    rounds: [],
  },
};

const KIND = { verdict: 'indicators', classify: 'data-types', 'spot-diff': 'diff-lines', 'multiple-choice': 'indicators' };
let checked = 0, failed = 0;

for (const raw of blocks) {
  let parsed;
  try { parsed = JSON.parse(raw); } catch { continue; }      // prose snippets
  if (!parsed.interaction) continue;                          // vocabulary fragments

  const pack = structuredClone(base);
  pack.game.rounds = [parsed];
  // A round with no bonus answer needs the phase disabled, or the harness
  // demands a vocabulary the example never claimed to need.
  const hasBonus = Array.isArray(parsed.answer?.bonus) && parsed.answer.bonus.length > 0;
  pack.game.bonus.enabled = hasBonus;
  pack.game.bonus.kind = KIND[parsed.interaction];
  pack.game.vocabulary = { imports: ['classifications', 'data-types'] };
  if (parsed.interaction === 'verdict') {
    pack.game.vocabulary = {
      indicators: [...new Set([...(parsed.bonusOptions ?? []), ...(parsed.answer.bonus ?? [])])]
        .map((id) => ({ id, label: id })),
    };
  }

  const { errors } = validatePack(pack);
  checked++;
  if (errors.length) {
    failed++;
    console.log(`  FAIL  ${parsed.id} (${parsed.interaction})`);
    errors.forEach((e) => console.log(`          ${e}`));
  } else {
    console.log(`  ok    ${parsed.id} (${parsed.interaction})`);
  }
}

console.log(`\n${checked} example round(s) checked, ${failed} failed.`);
process.exit(failed ? 1 : 0);
