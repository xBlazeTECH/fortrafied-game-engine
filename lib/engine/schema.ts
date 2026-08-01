/**
 * Content pack validation. SPEC.md §8.4.
 *
 * Hand-rolled rather than Zod, to hold the zero-runtime-dependency line.
 *
 * Two severities, and the difference matters:
 *   - errors   reject the pack. The game will not appear.
 *   - warnings load anyway. A round with an unknown renderer still plays via
 *     the fallback renderer; failing the whole pack over a cosmetic problem
 *     would be worse at a booth than showing it in a plain box.
 *
 * Every message is path-prefixed so an author can find the problem without
 * counting braces:
 *     game.rounds[4].answer.bonus[1]: unknown indicator 'lookalike-domian'
 */

import { isKnownLabelSource } from './labels';
import { migratePack } from './migrations';
import { isKnownInteraction, isKnownRenderer } from './registry-ids';
import { resolveVocabulary } from './vocabularies';
import type {
  ClassificationLevel,
  ContentPack,
  Difficulty,
  Round,
  VocabItem,
} from './types';

export interface ValidationResult {
  pack?: ContentPack;
  errors: string[];
  warnings: string[];
  /** Migration steps applied before validation, for admin diagnostics. */
  migrated?: string[];
}

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
const BONUS_KINDS = ['indicators', 'data-types', 'severity', 'diff-lines'];
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Layout budgets. Overlong strings break the booth layout at 4 feet — a real
 *  bug, not a nit, so they are warnings rather than silence. */
const LIMITS = { tagline: 60, instruction: 70, headline: 80 };

