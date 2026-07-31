'use client';

import type { ArtifactProps } from './types';

/**
 * Renders any payload the registry doesn't recognise.
 *
 * A half-authored pack still plays rather than crashing the booth. The
 * validator warns about the unknown renderer at build time (SPEC §8.4), so
 * this is a safety net, not a supported authoring path.
 */
export default function FallbackView({ payload, lines }: ArtifactProps) {
  if (lines && lines.length > 0) {
    return (
      <div className="artifact fallback-view">
        {lines.map((l) => (
          <div key={l.id} className="mono fallback-line">
            {l.text}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="artifact fallback-view">
      <pre className="mono fallback-json">{JSON.stringify(payload, null, 2)}</pre>
    </div>
  );
}
