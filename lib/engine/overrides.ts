/**
 * Locally edited content packs.
 *
 * The app has no backend, so the admin editor cannot write back to the repo.
 * Edits are stored in this browser and layered over the shipped packs at load
 * time, which means:
 *
 *   - A booth machine can be tuned on the spot and the change survives a
 *     refresh.
 *   - Nothing a visitor edits on the public site affects anyone else — the
 *     override never leaves their browser.
 *   - The machine can now silently diverge from the committed content, which
 *     SPEC §10 originally forbade. That risk is handled by making divergence
 *     *visible* (the modified banner) and *reversible* (revert to committed),
 *     and by offering Download so a good edit can be committed for real.
 */

import { validatePack } from './schema';
import { KEYS, readJson, writeJson, remove } from './storage';
import type { ContentPack } from './types';

const KEY = KEYS.overrides;

export interface OverrideRecord {
  pack: ContentPack;
  /** ISO timestamp of the edit, shown in the admin diagnostics. */
  updatedAt: string;
  /** Version of the shipped pack this edit was based on, so the banner can
   *  point out when a deploy has moved on underneath a local edit. */
  basedOnVersion: string;
}

export type OverrideMap = Record<string, OverrideRecord>;

export function readOverrides(): OverrideMap {
  const raw = readJson<unknown>(KEY, {});
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};

  // Re-validate on read. A pack edited by an older build, or hand-mangled in
  // devtools, must not be able to break the hub.
  const out: OverrideMap = {};
  for (const [id, record] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof record !== 'object' || record === null) continue;
    const r = record as Partial<OverrideRecord>;
    const result = validatePack(r.pack);
    if (!result.pack) {
      console.warn(`[fge] discarding invalid content override for '${id}'`, result.errors);
      continue;
    }
    out[id] = {
      pack: result.pack,
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
      basedOnVersion: typeof r.basedOnVersion === 'string' ? r.basedOnVersion : '0.0.0',
    };
  }
  return out;
}

/** Rejects an invalid pack rather than persisting something that would vanish
 *  from the hub on the next load. */
export function saveOverride(
  pack: ContentPack,
  basedOnVersion: string,
): { ok: boolean; errors: string[]; warnings: string[] } {
  const result = validatePack(pack);
  if (!result.pack) return { ok: false, errors: result.errors, warnings: result.warnings };

  const all = readOverrides();
  all[pack.pack.id] = {
    pack: result.pack,
    updatedAt: new Date().toISOString(),
    basedOnVersion,
  };

  const written = writeJson(KEY, all);
  return {
    ok: written,
    errors: written ? [] : ['Could not write to local storage on this machine.'],
    warnings: result.warnings,
  };
}

export function removeOverride(packId: string): void {
  const all = readOverrides();
  delete all[packId];
  if (Object.keys(all).length === 0) remove(KEY);
  else writeJson(KEY, all);
}

export function clearOverrides(): void {
  remove(KEY);
}

export function overriddenIds(): string[] {
  return Object.keys(readOverrides());
}
