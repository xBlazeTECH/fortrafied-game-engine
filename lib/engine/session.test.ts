import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  accuracy,
  bonusPointsTotal,
  drawRounds,
  durationMs,
  initialSession,
  sessionReducer,
  type SessionAction,
  type SessionState,
} from './session';
import { validPack } from './fixtures';
import { validatePack } from './schema';
import type { GameDef, Round } from './types';

/* ===== harness =========================================================== */

function game(mutate?: (g: GameDef) => void): GameDef {
  const g = validPack().game;
  mutate?.(g);
  return g;
}

function run(state: SessionState, ...actions: SessionAction[]): SessionState {
  return actions.reduce(sessionReducer, state);
}

/** Starts a session with shuffling off, so round order is the authored order. */
function started(g: GameDef = game((x) => { x.rules.shuffleRounds = false; x.rules.difficultyRamp = false; })) {
  return run(
    initialSession,
    { type: 'SELECT_GAME', game: g, seed: 1 },
    { type: 'START', now: 1000 },
    // clear the 3-second countdown
    { type: 'TICK', deltaMs: 3000, now: 4000 },
  );
}

/* ===== tests ============================================================= */

describe('phase transitions', () => {
  test('starts idle', () => {
    assert.equal(initialSession.phase, 'idle');
  });

  test('selecting a game moves to briefing and draws rounds', () => {
    const s = sessionReducer(initialSession, { type: 'SELECT_GAME', game: game(), seed: 1 });
    assert.equal(s.phase, 'briefing');
    assert.equal(s.rounds.length, 2);
    assert.equal(s.score, 0);
  });

  test('START enters the countdown when configured', () => {
    const s = run(
      initialSession,
      { type: 'SELECT_GAME', game: game(), seed: 1 },
      { type: 'START', now: 0 },
    );
    assert.equal(s.phase, 'countdown');
    assert.equal(s.countdownRemaining, 3000);
  });

  test('the countdown drains into playing', () => {
    let s = run(
      initialSession,
      { type: 'SELECT_GAME', game: game(), seed: 1 },
      { type: 'START', now: 0 },
    );
    s = sessionReducer(s, { type: 'TICK', deltaMs: 2000, now: 2000 });
    assert.equal(s.phase, 'countdown');
    s = sessionReducer(s, { type: 'TICK', deltaMs: 1500, now: 3500 });
    assert.equal(s.phase, 'playing');
  });

  test('START goes straight to playing when there is no countdown', () => {
    const g = game((x) => { x.timing.countdownBeforeStart = 0; });
    const s = run(
      initialSession,
      { type: 'SELECT_GAME', game: g, seed: 1 },
      { type: 'START', now: 0 },
    );
    assert.equal(s.phase, 'playing');
  });

  test('the round clock is armed from timing config', () => {
    const s = started();
    assert.equal(s.msLimit, 15000);
    assert.equal(s.msRemaining, 15000);
  });

  test('ABANDON returns to a clean idle state', () => {
    const s = sessionReducer(started(), { type: 'ABANDON' });
    assert.deepEqual(s, initialSession);
  });
});

describe('answering', () => {
  test('a correct answer scores and enters the bonus phase', () => {
    const s = sessionReducer(started(), { type: 'ANSWER', response: 'suspicious' });
    assert.equal(s.phase, 'bonus');
    assert.ok(s.score > 0);
    assert.equal(s.streak, 1);
  });

  test('a wrong answer scores nothing and resets the streak', () => {
    let s = started();
    s = sessionReducer(s, { type: 'ANSWER', response: 'legitimate' });
    assert.equal(s.score, 0);
    assert.equal(s.streak, 0);
    assert.equal(s.results[0].correct, false);
  });

  test('a wrong answer skips the bonus phase — nothing was spotted', () => {
    const s = sessionReducer(started(), { type: 'ANSWER', response: 'legitimate' });
    assert.equal(s.phase, 'feedback', 'bonus is for the round, not the player');
  });

  test('answering twice does not double-score', () => {
    let s = sessionReducer(started(), { type: 'ANSWER', response: 'suspicious' });
    const score = s.score;
    s = sessionReducer(s, { type: 'ANSWER', response: 'suspicious' });
    assert.equal(s.score, score);
  });

  test('the speed bonus rewards answering early', () => {
    const fast = sessionReducer(started(), { type: 'ANSWER', response: 'suspicious' });
    const slowState = sessionReducer(started(), { type: 'TICK', deltaMs: 14000, now: 20000 });
    const slow = sessionReducer(slowState, { type: 'ANSWER', response: 'suspicious' });
    assert.ok(fast.score > slow.score, `${fast.score} should beat ${slow.score}`);
  });
});

