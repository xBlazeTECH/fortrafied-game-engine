/**
 * Minimal QR encoder — byte mode, ECC level M, versions 1–6.
 *
 * Written rather than imported to hold the zero-runtime-dependency line
 * (SPEC §4). Versions 1–6 cover any short URL, and stopping at 6 means no
 * version-information block is needed, which removes a whole class of bugs.
 *
 * Booth attendees WILL scan these, so the payload must always be inert —
 * validation refuses anything that isn't an approved demo URL (see
 * `assertInertPayload`). A QR in a phishing game that resolves to a real
 * lure would be indefensible.
 */

/* ===== GF(256) ========================================================== */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d; // primitive polynomial for QR
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

/** Generator polynomial for `degree` error-correction codewords. */
export function rsGenerator(degree: number): Uint8Array {
  let poly = Uint8Array.from([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

export function rsEncode(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen);
  const buf = new Uint8Array(data.length + ecLen);
  buf.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = buf[i];
    if (coef === 0) continue;
    for (let j = 0; j < gen.length; j++) buf[i + j] ^= gfMul(gen[j], coef);
  }
  return buf.slice(data.length);
}

/* ===== Version tables (ECC level M) ====================================== */

interface VersionSpec {
  /** EC codewords per block. */
  ec: number;
  /** [blockCount, dataCodewordsPerBlock] for each group. */
  groups: Array<[number, number]>;
  /** Alignment pattern centre coordinates. */
  align: number[];
}

const VERSIONS: Record<number, VersionSpec> = {
  1: { ec: 10, groups: [[1, 16]], align: [] },
  2: { ec: 16, groups: [[1, 28]], align: [6, 18] },
  3: { ec: 26, groups: [[1, 44]], align: [6, 22] },
  4: { ec: 18, groups: [[2, 32]], align: [6, 26] },
  5: { ec: 24, groups: [[2, 43]], align: [6, 30] },
  6: { ec: 16, groups: [[4, 27]], align: [6, 34] },
};

const ECC_M_BITS = 0b00;

function dataCapacity(version: number): number {
  return VERSIONS[version].groups.reduce((n, [blocks, per]) => n + blocks * per, 0);
}

function sizeOf(version: number): number {
  return version * 4 + 17;
}

/* ===== Encoding ========================================================== */

export interface QrCode {
  size: number;
  version: number;
  /** Row-major; true = dark. */
  modules: boolean[][];
}

export function encodeQr(text: string): QrCode {
  const bytes = new TextEncoder().encode(text);

  const version = pickVersion(bytes.length);
  const spec = VERSIONS[version];
  const capacity = dataCapacity(version);

  /* ---- bit stream ---- */
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };

  push(0b0100, 4); // byte mode
  push(bytes.length, 8); // versions 1–9 use an 8-bit count in byte mode
  for (const b of bytes) push(b, 8);

  // Terminator, then pad to a byte boundary, then alternating pad bytes.
  const capacityBits = capacity * 8;
  for (let i = 0; i < 4 && bits.length < capacityBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    dataCodewords.push(bits.slice(i, i + 8).reduce((n, b) => (n << 1) | b, 0));
  }
  const PAD = [0xec, 0x11];
  for (let i = 0; dataCodewords.length < capacity; i++) dataCodewords.push(PAD[i % 2]);

  /* ---- split into blocks, compute ECC, interleave ---- */
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const [blockCount, perBlock] of spec.groups) {
    for (let b = 0; b < blockCount; b++) {
      const block = Uint8Array.from(dataCodewords.slice(offset, offset + perBlock));
      offset += perBlock;
      dataBlocks.push(block);
      ecBlocks.push(rsEncode(block, spec.ec));
    }
  }

  const interleaved: number[] = [];
  const maxData = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxData; i++) {
    for (const block of dataBlocks) if (i < block.length) interleaved.push(block[i]);
  }
  for (let i = 0; i < spec.ec; i++) {
    for (const block of ecBlocks) interleaved.push(block[i]);
  }

  /* ---- matrix ---- */
  const size = sizeOf(version);
  const modules: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array<boolean | null>(size).fill(null),
  );

  placeFunctionPatterns(modules, version, size, spec.align);
  placeData(modules, interleaved, size);

  // Try every mask, keep the least-penalised — the standard selection rule.
  let best: boolean[][] | null = null;
  let bestPenalty = Infinity;
  let bestMask = 0;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyMask(modules, mask, size, version, spec.align);
    const penalty = penaltyScore(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      best = candidate;
      bestMask = mask;
    }
  }

  const final = best!;
  placeFormatInfo(final, bestMask, size);

  return { size, version, modules: final };
}

