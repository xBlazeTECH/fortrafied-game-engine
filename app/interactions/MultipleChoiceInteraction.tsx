'use client';

import { useEffect } from 'react';
import type { InteractionProps } from './types';

/**
 * Generic fallback. Used where a drift isn't localised to one line, or by any
 * future pack that just needs "pick one of these".
 *
 * Options live in the artifact payload so the interaction stays content-free.
 */
export default function MultipleChoiceInteraction({
  round,
  phase,
  submitted,
  disabled,
  onSubmit,
}: InteractionProps) {
  const payload = round.artifact.payload as { options?: string[] } | undefined;
  const options = payload?.options ?? [];
  const revealing = phase === 'feedback';
  const answerIndex = round.answer.primary as number;

  useEffect(() => {
    if (disabled || revealing) return;
    const onKey = (e: KeyboardEvent) => {
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= options.length) {
        e.preventDefault();
        onSubmit(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled, revealing, options.length, onSubmit]);

  return (
    <div className="mc-options">
      {options.map((option, i) => {
        const chosen = submitted === i;
        const isAnswer = answerIndex === i;
        const state =
          !revealing ? '' : isAnswer ? ' is-answer' : chosen ? ' is-wrong' : ' is-dimmed';

        return (
          <button
            key={i}
            className={`mc-btn${chosen ? ' is-chosen' : ''}${state}`}
            onClick={() => onSubmit(i)}
            disabled={disabled || revealing}
            aria-pressed={chosen}
          >
            <span className="mc-key" aria-hidden="true">
              {i + 1}
            </span>
            <span className="mc-label">{option}</span>
            {revealing && isAnswer && <span className="mc-tag">✓</span>}
            {revealing && chosen && !isAnswer && <span className="mc-tag">✕</span>}
          </button>
        );
      })}
    </div>
  );
}
