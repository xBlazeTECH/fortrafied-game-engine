'use client';

import { useState } from 'react';
import { navigate } from '@/lib/router';
import { ARTIFACT_RENDERER_IDS } from '@/lib/engine/registry-ids';
import { resolveArtifact } from '../artifacts/registry';
import MetadataPanel from './MetadataPanel';
import { GALLERY_SAMPLES } from './gallery-samples';

/**
 * Visual QA for every artifact renderer. E4.15.
 *
 * Two jobs: catch a renderer that broke without anyone playing the round it
 * belongs to, and show content authors the payload shape each renderer
 * expects — the samples below are the closest thing the project has to
 * renderer documentation.
 */
export default function GalleryScreen() {
  const [phase, setPhase] = useState<'playing' | 'feedback'>('playing');
  const [only, setOnly] = useState<string>('all');

  const groups = [
    { id: 'comms', label: 'Communications', ids: ['email', 'sms', 'chat', 'social', 'qr-prompt', 'mfa-push', 'voicemail'] },
    { id: 'docs', label: 'Documents & records', ids: ['doc', 'sheet', 'slides', 'pdf', 'csv', 'db-table', 'record', 'contract', 'cad'] },
    { id: 'config', label: 'Configuration', ids: ['code-pane', 'table-pane', 'hash-pane'] },
  ];

  const missing = ARTIFACT_RENDERER_IDS.filter((id) => !GALLERY_SAMPLES.some((s) => s.renderer === id));

  return (
    <div className="screen gallery">
      <header className="admin-head">
        <div>
          <h1 className="title admin-title">Artifact gallery</h1>
          <p className="muted admin-sub">
            {GALLERY_SAMPLES.length} samples across {ARTIFACT_RENDERER_IDS.length} renderers.
          </p>
        </div>
        <button className="btn btn-ghost" onClick={() => navigate({ name: 'hub' })}>
          ← Back to games
        </button>
      </header>

      {missing.length > 0 && (
        <div className="admin-inline-note">
          No gallery sample for: <span className="mono">{missing.join(', ')}</span>
        </div>
      )}

      <div className="gallery-controls">
        <div className="filter-group">
          <button className={`filter-btn${only === 'all' ? ' is-on' : ''}`} onClick={() => setOnly('all')}>
            All
          </button>
          {groups.map((g) => (
            <button
              key={g.id}
              className={`filter-btn${only === g.id ? ' is-on' : ''}`}
              onClick={() => setOnly(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="filter-group">
          <button
            className={`filter-btn${phase === 'playing' ? ' is-on' : ''}`}
            onClick={() => setPhase('playing')}
          >
            Playing
          </button>
          <button
            className={`filter-btn${phase === 'feedback' ? ' is-on' : ''}`}
            onClick={() => setPhase('feedback')}
          >
            Feedback (reveals suspect metadata)
          </button>
        </div>
      </div>

      {groups
        .filter((g) => only === 'all' || only === g.id)
        .map((group) => (
          <section key={group.id} className="gallery-group">
            <h2 className="gallery-group-title">{group.label}</h2>

            {GALLERY_SAMPLES.filter((s) => group.ids.includes(s.renderer)).map((sample, i) => {
              const Renderer = resolveArtifact(sample.renderer);
              return (
                <article key={`${sample.renderer}-${i}`} className="gallery-item">
                  <header className="gallery-item-head">
                    <span className="gallery-renderer mono">{sample.renderer}</span>
                    {sample.chrome && <span className="gallery-tag">chrome: {sample.chrome}</span>}
                    {sample.flavor && <span className="gallery-tag">flavor: {sample.flavor}</span>}
                    <span className="gallery-caption muted">{sample.caption}</span>
                  </header>

                  <div className="gallery-stage">
                    <Renderer
                      payload={sample.payload}
                      chrome={sample.chrome}
                      flavor={sample.flavor}
                      metadata={sample.metadata}
                      phase={phase}
                      lines={sample.lines}
                      selectable={false}
                      revealLineIds={phase === 'feedback' ? sample.revealLineIds : undefined}
                      benignLineIds={phase === 'feedback' ? sample.benignLineIds : undefined}
                    />
                    <MetadataPanel metadata={sample.metadata} phase={phase} />
                  </div>
                </article>
              );
            })}
          </section>
        ))}
    </div>
  );
}