describe('timeout', () => {
  test('running out of time resolves the round unanswered', () => {
    const s = sessionReducer(started(), { type: 'TICK', deltaMs: 15000, now: 20000 });
    assert.equal(s.results.length, 1);
    assert.equal(s.results[0].answered, false);
    assert.equal(s.results[0].correct, false);
    assert.equal(s.phase, 'feedback');
  });

  test('a timeout resets the streak', () => {
    let s = started();
    s = sessionReducer(s, { type: 'ANSWER', response: 'suspicious' });
    s = sessionReducer(s, { type: 'SKIP_BONUS' });
    s = sessionReducer(s, { type: 'NEXT_ROUND', now: 5000 });
    assert.equal(s.streak, 1);
    s = sessionReducer(s, { type: 'TICK', deltaMs: 15000, now: 20000 });
    assert.equal(s.streak, 0);
  });

  test('an untimed round never times out', () => {
    const g = game((x) => { x.timing.perRoundSeconds = 0; x.timing.warnAtSeconds = 0; x.rules.shuffleRounds = false; });
    let s = started(g);
    s = sessionReducer(s, { type: 'TICK', deltaMs: 999999, now: 999999 });
    assert.equal(s.phase, 'playing');
  });
});

describe('bonus phase', () => {
  function inBonus() {
    return sessionReducer(started(), { type: 'ANSWER', response: 'suspicious' });
  }

  test('arms its own clock from bonus.windowSeconds', () => {
    const s = inBonus();
    assert.equal(s.msLimit, 6000);
    assert.equal(s.msRemaining, 6000);
  });

  test('chips toggle on and off', () => {
    let s = inBonus();
    s = sessionReducer(s, { type: 'TOGGLE_BONUS_CHIP', id: 'urgent-language' });
    assert.deepEqual(s.bonusSelection, ['urgent-language']);
    s = sessionReducer(s, { type: 'TOGGLE_BONUS_CHIP', id: 'urgent-language' });
    assert.deepEqual(s.bonusSelection, []);
  });

  test('a perfect selection awards the full bonus', () => {
    let s = inBonus();
    const primaryScore = s.score;
    s = run(
      s,
      { type: 'TOGGLE_BONUS_CHIP', id: 'lookalike-domain' },
      { type: 'TOGGLE_BONUS_CHIP', id: 'urgent-language' },
      { type: 'SUBMIT_BONUS' },
    );
    assert.equal(s.phase, 'feedback');
    assert.equal(s.score - primaryScore, 30, '2 hits x 15');
    assert.deepEqual(s.results[0].bonus?.hits, ['lookalike-domain', 'urgent-language']);
  });

  test('false positives are penalised', () => {
    let s = inBonus();
    const primaryScore = s.score;
    s = run(
      s,
      { type: 'TOGGLE_BONUS_CHIP', id: 'lookalike-domain' },
      { type: 'TOGGLE_BONUS_CHIP', id: 'shortened-url' },
      { type: 'SUBMIT_BONUS' },
    );
    assert.equal(s.score - primaryScore, 5, '1 hit (15) - 1 FP (10)');
    assert.deepEqual(s.results[0].bonus?.falsePositives, ['shortened-url']);
  });

  test('skipping awards nothing and records the skip', () => {
    let s = inBonus();
    const primaryScore = s.score;
    s = sessionReducer(s, { type: 'SKIP_BONUS' });
    assert.equal(s.score, primaryScore);
    assert.equal(s.results[0].bonus?.skipped, true);
    assert.equal(s.phase, 'feedback');
  });

  test('the bonus clock running out resolves like a submit', () => {
    let s = inBonus();
    s = sessionReducer(s, { type: 'TOGGLE_BONUS_CHIP', id: 'lookalike-domain' });
    s = sessionReducer(s, { type: 'TICK', deltaMs: 6000, now: 30000 });
    assert.equal(s.phase, 'feedback');
    assert.deepEqual(s.results[0].bonus?.hits, ['lookalike-domain']);
  });

  test('bonus points do not advance the streak', () => {
    let s = inBonus();
    const streak = s.streak;
    s = run(
      s,
      { type: 'TOGGLE_BONUS_CHIP', id: 'lookalike-domain' },
      { type: 'TOGGLE_BONUS_CHIP', id: 'urgent-language' },
      { type: 'SUBMIT_BONUS' },
    );
    assert.equal(s.streak, streak);
  });

  test('severity-style single-select replaces rather than accumulates', () => {
    const g = game((x) => {
      x.rules.shuffleRounds = false;
      x.rules.difficultyRamp = false;
      x.bonus.kind = 'severity';
      x.bonus.requireAll = true;
      x.vocabulary.severities = [
        { id: 'low', label: 'Low' },
        { id: 'high', label: 'High' },
      ];
      x.rounds[0].answer.bonus = ['high'];
      x.rounds[0].bonusOptions = ['low', 'high'];
    });
    let s = sessionReducer(started(g), { type: 'ANSWER', response: 'suspicious' });
    s = sessionReducer(s, { type: 'TOGGLE_BONUS_CHIP', id: 'low' });
    s = sessionReducer(s, { type: 'TOGGLE_BONUS_CHIP', id: 'high' });
    assert.deepEqual(s.bonusSelection, ['high'], 'severity is one answer, not a set');
  });
});

