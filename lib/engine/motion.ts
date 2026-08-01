'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Motion primitives. E3.6 / E5.3.
 *
 * Every animation in the app routes through here so `prefers-reduced-motion`
 * is honoured in one place rather than remembered at each call site. When it
 * is set, animations do not play slower — they do not play at all, and the
 * final value appears immediately. A booth visitor who set that preference
 * wants the information, not a gentler version of the effect.
 */
export function usePrefersReducedMotion(): boolean {
  // Assume "reduce" until the client says otherwise: the static export has no
  // matchMedia, and defaulting to motion would flash an animation on the very
  // first paint for someone who asked for none.
  const [reduced, setReduced] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return reduced;
}

/**
 * Eases a number toward its target instead of snapping.
 *
 * Used for the score, which is the thing a booth crowd watches. A score that
 * jumps gives no sense of *how much* was won; one that rolls does.
 *
 * Returns the target immediately when motion is reduced, or when the jump is
 * small enough that animating it would just look like lag.
 */
export function useCountUp(target: number, durationMs = 600): number {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  const frameRef = useRef(0);

  useEffect(() => {
    const from = fromRef.current;
    const delta = target - from;

    if (reduced || delta === 0 || Math.abs(delta) < 2) {
      fromRef.current = target;
      setValue(target);
      return;
    }

    const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / durationMs);
      // easeOutCubic: fast to start, settles gently on the final number.
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + delta * eased));
      if (t < 1) frameRef.current = requestAnimationFrame(step);
      else fromRef.current = target;
    };

    frameRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameRef.current);
  }, [target, durationMs, reduced]);

  return value;
}

export interface Pulse<T> {
  /** Increments on every change, so a CSS animation can be restarted by key. */
  key: number;
  /** True for `holdMs` after a change. */
  active: boolean;
  value: T;
  /** The value immediately before this change — the delta, for a number. */
  previous: T;
}

/**
 * Turns a value into a short-lived "event" that components can animate on.
 *
 * `previous` is carried deliberately: the first version left callers to work
 * out the delta themselves, and the HUD did it by subtracting the *animating*
 * score, which shrank to zero as the roll-up completed. The pulse knows the
 * real previous value; nothing else does.
 */
export function usePulse<T>(value: T, holdMs = 900): Pulse<T> {
  const [state, setState] = useState<Pulse<T>>({
    key: 0,
    active: false,
    value,
    previous: value,
  });
  const latest = useRef(value);

  useEffect(() => {
    if (Object.is(latest.current, value)) return;
    const previous = latest.current;
    latest.current = value;
    setState((s) => ({ key: s.key + 1, active: true, value, previous }));
    const id = window.setTimeout(() => setState((s) => ({ ...s, active: false })), holdMs);
    return () => window.clearTimeout(id);
  }, [value, holdMs]);

  return state;
}
