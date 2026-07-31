'use client';

import { useEffect, useState } from 'react';
import { isOverClassified } from '@/lib/engine/scoring';
import type { ClassificationLevel } from '@/lib/engine/types';
import type { InteractionProps } from './types';

/**
 * Sensitive Situation. Four ranked levels, ordered least → most sensitive.
 *
 * Definitions are visible in-game, not assumed knowledge. A booth player has
 * never seen this taxonomy, and guessing blind isn't a game.
 */
export default function ClassifyInteraction({
  round,
  game,
  phase,
  submitted,
  disabled,
  onSubmit,
}: InteractionProps) {
  const [expanded, setExpanded] = useState<string | null>(null);

  const levels: ClassificationLevel[] = [...(game.vocabulary.classifications ?? [])].sort(
    (a, b) => a.rank - b.rank,
  );

  const revealing = phase === 'feedback';
  const answer = round.answer.primary as string;
  const chosenId = typeof submitted === 'string' ? submitted : null;
  const over = chosenId ? isOverClassified(chosenId, answer, levels) : false;

  useEffect(() => {
    if (disabled || revealing) return;
    const onKey = (e: KeyboardEvent) => {
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= levels.length) {
        e.preventDefault();
        onSubmit(levels[n - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled, revealing, levels, onSubmit]);

  return (
    <div className="classify">
      <div className="classify-scale" aria-hidden="true">
        <span>Least sensitive</span>
        <span className="classify-scale-line" />
        <span>Most sensitive</span>
      </div>

      <div className="classify-options">
        {levels.map((level, i) => {
          const chosen = chosenId === level.id;
          const isAnswer = answer === level.id;
          const state =
            !revealing ? '' : isAnswer ? ' is-answer' : chosen ? ' is-wrong' : ' is-dimmed';

          return (
            <div key={level.id} className={`classify-option${chosen ? ' is-chosen' : ''}${state}`}>
              <button
                className="classify-btn"
                onClick={() => onSubmit(level.id)}
                disabled={disabled || revealing}
                aria-pressed={chosen}
              >
                <span className="classify-rank" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="classify-label">{level.label}</span>
                {revealing && isAnswer && (
                  <span className="classify-tag">✓ Correct</span>
                )}
                {revealing && chosen && !isAnswer && (
                  <span className="classify-tag">{over ? '↑ Over-classified' : '↓ Under-classified'}</span>
                )}
              </button>

              {level.description && (
                <button
                  className="classify-info"
                  onClick={() => setExpanded(expanded === level.id ? null : level.id)}
                  aria-expanded={expanded === level.id}
                  aria-label={`What does ${level.label} mean?`}
                >
                  {expanded === level.id ? '×' : '?'}
                </button>
              )}

              {expanded === level.id && level.description && (
                <p className="classify-desc">{level.description}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
