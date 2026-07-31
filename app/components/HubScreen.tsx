'use client';

import { useEffect, useState } from 'react';
import { navigate } from '@/lib/router';
import { resolveAccent } from '@/lib/engine/contrast';
import { bestScore, readLeaderboard } from '@/lib/engine/leaderboard';
import { usePacks } from './PackProvider';

/**
 * The game picker. Full-bleed kiosk layout, no site chrome — booth chrome
 * competes with the game and wastes the vertical space the artifacts need.
 */
export default function HubScreen() {
  const { games, loading, problems, runtimeAvailable } = usePacks();
  const [highScores, setHighScores] = useState<Record<string, number>>({});

  useEffect(() => {
    const entries = readLeaderboard();
    setHighScores(
      Object.fromEntries(games.map((g) => [g.id, bestScore(entries, g.id)])),
    );
  }, [games]);

  if (loading) {
    return (
      <div className="screen screen-center">
        <p className="subtitle">Loading games…</p>
      </div>
    );
  }

  const blockingProblems = problems.filter((p) => p.errors.length > 0);

  return (
    <div className="screen hub">
      <header className="hub-header">
        <h1 className="title hub-title">
          Fortrafied <span className="hub-title-accent">Game Engine</span>
        </h1>
        <p className="subtitle">Pick a challenge. Beat the clock. Top the board.</p>
      </header>

      {games.length === 0 ? (
        <div className="card hub-empty">
          <h2>No games loaded</h2>
          <p className="muted">
            {blockingProblems.length > 0
              ? 'Every content pack failed validation.'
              : 'No content packs were found.'}
          </p>
          {blockingProblems.length > 0 && (
            <ul className="hub-problems mono">
              {blockingProblems.slice(0, 5).map((p, i) => (
                <li key={i}>
                  <strong>{p.origin}</strong>: {p.errors[0]}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="hub-grid">
          {games.map((game) => {
            const theme = resolveAccent(game.accent);
            const best = highScores[game.id] ?? 0;

            return (
              <button
                key={game.id}
                className="game-card"
                style={
                  {
                    '--game-accent': theme.accent,
                    '--game-fg': theme.foreground,
                  } as React.CSSProperties
                }
                onClick={() => navigate({ name: 'play', gameId: game.id })}
              >
                <span className="game-card-icon" aria-hidden="true">
                  {game.icon}
                </span>
                <span className="game-card-title">{game.title}</span>
                <span className="game-card-tagline">{game.tagline}</span>

                <span className="game-card-foot">
                  <span className="game-card-meta">
                    {game.rules.roundCount ?? game.rounds.length} rounds
                    {game.timing.perRoundSeconds > 0 && ` · ${game.timing.perRoundSeconds}s`}
                  </span>
                  {best > 0 && <span className="game-card-best">Best {best.toLocaleString()}</span>}
                </span>

                <span className="game-card-cta" aria-hidden="true">
                  Play →
                </span>
              </button>
            );
          })}
        </div>
      )}

      <footer className="hub-footer">
        <button className="btn btn-ghost" onClick={() => navigate({ name: 'leaderboard' })}>
          🏆 Leaderboard
        </button>
        <p className="hub-privacy muted">
          Everything runs in this browser. No data is sent anywhere.
          {!runtimeAvailable && ' · Offline mode'}
        </p>
      </footer>
    </div>
  );
}
