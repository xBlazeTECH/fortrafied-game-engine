'use client';

import { usePrefersReducedMotion } from '@/lib/engine/motion';

export type Verdict = 'correct' | 'partial' | 'wrong' | 'timeout';

interface Props {
  verdict: Verdict;
  /** Changes on every new result, restarting the animation. */
  cue: number;
}

const FACE: Record<Verdict, { icon: string; word: string }> = {
  correct: { icon: '🛡', word: 'Correct' },
  partial: { icon: '🛡', word: 'Partly right' },
  wrong: { icon: '🛡', word: 'Not quite' },
  timeout: { icon: '⏱', word: 'Out of time' },
};

/**
 * The immediate answer to "did I get it?". E3.6.
 *
 * Sits over the round for a moment before the explanation is read, because at
 * a booth the verdict and the reasoning are two different needs: the player
 * wants the first instantly, and the second only if they care.
 *
 * Always an icon **and** a word — never colour alone (SPEC §12.1). Styled as
 * the product's trust banner (DESIGNSPEC §5.2): a filled status block with a
 * shield, which is exactly what Cloud Email Protection shows when it has
 * finished judging a message.
 */
export default function VerdictFlash({ verdict, cue }: Props) {
  const reduced = usePrefersReducedMotion();
  const { icon, word } = FACE[verdict];

  return (
    <div
      key={cue}
      className={`verdict-flash is-${verdict}${reduced ? ' is-static' : ''}`}
      role="status"
      aria-live="assertive"
    >
      <span className="verdict-flash-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="verdict-flash-word">{word}</span>
    </div>
  );
}
