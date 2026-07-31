'use client';

import type { ArtifactProps } from '../types';

export interface SlidesPayload {
  filename?: string;
  deckTitle?: string;
  slideNumber?: number;
  slideCount?: number;
  footerMarking?: string;
  slide?: {
    title?: string;
    subtitle?: string;
    bullets?: string[];
    table?: { columns: string[]; rows: string[][] };
    speakerNotes?: string;
  };
  thumbnails?: string[];
}

/** PowerPoint / Google Slides. Decks are the classic case where the sensitive
 *  content is in an appendix slide nobody reviewed. */
export default function SlidesView({ payload, chrome = 'microsoft' }: ArtifactProps) {
  const d = (payload ?? {}) as SlidesPayload;
  const s = d.slide ?? {};

  return (
    <div className={`artifact slides-view chrome-${chrome}`}>
      <div className="doc-chrome slides-chrome">
        <span className="doc-chrome-app">
          {chrome === 'google' ? 'Google Slides' : 'PowerPoint'}
        </span>
        <span className="doc-chrome-file mono">{d.filename}</span>
        <span className="slides-pager">
          {d.slideNumber ?? 1} / {d.slideCount ?? 1}
        </span>
      </div>

      <div className="slides-stage">
        <aside className="slides-sorter" aria-hidden="true">
          {(d.thumbnails ?? []).map((label, i) => (
            <div
              key={i}
              className={`slides-thumb${i + 1 === (d.slideNumber ?? 1) ? ' is-on' : ''}`}
            >
              <span className="slides-thumb-num">{i + 1}</span>
              <span className="slides-thumb-label">{label}</span>
            </div>
          ))}
        </aside>

        <div className="slides-canvas">
          {s.title && <h2 className="slides-title">{s.title}</h2>}
          {s.subtitle && <p className="slides-subtitle">{s.subtitle}</p>}

          {(s.bullets ?? []).length > 0 && (
            <ul className="slides-bullets">
              {s.bullets!.map((b, i) => <li key={i}>{b}</li>)}
            </ul>
          )}

          {s.table && (
            <table className="doc-table slides-table">
              <thead><tr>{s.table.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {s.table.rows.map((row, i) => (
                  <tr key={i}>{row.map((cell, j) => <td key={j} className="mono">{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
          )}

          {d.footerMarking && <div className="slides-footer">{d.footerMarking}</div>}
        </div>
      </div>

      {s.speakerNotes && (
        <div className="slides-notes">
          <span className="slides-notes-label">Speaker notes</span>
          <p>{s.speakerNotes}</p>
        </div>
      )}
    </div>
  );
}
