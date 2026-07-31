'use client';

import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { navigate } from '@/lib/router';
import { resolveAccent } from '@/lib/engine/contrast';
import {
  bonusChipIds,
  currentRound,
  initialSession,
  isTimeWarning,
  progress,
  sessionReducer,
} from '@/lib/engine/session';
import { streakMultiplierFor } from '@/lib/engine/scoring';
import { useGameClock, useTimeout } from '@/lib/engine/timer';
import { useIdleWatchdog } from '@/lib/engine/useIdleWatchdog';
import { usePacks } from './PackProvider';
import type { GameDef } from '@/lib/engine/types';
import BonusPhase from './BonusPhase';
import BriefingScreen from './BriefingScreen';
import FeedbackBar from './FeedbackBar';
import GameShell from './GameShell';
import RoundStage from './RoundStage';
import SummaryScreen from './SummaryScreen';

interface Props {
  game: GameDef;
  packVersion: string;
}



/**
 * Owns one play session: reducer + clock + screen routing by phase.
 *
 * All game logic lives in the reducer; this component only translates player
 * input into actions and phase into JSX.
 */
export default function GameScreen({ game, packVersion }: Props) {
  const [state, dispatch] = useReducer(sessionReducer, initialSession);
  const { settings } = usePacks();

  // Seeding from Date.now() here, not inside the reducer, keeps the reducer
  // pure — a test can replay an exact round order.
  useEffect(() => {
    dispatch({ type: 'SELECT_GAME', game, seed: Date.now() >>> 0 });
  }, [game]);

  const theme = useMemo(() => resolveAccent(game.accent), [game.accent]);

  const round = currentRound(state);
  const { current, total } = progress(state);
  const lastResult = state.results[state.results.length - 1] ?? null;

  const clockRunning =
    state.phase === 'countdown' ||
    (state.phase === 'playing' && state.baselineRevealed && state.msLimit > 0) ||
    (state.phase === 'bonus' && state.msLimit > 0);

  useGameClock(clockRunning, (deltaMs, now) => dispatch({ type: 'TICK', deltaMs, now }));

  const quit = useCallback(() => {
    dispatch({ type: 'ABANDON' });
    navigate({ name: 'hub' });
  }, []);

  // Esc abandons from anywhere in the session. SPEC §12.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && state.phase !== 'bonus' && state.phase !== 'summary') quit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quit, state.phase]);

  // Auto-advance out of feedback. revealMs of 0 means "wait for input".
  useTimeout(
    game.feedback.revealMs,
    () => dispatch({ type: 'NEXT_ROUND', now: Date.now() }),
    state.phase === 'feedback',
  );

  // Booth watchdog: an abandoned session must not hold the machine. Excludes
  // the summary, where someone may genuinely be typing their initials.
  useIdleWatchdog(
    state.phase !== 'idle' && state.phase !== 'summary',
    settings.idleAbandonSeconds * 1000,
    quit,
  );

  const style = {
    '--game-accent': theme.accent,
    '--game-fg': theme.foreground,
  } as React.CSSProperties;

  if (state.phase === 'idle' || !state.game) {
    return <div className="screen screen-center" style={style} />;
  }

  if (state.phase === 'briefing') {
    return (
      <div className="app-root game-root" style={style}>
        <BriefingScreen
          game={game}
          presentation={state.presentation}
          onSetPresentation={(presentation) => dispatch({ type: 'SET_PRESENTATION', presentation })}
          onStart={() => dispatch({ type: 'START', now: Date.now() })}
          onBack={quit}
        />
      </div>
    );
  }

  if (state.phase === 'summary') {
    return (
      <div className="app-root game-root" style={style}>
        <SummaryScreen game={game} state={state} packVersion={packVersion} />
      </div>
    );
  }

  return (
    <div className="app-root game-root" style={style}>
      <GameShell
        game={game}
        score={state.score}
        streak={state.streak}
        streakMultiplier={streakMultiplierFor(game.scoring, state.streak)}
        msRemaining={state.msRemaining}
        msLimit={state.msLimit}
        warning={isTimeWarning(state, game)}
        clockRunning={clockRunning}
        current={current}
        total={total}
        onQuit={quit}
      />

      {state.phase === 'countdown' ? (
        <div className="screen screen-center countdown">
          <div className="countdown-number" key={Math.ceil(state.countdownRemaining / 1000)}>
            {Math.ceil(state.countdownRemaining / 1000)}
          </div>
          <p className="subtitle">{game.title}</p>
        </div>
      ) : (
        round && (
          <main className="screen game-screen">
            <RoundStage
              round={round}
              game={game}
              phase={state.phase}
              submitted={state.lastResponse}
              disabled={state.phase !== 'playing'}
              presentation={state.presentation}
              baselineRevealed={state.baselineRevealed}
              bonusSelection={state.bonusSelection}
              onSubmit={(response) => dispatch({ type: 'ANSWER', response })}
              onRevealBaseline={() => dispatch({ type: 'REVEAL_BASELINE' })}
              onToggleBonusLine={(id) => dispatch({ type: 'TOGGLE_BONUS_CHIP', id })}
            />

            {state.phase === 'bonus' && (
              <BonusPhase
                game={game}
                round={round}
                optionIds={bonusChipIds(state)}
                selected={state.bonusSelection}
                msRemaining={state.msRemaining}
                msLimit={state.msLimit}
                instruction={round.prompt.bonusInstruction}
                onToggle={(id) => dispatch({ type: 'TOGGLE_BONUS_CHIP', id })}
                onSubmit={() => dispatch({ type: 'SUBMIT_BONUS' })}
                onSkip={() => dispatch({ type: 'SKIP_BONUS' })}
              />
            )}

            {state.phase === 'feedback' && lastResult && (
              <FeedbackBar
                game={game}
                round={round}
                result={lastResult}
                isLast={state.index + 1 >= state.rounds.length}
                onNext={() => dispatch({ type: 'NEXT_ROUND', now: Date.now() })}
              />
            )}
          </main>
        )
      )}
    </div>
  );
}