/**
 * SPEC §6.4 makes this a hard product requirement: turning the bonus off must
 * change nothing except the absence of the phase. It is tested explicitly
 * because it is exactly the kind of thing that breaks silently.
 */
describe('bonus disabled — the bypass must be invisible', () => {
  const withBonus = game((x) => { x.rules.shuffleRounds = false; x.rules.difficultyRamp = false; });
  const withoutBonus = game((x) => {
    x.rules.shuffleRounds = false;
    x.rules.difficultyRamp = false;
    x.bonus.enabled = false;
  });

  test('goes straight from playing to feedback', () => {
    const s = sessionReducer(started(withoutBonus), { type: 'ANSWER', response: 'suspicious' });
    assert.equal(s.phase, 'feedback');
  });

  test('the primary score is byte-identical to the bonus-enabled run', () => {
    const on = sessionReducer(started(withBonus), { type: 'ANSWER', response: 'suspicious' });
    const off = sessionReducer(started(withoutBonus), { type: 'ANSWER', response: 'suspicious' });
    assert.equal(off.score, on.score);
    assert.equal(off.results[0].pointsAwarded, on.results[0].pointsAwarded);
  });

  test('streak behaviour is unchanged', () => {
    const on = sessionReducer(started(withBonus), { type: 'ANSWER', response: 'suspicious' });
    const off = sessionReducer(started(withoutBonus), { type: 'ANSWER', response: 'suspicious' });
    assert.equal(off.streak, on.streak);
    assert.equal(off.bestStreak, on.bestStreak);
  });

  test('the result carries no bonus record at all', () => {
    const s = sessionReducer(started(withoutBonus), { type: 'ANSWER', response: 'suspicious' });
    assert.equal(s.results[0].bonus, null);
    assert.equal(bonusPointsTotal(s), 0);
  });

  test('bonus actions are inert', () => {
    let s = sessionReducer(started(withoutBonus), { type: 'ANSWER', response: 'suspicious' });
    const before = { ...s };
    s = run(s, { type: 'TOGGLE_BONUS_CHIP', id: 'lookalike-domain' }, { type: 'SUBMIT_BONUS' });
    assert.equal(s.phase, before.phase);
    assert.equal(s.score, before.score);
  });

  test('a full run reaches summary with the same score', () => {
    const play = (g: GameDef) => {
      let s = started(g);
      s = sessionReducer(s, { type: 'ANSWER', response: 'suspicious' });
      if (s.phase === 'bonus') s = sessionReducer(s, { type: 'SKIP_BONUS' });
      s = sessionReducer(s, { type: 'NEXT_ROUND', now: 5000 });
      s = sessionReducer(s, { type: 'ANSWER', response: 'legitimate' });
      if (s.phase === 'bonus') s = sessionReducer(s, { type: 'SKIP_BONUS' });
      return sessionReducer(s, { type: 'NEXT_ROUND', now: 9000 });
    };
    const on = play(withBonus);
    const off = play(withoutBonus);
    assert.equal(on.phase, 'summary');
    assert.equal(off.phase, 'summary');
    assert.equal(off.score, on.score);
  });

  test('a round with an empty bonus answer skips the phase even when enabled', () => {
    // Round 2 is a legitimate email: nothing to find, so nothing to ask.
    let s = started(withBonus);
    s = run(
      s,
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'SKIP_BONUS' },
      { type: 'NEXT_ROUND', now: 5000 },
      { type: 'ANSWER', response: 'legitimate' },
    );
    assert.equal(s.phase, 'feedback');
    assert.equal(s.results[1].bonus, null);
  });
});