export function validatePack(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => errors.push(m);
  const warn = (m: string) => warnings.push(m);

  if (!isRecord(raw)) {
    return { errors: ['root: expected an object'], warnings };
  }

  // Bring an older pack up to the current schema first, so a booth machine
  // holding a pack from an earlier deploy keeps working. E1.6.
  const migration = migratePack(raw);
  if (migration.error) {
    return { errors: [`schemaVersion: ${migration.error}`], warnings };
  }
  const input = migration.pack as Record<string, unknown>;

  if (input.schemaVersion !== 1) {
    err(`schemaVersion: expected 1, got ${JSON.stringify(input.schemaVersion)}`);
    return { errors, warnings, migrated: migration.applied };
  }

  /* ---- pack meta -------------------------------------------------------- */

  const meta = input.pack;
  if (!isRecord(meta)) {
    err('pack: expected an object');
    return { errors, warnings };
  }
  requireString(meta.id, 'pack.id', err);
  requireString(meta.name, 'pack.name', err);
  requireString(meta.version, 'pack.version', err);
  if (typeof meta.id === 'string' && !KEBAB.test(meta.id)) {
    err(`pack.id: '${meta.id}' must be kebab-case`);
  }

  /* ---- game ------------------------------------------------------------- */

  const game = input.game;
  if (!isRecord(game)) {
    err('game: expected an object');
    return { errors, warnings };
  }

  requireString(game.id, 'game.id', err);
  requireString(game.title, 'game.title', err);
  requireString(game.tagline, 'game.tagline', err);
  requireString(game.icon, 'game.icon', err);
  requireString(game.accent, 'game.accent', err);

  if (typeof game.id === 'string' && typeof meta.id === 'string' && game.id !== meta.id) {
    err(`game.id: '${game.id}' must match pack.id '${meta.id}'`);
  }
  if (typeof game.accent === 'string' && !/^#[0-9a-fA-F]{6}$/.test(game.accent)) {
    err(`game.accent: '${game.accent}' must be a 6-digit hex color`);
  }
  if (typeof game.tagline === 'string' && game.tagline.length > LIMITS.tagline) {
    warn(`game.tagline: ${game.tagline.length} chars exceeds the ${LIMITS.tagline}-char booth layout budget`);
  }
  if (!Array.isArray(game.howToPlay) || game.howToPlay.some((b) => typeof b !== 'string')) {
    err('game.howToPlay: expected an array of strings');
  }

  validateRules(game.rules, err);
  validateTiming(game.timing, err, isRecord(game.rules) ? game.rules.mode : undefined);
  validateScoring(game.scoring, err);
  validateBonus(game.bonus, err);
  validateFeedback(game.feedback, err);

  /* ---- vocabulary ------------------------------------------------------- */

  if (!isRecord(game.vocabulary)) err('game.vocabulary: expected an object');

  // Expand shared vocabulary imports so every rule below sees full lists. E1.9.
  const resolvedVocab = resolveVocabulary(game.vocabulary);
  for (const id of resolvedVocab.missing) {
    err(`game.vocabulary.imports: unknown shared vocabulary '${id}'`);
  }
  // The engine reads game.vocabulary directly, so write the expansion back.
  if (resolvedVocab.resolved.length > 0) {
    game.vocabulary = resolvedVocab.vocabulary as unknown as Record<string, unknown>;
  }
  const vocab = isRecord(game.vocabulary) ? game.vocabulary : {};

  const indicatorIds = collectVocabIds(vocab.indicators, 'game.vocabulary.indicators', err);
  const dataTypeIds = collectVocabIds(vocab.dataTypes, 'game.vocabulary.dataTypes', err);
  const severityIds = collectVocabIds(vocab.severities, 'game.vocabulary.severities', err);
  const classificationIds = validateClassifications(vocab.classifications, err);

  const bonusKind = isRecord(game.bonus) ? game.bonus.kind : undefined;
  const bonusVocab =
    bonusKind === 'indicators' ? indicatorIds
    : bonusKind === 'data-types' ? dataTypeIds
    : bonusKind === 'severity' ? severityIds
    : new Set<string>();

  const bonusEnabled = isRecord(game.bonus) && game.bonus.enabled === true;
  // diff-lines is deliberately exempt: its terms are the round's own config
  // lines, so there is no game-level vocabulary to check against.
  if (bonusEnabled && bonusKind !== 'diff-lines' && bonusVocab.size === 0) {
    err(`game.vocabulary: bonus.kind is '${String(bonusKind)}' but the matching vocabulary list is empty`);
  }

  /* ---- rounds ----------------------------------------------------------- */

  if (!Array.isArray(game.rounds) || game.rounds.length === 0) {
    err('game.rounds: expected a non-empty array');
    return { errors, warnings };
  }

  const seenIds = new Set<string>();
  game.rounds.forEach((round, i) => {
    validateRound(round, `game.rounds[${i}]`, {
      seenIds,
      bonusVocab,
      bonusEnabled,
      bonusKind: typeof bonusKind === 'string' ? bonusKind : '',
      classificationIds,
      err,
      warn,
    });
  });

  const rules = isRecord(game.rules) ? game.rules : {};
  if (typeof rules.roundCount === 'number' && rules.roundCount > game.rounds.length) {
    err(
      `game.rules.roundCount: ${rules.roundCount} exceeds the ${game.rounds.length} authored rounds`,
    );
  }

  // A pool where every round is benched would draw nothing.
  const playable = game.rounds.filter(
    (r) => !isRecord(r) || typeof r.weight !== 'number' || r.weight > 0,
  );
  if (playable.length === 0) {
    err('game.rounds: every round has weight 0, so no round can ever be drawn');
  } else if (typeof rules.roundCount === 'number' && rules.roundCount > playable.length) {
    warn(
      `game.rules.roundCount: ${rules.roundCount} exceeds the ${playable.length} round(s) with weight above 0`,
    );
  }

  return {
    pack: errors.length === 0 ? (input as unknown as ContentPack) : undefined,
    errors,
    warnings,
    migrated: migration.applied,
  };
}

/* ===== Round ============================================================= */

