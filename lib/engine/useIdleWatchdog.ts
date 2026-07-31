'use client';

import { useEffect, useRef } from 'react';

/**
 * Booth watchdog. MVP.md M8.4.
 *
 * An attendee who walks away mid-run leaves the machine sitting on whatever
 * screen they abandoned — and with `feedback.revealMs: 0` (wait for input),
 * that screen never advances on its own. The next person walks up to someone
 * else's half-finished game.
 *
 * Any real input resets the clock, so this only fires on genuine abandonment.
 */
export function useIdleWatchdog(enabled: boolean, timeoutMs: number, onIdle: () => void): void {
  const callback = useRef(onIdle);
  callback.current = onIdle;

  useEffect(() => {
    if (!enabled || timeoutMs <= 0) return;

    let timer = 0;
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => callback.current(), timeoutMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'wheel',
      'touchstart',
    ];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();

    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [enabled, timeoutMs]);
}
