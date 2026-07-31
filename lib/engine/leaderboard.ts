/**
 * Leaderboard and optional lead capture. SPEC.md §11.2.
 *
 * localStorage only, per machine. Nothing here is ever transmitted.
 *
 * Emails (decision 3) are stored separately from the board and are NEVER
 * rendered on it. Keeping them in their own key means the staff purge and the
 * CSV export can each address exactly one concern.
 */

import { KEYS, readJson, writeJson, remove } from './storage';

export interface LeaderboardEntry {
  id: string;
  gameId: string;
  initials: string;
  score: number;
  accuracy: number;
  bestStreak: number;
  durationMs: number;
  bonusPoints: number;
  mode?: string;
  packVersion: string;
  createdAt: string;
}

export interface Lead {
  id: string;
  initials: string;
  email: string;
  gameId: string;
  score: number;
  createdAt: string;
}

export const MAX_ENTRIES = 500;

/* ===== Leaderboard ======================================================= */

export function readLeaderboard(): LeaderboardEntry[] {
  const raw = readJson<unknown>(KEYS.leaderboard, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(isEntry);
}

export function addEntry(entry: Omit<LeaderboardEntry, 'id' | 'createdAt'>): LeaderboardEntry {
  const full: LeaderboardEntry = {
    ...entry,
    initials: normalizeInitials(entry.initials),
    id: newId(),
    createdAt: new Date().toISOString(),
  };

  const next = [...readLeaderboard(), full];
  // Trim oldest first — a booth machine runs for days, and an unbounded list
  // eventually hits the storage quota mid-session.
  const trimmed =
    next.length > MAX_ENTRIES
      ? [...next].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(next.length - MAX_ENTRIES)
      : next;

  writeJson(KEYS.leaderboard, trimmed);
  return full;
}

export interface RankOptions {
  gameId?: string;
  mode?: string;
  limit?: number;
}

/** score desc → duration asc → createdAt asc. SPEC §11.2. */
export function ranked(entries: LeaderboardEntry[], options: RankOptions = {}): LeaderboardEntry[] {
  let list = entries;
  if (options.gameId) list = list.filter((e) => e.gameId === options.gameId);
  if (options.mode) list = list.filter((e) => (e.mode ?? 'normal') === options.mode);

  const sorted = [...list].sort(
    (a, b) =>
      b.score - a.score ||
      a.durationMs - b.durationMs ||
      a.createdAt.localeCompare(b.createdAt),
  );

  return options.limit ? sorted.slice(0, options.limit) : sorted;
}

export function rankOf(entries: LeaderboardEntry[], entryId: string, options: RankOptions = {}): number {
  const index = ranked(entries, { ...options, limit: undefined }).findIndex((e) => e.id === entryId);
  return index < 0 ? -1 : index + 1;
}

export function bestScore(entries: LeaderboardEntry[], gameId: string): number {
  return ranked(entries, { gameId, limit: 1 })[0]?.score ?? 0;
}

export function clearLeaderboard(gameId?: string): void {
  if (!gameId) {
    remove(KEYS.leaderboard);
    return;
  }
  writeJson(KEYS.leaderboard, readLeaderboard().filter((e) => e.gameId !== gameId));
}

/* ===== Leads ============================================================= */

export function readLeads(): Lead[] {
  const raw = readJson<unknown>(KEYS.leads, []);
  return Array.isArray(raw) ? raw.filter(isLead) : [];
}

export function addLead(lead: Omit<Lead, 'id' | 'createdAt'>): void {
  writeJson(KEYS.leads, [
    ...readLeads(),
    { ...lead, id: newId(), createdAt: new Date().toISOString() },
  ]);
}

export function clearLeads(): void {
  remove(KEYS.leads);
}

/* ===== Export ============================================================ */

export function leaderboardCsv(entries: LeaderboardEntry[]): string {
  return toCsv(
    ['Rank', 'Initials', 'Game', 'Mode', 'Score', 'Accuracy', 'Best streak', 'Bonus', 'Duration (s)', 'Pack', 'When'],
    ranked(entries).map((e, i) => [
      String(i + 1),
      e.initials,
      e.gameId,
      e.mode ?? 'normal',
      String(e.score),
      `${Math.round(e.accuracy * 100)}%`,
      String(e.bestStreak),
      String(e.bonusPoints),
      (e.durationMs / 1000).toFixed(1),
      e.packVersion,
      e.createdAt,
    ]),
  );
}

export function leadsCsv(leads: Lead[]): string {
  return toCsv(
    ['Initials', 'Email', 'Game', 'Score', 'When'],
    leads.map((l) => [l.initials, l.email, l.gameId, String(l.score), l.createdAt]),
  );
}

function toCsv(headers: string[], rows: string[][]): string {
  const escape = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n');
}

/* ===== Validation ======================================================== */

export function normalizeInitials(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3)
    .padEnd(3, '-');
}

export function isValidInitials(raw: string): boolean {
  return /^[A-Z0-9]{3}$/.test(raw.toUpperCase());
}

/** Deliberately loose. This is a booth, not a signup form — the goal is to
 *  catch a typo, not to police address syntax. */
export function isPlausibleEmail(raw: string): boolean {
  const v = raw.trim();
  return v.length >= 6 && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}

/* ===== internals ========================================================= */

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isEntry(v: unknown): v is LeaderboardEntry {
  if (typeof v !== 'object' || v === null) return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.id === 'string' &&
    typeof e.gameId === 'string' &&
    typeof e.initials === 'string' &&
    typeof e.score === 'number' &&
    typeof e.createdAt === 'string'
  );
}

function isLead(v: unknown): v is Lead {
  if (typeof v !== 'object' || v === null) return false;
  const l = v as Record<string, unknown>;
  return typeof l.id === 'string' && typeof l.email === 'string' && typeof l.initials === 'string';
}
