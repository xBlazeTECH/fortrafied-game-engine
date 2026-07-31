'use client';

import { useEffect, useRef } from 'react';

/**
 * requestAnimationFrame game clock.
 *
 * Deltas come from timestamps rather than a fixed per-frame assumption,
 * because rAF stops firing when the tab is hidden. A booth machine whose
 * screen sleeps mid-round would otherwise come back with the clock frozen —
 * or, with a naive setInterval, fire a burst of catch-up ticks and instantly
 * time the player out. `maxDeltaMs` clamps the gap so a resume costs at most
 * one frame of game time.
 */
export function useGameClock(
  running: boolean,
  onTick: (deltaMs: number, now: number) => void,
  maxDeltaMs = 250,
): void {
  const callback = useRef(onTick);
  callback.current = onTick;

  useEffect(() => {
    if (!running) return;

    let frame = 0;
    let last = performance.now();

    const step = (now: number) => {
      const delta = Math.min(now - last, maxDeltaMs);
      last = now;
      if (delta > 0) callback.current(delta, Date.now());
      frame = requestAnimationFrame(step);
    };

    frame = requestAnimationFrame(step);

    // Reset the baseline on resume so the hidden interval isn't charged
    // to the player.
    const onVisibility = () => {
      if (!document.hidden) last = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running, maxDeltaMs]);
}

/**
 * Fires once after `delayMs`, restarting whenever the deps change.
 * Used for the feedback auto-advance and the leaderboard auto-return.
 * A delay of 0 disables it, which is how a pack requires manual advance.
 */
export function useTimeout(delayMs: number, onFire: () => void, enabled = true): void {
  const callback = useRef(onFire);
  callback.current = onFire;

  useEffect(() => {
    if (!enabled || delayMs <= 0) return;
    const id = window.setTimeout(() => callback.current(), delayMs);
    return () => window.clearTimeout(id);
  }, [delayMs, enabled]);
}