interface RoundCtx {
  seenIds: Set<string>;
  bonusVocab: Set<string>;
  bonusEnabled: boolean;
  bonusKind: string;
  classificationIds: Map<string, number>;
  err: (m: string) => void;
  warn: (m: string) => void;
}

function validateRound(round: unknown, path: string, ctx: RoundCtx): void {
  const { err, warn } = ctx;

  if (!isRecord(round)) {
    err(`${path}: expected an object`);
    return;
  }

  if (typeof round.id !== 'string' || !round.id) {
    err(`${path}.id: required string`);
  } else if (ctx.seenIds.has(round.id)) {
    err(`${path}.id: duplicate round id '${round.id}'`);
  } else {
    ctx.seenIds.add(round.id);
  }

  // Unknown interaction is fatal: there is no safe way to grade it.
  if (typeof round.interaction !== 'string' || !isKnownInteraction(round.interaction)) {
    err(`${path}.interaction: unknown interaction '${String(round.interaction)}'`);
  }

  if (typeof round.difficulty !== 'string' || !DIFFICULTIES.includes(round.difficulty as Difficulty)) {
    err(`${path}.difficulty: expected one of ${DIFFICULTIES.join(' | ')}`);
  }

  /* ---- artifact --------------------------------------------------------- */

  if (!isRecord(round.artifact)) {
    err(`${path}.artifact: expected an object`);
  } else {
    const renderer = round.artifact.renderer;
    if (typeof renderer !== 'string' || !renderer) {
      err(`${path}.artifact.renderer: required string`);
    } else if (!isKnownRenderer(renderer)) {
      // Warning, not error: the fallback renderer keeps the round playable.
      warn(`${path}.artifact.renderer: unknown renderer '${renderer}' — will fall back to a plain view`);
    }
    if (round.artifact.payload === undefined) {
      err(`${path}.artifact.payload: required`);
    }
  }

  /* ---- sensitivity labels ------------------------------------------------ */

  if (isRecord(round.artifact)) {
    const meta = round.artifact.metadata;
    if (isRecord(meta) && meta.labels !== undefined) {
      if (!Array.isArray(meta.labels)) {
        err(`${path}.artifact.metadata.labels: expected an array`);
      } else {
        meta.labels.forEach((label, i) => {
          const lp = `${path}.artifact.metadata.labels[${i}]`;
          if (!isRecord(label)) return err(`${lp}: expected an object`);
          requireString(label.value, `${lp}.value`, err);
          if (label.source !== undefined && typeof label.source !== 'string') {
            err(`${lp}.source: expected a string`);
          }
          // An unknown source degrades to a generic chip rather than failing —
          // a pack naming a product this build doesn't know should still play.
          if (typeof label.source === 'string' && !isKnownLabelSource(label.source)) {
            warn(
              `${lp}.source: '${label.source}' is not a known product — it will render as a generic label`,
            );
          }
          if (label.appliedAt !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(label.appliedAt))) {
            warn(`${lp}.appliedAt: expected YYYY-MM-DD`);
          }
        });
      }
    }
  }

  /* ---- prompt ----------------------------------------------------------- */

  if (!isRecord(round.prompt)) {
    err(`${path}.prompt: expected an object`);
  } else {
    requireString(round.prompt.instruction, `${path}.prompt.instruction`, err);
    if (
      typeof round.prompt.instruction === 'string' &&
      round.prompt.instruction.length > LIMITS.instruction
    ) {
      warn(
        `${path}.prompt.instruction: ${round.prompt.instruction.length} chars exceeds the ${LIMITS.instruction}-char budget`,
      );
    }
  }

  /* ---- explanation ------------------------------------------------------ */

  if (!isRecord(round.explanation)) {
    err(`${path}.explanation: expected an object`);
  } else {
    requireString(round.explanation.headline, `${path}.explanation.headline`, err);
    requireString(round.explanation.detail, `${path}.explanation.detail`, err);
    if (
      typeof round.explanation.headline === 'string' &&
      round.explanation.headline.length > LIMITS.headline
    ) {
      warn(
        `${path}.explanation.headline: ${round.explanation.headline.length} chars exceeds the ${LIMITS.headline}-char budget`,
      );
    }
  }

  /* ---- answer ----------------------------------------------------------- */

  if (!isRecord(round.answer)) {
    err(`${path}.answer: expected an object`);
    return;
  }
  if (round.answer.primary === undefined || round.answer.primary === null) {
    err(`${path}.answer.primary: required`);
  }

  if (round.weight !== undefined) {
    if (typeof round.weight !== 'number' || !Number.isFinite(round.weight) || round.weight < 0) {
      err(`${path}.weight: must be a non-negative number (0 benches the round)`);
    }
  }

  validatePrimaryAnswer(round as unknown as Round, path, ctx);
  validateBonusAnswer(round, path, ctx);
}

