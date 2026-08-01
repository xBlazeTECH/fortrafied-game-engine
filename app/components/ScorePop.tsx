'use client';

import { usePrefersReducedMotion } from '@/lib/engine/motion';

interface Props {
  points: number;
  cue: number;
  /** Distinguishes the round award from the bonus award. */
  label?: string;
}

/**
 * The floating "+120" that rises off the score. E3.6.
 *
 * Booth crowds respond to seeing the number *move*. A score that silently
 * changes from 340 to 460 communicates far less than one that shows +120
 * leaving the round and landing on the total.
 */
export default function ScorePop({ points, cue, label }: Props) {
  const reduced = usePrefersReducedMotion();
  if (points === 0) return null;

  return (
    <span
      key={cue}
      className={`score-pop${points > 0 ? ' is-gain' : ' is-loss'}${reduced ? ' is-static' : ''}`}
      aria-hidden="true"
    >
      {points > 0 ? `+${points}` : points}
      {label && <span className="score-pop-label">{label}</span>}
    </span>
  );
}
