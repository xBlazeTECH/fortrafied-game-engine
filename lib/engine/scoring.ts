/**
 * Scoring. SPEC.md §11.1.
 *
 * Pure functions, no React, no clock reads. Everything the caller needs is an
 * argument, which is what makes the whole scoring model unit-testable.
 *
 * Design intent: speed and streak are the drama. Default penalties are zero —
 * punishing wrong answers makes casual players quit, and withholding the bonus
 * is already signal enough.
 */

import type { BonusConfig, ClassificationLevel, Difficulty, ScoringConfig } from './types';

export const DEFAULT_OVER_CREDIT = 0.4;
export const DEFAULT_EXPERT_MULTIPLIER = 1.5;

export interface RoundScoreInput {
  scoring: ScoringConfig;
  difficulty: Difficulty;
  /** 0–1 from the interaction's gradePrimary. 1 is an exact answer. */
  partial: number;
  answered: boolean;
  msRemaining: number;
  msLimit: number;
  /** Streak *before* this round. */
  streak: number;
  hintUsed: boolean;
  /** Drift Expert mode. */
  expert?: boolean;
  /** Per-round override of scoring.basePoints. */
  pointsOverride?: number;
}

export interface RoundScore {
  points: number;
  base: number;
  speedBonus: number;
  streakMultiplier: number;
  penalty: number;
}

/**
 * A partial answer earns credit but not a win: no speed bonus, and the streak
 * does not advance (see `nextStreak`). Only an exact answer is a win.
 */
export function scoreRound(input: RoundScoreInput): RoundScore {
  const { scoring, difficulty, partial, answered, streak, hintUsed } = input;

  const exact = partial >= 1;
  const basePoints = input.pointsOverride ?? scoring.basePoints;
  const difficultyMult = scoring.difficultyMultiplier[difficulty] ?? 1;

  const base = partial > 0 ? basePoints * difficultyMult * partial : 0;
  const speedBonus = exact ? computeSpeedBonus(scoring, input.msRemaining, input.msLimit) : 0;
  const streakMultiplier = exact ? streakMultiplierFor(scoring, streak) : 1;

  let penalty = 0;
  if (!answered) penalty += scoring.penalty.timeout;
  else if (partial <= 0) penalty += scoring.penalty.wrong;
  if (hintUsed) penalty += scoring.penalty.hint;

  const expertMult = input.expert ? (scoring.expertMultiplier ?? DEFAULT_EXPERT_MULTIPLIER) : 1;

  let points = Math.round((base + speedBonus) * streakMultiplier * expertMult) - penalty;
  if (scoring.floorAtZero && points < 0) points = 0;

  return {
    points,
    base: Math.round(base),
    speedBonus: Math.round(speedBonus),
    streakMultiplier,
    penalty,
  };
}

/** Linear in the fraction of the clock left. Untimed rounds earn no speed bonus. */
export function computeSpeedBonus(
  scoring: ScoringConfig,
  msRemaining: number,
  msLimit: number,
): number {
  if (msLimit <= 0) return 0;
  const fraction = clamp(msRemaining / msLimit, 0, 1);
  return scoring.speedBonus.maxBonus * fraction;
}

export function streakMultiplierFor(scoring: ScoringConfig, streak: number): number {
  if (!scoring.streak.enabled || streak <= 0) return 1;
  return Math.min(1 + streak * scoring.streak.bonusPerStep, scoring.streak.maxMultiplier);
}

/** Only an exact answer continues a streak. Partial credit breaks it. */
export function nextStreak(current: number, partial: number): number {
  return partial >= 1 ? current + 1 : 0;
}

/* ===== Bonus ============================================================= */

export interface BonusGrade {
  hits: string[];
  misses: string[];
  falsePositives: string[];
}

/**
 * Compares a player's chip selection against the correct set.
 * Shared by all three bonus kinds — this is the only place it's implemented.
 */
export function gradeBonusSelection(selected: string[], correct: string[]): BonusGrade {
  const chosen = new Set(selected);
  const answer = new Set(correct);

  return {
    hits: correct.filter((id) => chosen.has(id)),
    misses: correct.filter((id) => !chosen.has(id)),
    falsePositives: selected.filter((id) => !answer.has(id)),
  };
}

/**
 * The false-positive penalty is what makes the bonus a decision. Without it,
 * selecting every chip is optimal and the phase teaches nothing.
 *
 * No speed component and no streak effect: momentum belongs to the primary
 * answer, so a player who ignores the bonus can still top the leaderboard.
 */
export function scoreBonus(config: BonusConfig, grade: BonusGrade): number {
  if (!config.enabled) return 0;

  if (config.requireAll) {
    const perfect = grade.misses.length === 0 && grade.falsePositives.length === 0;
    return perfect ? grade.hits.length * config.pointsPerCorrect : 0;
  }

  const points =
    grade.hits.length * config.pointsPerCorrect -
    grade.falsePositives.length * config.penaltyPerFalsePositive;

  return config.floorAtZero ? Math.max(0, points) : points;
}

/* ===== Classification credit ============================================= */

/**
 * Upward-only partial credit. SPEC §11.1, decision 6.
 *
 *   exact                 -> 1.0
 *   over-classified by n  -> overCreditFactor ^ n
 *   under-classified      -> 0
 *
 * Over-classifying is a business friction. Under-classifying is a breach.
 * The scoring says so.
 */
export function classificationCredit(
  guessId: string,
  answerId: string,
  levels: ClassificationLevel[],
  overCreditFactor: number = DEFAULT_OVER_CREDIT,
): number {
  if (guessId === answerId) return 1;

  const guess = levels.find((l) => l.id === guessId);
  const answer = levels.find((l) => l.id === answerId);
  if (!guess || !answer) return 0;

  const delta = guess.rank - answer.rank;
  if (delta < 0) return 0; // under-classified

  return round4(Math.pow(overCreditFactor, delta));
}

/** True when the player named a higher level than the answer — used by the
 *  feedback screen, which must say why partial credit was awarded. */
export function isOverClassified(
  guessId: string,
  answerId: string,
  levels: ClassificationLevel[],
): boolean {
  const guess = levels.find((l) => l.id === guessId);
  const answer = levels.find((l) => l.id === answerId);
  if (!guess || !answer) return false;
  return guess.rank > answer.rank;
}

/* ===== helpers =========================================================== */

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}
