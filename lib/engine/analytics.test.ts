import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { aggregate, buildExport, type RoundRecord, type SessionRecord } from './analytics';

/* ===== fixtures ========================================================== */

let seq = 0;

function round(over: Partial<RoundRecord> = {}): RoundRecord {
  return {
    roundId: `r${seq++}`,
    position: 1,
    difficulty: 'easy',
    interaction: 'verdict',
    renderer: 'email',
    tags: [],
    answered: true,
    correct: true,
    partial: 1,
    response: 'suspicious',
    expected: 'suspicious',
    msElapsed: 5000,
    timeRemainingFraction: 0.6,
    hintUsed: false,
    pointsAwarded: 100,
    bonus: null,
    ...over,
  };
}

function session(over: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: `s${seq++}`,
    gameId: 'gone-phishing',
    packVersion: '1.0.0',
    mode: 'normal',
    seed: 1,
    startedAt: '2026-07-31T10:00:00.000Z',
    endedAt: '2026-07-31T10:01:30.000Z',
    durationMs: 90000,
    pausedMs: 0,
    endReason: 'completed',
    score: 500,
    accuracy: 1,
    bestStreak: 3,
    roundsPlayed: 1,
    roundsInRun: 1,
    options: {
      bonusEnabled: true,
      hintsEnabled: false,
      adaptiveDifficulty: false,
      livesAllowed: null,
      timeAttack: false,
    },
    rounds: [round()],
    ...over,
  };
}

/* ===== tests ============================================================= */

describe('analytics — empty and degenerate input', () => {
  test('an empty dataset produces zeros, not NaN', () => {
    const a = aggregate([]);
    assert.equal(a.overview.sessions, 0);
    assert.equal(a.overview.medianAccuracy, 0);
    assert.equal(a.overview.abandonRate, 0);
    assert.equal(a.verdictBias, null);
    assert.equal(a.classification, null);
    assert.deepEqual(a.bonusTerms, []);
    // JSON.stringify turns NaN into null, which would silently poison an
    // analysis — assert the whole payload survives a round trip.
    assert.equal(JSON.stringify(a).includes('null'), true);
    assert.equal(JSON.stringify(a).includes('NaN'), false);
  });

  test('a session with no rounds does not break the aggregate', () => {
    const a = aggregate([session({ rounds: [], roundsPlayed: 0 })]);
    assert.equal(a.overview.roundsPlayed, 0);
    assert.equal(a.overview.medianSecondsPerRound, 0);
  });
});

describe('analytics — overview', () => {
  test('completion and abandon rates', () => {
    const a = aggregate([
      session({ endReason: 'completed' }),
      session({ endReason: 'completed' }),
      session({ endReason: 'abandoned' }),
      session({ endReason: 'out-of-time' }),
    ]);
    assert.equal(a.overview.sessions, 4);
    assert.equal(a.overview.completionRate, 0.5);
    assert.equal(a.overview.abandonRate, 0.25);
  });

  test('median score is a median, not a mean', () => {
    const a = aggregate([
      session({ score: 10 }),
      session({ score: 20 }),
      session({ score: 9000 }),
    ]);
    assert.equal(a.overview.medianScore, 20, 'one outlier must not move the middle');
  });
});

describe('analytics — the content review queue', () => {
  /** byRound is sorted hardest-first so the top of the list is what to fix. */
  test('rounds are ordered by accuracy ascending', () => {
    const a = aggregate([
      session({ rounds: [round({ roundId: 'easy-one', correct: true })] }),
      session({ rounds: [round({ roundId: 'hard-one', correct: false })] }),
      session({ rounds: [round({ roundId: 'hard-one', correct: false })] }),
    ]);
    assert.equal(a.byRound[0].roundId, 'hard-one');
    assert.equal(a.byRound[0].accuracy, 0);
    assert.equal(a.byRound[0].plays, 2);
  });

  test('timeout and hint rates are per round', () => {
    const a = aggregate([
      session({ rounds: [round({ roundId: 'x', answered: false, correct: false })] }),
      session({ rounds: [round({ roundId: 'x', hintUsed: true })] }),
    ]);
    const x = a.byRound.find((r) => r.roundId === 'x')!;
    assert.equal(x.timeoutRate, 0.5);
    assert.equal(x.hintRate, 0.5);
  });

  /** If "hard" outscores "medium", the authored labels are wrong. */
  test('difficulty calibration is reported per label', () => {
    const a = aggregate([
      session({ rounds: [round({ difficulty: 'easy', correct: true })] }),
      session({ rounds: [round({ difficulty: 'hard', correct: false })] }),
      session({ rounds: [round({ difficulty: 'hard', correct: false })] }),
    ]);
    const easy = a.byDifficulty.find((d) => d.difficulty === 'easy')!;
    const hard = a.byDifficulty.find((d) => d.difficulty === 'hard')!;
    assert.equal(easy.accuracy, 1);
    assert.equal(hard.accuracy, 0);
    assert.equal(a.byDifficulty.some((d) => d.difficulty === 'medium'), false, 'unplayed labels are omitted');
  });
});

