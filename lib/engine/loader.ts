/**
 * Content pack loading. SPEC.md §9.
 *
 * Three sources, in ascending precedence:
 *
 *   1. BUNDLED   content/index.ts, imported at build time. Always present.
 *                This is what makes the file:// booth build work.
 *   2. RUNTIME   fetched from content/manifest.json. Best effort — on file://
 *                the fetch is blocked, which is expected and silent.
 *   3. SIDELOAD  pasted or uploaded via #/studio. Never persisted.
 *
 * Failure of any single pack never blanks the app: it is skipped, recorded in
 * diagnostics, and the remaining games still play.
 */

import { BUNDLED_PACKS } from '@/content';
import { readOverrides } from './overrides';
import { validatePack } from './schema';
import type { ContentPack } from './types';

export type PackSource = 'bundled' | 'runtime' | 'override' | 'sideload';

export interface LoadedPack {
  pack: ContentPack;
  source: PackSource;
  warnings: string[];
  /** Set on locally edited packs — drives the modified banner and the
   *  "your edit is based on an older deploy" warning in diagnostics. */
  editedAt?: string;
  shippedVersion?: string;
  basedOnVersion?: string;
}

export interface PackProblem {
  origin: string;
  errors: string[];
  warnings: string[];
}

export interface LoadResult {
  packs: LoadedPack[];
  problems: PackProblem[];
  /** False when the runtime fetch was unavailable — i.e. the file:// path. */
  runtimeAvailable: boolean;
}

interface Manifest {
  schemaVersion?: number;
  packs?: unknown;
}

/**
 * Where runtime packs live.
 *
 * On the offline build this is relative ('content/…'), resolved against the
 * index.html the booth laptop opened. On Pages it is prefixed with the
 * project basePath, because relative resolution against a subpath URL served
 * WITHOUT a trailing slash would climb to the domain root and 404.
 */
const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
const CONTENT_ROOT = BASE_PATH ? `${BASE_PATH}/content` : 'content';
const MANIFEST_PATH = `${CONTENT_ROOT}/manifest.json`;

/* ===== Public API ======================================================== */

export async function loadPacks(): Promise<LoadResult> {
  const problems: PackProblem[] = [];
  const byId = new Map<string, LoadedPack>();

  for (const [i, raw] of BUNDLED_PACKS.entries()) {
    ingest(raw, `bundled[${i}]`, 'bundled', byId, problems);
  }

  const runtime = await fetchRuntimePacks(problems);
  for (const { raw, origin } of runtime.entries) {
    ingest(raw, origin, 'runtime', byId, problems);
  }

  // Locally edited packs win outright, regardless of version. Someone editing
  // on this machine means it deliberately, and a version comparison would
  // silently discard their work the next time the shipped pack bumped.
  const shipped = new Map([...byId].map(([id, p]) => [id, p.pack.pack.version]));
  for (const [id, record] of Object.entries(readOverrides())) {
    byId.set(id, {
      pack: record.pack,
      source: 'override',
      warnings: [],
      editedAt: record.updatedAt,
      shippedVersion: shipped.get(id),
      basedOnVersion: record.basedOnVersion,
    });
  }

  return {
    packs: [...byId.values()],
    problems,
    runtimeAvailable: runtime.available,
  };
}

/** Validates a sideloaded pack and merges it at highest precedence. */
export function ingestSideload(
  raw: unknown,
  existing: LoadedPack[],
): { packs: LoadedPack[]; errors: string[]; warnings: string[] } {
  const result = validatePack(raw);
  if (!result.pack) {
    return { packs: existing, errors: result.errors, warnings: result.warnings };
  }

  const next = existing.filter((p) => p.pack.pack.id !== result.pack!.pack.id);
  next.push({ pack: result.pack, source: 'sideload', warnings: result.warnings });
  return { packs: next, errors: [], warnings: result.warnings };
}

/* ===== Internals ========================================================= */

function ingest(
  raw: unknown,
  origin: string,
  source: PackSource,
  byId: Map<string, LoadedPack>,
  problems: PackProblem[],
): void {
  const result = validatePack(raw);

  if (!result.pack) {
    problems.push({ origin, errors: result.errors, warnings: result.warnings });
    return;
  }
  if (result.warnings.length > 0) {
    problems.push({ origin, errors: [], warnings: result.warnings });
  }

  const id = result.pack.pack.id;
  const incoming: LoadedPack = { pack: result.pack, source, warnings: result.warnings };
  const current = byId.get(id);

  if (!current || wins(incoming, current)) {
    byId.set(id, incoming);
  }
}

/** Runtime beats bundled at equal version; otherwise higher semver wins. */
function wins(incoming: LoadedPack, current: LoadedPack): boolean {
  const cmp = compareVersions(incoming.pack.pack.version, current.pack.pack.version);
  if (cmp !== 0) return cmp > 0;
  return precedence(incoming.source) >= precedence(current.source);
}

function precedence(source: PackSource): number {
  switch (source) {
    case 'sideload':
      return 3;
    case 'override':
      return 2;
    case 'runtime':
      return 1;
    default:
      return 0;
  }
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

async function fetchRuntimePacks(
  problems: PackProblem[],
): Promise<{ entries: Array<{ raw: unknown; origin: string }>; available: boolean }> {
  if (typeof fetch !== 'function' || typeof window === 'undefined') {
    return { entries: [], available: false };
  }

  let files: string[];
  try {
    const res = await fetch(MANIFEST_PATH, { cache: 'no-cache' });
    if (!res.ok) return { entries: [], available: false };
    const manifest = (await res.json()) as Manifest;
    if (!Array.isArray(manifest.packs)) {
      problems.push({
        origin: MANIFEST_PATH,
        errors: ['manifest.packs: expected an array of pack filenames'],
        warnings: [],
      });
      return { entries: [], available: true };
    }
    files = manifest.packs.filter((f): f is string => typeof f === 'string');
  } catch {
    // Expected on file://, where fetch is blocked by the origin policy.
    // Not an error condition — the bundled set is the whole point.
    return { entries: [], available: false };
  }

  const entries: Array<{ raw: unknown; origin: string }> = [];

  await Promise.all(
    files.map(async (file) => {
      const origin = `${CONTENT_ROOT}/${file}`;
      try {
        const res = await fetch(origin, { cache: 'no-cache' });
        if (!res.ok) {
          problems.push({ origin, errors: [`HTTP ${res.status}`], warnings: [] });
          return;
        }
        entries.push({ raw: await res.json(), origin });
      } catch (e) {
        problems.push({
          origin,
          errors: [e instanceof Error ? e.message : 'failed to fetch'],
          warnings: [],
        });
      }
    }),
  );

  return { entries, available: true };
}
