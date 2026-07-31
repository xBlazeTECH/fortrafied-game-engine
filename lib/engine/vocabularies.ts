/**
 * Shared vocabulary resolution. E1.9.
 *
 * A pack can name shared vocabularies instead of restating them:
 *
 *   "vocabulary": {
 *     "imports": ["data-types", "classifications"],
 *     "indicators": [ ...game-specific terms... ]
 *   }
 *
 * Imports are merged in order, then the pack's own inline lists are applied
 * last. A pack always wins over an import for the same set, so a game can
 * take the shared list and still override one term without forking the file.
 *
 * Resolution happens before validation, so the validator only ever sees a
 * fully-populated vocabulary and every existing rule applies unchanged.
 */

import { BUNDLED_VOCABULARIES } from '@/content/vocabularies';
import type { ClassificationLevel, Vocabulary, VocabItem } from './types';

export interface SharedVocabulary {
  id: string;
  version?: string;
  description?: string;
  /** Keyed by the Vocabulary field it populates: indicators, dataTypes, … */
  sets: Record<string, Array<VocabItem | ClassificationLevel>>;
}

const KNOWN_SETS = ['indicators', 'dataTypes', 'severities', 'classifications'] as const;

let registry: Map<string, SharedVocabulary> | null = null;

function load(): Map<string, SharedVocabulary> {
  if (registry) return registry;
  registry = new Map();
  for (const raw of BUNDLED_VOCABULARIES) {
    const v = raw as Partial<SharedVocabulary>;
    if (typeof v?.id === 'string' && v.sets && typeof v.sets === 'object') {
      registry.set(v.id, v as SharedVocabulary);
    }
  }
  return registry;
}

export function availableVocabularies(): SharedVocabulary[] {
  return [...load().values()];
}

export interface ResolveResult {
  vocabulary: Vocabulary;
  /** Import ids that could not be found. Reported as validation errors. */
  missing: string[];
  /** Import ids that resolved, for admin diagnostics. */
  resolved: string[];
}

/**
 * Expands `vocabulary.imports` into real term lists.
 *
 * Safe to call on a vocabulary with no imports — it returns the input shape
 * unchanged, so this can sit unconditionally in the load path.
 */
export function resolveVocabulary(vocabulary: unknown): ResolveResult {
  const source = (vocabulary ?? {}) as Vocabulary & { imports?: unknown };
  const imports = Array.isArray(source.imports) ? source.imports : [];

  if (imports.length === 0) {
    return { vocabulary: stripImports(source), missing: [], resolved: [] };
  }

  const shared = load();
  const merged: Record<string, Array<VocabItem | ClassificationLevel>> = {};
  const missing: string[] = [];
  const resolved: string[] = [];

  for (const id of imports) {
    if (typeof id !== 'string') continue;
    const found = shared.get(id);
    if (!found) {
      missing.push(id);
      continue;
    }
    resolved.push(id);
    for (const [setName, terms] of Object.entries(found.sets)) {
      if (!KNOWN_SETS.includes(setName as (typeof KNOWN_SETS)[number])) continue;
      // Later imports override earlier ones term-by-term, not wholesale.
      merged[setName] = mergeTerms(merged[setName] ?? [], terms);
    }
  }

  // The pack's own lists are applied last so a game can override a shared term.
  const out: Record<string, unknown> = { ...merged };
  for (const setName of KNOWN_SETS) {
    const own = (source as Record<string, unknown>)[setName];
    if (Array.isArray(own)) {
      out[setName] = mergeTerms(
        (merged[setName] ?? []) as Array<VocabItem | ClassificationLevel>,
        own as Array<VocabItem | ClassificationLevel>,
      );
    }
  }

  return { vocabulary: out as Vocabulary, missing, resolved };
}

/** Union by id, with `overrides` winning. Order follows base, then new terms. */
function mergeTerms<T extends VocabItem>(base: T[], overrides: T[]): T[] {
  const byId = new Map<string, T>();
  for (const t of base) if (t && typeof t.id === 'string') byId.set(t.id, t);
  for (const t of overrides) if (t && typeof t.id === 'string') byId.set(t.id, t);
  return [...byId.values()];
}

function stripImports(v: Vocabulary & { imports?: unknown }): Vocabulary {
  const { imports, ...rest } = v;
  void imports;
  return rest as Vocabulary;
}
