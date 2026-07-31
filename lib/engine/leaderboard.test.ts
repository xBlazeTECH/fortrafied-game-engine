import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  isPlausibleEmail,
  isValidInitials,
  leaderboardCsv,
  leadsCsv,
  normalizeInitials,
  ranked,
  rankOf,
  type LeaderboardEntry,
} from './leaderboard';
import { contrast, meetsAA, resolveAccent } from './contrast';

function entry(over: Partial<LeaderboardEntry> = {}): LeaderboardEntry {
  return {
    id: over.id ?? 'e1',
    gameId: 'gone-phishing',
    initials: 'ABC',
    score: 100,
    accuracy: 1,
    bestStreak: 3,
    durationMs: 60000,
    bonusPoints: 0,
    packVersion: '1.0.0',
    createdAt: '2026-07-31T10:00:00.000Z',
    ...over,
  };
}

describe('initials', () => {
  test('uppercases and strips punctuation', () => {
    assert.equal(normalizeInitials('a-b!c'), 'ABC');
  });

  test('truncates past three', () => {
    assert.equal(normalizeInitials('LONGNAME'), 'LON');
  });

  test('pads short input so the board never renders a ragged cell', () => {
    assert.equal(normalizeInitials('A'), 'A--');
  });

  test('accepts digits', () => {
    assert.equal(normalizeInitials('h4x'), 'H4X');
    assert.equal(isValidInitials('H4X'), true);
  });

  test('rejects the wrong length', () => {
    assert.equal(isValidInitials('AB'), false);
    assert.equal(isValidInitials('ABCD'), false);
  });
});

describe('email plausibility', () => {
  test('accepts an ordinary address', () => {
    assert.equal(isPlausibleEmail('someone@example.com'), true);
  });

  test('rejects obvious typos', () => {
    assert.equal(isPlausibleEmail('someone@example'), false);
    assert.equal(isPlausibleEmail('someone'), false);
    assert.equal(isPlausibleEmail('a b@c.com'), false);
  });
});

describe('ranking', () => {
  test('sorts by score descending', () => {
    const list = [entry({ id: 'a', score: 50 }), entry({ id: 'b', score: 300 })];
    assert.deepEqual(ranked(list).map((e) => e.id), ['b', 'a']);
  });

  test('breaks ties on the faster run', () => {
    const list = [
      entry({ id: 'slow', score: 100, durationMs: 90000 }),
      entry({ id: 'fast', score: 100, durationMs: 45000 }),
    ];
    assert.deepEqual(ranked(list).map((e) => e.id), ['fast', 'slow']);
  });

  test('breaks a full tie on who got there first', () => {
    const list = [
      entry({ id: 'later', createdAt: '2026-07-31T12:00:00.000Z' }),
      entry({ id: 'earlier', createdAt: '2026-07-31T09:00:00.000Z' }),
    ];
    assert.deepEqual(ranked(list).map((e) => e.id), ['earlier', 'later']);
  });

  test('filters by game', () => {
    const list = [entry({ id: 'a' }), entry({ id: 'b', gameId: 'drift-happens' })];
    assert.deepEqual(ranked(list, { gameId: 'drift-happens' }).map((e) => e.id), ['b']);
  });

  test('filters by mode, treating a missing mode as normal', () => {
    const list = [entry({ id: 'n' }), entry({ id: 'x', mode: 'expert' })];
    assert.deepEqual(ranked(list, { mode: 'normal' }).map((e) => e.id), ['n']);
    assert.deepEqual(ranked(list, { mode: 'expert' }).map((e) => e.id), ['x']);
  });

  test('limits to a top N', () => {
    const list = [entry({ id: 'a' }), entry({ id: 'b', score: 5 }), entry({ id: 'c', score: 1 })];
    assert.equal(ranked(list, { limit: 2 }).length, 2);
  });

  test('rankOf finds the 1-based position', () => {
    const list = [entry({ id: 'a', score: 10 }), entry({ id: 'b', score: 20 })];
    assert.equal(rankOf(list, 'a'), 2);
    assert.equal(rankOf(list, 'nope'), -1);
  });
});

describe('CSV export', () => {
  test('emits a header and one row per entry', () => {
    const csv = leaderboardCsv([entry()]);
    const lines = csv.split('\n');
    assert.equal(lines.length, 2);
    assert.ok(lines[0].startsWith('Rank,Initials,Game'));
    assert.ok(lines[1].includes('ABC'));
  });

  test('escapes commas and quotes rather than corrupting the row', () => {
    const csv = leadsCsv([
      {
        id: '1',
        initials: 'ABC',
        email: 'a"b,c@example.com',
        gameId: 'gone-phishing',
        score: 10,
        createdAt: '2026-07-31T10:00:00.000Z',
      },
    ]);
    assert.ok(csv.includes('"a""b,c@example.com"'));
  });

  test('leaderboard export never contains an email column', () => {
    const csv = leaderboardCsv([entry()]);
    assert.equal(csv.toLowerCase().includes('email'), false);
  });
});

describe('accent contrast guard', () => {
  test('the default cyan takes a dark foreground', () => {
    const theme = resolveAccent('#4fc3f7');
    assert.equal(theme.foreground, '#000000');
    assert.equal(theme.adjusted, false);
  });

  test('a dark accent takes a light foreground', () => {
    const theme = resolveAccent('#1a237e');
    assert.equal(theme.foreground, '#ffffff');
  });

  test('a mid-tone accent still resolves to a readable pairing', () => {
    const theme = resolveAccent('#7a7a7a');
    assert.equal(theme.adjusted, false, 'no substitution is needed — one foreground always works');
    assert.ok(meetsAA(theme.accent, theme.foreground, true));
  });

  /**
   * The guarantee the guard rests on: sweeping the whole colour space, the
   * better of near-black and white never drops below ~4.58:1. If this ever
   * fails, resolveAccent needs a real fallback — see the comment there.
   */
  test('no colour in the entire space defeats the guard', () => {
    let worst = Infinity;
    let worstHex = '';
    for (let r = 0; r < 256; r += 15) {
      for (let g = 0; g < 256; g += 15) {
        for (let b = 0; b < 256; b += 15) {
          const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
          const theme = resolveAccent(hex);
          if (theme.ratio < worst) {
            worst = theme.ratio;
            worstHex = hex;
          }
        }
      }
    }
    assert.ok(worst >= 3, `worst case ${worstHex} at ${worst}:1 fails AA-large`);
    assert.ok(worst >= 4.5, `worst case ${worstHex} at ${worst}:1 fails AA-normal`);
  });

  test('a malformed accent falls back instead of throwing', () => {
    const theme = resolveAccent('not-a-color');
    assert.equal(theme.accent, '#4fc3f7');
    assert.equal(theme.adjusted, true);
  });

  test('contrast is symmetric and matches known values', () => {
    assert.equal(contrast('#ffffff', '#000000'), 21);
    assert.equal(contrast('#000000', '#ffffff'), 21);
  });
});
