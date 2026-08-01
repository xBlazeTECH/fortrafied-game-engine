'use client';

import { useState } from 'react';
import { derivedProperties, resolveLabelSource } from '@/lib/engine/labels';
import type { ArtifactMetadata } from '@/lib/engine/types';

interface Props {
  metadata?: ArtifactMetadata;
  phase: 'playing' | 'bonus' | 'feedback';
  label?: string;
}

/**
 * One shared drawer for every artifact type: Word docprops, email headers,
 * Purview/DCS/Drive labels, header/footer markings. SPEC §6.6.
 *
 * The `suspect` flag marks metadata that is misleading or contradicted by the
 * content. It is deliberately NOT highlighted while playing — that would give
 * the answer away. It lights up in feedback, which is where the lesson lands.
 *
 * The engine never derives an answer from metadata. It is evidence for the
 * player, not logic for the engine.
 */
export default function MetadataPanel({ metadata, phase, label = 'Properties' }: Props) {
  const [open, setOpen] = useState(false);

  if (!metadata) return null;

  const { properties = [], labels = [], markings } = metadata;

  // What the labelling product would really have written into the file.
  // Deriving these means a Purview label and its MSIP_Label_* properties can
  // never disagree, because the author only states the label.
  const derived = derivedProperties(labels);
  const allProperties = [...properties, ...derived];

  const count = allProperties.length + labels.length + (markings ? 1 : 0);
  if (count === 0) return null;

  const revealing = phase === 'feedback';
  // Derived properties inherit their label's suspect flag, so counting them
  // too would report the same problem several times.
  const suspectCount = revealing
    ? [...properties, ...labels].filter((p) => p.suspect).length + (markings?.suspect ? 1 : 0)
    : 0;

  return (
    <div className={`meta-panel${open ? ' is-open' : ''}`}>
      <button
        className="meta-toggle"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="meta-toggle-icon" aria-hidden="true">
          {open ? '▾' : '▸'}
        </span>
        <span>{label}</span>
        <span className="meta-count">{count}</span>
        {suspectCount > 0 && (
          <span className="meta-flag">
            ⚠ {suspectCount} misleading
          </span>
        )}
      </button>

      {open && (
        <div className="meta-body">
          {markings && (
            <div className={`meta-markings${revealing && markings.suspect ? ' is-suspect' : ''}`}>
              {markings.header && (
                <div className="meta-marking">
                  <span className="meta-marking-kind">Header</span>
                  <span className="meta-marking-value mono">{markings.header}</span>
                </div>
              )}
              {markings.footer && (
                <div className="meta-marking">
                  <span className="meta-marking-kind">Footer</span>
                  <span className="meta-marking-value mono">{markings.footer}</span>
                </div>
              )}
              {markings.watermark && (
                <div className="meta-marking">
                  <span className="meta-marking-kind">Watermark</span>
                  <span className="meta-marking-value mono">{markings.watermark}</span>
                </div>
              )}
              {revealing && markings.suspect && (
                <p className="meta-suspect-note">
                  ⚠ This marking does not match the content.
                </p>
              )}
            </div>
          )}

          {labels.length > 0 && (
            <div className="meta-labels">
              {labels.map((l, i) => {
                const src = resolveLabelSource(l.source);
                return (
                  <span
                    key={i}
                    className={`label-chip label-chip-${src.id}${revealing && l.suspect ? ' is-suspect' : ''}`}
                    style={{ '--label-accent': src.accent } as React.CSSProperties}
                    title={src.name}
                  >
                    <span className="label-chip-icon" aria-hidden="true">
                      {src.icon}
                    </span>
                    <span className="label-chip-text">
                      <span className="label-chip-source">{src.short}</span>
                      <span className="label-chip-value">
                        {l.value}
                        {l.sublabel && <span className="label-chip-sub"> \ {l.sublabel}</span>}
                      </span>
                    </span>
                    {revealing && l.suspect && (
                      <span className="label-chip-flag" aria-label="misleading">
                        ⚠
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          )}

          {allProperties.length > 0 && (
            <dl className="meta-props">
              {allProperties.map((p, i) => (
                <div
                  key={i}
                  className={`meta-prop${revealing && p.suspect ? ' is-suspect' : ''}`}
                >
                  <dt>{p.label}</dt>
                  <dd className="mono">
                    {p.value}
                    {revealing && p.suspect && (
                      <span className="meta-prop-flag" aria-label="suspicious">
                        {' '}
                        ⚠
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
