/**
 * Behavioural analytics. E2.8.
 *
 * ---------------------------------------------------------------------------
 * Privacy
 * ---------------------------------------------------------------------------
 * Records are anonymous by construction. No initials, no email, no free text
 * a player typed — nothing that could re-identify someone from a booth queue.
 * That is not incidental: the export exists to be pasted into an LLM, which
 * means an operator will deliberately move it off the machine. Anything
 * identifying in here would leave with it.
 *
 * Everything else stays local: written to localStorage, never transmitted,
 * cleared by the staff purge like every other `fge_*` key.
 *
 * ---------------------------------------------------------------------------
 * What this is for
 * ---------------------------------------------------------------------------
 * Not vanity numbers. The questions worth answering are:
 *
 *   - Which rounds are too hard, too easy, or simply broken?
 *   - Do people over-call or under-call risk? (A false negative on a phish is
 *     a very different failure from a false positive on a real email.)
 *   - Which indicators does everyone miss?
 *   - Does the difficulty label on a round match how people actually perform?
 *   - Where do people give up?
 *
 * See docs/ANALYTICS.md for the definition of every field.
 */

import { KEYS, readJson, remove, writeJson } from './storage';
import type { RoundResult, SessionState } from './session';
import type { Difficulty, GameDef } from './types';

/** Bumped when the export shape changes, so an analysis knows what it has. */
export const ANALYTICS_SCHEMA_VERSION = 1;

/** A booth runs for days; keep the window bounded so storage can't fill. */
export const MAX_SESSIONS = 1000;

/* ===== Records =========================================================== */

export interface SessionRecord {
  id: string;
  gameId: string;
  packVersion: string;
  /** 'normal' | 'expert' — Drift Happens presentation. */
  mode: string;
  /** The draw seed, so a specific run can be replayed exactly. */
  seed: number;
  startedAt: string;
  endedAt: string;
  /** Play time with paused time already removed. */
  durationMs: number;
  pausedMs: number;
  endReason: string;
  score: number;
  accuracy: number;
  bestStreak: number;
  roundsPlayed: number;
  roundsInRun: number;
  /** Options in force, because they change how the numbers should be read. */
  options: {
    bonusEnabled: boolean;
    hintsEnabled: boolean;
    adaptiveDifficulty: boolean;
    livesAllowed: number | null;
    timeAttack: boolean;
  };
  rounds: RoundRecord[];
}

export interface RoundRecord {
  roundId: string;
  position: number;
  difficulty: Difficulty;
  interaction: string;
  renderer: string;
  tags: string[];
  answered: boolean;
  correct: boolean;
  partial: number;
  /** What the player chose, and what was right. Both are content-level. */
  response: unknown;
  expected: unknown;
  msElapsed: number;
  timeRemainingFraction: number;
  hintUsed: boolean;
  pointsAwarded: number;
  bonus: {
    ran: boolean;
    skipped: boolean;
    hits: string[];
    misses: string[];
    falsePositives: string[];
    points: number;
  } | null;
}

/* ===== Recording ========================================================= */

export function readSessions(): SessionRecord[] {
  const raw = readJson<unknown>(KEYS.analytics, []);
  return Array.isArray(raw) ? (raw.filter(isSessionRecord) as SessionRecord[]) : [];
}

/**
 * Records a finished — or abandoned — run.
 *
 * Abandoned runs are recorded deliberately: "where do people give up" is one
 * of the few questions only a booth can answer, and dropping those sessions
 * would make the data look rosier than reality.
 */
