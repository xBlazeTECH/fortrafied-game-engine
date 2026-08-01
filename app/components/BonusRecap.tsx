'use client';

import { bonusTermsFor } from '@/lib/engine/grading';
import { usePrefersReducedMotion } from '@/lib/engine/motion';
import type { BonusResult } from '@/lib/engine/session';
import type { GameDef, Round } from '@/lib/engine/types';

interface Props {
  game: GameDef;
  round: Round;
  bonus: BonusResult;
}

type ChipState = 'hit' | 'miss' | 'false-positive';

const MARK: Record<ChipState, { icon: string; label: string }> = {
  hit: { icon: '✓', label: 'Spotted' },
  miss: { icon: '○', label: 'Missed' },
  'false-positive': { icon: '✕', label: "Wasn't there" },
};

/**
 * Per-chip bonus feedback. E3.6.
 *
 * Replaces a comma-separated sentence with the chips themselves, each marked.
 * The player just made a spatial choice — showing the same chips back in the
 * same shape is far easier to read than re-parsing them as prose, and it
 * reinforces the vocabulary rather than restating it.
 *
 * Chips reveal in sequence so the eye lands on one verdict at a time; the
 * stagger collapses to zero when motion is reduced.
 */
export default function BonusRecap({ game, round, bonus }: Props) {
  const reduced = usePrefersReducedMotion();
  const terms = bonusTermsFor(round, game);
  const labelFor = (id: string) => terms.find((t) => t.id === id)?.label ?? id;

  const chips: Array<{ id: string; state: ChipState }> = [
    ...bonus.hits.map((id) => ({ id, state: 'hit' as const })),
    ...bonus.misses.map((id) => ({ id, state: 'miss' as const })),
    ...bonus.falsePositives.map((id) => ({ id, state: 'false-positive' as const })),
  ];

  if (chips.length === 0) return null;

  return (
    <div className="bonus-recap">
      <div className="bonus-recap-chips">
        {chips.map((chip, i) => (
          <span
            key={`${chip.id}-${chip.state}`}
            className={`recap-chip is-${chip.state}${reduced ? ' is-static' : ''}`}
            style={reduced ? undefined : { animationDelay: `${i * 70}ms` }}
          >
            <span className="recap-chip-mark" aria-hidden="true">
              {MARK[chip.state].icon}
            </span>
            <span className="recap-chip-label">{labelFor(chip.id)}</span>
            <span className="sr-only">{MARK[chip.state].label}</span>
          </span>
        ))}
      </div>

      <div className="bonus-recap-legend">
        {(['hit', 'miss', 'false-positive'] as ChipState[]).map((s) => (
          <span key={s} className={`recap-legend is-${s}`}>
            <span aria-hidden="true">{MARK[s].icon}</span> {MARK[s].label}
          </span>
        ))}
      </div>
    </div>
  );
}