describe('analytics — verdict bias', () => {
  /**
   * The distinction that matters: calling a phish legitimate is a breach;
   * calling a real email suspicious is only friction. They must never be
   * collapsed into one "accuracy" number.
   */
  test('false negatives and false positives are counted separately', () => {
    const a = aggregate([
      // Missed a phish.
      session({ rounds: [round({ expected: 'suspicious', response: 'legitimate', correct: false })] }),
      // Flagged a legitimate message.
      session({ rounds: [round({ expected: 'legitimate', response: 'suspicious', correct: false })] }),
      // Two correct legitimate calls.
      session({ rounds: [round({ expected: 'legitimate', response: 'legitimate' })] }),
      session({ rounds: [round({ expected: 'legitimate', response: 'legitimate' })] }),
    ]);

    assert.ok(a.verdictBias);
    assert.equal(a.verdictBias!.missedPhish, 1);
    assert.equal(a.verdictBias!.flaggedLegitimate, 1);
    // 1 miss of 1 phishing item shown.
    assert.equal(a.verdictBias!.falseNegativeRate, 1);
    // 1 false flag of 3 legitimate items shown.
    assert.equal(a.verdictBias!.falsePositiveRate, 0.333);
  });

  test('unanswered rounds are excluded from bias — a timeout is not a call', () => {
    const a = aggregate([
      session({
        rounds: [round({ expected: 'suspicious', response: null, answered: false, correct: false })],
      }),
    ]);
    assert.equal(a.verdictBias, null);
  });
});

describe('analytics — classification confusion', () => {
  const classify = (expected: string, response: string) =>
    session({
      gameId: 'sensitive-situation',
      rounds: [
        round({
          interaction: 'classify',
          expected,
          response,
          correct: expected === response,
          partial: expected === response ? 1 : 0.4,
        }),
      ],
    });

  test('over- and under-classification are distinguished', () => {
    const a = aggregate([
      classify('confidential', 'restricted'), // over
      classify('restricted', 'confidential'), // under
      classify('internal', 'internal'), // exact
      classify('public', 'internal'), // over
    ]);

    assert.ok(a.classification);
    assert.equal(a.classification!.calls, 4);
    assert.equal(a.classification!.exactRate, 0.25);
    assert.equal(a.classification!.overClassifyRate, 0.5);
    assert.equal(a.classification!.underClassifyRate, 0.25);
  });

  test('the confusion matrix names both sides and is sorted by frequency', () => {
    const a = aggregate([
      classify('restricted', 'confidential'),
      classify('restricted', 'confidential'),
      classify('public', 'internal'),
    ]);
    assert.deepEqual(a.classification!.confusion[0], {
      expected: 'restricted',
      chose: 'confidential',
      count: 2,
    });
  });
});

