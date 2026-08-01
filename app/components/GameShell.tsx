'use client';

import { useCountUp, usePrefersReducedMotion, usePulse } from '@/lib/engine/motion';
import ScorePop from './ScorePop';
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
  /** time-attack only. E2.1. */
  sessionSecondsLeft: number | null;
  /** Fail-out mode. null when the game has no lives. E2.2. */
  lives: number | null;
  livesAllowed: number | null;
  paused: boolean;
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
  sessionSecondsLeft,
  lives,
  livesAllowed,
  paused,
  onQuit,
}: Props) {
  // The score is what a crowd watches, so it rolls rather than snaps, and the
  // delta floats off it. E3.6.
  const shownScore = useCountUp(score);
  const gain = usePulse(score);
  const delta = gain.active ? gain.value - gain.previous : 0;

  // The multiplier climbing is the streak's whole appeal, so the flourish
  // fires on the multiplier rising rather than on every correct answer. E5.3.
  const multiplierStep = usePulse(streakMultiplier);
  const reduced = usePrefersReducedMotion();
  const flourish =
    !reduced && multiplierStep.active && multiplierStep.value > multiplierStep.previous;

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
          className={`hud-timer${warning && !paused ? ' is-warning' : ''}${!clockRunning ? ' is-paused' : ''}`}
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
        {sessionSecondsLeft !== null && (
          <div className={`hud-session${sessionSecondsLeft <= 15 ? ' is-warning' : ''}`}>
            <span className="hud-progress-label">Session</span>
            <span className="hud-session-value">
              {Math.floor(sessionSecondsLeft / 60)}:
              {String(sessionSecondsLeft % 60).padStart(2, '0')}
            </span>
          </div>
        )}

        {lives !== null && livesAllowed !== null && (
          <div className="hud-lives" aria-label={`${lives} of ${livesAllowed} lives left`}>
            {Array.from({ length: livesAllowed }, (_, i) => (
              <span key={i} className={`hud-life${i < lives ? '' : ' is-spent'}`} aria-hidden="true">
                {i < lives ? '♥' : '♡'}
              </span>
            ))}
          </div>
        )}

        <div className="hud-progress">
          <span className="hud-progress-label">Round</span>
          <span className="hud-progress-value">
            {sessionSecondsLeft !== null ? current : `${current}/${total}`}
          </span>
        </div>

        {streak > 0 && (
          <div
            key={flourish ? multiplierStep.key : undefined}
            className={`hud-streak${flourish ? ' is-rising' : ''}`}
            aria-label={`${streak} in a row`}
          >
            <span className="hud-streak-flame" aria-hidden="true">
              🔥
            </span>
            <span className="hud-streak-count">{streak}</span>
            {streakMultiplier > 1 && (
              <span className="hud-streak-mult">×{streakMultiplier.toFixed(1)}</span>
            )}
            {flourish && (
              <span className="hud-streak-burst" aria-hidden="true">
                ×{streakMultiplier.toFixed(1)}
              </span>
            )}
          </div>
        )}

        <div className="hud-score">
          <span className="hud-score-label">Score</span>
          <span className={`hud-score-value${gain.active ? ' is-gaining' : ''}`}>
            {shownScore.toLocaleString()}
          </span>
          {gain.active && delta > 0 && <ScorePop points={delta} cue={gain.key} />}
        </div>
      </div>
    </header>
  );
}
