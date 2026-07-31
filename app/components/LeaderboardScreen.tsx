'use client';

import { useEffect, useMemo, useState } from 'react';
import { navigate } from '@/lib/router';
import { ranked, readLeaderboard, type LeaderboardEntry } from '@/lib/engine/leaderboard';
import { useTimeout } from '@/lib/engine/timer';
import { usePacks } from './PackProvider';

const TOP_N = 10;

/**
 * The board. Initials only — captured emails are never rendered here
 * (SPEC §11.2).
 *
 * Auto-returns to the hub so an unattended machine resets itself between
 * attendees.
 */
export default function LeaderboardScreen() {
  const { games, settings } = usePacks();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [gameFilter, setGameFilter] = useState<string>('all');
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setEntries(readLeaderboard());
  }, []);

  useTimeout(settings.leaderboardReturnSeconds * 1000, () => navigate({ name: 'hub' }), !paused);

  const newestId = useMemo(
    () => [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.id,
    [entries],
  );

  const filtered = ranked(entries, {
    gameId: gameFilter === 'all' ? undefined : gameFilter,
    mode: modeFilter === 'all' ? undefined : modeFilter,
    limit: TOP_N,
  });

  const hasExpert = entries.some((e) => e.mode === 'expert');
  const gameTitle = (id: string) => games.find((g) => g.id === id)?.title ?? id;

  return (
    <div className="screen leaderboard" onPointerDown={() => setPaused(true)}>
      <header className="leaderboard-head">
        <h1 className="title">🏆 Leaderboard</h1>
        <button className="btn btn-ghost" onClick={() => navigate({ name: 'hub' })}>
          ← All games
        </button>
      </header>

      <div className="leaderboard-filters">
        <div className="filter-group" role="group" aria-label="Filter by game">
          <FilterButton active={gameFilter === 'all'} onClick={() => setGameFilter('all')}>
            All games
          </FilterButton>
          {games.map((g) => (
            <FilterButton
              key={g.id}
              active={gameFilter === g.id}
              onClick={() => setGameFilter(g.id)}
            >
              <span aria-hidden="true">{g.icon}</span> {g.title}
            </FilterButton>
          ))}
        </div>

        {hasExpert && (
          <div className="filter-group" role="group" aria-label="Filter by mode">
            <FilterButton active={modeFilter === 'all'} onClick={() => setModeFilter('all')}>
              Any mode
            </FilterButton>
            <FilterButton active={modeFilter === 'normal'} onClick={() => setModeFilter('normal')}>
              Normal
            </FilterButton>
            <FilterButton active={modeFilter === 'expert'} onClick={() => setModeFilter('expert')}>
              Expert
            </FilterButton>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="card leaderboard-empty">
          <p className="subtitle">No scores yet.</p>
          <p className="muted">Be the first.</p>
        </div>
      ) : (
        <ol className="leaderboard-list">
          {filtered.map((entry, i) => (
            <li
              key={entry.id}
              className={`leaderboard-row${entry.id === newestId ? ' is-new' : ''}${
                i < 3 ? ' is-podium' : ''
              }`}
            >
              <span className="lb-rank">{i + 1}</span>
              <span className="lb-initials mono">{entry.initials}</span>
              <span className="lb-game">
                {gameTitle(entry.gameId)}
                {entry.mode === 'expert' && <span className="lb-mode">Expert</span>}
              </span>
              <span className="lb-accuracy muted">{Math.round(entry.accuracy * 100)}%</span>
              <span className="lb-score">{entry.score.toLocaleString()}</span>
              {entry.id === newestId && <span className="lb-you">You</span>}
            </li>
          ))}
        </ol>
      )}

      <footer className="leaderboard-foot muted">
        {paused ? 'Tap “All games” when you’re done.' : 'Returning to the menu shortly…'}
      </footer>
    </div>
  );
}

function FilterButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick(): void;
  children: React.ReactNode;
}) {
  return (
    <button className={`filter-btn${active ? ' is-on' : ''}`} onClick={onClick} aria-pressed={active}>
      {children}
    </button>
  );
}
