'use client';

import { useEffect } from 'react';
import { bonusTermsFor } from '@/lib/engine/grading';
import type { GameDef, Round, VocabItem } from '@/lib/engine/types';

interface Props {
  game: GameDef;
  round: Round;
  optionIds: string[];
  selected: string[];
  msRemaining: number;
  msLimit: number;
  instruction?: string;
  onToggle(id: string): void;
  onSubmit(): void;
  onSkip(): void;
}

const HEADINGS: Record<string, string> = {
  indicators: 'Which tells did you spot?',
  'data-types': 'What sensitive data did you find?',
  severity: 'How severe is this change?',
  'diff-lines': 'What else changed?',
};

/**
 * The single bonus implementation, shared by all three games. SPEC §6.4.
 *
 * Runs on its own short clock and replaces the reveal dwell rather than
 * extending the round, so the bonus costs almost no wall-clock at a booth.
 * Always skippable in one tap.
 */
export default function BonusPhase({
  game,
  round,
  optionIds,
  selected,
  msRemaining,
  msLimit,
  instruction,
  onToggle,
  onSubmit,
  onSkip,
}: Props) {
  const vocab = bonusTermsFor(round, game);
  const byId = new Map<string, VocabItem>(vocab.map((v) => [v.id, v]));

  // Severity is one answer, not a set — the reducer enforces single-select.
  const singleSelect = game.bonus.kind === 'severity';

  // diff-lines has no chips: the config panes above ARE the picker, so this
  // renders only the header, clock, and actions. Putting long config lines
  // into pills would be unreadable and would duplicate what's already on
  // screen.
  const chipless = game.bonus.kind === 'diff-lines';
  const showDescriptions = game.bonus.showTermDescriptions === true;
  const heading = instruction ?? HEADINGS[game.bonus.kind] ?? 'Bonus round';

  const pct = msLimit > 0 ? Math.max(0, Math.min(1, msRemaining / msLimit)) : 1;
  const secondsLeft = Math.ceil(msRemaining / 1000);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSubmit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (!chipless) {
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= optionIds.length) {
          e.preventDefault();
          onToggle(optionIds[n - 1]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [optionIds, onToggle, onSubmit, onSkip, chipless]);

  return (
    <div className="bonus" role="group" aria-label={heading}>
      <div className="bonus-header">
        <span className="bonus-badge">Bonus</span>
        <h3 className="bonus-heading">{heading}</h3>
        {msLimit > 0 && (
          <span className="bonus-clock" aria-live="off">
            {secondsLeft}s
          </span>
        )}
      </div>

      {msLimit > 0 && (
        <div className="bonus-bar" aria-hidden="true">
          <div className="bonus-bar-fill" style={{ transform: `scaleX(${pct})` }} />
        </div>
      )}

      {!chipless && (
      <div className={`bonus-chips${showDescriptions ? ' has-descriptions' : ''}`}>
        {optionIds.map((id, i) => {
          const item = byId.get(id);
          if (!item) return null;
          const on = selected.includes(id);

          return (
            <button
              key={id}
              className={`chip${on ? ' is-on' : ''}${singleSelect ? ' chip-single' : ''}`}
              onClick={() => onToggle(id)}
              aria-pressed={on}
              title={item.description}
            >
              <span className="chip-key" aria-hidden="true">
                {i + 1}
              </span>
              <span className="chip-text">
                <span className="chip-label">{item.label}</span>
                {showDescriptions && item.description && (
                  <span className="chip-desc">{item.description}</span>
                )}
              </span>
              {on && (
                <span className="chip-mark" aria-hidden="true">
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
      )}

      {chipless && (
        <p className="bonus-chipless muted">
          {selected.length === 0
            ? 'Tap the other changed lines above.'
            : `${selected.length} line${selected.length === 1 ? '' : 's'} selected.`}
        </p>
      )}

      <div className="bonus-actions">
        {game.bonus.skippable && (
          <button className="btn btn-ghost" onClick={onSkip}>
            Skip
          </button>
        )}
        <button className="btn btn-primary" onClick={onSubmit}>
          {selected.length > 0 ? `Lock in ${selected.length}` : 'Nothing to flag'}
        </button>
      </div>

      <p className="bonus-note muted">
        {game.bonus.penaltyPerFalsePositive > 0
          ? `+${game.bonus.pointsPerCorrect} each · −${game.bonus.penaltyPerFalsePositive} for a wrong flag`
          : `+${game.bonus.pointsPerCorrect} each`}
      </p>
    </div>
  );
}
