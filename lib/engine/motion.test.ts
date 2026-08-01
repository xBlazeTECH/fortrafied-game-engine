import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

/**
 * The motion module is React-hook based, so the hooks themselves need a DOM.
 * What IS worth testing without one is the easing maths the score roll-up
 * depends on — an easing curve that overshoots or fails to land exactly on
 * the target would show a booth crowd the wrong final score.
 */
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function frameValue(from: number, to: number, t: number): number {
  return Math.round(from + (to - from) * easeOutCubic(t));
}

describe('score roll-up easing', () => {
  test('starts exactly at the previous score', () => {
    assert.equal(frameValue(100, 250, 0), 100);
  });

  /** The number a crowd reads at the end must be the real score, not a
   *  rounding artefact of the animation. */
  test('lands exactly on the target', () => {
    assert.equal(frameValue(100, 250, 1), 250);
    assert.equal(frameValue(0, 1337, 1), 1337);
  });

  test('never overshoots', () => {
    for (let i = 0; i <= 100; i++) {
      const v = frameValue(100, 250, i / 100);
      assert.ok(v >= 100 && v <= 250, `frame ${i} produced ${v}`);
    }
  });

  test('is front-loaded, so the gain reads immediately', () => {
    // A quarter of the way through, more than half the distance is covered.
    assert.ok(easeOutCubic(0.25) > 0.5);
  });

  test('handles a decreasing score without inverting', () => {
    for (let i = 0; i <= 100; i++) {
      const v = frameValue(500, 200, i / 100);
      assert.ok(v <= 500 && v >= 200, `frame ${i} produced ${v}`);
    }
    assert.equal(frameValue(500, 200, 1), 200);
  });

  test('a zero-delta change is a no-op', () => {
    assert.equal(frameValue(340, 340, 0.5), 340);
  });
});
