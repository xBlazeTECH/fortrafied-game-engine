/**
 * Session state machine. SPEC.md §6.1.
 *
 *   idle → briefing → countdown → playing → [bonus] → feedback → … → summary
 *
 * The reducer is pure and synchronous. Timers dispatch TICK and nothing else
 * touches state, which is what makes the entire game loop testable with no
 * DOM and no fake clock.
 *
 * Randomness is injected (`seed`) rather than read from Math.random inside the
 * reducer, so a test can assert on an exact round order.
 */

import { bonusOptionsFor, gradePrimary, shouldRunBonus } from './grading';
import {
  gradeBonusSelection,
  nextStreak,
  scoreBonus,
  scoreRound,
  type BonusGrade,
} from './scoring';
import type { Difficulty, GameDef, Round } from './types';

export type Phase =
  | 'idle'
  | 'briefing'
  | 'countdown'
  | 'playing'
  | 'bonus'
  | 'feedback'
  | 'summary';

export type Presentation = 'side-by-side' | 'sequential';

export interface BonusResult {
  selected: string[];
  hits: string[];
  misses: string[];
  falsePositives: string[];
  pointsAwarded: number;
  skipped: boolean;
}

export interface RoundResult {
  roundId: string;
  correct: boolean;
  partial: number;
  answered: boolean;
  response: unknown;
  msElapsed: number;
  pointsAwarded: number;
  bonus: BonusResult | null;
  hintUsed: boolean;
  streakAfter: number;
}

export interface SessionState {
  phase: Phase;
  game: GameDef | null;
  presentation: Presentation;
  /** Expert mode reveals the baseline before the clock starts. */
  baselineRevealed: boolean;
  rounds: Round[];
  index: number;
  score: number;
  streak: number;
  bestStreak: number;
  lives: number | null;
  results: RoundResult[];
  /** Milliseconds left on the current clock — round clock or bonus clock. */
  msRemaining: number;
  msLimit: number;
  countdownRemaining: number;
  /** Set once the round is answered, so feedback can render the selection. */
  lastResponse: unknown;
  lastGrade: { correct: boolean; partial: number } | null;
  bonusSelection: string[];
  hintUsed: boolean;
  startedAt: number | null;
  endedAt: number | null;
}

export type SessionAction =
  | { type: 'SELECT_GAME'; game: GameDef; seed: number }
  | { type: 'SET_PRESENTATION'; presentation: Presentation }
  | { type: 'START'; now: number }
  | { type: 'REVEAL_BASELINE' }
  | { type: 'TICK'; deltaMs: number; now: number }
  | { type: 'ANSWER'; response: unknown }
  | { type: 'USE_HINT' }
  | { type: 'TOGGLE_BONUS_CHIP'; id: string }
  | { type: 'SUBMIT_BONUS' }
  | { type: 'SKIP_BONUS' }
  | { type: 'NEXT_ROUND'; now: number }
  | { type: 'ABANDON' };

export const initialSession: SessionState = {
  phase: 'idle',
  game: null,
  presentation: 'side-by-side',
  baselineRevealed: true,
  rounds: [],
  index: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  lives: null,
  results: [],
  msRemaining: 0,
  msLimit: 0,
  countdownRemaining: 0,
  lastResponse: undefined,
  lastGrade: null,
  bonusSelection: [],
  hintUsed: false,
  startedAt: null,
  endedAt: null,
};

/* ===== Reducer =========================================================== */

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'SELECT_GAME': {
      const rounds = drawRounds(action.game, action.seed);
      return {
        ...initialSession,
        phase: 'briefing',
        game: action.game,
        rounds,
        lives: action.game.rules.livesAllowed ?? null,
        presentation: 'side-by-side',
        baselineRevealed: true,
      };
    }

    case 'SET_PRESENTATION': {
      if (state.phase !== 'briefing') return state;
      return { ...state, presentation: action.presentation };
    }

    case 'START': {
      if (!state.game || state.rounds.length === 0) return state;
      const countdown = state.game.timing.countdownBeforeStart;
      const expert = state.presentation === 'sequential';
      return {
        ...state,
        // Expert still enters 'playing'; the clock simply doesn't run until
        // the baseline is dismissed. One phase beats a parallel state machine.
        phase: countdown > 0 ? 'countdown' : 'playing',
        countdownRemaining: countdown * 1000,
        baselineRevealed: !expert,
        startedAt: action.now,
        ...roundClock(state.game, state.rounds[0]),
      };
    }

    // Expert mode: the baseline review is untimed on purpose. Timing
    // memorisation rewards fast reading, not security judgement.
    case 'REVEAL_BASELINE': {
      if (state.phase !== 'playing' || state.baselineRevealed) return state;
      return { ...state, baselineRevealed: true };
    }

    case 'TICK':
      return tick(state, action.deltaMs, action.now);

    case 'ANSWER': {
      if (state.phase !== 'playing' || !state.game) return state;
      if (!state.baselineRevealed) return state; // can't answer what you haven't seen
      return resolveRound(state, action.response, true);
    }

    case 'USE_HINT': {
      if (state.phase !== 'playing') return state;
      return { ...state, hintUsed: true };
    }

    case 'TOGGLE_BONUS_CHIP': {
      if (state.phase !== 'bonus' || !state.game) return state;
      const single = state.game.bonus.requireAll && state.game.bonus.kind === 'severity';
      if (single) {
        return { ...state, bonusSelection: [action.id] };
      }
      const has = state.bonusSelection.includes(action.id);
      return {
        ...state,
        bonusSelection: has
          ? state.bonusSelection.filter((id) => id !== action.id)
          : [...state.bonusSelection, action.id],
      };
    }

    case 'SUBMIT_BONUS':
      return state.phase === 'bonus' ? resolveBonus(state, false) : state;

    case 'SKIP_BONUS':
      return state.phase === 'bonus' ? resolveBonus(state, true) : state;

    case 'NEXT_ROUND': {
      if (state.phase !== 'feedback' || !state.game) return state;
      return advance(state, action.now);
    }

    case 'ABANDON':
      return initialSession;

    default:
      return state;
  }
}

