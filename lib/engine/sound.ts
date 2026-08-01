'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Sound. E5.4.
 *
 * ---------------------------------------------------------------------------
 * Synthesised, not sampled
 * ---------------------------------------------------------------------------
 * SPEC §16.4 proposed inlining audio as base64. Generating the tones with the
 * Web Audio API is strictly better: it costs zero bytes in a bundle that has
 * to fit on a USB stick, needs no decoding, and works identically from
 * file://. There are no audio files anywhere in this project.
 *
 * ---------------------------------------------------------------------------
 * Muted by default, and that is not timidity
 * ---------------------------------------------------------------------------
 * An expo hall is loud, the booth next door is three metres away, and a game
 * that chimes every fifteen seconds becomes the thing people remember for the
 * wrong reason. Staff turn it on if the stand is quiet enough to carry it.
 *
 * Cues are short, quiet, and never block: sound is a garnish on feedback that
 * is already complete without it (icon, word, colour, explanation).
 */

export type SoundCue =
  | 'correct'
  | 'partial'
  | 'wrong'
  | 'timeout'
  | 'bonus'
  | 'streak'
  | 'start'
  | 'finish';

interface Tone {
  /** Hz, played in sequence. */
  notes: number[];
  /** Seconds per note. */
  step: number;
  type: OscillatorType;
  /** Peak gain, 0–1. Deliberately low — see the note above. */
  gain: number;
}

/**
 * Small intervals, low volume, under 400ms each.
 *
 * Rising for good, falling for bad — the convention is old enough to need no
 * teaching, which matters when a player hears it once and never again.
 */
const TONES: Record<SoundCue, Tone> = {
  //           C5    E5    G5   — a major triad, unambiguous "yes"
  correct: { notes: [523.25, 659.25, 783.99], step: 0.07, type: 'sine', gain: 0.16 },
  //           E5    F#5        — unresolved: partly there
  partial: { notes: [659.25, 739.99], step: 0.08, type: 'sine', gain: 0.14 },
  //           G4    D#4        — a falling minor third
  wrong: { notes: [392.0, 311.13], step: 0.1, type: 'triangle', gain: 0.14 },
  //           A4    F4    D4   — running out
  timeout: { notes: [440.0, 349.23, 293.66], step: 0.09, type: 'triangle', gain: 0.12 },
  //           C6    E6        — brighter than `correct`, sits above it
  bonus: { notes: [1046.5, 1318.5], step: 0.06, type: 'sine', gain: 0.13 },
  //           G5    B5    D6   — the streak climbing
  streak: { notes: [783.99, 987.77, 1174.66], step: 0.05, type: 'sine', gain: 0.12 },
  start: { notes: [523.25, 783.99], step: 0.08, type: 'sine', gain: 0.12 },
  finish: { notes: [523.25, 659.25, 783.99, 1046.5], step: 0.09, type: 'sine', gain: 0.16 },
};

let context: AudioContext | null = null;

/**
 * Browsers refuse to start audio without a user gesture, so the context is
 * created lazily on the first cue — by which point the player has definitely
 * clicked something — and resumed if the browser suspended it.
 */
function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!context) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    // A locked-down kiosk profile can refuse audio entirely. Silence is an
    // acceptable outcome; a thrown exception mid-round is not.
    return null;
  }
}

export function playCue(cue: SoundCue, volume = 1): void {
  const ctx = ensureContext();
  if (!ctx) return;

  const tone = TONES[cue];
  if (!tone) return;

  const start = ctx.currentTime;

  tone.notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = tone.type;
    osc.frequency.setValueAtTime(freq, start + i * tone.step);

    // A short attack and exponential decay — a raw square edge on a booth
    // speaker clicks audibly.
    const at = start + i * tone.step;
    const peak = Math.max(0.0001, tone.gain * Math.min(1, Math.max(0, volume)));
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + tone.step + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + tone.step + 0.16);
  });
}

/** True when this browser can play anything at all. */
export function isSoundSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.AudioContext ??
      (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext,
  );
}

/**
 * Plays a cue when `trigger` changes, and only while enabled.
 *
 * Skips the first render so arriving on a screen never fires a cue for a
 * result that already happened.
 */
export function useSoundCue(
  enabled: boolean,
  cue: SoundCue | null,
  trigger: unknown,
  volume = 1,
): void {
  const seen = useRef<unknown>(undefined);
  const primed = useRef(false);

  useEffect(() => {
    if (!primed.current) {
      primed.current = true;
      seen.current = trigger;
      return;
    }
    if (Object.is(seen.current, trigger)) return;
    seen.current = trigger;
    if (enabled && cue) playCue(cue, volume);
  }, [enabled, cue, trigger, volume]);
}

/** Imperative handle, for cues that aren't tied to a state change. */
export function useSound(enabled: boolean, volume = 1) {
  return useCallback(
    (cue: SoundCue) => {
      if (enabled) playCue(cue, volume);
    },
    [enabled, volume],
  );
}
