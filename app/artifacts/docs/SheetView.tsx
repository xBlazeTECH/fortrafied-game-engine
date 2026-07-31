'use client';

import type { ArtifactProps } from '../types';

export interface SheetPayload {
  filename?: string;
  sheetName?: string;
  tabs?: string[];
  columns?: string[];
  rows?: string[][];
  footerMarking?: string;
  truncatedRows?: number;
}

/**
 * Excel / Google Sheets. Column letters and row numbers are generated rather
 * than authored — a spreadsheet without an A/B/C header doesn't read as a
 * spreadsheet, and content authors shouldn't have to type them.
 */
export default function SheetView({ payload, chrome = 'microsoft' }: ArtifactProps) {
  const sheet = (payload ?? {}) as SheetPayload;
  const columns = sheet.columns ?? [];
  const rows = sheet.rows ?? [];

  return (
    <div className={`artifact sheet-view chrome-${chrome}`}>
      <div className="doc-chrome">
        <span className="doc-chrome-app">
          {chrome === 'google' ? 'Google Sheets' : 'Excel'}
        </span>
        <span className="doc-chrome-file mono">{sheet.filename}</span>
      </div>

      <div className="sheet-grid" role="table">
        <div className="sheet-row sheet-row-letters" role="row" aria-hidden="true">
          <span className="sheet-cell sheet-corner" />
          {columns.map((_, i) => (
            <span key={i} className="sheet-cell sheet-letter">
              {columnLetter(i)}
            </span>
          ))}
        </div>

        <div className="sheet-row sheet-row-head" role="row">
          <span className="sheet-cell sheet-rownum" aria-hidden="true">
            1
          </span>
          {columns.map((c) => (
            <span key={c} className="sheet-cell sheet-head" role="columnheader">
              {c}
            </span>
          ))}
        </div>

        {rows.map((row, ri) => (
          <div key={ri} className="sheet-row" role="row">
            <span className="sheet-cell sheet-rownum" aria-hidden="true">
              {ri + 2}
            </span>
            {row.map((cell, ci) => (
              <span key={ci} className="sheet-cell mono" role="cell">
                {cell}
              </span>
            ))}
          </div>
        ))}
      </div>

      {sheet.truncatedRows ? (
        <div className="sheet-truncated muted">
          … {sheet.truncatedRows.toLocaleString()} more rows
        </div>
      ) : null}

      {sheet.footerMarking && <div className="doc-marking doc-footer">{sheet.footerMarking}</div>}

      {(sheet.tabs ?? []).length > 0 && (
        <div className="sheet-tabs">
          {sheet.tabs!.map((tab, i) => (
            <span key={tab} className={`sheet-tab${i === 0 ? ' is-active' : ''}`}>
              {tab}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function columnLetter(i: number): string {
  let n = i;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}
