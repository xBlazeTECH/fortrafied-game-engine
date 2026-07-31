'use client';

import type { ArtifactProps } from '../types';

export interface SmsPayload {
  sender?: string;
  senderLabel?: string;
  receivedAt?: string;
  messages?: Array<{ text: string; from: 'them' | 'me' }>;
  link?: string;
}

/**
 * iOS-style message thread. Chrome fidelity is what sells the artifact — a
 * booth player recognises the bubble shape before they read a word.
 */
export default function SmsView({ payload, chrome = 'ios' }: ArtifactProps) {
  const sms = (payload ?? {}) as SmsPayload;
  const messages = sms.messages ?? [];

  return (
    <div className={`artifact sms-view chrome-${chrome}`}>
      <div className="sms-head">
        <span className="sms-avatar" aria-hidden="true">
          {sms.senderLabel ? '?' : '#'}
        </span>
        <span className="sms-sender mono">{sms.sender}</span>
        {sms.senderLabel && <span className="sms-label">{sms.senderLabel}</span>}
      </div>

      <div className="sms-thread">
        {sms.receivedAt && <div className="sms-timestamp">{sms.receivedAt}</div>}

        {messages.map((m, i) => (
          <div key={i} className={`sms-bubble sms-${m.from}`}>
            {m.text}
          </div>
        ))}

        {sms.link && (
          <div className="sms-bubble sms-them sms-link">
            <span className="mono">{sms.link}</span>
          </div>
        )}
      </div>
    </div>
  );
}
