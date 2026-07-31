'use client';

import type { ArtifactProps } from '../types';

/**
 * Drift Happens — configuration that is naturally tabular rather than
 * line-oriented: AD group membership, storage ACLs, database grants.
 *
 * Same selectable-row contract as CodePaneView, so spot-diff treats them
 * interchangeably. Each line's `text` is pipe-delimited into columns.
 */
export default function TablePaneView({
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

  const title = pick(payload, 'title');
  const columns = Array.isArray(pickRaw(payload, 'columns'))
    ? (pickRaw(payload, 'columns') as string[])
    : [];

  return (
    <div className="table-pane">
      {title && <div className="table-pane-title mono">{title}</div>}

      {columns.length > 0 && (
        <div className="table-head" aria-hidden="true">
          {columns.map((c) => (
            <span key={c} className="table-cell table-cell-head">
              {c}
            </span>
          ))}
        </div>
      )}

      <div className="table-body" role={selectable ? 'listbox' : undefined}>
        {rows.map((line) => {
          const cells = line.text.split('|').map((c) => c.trim());
          const selected = selectedLineIds.includes(line.id);
          const isRisky = revealing && revealLineIds.includes(line.id);
          const isBenign = revealing && benignLineIds.includes(line.id);

          const classes = [
            'table-row',
            selectable ? 'is-selectable' : '',
            selected ? 'is-selected' : '',
            isRisky ? 'is-risky' : '',
            isBenign ? 'is-benign' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const content = (
            <>
              {cells.map((cell, ci) => (
                <span key={ci} className="table-cell mono">
                  {cell}
                </span>
              ))}
              {isRisky && <span className="code-flag code-flag-risky">⚠ Risky</span>}
              {isBenign && <span className="code-flag code-flag-benign">Benign</span>}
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

function pick(payload: unknown, key: string): string {
  const v = pickRaw(payload, key);
  return typeof v === 'string' ? v : '';
}

function pickRaw(payload: unknown, key: string): unknown {
  return typeof payload === 'object' && payload !== null
    ? (payload as Record<string, unknown>)[key]
    : undefined;
}