describe('round advance and completion', () => {
  test('NEXT_ROUND arms a fresh clock and clears per-round state', () => {
    let s = run(
      started(),
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'SKIP_BONUS' },
      { type: 'USE_HINT' },
      { type: 'NEXT_ROUND', now: 5000 },
    );
    assert.equal(s.phase, 'playing');
    assert.equal(s.index, 1);
    assert.equal(s.msRemaining, 15000);
    assert.equal(s.hintUsed, false);
    assert.equal(s.lastGrade, null);
    assert.deepEqual(s.bonusSelection, []);
  });

  test('the last round ends the session', () => {
    let s = run(
      started(),
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'SKIP_BONUS' },
      { type: 'NEXT_ROUND', now: 5000 },
      { type: 'ANSWER', response: 'legitimate' },
      { type: 'NEXT_ROUND', now: 9000 },
    );
    assert.equal(s.phase, 'summary');
    assert.equal(s.endedAt, 9000);
    assert.equal(s.results.length, 2);
  });

  test('accuracy reflects the results', () => {
    const s = run(
      started(),
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'SKIP_BONUS' },
      { type: 'NEXT_ROUND', now: 5000 },
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'NEXT_ROUND', now: 9000 },
    );
    assert.equal(accuracy(s), 0.5, 'round 2 answered suspicious but was legitimate');
  });

  test('running out of lives ends the session early', () => {
    const g = game((x) => {
      x.rules.shuffleRounds = false;
      x.rules.difficultyRamp = false;
      x.rules.livesAllowed = 1;
    });
    const s = run(
      started(g),
      { type: 'ANSWER', response: 'legitimate' }, // wrong
      { type: 'NEXT_ROUND', now: 5000 },
    );
    assert.equal(s.phase, 'summary');
    assert.equal(s.results.length, 1, 'ended before the second round');
  });
});

describe('expert presentation', () => {
  const expertGame = game((x) => {
    x.rules.shuffleRounds = false;
    x.rules.difficultyRamp = false;
    x.rules.offersExpertMode = true;
    x.scoring.expertMultiplier = 1.5;
  });

  function expertStarted() {
    return run(
      initialSession,
      { type: 'SELECT_GAME', game: expertGame, seed: 1 },
      { type: 'SET_PRESENTATION', presentation: 'sequential' },
      { type: 'START', now: 0 },
      { type: 'TICK', deltaMs: 3000, now: 3000 },
    );
  }

  test('the baseline starts hidden', () => {
    assert.equal(expertStarted().baselineRevealed, false);
  });

  test('the clock does not run during the untimed baseline review', () => {
    let s = expertStarted();
    s = sessionReducer(s, { type: 'TICK', deltaMs: 10000, now: 13000 });
    assert.equal(s.msRemaining, 15000, 'reading the baseline must not cost time');
    assert.equal(s.phase, 'playing');
  });

  test('answering is blocked until the baseline is dismissed', () => {
    let s = expertStarted();
    s = sessionReducer(s, { type: 'ANSWER', response: 'suspicious' });
    assert.equal(s.phase, 'playing');
    assert.equal(s.results.length, 0);
  });

  test('the clock starts once the baseline is dismissed', () => {
    let s = run(expertStarted(), { type: 'REVEAL_BASELINE' });
    s = sessionReducer(s, { type: 'TICK', deltaMs: 5000, now: 20000 });
    assert.equal(s.msRemaining, 10000);
  });

  test('expert scores higher than normal for the same answer', () => {
    const normal = sessionReducer(started(expertGame), { type: 'ANSWER', response: 'suspicious' });
    const expert = run(expertStarted(), { type: 'REVEAL_BASELINE' }, { type: 'ANSWER', response: 'suspicious' });
    assert.equal(expert.score, Math.round(normal.score * 1.5));
  });

  test('the baseline is re-hidden for the next round', () => {
    const s = run(
      expertStarted(),
      { type: 'REVEAL_BASELINE' },
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'SKIP_BONUS' },
      { type: 'NEXT_ROUND', now: 9000 },
    );
    assert.equal(s.baselineRevealed, false);
  });

  test('presentation cannot be changed mid-game', () => {
    const s = sessionReducer(started(expertGame), {
      type: 'SET_PRESENTATION',
      presentation: 'sequential',
    });
    assert.equal(s.presentation, 'side-by-side');
  });
});