function validatePrimaryAnswer(round: Round, path: string, ctx: RoundCtx): void {
  const { err } = ctx;
  const primary = round.answer?.primary;

  switch (round.interaction) {
    case 'verdict': {
      if (primary !== 'legitimate' && primary !== 'suspicious') {
        err(`${path}.answer.primary: expected 'legitimate' | 'suspicious', got ${JSON.stringify(primary)}`);
      }
      break;
    }

    case 'classify': {
      if (typeof primary !== 'string') {
        err(`${path}.answer.primary: expected a classification id`);
      } else if (ctx.classificationIds.size > 0 && !ctx.classificationIds.has(primary)) {
        err(
          `${path}.answer.primary: unknown classification '${primary}' — not in game.vocabulary.classifications`,
        );
      }
      break;
    }

    case 'spot-diff': {
      const lineIds = isRecord(primary) ? primary.lineIds : undefined;
      if (!Array.isArray(lineIds) || lineIds.length === 0) {
        err(`${path}.answer.primary.lineIds: expected a non-empty array of line ids`);
        break;
      }
      validateDiffPayload(round, path, lineIds as string[], ctx);
      break;
    }

    case 'multiple-choice': {
      const options = isRecord(round.artifact?.payload)
        ? (round.artifact.payload as Record<string, unknown>).options
        : undefined;
      if (!Array.isArray(options) || options.length < 2) {
        err(`${path}.artifact.payload.options: expected at least 2 options`);
      } else if (typeof primary !== 'number' || primary < 0 || primary >= options.length) {
        err(`${path}.answer.primary: index ${JSON.stringify(primary)} out of range (${options.length} options)`);
      }
      break;
    }
  }
}

function validateDiffPayload(round: Round, path: string, answerLineIds: string[], ctx: RoundCtx): void {
  const { err, warn } = ctx;
  const payload = round.artifact?.payload;

  if (!isRecord(payload)) {
    err(`${path}.artifact.payload: spot-diff requires a diff payload`);
    return;
  }
  if (!Array.isArray(payload.left) || !Array.isArray(payload.right)) {
    err(`${path}.artifact.payload: expected 'left' and 'right' line arrays`);
    return;
  }
  if (!Array.isArray(payload.diffs) || payload.diffs.length === 0) {
    err(`${path}.artifact.payload.diffs: expected a non-empty array`);
    return;
  }

  const lineIds = new Set(
    [...payload.left, ...payload.right]
      .filter(isRecord)
      .map((l) => l.id)
      .filter((id): id is string => typeof id === 'string'),
  );

  const risky: string[] = [];
  let benign = 0;

  payload.diffs.forEach((diff, i) => {
    const dPath = `${path}.artifact.payload.diffs[${i}]`;
    if (!isRecord(diff)) {
      err(`${dPath}: expected an object`);
      return;
    }
    if (typeof diff.lineId !== 'string' || !lineIds.has(diff.lineId)) {
      err(`${dPath}.lineId: '${String(diff.lineId)}' does not match any line in left or right`);
    }
    if (typeof diff.risky !== 'boolean') {
      err(`${dPath}.risky: required boolean`);
    } else if (diff.risky) {
      risky.push(String(diff.lineId));
    } else {
      benign += 1;
    }
    requireString(diff.why, `${dPath}.why`, err);
  });

  for (const [i, id] of answerLineIds.entries()) {
    if (!lineIds.has(id)) {
      err(`${path}.answer.primary.lineIds[${i}]: '${id}' does not match any line`);
    } else if (!risky.includes(id)) {
      err(`${path}.answer.primary.lineIds[${i}]: '${id}' is not marked risky in diffs`);
    }
  }

  // A round with a single difference is spot-the-highlight, not a judgment
  // call. SPEC §17.3 requires benign noise alongside the risky change.
  if (benign === 0) {
    warn(`${path}.artifact.payload.diffs: no benign diffs — the risky change is the only difference, so there is nothing to judge`);
  }
}

