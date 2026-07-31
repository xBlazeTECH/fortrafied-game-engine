'use client';

import type { ArtifactProps } from '../types';

export interface VoicemailPayload {
  from?: string;
  callerName?: string;
  receivedAt?: string;
  duration?: string;
  mailbox?: string;
  transcript?: string;
  confidence?: string;
}

/**
 * Voicemail transcript card.
 *
 * Transcript only — no audio playback. Expo halls are loud, sound is muted by
 * default (SPEC §16.4), and a transcript is what a practitioner would actually
 * triage from anyway. The waveform is decorative and deterministic.
 */
export default function VoicemailView({ payload }: ArtifactProps) {
  const v = (payload ?? {}) as VoicemailPayload;

  // Deterministic pseudo-waveform: same artifact renders the same bars every
  // time, so a round never looks different between plays.
  const bars = Array.from({ length: 48 }, (_, i) => {
    const seed = Math.sin(i * 12.9898) * 43758.5453;
    return 18 + Math.abs(seed - Math.floor(seed)) * 70;
  });

  return (
    <div className="artifact voicemail-view">
      <div className="vm-chrome">
        <span className="vm-icon" aria-hidden="true">
          ☎
        </span>
        <span className="vm-title">Voicemail transcription</span>
        {v.mailbox && <span className="vm-mailbox mono">{v.mailbox}</span>}
      </div>

      <div className="vm-head">
        <div className="vm-from">
          <span className="vm-number mono">{v.from}</span>
          {v.callerName && <span className="vm-caller">{v.callerName}</span>}
        </div>
        <div className="vm-meta">
          {v.receivedAt && <span>{v.receivedAt}</span>}
          {v.duration && <span className="mono">{v.duration}</span>}
        </div>
      </div>

      <div className="vm-wave" aria-hidden="true">
        {bars.map((h, i) => (
          <span key={i} className="vm-bar" style={{ height: `${h}%` }} />
        ))}
      </div>

      <div className="vm-transcript">
        <span className="vm-transcript-label">
          Transcript
          {v.confidence && <span className="vm-confidence"> · {v.confidence}</span>}
        </span>
        <p>{v.transcript}</p>
      </div>
    </div>
  );
}