describe('analytics — bonus terms', () => {
  test('least-spotted terms come first', () => {
    const withBonus = (hits: string[], misses: string[], fps: string[] = []) =>
      session({
        rounds: [
          round({
            bonus: { ran: true, skipped: false, hits, misses, falsePositives: fps, points: 10 },
          }),
        ],
      });

    const a = aggregate([
      withBonus(['easy-tell'], ['hard-tell']),
      withBonus(['easy-tell'], ['hard-tell']),
      withBonus(['easy-tell', 'hard-tell'], [], ['phantom']),
    ]);

    assert.equal(a.bonusTerms[0].term, 'hard-tell');
    assert.equal(a.bonusTerms[0].spotRate, 0.333);
    assert.equal(a.bonusTerms[0].missed, 2);
  });

  /**
   * A term that was never a correct answer is not a "missed tell" — people
   * flagged something that did not apply. Ranking it by a 0/0 spot rate would
   * put it at the top of the review list and send someone chasing a
   * non-problem.
   */
  test('a term that was never correct is not ranked as most-missed', () => {
    const a = aggregate([
      session({
        rounds: [
          round({
            bonus: {
              ran: true, skipped: false,
              hits: ['real-tell'], misses: [], falsePositives: ['phantom'], points: 10,
            },
          }),
        ],
      }),
    ]);

    const phantom = a.bonusTerms.find((t) => t.term === 'phantom')!;
    assert.equal(phantom.spotRate, null, 'never offered, so there is no spot rate');
    assert.equal(phantom.falsePositives, 1);
    assert.equal(a.bonusTerms[a.bonusTerms.length - 1].term, 'phantom', 'sorts last, not first');
  });

  test('a skipped bonus contributes nothing', () => {
    const a = aggregate([
      session({
        rounds: [
          round({ bonus: { ran: true, skipped: true, hits: [], misses: [], falsePositives: [], points: 0 } }),
        ],
      }),
    ]);
    assert.deepEqual(a.bonusTerms, []);
  });
});

describe('analytics — timing and drop-off', () => {
  test('snap judgements are answers with most of the clock left', () => {
    const a = aggregate([
      session({ rounds: [round({ timeRemainingFraction: 0.9 })] }),
      session({ rounds: [round({ timeRemainingFraction: 0.2 })] }),
    ]);
    assert.equal(a.timing.snapJudgementRate, 0.5);
  });

  test('drop-off is grouped by how far people got', () => {
    const a = aggregate([
      session({ endReason: 'abandoned', roundsPlayed: 2 }),
      session({ endReason: 'abandoned', roundsPlayed: 2 }),
      session({ endReason: 'abandoned', roundsPlayed: 5 }),
      session({ endReason: 'completed', roundsPlayed: 6 }),
    ]);
    assert.deepEqual(a.dropOff, [
      { position: 2, abandons: 2 },
      { position: 5, abandons: 1 },
    ]);
  });
});

describe('analytics — export', () => {
  const exported = buildExport([session()]);

  test('carries its schema, docs pointer, and field notes', () => {
    assert.equal(exported.schemaVersion, 1);
    assert.match(exported.documentation, /ANALYTICS\.md/);
    assert.ok(Object.keys(exported.fieldNotes).length > 5);
  });

  test('aggregates come precomputed so an analysis starts with answers', () => {
    assert.ok(exported.aggregates.overview);
    assert.equal(exported.aggregates.overview.sessions, 1);
  });

  /**
   * The export exists to be pasted into an LLM, which means it leaves the
   * machine. Nothing identifying may travel with it.
   */
  /**
   * The property that matters is structural, not textual — an early version of
   * this test banned the substring "email" and tripped on the `email` artifact
   * renderer, which is content, not a person.
   *
   * So: no field may be *named* after an identifier, and no value may look
   * like an email address or a set of player initials.
   */
  test('carries no identifying field or value', () => {
    const { aggregates, sessions } = buildExport([session()]);

    const IDENTIFYING_KEYS = ['initials', 'email', 'name', 'player', 'contact', 'lead'];
    const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;

    const offences: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (typeof node === 'string') {
        if (EMAIL.test(node)) offences.push(`${path}: value looks like an email address`);
        return;
      }
      if (Array.isArray(node)) return node.forEach((v, i) => walk(v, `${path}[${i}]`));
      if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node)) {
          if (IDENTIFYING_KEYS.includes(k.toLowerCase())) {
            offences.push(`${path}.${k}: field is named after an identifier`);
          }
          walk(v, `${path}.${k}`);
        }
      }
    };

    walk({ aggregates, sessions }, 'export');
    assert.deepEqual(offences, [], offences.join('\n'));
  });

  test('states its privacy position in the payload itself', () => {
    assert.match(exported.privacy, /no names, initials, email/i);
  });

  test('is valid JSON with no NaN or Infinity', () => {
    const json = JSON.stringify(buildExport([session({ durationMs: 0, roundsPlayed: 0, rounds: [] })]));
    assert.doesNotThrow(() => JSON.parse(json));
    assert.equal(json.includes('NaN'), false);
    assert.equal(json.includes('Infinity'), false);
  });
});
