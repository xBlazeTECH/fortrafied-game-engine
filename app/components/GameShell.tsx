'use client';

import type { GameDef } from '@/lib/engine/types';

interface Props {
  game: GameDef;
  score: number;
  streak: number;
  streakMultiplier: number;
  msRemaining: number;
  msLimit: number;
  warning: boolean;
  clockRunning: boolean;
  current: number;
  total: number;
  onQuit(): void;
}

/**
 * The persistent HUD: timer, score, streak, progress.
 *
 * Everything here is sized to be readable from ~4 feet — the timer and score
 * are the two things a crowd watches, so they get the largest type in the app.
 */
export default function GameShell({
  game,
  score,
  streak,
  streakMultiplier,
  msRemaining,
  msLimit,
  warning,
  clockRunning,
  current,
  total,
  onQuit,
}: Props) {
  const seconds = Math.ceil(msRemaining / 1000);
  const pct = msLimit > 0 ? Math.max(0, Math.min(1, msRemaining / msLimit)) : 1;
  const untimed = msLimit <= 0;

  return (
    <header className="hud">
      <div className="hud-left">
        <button className="hud-quit" onClick={onQuit} aria-label="Quit to menu">
          ✕
        </button>
        <span className="hud-game">
          <span className="hud-game-icon" aria-hidden="true">
            {game.icon}
          </span>
          <span className="hud-game-title">{game.title}</span>
        </span>
      </div>

      <div className="hud-center">
        <div
          className={`hud-timer${warning ? ' is-warning' : ''}${!clockRunning ? ' is-paused' : ''}`}
          role="timer"
          aria-live={warning ? 'assertive' : 'off'}
        >
          {untimed ? '∞' : seconds}
          {!untimed && <span className="hud-timer-unit">s</span>}
        </div>
        {!untimed && (
          <div className="hud-timer-bar" aria-hidden="true">
            <div
              className={`hud-timer-fill${warning ? ' is-warning' : ''}`}
              style={{ transform: `scaleX(${pct})` }}
            />
          </div>
        )}
        {warning && !untimed && (
          <span className="sr-only" role="status">
            {seconds} seconds remaining
          </span>
        )}
      </div>

      <div className="hud-right">
        <div className="hud-progress">
          <span className="hud-progress-label">Round</span>
          <span className="hud-progress-value">
            {current}/{total}
          </span>
        </div>

        {streak > 0 && (
          <div className="hud-streak" aria-label={`${streak} in a row`}>
            <span className="hud-streak-flame" aria-hidden="true">
              🔥
            </span>
            <span className="hud-streak-count">{streak}</span>
            {streakMultiplier > 1 && (
              <span className="hud-streak-mult">×{streakMultiplier.toFixed(1)}</span>
            )}
          </div>
        )}

        <div className="hud-score">
          <span className="hud-score-label">Score</span>
          <span className="hud-score-value">{score.toLocaleString()}</span>
        </div>
      </div>
    </header>
  );
}
