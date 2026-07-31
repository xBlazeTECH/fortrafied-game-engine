'use client';

import type { ArtifactProps } from '../types';

export interface MfaPushPayload {
  app?: string;
  account?: string;
  location?: string;
  ipAddress?: string;
  device?: string;
  requestedAt?: string;
  /** Repeat pushes are the MFA-fatigue tell. */
  attemptNumber?: number;
  totalAttempts?: number;
  numberMatch?: string;
}

/**
 * The Approve/Deny sheet. This is the artifact a practitioner will recognise
 * fastest and judge hardest, so the details matter: attempt counter, location,
 * and number-matching are all real signals.
 *
 * The buttons are rendered inert — the answer is the verdict interaction
 * below, not this sheet. They exist to make the artifact look real.
 */
export default function MfaPushView({ payload }: ArtifactProps) {
  const push = (payload ?? {}) as MfaPushPayload;
  const repeated = (push.attemptNumber ?? 1) > 1;

  return (
    <div className="artifact mfa-view">
      <div className="mfa-phone">
        <div className="mfa-app">
          <span className="mfa-app-icon" aria-hidden="true">
            🔐
          </span>
          <span className="mfa-app-name">{push.app ?? 'Authenticator'}</span>
          {push.requestedAt && <span className="mfa-time muted">{push.requestedAt}</span>}
        </div>

        <h3 className="mfa-title">Approve sign-in?</h3>

        {push.numberMatch && (
          <div className="mfa-number">
            <span className="mfa-number-label">Enter this number</span>
            <span className="mfa-number-value">{push.numberMatch}</span>
          </div>
        )}

        <dl className="mfa-details">
          {push.account && <Detail label="Account" value={push.account} />}
          {push.location && <Detail label="Location" value={push.location} />}
          {push.ipAddress && <Detail label="IP address" value={push.ipAddress} mono />}
          {push.device && <Detail label="Device" value={push.device} />}
        </dl>

        {repeated && (
          <div className="mfa-repeat">
            Request {push.attemptNumber} of {push.totalAttempts ?? push.attemptNumber} in the last
            few minutes
          </div>
        )}

        <div className="mfa-actions" aria-hidden="true">
          <span className="mfa-btn mfa-deny">Deny</span>
          <span className="mfa-btn mfa-approve">Approve</span>
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="mfa-detail">
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : undefined}>{value}</dd>
    </div>
  );
}
