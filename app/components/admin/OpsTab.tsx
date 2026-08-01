'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  clearLeaderboard,
  clearLeads,
  leaderboardCsv,
  leadsCsv,
  ranked,
  readLeaderboard,
  readLeads,
  type Lead,
  type LeaderboardEntry,
} from '@/lib/engine/leaderboard';
import { aggregate, buildExport, clearAnalytics, readSessions, type SessionRecord } from '@/lib/engine/analytics';
import { purgeAll } from '@/lib/engine/storage';
import { usePacks } from '../PackProvider';
import ConfirmButton from './ConfirmButton';
import { download } from './download';

/**
 * Booth operations. SPEC §11.3.
 *
 * The documented end-of-event procedure is export, then purge — so the two
 * controls sit next to each other and the purge names exactly what it will
 * destroy rather than asking "are you sure?".
 */
export default function OpsTab() {
  const { allGames } = usePacks();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [filter, setFilter] = useState('all');

  const refresh = useCallback(() => {
    setEntries(readLeaderboard());
    setLeads(readLeads());
    setSessions(readSessions());
  }, []);

  useEffect(refresh, [refresh]);

  const shown = ranked(entries, { gameId: filter === 'all' ? undefined : filter });
  const stamp = new Date().toISOString().slice(0, 10);
  const gameTitle = (id: string) => allGames.find((g) => g.id === id)?.title ?? id;

  return (
    <div className="admin-stack">
      <section className="admin-card">
        <div className="admin-card-head">
          <h2 className="admin-h2">Scores</h2>
          <span className="admin-count">{entries.length} total</span>
        </div>

        <div className="admin-actions">
          <button
            className="btn"
            disabled={entries.length === 0}
            onClick={() => download(`leaderboard-${stamp}.csv`, leaderboardCsv(entries), 'text/csv')}
          >
            ⬇ Export scores CSV
          </button>
          <button className="btn btn-ghost" onClick={refresh}>
            ↻ Refresh
          </button>
        </div>

        {allGames.length > 1 && (
          <div className="filter-group admin-filter">
            <button
              className={`filter-btn${filter === 'all' ? ' is-on' : ''}`}
              onClick={() => setFilter('all')}
            >
              All games
            </button>
            {allGames.map((g) => (
              <button
                key={g.id}
                className={`filter-btn${filter === g.id ? ' is-on' : ''}`}
                onClick={() => setFilter(g.id)}
              >
                {g.title}
              </button>
            ))}
          </div>
        )}

        {shown.length === 0 ? (
          <p className="muted">No scores recorded on this machine.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Initials</th>
                  <th>Game</th>
                  <th>Mode</th>
                  <th className="num">Score</th>
                  <th className="num">Acc.</th>
                  <th className="num">Streak</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, 50).map((e, i) => (
                  <tr key={e.id}>
                    <td className="muted">{i + 1}</td>
                    <td className="mono">{e.initials}</td>
                    <td>{gameTitle(e.gameId)}</td>
                    <td className="muted">{e.mode ?? 'normal'}</td>
                    <td className="num">{e.score.toLocaleString()}</td>
                    <td className="num muted">{Math.round(e.accuracy * 100)}%</td>
                    <td className="num muted">{e.bestStreak}</td>
                    <td className="muted">{e.createdAt.slice(0, 16).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shown.length > 50 && (
              <p className="muted admin-note">
                Showing the top 50 of {shown.length}. The CSV export contains all of them.
              </p>
            )}
          </div>
        )}

        <div className="admin-actions admin-actions-danger">
          {allGames.map((g) => (
            <ConfirmButton
              key={g.id}
              label={`Reset ${g.title}`}
              confirmLabel={`Delete ${entries.filter((e) => e.gameId === g.id).length} scores?`}
              disabled={!entries.some((e) => e.gameId === g.id)}
              onConfirm={() => {
                clearLeaderboard(g.id);
                refresh();
              }}
            />
          ))}
        </div>
      </section>

      <section className="admin-card">
        <div className="admin-card-head">
          <h2 className="admin-h2">Captured emails</h2>
          <span className="admin-count">{leads.length}</span>
        </div>

        <p className="muted admin-note">
          Opt-in only, stored in this browser, never transmitted. If someone asks where their
          email goes, that is the whole answer. Export at the end of the event, then purge.
        </p>

        {leads.length === 0 ? (
          <p className="muted">Nobody has opted in on this machine.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Initials</th>
                  <th>Email</th>
                  <th>Game</th>
                  <th className="num">Score</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td className="mono">{l.initials}</td>
                    <td>{l.email}</td>
                    <td>{gameTitle(l.gameId)}</td>
                    <td className="num">{l.score.toLocaleString()}</td>
                    <td className="muted">{l.createdAt.slice(0, 16).replace('T', ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="admin-actions">
          <button
            className="btn"
            disabled={leads.length === 0}
            onClick={() => download(`leads-${stamp}.csv`, leadsCsv(leads), 'text/csv')}
          >
            ⬇ Export emails CSV
          </button>
          <ConfirmButton
            label="Delete emails"
            confirmLabel={`Delete ${leads.length} email${leads.length === 1 ? '' : 's'}?`}
            disabled={leads.length === 0}
            onConfirm={() => {
              clearLeads();
              refresh();
            }}
          />
        </div>
      </section>

      <section className="admin-card">
        <div className="admin-card-head">
          <h2 className="admin-h2">Analytics</h2>
          <span className="admin-count">{sessions.length} sessions</span>
        </div>

        <p className="muted admin-note">
          Anonymous by construction — no names, initials, or email addresses, only content ids
          and timing. The export is built to be handed to an LLM: aggregates are precomputed and
          the field definitions travel with the file. <strong>docs/ANALYTICS.md</strong> defines
          every metric.
        </p>

        {sessions.length === 0 ? (
          <p className="muted">No sessions recorded on this machine yet.</p>
        ) : (
          <AnalyticsSummary sessions={sessions} />
        )}

        <div className="admin-actions">
          <button
            className="btn"
            disabled={sessions.length === 0}
            onClick={() =>
              download(
                `analytics-${stamp}.json`,
                JSON.stringify(buildExport(sessions), null, 2),
                'application/json',
              )
            }
          >
            ⬇ Export analytics JSON
          </button>
          <ConfirmButton
            label="Delete analytics"
            confirmLabel={`Delete ${sessions.length} session record${sessions.length === 1 ? '' : 's'}?`}
            disabled={sessions.length === 0}
            onConfirm={() => {
              clearAnalytics();
              refresh();
            }}
          />
        </div>
      </section>

      <section className="admin-card admin-card-danger">
        <h2 className="admin-h2">End of event</h2>
        <p className="muted admin-note">
          Wipes every score, every captured email, all machine settings, and any local content
          edits. Export anything you want to keep first — this cannot be undone.
        </p>
        <ConfirmButton
          label="Purge all data"
          confirmLabel={`Erase ${entries.length} scores and ${leads.length} emails — permanently?`}
          danger
          onConfirm={() => {
            purgeAll();
            window.location.reload();
          }}
        />
      </section>
    </div>
  );
}

/** The handful of numbers worth seeing without opening the JSON. */
function AnalyticsSummary({ sessions }: { sessions: SessionRecord[] }) {
  const a = aggregate(sessions);
  const pct = (n: number) => `${Math.round(n * 100)}%`;

  return (
    <>
      <div className="admin-metrics">
        <Metric label="Sessions" value={String(a.overview.sessions)} />
        <Metric label="Rounds played" value={String(a.overview.roundsPlayed)} />
        <Metric label="Median accuracy" value={pct(a.overview.medianAccuracy)} />
        <Metric label="Abandon rate" value={pct(a.overview.abandonRate)} />
        <Metric label="Median run" value={`${a.overview.medianDurationSec}s`} />
        {a.verdictBias && (
          <Metric
            label="Missed phish"
            value={pct(a.verdictBias.falseNegativeRate)}
            hint="Phishing items called legitimate — the costly error"
          />
        )}
        {a.classification && (
          <Metric
            label="Under-classified"
            value={pct(a.classification.underClassifyRate)}
            hint="Files given a lower sensitivity than correct"
          />
        )}
      </div>

      {a.byRound.length > 0 && (
        <>
          <h3 className="admin-subhead">Hardest rounds</h3>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Round</th>
                  <th>Game</th>
                  <th>Difficulty</th>
                  <th className="num">Plays</th>
                  <th className="num">Accuracy</th>
                  <th className="num">Timeout</th>
                  <th className="num">Median</th>
                </tr>
              </thead>
              <tbody>
                {a.byRound.slice(0, 8).map((r) => (
                  <tr key={r.roundId}>
                    <td className="mono">{r.roundId}</td>
                    <td className="muted">{r.gameId}</td>
                    <td className="muted">{r.difficulty}</td>
                    <td className="num">{r.plays}</td>
                    <td className="num">{pct(r.accuracy)}</td>
                    <td className="num muted">{pct(r.timeoutRate)}</td>
                    <td className="num muted">{r.medianSeconds}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {a.bonusTerms.length > 0 && (
        <>
          <h3 className="admin-subhead">Most-missed tells</h3>
          <div className="admin-chips">
            {a.bonusTerms.slice(0, 6).map((t) => (
              <span key={t.term} className="admin-metric-chip">
                <span className="mono">{t.term}</span>
                <span className="muted">
                  {t.spotRate === null
                    ? ` wrongly flagged ${t.falsePositives}×`
                    : ` spotted ${pct(t.spotRate)}`}
                </span>
              </span>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="admin-metric" title={hint}>
      <span className="admin-metric-value">{value}</span>
      <span className="admin-metric-label">{label}</span>
    </div>
  );
}
