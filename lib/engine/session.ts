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
  DEFAULT_EXPERT_MULTIPLIER,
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
  /** The correct answer. Content, not user data — lets analytics build a
   *  confusion matrix without re-loading the pack. */
  expected: unknown;
  msElapsed: number;
  pointsAwarded: number;
  bonus: BonusResult | null;
  hintUsed: boolean;
  streakAfter: number;

  /* ---- replay data (E2.4), also the raw material for analytics (E2.8) ---- */

  /** Where this round sat in the run, 1-based. */
  position: number;
  difficulty: Difficulty;
  interaction: string;
  renderer: string;
  tags: string[];
  /** Why the score came out the way it did — shown on the summary. */
  breakdown: ScoreBreakdown;
  /** Wall-clock at the moment the round resolved. */
  resolvedAt: number;
}

export interface ScoreBreakdown {
  base: number;
  speedBonus: number;
  streakMultiplier: number;
  expertMultiplier: number;
  penalty: number;
  bonusPoints: number;
  /** Fraction of the round clock still unused, 0–1. 0 for untimed rounds. */
  timeRemainingFraction: number;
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
  /** Set while the round's hint is on screen. E2.5. */
  hintVisible: boolean;
  /** The draw seed, kept so a specific run can be reproduced. E2.6. */
  seed: number;
  startedAt: number | null;
  endedAt: number | null;

  /** time-attack: the whole-session clock. null in fixed-rounds. E2.1. */
  sessionMsRemaining: number | null;
  /** E2.7. Freezes every clock without unwinding any state. */
  paused: boolean;
  /** Milliseconds spent paused, so analytics can subtract it from duration. */
  pausedMs: number;
  /** Why the session ended, for the summary and analytics. */
  endReason: EndReason | null;
}

export type EndReason = 'completed' | 'out-of-time' | 'out-of-lives' | 'abandoned';

export type SessionAction =
  | { type: 'SELECT_GAME'; game: GameDef; seed: number }
  | { type: 'SET_PRESENTATION'; presentation: Presentation }
  | { type: 'START'; now: number }
  | { type: 'REVEAL_BASELINE' }
  | { type: 'TICK'; deltaMs: number; now: number }
  | { type: 'ANSWER'; response: unknown }
  | { type: 'USE_HINT' }
  | { type: 'TOGGLE_PAUSE' }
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
  hintVisible: false,
  seed: 0,
  startedAt: null,
  endedAt: null,
  sessionMsRemaining: null,
  paused: false,
  pausedMs: 0,
  endReason: null,
};

/* ===== Reducer =========================================================== */

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'SELECT_GAME': {
      const rounds = drawRounds(action.game, action.seed);
      const timeAttack = action.game.rules.mode === 'time-attack';
      return {
        ...initialSession,
        phase: 'briefing',
        game: action.game,
        rounds,
        lives: action.game.rules.livesAllowed ?? null,
        presentation: 'side-by-side',
        baselineRevealed: true,
        seed: action.seed,
        sessionMsRemaining: timeAttack
          ? Math.max(0, (action.game.timing.sessionSeconds ?? 120) * 1000)
          : null,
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
      if (state.paused) return state; // the round is hidden; nothing to answer
      if (!state.baselineRevealed) return state; // can't answer what you haven't seen
      return resolveRound(state, action.response, true);
    }

    case 'USE_HINT': {
      if (state.phase !== 'playing' || state.paused) return state;
      if (!state.game?.rules.hintsEnabled) return state;
      const round = currentRound(state);
      if (!round?.hint) return state;
      // The penalty is charged once, however many times the hint is reopened.
      return { ...state, hintUsed: true, hintVisible: true };
    }

    /**
     * E2.7. Freezes every clock without unwinding state, so a rep can
     * interrupt a player and resume exactly where they were. Deliberately
     * unavailable on the summary — there is nothing running to pause.
     */
    case 'TOGGLE_PAUSE': {
      const pausable =
        state.phase === 'playing' || state.phase === 'bonus' || state.phase === 'countdown';
      if (!pausable) return state;
      return { ...state, paused: !state.paused };
    }

    case 'TOGGLE_BONUS_CHIP': {
      if (state.phase !== 'bonus' || !state.game || state.paused) return state;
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
      return state.phase === 'bonus' && !state.paused ? resolveBonus(state, false) : state;

    case 'SKIP_BONUS':
      return state.phase === 'bonus' && !state.paused ? resolveBonus(state, true) : state;

    case 'NEXT_ROUND': {
      if (state.phase !== 'feedback' || !state.game) return state;
      return advance(state, action.now);
    }

    // Resets completely. Analytics records an abandoned run from the quit
    // handler *before* dispatching this — keeping half a session alive in the
    // reducer just so a later feature can read it would be the wrong trade.
    case 'ABANDON':
      return initialSession;

    default:
      return state;
  }
}

/* ===== Phase helpers ===================================================== */