function validateBonusAnswer(round: Record<string, unknown>, path: string, ctx: RoundCtx): void {
  const { err, warn } = ctx;
  const answer = round.answer as Record<string, unknown>;
  const bonus = answer.bonus;
  const options = round.bonusOptions;

  if (bonus === undefined) return;

  if (!Array.isArray(bonus)) {
    err(`${path}.answer.bonus: expected an array of vocabulary ids`);
    return;
  }

  // diff-lines: the bonus answer is the set of *benign* changed lines, so it
  // is checked against the round's own diff payload rather than a vocabulary.
  if (ctx.bonusKind === 'diff-lines') {
    validateDiffLineBonus(round, path, bonus, ctx);
    return;
  }

  // Every referenced id must exist. This is the single most common authoring
  // mistake, and it silently makes a round unwinnable.
  bonus.forEach((id, i) => {
    if (typeof id !== 'string') {
      err(`${path}.answer.bonus[${i}]: expected a string id`);
    } else if (ctx.bonusVocab.size > 0 && !ctx.bonusVocab.has(id)) {
      err(`${path}.answer.bonus[${i}]: unknown term '${id}' — not defined in game.vocabulary`);
    }
  });

  if (options !== undefined && !Array.isArray(options)) {
    err(`${path}.bonusOptions: expected an array of vocabulary ids`);
    return;
  }

  if (Array.isArray(options)) {
    options.forEach((id, i) => {
      if (typeof id !== 'string') {
        err(`${path}.bonusOptions[${i}]: expected a string id`);
      } else if (ctx.bonusVocab.size > 0 && !ctx.bonusVocab.has(id)) {
        err(`${path}.bonusOptions[${i}]: unknown term '${id}' — not defined in game.vocabulary`);
      }
    });

    // A correct answer the player was never offered cannot be won.
    const offered = new Set(options as string[]);
    for (const id of bonus as string[]) {
      if (typeof id === 'string' && !offered.has(id)) {
        err(`${path}.answer.bonus: '${id}' is correct but is not in bonusOptions — unwinnable`);
      }
    }

    // Without distractors, "select everything" is the optimal strategy.
    const distractors = (options as string[]).length - (bonus as string[]).length;
    if (ctx.bonusEnabled && (bonus as string[]).length > 0 && distractors < (bonus as string[]).length) {
      warn(
        `${path}.bonusOptions: ${distractors} distractor(s) for ${(bonus as string[]).length} correct term(s) — too few to make the choice meaningful`,
      );
    }
  } else if (ctx.bonusEnabled && (bonus as string[]).length > 0) {
    warn(`${path}.bonusOptions: omitted, so every vocabulary term is offered with no curated distractors`);
  }
}

/**
 * The bonus answer for a diff-lines round must name exactly the changes the
 * player is asked to find afterwards: every benign diff, and nothing else.
 * Listing the risky line here would ask them to re-find what they were just
 * credited for; omitting a benign diff makes it an unavoidable miss.
 */
