'use client';

import type { ArtifactProps } from '../types';

export interface DbTablePayload {
  connection?: string;
  database?: string;
  query?: string;
  columns?: Array<{ name: string; type?: string }>;
  rows?: string[][];
  rowCount?: number;
  executedIn?: string;
}

/** A query result, as a practitioner would see it in a SQL client. The column
 *  types matter — `char(11)` on a column called ssn is the whole tell. */
export default function DbTableView({ payload }: ArtifactProps) {
  const d = (payload ?? {}) as DbTablePayload;
  const cols = d.columns ?? [];

  return (
    <div className="artifact db-view">
      <div className="db-chrome">
        <span className="db-badge">SQL</span>
        <span className="db-conn mono">{d.connection}</span>
        {d.database && <span className="db-name mono">{d.database}</span>}
      </div>

      {d.query && (
        <pre className="db-query mono">{d.query}</pre>
      )}

      <div className="db-grid">
        <div className="db-row db-head">
          {cols.map((c) => (
            <span key={c.name} className="db-cell">
              <span className="db-col-name">{c.name}</span>
              {c.type && <span className="db-col-type mono">{c.type}</span>}
            </span>
          ))}
        </div>
        {(d.rows ?? []).map((row, i) => (
          <div key={i} className="db-row">
            {row.map((cell, j) => (
              <span key={j} className="db-cell mono">{cell}</span>
            ))}
          </div>
        ))}
      </div>

      <div className="db-foot muted">
        {d.rowCount !== undefined && <>{d.rowCount.toLocaleString()} rows</>}
        {d.executedIn && <> · {d.executedIn}</>}
      </div>
    </div>
  );
}
