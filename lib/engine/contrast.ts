/**
 * Contrast guard for pack-supplied accent colors. SPEC §12.1.
 *
 * A content pack picks its own `accent`, which becomes the background of
 * primary buttons. An author who picks a mid-tone color would silently ship
 * unreadable text, so the engine computes the foreground rather than
 * hardcoding one — and falls back to a safe pairing if neither option clears
 * WCAG AA.
 */

/** True black, not the page's near-black. The two candidate ratios cross at
 *  ~4.58:1 against #000000 but only ~4.49:1 against #05070c — that last
 *  fraction is the difference between guaranteeing AA-normal for every
 *  possible accent and merely almost guaranteeing it. */
const DARK_FG = '#000000';
const LIGHT_FG = '#ffffff';
const AA_NORMAL = 4.5;
const AA_LARGE = 3;

export interface AccentTheme {
  accent: string;
  foreground: string;
  ratio: number;
  /** True when neither foreground cleared AA and we substituted. */
  adjusted: boolean;
}

/**
 * Picks the readable foreground for a pack's accent.
 *
 * Choosing between near-black and white is always sufficient: the two ratios
 * move in opposite directions as luminance rises, and they cross at ~4.58:1.
 * So the better of the two never drops below that — comfortably past AA-large
 * (3:1) and past AA-normal (4.5:1) as well. No accent colour can defeat this,
 * which is why there is no darkening fallback: it would be unreachable code.
 *
 * `adjusted` therefore signals only one thing — the pack supplied a value that
 * isn't a colour at all, and the engine substituted its default.
 */
export function resolveAccent(accent: string): AccentTheme {
  const rgb = parseHex(accent);
  if (!rgb) {
    return {
      accent: '#4fc3f7',
      foreground: DARK_FG,
      ratio: contrast('#4fc3f7', DARK_FG),
      adjusted: true,
    };
  }

  const onDark = contrast(accent, DARK_FG);
  const onLight = contrast(accent, LIGHT_FG);

  return onDark >= onLight
    ? { accent, foreground: DARK_FG, ratio: onDark, adjusted: false }
    : { accent, foreground: LIGHT_FG, ratio: onLight, adjusted: false };
}

export function contrast(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return round2((hi + 0.05) / (lo + 0.05));
}

export function meetsAA(a: string, b: string, large = false): boolean {
  return contrast(a, b) >= (large ? AA_LARGE : AA_NORMAL);
}

/* ===== internals ========================================================= */

function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