function validateDiffLineBonus(
  round: Record<string, unknown>,
  path: string,
  bonus: unknown[],
  ctx: RoundCtx,
): void {
  const { err, warn } = ctx;
  const artifact = round.artifact;
  const payload = isRecord(artifact) ? artifact.payload : undefined;

  if (!isRecord(payload) || !Array.isArray(payload.diffs)) {
    err(`${path}.answer.bonus: diff-lines requires a diff payload with a 'diffs' array`);
    return;
  }

  const answer = round.answer as Record<string, unknown>;
  const risky = new Set(
    (payload.diffs as unknown[])
      .filter((d) => isRecord(d) && d.risky === true)
      .map((d) => String((d as Record<string, unknown>).lineId)),
  );
  const benign = (payload.diffs as unknown[])
    .filter((d) => isRecord(d) && d.risky === false)
    .map((d) => String((d as Record<string, unknown>).lineId));

  const primaryLines = new Set(
    isRecord(answer.primary) && Array.isArray((answer.primary as Record<string, unknown>).lineIds)
      ? ((answer.primary as Record<string, unknown>).lineIds as unknown[]).map(String)
      : [],
  );

  const benignSet = new Set(benign);
  bonus.forEach((id, i) => {
    const s = String(id);
    if (primaryLines.has(s)) {
      err(`${path}.answer.bonus[${i}]: '${s}' is the primary answer — it cannot also be a bonus line`);
    } else if (risky.has(s)) {
      err(`${path}.answer.bonus[${i}]: '${s}' is marked risky, so it is not a "remaining difference"`);
    } else if (!benignSet.has(s)) {
      err(`${path}.answer.bonus[${i}]: '${s}' is not a benign diff in this round's payload`);
    }
  });

  const listed = new Set(bonus.map(String));
  const missing = benign.filter((id) => !listed.has(id));
  if (missing.length > 0) {
    warn(
      `${path}.answer.bonus: benign diff(s) ${missing.join(', ')} are not listed, so the player can never be credited for spotting them`,
    );
  }

  if (round.bonusOptions !== undefined) {
    warn(`${path}.bonusOptions: ignored for diff-lines — the whole current pane is selectable`);
  }
}

/* ===== Config blocks ===================================================== */

function validateRules(rules: unknown, err: (m: string) => void): void {
  if (!isRecord(rules)) return err('game.rules: expected an object');
  if (rules.mode !== 'fixed-rounds' && rules.mode !== 'time-attack') {
    err(`game.rules.mode: expected 'fixed-rounds' | 'time-attack'`);
  }
  requireBool(rules.shuffleRounds, 'game.rules.shuffleRounds', err);
  requireBool(rules.shuffleOptions, 'game.rules.shuffleOptions', err);
  requireBool(rules.difficultyRamp, 'game.rules.difficultyRamp', err);
  if (rules.mode === 'fixed-rounds' && typeof rules.roundCount !== 'number') {
    err('game.rules.roundCount: required when mode is fixed-rounds');
  }
  if (rules.hintsEnabled !== undefined && typeof rules.hintsEnabled !== 'boolean') {
    err('game.rules.hintsEnabled: expected a boolean');
  }
  if (rules.adaptiveDifficulty !== undefined) {
    const a = rules.adaptiveDifficulty;
    if (!isRecord(a)) {
      err('game.rules.adaptiveDifficulty: expected an object');
    } else {
      requireBool(a.enabled, 'game.rules.adaptiveDifficulty.enabled', err);
      for (const k of ['raiseAfter', 'lowerAfter']) {
        const v = a[k];
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
          err(`game.rules.adaptiveDifficulty.${k}: expected an integer of at least 1`);
        }
      }
    }
  }
  if (typeof rules.roundCount === 'number' && rules.roundCount < 1) {
    err('game.rules.roundCount: must be at least 1');
  }
}

