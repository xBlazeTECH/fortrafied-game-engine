'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { navigate } from '@/lib/router';
import { resolveAccent } from '@/lib/engine/contrast';
import {
  availableHint,
  bonusChipIds,
  clockRunning as isClockRunning,
  currentRound,
  initialSession,
  isTimeWarning,
  progress,
  sessionReducer,
  sessionSecondsLeft,
} from '@/lib/engine/session';
import { streakMultiplierFor } from '@/lib/engine/scoring';
import { useGameClock, useTimeout } from '@/lib/engine/timer';
import { recordSession } from '@/lib/engine/analytics';
import { useSound, useSoundCue } from '@/lib/engine/sound';
import { usePulse } from '@/lib/engine/motion';
import { useIdleWatchdog } from '@/lib/engine/useIdleWatchdog';
import { usePacks } from './PackProvider';
import type { GameDef } from '@/lib/engine/types';
import BonusPhase from './BonusPhase';
import BriefingScreen from './BriefingScreen';
import HintPanel from './HintPanel';
import PauseOverlay from './PauseOverlay';
import VerdictFlash, { type Verdict } from './VerdictFlash';
import FeedbackBar from './FeedbackBar';
import GameShell from './GameShell';
import RoundStage from './RoundStage';
import SummaryScreen from './SummaryScreen';
import TopBar from './TopBar';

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

  // One record per session, whichever way it ends. A ref because both the
  // quit handler and the summary effect can reach this point.
  const stateRef = useRef({ recorded: false, recordIfUnrecorded: (_reason: string) => {} });
  stateRef.current.recordIfUnrecorded = (reason: string) => {
    if (stateRef.current.recorded) return;
    if (recordSession(state, game, packVersion, reason)) stateRef.current.recorded = true;
  };

  useEffect(() => {
    if (state.phase === 'summary') {
      stateRef.current.recordIfUnrecorded(state.endReason ?? 'completed');
    }
  }, [state.phase, state.endReason]);

  const round = currentRound(state);
  const { current, total } = progress(state);
  const lastResult = state.results[state.results.length - 1] ?? null;

  // The verdict lands the moment the round resolves — before the explanation
  // and before the bonus phase, so the player gets the one-bit answer without
  // waiting for the reasoning. E3.6.
  const verdict: Verdict | null = !lastResult
    ? null
    : !lastResult.answered
      ? 'timeout'
      : lastResult.correct
        ? 'correct'
        : lastResult.partial > 0
          ? 'partial'
          : 'wrong';
  const showFlash =
    verdict !== null && (state.phase === 'bonus' || state.phase === 'feedback') && !state.paused;

  // Sound is a garnish on feedback that is already complete without it. E5.4.
  const volume = settings.soundVolume / 100;
  const play = useSound(settings.soundEnabled, volume);
  useSoundCue(settings.soundEnabled, verdict, state.results.length, volume);
  // Tied to the multiplier rather than the streak count, so the sound marks
  // the moment the streak starts paying — and does not layer over `correct`
  // on every single answer. Only on the way up: a broken streak drops the
  // multiplier too, and a rising chime for losing it would read as a reward.
  const multiplierStep = usePulse(streakMultiplierFor(game.scoring, state.streak));
  useSoundCue(
    settings.soundEnabled,
    multiplierStep.value > multiplierStep.previous ? 'streak' : null,
    multiplierStep.key,
    volume,
  );
  useSoundCue(
    settings.soundEnabled,
    'finish',
    state.phase === 'summary' ? 'ended' : 'running',
    volume,
  );

  const clockRunning = isClockRunning(state);
  const hint = availableHint(state);

  // The clock keeps ticking while paused so the reducer can accumulate
  // pausedMs — durationMs() subtracts it, so an interruption never corrupts
  // the leaderboard tie-break.
  const clockActive = clockRunning || (state.paused && state.phase !== 'idle');
  useGameClock(clockActive, (deltaMs, now) => dispatch({ type: 'TICK', deltaMs, now }));

  // Record before dispatching: ABANDON resets the reducer, and an abandoned
  // run is one of the few things only a booth can measure. Dropping those
  // would make the data look rosier than reality.
  const quit = useCallback(() => {
    stateRef.current.recordIfUnrecorded('abandoned');
    dispatch({ type: 'ABANDON' });
    navigate({ name: 'hub' });
  }, []);

  // Esc abandons; the configured hotkey pauses. Both are always live during a
  // session, which is the point of a pause key a rep can reach for. E2.7.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest('input, textarea');
      if (typing) return;

      if (e.key === 'Escape' && state.phase !== 'bonus' && state.phase !== 'summary') {
        quit();
        return;
      }
      if (
        settings.pauseEnabled &&
        e.key.toLowerCase() === settings.pauseHotkey &&
        state.phase !== 'summary'
      ) {
        e.preventDefault();
        dispatch({ type: 'TOGGLE_PAUSE' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quit, state.phase, settings.pauseEnabled, settings.pauseHotkey]);

  // Auto-advance out of feedback. revealMs of 0 means "wait for input".
  useTimeout(
    game.feedback.revealMs,
    () => dispatch({ type: 'NEXT_ROUND', now: Date.now() }),
    state.phase === 'feedback' && !state.paused,
  );

  // Booth watchdog: an abandoned session must not hold the machine. Excludes
  // the summary, where someone may genuinely be typing their initials.
  // A paused session is deliberately not idle — a rep has paused on purpose,
  // and timing them out mid-conversation would be worse than useless.
  useIdleWatchdog(
    state.phase !== 'idle' && state.phase !== 'summary' && !state.paused,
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
        <TopBar context={game.title} />
        <BriefingScreen
          game={game}
          presentation={state.presentation}
          onSetPresentation={(presentation) => dispatch({ type: 'SET_PRESENTATION', presentation })}
          onStart={() => {
            play('start');
            dispatch({ type: 'START', now: Date.now() });
          }}
          onBack={quit}
        />
      </div>
    );
  }

  if (state.phase === 'summary') {
    return (
      <div className="app-root game-root" style={style}>
        <TopBar context={game.title} meta="Session Report" />
        <SummaryScreen game={game} state={state} packVersion={packVersion} />
      </div>
    );
  }

  return (
    <div className="app-root game-root" style={style}>
      {/* The round counter lives here and only here. It used to appear in the
          TopBar and again in the HUD forty pixels below it. */}
      <TopBar
        context={game.title}
        meta={
          sessionSecondsLeft(state) !== null
            ? `Round ${current}`
            : `Round ${current} of ${total}`
        }
      />
      <GameShell
        game={game}
        score={state.score}
        streak={state.streak}
        streakMultiplier={streakMultiplierFor(game.scoring, state.streak)}
        msRemaining={state.msRemaining}
        msLimit={state.msLimit}
        warning={isTimeWarning(state, game)}
        clockRunning={clockRunning}
        sessionSecondsLeft={sessionSecondsLeft(state)}
        lives={state.lives}
        livesAllowed={game.rules.livesAllowed ?? null}
        paused={state.paused}
        onQuit={quit}
      />

      {state.paused && (
        <PauseOverlay
          hotkey={settings.pauseHotkey}
          onResume={() => dispatch({ type: 'TOGGLE_PAUSE' })}
          onQuit={quit}
        />
      )}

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

            {showFlash && verdict && (
              <VerdictFlash verdict={verdict} cue={state.results.length} />
            )}

            {hint && state.phase === 'playing' && (
              <HintPanel
                hint={hint}
                used={state.hintUsed}
                visible={state.hintVisible}
                penalty={game.scoring.penalty.hint}
                disabled={state.paused}
                onReveal={() => dispatch({ type: 'USE_HINT' })}
              />
            )}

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
                onSubmit={() => {
                  if (state.bonusSelection.length > 0) play('bonus');
                  dispatch({ type: 'SUBMIT_BONUS' });
                }}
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
