'use client';

import type { ArtifactProps } from '../types';

/**
 * Drift Happens — file integrity comparison.
 *
 * Each line is `path | hash`. Hashes are long and visually identical at a
 * glance, which is the point: the row shows a truncated head and tail with
 * the middle elided, so a mismatch is findable without being obvious.
 */
export default function HashPaneView({
  payload,
  selectable,
  lines,
  selectedLineIds = [],
  revealLineIds = [],
  benignLineIds = [],
  onSelectLine,
  phase,
}: ArtifactProps) {
  const rows = lines ?? [];
  const revealing = phase === 'feedback';
  const title = typeof payload === 'object' && payload !== null
    ? String((payload as Record<string, unknown>).title ?? '')
    : '';

  return (
    <div className="hash-pane">
      {title && <div className="table-pane-title mono">{title}</div>}

      <div className="hash-body" role={selectable ? 'listbox' : undefined}>
        {rows.map((line) => {
          const [path, hash = ''] = line.text.split('|').map((s) => s.trim());
          const selected = selectedLineIds.includes(line.id);
          const isRisky = revealing && revealLineIds.includes(line.id);
          const isBenign = revealing && benignLineIds.includes(line.id);

          const classes = [
            'hash-row',
            selectable ? 'is-selectable' : '',
            selected ? 'is-selected' : '',
            isRisky ? 'is-risky' : '',
            isBenign ? 'is-benign' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const content = (
            <>
              <span className="hash-path mono">{path}</span>
              <span className="hash-value mono" title={hash}>
                {elide(hash)}
              </span>
              {isRisky && <span className="code-flag code-flag-risky">⚠ Modified</span>}
              {isBenign && <span className="code-flag code-flag-benign">Expected</span>}
            </>
          );

          if (!selectable || revealing) {
            return (
              <div key={line.id} className={classes}>
                {content}
              </div>
            );
          }

          return (
            <button
              key={line.id}
              className={classes}
              role="option"
              aria-selected={selected}
              onClick={() => onSelectLine?.(line.id)}
            >
              {content}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function elide(hash: string): string {
  if (hash.length <= 24) return hash;
  return `${hash.slice(0, 12)}…${hash.slice(-8)}`;
}