function validateTiming(timing: unknown, err: (m: string) => void, mode?: unknown): void {
  if (!isRecord(timing)) return err('game.timing: expected an object');
  if (mode === 'time-attack') {
    const s = timing.sessionSeconds;
    if (typeof s !== 'number' || s <= 0) {
      err('game.timing.sessionSeconds: required and above 0 when mode is time-attack');
    }
  }
  requireNonNegative(timing.perRoundSeconds, 'game.timing.perRoundSeconds', err);
  requireNonNegative(timing.warnAtSeconds, 'game.timing.warnAtSeconds', err);
  requireNonNegative(timing.countdownBeforeStart, 'game.timing.countdownBeforeStart', err);
  if (
    typeof timing.perRoundSeconds === 'number' &&
    typeof timing.warnAtSeconds === 'number' &&
    timing.perRoundSeconds > 0 &&
    timing.warnAtSeconds >= timing.perRoundSeconds
  ) {
    err('game.timing.warnAtSeconds: must be less than perRoundSeconds');
  }
}

function validateScoring(scoring: unknown, err: (m: string) => void): void {
  if (!isRecord(scoring)) return err('game.scoring: expected an object');
  requireNonNegative(scoring.basePoints, 'game.scoring.basePoints', err);
  requireBool(scoring.floorAtZero, 'game.scoring.floorAtZero', err);

  const mult = scoring.difficultyMultiplier;
  if (!isRecord(mult)) {
    err('game.scoring.difficultyMultiplier: expected an object');
  } else {
    for (const d of DIFFICULTIES) {
      const v = mult[d];
      if (typeof v !== 'number' || v <= 0) {
        err(`game.scoring.difficultyMultiplier.${d}: must be a number greater than 0`);
      }
    }
  }

  if (!isRecord(scoring.speedBonus) || typeof scoring.speedBonus.maxBonus !== 'number') {
    err('game.scoring.speedBonus.maxBonus: required number');
  }
  if (!isRecord(scoring.streak)) {
    err('game.scoring.streak: expected an object');
  } else {
    requireBool(scoring.streak.enabled, 'game.scoring.streak.enabled', err);
    requireNonNegative(scoring.streak.bonusPerStep, 'game.scoring.streak.bonusPerStep', err);
    if (typeof scoring.streak.maxMultiplier !== 'number' || scoring.streak.maxMultiplier < 1) {
      err('game.scoring.streak.maxMultiplier: must be at least 1');
    }
  }
  if (!isRecord(scoring.penalty)) {
    err('game.scoring.penalty: expected an object');
  } else {
    for (const k of ['wrong', 'timeout', 'hint']) {
      requireNonNegative(scoring.penalty[k], `game.scoring.penalty.${k}`, err);
    }
  }
  if (scoring.overCreditFactor !== undefined) {
    const v = scoring.overCreditFactor;
    if (typeof v !== 'number' || v < 0 || v > 1) {
      err('game.scoring.overCreditFactor: must be between 0 and 1');
    }
  }
  if (scoring.expertMultiplier !== undefined) {
    const v = scoring.expertMultiplier;
    if (typeof v !== 'number' || v < 1) {
      err('game.scoring.expertMultiplier: must be at least 1');
    }
  }
}

function validateBonus(bonus: unknown, err: (m: string) => void): void {
  if (!isRecord(bonus)) return err('game.bonus: expected an object');
  requireBool(bonus.enabled, 'game.bonus.enabled', err);
  if (typeof bonus.kind !== 'string' || !BONUS_KINDS.includes(bonus.kind)) {
    err(`game.bonus.kind: expected one of ${BONUS_KINDS.join(' | ')}`);
  }
  requireNonNegative(bonus.windowSeconds, 'game.bonus.windowSeconds', err);
  requireNonNegative(bonus.pointsPerCorrect, 'game.bonus.pointsPerCorrect', err);
  requireNonNegative(bonus.penaltyPerFalsePositive, 'game.bonus.penaltyPerFalsePositive', err);
  requireBool(bonus.requireAll, 'game.bonus.requireAll', err);
  requireBool(bonus.skippable, 'game.bonus.skippable', err);
  requireBool(bonus.floorAtZero, 'game.bonus.floorAtZero', err);
  if (bonus.showTermDescriptions !== undefined && typeof bonus.showTermDescriptions !== 'boolean') {
    err('game.bonus.showTermDescriptions: expected a boolean');
  }
}

