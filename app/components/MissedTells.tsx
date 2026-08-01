'use client';

import { missedTells, type MissedTerm } from '@/lib/engine/grading';
import type { RoundResult } from '@/lib/engine/session';
import type { GameDef, Round } from '@/lib/engine/types';

interface Props {
  game: GameDef;
  /** The drawn rounds, so per-round bonus terms can be resolved. */
  rounds: Round[];
  results: RoundResult[];
}

/**
 * "What you missed" on the summary. E5.5.
 *
 * The summary is the one screen a player lingers on, so it is the only place a
 * definition fits. Mid-round there is no time to read what "Lookalike domain"
 * means; here there is, and it is attached to the specific thing they just
 * failed to spot — the difference between a scoreboard and a teaching moment.
 *
 * The tally itself lives in the engine so it can be tested without a DOM.
 */
export default function MissedTells({ game, rounds, results }: Props) {
  const { missed, falsePositives } = missedTells(game, rounds, results);
  if (missed.length === 0 && falsePositives.length === 0) return null;

  return (
    <section className="missed" aria-label="What to look for next time">
      {missed.length > 0 && (
        <>
          <h3 className="missed-title">What you missed</h3>
          <TermList terms={missed} mark="○" />
        </>
      )}

      {falsePositives.length > 0 && (
        <>
          <h3 className="missed-title missed-title-fp">Flagged, but not there</h3>
          <TermList terms={falsePositives} mark="✕" fp />
        </>
      )}
    </section>
  );
}

function TermList({ terms, mark, fp }: { terms: MissedTerm[]; mark: string; fp?: boolean }) {
  return (
    <ul className="missed-list">
      {terms.map((t) => (
        <li key={t.id} className={`missed-item${fp ? ' is-fp' : ''}`}>
          <span className="missed-mark" aria-hidden="true">
            {mark}
          </span>
          <span className="missed-body">
            <span className="missed-label">
              {t.label}
              {t.count > 1 && <span className="missed-count"> ×{t.count}</span>}
            </span>
            {t.description && <span className="missed-desc">{t.description}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
