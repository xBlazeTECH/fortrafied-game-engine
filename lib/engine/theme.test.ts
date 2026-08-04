import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { contrast, meetsAA, resolveAccent } from './contrast';

/**
 * The theme's contrast claims, checked against the real stylesheet.
 *
 * DESIGNSPEC §8 publishes a ratio for every colour carried over from the
 * Fortra references. A published number nobody re-measures is a number that
 * quietly goes stale the first time someone nudges a token, so these read the
 * values straight out of globals.css rather than restating them here.
 *
 * The two pairs the reference itself gets wrong — white on the suspicious and
 * trusted banner fills — are asserted to *fail*, so the divergence in
 * DESIGNSPEC §7.4 stays honest if anyone is ever tempted to "fix" it back.
 */

const css = readFileSync(new URL('../../app/globals.css', import.meta.url), 'utf8');

function token(name: string): string {
  const m = css.match(new RegExp(`\\n\\s*--${name}:\\s*(#[0-9a-fA-F]{6});`));
  assert.ok(m, `--${name} is not defined as a hex literal in globals.css`);
  return m![1];
}

const BG = () => token('bg');
const SURFACE = () => token('surface');

describe('theme tokens', () => {
  test('every surface is defined', () => {
    for (const name of ['bg', 'bg-deep', 'surface', 'surface-2', 'surface-3', 'border', 'border-2']) {
      assert.match(token(name), /^#[0-9a-f]{6}$/i);
    }
  });

  /** Text hierarchy in this design is carried by colour, so every step of the
   *  ramp has to stay legible — a muted step that slips below AA silently
   *  removes information rather than de-emphasising it. */
  test('the whole text ramp clears AA on the page background', () => {
    for (const name of ['text', 'text-hi', 'text-muted', 'text-dim', 'text-faint']) {
      const ratio = contrast(token(name), BG());
      assert.ok(meetsAA(token(name), BG()), `--${name} is ${ratio.toFixed(2)}:1 on --bg`);
    }
  });

  test('field labels stay legible on a card, not just on the page', () => {
    assert.ok(meetsAA(token('text-dim'), SURFACE()));
    assert.ok(meetsAA(token('text-muted'), SURFACE()));
  });

  test('accents clear AA on both the page and a card', () => {
    for (const name of ['accent', 'accent-hi']) {
      assert.ok(meetsAA(token(name), BG()), `--${name} on --bg`);
      assert.ok(meetsAA(token(name), SURFACE()), `--${name} on --surface`);
    }
  });

  /** The wordmark only ever sits on the teal topbar. */
  test('the wordmark clears AA on the topbar it lives on', () => {
    assert.ok(meetsAA(token('brand-cyan'), token('brand-teal')));
    assert.ok(meetsAA('#ffffff', token('brand-teal')));
  });

  test('status colours clear AA as text on the page', () => {
    for (const name of ['good', 'warn', 'bad', 'good-fg', 'bad-fg']) {
      const ratio = contrast(token(name), BG());
      assert.ok(meetsAA(token(name), BG()), `--${name} is ${ratio.toFixed(2)}:1 on --bg`);
    }
  });

  describe('trust banner foreground — DESIGNSPEC §7.4', () => {
    /** The reference hardcodes #fff on all three fills. Two of them fail, and
     *  one of those is the state this game shows most often. */
    test('white on the reference fills fails, which is why it is not used', () => {
      assert.ok(contrast('#ffffff', token('warn')) < 4.5, 'white on --warn should fail AA');
      assert.ok(contrast('#ffffff', token('good')) < 4.5, 'white on --good should fail AA');
    });

    test('black on all three fills passes, which is what is used instead', () => {
      for (const name of ['good', 'warn', 'bad']) {
        const ratio = contrast('#000000', token(name));
        assert.ok(ratio >= 4.5, `black on --${name} is ${ratio.toFixed(2)}:1`);
      }
    });
  });

  /** Per-game accents were re-picked into the Fortra family (DESIGNSPEC §7.5).
   *  The contrast guard has to still clear them without adjustment, or the
   *  colour a content author chose is not the colour the booth shows. */
  test('the shipped game accents need no adjustment from the contrast guard', () => {
    for (const accent of ['#6fe0c0', '#e08a3c', '#5fd0d0']) {
      const theme = resolveAccent(accent);
      assert.equal(theme.accent, accent, `${accent} was altered`);
      assert.equal(theme.adjusted, false, `${accent} needed adjusting`);
      assert.ok(theme.ratio >= 4.5, `${accent} is ${theme.ratio.toFixed(2)}:1 against its foreground`);
    }
  });

  /**
   * DESIGNSPEC §4: there is not one box-shadow in any of the three
   * references, so Fortra product chrome has none either.
   *
   * Artifact renderers are exempt and named individually, because they
   * deliberately imitate *other* vendors' surfaces — a Word document, an iOS
   * lock screen, a printed card. Those surfaces really do have shadows, and
   * flattening them would make the mockups less convincing, which is the
   * opposite of the point. Same pattern as the CSS token lint's exempt list:
   * few, explicit, each with a reason.
   */
  test('Fortra product chrome carries no drop shadows', () => {
    const ARTIFACT_EXEMPT = new Set([
      '.artifact', // a light document/email card floating on the dark page
      '.mfa-phone', // an iOS lock-screen mock
      '.qr-card', // a printed card
    ]);

    const offenders: string[] = [];
    for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
      const selector = m[1].trim().split('\n').pop()!.trim();
      for (const decl of m[2].matchAll(/(?<!text-)box-shadow:\s*([^;]+);/g)) {
        const value = decl[1].trim();
        if (value === 'none') continue;
        // A ring or spread pulse has no offset; only an offset casts a shadow.
        if (/^0\s+0\s/.test(value)) continue;
        if (ARTIFACT_EXEMPT.has(selector)) continue;
        offenders.push(`${selector} { box-shadow: ${value} }`);
      }
    }
    assert.deepEqual(offenders, [], offenders.join(' | '));
  });
});
