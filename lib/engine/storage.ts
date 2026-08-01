/**
 * localStorage access. SPEC.md §11.2.
 *
 * Every key is namespaced `fge_*` so a booth machine that also runs other
 * Fortrafied tools can be cleared selectively.
 *
 * Two rules, both learned from the failure mode that matters: a booth machine
 * must never show a white screen.
 *   1. Every access is guarded — this code runs during static export too.
 *   2. Corrupt or unparseable data is discarded and reinitialised, never
 *      thrown. A garbled leaderboard costs some scores; a thrown exception
 *      costs the whole demo.
 */

export const KEYS = {
  leaderboard: 'fge_leaderboard',
  leads: 'fge_leads',
  settings: 'fge_settings',
  overrides: 'fge_content_overrides',
  analytics: 'fge_analytics',
} as const;

export type StorageKey = (typeof KEYS)[keyof typeof KEYS];

function available(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    // Safari in private mode exposes localStorage but throws on write.
    const probe = '__fge_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readJson<T>(key: StorageKey, fallback: T): T {
  const store = available();
  if (!store) return fallback;

  const raw = store.getItem(key);
  if (raw === null) return fallback;

  try {
    const parsed = JSON.parse(raw);
    return parsed === null || parsed === undefined ? fallback : (parsed as T);
  } catch {
    // Discard rather than surface. Nothing here is worth a broken booth.
    console.warn(`[fge] discarding corrupt data at ${key}`);
    store.removeItem(key);
    return fallback;
  }
}

export function writeJson(key: StorageKey, value: unknown): boolean {
  const store = available();
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Quota exceeded, or a locked-down kiosk profile. The session still plays;
    // it just won't persist.
    console.warn(`[fge] could not write ${key}`);
    return false;
  }
}

export function remove(key: StorageKey): void {
  available()?.removeItem(key);
}

/** Staff "Purge all data". Clears every fge_* key, including any we no
 *  longer write — leftovers from an older build must not survive a purge. */
export function purgeAll(): void {
  const store = available();
  if (!store) return;

  const doomed: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith('fge_')) doomed.push(key);
  }
  doomed.forEach((key) => store.removeItem(key));
}

export function isPersistenceAvailable(): boolean {
  return available() !== null;
}
