'use client';

import { useEffect } from 'react';
import type { InteractionProps } from './types';

const CHOICES = [
  { value: 'legitimate', label: 'Legitimate', icon: '✓', key: '1' },
  { value: 'suspicious', label: 'Suspicious', icon: '⚠', key: '2' },
] as const;

/**
 * Gone Phishing. Two buttons, thumb-sized, no ambiguity.
 *
 * Correct/incorrect is never signalled by colour alone — every state carries
 * an icon and a word (SPEC §12.1).
 */
export default function VerdictInteraction({
  round,
  phase,
  submitted,
  disabled,
  onSubmit,
}: InteractionProps) {
  const revealing = phase === 'feedback';
  const answer = round.answer.primary;

  useEffect(() => {
    if (disabled || revealing) return;
    const onKey = (e: KeyboardEvent) => {
      const choice = CHOICES.find((c) => c.key === e.key);
      if (choice) {
        e.preventDefault();
        onSubmit(choice.value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled, revealing, onSubmit]);

  return (
    <div className="verdict-choices">
      {CHOICES.map((choice) => {
        const chosen = submitted === choice.value;
        const isAnswer = answer === choice.value;

        const state =
          !revealing ? '' : isAnswer ? ' is-answer' : chosen ? ' is-wrong' : ' is-dimmed';

        return (
          <button
            key={choice.value}
            className={`verdict-btn verdict-${choice.value}${chosen ? ' is-chosen' : ''}${state}`}
            onClick={() => onSubmit(choice.value)}
            disabled={disabled || revealing}
            aria-pressed={chosen}
          >
            <span className="verdict-icon" aria-hidden="true">
              {choice.icon}
            </span>
            <span className="verdict-label">{choice.label}</span>
            <span className="verdict-key" aria-hidden="true">
              {choice.key}
            </span>
            {revealing && isAnswer && <span className="verdict-tag">Correct answer</span>}
            {revealing && chosen && !isAnswer && <span className="verdict-tag">Your call</span>}
          </button>
        );
      })}
    </div>
  );
}