describe('drawRounds', () => {
  const pool: Round[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({
    id,
    interaction: 'verdict',
    difficulty: i < 2 ? 'hard' : i < 4 ? 'easy' : 'medium',
    artifact: { renderer: 'email', payload: {} },
    prompt: { instruction: 'x' },
    answer: { primary: 'suspicious' },
    explanation: { headline: 'x', detail: 'y' },
  }));

  const withPool = (mutate: (g: GameDef) => void): GameDef =>
    game((g) => {
      g.rounds = pool;
      mutate(g);
    });

  test('slices to roundCount', () => {
    const g = withPool((x) => { x.rules.roundCount = 3; x.rules.shuffleRounds = false; x.rules.difficultyRamp = false; });
    assert.equal(drawRounds(g, 1).length, 3);
  });

  test('never draws more than the pool holds', () => {
    const g = withPool((x) => { x.rules.roundCount = 99; x.rules.shuffleRounds = false; });
    assert.equal(drawRounds(g, 1).length, 6);
  });

  test('preserves authored order when shuffling is off', () => {
    const g = withPool((x) => { x.rules.roundCount = 6; x.rules.shuffleRounds = false; x.rules.difficultyRamp = false; });
    assert.deepEqual(drawRounds(g, 1).map((r) => r.id), ['a', 'b', 'c', 'd', 'e', 'f']);
  });

  test('shuffling is deterministic for a given seed', () => {
    const g = withPool((x) => { x.rules.roundCount = 6; x.rules.shuffleRounds = true; x.rules.difficultyRamp = false; });
    assert.deepEqual(drawRounds(g, 42).map((r) => r.id), drawRounds(g, 42).map((r) => r.id));
  });

  test('different seeds give different orders', () => {
    const g = withPool((x) => { x.rules.roundCount = 6; x.rules.shuffleRounds = true; x.rules.difficultyRamp = false; });
    assert.notDeepEqual(drawRounds(g, 1).map((r) => r.id), drawRounds(g, 999).map((r) => r.id));
  });

  test('the ramp orders easy before medium before hard', () => {
    const g = withPool((x) => { x.rules.roundCount = 6; x.rules.shuffleRounds = false; x.rules.difficultyRamp = true; });
    assert.deepEqual(drawRounds(g, 1).map((r) => r.difficulty), [
      'easy', 'easy', 'medium', 'medium', 'hard', 'hard',
    ]);
  });

  test('the ramp is applied after the draw, so the whole pool is still sampled', () => {
    const g = withPool((x) => { x.rules.roundCount = 2; x.rules.shuffleRounds = true; x.rules.difficultyRamp = true; });
    const ids = new Set<string>();
    for (let seed = 0; seed < 40; seed++) drawRounds(g, seed).forEach((r) => ids.add(r.id));
    assert.ok(ids.size > 2, `expected the draw to reach beyond the easiest rounds, saw ${[...ids]}`);
  });
});

