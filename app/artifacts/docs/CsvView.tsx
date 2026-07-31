'use client';

import type { ArtifactProps } from '../types';

export interface CsvPayload {
  filename?: string;
  /** Raw CSV text. Rendered as text, not parsed into a grid — the point of a
   *  CSV round is that the export has no formatting, no labels, and no
   *  protection whatsoever. */
  content?: string;
  rowCount?: number;
  generatedBy?: string;
}

export default function CsvView({ payload }: ArtifactProps) {
  const c = (payload ?? {}) as CsvPayload;
  const lines = (c.content ?? '').split('\n');

  return (
    <div className="artifact csv-view">
      <div className="csv-chrome">
        <span className="csv-badge">CSV</span>
        <span className="doc-chrome-file mono">{c.filename}</span>
        {c.generatedBy && <span className="csv-source">{c.generatedBy}</span>}
      </div>

      <div className="csv-body">
        {lines.map((line, i) => (
          <div key={i} className={`csv-line${i === 0 ? ' is-header' : ''}`}>
            <span className="csv-gutter" aria-hidden="true">{i + 1}</span>
            <span className="csv-text mono">{line}</span>
          </div>
        ))}
      </div>

      {c.rowCount !== undefined && (
        <div className="csv-foot muted">
          … {c.rowCount.toLocaleString()} rows total · plain text, no access control
        </div>
      )}
    </div>
  );
}
