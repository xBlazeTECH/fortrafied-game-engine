'use client';

import { LABEL_SOURCES, resolveLabelSource } from '@/lib/engine/labels';
import type { ArtifactMetadata } from '@/lib/engine/types';
import { SelectField, TextField, ToggleField } from './fields';

type Label = NonNullable<ArtifactMetadata['labels']>[number];

interface Props {
  labels: Label[];
  onChange(next: Label[] | undefined): void;
}

/**
 * Sensitivity label editor. E4.14.
 *
 * Labels used to be buried in the metadata JSON blob, where an author had to
 * know both the shape and the exact source id. Here the sources are a
 * dropdown, and the document properties each one would write are previewed
 * live — so the effect of a choice is visible before saving.
 */
export default function LabelsEditor({ labels, onChange }: Props) {
  const update = (i: number, patch: Partial<Label>) =>
    onChange(labels.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  const remove = (i: number) => {
    const next = labels.filter((_, idx) => idx !== i);
    onChange(next.length ? next : undefined);
  };

  return (
    <div className="labels-editor">
      {labels.length === 0 && (
        <p className="afield-hint">
          No sensitivity labels on this artifact. A file with no label is often the round.
        </p>
      )}

      {labels.map((label, i) => {
        const src = resolveLabelSource(label.source);
        const derived = src.properties(label);

        return (
          <div key={i} className="label-editor-row">
            <div className="afield-row">
              <SelectField
                label="Source"
                hint={src.note}
                value={LABEL_SOURCES.some((s) => s.id === src.id) ? src.id : 'generic'}
                options={LABEL_SOURCES.map((s) => ({ value: s.id, label: s.name }))}
                onChange={(v) => update(i, { source: v })}
              />
              <TextField
                label="Label"
                value={label.value}
                onChange={(v) => update(i, { value: v })}
              />
              <TextField
                label="Sublabel (optional)"
                hint="Purview and DCS both support a child label."
                value={label.sublabel ?? ''}
                onChange={(v) => update(i, { sublabel: v || undefined })}
              />
            </div>

            <div className="afield-row">
              <TextField
                label="Applied on (optional)"
                hint="YYYY-MM-DD"
                value={label.appliedAt ?? ''}
                onChange={(v) => update(i, { appliedAt: v || undefined })}
              />
              <SelectField
                label="Method"
                value={label.method ?? 'Standard'}
                options={['Standard', 'Manual', 'Automatic', 'Recommended', 'Privileged'].map((m) => ({
                  value: m,
                  label: m,
                }))}
                onChange={(v) => update(i, { method: v })}
              />
              <ToggleField
                label="Misleading"
                hint="Flags this label as contradicted by the content. Revealed only in feedback."
                value={label.suspect === true}
                onChange={(v) => update(i, { suspect: v || undefined })}
              />
            </div>

            <div className="label-derived">
              <span className="label-derived-title">
                Document properties this writes
                {derived.length === 0 && ' — none'}
              </span>
              {derived.length === 0 ? (
                <p className="afield-hint">
                  Drive labels live in Drive, not in the file. A downloaded copy carries no trace
                  of them — which is usually the point of the round.
                </p>
              ) : (
                <dl className="label-derived-props">
                  {derived.map((p, j) => (
                    <div key={j}>
                      <dt className="mono">{p.label}</dt>
                      <dd className="mono">{p.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <button className="btn btn-ghost label-remove" onClick={() => remove(i)}>
              Remove label
            </button>
          </div>
        );
      })}

      <button
        className="btn btn-ghost"
        onClick={() => onChange([...labels, { source: 'dcs', value: 'Confidential' }])}
      >
        + Add sensitivity label
      </button>
    </div>
  );
}
