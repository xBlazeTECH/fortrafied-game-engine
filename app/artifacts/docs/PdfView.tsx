'use client';

import type { ArtifactProps } from '../types';

export interface PdfPayload {
  filename?: string;
  title?: string;
  page?: number;
  pageCount?: number;
  headerMarking?: string;
  footerMarking?: string;
  watermark?: string;
  blocks?: Array<
    | { kind: 'heading'; text: string }
    | { kind: 'para'; text: string }
    | { kind: 'bullets'; items: string[] }
    | { kind: 'table'; columns: string[]; rows: string[][] }
    | { kind: 'signature'; name: string; role?: string; date?: string }
  >;
}

/** PDF viewer chrome. Scanned/exported documents are where markings most often
 *  survive while the sensitivity label does not. */
export default function PdfView({ payload }: ArtifactProps) {
  const d = (payload ?? {}) as PdfPayload;
  const page = d.page ?? 1;
  const total = d.pageCount ?? 1;

  return (
    <div className="artifact pdf-view">
      <div className="pdf-chrome">
        <span className="pdf-badge">PDF</span>
        <span className="doc-chrome-file mono">{d.filename}</span>
        <span className="pdf-pager">
          {page} / {total}
        </span>
        <span className="pdf-zoom" aria-hidden="true">
          − 100% +
        </span>
      </div>

      <div className="pdf-page">
        {d.watermark && (
          <div className="doc-watermark" aria-hidden="true">
            {d.watermark}
          </div>
        )}
        {d.headerMarking && <div className="doc-marking doc-header">{d.headerMarking}</div>}

        <div className="doc-content">
          {d.title && <h2 className="doc-title">{d.title}</h2>}
          {(d.blocks ?? []).map((b, i) => {
            switch (b.kind) {
              case 'heading':
                return <h3 key={i} className="doc-heading">{b.text}</h3>;
              case 'para':
                return <p key={i} className="doc-para">{b.text}</p>;
              case 'bullets':
                return (
                  <ul key={i} className="doc-bullets">
                    {b.items.map((it, j) => <li key={j}>{it}</li>)}
                  </ul>
                );
              case 'table':
                return (
                  <table key={i} className="doc-table">
                    <thead><tr>{b.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                    <tbody>
                      {b.rows.map((row, ri) => (
                        <tr key={ri}>{row.map((cell, ci) => <td key={ci} className="mono">{cell}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                );
              case 'signature':
                return (
                  <div key={i} className="doc-signature">
                    <span className="doc-sig-line" aria-hidden="true" />
                    <span className="doc-sig-name">{b.name}</span>
                    {b.role && <span className="doc-sig-role">{b.role}</span>}
                    {b.date && <span className="doc-sig-date mono">{b.date}</span>}
                  </div>
                );
              default:
                return null;
            }
          })}
        </div>

        {d.footerMarking && <div className="doc-marking doc-footer">{d.footerMarking}</div>}
      </div>
    </div>
  );
}
