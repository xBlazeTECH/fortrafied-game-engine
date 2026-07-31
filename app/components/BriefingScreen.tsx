'use client';

import type { Presentation } from '@/lib/engine/session';
import { DEFAULT_EXPERT_MULTIPLIER } from '@/lib/engine/scoring';
import type { GameDef } from '@/lib/engine/types';

interface Props {
  game: GameDef;
  presentation: Presentation;
  onSetPresentation(p: Presentation): void;
  onStart(): void;
  onBack(): void;
}

/**
 * Pre-game screen. Rules in three bullets or fewer — a booth player reads this
 * standing up, in a loud room, with someone waiting behind them.
 */
export default function BriefingScreen({
  game,
  presentation,
  onSetPresentation,
  onStart,
  onBack,
}: Props) {
  const expertMultiplier = game.scoring.expertMultiplier ?? DEFAULT_EXPERT_MULTIPLIER;

  return (
    <div className="screen screen-center briefing">
      <button className="briefing-back btn btn-ghost" onClick={onBack}>
        ← All games
      </button>

      <span className="briefing-icon" aria-hidden="true">
        {game.icon}
      </span>
      <h1 className="title briefing-title">{game.title}</h1>
      <p className="subtitle briefing-tagline">{game.tagline}</p>

      <ol className="briefing-steps">
        {game.howToPlay.map((step, i) => (
          <li key={i}>
            <span className="briefing-step-num" aria-hidden="true">
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>

      {game.rules.offersExpertMode && (
        <fieldset className="mode-picker">
          <legend className="mode-picker-legend">Choose your difficulty</legend>
          <div className="mode-options">
            <button
              className={`mode-option${presentation === 'side-by-side' ? ' is-on' : ''}`}
              onClick={() => onSetPresentation('side-by-side')}
              aria-pressed={presentation === 'side-by-side'}
            >
              <span className="mode-name">Normal</span>
              <span className="mode-desc">Both configs side by side</span>
            </button>
            <button
              className={`mode-option${presentation === 'sequential' ? ' is-on' : ''}`}
              onClick={() => onSetPresentation('sequential')}
              aria-pressed={presentation === 'sequential'}
            >
              <span className="mode-name">
                Expert <span className="mode-mult">×{expertMultiplier}</span>
              </span>
              <span className="mode-desc">Memorize the baseline, then compare</span>
            </button>
          </div>
        </fieldset>
      )}

      <div className="briefing-meta muted">
        {game.rules.roundCount ?? game.rounds.length} rounds
        {game.timing.perRoundSeconds > 0 && <> · {game.timing.perRoundSeconds}s each</>}
        {game.bonus.enabled && <> · bonus round for extra points</>}
      </div>

      <button className="btn btn-primary btn-lg briefing-start" onClick={onStart} autoFocus>
        Start
      </button>
    </div>
  );
}
