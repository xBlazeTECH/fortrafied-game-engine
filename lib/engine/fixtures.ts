/**
 * Test fixtures. A deep-cloned, known-good pack that individual tests mutate,
 * so each test states exactly one thing about validation.
 */

import type { ContentPack } from './types';

export function validPack(): ContentPack {
  return structuredClone(BASE) as ContentPack;
}

/** Applies a mutation to a fresh clone. Keeps tests to a single expressive line. */
export function packWith(mutate: (p: Record<string, unknown>) => void): unknown {
  const p = structuredClone(BASE) as unknown as Record<string, unknown>;
  mutate(p);
  return p;
}

const BASE = {
  schemaVersion: 1,
  pack: {
    id: 'test-game',
    name: 'Test Game',
    version: '1.0.0',
    author: 'Fortrafied',
  },
  game: {
    id: 'test-game',
    title: 'Test Game',
    tagline: 'A fixture, not a game.',
    howToPlay: ['Do the thing', 'Do it fast'],
    icon: '🧪',
    accent: '#4fc3f7',
    rules: {
      mode: 'fixed-rounds',
      roundCount: 2,
      shuffleRounds: true,
      shuffleOptions: true,
      difficultyRamp: true,
    },
    timing: {
      perRoundSeconds: 15,
      warnAtSeconds: 5,
      countdownBeforeStart: 3,
    },
    scoring: {
      basePoints: 100,
      difficultyMultiplier: { easy: 1, medium: 1.25, hard: 1.5 },
      speedBonus: { maxBonus: 50 },
      streak: { enabled: true, bonusPerStep: 0.1, maxMultiplier: 2 },
      penalty: { wrong: 0, timeout: 0, hint: 25 },
      overCreditFactor: 0.4,
      floorAtZero: true,
    },
    bonus: {
      enabled: true,
      kind: 'indicators',
      windowSeconds: 6,
      pointsPerCorrect: 15,
      penaltyPerFalsePositive: 10,
      requireAll: false,
      skippable: true,
      floorAtZero: true,
    },
    feedback: {
      revealMs: 2500,
      showExplanation: true,
      showCorrectAnswer: true,
    },
    vocabulary: {
      indicators: [
        { id: 'lookalike-domain', label: 'Lookalike Domain' },
        { id: 'urgent-language', label: 'Urgent Language' },
        { id: 'credential-request', label: 'Credential Request' },
        { id: 'shortened-url', label: 'Shortened URL' },
        { id: 'qr-code-lure', label: 'QR Code Lure' },
        { id: 'link-mismatch', label: 'External Link Mismatch' },
      ],
      classifications: [
        { id: 'public', label: 'Public', rank: 0 },
        { id: 'internal', label: 'Internal', rank: 1 },
        { id: 'confidential', label: 'Confidential', rank: 2 },
        { id: 'restricted', label: 'Restricted', rank: 3 },
      ],
    },
    rounds: [
      {
        id: 'r1',
        interaction: 'verdict',
        difficulty: 'easy',
        prompt: { instruction: 'Phish or legit?' },
        artifact: {
          renderer: 'email',
          payload: { subject: 'Hello', body: 'Text' },
        },
        answer: {
          primary: 'suspicious',
          bonus: ['lookalike-domain', 'urgent-language'],
        },
        bonusOptions: [
          'lookalike-domain',
          'urgent-language',
          'credential-request',
          'shortened-url',
          'qr-code-lure',
        ],
        explanation: { headline: 'It was a phish', detail: 'Because reasons.' },
      },
      {
        id: 'r2',
        interaction: 'verdict',
        difficulty: 'medium',
        prompt: { instruction: 'Phish or legit?' },
        artifact: { renderer: 'sms', payload: { body: 'Text' } },
        answer: { primary: 'legitimate', bonus: [] },
        explanation: { headline: 'Genuine', detail: 'Because reasons.' },
      },
    ],
  },
};

/* ===== spot-diff fixture ================================================= */

export function diffRound(): Record<string, unknown> {
  return {
    id: 'd1',
    interaction: 'spot-diff',
    difficulty: 'medium',
    prompt: { instruction: 'Which change is risky?' },
    artifact: {
      renderer: 'code-pane',
      flavor: 'firewall',
      payload: {
        title: 'edge-fw-01',
        left: [
          { id: 'l1', text: 'deny  0.0.0.0/0:22' },
          { id: 'l2', text: '# rev 4.1' },
        ],
        right: [
          { id: 'r1', text: 'allow 0.0.0.0/0:22' },
          { id: 'r2', text: '# rev 4.2' },
        ],
        diffs: [
          { lineId: 'r1', kind: 'changed', risky: true, severity: 'critical', why: 'SSH to the world.' },
          { lineId: 'r2', kind: 'changed', risky: false, why: 'Comment bump.' },
        ],
      },
    },
    answer: { primary: { lineIds: ['r1'] } },
    explanation: { headline: 'SSH exposed', detail: 'Anyone can reach port 22.' },
  };
}
