/**
 * Primary-answer grading, one function per interaction.
 *
 * Deliberately separated from the React components in app/interactions/.
 * Grading is called by the session reducer, which is pure and testable
 * without a DOM; if it lived inside a component module the reducer would
 * drag React into every unit test. The components render and emit a
 * response; this module decides whether the response is right.
 */

import { classificationCredit, DEFAULT_OVER_CREDIT } from './scoring';
import type { ClassificationLevel, GameDef, InteractionId, Round, SpotDiffAnswer } from './types';

export interface Grade {
  correct: boolean;
  /** 0–1. Scales the correctness term only. */
  partial: number;
}

const WRONG: Grade = { correct: false, partial: 0 };
const RIGHT: Grade = { correct: true, partial: 1 };

/**
 * `response` is whatever the interaction component emitted. A null response
 * means the round timed out with nothing selected.
 */
export function gradePrimary(round: Round, response: unknown, game: GameDef): Grade {
  if (response === null || response === undefined) return WRONG;

  switch (round.interaction as InteractionId) {
    case 'verdict':
      return response === round.answer.primary ? RIGHT : WRONG;

    case 'classify':
      return gradeClassify(response, round, game);

    case 'spot-diff':
      return gradeSpotDiff(response, round);

    case 'multiple-choice':
      return response === round.answer.primary ? RIGHT : WRONG;

    default:
      return WRONG;
  }
}

function gradeClassify(response: unknown, round: Round, game: GameDef): Grade {
  if (typeof response !== 'string') return WRONG;

  const levels: ClassificationLevel[] = game.vocabulary.classifications ?? [];
  const answer = round.answer.primary;
  if (typeof answer !== 'string') return WRONG;

  const partial = classificationCredit(
    response,
    answer,
    levels,
    game.scoring.overCreditFactor ?? DEFAULT_OVER_CREDIT,
  );

  return { correct: partial >= 1, partial };
}

/**
 * Selecting every line is not a strategy: any selection outside the answer
 * set zeroes the round. Within the answer set, credit is proportional, so a
 * player who finds 1 of 2 risky lines gets half.
 */
function gradeSpotDiff(response: unknown, round: Round): Grade {
  const expected = (round.answer.primary as SpotDiffAnswer | undefined)?.lineIds ?? [];
  if (expected.length === 0) return WRONG;

  const selected = Array.isArray(response) ? (response as string[]) : [response as string];
  const unique = [...new Set(selected.filter((s) => typeof s === 'string'))];
  if (unique.length === 0) return WRONG;

  const answerSet = new Set(expected);
  const hits = unique.filter((id) => answerSet.has(id));
  const falsePositives = unique.length - hits.length;

  if (falsePositives > 0) return WRONG;

  const partial = hits.length / expected.length;
  return { correct: partial >= 1, partial };
}

/** Which vocabulary list backs the bonus phase for this game. */
export function bonusVocabulary(game: GameDef) {
  switch (game.bonus.kind) {
    case 'indicators':
      return game.vocabulary.indicators ?? [];
    case 'data-types':
      return game.vocabulary.dataTypes ?? [];
    case 'severity':
      return game.vocabulary.severities ?? [];
    default:
      return [];
  }
}

/**
 * The chips a round offers. Falls back to the whole vocabulary when the round
 * curates none — validation warns about this, because uncurated chip sets have
 * no distractors and make the bonus trivial.
 */
export function bonusOptionsFor(round: Round, game: GameDef): string[] {
  if (round.bonusOptions && round.bonusOptions.length > 0) return round.bonusOptions;
  return bonusVocabulary(game).map((v) => v.id);
}

/**
 * True when the bonus phase should run for this round.
 *
 * A round whose correct set is empty (a legitimate email has no indicators to
 * find) is skipped rather than shown with nothing to win — SPEC §17.1 makes
 * that a first-class case, not a degenerate one.
 */
export function shouldRunBonus(round: Round, game: GameDef): boolean {
  if (!game.bonus.enabled) return false;
  const correct = round.answer.bonus;
  if (!correct || correct.length === 0) return false;
  return bonusOptionsFor(round, game).length > 0;
}
