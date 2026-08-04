'use client';

import { useEffect, useState } from 'react';
import { navigate } from '@/lib/router';
import { resolveAccent } from '@/lib/engine/contrast';
import { bestScore, readLeaderboard } from '@/lib/engine/leaderboard';
import { usePacks } from './PackProvider';

/**
 * The game picker, built as the reference platform's landing page:
 * eyebrow + light-weight hero title + supporting copy, then the game cards as
 * the three-column feature strip (DESIGNSPEC §5, §6).
 *
 * The reference hero is centred, full width, and carries no card chrome — so
 * neither does this. Booth chrome competes with the game and wastes the
 * vertical space the artifacts need.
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
      <header className="hub-hero">
        <h1 className="title hub-title">Play a Defensive Security Minigame</h1>
        <p className="hub-copy">
          Three timed challenges drawn from the real work: triaging reported mail, calling a
          document&rsquo;s classification, and finding the one config change that matters. Pick one
          and beat the clock.
        </p>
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
                  {best > 0 && (
                    <span className="game-card-best">
                      <span className="field-label">Best</span>
                      <span className="stat-number">{best.toLocaleString()}</span>
                    </span>
                  )}
                </span>

                <span className="game-card-cta" aria-hidden="true">
                  Start challenge ↗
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
