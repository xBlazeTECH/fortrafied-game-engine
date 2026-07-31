'use client';

import { bonusTermsFor } from '@/lib/engine/grading';
import { isOverClassified } from '@/lib/engine/scoring';
import type { RoundResult } from '@/lib/engine/session';
import type { GameDef, Round } from '@/lib/engine/types';

interface Props {
  game: GameDef;
  round: Round;
  result: RoundResult;
  isLast: boolean;
  onNext(): void;
}

/**
 * Post-round feedback.
 *
 * Correct/incorrect is never signalled by colour alone — always an icon plus
 * a word (SPEC §12.1). Partial credit is *named*, because a practitioner who
 * scores 40 on a 100-point round will ask why, and at a booth they'll ask out
 * loud.
 */
export default function FeedbackBar({ game, round, result, isLast, onNext }: Props) {
  const { verdict, icon, tone } = describe(game, round, result);
  const vocab = bonusTermsFor(round, game);
  const labelFor = (id: string) => vocab.find((v) => v.id === id)?.label ?? id;

  return (
    <div className={`feedback feedback-${tone}`} role="status">
      <div className="feedback-head">
        <span className="feedback-icon" aria-hidden="true">
          {icon}
        </span>
        <div className="feedback-head-text">
          <span className="feedback-verdict">{verdict}</span>
          <h3 className="feedback-headline">{round.explanation.headline}</h3>
        </div>
        <span className="feedback-points">
          {result.pointsAwarded > 0 ? `+${result.pointsAwarded}` : result.pointsAwarded}
        </span>
      </div>

      {game.feedback.showExplanation && (
        <p className="feedback-detail">{round.explanation.detail}</p>
      )}

      {result.bonus && !result.bonus.skipped && (
        <div className="feedback-bonus">
          {result.bonus.hits.length > 0 && (
            <span className="feedback-bonus-group is-hit">
              <span aria-hidden="true">✓</span> Spotted: {result.bonus.hits.map(labelFor).join(', ')}
            </span>
          )}
          {result.bonus.misses.length > 0 && (
            <span className="feedback-bonus-group is-miss">
              <span aria-hidden="true">○</span> Missed: {result.bonus.misses.map(labelFor).join(', ')}
            </span>
          )}
          {result.bonus.falsePositives.length > 0 && (
            <span className="feedback-bonus-group is-fp">
              <span aria-hidden="true">✕</span> Not present:{' '}
              {result.bonus.falsePositives.map(labelFor).join(', ')}
            </span>
          )}
        </div>
      )}

      {result.bonus?.skipped && (
        <p className="feedback-bonus-skipped muted">
          Bonus skipped — the tells were: {(round.answer.bonus ?? []).map(labelFor).join(', ')}
        </p>
      )}

      {(round.explanation.indicators ?? []).length > 0 && (
        <ul className="feedback-indicators">
          {round.explanation.indicators!.map((text, i) => (
            <li key={i}>{text}</li>
          ))}
        </ul>
      )}

      {round.explanation.reference && (
        <p className="feedback-reference muted">
          {round.explanation.reference.label} —{' '}
          <span className="mono">{round.explanation.reference.url}</span>
        </p>
      )}

      <button className="btn btn-primary feedback-next" onClick={onNext} autoFocus>
        {isLast ? 'See results' : 'Next round'} →
      </button>
    </div>
  );
}

function describe(game: GameDef, round: Round, result: RoundResult) {
  if (!result.answered) {
    return { verdict: 'Out of time', icon: '⏱', tone: 'timeout' as const };
  }
  if (result.correct) {
    return { verdict: 'Correct', icon: '✓', tone: 'correct' as const };
  }
  if (result.partial > 0) {
    // Name the rule that fired. SPEC §11.1.
    const levels = game.vocabulary.classifications ?? [];
    const over =
      round.interaction === 'classify' &&
      typeof result.response === 'string' &&
      isOverClassified(result.response, round.answer.primary as string, levels);

    return {
      verdict: over
        ? 'Over-classified — safer direction, partial credit'
        : `Partial credit (${Math.round(result.partial * 100)}%)`,
      icon: '≈',
      tone: 'partial' as const,
    };
  }
  return { verdict: 'Not quite', icon: '✕', tone: 'wrong' as const };
}