function validateFeedback(feedback: unknown, err: (m: string) => void): void {
  if (!isRecord(feedback)) return err('game.feedback: expected an object');
  requireNonNegative(feedback.revealMs, 'game.feedback.revealMs', err);
  requireBool(feedback.showExplanation, 'game.feedback.showExplanation', err);
  requireBool(feedback.showCorrectAnswer, 'game.feedback.showCorrectAnswer', err);
}

/* ===== Vocabulary ======================================================== */

function collectVocabIds(list: unknown, path: string, err: (m: string) => void): Set<string> {
  const ids = new Set<string>();
  if (list === undefined) return ids;
  if (!Array.isArray(list)) {
    err(`${path}: expected an array`);
    return ids;
  }
  list.forEach((item, i) => {
    if (!isRecord(item)) return err(`${path}[${i}]: expected an object`);
    const v = item as unknown as VocabItem;
    if (typeof v.id !== 'string' || !v.id) return err(`${path}[${i}].id: required string`);
    if (typeof v.label !== 'string' || !v.label) err(`${path}[${i}].label: required string`);
    if (ids.has(v.id)) err(`${path}[${i}].id: duplicate term '${v.id}'`);
    ids.add(v.id);
  });
  return ids;
}

/** Returns id -> rank. Ranks must be unique and contiguous from 0, because
 *  the upward-only credit rule compares ranks by distance. */
function validateClassifications(list: unknown, err: (m: string) => void): Map<string, number> {
  const map = new Map<string, number>();
  if (list === undefined) return map;
  if (!Array.isArray(list)) {
    err('game.vocabulary.classifications: expected an array');
    return map;
  }

  const ranks: number[] = [];
  list.forEach((item, i) => {
    const path = `game.vocabulary.classifications[${i}]`;
    if (!isRecord(item)) return err(`${path}: expected an object`);
    const c = item as unknown as ClassificationLevel;
    if (typeof c.id !== 'string' || !c.id) return err(`${path}.id: required string`);
    if (typeof c.label !== 'string' || !c.label) err(`${path}.label: required string`);
    if (typeof c.rank !== 'number' || !Number.isInteger(c.rank)) {
      err(`${path}.rank: required integer`);
      return;
    }
    if (map.has(c.id)) err(`${path}.id: duplicate classification '${c.id}'`);
    if (ranks.includes(c.rank)) err(`${path}.rank: duplicate rank ${c.rank}`);
    ranks.push(c.rank);
    map.set(c.id, c.rank);
  });

  if (ranks.length > 0) {
    const sorted = [...ranks].sort((a, b) => a - b);
    const contiguous = sorted.every((r, i) => r === i);
    if (!contiguous) {
      err(
        `game.vocabulary.classifications: ranks must be contiguous from 0, got [${sorted.join(', ')}]`,
      );
    }
  }

  return map;
}

/* ===== Primitives ======================================================== */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function requireString(v: unknown, path: string, err: (m: string) => void): void {
  if (typeof v !== 'string' || v.length === 0) err(`${path}: required string`);
}

function requireBool(v: unknown, path: string, err: (m: string) => void): void {
  if (typeof v !== 'boolean') err(`${path}: required boolean`);
}

function requireNonNegative(v: unknown, path: string, err: (m: string) => void): void {
  if (typeof v !== 'number' || Number.isNaN(v) || v < 0) {
    err(`${path}: required non-negative number`);
  }
}
