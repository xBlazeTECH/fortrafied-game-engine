'use client';

import type { ArtifactProps } from '../types';

export interface RecordPayload {
  system?: string;
  recordId?: string;
  subject?: string;
  status?: string;
  sections?: Array<{
    title: string;
    fields: Array<{ label: string; value: string; sensitive?: boolean }>;
  }>;
  notes?: string;
}

/**
 * A record out of a business system rather than a file — HRIS (`hr`) or a
 * PCR/EHR-style clinical record (`ehr`), selected by `flavor`.
 *
 * Records are worth their own renderer because the sensitivity lives in named
 * fields rather than prose, which is a different reading task from a document.
 */
export default function RecordView({ payload, flavor = 'hr' }: ArtifactProps) {
  const r = (payload ?? {}) as RecordPayload;
  const clinical = flavor === 'ehr';

  return (
    <div className={`artifact record-view flavor-${flavor}`}>
      <div className="record-chrome">
        <span className="record-system">{r.system ?? (clinical ? 'Patient Record' : 'HR Information System')}</span>
        {r.recordId && <span className="record-id mono">{r.recordId}</span>}
        {r.status && <span className="record-status">{r.status}</span>}
      </div>

      {r.subject && (
        <div className="record-subject">
          <span className="record-avatar" aria-hidden="true">
            {clinical ? '🩺' : '👤'}
          </span>
          <span className="record-subject-name">{r.subject}</span>
        </div>
      )}

      <div className="record-sections">
        {(r.sections ?? []).map((section, i) => (
          <section key={i} className="record-section">
            <h4 className="record-section-title">{section.title}</h4>
            <dl className="record-fields">
              {section.fields.map((f, j) => (
                <div key={j} className={`record-field${f.sensitive ? ' is-sensitive' : ''}`}>
                  <dt>{f.label}</dt>
                  <dd className="mono">{f.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      {r.notes && (
        <div className="record-notes">
          <h4 className="record-section-title">Notes</h4>
          <p>{r.notes}</p>
        </div>
      )}
    </div>
  );
}
