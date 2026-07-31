'use client';

import type { ArtifactProps } from '../types';

export interface DocPayload {
  filename?: string;
  title?: string;
  headerMarking?: string;
  footerMarking?: string;
  watermark?: string;
  blocks?: Array<
    | { kind: 'heading'; text: string }
    | { kind: 'para'; text: string }
    | { kind: 'bullets'; items: string[] }
    | { kind: 'table'; columns: string[]; rows: string[][] }
    | { kind: 'redacted'; label: string }
  >;
}

/**
 * Word / Google Docs page canvas. `chrome` swaps the title bar and ribbon,
 * so Microsoft and Google are one renderer, not two (SPEC §17.2).
 *
 * Header and footer markings render on the page itself — they are the most
 * interesting content in Sensitive Situation precisely because they can lie.
 */
export default function DocView({ payload, chrome = 'microsoft' }: ArtifactProps) {
  const doc = (payload ?? {}) as DocPayload;

  return (
    <div className={`artifact doc-view chrome-${chrome}`}>
      <div className="doc-chrome">
        <span className="doc-chrome-app">
          {chrome === 'google' ? 'Google Docs' : 'Word'}
        </span>
        <span className="doc-chrome-file mono">{doc.filename}</span>
      </div>

      <div className="doc-page">
        {doc.watermark && (
          <div className="doc-watermark" aria-hidden="true">
            {doc.watermark}
          </div>
        )}

        {doc.headerMarking && <div className="doc-marking doc-header">{doc.headerMarking}</div>}

        <div className="doc-content">
          {doc.title && <h2 className="doc-title">{doc.title}</h2>}

          {(doc.blocks ?? []).map((block, i) => {
            switch (block.kind) {
              case 'heading':
                return (
                  <h3 key={i} className="doc-heading">
                    {block.text}
                  </h3>
                );
              case 'para':
                return (
                  <p key={i} className="doc-para">
                    {block.text}
                  </p>
                );
              case 'bullets':
                return (
                  <ul key={i} className="doc-bullets">
                    {block.items.map((item, j) => (
                      <li key={j}>{item}</li>
                    ))}
                  </ul>
                );
              case 'table':
                return (
                  <table key={i} className="doc-table">
                    <thead>
                      <tr>
                        {block.columns.map((c) => (
                          <th key={c}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td key={ci} className="mono">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              case 'redacted':
                return (
                  <div key={i} className="doc-redacted">
                    {block.label}
                  </div>
                );
              default:
                return null;
            }
          })}
        </div>

        {doc.footerMarking && <div className="doc-marking doc-footer">{doc.footerMarking}</div>}
      </div>
    </div>
  );
}
