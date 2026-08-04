'use client';

import { useState } from 'react';
import { navigate } from '@/lib/router';
import {
  addEntry,
  addLead,
  isPlausibleEmail,
  isValidInitials,
  normalizeInitials,
} from '@/lib/engine/leaderboard';
import { accuracy, bonusPointsTotal, durationMs, type SessionState } from '@/lib/engine/session';
import { usePacks } from './PackProvider';
import MissedTells from './MissedTells';
import type { GameDef } from '@/lib/engine/types';

interface Props {
  game: GameDef;
  state: SessionState;
  packVersion: string;
}

/**
 * End of run, built as the product's message-detail page (DESIGNSPEC §5.2,
 * §6): a filled trust banner carrying the verdict and the score, then the
 * analysis card, then the recap.
 *
 * The joke is deliberate and it is the whole point of the theme. Cloud Email
 * Protection scores a *message* and shows a trust banner; this scores the
 * *analyst* and shows the same banner. A practitioner reads the layout before
 * they read a word of it.
 *
 * The email field is opt-in, never pre-filled, and never required — a player
 * can submit a score, or skip entirely, without touching it (SPEC §3.1).
 */
export default function SummaryScreen({ game, state, packVersion }: Props) {
  const { settings } = usePacks();
  const [initials, setInitials] = useState('');
  const [email, setEmail] = useState('');
  const [wantsEmail, setWantsEmail] = useState(false);
  const [saved, setSaved] = useState(false);

  const acc = accuracy(state);
  const bonusTotal = bonusPointsTotal(state);
  const correctCount = state.results.filter((r) => r.correct).length;

  const tier = trustTier(acc, state.results.length);
  const canSave = isValidInitials(initials);
  const emailOk = !wantsEmail || email.trim() === '' || isPlausibleEmail(email);

  function save() {
    if (!canSave || saved) return;

    const entry = addEntry({
      gameId: game.id,
      initials: normalizeInitials(initials),
      score: state.score,
      accuracy: acc,
      bestStreak: state.bestStreak,
      durationMs: durationMs(state),
      bonusPoints: bonusTotal,
      mode: state.presentation === 'sequential' ? 'expert' : 'normal',
      packVersion,
    });

    if (wantsEmail && email.trim() && isPlausibleEmail(email)) {
      addLead({
        initials: entry.initials,
        email: email.trim(),
        gameId: game.id,
        score: state.score,
      });
    }

    setSaved(true);
    navigate({ name: 'leaderboard' });
  }

  return (
    <div className="screen summary">
      <div className={`trust-banner is-${tier.key}`} role="status">
        <div className="trust-status">
          <span className="trust-shield" aria-hidden="true">
            🛡
          </span>
          {tier.label}
        </div>
        <div className="trust-score">
          <div className="trust-score-label">Session score</div>
          <div className="trust-score-value">{state.score.toLocaleString()}</div>
        </div>
      </div>

      <div className="summary-stats">
        <Stat label="Correct" value={`${correctCount}/${state.results.length}`} />
        <Stat label="Accuracy" value={`${Math.round(acc * 100)}%`} />
        <Stat label="Best streak" value={String(state.bestStreak)} />
        {game.bonus.enabled && <Stat label="Bonus" value={`+${bonusTotal}`} />}
        <Stat label="Time" value={`${(durationMs(state) / 1000).toFixed(0)}s`} />
      </div>

      <div className="summary-recap" aria-label="Round by round">
        {state.results.map((r, i) => (
          <span
            key={r.roundId}
            className={`recap-dot ${
              !r.answered ? 'is-timeout' : r.correct ? 'is-correct' : r.partial > 0 ? 'is-partial' : 'is-wrong'
            }`}
            title={`Round ${i + 1}: ${r.pointsAwarded} pts`}
          >
            {!r.answered ? '⏱' : r.correct ? '✓' : r.partial > 0 ? '≈' : '✕'}
          </span>
        ))}
      </div>

      <MissedTells game={game} rounds={state.rounds} results={state.results} />

      <div className="card summary-entry">
        <label className="summary-label" htmlFor="initials">
          Add your initials to the board
        </label>
        <input
          id="initials"
          className="initials-input mono"
          value={initials}
          onChange={(e) => setInitials(normalizeInitials(e.target.value).replace(/-+$/, ''))}
          onKeyDown={(e) => e.key === 'Enter' && canSave && save()}
          maxLength={3}
          placeholder="AAA"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />

        {settings.leadCaptureEnabled && (
        <div className="summary-optin">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={wantsEmail}
              onChange={(e) => setWantsEmail(e.target.checked)}
            />
            <span>Email me my score (optional)</span>
          </label>

          {wantsEmail && (
            <>
              <input
                className="email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                autoComplete="off"
              />
              <p className="summary-disclosure">
                Stored only in this browser. Never transmitted.
              </p>
              {!emailOk && <p className="summary-error">That doesn&apos;t look like an email address.</p>}
            </>
          )}
        </div>
        )}

        <div className="summary-actions">
          <button className="btn btn-ghost" onClick={() => navigate({ name: 'hub' })}>
            Skip
          </button>
          <button className="btn btn-primary" onClick={save} disabled={!canSave || !emailOk}>
            Save score
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * The product bands a Trust Score into untrusted / suspicious / trusted and
 * colours the banner from it. Accuracy is this game's equivalent, so the same
 * three bands apply — and the labels stay in the product's voice while making
 * clear it is the analyst being graded, not a message.
 */
function trustTier(accuracy: number, rounds: number): { key: string; label: string } {
  if (rounds === 0) return { key: 'timeout', label: 'No rounds played' };
  if (accuracy >= 0.8) return { key: 'trusted', label: 'Trusted analyst' };
  if (accuracy >= 0.5) return { key: 'suspicious', label: 'Needs review' };
  return { key: 'untrusted', label: 'Untrusted' };
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
