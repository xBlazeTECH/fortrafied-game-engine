'use client';

import type { ArtifactProps } from '../types';

export interface ContractPayload {
  filename?: string;
  title?: string;
  parties?: string[];
  effectiveDate?: string;
  headerMarking?: string;
  footerMarking?: string;
  clauses?: Array<{ number: string; heading?: string; text: string; highlight?: boolean }>;
  signatures?: Array<{ name: string; role?: string; org?: string; date?: string }>;
}

/** Numbered clauses and a signature block — the shape a commercial agreement
 *  actually takes, and where confidentiality obligations are usually stated
 *  in the document itself rather than in a label. */
export default function ContractView({ payload }: ArtifactProps) {
  const c = (payload ?? {}) as ContractPayload;

  return (
    <div className="artifact contract-view">
      <div className="doc-chrome">
        <span className="doc-chrome-app">Contract</span>
        <span className="doc-chrome-file mono">{c.filename}</span>
      </div>

      <div className="doc-page contract-page">
        {c.headerMarking && <div className="doc-marking doc-header">{c.headerMarking}</div>}

        <h2 className="contract-title">{c.title}</h2>

        {(c.parties ?? []).length > 0 && (
          <p className="contract-parties">
            <strong>Between:</strong> {c.parties!.join('  ·  ')}
          </p>
        )}
        {c.effectiveDate && (
          <p className="contract-date muted">Effective {c.effectiveDate}</p>
        )}

        <ol className="contract-clauses">
          {(c.clauses ?? []).map((clause, i) => (
            <li key={i} className={`contract-clause${clause.highlight ? ' is-key' : ''}`}>
              <span className="contract-clause-num mono">{clause.number}</span>
              <div>
                {clause.heading && <strong className="contract-clause-heading">{clause.heading}</strong>}
                <span className="contract-clause-text">{clause.text}</span>
              </div>
            </li>
          ))}
        </ol>

        {(c.signatures ?? []).length > 0 && (
          <div className="contract-signatures">
            {c.signatures!.map((s, i) => (
              <div key={i} className="doc-signature">
                <span className="doc-sig-line" aria-hidden="true" />
                <span className="doc-sig-name">{s.name}</span>
                {s.role && <span className="doc-sig-role">{s.role}{s.org ? `, ${s.org}` : ''}</span>}
                {s.date && <span className="doc-sig-date mono">{s.date}</span>}
              </div>
            ))}
          </div>
        )}

        {c.footerMarking && <div className="doc-marking doc-footer">{c.footerMarking}</div>}
      </div>
    </div>
  );
}
