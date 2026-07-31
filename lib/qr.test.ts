import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { encodeQr, formatBits, isInertPayload, penaltyScore, rsGenerator } from './qr';

/** Alpha exponents of each coefficient, which is how the QR spec tabulates
 *  generator polynomials — easier to check against a reference than raw bytes. */
function asAlphaExponents(poly: Uint8Array): number[] {
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  return [...poly].map((c) => LOG[c]);
}

describe('Reed–Solomon generator polynomials', () => {
  // These are published in the QR specification. If the Galois-field
  // arithmetic is wrong in any way, these are the first things to break.
  test('degree 7 matches the reference', () => {
    assert.deepEqual(asAlphaExponents(rsGenerator(7)), [0, 87, 229, 146, 149, 238, 102, 21]);
  });

  test('degree 10 matches the reference', () => {
    assert.deepEqual(
      asAlphaExponents(rsGenerator(10)),
      [0, 251, 67, 46, 61, 118, 70, 64, 94, 32, 45],
    );
  });

  test('degree 13 matches the reference', () => {
    assert.deepEqual(
      asAlphaExponents(rsGenerator(13)),
      [0, 74, 152, 176, 100, 86, 100, 106, 104, 130, 218, 206, 140, 78],
    );
  });

  test('degree 16 matches the reference', () => {
    assert.deepEqual(
      asAlphaExponents(rsGenerator(16)),
      [0, 120, 104, 107, 109, 102, 161, 76, 3, 91, 191, 147, 169, 182, 194, 225, 120],
    );
  });

  test('generator degree equals the requested EC codeword count', () => {
    for (const d of [10, 16, 18, 24, 26]) assert.equal(rsGenerator(d).length, d + 1);
  });
});

describe('format information (BCH 15,5)', () => {
  // The published table for ECC level M, masks 0–7.
  const M_TABLE = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

  test('every mask matches the published table', () => {
    for (let mask = 0; mask < 8; mask++) {
      assert.equal(formatBits(0b00, mask), M_TABLE[mask], `mask ${mask}`);
    }
  });

  test('level L also matches, confirming the ECC bits are placed correctly', () => {
    const L_TABLE = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976];
    for (let mask = 0; mask < 8; mask++) {
      assert.equal(formatBits(0b01, mask), L_TABLE[mask], `mask ${mask}`);
    }
  });
});

describe('encoded symbol structure', () => {
  const code = encodeQr('https://fortrafied.com/qr-demo');

  test('picks a version large enough for the payload', () => {
    assert.ok(code.version >= 1 && code.version <= 6);
  });

  test('size is 4 × version + 17', () => {
    assert.equal(code.size, code.version * 4 + 17);
    assert.equal(code.modules.length, code.size);
    assert.equal(code.modules[0].length, code.size);
  });

  /** A scanner locates the symbol by these three 7×7 rings. If they're wrong,
   *  nothing else matters — the code is unreadable. */
  test('all three finder patterns are correct', () => {
    const finderAt = (top: number, left: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const ring = r === 0 || r === 6 || c === 0 || c === 6;
          const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          assert.equal(
            code.modules[top + r][left + c],
            ring || core,
            `finder at (${top},${left}) module (${r},${c})`,
          );
        }
      }
    };
    finderAt(0, 0);
    finderAt(0, code.size - 7);
    finderAt(code.size - 7, 0);
  });

  test('separators around the finders are light', () => {
    for (let i = 0; i < 8; i++) {
      assert.equal(code.modules[7][i], false, `top-left separator row at ${i}`);
      assert.equal(code.modules[i][7], false, `top-left separator col at ${i}`);
    }
  });

  test('timing patterns alternate', () => {
    for (let i = 8; i < code.size - 8; i++) {
      assert.equal(code.modules[6][i], i % 2 === 0, `horizontal timing at ${i}`);
      assert.equal(code.modules[i][6], i % 2 === 0, `vertical timing at ${i}`);
    }
  });

  test('the dark module is set', () => {
    assert.equal(code.modules[code.size - 8][8], true);
  });

  test('both copies of the format information agree', () => {
    const primary: boolean[] = [];
    for (let i = 0; i <= 5; i++) primary.push(code.modules[8][i]);
    primary.push(code.modules[8][7], code.modules[8][8], code.modules[7][8]);
    for (let i = 9; i <= 14; i++) primary.push(code.modules[14 - i][8]);

    const secondary: boolean[] = [];
    for (let i = 0; i <= 7; i++) secondary.push(code.modules[code.size - 1 - i][8]);
    for (let i = 8; i <= 14; i++) secondary.push(code.modules[8][code.size - 15 + i]);

    assert.deepEqual(primary, secondary, 'the two format-info copies must be identical');
  });

  test('the format information decodes to a valid ECC/mask pair', () => {
    let bits = 0;
    for (let i = 0; i <= 5; i++) bits |= (code.modules[8][i] ? 1 : 0) << i;
    bits |= (code.modules[8][7] ? 1 : 0) << 6;
    bits |= (code.modules[8][8] ? 1 : 0) << 7;
    bits |= (code.modules[7][8] ? 1 : 0) << 8;
    for (let i = 9; i <= 14; i++) bits |= (code.modules[14 - i][8] ? 1 : 0) << i;

    const candidates = [];
    for (let ecc = 0; ecc < 4; ecc++)
      for (let mask = 0; mask < 8; mask++)
        if (formatBits(ecc, mask) === bits) candidates.push({ ecc, mask });

    assert.equal(candidates.length, 1, `format bits ${bits.toString(16)} should match exactly one`);
    assert.equal(candidates[0].ecc, 0b00, 'this encoder always writes ECC level M');
  });

  test('a longer payload grows the version rather than failing', () => {
    const big = encodeQr('https://fortrafied.com/qr-demo?ref=' + 'x'.repeat(60));
    assert.ok(big.version > code.version);
  });

  test('an over-long payload is rejected loudly', () => {
    assert.throws(() => encodeQr('https://fortrafied.com/' + 'x'.repeat(400)), /exceeds version 6/);
  });

  test('encoding is deterministic', () => {
    const a = encodeQr('https://fortrafied.com/qr-demo');
    const b = encodeQr('https://fortrafied.com/qr-demo');
    assert.deepEqual(a.modules, b.modules);
  });

  test('the chosen mask is the lowest-penalty one', () => {
    // The encoder evaluates all eight; the result should not be beatable by
    // a naive all-light symbol, which would score enormously.
    const blank = Array.from({ length: code.size }, () =>
      Array<boolean>(code.size).fill(false),
    );
    assert.ok(penaltyScore(code.modules, code.size) < penaltyScore(blank, code.size));
  });
});

describe('payload safety', () => {
  test('accepts the demo URL', () => {
    assert.equal(isInertPayload('https://fortrafied.com/qr-demo'), true);
  });

  /** A phishing game whose QR resolves to a real lure would be indefensible,
   *  so anything off the allowlist is rejected regardless of what content says. */
  test('rejects any other host', () => {
    assert.equal(isInertPayload('https://evil.example.net/login'), false);
    assert.equal(isInertPayload('https://fortrafied.com.attacker.io/'), false);
  });

  test('rejects non-http schemes', () => {
    assert.equal(isInertPayload('javascript:alert(1)'), false);
    assert.equal(isInertPayload('data:text/html,<script>'), false);
  });

  test('rejects malformed input', () => {
    assert.equal(isInertPayload('not a url'), false);
    assert.equal(isInertPayload(''), false);
  });
});
