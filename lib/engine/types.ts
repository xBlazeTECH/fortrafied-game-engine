/**
 * Content pack contract. SPEC.md §6.2–6.6.
 *
 * The engine is deliberately ignorant of what a round *means*. It knows how to
 * hand a round to an interaction (which grades it) and an artifact renderer
 * (which draws it), and nothing else. Every game-specific concept lives in
 * these types as data, never as engine logic.
 */

/* ===== Pack ============================================================== */

export interface ContentPack {
  schemaVersion: 1;
  pack: PackMeta;
  game: GameDef;
}

export interface PackMeta {
  id: string;
  name: string;
  version: string;
  author?: string;
  updated?: string;
  description?: string;
}

/* ===== Game ============================================================== */

export interface GameDef {
  id: string;
  title: string;
  tagline: string;
  howToPlay: string[];
  icon: string;
  accent: string;
  rules: GameRules;
  timing: TimingConfig;
  scoring: ScoringConfig;
  bonus: BonusConfig;
  feedback: FeedbackConfig;
  vocabulary: Vocabulary;
  rounds: Round[];
}

export interface GameRules {
  /**
   * `fixed-rounds` draws `roundCount` rounds and ends.
   * `time-attack` runs one session clock (`timing.sessionSeconds`) and keeps
   * serving rounds until it expires or the pool is exhausted. E2.1.
   */
  mode: 'fixed-rounds' | 'time-attack';
  roundCount?: number;
  shuffleRounds: boolean;
  shuffleOptions: boolean;
  difficultyRamp: boolean;
  /** Fail-out mode. Omit for no lives. E2.2. */
  livesAllowed?: number;
  /** Drift Happens: offers the Normal/Expert toggle on the briefing screen. */
  offersExpertMode?: boolean;
  /** Per-round hints, at the cost of `scoring.penalty.hint`. E2.5. */
  hintsEnabled?: boolean;
  /** Steer the upcoming rounds toward the player's level. E2.3. */
  adaptiveDifficulty?: AdaptiveDifficultyConfig;
}

/**
 * Adaptive difficulty. E2.3.
 *
 * Reorders only the *upcoming* rounds — the drawn set is unchanged, so
 * `roundCount` and per-seed determinism still hold. A novice and an expert at
 * the same booth machine both stay engaged without either seeing a different
 * pool.
 */
export interface AdaptiveDifficultyConfig {
  enabled: boolean;
  /** Consecutive correct answers before reaching for a harder round. */
  raiseAfter: number;
  /** Consecutive wrong answers before easing off. */
  lowerAfter: number;
}

export interface TimingConfig {
  perRoundSeconds: number;
  /** time-attack only: the whole-session clock. E2.1. */
  sessionSeconds?: number;
  warnAtSeconds: number;
  countdownBeforeStart: number;
}

export interface ScoringConfig {
  basePoints: number;
  difficultyMultiplier: Record<Difficulty, number>;
  speedBonus: { maxBonus: number };
  streak: { enabled: boolean; bonusPerStep: number; maxMultiplier: number };
  penalty: { wrong: number; timeout: number; hint: number };
  /** Upward-only classification credit. SPEC §11.1. Default 0.4. */
  overCreditFactor?: number;
  /** Applied to every round when presentation is 'sequential'. Default 1.5. */
  expertMultiplier?: number;
  floorAtZero: boolean;
}

/**
 * The optional second dimension. One implementation serves indicators,
 * data types, and severity. SPEC §6.4.
 *
 * `enabled: false` must remove the phase with zero effect on anything else.
 */
export interface BonusConfig {
  enabled: boolean;
  kind: BonusKind;
  windowSeconds: number;
  pointsPerCorrect: number;
  penaltyPerFalsePositive: number;
  requireAll: boolean;
  skippable: boolean;
  floorAtZero: boolean;
  /**
   * Render each term's description on the chip itself.
   *
   * Descriptions were previously only in a `title` attribute — which is a
   * hover tooltip, and therefore invisible on the touchscreen this game is
   * played on. Opt-in per game because it only fits a short chip list: with
   * ten indicator chips it would be a wall of text.
   */
  showTermDescriptions?: boolean;
}

