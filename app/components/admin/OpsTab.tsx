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
  const [filter, setFilter] = useState('all');

  const refresh = useCallback(() => {
    setEntries(readLeaderboard());
    setLeads(readLeads());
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
