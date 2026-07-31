'use client';

import { useState } from 'react';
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
  const count = properties.length + labels.length + (markings ? 1 : 0);
  if (count === 0) return null;

  const revealing = phase === 'feedback';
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
              {labels.map((l, i) => (
                <span
                  key={i}
                  className={`meta-label-chip${revealing && l.suspect ? ' is-suspect' : ''}`}
                >
                  <span className="meta-label-source">{l.source}</span>
                  <span className="meta-label-value">{l.value}</span>
                  {revealing && l.suspect && <span aria-hidden="true"> ⚠</span>}
                </span>
              ))}
            </div>
          )}

          {properties.length > 0 && (
            <dl className="meta-props">
              {properties.map((p, i) => (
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