/**
 * `diff-lines` is the one kind whose terms come from the round rather than a
 * game-level vocabulary: the choices are the config lines in front of the
 * player. See bonusTermsFor() in grading.ts.
 */
export type BonusKind = 'indicators' | 'data-types' | 'severity' | 'diff-lines';

export interface FeedbackConfig {
  revealMs: number;
  showExplanation: boolean;
  showCorrectAnswer: boolean;
}

/* ===== Vocabulary ======================================================== */

export interface Vocabulary {
  /**
   * Shared vocabulary ids to pull in before the inline lists below. E1.9.
   * Resolved at load time, so the validator and the engine only ever see
   * fully-expanded term lists. A pack's own list wins over an import.
   */
  imports?: string[];
  indicators?: VocabItem[];
  dataTypes?: VocabItem[];
  severities?: VocabItem[];
  classifications?: ClassificationLevel[];
}

export interface VocabItem {
  id: string;
  label: string;
  description?: string;
}

export interface ClassificationLevel extends VocabItem {
  /** 0 = least sensitive. Ordering drives upward-only partial credit. */
  rank: number;
}

/* ===== Round ============================================================= */

export type Difficulty = 'easy' | 'medium' | 'hard';

export type InteractionId = 'verdict' | 'classify' | 'spot-diff' | 'multiple-choice';

export interface Round {
  id: string;
  interaction: InteractionId;
  artifact: ArtifactRef;
  difficulty: Difficulty;
  tags?: string[];
  prompt: RoundPrompt;
  answer: RoundAnswer;
  /** Vocabulary ids offered as bonus chips. MUST include distractors. */
  bonusOptions?: string[];
  explanation: Explanation;
  hint?: string;
  points?: number;
  timeLimitSeconds?: number;
  /**
   * Relative draw probability. E1.7. Default 1; 0 benches a round without
   * deleting it. A strong round can be weighted up so booth staff and
   * returning attendees see it more often than filler.
   */
  weight?: number;
}

/** Presentational only. Never graded, never inspected by the engine. */
export interface ArtifactRef<TPayload = unknown> {
  renderer: string;
  chrome?: string;
  flavor?: string;
  payload: TPayload;
  metadata?: ArtifactMetadata;
}

/** Cross-cutting. Rendered identically for every artifact type. SPEC §6.6. */
export interface ArtifactMetadata {
  properties?: MetadataItem[];
  /**
   * Sensitivity labels. E4.14.
   *
   * Authored once in a standard shape; the renderer derives both the product
   * chip and the document properties that product would really have written
   * (see lib/engine/labels.ts). Content never restates the same fact twice.
   */
  labels?: Array<{
    /** 'dcs' | 'purview' | 'google-drive' | 'generic', or any product name. */
    source: string;
    value: string;
    /** Child label under a parent, as Purview and DCS both support. */
    sublabel?: string;
    appliedAt?: string;
    method?: string;
    suspect?: boolean;
  }>;
  markings?: { header?: string; footer?: string; watermark?: string; suspect?: boolean };
}

export interface MetadataItem {
  label: string;
  value: string;
  /** Marks misleading or contradicted metadata. Highlighted in feedback. */
  suspect?: boolean;
}

export interface RoundPrompt {
  instruction: string;
  subject?: string;
  bonusInstruction?: string;
}

export interface RoundAnswer {
  primary: unknown;
  /** Vocabulary ids. Empty array is meaningful: "nothing to find here". */
  bonus?: string[];
}

export interface Explanation {
  headline: string;
  detail: string;
  indicators?: string[];
  reference?: { label: string; url: string };
}

/* ===== Interaction-specific answer shapes ================================ */

export type VerdictValue = 'legitimate' | 'suspicious';

export interface SpotDiffAnswer {
  lineIds: string[];
}

/* ===== Artifact payloads used by spot-diff =============================== */

export interface DiffLine {
  id: string;
  text: string;
  /** Optional indent level for tree-shaped configs. */
  depth?: number;
}

export interface DiffMarker {
  lineId: string;
  kind: 'added' | 'removed' | 'changed';
  risky: boolean;
  severity?: string;
  why: string;
}

export interface DiffPayload {
  title: string;
  leftLabel?: string;
  rightLabel?: string;
  left: DiffLine[];
  right: DiffLine[];
  diffs: DiffMarker[];
}