describe('round weighting (E1.7)', () => {
  const weighted = (weights: Array<number | undefined>): GameDef =>
    game((g) => {
      g.rounds = weights.map((w, i) => ({
        id: `w${i}`,
        interaction: 'verdict',
        difficulty: 'easy',
        artifact: { renderer: 'email', payload: {} },
        prompt: { instruction: 'x' },
        answer: { primary: 'suspicious' },
        explanation: { headline: 'x', detail: 'y' },
        ...(w === undefined ? {} : { weight: w }),
      }));
      g.rules.roundCount = weights.filter((w) => w !== 0).length;
      g.rules.shuffleRounds = true;
      g.rules.difficultyRamp = false;
    });

  test('an unweighted pool behaves exactly as before', () => {
    const g = weighted([undefined, undefined, undefined]);
    assert.equal(drawRounds(g, 7).length, 3);
    assert.deepEqual(drawRounds(g, 7).map((r) => r.id), drawRounds(g, 7).map((r) => r.id));
  });

  /** Weight 0 retires a round without deleting the authoring work. */
  test('weight 0 benches a round entirely', () => {
    const g = weighted([1, 0, 1]);
    const ids = new Set<string>();
    for (let seed = 0; seed < 60; seed++) drawRounds(g, seed).forEach((r) => ids.add(r.id));
    assert.equal(ids.has('w1'), false, 'a benched round must never be drawn');
    assert.equal(ids.size, 2);
  });

  test('a heavier round is drawn first far more often', () => {
    const g = weighted([1, 10, 1]);
    g.rules.roundCount = 1;
    let heavyFirst = 0;
    const trials = 400;
    for (let seed = 0; seed < trials; seed++) {
      if (drawRounds(g, seed)[0].id === 'w1') heavyFirst += 1;
    }
    // Fair sampling would be ~33%; weight 10 of 12 should be far above that.
    assert.ok(heavyFirst / trials > 0.6, `heavy round led ${heavyFirst}/${trials} draws`);
  });

  test('every round still appears exactly once in a full draw', () => {
    const g = weighted([1, 5, 2, 8]);
    const drawn = drawRounds(g, 3);
    assert.equal(drawn.length, 4);
    assert.equal(new Set(drawn.map((r) => r.id)).size, 4);
  });

  test('weighted draws stay deterministic for a given seed', () => {
    const g = weighted([1, 5, 2, 8]);
    assert.deepEqual(drawRounds(g, 11).map((r) => r.id), drawRounds(g, 11).map((r) => r.id));
  });

  test('validation rejects a negative weight', () => {
    const g = weighted([1, 1]);
    g.rounds[0].weight = -1;
    const { errors } = validatePack({
      schemaVersion: 1,
      pack: { id: 'test-game', name: 'x', version: '1.0.0' },
      game: g,
    });
    assert.ok(errors.some((e) => e.includes('.weight:')));
  });

  test('validation rejects a pool where everything is benched', () => {
    const g = weighted([0, 0]);
    const { errors } = validatePack({
      schemaVersion: 1,
      pack: { id: 'test-game', name: 'x', version: '1.0.0' },
      game: g,
    });
    assert.ok(errors.some((e) => e.includes('every round has weight 0')));
  });
});

describe('time-attack (E2.1)', () => {
  const ta = () =>
    game((g) => {
      g.rules.mode = 'time-attack';
      g.rules.shuffleRounds = false;
      g.rules.difficultyRamp = false;
      g.timing.sessionSeconds = 30;
      g.timing.countdownBeforeStart = 0;
    });

  const start = () =>
    run(initialSession, { type: 'SELECT_GAME', game: ta(), seed: 1 }, { type: 'START', now: 0 });

  test('arms the session clock', () => {
    assert.equal(start().sessionMsRemaining, 30000);
  });

  test('fixed-rounds has no session clock at all', () => {
    assert.equal(started().sessionMsRemaining, null);
  });

  test('the session clock drains while playing', () => {
    const s = sessionReducer(start(), { type: 'TICK', deltaMs: 5000, now: 5000 });
    assert.equal(s.sessionMsRemaining, 25000);
  });

  test('running out of session time ends the run immediately', () => {
    const s = sessionReducer(start(), { type: 'TICK', deltaMs: 31000, now: 31000 });
    assert.equal(s.phase, 'summary');
    assert.equal(s.endReason, 'out-of-time');
  });

  /** Charging a player for reading the explanation would teach them to skip
   *  the only part of the game that teaches anything. */
  test('the session clock pauses during feedback', () => {
    let s = run(start(), { type: 'ANSWER', response: 'legitimate' });
    assert.equal(s.phase, 'feedback');
    const before = s.sessionMsRemaining;
    s = sessionReducer(s, { type: 'TICK', deltaMs: 4000, now: 9000 });
    assert.equal(s.sessionMsRemaining, before, 'reading time must be free');
  });

  test('time-attack draws the whole pool rather than roundCount', () => {
    const g = ta();
    g.rules.roundCount = 1;
    assert.equal(drawRounds(g, 1).length, g.rounds.length);
  });
});

describe('lives (E2.2)', () => {
  const lifeGame = () =>
    game((g) => {
      g.rules.shuffleRounds = false;
      g.rules.difficultyRamp = false;
      g.rules.livesAllowed = 2;
    });

  test('lives are armed from the pack', () => {
    assert.equal(started(lifeGame()).lives, 2);
  });

  test('a correct answer costs nothing', () => {
    const s = run(started(lifeGame()), { type: 'ANSWER', response: 'suspicious' }, { type: 'SKIP_BONUS' });
    assert.equal(s.lives, 2);
  });

  test('a wrong answer costs a life', () => {
    const s = sessionReducer(started(lifeGame()), { type: 'ANSWER', response: 'legitimate' });
    assert.equal(s.lives, 1);
  });

  test('running out of lives ends the run with the right reason', () => {
    const g = lifeGame();
    g.rules.livesAllowed = 1;
    const s = run(
      started(g),
      { type: 'ANSWER', response: 'legitimate' },
      { type: 'NEXT_ROUND', now: 5000 },
    );
    assert.equal(s.phase, 'summary');
    assert.equal(s.endReason, 'out-of-lives');
  });

  test('a game without lives is unaffected', () => {
    assert.equal(started().lives, null);
  });
});

