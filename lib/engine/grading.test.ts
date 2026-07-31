import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { bonusOptionsFor, bonusTermsFor, selectableDiffLineIds, shouldRunBonus } from './grading';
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