/* ===== Phase helpers ===================================================== */

function tick(state: SessionState, deltaMs: number, now: number): SessionState {
  if (state.phase === 'countdown') {
    const remaining = state.countdownRemaining - deltaMs;
    if (remaining > 0) return { ...state, countdownRemaining: remaining };
    return { ...state, phase: 'playing', countdownRemaining: 0 };
  }

  if (state.phase === 'playing') {
    // Untimed rounds and the un-dismissed Expert baseline both hold the clock.
    if (state.msLimit <= 0 || !state.baselineRevealed) return state;

    const remaining = state.msRemaining - deltaMs;
    if (remaining > 0) return { ...state, msRemaining: remaining };
    return resolveRound({ ...state, msRemaining: 0 }, null, false);
  }

  if (state.phase === 'bonus') {
    if (state.msLimit <= 0) return state;
    const remaining = state.msRemaining - deltaMs;
    if (remaining > 0) return { ...state, msRemaining: remaining };
    return resolveBonus({ ...state, msRemaining: 0 }, false);
  }

  return state;
}

/**
 * Scores the primary answer, then routes to the bonus phase or straight to
 * feedback. The bypass is the important part: with bonus disabled, or with a
 * round that has nothing to find, this goes playing -> feedback with no
 * bonus term in the score and no change to pacing. SPEC §6.4.
 */
function resolveRound(state: SessionState, response: unknown, answered: boolean): SessionState {
  const game = state.game!;
  const round = state.rounds[state.index];

  const grade = gradePrimary(round, response, game);
  const msLimit = state.msLimit;

  const score = scoreRound({
    scoring: game.scoring,
    difficulty: round.difficulty,
    partial: grade.partial,
    answered,
    msRemaining: state.msRemaining,
    msLimit,
    streak: state.streak,
    hintUsed: state.hintUsed,
    expert: state.presentation === 'sequential',
    pointsOverride: round.points,
  });

  const streakAfter = nextStreak(state.streak, grade.partial);

  const next: SessionState = {
    ...state,
    score: clampScore(state.score + score.points, game),
    streak: streakAfter,
    bestStreak: Math.max(state.bestStreak, streakAfter),
    lastResponse: response,
    lastGrade: grade,
  };

  const result: RoundResult = {
    roundId: round.id,
    correct: grade.correct,
    partial: grade.partial,
    answered,
    response,
    msElapsed: msLimit > 0 ? msLimit - state.msRemaining : 0,
    pointsAwarded: score.points,
    bonus: null,
    hintUsed: state.hintUsed,
    streakAfter,
  };

  // The bonus is a follow-up to a call the player actually got right. Asking
  // "which tells did you spot?" of someone who just called a phish legitimate
  // is incoherent, and it lengthens a round they have already lost. Timeouts
  // skip it for the same reason — they never made a call at all.
  const earnedBonusPhase = answered && grade.partial > 0;

  if (earnedBonusPhase && shouldRunBonus(round, game)) {
    return {
      ...next,
      phase: 'bonus',
      results: [...state.results, result],
      bonusSelection: [],
      msLimit: game.bonus.windowSeconds * 1000,
      msRemaining: game.bonus.windowSeconds * 1000,
    };
  }

  return {
    ...next,
    phase: 'feedback',
    results: [...state.results, result],
    lives: decrementLives(state, grade.correct),
  };
}

function resolveBonus(state: SessionState, skipped: boolean): SessionState {
  const game = state.game!;
  const round = state.rounds[state.index];
  const correct = round.answer.bonus ?? [];

  const selection = skipped ? [] : state.bonusSelection;
  const grade: BonusGrade = gradeBonusSelection(selection, correct);
  const points = skipped ? 0 : scoreBonus(game.bonus, grade);

  const results = [...state.results];
  const last = results[results.length - 1];
  results[results.length - 1] = {
    ...last,
    pointsAwarded: last.pointsAwarded + points,
    bonus: {
      selected: selection,
      hits: grade.hits,
      misses: grade.misses,
      falsePositives: grade.falsePositives,
      pointsAwarded: points,
      skipped,
    },
  };

  return {
    ...state,
    phase: 'feedback',
    score: clampScore(state.score + points, game),
    results,
    lives: decrementLives(state, last.correct),
  };
}

