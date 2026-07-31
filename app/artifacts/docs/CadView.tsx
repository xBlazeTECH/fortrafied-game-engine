'use client';

import type { ArtifactProps } from '../types';

export interface CadPayload {
  filename?: string;
  application?: string;
  drawingNumber?: string;
  revision?: string;
  titleBlock?: Array<{ label: string; value: string; suspect?: boolean }>;
  /** Simple line drawing, in a 0–100 coordinate space. Vector only — the
   *  project ships no image files (SPEC §9.1). */
  geometry?: Array<
    | { kind: 'rect'; x: number; y: number; w: number; h: number }
    | { kind: 'circle'; cx: number; cy: number; r: number }
    | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }
  >;
  dimensions?: Array<{ x: number; y: number; text: string }>;
  notes?: string[];
}

/** CAD / design file with a title block — the natural home for export-control
 *  markings, which live in the drawing rather than in a sensitivity label. */
export default function CadView({ payload }: ArtifactProps) {
  const c = (payload ?? {}) as CadPayload;

  return (
    <div className="artifact cad-view">
      <div className="cad-chrome">
        <span className="cad-app">{c.application ?? 'CAD'}</span>
        <span className="doc-chrome-file mono">{c.filename}</span>
        {c.revision && <span className="cad-rev mono">REV {c.revision}</span>}
      </div>

      <div className="cad-canvas">
        <svg viewBox="0 0 100 62" className="cad-svg" role="img" aria-label="Engineering drawing">
          <defs>
            <pattern id="cad-grid" width="5" height="5" patternUnits="userSpaceOnUse">
              <path d="M5 0H0V5" fill="none" stroke="#2a3550" strokeWidth="0.2" />
            </pattern>
          </defs>
          <rect width="100" height="62" fill="url(#cad-grid)" />
          {(c.geometry ?? []).map((g, i) => {
            if (g.kind === 'rect')
              return <rect key={i} x={g.x} y={g.y} width={g.w} height={g.h} className="cad-shape" />;
            if (g.kind === 'circle')
              return <circle key={i} cx={g.cx} cy={g.cy} r={g.r} className="cad-shape" />;
            return <line key={i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} className="cad-shape" />;
          })}
          {(c.dimensions ?? []).map((d, i) => (
            <text key={i} x={d.x} y={d.y} className="cad-dim">
              {d.text}
            </text>
          ))}
        </svg>
      </div>

      <div className="cad-titleblock">
        {c.drawingNumber && (
          <div className="cad-drawing-no">
            <span className="cad-tb-label">Drawing</span>
            <span className="cad-tb-value mono">{c.drawingNumber}</span>
          </div>
        )}
        {(c.titleBlock ?? []).map((f, i) => (
          <div key={i} className={`cad-tb-field${f.suspect ? ' is-flagged' : ''}`}>
            <span className="cad-tb-label">{f.label}</span>
            <span className="cad-tb-value mono">{f.value}</span>
          </div>
        ))}
      </div>

      {(c.notes ?? []).length > 0 && (
        <ul className="cad-notes">
          {c.notes!.map((n, i) => (
            <li key={i} className="mono">{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