export function recordSession(
  state: SessionState,
  game: GameDef,
  packVersion: string,
  endReason: string,
): SessionRecord | null {
  if (!state.startedAt || state.results.length === 0) return null;

  const ended = state.endedAt ?? Date.now();
  const correct = state.results.filter((r) => r.correct).length;

  const record: SessionRecord = {
    id: newId(),
    gameId: game.id,
    packVersion,
    mode: state.presentation === 'sequential' ? 'expert' : 'normal',
    seed: state.seed,
    startedAt: new Date(state.startedAt).toISOString(),
    endedAt: new Date(ended).toISOString(),
    durationMs: Math.max(0, ended - state.startedAt - state.pausedMs),
    pausedMs: state.pausedMs,
    endReason,
    score: state.score,
    accuracy: state.results.length ? correct / state.results.length : 0,
    bestStreak: state.bestStreak,
    roundsPlayed: state.results.length,
    roundsInRun: state.rounds.length,
    options: {
      bonusEnabled: game.bonus.enabled,
      hintsEnabled: game.rules.hintsEnabled === true,
      adaptiveDifficulty: game.rules.adaptiveDifficulty?.enabled === true,
      livesAllowed: game.rules.livesAllowed ?? null,
      timeAttack: game.rules.mode === 'time-attack',
    },
    rounds: state.results.map(toRoundRecord),
  };

  const all = [...readSessions(), record];
  const trimmed = all.length > MAX_SESSIONS ? all.slice(all.length - MAX_SESSIONS) : all;
  writeJson(KEYS.analytics, trimmed);
  return record;
}

function toRoundRecord(r: RoundResult): RoundRecord {
  return {
    roundId: r.roundId,
    position: r.position,
    difficulty: r.difficulty,
    interaction: r.interaction,
    renderer: r.renderer,
    tags: r.tags,
    answered: r.answered,
    correct: r.correct,
    partial: r.partial,
    response: r.response ?? null,
    expected: r.expected ?? null,
    msElapsed: r.msElapsed,
    timeRemainingFraction: round3(r.breakdown.timeRemainingFraction),
    hintUsed: r.hintUsed,
    pointsAwarded: r.pointsAwarded,
    bonus: r.bonus
      ? {
          ran: true,
          skipped: r.bonus.skipped,
          hits: r.bonus.hits,
          misses: r.bonus.misses,
          falsePositives: r.bonus.falsePositives,
          points: r.bonus.pointsAwarded,
        }
      : null,
  };
}

export function clearAnalytics(): void {
  remove(KEYS.analytics);
}

/* ===== Aggregation ======================================================= */

export interface Aggregates {
  overview: {
    sessions: number;
    roundsPlayed: number;
    completionRate: number;
    abandonRate: number;
    medianScore: number;
    medianAccuracy: number;
    medianDurationSec: number;
    medianSecondsPerRound: number;
  };
  byGame: Array<{
    gameId: string;
    sessions: number;
    medianScore: number;
    accuracy: number;
    abandonRate: number;
    medianDurationSec: number;
  }>;
  /** Hardest first — the top of this list is the review queue. */
  byRound: Array<{
    roundId: string;
    gameId: string;
    difficulty: Difficulty;
    renderer: string;
    plays: number;
    accuracy: number;
    timeoutRate: number;
    hintRate: number;
    medianSeconds: number;
    avgPoints: number;
  }>;
  /** Does the authored difficulty label match observed performance? */
  byDifficulty: Array<{ difficulty: Difficulty; plays: number; accuracy: number; medianSeconds: number }>;
  byRenderer: Array<{ renderer: string; plays: number; accuracy: number; medianSeconds: number }>;
  /** Warm-up and fatigue: accuracy by position in the run. */
  byPosition: Array<{ position: number; plays: number; accuracy: number }>;
  /** The core awareness metric — see docs/ANALYTICS.md. */
  verdictBias: {
    calls: number;
    falseNegativeRate: number;
    falsePositiveRate: number;
    missedPhish: number;
    flaggedLegitimate: number;
  } | null;
  classification: {
    calls: number;
    exactRate: number;
    overClassifyRate: number;
    underClassifyRate: number;
    confusion: Array<{ expected: string; chose: string; count: number }>;
  } | null;
  /**
   * Which tells people miss, least-spotted first.
   *
   * Terms that were never a correct answer (`offered: 0`) are listed last:
   * they carry the opposite signal — people flag them when they do not apply
   * — and ranking them by a 0/0 spot rate would put a phantom term at the top
   * of the "most missed" list.
   */
  bonusTerms: Array<{
    term: string;
    offered: number;
    spotted: number;
    missed: number;
    falsePositives: number;
    /** Share of the times this term was correct that the player caught it.
     *  null when the term was never a correct answer. */
    spotRate: number | null;
  }>;
  timing: {
    medianSecondsToAnswer: number;
    snapJudgementRate: number;
    timeoutRate: number;
    hintRate: number;
  };
  dropOff: Array<{ position: number; abandons: number }>;
}

