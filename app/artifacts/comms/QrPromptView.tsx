'use client';

import { useMemo } from 'react';
import { assertInertPayload, encodeQr, qrToPath } from '@/lib/qr';
import type { ArtifactProps } from '../types';

export interface QrPromptPayload {
  /** How the code reached the victim — poster, email, parking meter, badge. */
  medium?: string;
  heading?: string;
  body?: string;
  /** Rendered under the code as the "claimed" destination. Free text, never
   *  encoded — the printed claim and the real code disagreeing is the point. */
  claimedDestination?: string;
  /** What the QR actually encodes. Forced onto an inert allowlist. */
  payloadUrl?: string;
  footer?: string;
  branding?: string;
}

const DEMO_URL = 'https://fortrafied.com/qr-demo';

/**
 * A QR lure, as it would appear on a poster, sticker, or email.
 *
 * The code is REAL and scannable — attendees at a booth will scan it, and a
 * dead code reads as a broken game. It is also inert by construction: the
 * encoder refuses any host outside its allowlist, so a content pack cannot
 * turn this into an actual lure however it is authored (see lib/qr.ts).
 *
 * `claimedDestination` is deliberately separate from `payloadUrl`, because
 * the interesting rounds are the ones where the printed text and the encoded
 * URL disagree.
 */
export default function QrPromptView({ payload }: ArtifactProps) {
  const q = (payload ?? {}) as QrPromptPayload;
  const url = assertInertPayload(q.payloadUrl ?? DEMO_URL);

  const { path, size } = useMemo(() => {
    try {
      const code = encodeQr(url);
      return { path: qrToPath(code), size: code.size };
    } catch {
      return { path: '', size: 0 };
    }
  }, [url]);

  return (
    <div className="artifact qr-view">
      {q.medium && <div className="qr-medium">{q.medium}</div>}

      <div className="qr-card">
        {q.branding && <div className="qr-branding">{q.branding}</div>}
        {q.heading && <h3 className="qr-heading">{q.heading}</h3>}
        {q.body && <p className="qr-body">{q.body}</p>}

        <div className="qr-code-wrap">
          {size > 0 ? (
            <svg
              className="qr-code"
              viewBox={`-2 -2 ${size + 4} ${size + 4}`}
              role="img"
              aria-label="QR code — scanning it opens an inert Fortrafied demo page"
              shapeRendering="crispEdges"
            >
              <rect x={-2} y={-2} width={size + 4} height={size + 4} fill="#ffffff" />
              <path d={path} fill="#000000" />
            </svg>
          ) : (
            <div className="qr-code qr-code-error">QR payload too long to encode</div>
          )}
        </div>

        {q.claimedDestination && (
          <p className="qr-claimed mono">{q.claimedDestination}</p>
        )}
        {q.footer && <p className="qr-footer">{q.footer}</p>}
      </div>

      <p className="qr-safe-note">
        Safe to scan — every code in this game resolves to fortrafied.com.
      </p>
    </div>
  );
}
