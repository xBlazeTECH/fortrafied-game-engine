'use client';

import type { ArtifactProps } from '../types';

export interface SocialPayload {
  kind?: 'inmail' | 'connection' | 'post';
  sender?: {
    name?: string;
    headline?: string;
    initials?: string;
    connectionDegree?: string;
    mutualConnections?: number;
    accountAge?: string;
    verified?: boolean;
  };
  subject?: string;
  body?: string;
  receivedAt?: string;
  link?: { text: string; href: string };
  attachment?: { name: string; size?: string };
}

/**
 * LinkedIn InMail / connection request — the channel that bypasses every
 * email control an organisation owns, which is exactly why it's worth a round.
 */
export default function SocialView({ payload }: ArtifactProps) {
  const s = (payload ?? {}) as SocialPayload;
  const sender = s.sender ?? {};
  const isConnection = s.kind === 'connection';

  return (
    <div className="artifact social-view">
      <div className="social-chrome">
        <span className="social-logo" aria-hidden="true">
          in
        </span>
        <span className="social-kind">
          {isConnection ? 'Invitation to connect' : s.kind === 'post' ? 'Post' : 'InMail'}
        </span>
        {s.receivedAt && <span className="social-time">{s.receivedAt}</span>}
      </div>

      <div className="social-sender">
        <span className="social-avatar" aria-hidden="true">
          {sender.initials ?? (sender.name ?? '?').slice(0, 2).toUpperCase()}
        </span>
        <div className="social-sender-text">
          <span className="social-name">
            {sender.name}
            {sender.connectionDegree && (
              <span className="social-degree">· {sender.connectionDegree}</span>
            )}
            {sender.verified && (
              <span className="social-verified" title="Verified">
                ✔
              </span>
            )}
          </span>
          <span className="social-headline">{sender.headline}</span>
          <span className="social-signals">
            {sender.mutualConnections !== undefined && (
              <span>{sender.mutualConnections} mutual connections</span>
            )}
            {sender.accountAge && <span>Member {sender.accountAge}</span>}
          </span>
        </div>
      </div>

      <div className="social-body">
        {s.subject && <h3 className="social-subject">{s.subject}</h3>}
        {(s.body ?? '').split('\n').map((p, i) => (
          <p key={i}>{p}</p>
        ))}

        {s.link && (
          <div className="social-link">
            <span className="social-link-text">{s.link.text}</span>
            <span className="social-link-href mono">{s.link.href}</span>
          </div>
        )}
        {s.attachment && (
          <span className="attachment">
            <span aria-hidden="true">📎</span> {s.attachment.name}
            {s.attachment.size && <span className="muted"> ({s.attachment.size})</span>}
          </span>
        )}
      </div>

      <div className="social-actions" aria-hidden="true">
        {isConnection ? (
          <>
            <span className="social-btn social-ignore">Ignore</span>
            <span className="social-btn social-accept">Accept</span>
          </>
        ) : (
          <span className="social-btn social-accept">Reply</span>
        )}
      </div>
    </div>
  );
}
