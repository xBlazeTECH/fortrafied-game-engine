import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  bonusOptionsFor,
  bonusTermsFor,
  missedTells,
  selectableDiffLineIds,
  shouldRunBonus,
} from './grading';
import { diffRound, validPack } from './fixtures';
import type { GameDef, Round } from './types';

/** A Drift-style game whose bonus asks for the remaining differences. */
function diffGame(): GameDef {
  const g = validPack().game;
  g.bonus = { ...g.bonus, kind: 'diff-lines', enabled: true };
  g.vocabulary = {};
  return g;
}

function round(): Round {
  const r = diffRound() as unknown as Round;
  // dh fixture: r1 is risky, r2 is benign.
  r.answer = { primary: { lineIds: ['r1'] }, bonus: ['r2'] };
  return r;
}

describe('diff-lines bonus terms', () => {
  test('terms come from the round payload, not a game vocabulary', () => {
    const terms = bonusTermsFor(round(), diffGame());
    assert.deepEqual(terms.map((t) => t.id), ['r2']);
    assert.match(terms[0].label, /rev 4\.2/, 'the label should be the line text itself');
  });

  test('the already-answered risky line is excluded from the terms', () => {
    const terms = bonusTermsFor(round(), diffGame());
    assert.equal(terms.some((t) => t.id === 'r1'), false);
  });

  test('the whole current pane is selectable, minus the answered line', () => {
    assert.deepEqual(selectableDiffLineIds(round()), ['r2']);
  });

  /** A line that never changed is the distractor — selecting it must be
   *  possible, or the bonus would be free. */
  test('unchanged lines remain selectable so a wrong pick is possible', () => {
    const r = round();
    const payload = r.artifact.payload as { right: Array<{ id: string; text: string }> };
    payload.right.push({ id: 'r3', text: 'log drop enabled' });
    assert.deepEqual(selectableDiffLineIds(r), ['r2', 'r3']);
  });

  test('bonusOptions on the round is ignored for diff-lines', () => {
    const r = round();
    r.bonusOptions = ['nonsense'];
    assert.deepEqual(bonusOptionsFor(r, diffGame()), ['r2']);
  });

  test('other bonus kinds still read the game vocabulary', () => {
    const g = validPack().game;
    const r = validPack().game.rounds[0];
    const terms = bonusTermsFor(r, g);
    assert.ok(terms.some((t) => t.id === 'lookalike-domain'));
  });

  test('a round with no benign diffs runs no bonus', () => {
    const r = round();
    r.answer.bonus = [];
    assert.equal(shouldRunBonus(r, diffGame()), false);
  });
});

/**
 * E5.5 — the summary recap. The point of this block is the teaching: a term
 * without its description is just a scoreboard entry.
 */
describe('missed tells recap', () => {
  function phishGame(): GameDef {
    const g = validPack().game;
    g.vocabulary = {
      ...g.vocabulary,
      indicators: [
        {
          id: 'lookalike-domain',
          label: 'Lookalike Domain',
          description: 'A domain that reads like the real one at a glance.',
        },
        { id: 'urgent-language', label: 'Urgent Language', description: 'Pressure to act fast.' },
        { id: 'shortened-url', label: 'Shortened URL' },
      ],
    };
    return g;
  }

  function result(roundId: string, misses: string[], falsePositives: string[] = []) {
    return { roundId, bonus: { misses, falsePositives, skipped: false } };
  }

  test('carries each term description, not just its label', () => {
    const g = phishGame();
    const rounds = g.rounds;
    const out = missedTells(g, rounds, [result(rounds[0].id, ['lookalike-domain'])]);
    assert.equal(out.missed[0].label, 'Lookalike Domain');
    assert.match(out.missed[0].description ?? '', /reads like the real one/);
  });

  test('ranks by how often a term went wrong', () => {
    const g = phishGame();
    const rounds = g.rounds;
    const out = missedTells(g, rounds, [
      result(rounds[0].id, ['urgent-language', 'lookalike-domain']),
      result(rounds[0].id, ['urgent-language']),
    ]);
    assert.deepEqual(out.missed.map((m) => m.id), ['urgent-language', 'lookalike-domain']);
    assert.equal(out.missed[0].count, 2);
  });

  /** Missing a real tell and inventing one that was not there are different
   *  mistakes; merging them would teach the wrong lesson. */
  test('keeps false positives in their own list', () => {
    const g = phishGame();
    const rounds = g.rounds;
    const out = missedTells(g, rounds, [
      result(rounds[0].id, ['lookalike-domain'], ['shortened-url']),
    ]);
    assert.deepEqual(out.missed.map((m) => m.id), ['lookalike-domain']);
    assert.deepEqual(out.falsePositives.map((m) => m.id), ['shortened-url']);
  });

  test('a term with no description still appears', () => {
    const g = phishGame();
    const out = missedTells(g, g.rounds, [result(g.rounds[0].id, ['shortened-url'])]);
    assert.equal(out.missed[0].label, 'Shortened URL');
    assert.equal(out.missed[0].description, undefined);
  });

  test('skipped bonus phases contribute nothing', () => {
    const g = phishGame();
    const out = missedTells(g, g.rounds, [
      { roundId: g.rounds[0].id, bonus: { misses: ['urgent-language'], falsePositives: [], skipped: true } },
      { roundId: g.rounds[0].id, bonus: null },
    ]);
    assert.deepEqual(out.missed, []);
  });

  /** The earlier implementation read the shared vocabulary only, so Drift
   *  Happens — whose terms are that round's own config lines — silently
   *  showed nothing. */
  test('resolves diff-lines terms per round', () => {
    const g = diffGame();
    const r = round();
    const out = missedTells(g, [r], [result(r.id, ['r2'])]);
    assert.equal(out.missed.length, 1);
    assert.match(out.missed[0].label, /rev 4\.2/);
  });

  test('a result whose round is not in the run is ignored', () => {
    const g = phishGame();
    const out = missedTells(g, g.rounds, [result('not-a-round', ['urgent-language'])]);
    assert.deepEqual(out.missed, []);
  });

  test('the list is capped so the summary stays readable', () => {
    const g = phishGame();
    const ids = ['lookalike-domain', 'urgent-language', 'shortened-url', 'a', 'b', 'c'];
    const out = missedTells(g, g.rounds, [result(g.rounds[0].id, ids)]);
    assert.equal(out.missed.length, 4);
  });
});
