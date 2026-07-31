/**
 * Machine-level settings, editable from the admin page.
 *
 * These are booth *behaviour* knobs, distinct from content: how long before an
 * abandoned session resets, how long the leaderboard lingers, which games this
 * machine shows. They live in localStorage so one laptop can be configured
 * differently from another at the same event.
 *
 * Content-shaped settings (round counts, timers, scoring) belong to the pack
 * and are edited on the Content tab instead.
 */

import { KEYS, readJson, writeJson, remove } from './storage';

export interface AppSettings {
  /** Seconds of no input before an in-progress session abandons to the hub. */
  idleAbandonSeconds: number;
  /** Seconds the leaderboard shows before returning to the hub. */
  leaderboardReturnSeconds: number;
  /** Game ids hidden on this machine. Empty means show everything loaded. */
  hiddenGameIds: string[];
  /** Suppress the right-click menu and offer the fullscreen toggle. */
  kioskMode: boolean;
  /** Show the optional email capture field on the summary screen. */
  leadCaptureEnabled: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  idleAbandonSeconds: 90,
  leaderboardReturnSeconds: 20,
  hiddenGameIds: [],
  kioskMode: true,
  leadCaptureEnabled: true,
};

/** Bounds that keep a mistyped value from bricking the booth — a 2-second
 *  idle timeout would abandon a session mid-read. */
const LIMITS = {
  idleAbandonSeconds: { min: 15, max: 600 },
  leaderboardReturnSeconds: { min: 5, max: 300 },
};

export function readSettings(): AppSettings {
  const raw = readJson<Partial<AppSettings>>(KEYS.settings, {});
  return normalizeSettings(raw);
}

export function writeSettings(next: Partial<AppSettings>): AppSettings {
  const merged = normalizeSettings({ ...readSettings(), ...next });
  writeJson(KEYS.settings, merged);
  return merged;
}

export function resetSettings(): AppSettings {
  remove(KEYS.settings);
  return { ...DEFAULT_SETTINGS };
}

export function isDefaultSettings(s: AppSettings): boolean {
  return (
    s.idleAbandonSeconds === DEFAULT_SETTINGS.idleAbandonSeconds &&
    s.leaderboardReturnSeconds === DEFAULT_SETTINGS.leaderboardReturnSeconds &&
    s.hiddenGameIds.length === 0 &&
    s.kioskMode === DEFAULT_SETTINGS.kioskMode &&
    s.leadCaptureEnabled === DEFAULT_SETTINGS.leadCaptureEnabled
  );
}

export function normalizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  const r = raw ?? {};
  return {
    idleAbandonSeconds: clampNumber(
      r.idleAbandonSeconds,
      DEFAULT_SETTINGS.idleAbandonSeconds,
      LIMITS.idleAbandonSeconds,
    ),
    leaderboardReturnSeconds: clampNumber(
      r.leaderboardReturnSeconds,
      DEFAULT_SETTINGS.leaderboardReturnSeconds,
      LIMITS.leaderboardReturnSeconds,
    ),
    hiddenGameIds: Array.isArray(r.hiddenGameIds)
      ? r.hiddenGameIds.filter((id): id is string => typeof id === 'string')
      : [],
    kioskMode: typeof r.kioskMode === 'boolean' ? r.kioskMode : DEFAULT_SETTINGS.kioskMode,
    leadCaptureEnabled:
      typeof r.leadCaptureEnabled === 'boolean'
        ? r.leadCaptureEnabled
        : DEFAULT_SETTINGS.leadCaptureEnabled,
  };
}

function clampNumber(
  value: unknown,
  fallback: number,
  { min, max }: { min: number; max: number },
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}