function tick(state: SessionState, deltaMs: number, now: number): SessionState {
  if (state.paused) {
    return { ...state, pausedMs: state.pausedMs + deltaMs };
  }

  // time-attack: the session clock runs during play and the bonus, but not
  // during feedback — charging a player for reading the explanation would
  // teach them to skip the only part that teaches anything.
  if (
    state.sessionMsRemaining !== null &&
    (state.phase === 'playing' || state.phase === 'bonus')
  ) {
    const sessionLeft = state.sessionMsRemaining - deltaMs;
    if (sessionLeft <= 0) {
      return {
        ...state,
        sessionMsRemaining: 0,
        phase: 'summary',
        endedAt: now,
        endReason: 'out-of-time',
      };
    }
    state = { ...state, sessionMsRemaining: sessionLeft };
  }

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

  const expertMultiplier =
    state.presentation === 'sequential'
      ? (game.scoring.expertMultiplier ?? DEFAULT_EXPERT_MULTIPLIER)
      : 1;

  const result: RoundResult = {
    roundId: round.id,
    correct: grade.correct,
    partial: grade.partial,
    answered,
    response,
    expected: round.answer.primary,
    msElapsed: msLimit > 0 ? msLimit - state.msRemaining : 0,
    pointsAwarded: score.points,
    bonus: null,
    hintUsed: state.hintUsed,
    streakAfter,

    // Replay data (E2.4) — enough to reconstruct why the score came out the
    // way it did, and the raw material analytics aggregates (E2.8).
    position: state.index + 1,
    difficulty: round.difficulty,
    interaction: round.interaction,
    renderer: round.artifact.renderer,
    tags: round.tags ?? [],
    breakdown: {
      base: score.base,
      speedBonus: score.speedBonus,
      streakMultiplier: score.streakMultiplier,
      expertMultiplier,
      penalty: score.penalty,
      bonusPoints: 0,
      timeRemainingFraction: msLimit > 0 ? state.msRemaining / msLimit : 0,
    },
    resolvedAt: Date.now(),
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
    breakdown: { ...last.breakdown, bonusPoints: points },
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
  const outOfTime = state.sessionMsRemaining !== null && state.sessionMsRemaining <= 0;

  if (outOfRounds || outOfLives || outOfTime) {
    return {
      ...state,
      phase: 'summary',
      endedAt: now,
      endReason: outOfLives ? 'out-of-lives' : outOfTime ? 'out-of-time' : 'completed',
    };
  }

  const expert = state.presentation === 'sequential';
  const rounds = adaptOrder(state, nextIndex);

  return {
    ...state,
    phase: 'playing',
    rounds,
    index: nextIndex,
    lastResponse: undefined,
    lastGrade: null,
    bonusSelection: [],
    hintUsed: false,
    hintVisible: false,
    baselineRevealed: !expert,
    ...roundClock(game, rounds[nextIndex]),
  };
}

/**
 * Adaptive difficulty. E2.3.
 *
 * Reorders only the rounds still ahead of the player, swapping the one that
 * best matches their current form into the next slot. The drawn set never
 * changes, so `roundCount`, the seeded draw, and analytics all stay honest —
 * a run is still the same rounds, just met in a different order.
 *
 * Off unless a pack enables it.
 */
function adaptOrder(state: SessionState, nextIndex: number): Round[] {
  const cfg = state.game?.rules.adaptiveDifficulty;
  if (!cfg?.enabled) return state.rounds;

  const recent = state.results.slice(-Math.max(cfg.raiseAfter, cfg.lowerAfter));
  if (recent.length === 0) return state.rounds;

  const correctRun = trailingRun(state.results, true);
  const wrongRun = trailingRun(state.results, false);

  let want: Difficulty | null = null;
  if (correctRun >= cfg.raiseAfter) want = 'hard';
  else if (wrongRun >= cfg.lowerAfter) want = 'easy';
  if (!want) return state.rounds;

  const upcoming = state.rounds.slice(nextIndex);
  const pick = upcoming.findIndex((r) => r.difficulty === want);
  // Nothing of that difficulty left — leave the order alone rather than
  // shuffling for the sake of it.
  if (pick <= 0) return state.rounds;

  const rounds = [...state.rounds];
  const from = nextIndex + pick;
  const [moved] = rounds.splice(from, 1);
  rounds.splice(nextIndex, 0, moved);
  return rounds;
}

/** Length of the trailing run of results matching `correct`. */
function trailingRun(results: RoundResult[], correct: boolean): number {
  let n = 0;
  for (let i = results.length - 1; i >= 0; i--) {
    if (results[i].correct === correct) n += 1;
    else break;
  }
  return n;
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

  // time-attack draws everything and lets the session clock decide when the
  // run ends, so a fast player is never cut short by roundCount.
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

/** Wall-clock spent playing, with paused time removed — otherwise a rep
 *  interrupting a player would corrupt the leaderboard tie-break. */
export function durationMs(state: SessionState): number {
  if (state.startedAt === null) return 0;
  const elapsed = Math.max(0, (state.endedAt ?? state.startedAt) - state.startedAt);
  return Math.max(0, elapsed - state.pausedMs);
}

/** Whole-session clock, or null in fixed-rounds. E2.1. */
export function sessionSecondsLeft(state: SessionState): number | null {
  return state.sessionMsRemaining === null ? null : Math.ceil(state.sessionMsRemaining / 1000);
}

/** True while any clock should be running. Pause and the un-dismissed Expert
 *  baseline both hold it. */
export function clockRunning(state: SessionState): boolean {
  if (state.paused) return false;
  if (state.phase === 'countdown') return true;
  if (state.phase === 'playing') return state.baselineRevealed && state.msLimit > 0;
  if (state.phase === 'bonus') return state.msLimit > 0;
  return false;
}

/** The hint for the current round, when the pack allows hints and one exists. */
export function availableHint(state: SessionState): string | null {
  if (!state.game?.rules.hintsEnabled) return null;
  return currentRound(state)?.hint ?? null;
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
