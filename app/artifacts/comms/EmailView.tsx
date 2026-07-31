'use client';

import type { ArtifactProps } from '../types';

export interface EmailPayload {
  from?: { display?: string; address?: string };
  to?: string;
  cc?: string;
  subject?: string;
  receivedAt?: string;
  externalBanner?: boolean;
  body?: string;
  links?: Array<{ text: string; href: string }>;
  attachments?: Array<{ name: string; size?: string }>;
}

/**
 * Used by BOTH Gone Phishing and Sensitive Situation — the same renderer, no
 * game-specific branches. This is the two-axis registry paying for itself
 * (SPEC §8.3).
 *
 * Link hrefs are rendered as visible text rather than anchors: at a booth the
 * player must be able to read the destination, and nothing in this app should
 * ever be clickable out to the network.
 */
export default function EmailView({ payload, chrome = 'microsoft' }: ArtifactProps) {
  const mail = (payload ?? {}) as EmailPayload;

  return (
    <div className={`artifact email-view chrome-${chrome}`}>
      <div className="email-chrome">
        <span className="email-chrome-dot" aria-hidden="true" />
        <span className="email-chrome-name">
          {chrome === 'google' ? 'Gmail' : 'Outlook'}
        </span>
      </div>

      {mail.externalBanner && (
        <div className="email-external-banner">
          <strong>EXTERNAL</strong> — This message came from outside the organization.
        </div>
      )}

      <div className="email-head">
        <h3 className="email-subject">{mail.subject}</h3>

        <div className="email-from">
          <span className="email-avatar" aria-hidden="true">
            {initials(mail.from?.display)}
          </span>
          <span className="email-from-text">
            <span className="email-display">{mail.from?.display}</span>
            <span className="email-address mono">&lt;{mail.from?.address}&gt;</span>
          </span>
          {mail.receivedAt && <span className="email-time">{mail.receivedAt}</span>}
        </div>

        <div className="email-to muted">
          To: <span className="mono">{mail.to}</span>
          {mail.cc && (
            <>
              {' · '}Cc: <span className="mono">{mail.cc}</span>
            </>
          )}
        </div>
      </div>

      <div className="email-body">
        {(mail.body ?? '').split('\n').map((para, i) => (
          <p key={i}>{para}</p>
        ))}

        {(mail.links ?? []).map((link, i) => (
          <div key={i} className="email-link">
            <span className="email-link-text">{link.text}</span>
            <span className="email-link-href mono">{link.href}</span>
          </div>
        ))}
      </div>

      {(mail.attachments ?? []).length > 0 && (
        <div className="email-attachments">
          {mail.attachments!.map((a, i) => (
            <span key={i} className="attachment">
              <span aria-hidden="true">📎</span> {a.name}
              {a.size && <span className="muted"> ({a.size})</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function initials(name?: string): string {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}