describe('adaptive difficulty (E2.3)', () => {
  const mixed = (adaptive: boolean) =>
    game((g) => {
      g.rules.shuffleRounds = false;
      g.rules.difficultyRamp = false;
      g.rules.roundCount = 4;
      if (adaptive) g.rules.adaptiveDifficulty = { enabled: true, raiseAfter: 2, lowerAfter: 2 };
      g.rounds = (['easy', 'easy', 'hard', 'easy'] as const).map((d, i) => ({
        id: `a${i}`,
        interaction: 'verdict' as const,
        difficulty: d,
        artifact: { renderer: 'email', payload: {} },
        prompt: { instruction: 'x' },
        answer: { primary: 'suspicious' },
        explanation: { headline: 'x', detail: 'y' },
      }));
    });

  const play = (g: GameDef, response: unknown, times: number) => {
    let s = started(g);
    for (let i = 0; i < times; i++) {
      s = sessionReducer(s, { type: 'ANSWER', response });
      if (s.phase === 'bonus') s = sessionReducer(s, { type: 'SKIP_BONUS' });
      s = sessionReducer(s, { type: 'NEXT_ROUND', now: 1000 * (i + 1) });
    }
    return s;
  };

  test('off by default — order is untouched', () => {
    const s = play(mixed(false), 'suspicious', 2);
    assert.deepEqual(s.rounds.map((r) => r.difficulty), ['easy', 'easy', 'hard', 'easy']);
  });

  test('a streak of correct answers pulls a harder round forward', () => {
    const s = play(mixed(true), 'suspicious', 2);
    assert.equal(s.rounds[2].difficulty, 'hard', 'the hard round should now be next');
    assert.equal(s.rounds.length, 4, 'the drawn set must not change size');
  });

  test('the drawn rounds are the same set, only reordered', () => {
    const before = started(mixed(true)).rounds.map((r) => r.id).sort();
    const after = play(mixed(true), 'suspicious', 2).rounds.map((r) => r.id).sort();
    assert.deepEqual(after, before);
  });

  test('a run of wrong answers reaches for an easier round', () => {
    const g = mixed(true);
    g.rounds[1].difficulty = 'hard';
    g.rounds[2].difficulty = 'hard';
    g.rounds[3].difficulty = 'easy';
    const s = play(g, 'legitimate', 2);
    assert.equal(s.rounds[2].difficulty, 'easy');
  });
});

describe('hints (E2.5)', () => {
  const hintGame = (enabled: boolean) =>
    game((g) => {
      g.rules.shuffleRounds = false;
      g.rules.difficultyRamp = false;
      g.rules.hintsEnabled = enabled;
      g.rounds[0].hint = 'Look at the sender domain.';
    });

  test('a hint is unavailable unless the pack enables them', () => {
    const s = sessionReducer(started(hintGame(false)), { type: 'USE_HINT' });
    assert.equal(s.hintUsed, false);
    assert.equal(s.hintVisible, false);
  });

  test('revealing a hint marks it used', () => {
    const s = sessionReducer(started(hintGame(true)), { type: 'USE_HINT' });
    assert.equal(s.hintUsed, true);
    assert.equal(s.hintVisible, true);
  });

  test('the penalty is charged once, not per reveal', () => {
    const g = hintGame(true);
    g.scoring.penalty.hint = 25;
    let s = run(started(g), { type: 'USE_HINT' }, { type: 'USE_HINT' }, { type: 'USE_HINT' });
    s = sessionReducer(s, { type: 'ANSWER', response: 'suspicious' });
    assert.equal(s.results[0].breakdown.penalty, 25);
  });

  test('a round with no hint stays inert', () => {
    const g = hintGame(true);
    delete g.rounds[0].hint;
    assert.equal(sessionReducer(started(g), { type: 'USE_HINT' }).hintUsed, false);
  });

  test('hint state resets between rounds', () => {
    const s = run(
      started(hintGame(true)),
      { type: 'USE_HINT' },
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'SKIP_BONUS' },
      { type: 'NEXT_ROUND', now: 5000 },
    );
    assert.equal(s.hintUsed, false);
    assert.equal(s.hintVisible, false);
  });
});

