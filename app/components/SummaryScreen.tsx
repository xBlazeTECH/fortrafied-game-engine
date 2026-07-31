'use client';

import { useMemo, useState } from 'react';
import { navigate } from '@/lib/router';
import { bonusTermsFor, bonusVocabulary } from '@/lib/engine/grading';
import {
  addEntry,
  addLead,
  isPlausibleEmail,
  isValidInitials,
  normalizeInitials,
} from '@/lib/engine/leaderboard';
import { accuracy, bonusPointsTotal, durationMs, type SessionState } from '@/lib/engine/session';
import { usePacks } from './PackProvider';
import type { GameDef } from '@/lib/engine/types';

interface Props {
  game: GameDef;
  state: SessionState;
  packVersion: string;
}

/**
 * End of run: the score, what they missed, and the board.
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

  // "Most missed" only makes sense across a shared vocabulary. diff-lines
  // terms are per-round line ids, so tallying them would produce a list of
  // meaningless one-offs.
  const missedTells = useMemo(() => {
    const vocab = bonusVocabulary(game);
    if (vocab.length === 0) return [];
    const counts = new Map<string, number>();
    for (const r of state.results) {
      for (const id of r.bonus?.misses ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, n]) => ({ label: vocab.find((v) => v.id === id)?.label ?? id, count: n }));
  }, [game, state.results]);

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
      <header className="summary-head">
        <p className="summary-eyebrow">{game.title}</p>
        <div className="summary-score">{state.score.toLocaleString()}</div>
        <p className="summary-score-label">points</p>
      </header>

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

      {missedTells.length > 0 && (
        <div className="summary-missed">
          <h3 className="summary-missed-title">Most missed</h3>
          <ul>
            {missedTells.map((m) => (
              <li key={m.label}>
                {m.label} <span className="muted">×{m.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