const CLASSIFICATION_ORDER = ['public', 'internal', 'confidential', 'restricted'];

export function aggregate(sessions: SessionRecord[]): Aggregates {
  const rounds = sessions.flatMap((s) => s.rounds.map((r) => ({ ...r, gameId: s.gameId })));
  const answered = rounds.filter((r) => r.answered);

  /* ---- overview ---- */
  const completed = sessions.filter((s) => s.endReason === 'completed').length;
  const abandoned = sessions.filter((s) => s.endReason === 'abandoned').length;

  const overview = {
    sessions: sessions.length,
    roundsPlayed: rounds.length,
    completionRate: rate(completed, sessions.length),
    abandonRate: rate(abandoned, sessions.length),
    medianScore: median(sessions.map((s) => s.score)),
    medianAccuracy: round3(median(sessions.map((s) => s.accuracy))),
    medianDurationSec: round1(median(sessions.map((s) => s.durationMs)) / 1000),
    medianSecondsPerRound: round1(median(rounds.map((r) => r.msElapsed)) / 1000),
  };

  /* ---- by game ---- */
  const byGame = groupBy(sessions, (s) => s.gameId).map(([gameId, group]) => ({
    gameId,
    sessions: group.length,
    medianScore: median(group.map((s) => s.score)),
    accuracy: round3(mean(group.flatMap((s) => s.rounds).map((r) => (r.correct ? 1 : 0)))),
    abandonRate: rate(group.filter((s) => s.endReason === 'abandoned').length, group.length),
    medianDurationSec: round1(median(group.map((s) => s.durationMs)) / 1000),
  }));

  /* ---- by round: the review queue ---- */
  const byRound = groupBy(rounds, (r) => r.roundId)
    .map(([roundId, group]) => ({
      roundId,
      gameId: group[0].gameId,
      difficulty: group[0].difficulty,
      renderer: group[0].renderer,
      plays: group.length,
      accuracy: round3(mean(group.map((r) => (r.correct ? 1 : 0)))),
      timeoutRate: rate(group.filter((r) => !r.answered).length, group.length),
      hintRate: rate(group.filter((r) => r.hintUsed).length, group.length),
      medianSeconds: round1(median(group.map((r) => r.msElapsed)) / 1000),
      avgPoints: Math.round(mean(group.map((r) => r.pointsAwarded))),
    }))
    .sort((a, b) => a.accuracy - b.accuracy);

  /* ---- difficulty calibration ---- */
  const byDifficulty = (['easy', 'medium', 'hard'] as Difficulty[])
    .map((difficulty) => {
      const group = rounds.filter((r) => r.difficulty === difficulty);
      return {
        difficulty,
        plays: group.length,
        accuracy: round3(mean(group.map((r) => (r.correct ? 1 : 0)))),
        medianSeconds: round1(median(group.map((r) => r.msElapsed)) / 1000),
      };
    })
    .filter((d) => d.plays > 0);

  const byRenderer = groupBy(rounds, (r) => r.renderer)
    .map(([renderer, group]) => ({
      renderer,
      plays: group.length,
      accuracy: round3(mean(group.map((r) => (r.correct ? 1 : 0)))),
      medianSeconds: round1(median(group.map((r) => r.msElapsed)) / 1000),
    }))
    .sort((a, b) => a.accuracy - b.accuracy);

  const byPosition = groupBy(rounds, (r) => String(r.position))
    .map(([pos, group]) => ({
      position: Number(pos),
      plays: group.length,
      accuracy: round3(mean(group.map((r) => (r.correct ? 1 : 0)))),
    }))
    .sort((a, b) => a.position - b.position);

  /* ---- verdict bias: the metric that actually matters ---- */
  const verdicts = answered.filter((r) => r.interaction === 'verdict');
  const missedPhish = verdicts.filter(
    (r) => r.expected === 'suspicious' && r.response === 'legitimate',
  ).length;
  const flaggedLegitimate = verdicts.filter(
    (r) => r.expected === 'legitimate' && r.response === 'suspicious',
  ).length;
  const phishShown = verdicts.filter((r) => r.expected === 'suspicious').length;
  const legitShown = verdicts.filter((r) => r.expected === 'legitimate').length;

  const verdictBias = verdicts.length
    ? {
        calls: verdicts.length,
        falseNegativeRate: rate(missedPhish, phishShown),
        falsePositiveRate: rate(flaggedLegitimate, legitShown),
        missedPhish,
        flaggedLegitimate,
      }
    : null;

  /* ---- classification confusion ---- */
  const classifies = answered.filter(
    (r) => r.interaction === 'classify' && typeof r.response === 'string',
  );
  const rank = (v: unknown) => CLASSIFICATION_ORDER.indexOf(String(v));
  const over = classifies.filter((r) => rank(r.response) > rank(r.expected) && rank(r.expected) >= 0);
  const under = classifies.filter((r) => rank(r.response) < rank(r.expected) && rank(r.response) >= 0);

  const confusion = groupBy(
    classifies.filter((r) => r.response !== r.expected),
    (r) => `${String(r.expected)}→${String(r.response)}`,
  )
    .map(([key, group]) => {
      const [expected, chose] = key.split('→');
      return { expected, chose, count: group.length };
    })
    .sort((a, b) => b.count - a.count);

  const classification = classifies.length
    ? {
        calls: classifies.length,
        exactRate: rate(classifies.filter((r) => r.correct).length, classifies.length),
        overClassifyRate: rate(over.length, classifies.length),
        underClassifyRate: rate(under.length, classifies.length),
        confusion,
      }
    : null;

  /* ---- bonus terms: which tells get missed ---- */
  const termStats = new Map<string, { spotted: number; missed: number; fp: number }>();
  const bump = (term: string, key: 'spotted' | 'missed' | 'fp') => {
    const s = termStats.get(term) ?? { spotted: 0, missed: 0, fp: 0 };
    s[key] += 1;
    termStats.set(term, s);
  };
  for (const r of rounds) {
    if (!r.bonus?.ran) continue;
    r.bonus.hits.forEach((t) => bump(t, 'spotted'));
    r.bonus.misses.forEach((t) => bump(t, 'missed'));
    r.bonus.falsePositives.forEach((t) => bump(t, 'fp'));
  }

  const bonusTerms = [...termStats.entries()]
    .map(([term, s]) => {
      const offered = s.spotted + s.missed;
      return {
        term,
        offered,
        spotted: s.spotted,
        missed: s.missed,
        falsePositives: s.fp,
        spotRate: offered > 0 ? rate(s.spotted, offered) : null,
      };
    })
    .sort((a, b) => {
      // Never-offered terms sink to the bottom, ordered by how often they are
      // wrongly flagged — a separate finding from "people missed this".
      if (a.spotRate === null && b.spotRate === null) return b.falsePositives - a.falsePositives;
      if (a.spotRate === null) return 1;
      if (b.spotRate === null) return -1;
      return a.spotRate - b.spotRate;
    });

  /* ---- timing ---- */
  const timing = {
    medianSecondsToAnswer: round1(median(answered.map((r) => r.msElapsed)) / 1000),
    // Answered with more than 75% of the clock left: a snap call, right or wrong.
    snapJudgementRate: rate(
      answered.filter((r) => r.timeRemainingFraction > 0.75).length,
      answered.length,
    ),
    timeoutRate: rate(rounds.filter((r) => !r.answered).length, rounds.length),
    hintRate: rate(rounds.filter((r) => r.hintUsed).length, rounds.length),
  };

  const dropOff = groupBy(
    sessions.filter((s) => s.endReason === 'abandoned'),
    (s) => String(s.roundsPlayed),
  )
    .map(([pos, group]) => ({ position: Number(pos), abandons: group.length }))
    .sort((a, b) => a.position - b.position);

  return {
    overview,
    byGame,
    byRound,
    byDifficulty,
    byRenderer,
    byPosition,
    verdictBias,
    classification,
    bonusTerms,
    timing,
    dropOff,
  };
}