describe('pause and resume (E2.7)', () => {
  test('toggles on and off', () => {
    let s = sessionReducer(started(), { type: 'TOGGLE_PAUSE' });
    assert.equal(s.paused, true);
    s = sessionReducer(s, { type: 'TOGGLE_PAUSE' });
    assert.equal(s.paused, false);
  });

  test('the round clock stops while paused', () => {
    let s = sessionReducer(started(), { type: 'TOGGLE_PAUSE' });
    const before = s.msRemaining;
    s = sessionReducer(s, { type: 'TICK', deltaMs: 9000, now: 9000 });
    assert.equal(s.msRemaining, before, 'a paused round must not time out');
    assert.equal(s.phase, 'playing');
  });

  test('paused time is accumulated so duration can exclude it', () => {
    let s = sessionReducer(started(), { type: 'TOGGLE_PAUSE' });
    s = sessionReducer(s, { type: 'TICK', deltaMs: 4000, now: 4000 });
    assert.equal(s.pausedMs, 4000);
  });

  test('answering is ignored while paused', () => {
    const s = run(started(), { type: 'TOGGLE_PAUSE' }, { type: 'ANSWER', response: 'suspicious' });
    assert.equal(s.results.length, 0, 'a paused round must not be answerable');
  });

  test('the session clock also stops while paused', () => {
    const g = game((x) => {
      x.rules.mode = 'time-attack';
      x.timing.sessionSeconds = 30;
      x.timing.countdownBeforeStart = 0;
    });
    let s = run(initialSession, { type: 'SELECT_GAME', game: g, seed: 1 }, { type: 'START', now: 0 });
    s = sessionReducer(s, { type: 'TOGGLE_PAUSE' });
    s = sessionReducer(s, { type: 'TICK', deltaMs: 10000, now: 10000 });
    assert.equal(s.sessionMsRemaining, 30000);
  });

  test('the summary cannot be paused — nothing is running', () => {
    const s = run(
      started(),
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'SKIP_BONUS' },
      { type: 'NEXT_ROUND', now: 5000 },
      { type: 'ANSWER', response: 'legitimate' },
      { type: 'NEXT_ROUND', now: 9000 },
    );
    assert.equal(s.phase, 'summary');
    assert.equal(sessionReducer(s, { type: 'TOGGLE_PAUSE' }).paused, false);
  });

  test('duration excludes paused time', () => {
    const s = {
      ...started(),
      startedAt: 0,
      endedAt: 60000,
      pausedMs: 20000,
    };
    assert.equal(durationMs(s), 40000, 'an interruption must not corrupt the tie-break');
  });
});

describe('replay data (E2.4)', () => {
  test('every result carries the breakdown that explains its score', () => {
    const s = run(started(), { type: 'ANSWER', response: 'suspicious' }, { type: 'SKIP_BONUS' });
    const r = s.results[0];
    assert.equal(r.position, 1);
    assert.equal(r.difficulty, 'easy');
    assert.equal(r.interaction, 'verdict');
    assert.equal(r.renderer, 'email');
    assert.ok(r.breakdown.base > 0);
    assert.ok(r.breakdown.timeRemainingFraction > 0.9, 'answered immediately');
    assert.equal(r.breakdown.penalty, 0);
    assert.ok(r.resolvedAt > 0);
  });

  test('the breakdown reconciles with the points awarded', () => {
    const s = run(started(), { type: 'ANSWER', response: 'suspicious' }, { type: 'SKIP_BONUS' });
    const { breakdown, pointsAwarded } = s.results[0];
    const recomputed =
      Math.round(
        (breakdown.base + breakdown.speedBonus) *
          breakdown.streakMultiplier *
          breakdown.expertMultiplier,
      ) -
      breakdown.penalty +
      breakdown.bonusPoints;
    assert.equal(recomputed, pointsAwarded);
  });

  test('bonus points land on the breakdown', () => {
    const s = run(
      started(),
      { type: 'ANSWER', response: 'suspicious' },
      { type: 'TOGGLE_BONUS_CHIP', id: 'lookalike-domain' },
      { type: 'TOGGLE_BONUS_CHIP', id: 'urgent-language' },
      { type: 'SUBMIT_BONUS' },
    );
    assert.equal(s.results[0].breakdown.bonusPoints, 30);
  });
});