function pickVersion(byteLength: number): number {
  for (let v = 1; v <= 6; v++) {
    // 4 bits mode + 8 bits count + payload
    if (dataCapacity(v) * 8 >= 4 + 8 + byteLength * 8) return v;
  }
  throw new Error(
    `QR payload of ${byteLength} bytes exceeds version 6 capacity. Use a shorter URL.`,
  );
}

/* ===== Matrix construction =============================================== */

function placeFunctionPatterns(
  m: (boolean | null)[][],
  version: number,
  size: number,
  align: number[],
): void {
  const finder = (row: number, col: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const inRing = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inRing &&
          ((r === 0 || r === 6 || c === 0 || c === 6) ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        m[rr][cc] = dark;
      }
    }
  };

  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);

  // Timing patterns.
  for (let i = 8; i < size - 8; i++) {
    m[6][i] = i % 2 === 0;
    m[i][6] = i % 2 === 0;
  }

  // Alignment patterns, skipping those that would collide with a finder.
  for (const r of align) {
    for (const c of align) {
      const nearFinder =
        (r <= 8 && c <= 8) || (r <= 8 && c >= size - 9) || (r >= size - 9 && c <= 8);
      if (nearFinder) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          m[r + dr][c + dc] =
            Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
        }
      }
    }
  }

  // Dark module — always set, always at this position.
  m[size - 8][8] = true;

  // Reserve the format-information areas so data placement skips them.
  for (let i = 0; i < 9; i++) {
    if (m[8][i] === null) m[8][i] = false;
    if (m[i][8] === null) m[i][8] = false;
  }
  for (let i = 0; i < 8; i++) {
    if (m[8][size - 1 - i] === null) m[8][size - 1 - i] = false;
    if (m[size - 1 - i][8] === null) m[size - 1 - i][8] = false;
  }
}

/** True where a module belongs to a function pattern and must not be masked. */
function buildReserved(size: number, version: number, align: number[]): boolean[][] {
  const r = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const mark = (row: number, col: number, h: number, w: number) => {
    for (let i = 0; i < h; i++)
      for (let j = 0; j < w; j++) {
        const rr = row + i;
        const cc = col + j;
        if (rr >= 0 && rr < size && cc >= 0 && cc < size) r[rr][cc] = true;
      }
  };

  mark(0, 0, 9, 9);
  mark(0, size - 8, 9, 8);
  mark(size - 8, 0, 8, 9);
  for (let i = 0; i < size; i++) {
    r[6][i] = true;
    r[i][6] = true;
  }
  for (const a of align) {
    for (const b of align) {
      const nearFinder =
        (a <= 8 && b <= 8) || (a <= 8 && b >= size - 9) || (a >= size - 9 && b <= 8);
      if (!nearFinder) mark(a - 2, b - 2, 5, 5);
    }
  }
  return r;
}

function placeData(m: (boolean | null)[][], codewords: number[], size: number): void {
  let bitIndex = 0;
  const nextBit = (): boolean => {
    const byte = codewords[bitIndex >>> 3];
    const bit = byte === undefined ? 0 : (byte >>> (7 - (bitIndex & 7))) & 1;
    bitIndex++;
    return bit === 1;
  };

  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // skip the vertical timing column
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (const col of [right, right - 1]) {
        if (m[row][col] === null) m[row][col] = nextBit();
      }
    }
    upward = !upward;
  }
}

