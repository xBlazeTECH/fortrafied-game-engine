import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS, isDefaultSettings, normalizeSettings } from './settings';

describe('app settings', () => {
  test('empty input yields the defaults', () => {
    assert.deepEqual(normalizeSettings({}), DEFAULT_SETTINGS);
  });

  test('null input yields the defaults rather than throwing', () => {
    assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  });

  test('accepts a sensible value', () => {
    assert.equal(normalizeSettings({ idleAbandonSeconds: 120 }).idleAbandonSeconds, 120);
  });

  /** A 2-second idle timeout would abandon a session while the player is
   *  still reading the explanation. Bounds are a booth safety rail. */
  test('clamps an idle timeout that would break the booth', () => {
    assert.equal(normalizeSettings({ idleAbandonSeconds: 2 }).idleAbandonSeconds, 15);
    assert.equal(normalizeSettings({ idleAbandonSeconds: 99999 }).idleAbandonSeconds, 600);
  });

  test('clamps the leaderboard dwell', () => {
    assert.equal(normalizeSettings({ leaderboardReturnSeconds: 1 }).leaderboardReturnSeconds, 5);
  });

  test('rejects non-numeric junk', () => {
    const s = normalizeSettings({ idleAbandonSeconds: 'soon' as unknown as number });
    assert.equal(s.idleAbandonSeconds, DEFAULT_SETTINGS.idleAbandonSeconds);
  });

  test('rejects NaN', () => {
    const s = normalizeSettings({ idleAbandonSeconds: NaN });
    assert.equal(s.idleAbandonSeconds, DEFAULT_SETTINGS.idleAbandonSeconds);
  });

  test('filters non-string entries out of hiddenGameIds', () => {
    const s = normalizeSettings({ hiddenGameIds: ['a', 5, null] as unknown as string[] });
    assert.deepEqual(s.hiddenGameIds, ['a']);
  });

  test('isDefaultSettings detects a pristine machine', () => {
    assert.equal(isDefaultSettings(DEFAULT_SETTINGS), true);
    assert.equal(isDefaultSettings({ ...DEFAULT_SETTINGS, kioskMode: false }), false);
    assert.equal(isDefaultSettings({ ...DEFAULT_SETTINGS, hiddenGameIds: ['x'] }), false);
  });
});
