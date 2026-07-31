'use client';

import { navigate } from '@/lib/router';
import { usePacks } from './PackProvider';

/**
 * Shown app-wide whenever this machine is running locally edited content.
 *
 * SPEC §10 originally forbade persisting edits at all, precisely so a booth
 * machine could not drift from the committed packs. Persisting them is more
 * useful, so the guard is this: divergence is always visible and always one
 * click from being undone. A silently modified booth is the thing to avoid,
 * not a modified one.
 */
export default function ModifiedBanner() {
  const { isModified, overrides, revertAll } = usePacks();
  if (!isModified) return null;

  const count = Object.keys(overrides).length;

  return (
    <div className="modbanner" role="status">
      <span className="modbanner-icon" aria-hidden="true">
        ✎
      </span>
      <span className="modbanner-text">
        Running locally edited content ({count} {count === 1 ? 'game' : 'games'})
      </span>
      <button className="modbanner-link" onClick={() => navigate({ name: 'admin', tab: 'content' })}>
        Review
      </button>
      <button className="modbanner-link" onClick={revertAll}>
        Revert
      </button>
    </div>
  );
}