const MASKS: Array<(r: number, c: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function applyMask(
  m: (boolean | null)[][],
  mask: number,
  size: number,
  version: number,
  align: number[],
): boolean[][] {
  const reserved = buildReserved(size, version, align);
  const fn = MASKS[mask];
  return m.map((row, r) =>
    row.map((cell, c) => {
      const value = cell === null ? false : cell;
      return reserved[r][c] ? value : value !== fn(r, c);
    }),
  );
}

/** BCH(15,5) format information, computed rather than tabulated. */
export function formatBits(eccBits: number, mask: number): number {
  const data = (eccBits << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

function placeFormatInfo(m: boolean[][], mask: number, size: number): void {
  const bits = formatBits(ECC_M_BITS, mask);
  const bit = (i: number) => ((bits >>> i) & 1) === 1;

  for (let i = 0; i <= 5; i++) m[8][i] = bit(i);
  m[8][7] = bit(6);
  m[8][8] = bit(7);
  m[7][8] = bit(8);
  for (let i = 9; i <= 14; i++) m[14 - i][8] = bit(i);

  for (let i = 0; i <= 7; i++) m[size - 1 - i][8] = bit(i);
  for (let i = 8; i <= 14; i++) m[8][size - 15 + i] = bit(i);

  m[size - 8][8] = true; // dark module
}

/* ===== Mask penalty ====================================================== */

export function penaltyScore(m: boolean[][], size: number): number {
  let score = 0;

  // Rule 1 — runs of five or more.
  for (let i = 0; i < size; i++) {
    for (const line of [m[i], m.map((row) => row[i])]) {
      let run = 1;
      for (let j = 1; j < size; j++) {
        if (line[j] === line[j - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else run = 1;
      }
    }
  }

  // Rule 2 — 2x2 blocks of one colour.
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
  }

  // Rule 3 — finder-like 1:1:3:1:1 patterns.
  const PATTERN = [true, false, true, true, true, false, true];
  const matches = (line: boolean[], at: number): boolean => {
    for (let i = 0; i < 7; i++) if (line[at + i] !== PATTERN[i]) return false;
    const before = line.slice(Math.max(0, at - 4), at);
    const after = line.slice(at + 7, at + 11);
    const clear = (arr: boolean[]) => arr.length >= 4 && arr.every((v) => !v);
    return clear(before) || clear(after);
  };
  for (let i = 0; i < size; i++) {
    const row = m[i];
    const col = m.map((r) => r[i]);
    for (let j = 0; j + 7 <= size; j++) {
      if (matches(row, j)) score += 40;
      if (matches(col, j)) score += 40;
    }
  }

  // Rule 4 — deviation from an even light/dark split.
  const dark = m.flat().filter(Boolean).length;
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;

  return score;
}

/* ===== Safety =========================================================== */

/**
 * Booth attendees scan these. A QR in a phishing game must never resolve to
 * anything that looks like a real lure, so payloads are restricted to an
 * allowlist rather than trusted from content.
 */
const INERT_HOSTS = ['fortrafied.com', 'www.fortrafied.com', 'example.com'];

export function isInertPayload(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    return INERT_HOSTS.includes(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function assertInertPayload(value: string): string {
  if (isInertPayload(value)) return value;
  console.warn(
    `[fge] refusing to encode a QR for '${value}' — payloads are limited to ${INERT_HOSTS.join(', ')}`,
  );
  return 'https://fortrafied.com/qr-demo';
}

/** Renders to an SVG path string — no canvas, no image files. */
export function qrToPath(code: QrCode): string {
  const parts: string[] = [];
  for (let r = 0; r < code.size; r++) {
    for (let c = 0; c < code.size; c++) {
      if (code.modules[r][c]) parts.push(`M${c} ${r}h1v1h-1z`);
    }
  }
  return parts.join('');
}
