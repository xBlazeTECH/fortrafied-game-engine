import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { isSoundSupported, playCue, type SoundCue } from './sound';
import { DEFAULT_SETTINGS, normalizeSettings } from './settings';

/**
 * Sound is synthesised, so there are no audio assets to check and no decoding
 * to test. What matters is that it stays optional and inaudible-by-default,
 * and that a browser without Web Audio degrades to silence rather than an
 * exception thrown in the middle of a round.
 */
describe('sound', () => {
  test('does nothing, and throws nothing, without a window', () => {
    // Node has no `window`, which is exactly the shape of a locked-down
    // kiosk profile with audio disabled.
    assert.equal(isSoundSupported(), false);
    const cues: SoundCue[] = [
      'correct',
      'partial',
      'wrong',
      'timeout',
      'bonus',
      'streak',
      'start',
      'finish',
    ];
    for (const cue of cues) {
      assert.doesNotThrow(() => playCue(cue));
    }
  });

  test('an unknown cue is a no-op, not a crash', () => {
    assert.doesNotThrow(() => playCue('nope' as SoundCue));
  });

  /** An expo hall is loud and the next booth is three metres away. */
  test('is muted by default', () => {
    assert.equal(DEFAULT_SETTINGS.soundEnabled, false);
  });

  test('volume is clamped to 0-100', () => {
    assert.equal(normalizeSettings({ soundVolume: 900 }).soundVolume, 100);
    assert.equal(normalizeSettings({ soundVolume: -40 }).soundVolume, 0);
    assert.equal(normalizeSettings({ soundVolume: 35 }).soundVolume, 35);
  });

  test('a non-numeric volume falls back to the default', () => {
    assert.equal(
      normalizeSettings({ soundVolume: 'loud' as unknown as number }).soundVolume,
      DEFAULT_SETTINGS.soundVolume,
    );
  });
});