/* ===== Export ============================================================ */

export interface AnalyticsExport {
  schema: string;
  schemaVersion: number;
  exportedAt: string;
  privacy: string;
  documentation: string;
  fieldNotes: Record<string, string>;
  aggregates: Aggregates;
  sessions: SessionRecord[];
}

/**
 * The LLM-ready payload.
 *
 * Aggregates come first and are precomputed, so an analysis does not have to
 * derive medians over thousands of rows before it can say anything useful.
 * `fieldNotes` inlines the definitions that matter most — the export is
 * expected to be pasted somewhere without docs/ANALYTICS.md alongside it.
 */
export function buildExport(sessions: SessionRecord[]): AnalyticsExport {
  return {
    schema: 'fortrafied-game-engine/analytics',
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    privacy:
      'Anonymous by construction. Contains no names, initials, email addresses, or any ' +
      'other identifier — only game content ids and timing. Safe to share or analyse.',
    documentation: 'docs/ANALYTICS.md defines every field.',
    fieldNotes: {
      'aggregates.byRound': 'Sorted hardest-first by accuracy. The top of this list is the content review queue.',
      'aggregates.byDifficulty': 'Compare against the authored labels. If "hard" scores above "medium", the labels are wrong.',
      'aggregates.verdictBias.falseNegativeRate': 'Share of phishing items called legitimate. The costly error.',
      'aggregates.verdictBias.falsePositiveRate': 'Share of legitimate items called suspicious. Over-caution, not danger.',
      'aggregates.classification.underClassifyRate': 'Share of files given a lower sensitivity than correct. In DLP terms, the breach direction.',
      'aggregates.bonusTerms': 'Sorted least-spotted first — the tells people miss. A null spotRate means the term was never a correct answer on any round played; its falsePositives count is then the finding (people flag it when it does not apply).',
      'aggregates.timing.snapJudgementRate': 'Share of answers given with over 75% of the clock left.',
      'aggregates.dropOff': 'Abandoned sessions by the number of rounds completed.',
      'sessions[].seed': 'Reproduces the exact round order of that run.',
      'sessions[].rounds[].response': 'What the player chose. Compare with `expected`.',
      'sessions[].rounds[].partial': '0–1. Below 1 means partial credit, e.g. an over-classification.',
    },
    aggregates: aggregate(sessions),
    sessions,
  };
}

/* ===== helpers =========================================================== */

function groupBy<T>(items: T[], key: (item: T) => string): Array<[string, T[]]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return [...map.entries()];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

/** Rates are rounded to 3 places; a rate over 0 rows is 0, not NaN. */
function rate(part: number, whole: number): number {
  return whole > 0 ? round3(part / whole) : 0;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isSessionRecord(v: unknown): v is SessionRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return typeof r.id === 'string' && typeof r.gameId === 'string' && Array.isArray(r.rounds);
}
