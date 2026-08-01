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
  /**
   * Allow pausing mid-round. E2.7.
   *
   * A machine setting rather than a pack setting: whether a rep can interrupt
   * a player depends on how the booth is staffed, not on which game is being
   * played. Off by default — an unattended kiosk should not offer a way to
   * freeze itself.
   */
  pauseEnabled: boolean;
  /** Single character that toggles pause while a session is running. */
  pauseHotkey: string;
  /**
   * Feedback sounds. E5.4.
   *
   * Off by default. An expo hall is loud, the next stand is three metres
   * away, and a game that chimes every fifteen seconds becomes memorable for
   * the wrong reason. Staff turn it on if the stand is quiet enough.
   */
  soundEnabled: boolean;
  /** 0–100. */
  soundVolume: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  idleAbandonSeconds: 90,
  leaderboardReturnSeconds: 20,
  hiddenGameIds: [],
  kioskMode: true,
  leadCaptureEnabled: true,
  pauseEnabled: false,
  pauseHotkey: 'p',
  soundEnabled: false,
  soundVolume: 50,
};

/** Bounds that keep a mistyped value from bricking the booth — a 2-second
 *  idle timeout would abandon a session mid-read. */
const LIMITS = {
  idleAbandonSeconds: { min: 15, max: 600 },
  leaderboardReturnSeconds: { min: 5, max: 300 },
  soundVolume: { min: 0, max: 100 },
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
    s.leadCaptureEnabled === DEFAULT_SETTINGS.leadCaptureEnabled &&
    s.pauseEnabled === DEFAULT_SETTINGS.pauseEnabled &&
    s.pauseHotkey === DEFAULT_SETTINGS.pauseHotkey &&
    s.soundEnabled === DEFAULT_SETTINGS.soundEnabled &&
    s.soundVolume === DEFAULT_SETTINGS.soundVolume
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
    pauseEnabled:
      typeof r.pauseEnabled === 'boolean' ? r.pauseEnabled : DEFAULT_SETTINGS.pauseEnabled,
    pauseHotkey: normalizeHotkey(r.pauseHotkey),
    soundEnabled:
      typeof r.soundEnabled === 'boolean' ? r.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    soundVolume: clampNumber(r.soundVolume, DEFAULT_SETTINGS.soundVolume, LIMITS.soundVolume),
  };
}

/**
 * A single printable character. Modifier combinations are deliberately not
 * supported: the hotkey has to be explainable on a one-line booth card, and
 * anything a rep has to remember as a chord will not get used.
 */
export function normalizeHotkey(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_SETTINGS.pauseHotkey;
  const c = raw.trim().toLowerCase();
  return /^[a-z0-9]$/.test(c) ? c : DEFAULT_SETTINGS.pauseHotkey;
}

function clampNumber(
  value: unknown,
  fallback: number,
  { min, max }: { min: number; max: number },
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}
