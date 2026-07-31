/**
 * Schema migrations. E1.6.
 *
 * A pack declares the schema it was authored against. This module upgrades an
 * older pack to the current schema *before* validation, so a booth laptop
 * holding a pack from an earlier deploy — or a locally edited override saved
 * months ago — keeps working instead of silently disappearing from the hub.
 *
 * ---------------------------------------------------------------------------
 * Why the project is still on schemaVersion 1
 * ---------------------------------------------------------------------------
 * Every field added since the first release is optional and additive:
 * `bonus.showTermDescriptions`, `bonus.kind: 'diff-lines'`,
 * `rules.offersExpertMode`, `scoring.overCreditFactor`, `expertMultiplier`,
 * `round.weight`, `vocabulary.imports`. A v1 pack authored on day one still
 * validates and still plays.
 *
 * Inventing a breaking change purely to justify a version bump would make
 * every existing pack need a migration for no benefit. The machinery is here
 * and tested; version 2 happens when a change genuinely cannot be expressed
 * additively.
 *
 * ---------------------------------------------------------------------------
 * Adding version 2
 * ---------------------------------------------------------------------------
 *   1. Bump CURRENT_SCHEMA_VERSION to 2.
 *   2. Add `{ from: 1, to: 2, describe, apply }` to MIGRATIONS.
 *   3. `apply` receives a deep clone — mutate it freely and return it.
 *   4. Add a fixture in migrations.test.ts asserting a real v1 pack survives.
 *
 * Never edit an existing migration once it has shipped: a booth machine may
 * hold a pack that already went through it.
 */

export const CURRENT_SCHEMA_VERSION = 1;

export interface Migration {
  from: number;
  to: number;
  /** Shown in admin diagnostics when a pack is upgraded on load. */
  describe: string;
  apply(pack: Record<string, unknown>): Record<string, unknown>;
}

/** Ordered by `from`. Applied in sequence until the pack reaches current. */
export const MIGRATIONS: Migration[] = [
  // No migrations yet — see the note above. Example of the shape:
  //
  // {
  //   from: 1,
  //   to: 2,
  //   describe: 'vocabulary lists become a generic map keyed by set name',
  //   apply: (pack) => { ...; return pack; },
  // },
];

export interface MigrationResult {
  pack: unknown;
  /** Human-readable steps applied, for diagnostics. Empty when already current. */
  applied: string[];
  /** Set when the pack cannot be brought to the current schema. */
  error?: string;
}

/**
 * Brings a pack up to CURRENT_SCHEMA_VERSION.
 *
 * Returns the input untouched when it is already current, so the common path
 * costs nothing. A pack from a *newer* schema than this build understands is
 * rejected rather than guessed at — a booth running an old build should say
 * so, not silently mis-render content authored for a later one.
 */
export function migratePack(input: unknown): MigrationResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { pack: input, applied: [] };
  }

  const version = (input as Record<string, unknown>).schemaVersion;
  if (typeof version !== 'number') {
    return { pack: input, applied: [] };
  }

  if (version === CURRENT_SCHEMA_VERSION) {
    return { pack: input, applied: [] };
  }

  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      pack: input,
      applied: [],
      error:
        `pack declares schemaVersion ${version} but this build understands ${CURRENT_SCHEMA_VERSION}. ` +
        `Update the app rather than downgrading the pack.`,
    };
  }

  let current = structuredClone(input) as Record<string, unknown>;
  const applied: string[] = [];
  let at = version;

  // Guard against a malformed migration table looping forever.
  for (let guard = 0; guard < 50 && at < CURRENT_SCHEMA_VERSION; guard++) {
    const step = MIGRATIONS.find((m) => m.from === at);
    if (!step) {
      return {
        pack: current,
        applied,
        error: `no migration from schemaVersion ${at} to ${CURRENT_SCHEMA_VERSION}`,
      };
    }
    current = step.apply(current);
    current.schemaVersion = step.to;
    applied.push(`v${step.from} → v${step.to}: ${step.describe}`);
    at = step.to;
  }

  if (at !== CURRENT_SCHEMA_VERSION) {
    return { pack: current, applied, error: `migration stopped at schemaVersion ${at}` };
  }

  return { pack: current, applied };
}