function advance(state: SessionState, now: number): SessionState {
  const game = state.game!;
  const nextIndex = state.index + 1;

  const outOfRounds = nextIndex >= state.rounds.length;
  const outOfLives = state.lives !== null && state.lives <= 0;

  if (outOfRounds || outOfLives) {
    return { ...state, phase: 'summary', endedAt: now };
  }

  const expert = state.presentation === 'sequential';

  return {
    ...state,
    phase: 'playing',
    index: nextIndex,
    lastResponse: undefined,
    lastGrade: null,
    bonusSelection: [],
    hintUsed: false,
    baselineRevealed: !expert,
    ...roundClock(game, state.rounds[nextIndex]),
  };
}

/* ===== Round drawing ===================================================== */

/**
 * Draws the playable set: shuffle, slice to roundCount, then optionally order
 * easy → hard. The ramp is applied *after* the slice so a run still samples
 * the whole pool rather than always drawing the easiest rounds.
 *
 * Rounds may carry a `weight` (E1.7). Weight 0 benches a round entirely —
 * useful for retiring a round that reviews badly without deleting the work.
 */
export function drawRounds(game: GameDef, seed: number): Round[] {
  const pool = game.rounds.filter((r) => (r.weight ?? 1) > 0);
  const rng = mulberry32(seed);

  const ordered = game.rules.shuffleRounds ? weightedShuffle(pool, rng) : pool;

  const count =
    game.rules.mode === 'fixed-rounds' && game.rules.roundCount
      ? Math.min(game.rules.roundCount, ordered.length)
      : ordered.length;

  const drawn = ordered.slice(0, count);

  if (game.rules.difficultyRamp) {
    const weight: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
    drawn.sort((a, b) => weight[a.difficulty] - weight[b.difficulty]);
  }

  return drawn;
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Weighted sampling without replacement, via the exponential-key method:
 * order by `-ln(u) / weight`. A round with weight 3 is three times as likely
 * to land near the front as one with weight 1, and every round still appears
 * exactly once, so `roundCount` semantics are unchanged.
 *
 * Falls back to a plain shuffle when nothing is weighted, so the common case
 * stays identical to before.
 */
function weightedShuffle(items: Round[], rng: () => number): Round[] {
  if (!items.some((r) => (r.weight ?? 1) !== 1)) return shuffle(items, rng);

  return items
    .map((round) => {
      const weight = round.weight ?? 1;
      const u = Math.max(rng(), Number.EPSILON);
      return { round, key: -Math.log(u) / weight };
    })
    .sort((a, b) => a.key - b.key)
    .map((entry) => entry.round);
}

/** Small deterministic PRNG — a seeded draw can be reproduced in a test. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ===== Small helpers ===================================================== */

function roundClock(game: GameDef, round: Round | undefined) {
  const seconds = round?.timeLimitSeconds ?? game.timing.perRoundSeconds;
  const ms = Math.max(0, seconds * 1000);
  return { msLimit: ms, msRemaining: ms };
}

function decrementLives(state: SessionState, correct: boolean): number | null {
  if (state.lives === null) return null;
  return correct ? state.lives : state.lives - 1;
}

function clampScore(score: number, game: GameDef): number {
  return game.scoring.floorAtZero ? Math.max(0, score) : score;
}

/* ===== Selectors ========================================================= */

export function currentRound(state: SessionState): Round | null {
  return state.rounds[state.index] ?? null;
}

export function progress(state: SessionState): { current: number; total: number } {
  return { current: Math.min(state.index + 1, state.rounds.length), total: state.rounds.length };
}

export function accuracy(state: SessionState): number {
  if (state.results.length === 0) return 0;
  const correct = state.results.filter((r) => r.correct).length;
  return correct / state.results.length;
}

export function bonusPointsTotal(state: SessionState): number {
  return state.results.reduce((sum, r) => sum + (r.bonus?.pointsAwarded ?? 0), 0);
}

export function durationMs(state: SessionState): number {
  if (state.startedAt === null) return 0;
  return Math.max(0, (state.endedAt ?? state.startedAt) - state.startedAt);
}

export function isTimeWarning(state: SessionState, game: GameDef | null): boolean {
  if (!game || state.phase !== 'playing' || state.msLimit <= 0) return false;
  return state.msRemaining <= game.timing.warnAtSeconds * 1000;
}

/** The chips to show in the bonus phase, in vocabulary order. */
export function bonusChipIds(state: SessionState): string[] {
  const round = currentRound(state);
  if (!round || !state.game) return [];
  return bonusOptionsFor(round, state.game);
}
