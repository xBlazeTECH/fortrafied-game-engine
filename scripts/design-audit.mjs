#!/usr/bin/env node
/**
 * Design audit.
 *
 * A screenshot at one size tells you what one person on one monitor sees. A
 * booth gets whatever the venue supplies — a 1080p panel on a stand, a
 * borrowed laptop, occasionally a portrait screen — and the failures that
 * embarrass you (a clipped CTA, two panels a few pixels out of line, a row of
 * numbers that collide at a narrower width) are exactly the ones a single
 * capture hides.
 *
 * So this walks every screen at several viewports and *measures* the layout
 * instead of looking at it:
 *
 *   - horizontal overflow (the page must never scroll sideways)
 *   - overlapping text (two elements sharing pixels is always a bug)
 *   - ragged content edges (stacked blocks in one column that don't share a
 *     left/right edge — the thing you see as "misaligned divs")
 *   - clipped text (scrollWidth beyond clientWidth on a non-scrolling box)
 *   - touch targets under the kiosk minimum
 *   - text too small to read across a booth
 *
 * Screenshots are still written, one per screen per viewport, because some
 * things only a human can judge.
 *
 *   node scripts/design-audit.mjs [--shots] [--headful]
 */

import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'out', 'index.html');
const SHOT_DIR = path.join(ROOT, 'dist', 'design');

const HEADFUL = process.argv.includes('--headful');
const SHOTS = process.argv.includes('--shots');
const PORT = 9334;

/**
 * What a booth actually gets handed. The 1080p panel is the design target;
 * the rest are the machines that turn up when the panel doesn't.
 */
const VIEWPORTS = [
  { name: 'booth-1080p', width: 1920, height: 1080, dsf: 1 },
  { name: 'laptop', width: 1440, height: 900, dsf: 1 },
  { name: 'small-laptop', width: 1280, height: 720, dsf: 1 },
  { name: 'portrait', width: 1080, height: 1920, dsf: 1 },
  { name: 'tablet', width: 820, height: 1180, dsf: 1 },
];

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/opt/google/chrome/chrome',
].filter(Boolean);

const C = {
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
  reset: '\x1b[0m',
};

const findings = [];
const report = (severity, screen, viewport, message) => {
  findings.push({ severity, screen, viewport, message });
};

/* ===== CDP ============================================================== */

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class Session {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data);
      const resolver = this.pending.get(msg.id);
      if (resolver) {
        this.pending.delete(msg.id);
        msg.error ? resolver.reject(new Error(msg.error.message)) : resolver.resolve(msg.result);
      }
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`${method} timed out`));
      }, 20000);
    });
  }

  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }

  async viewport({ width, height, dsf }) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: dsf,
      mobile: false,
    });
  }

  async shot(name) {
    if (!SHOTS) return;
    const { data } = await this.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: true,
    });
    await writeFile(path.join(SHOT_DIR, `${name}.png`), Buffer.from(data, 'base64'));
  }
}

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          ws.addEventListener('open', resolve, { once: true });
          ws.addEventListener('error', reject, { once: true });
        });
        return new Session(ws);
      }
    } catch {
      /* not up yet */
    }
    await wait(250);
  }
  throw new Error('could not attach to Chrome');
}

/* ===== The measurements =================================================
 * All of these run inside the page. They are deliberately conservative: a
 * design audit that cries wolf gets ignored, and an ignored audit is worse
 * than none.
 * ======================================================================== */

const PROBE = `(() => {
  const out = { overflow: null, overlaps: [], ragged: [], clipped: [], small: [], tiny: [] };
  const vw = document.documentElement.clientWidth;

  // --- 1. Horizontal overflow -------------------------------------------
  if (document.documentElement.scrollWidth > vw + 1) {
    const wide = [...document.querySelectorAll('body *')]
      .map(el => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.right > vw + 1 || r.left < -1))
      .sort((a, b) => (b.r.right - b.r.left) - (a.r.right - a.r.left))
      .slice(0, 3)
      .map(({ el, r }) => el.className + ' @ ' + Math.round(r.left) + '..' + Math.round(r.right));
    out.overflow = { scrollWidth: document.documentElement.scrollWidth, vw, wide };
  }

  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };

  const label = (el) => {
    const cls = (el.className || '').toString().trim().split(/\\s+/)[0];
    return (cls ? '.' + cls : el.tagName.toLowerCase());
  };

  // --- 2. Overlapping text ----------------------------------------------
  // Only leaf elements carrying their own text, so a parent containing a
  // child is never reported. Elements taken out of flow are exempt: fixed and
  // absolute overlays sit on top by design, and a *sticky* header is supposed
  // to have content scroll beneath it -- reporting that would bury the real
  // findings under a hundred false ones.
  const outOfFlow = (el) => {
    for (let p = el; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.position === 'fixed' || s.position === 'absolute' || s.position === 'sticky') return true;
      if (p.getAttribute && p.getAttribute('aria-hidden') === 'true') return true;
    }
    return false;
  };

  const leaves = [...document.querySelectorAll('body *')].filter(el => {
    if (!visible(el)) return false;
    if (el.children.length > 0) return false;
    if (!(el.textContent || '').trim()) return false;
    return !outOfFlow(el);
  });

  /**
   * Rect intersection alone is not evidence of a visual overlap: a line
   * scrolled out of a max-height pane still reports a rect where the pane is
   * not painting it. So a candidate pair is confirmed by hit-testing the
   * centre of the intersection -- if both elements are genuinely painted
   * there, the browser returns both.
   */
  const bothPaintedAt = (a, b, x, y) => {
    const stack = document.elementsFromPoint(x, y);
    const hits = (el) => stack.some(s => s === el || el.contains(s) || s.contains(el));
    return hits(a) && hits(b);
  };

  const collide = (elA, elB) => {
    const a = elA.getBoundingClientRect();
    const b = elB.getBoundingClientRect();
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    // 4px of slop absorbs line-box rounding.
    if (ox <= 4 || oy <= 4) return null;
    const cx = (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2;
    const cy = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2;
    if (cx < 0 || cy < 0 || cx > vw || cy > document.documentElement.clientHeight) return null;
    if (!bothPaintedAt(elA, elB, cx, cy)) return null;
    return Math.round(ox) + '×' + Math.round(oy) + 'px';
  };

  for (let i = 0; i < leaves.length; i++) {
    for (let j = i + 1; j < leaves.length; j++) {
      const size = collide(leaves[i], leaves[j]);
      if (size) out.overlaps.push(label(leaves[i]) + ' ×' + label(leaves[j]) + ' (' + size + ')');
    }
  }
  out.overlaps = [...new Set(out.overlaps)].slice(0, 8);

  // --- 2b. Overlays colliding with their own chrome ----------------------
  // The exemption above is right for content, wrong for an overlay that
  // collides with the panel it belongs to: a score pop landing on top of the
  // word SCORE is a defect, and it is invisible to the flow-based check.
  const overlays = [...document.querySelectorAll('body *')].filter(el => {
    if (!visible(el)) return false;
    // A watermark's entire job is to sit across the text beneath it.
    if (/watermark/i.test(el.className || '')) return false;
    const s = getComputedStyle(el);
    return s.position === 'absolute' && (el.textContent || '').trim();
  });
  for (const overlay of overlays) {
    let host = overlay.parentElement;
    while (host && getComputedStyle(host).position === 'static') host = host.parentElement;
    if (!host) continue;
    const a = overlay.getBoundingClientRect();
    for (const sib of host.querySelectorAll('*')) {
      if (sib === overlay || overlay.contains(sib) || sib.contains(overlay)) continue;
      if (!visible(sib) || sib.children.length || !(sib.textContent || '').trim()) continue;
      if (getComputedStyle(sib).position !== 'static') continue;
      const b = sib.getBoundingClientRect();
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 4 && oy > 4) {
        out.overlaps.push('overlay ' + label(overlay) + ' lands on ' + label(sib) +
          ' (' + Math.round(ox) + '×' + Math.round(oy) + 'px)');
      }
      void a;
    }
  }
  out.overlaps = [...new Set(out.overlaps)].slice(0, 8);

  // --- 3. Ragged content edges ------------------------------------------
  // Direct children of a stacking container that should share an edge but
  // don't. This is the "misaligned divs" failure: three blocks in one column
  // at three different widths reads as sloppy even when nothing is broken.
  for (const container of document.querySelectorAll('.screen, .round-stage, .summary, .admin-stack')) {
    const kids = [...container.children].filter(visible);
    if (kids.length < 2) continue;
    const boxes = kids
      // Out-of-flow children have their own coordinate system; including them
      // makes every centred column look ragged.
      .filter(el => getComputedStyle(el).position === 'static' || getComputedStyle(el).position === 'relative')
      .map(el => ({ el, r: el.getBoundingClientRect() }))
      // Full-bleed blocks are a deliberate device, not a mistake.
      .filter(({ r }) => r.width < vw - 2);
    if (boxes.length < 2) continue;

    const lefts = boxes.map(b => Math.round(b.r.left));
    const rights = boxes.map(b => Math.round(b.r.right));
    const centred = boxes.every(b => Math.abs((b.r.left + b.r.right) / 2 - vw / 2) < 3);
    const spreadL = Math.max(...lefts) - Math.min(...lefts);
    const spreadR = Math.max(...rights) - Math.min(...rights);

    // A centred column with varying widths is a deliberate rhythm; a column
    // whose blocks are neither centred nor edge-aligned is not.
    if (!centred && (spreadL > 8 || spreadR > 8)) {
      out.ragged.push(label(container) + ' children span left ' +
        Math.min(...lefts) + '..' + Math.max(...lefts) + ', right ' +
        Math.min(...rights) + '..' + Math.max(...rights) +
        ' [' + boxes.map(b => label(b.el)).join(', ') + ']');
    }
  }
  out.ragged = [...new Set(out.ragged)].slice(0, 6);

  // --- 4. Clipped text ---------------------------------------------------
  // Content wider than its box is only a defect if nothing can scroll it. A
  // spreadsheet row overflowing inside a pane that scrolls horizontally is
  // the artifact behaving like a real spreadsheet.
  const scrollableX = (el) => {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'auto' || s.overflowX === 'scroll') return true;
      if (s.overflow === 'auto' || s.overflow === 'scroll') return true;
    }
    return false;
  };

  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    if (el.ownerSVGElement || el.tagName === 'svg') continue;
    const s = getComputedStyle(el);
    if (s.textOverflow === 'ellipsis') continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && !scrollableX(el)) {
      out.clipped.push(label(el) + ' (' + el.scrollWidth + ' in ' + el.clientWidth + 'px)');
    }
  }
  out.clipped = [...new Set(out.clipped)].slice(0, 6);

  // --- 5. Touch targets and legibility -----------------------------------
  for (const el of document.querySelectorAll('button, a, input, [role="button"]')) {
    if (!visible(el)) continue;
    // A checkbox inside a <label> is hit by tapping the label, so the label is
    // the target that has to clear 44px.
    const target = el.closest('label') || el;
    const r = target.getBoundingClientRect();
    if (r.height < 44) out.small.push(label(target) + ' ' + Math.round(r.height) + 'px tall');
  }
  out.small = [...new Set(out.small)].slice(0, 6);

  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || el.children.length) continue;
    if (!(el.textContent || '').trim()) continue;
    // SVG text is sized in user units scaled by the viewBox, so a CSS pixel
    // reading says nothing about how large it renders.
    if (el.ownerSVGElement || el.tagName === 'svg') continue;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (px < 12) out.tiny.push(label(el) + ' ' + px + 'px');
  }
  out.tiny = [...new Set(out.tiny)].slice(0, 6);

  return out;
})()`;

async function probe(session, screen, viewport) {
  const r = await session.eval(PROBE);

  if (r.overflow) {
    report(
      'error',
      screen,
      viewport,
      `page scrolls sideways (${r.overflow.scrollWidth} > ${r.overflow.vw}) — ${r.overflow.wide.join('; ')}`,
    );
  }
  for (const o of r.overlaps) report('error', screen, viewport, `overlapping text: ${o}`);
  for (const o of r.ragged) report('warn', screen, viewport, `ragged edges: ${o}`);
  for (const o of r.clipped) report('warn', screen, viewport, `clipped: ${o}`);
  for (const o of r.small) report('warn', screen, viewport, `touch target under 44px: ${o}`);
  for (const o of r.tiny) report('warn', screen, viewport, `text under 12px: ${o}`);
}

/* ===== Screen drivers =================================================== */

const exists = (s, sel) => s.eval(`!!document.querySelector(${JSON.stringify(sel)})`);
const clickFirst = (s, sel) =>
  s.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.click(); return true; })()`);
const clickNth = (s, sel, n) =>
  s.eval(`(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${n}]; if (!e) return false; e.click(); return true; })()`);

async function waitFor(session, selector, timeoutMs = 9000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await exists(session, selector)) return true;
    await wait(120);
  }
  return false;
}

/** Walks one game far enough to see a round, the bonus, feedback, and the summary. */
async function auditGame(session, gameId, viewport) {
  await session.eval(`location.hash = '#/play/${gameId}'`);
  if (!(await waitFor(session, '.briefing'))) return;
  await wait(250);
  await probe(session, `${gameId}/briefing`, viewport.name);
  await session.shot(`${viewport.name}--${gameId}-briefing`);

  await clickFirst(session, '.briefing-start');
  if (!(await waitFor(session, '.round-stage'))) return;
  await wait(300);
  await probe(session, `${gameId}/round`, viewport.name);
  await session.shot(`${viewport.name}--${gameId}-round`);

  let sawBonus = false;
  let sawFeedback = false;

  for (let i = 0; i < 8 && !(sawBonus && sawFeedback); i++) {
    if (await exists(session, '.summary')) break;

    if (await exists(session, '.round-stage')) {
      if (await exists(session, '.diff-expert-cta')) await clickFirst(session, '.diff-expert-cta .btn');
      await wait(150);
      await (clickNth(session, '.verdict-btn:not(:disabled)', 1)
        .then((ok) => ok || clickNth(session, '.classify-btn:not(:disabled)', 3))
        .then((ok) => ok || clickNth(session, '.code-line.is-selectable', 1))
        .then((ok) => ok || clickNth(session, '.table-row.is-selectable', 1))
        .then((ok) => ok || clickNth(session, '.hash-row.is-selectable', 1))
        .then((ok) => ok || clickFirst(session, '.mc-btn:not(:disabled)')));
      await wait(400);
    }

    if (!sawBonus && (await exists(session, '.bonus'))) {
      sawBonus = true;
      await clickFirst(session, '.chip');
      await wait(200);
      await probe(session, `${gameId}/bonus`, viewport.name);
      await session.shot(`${viewport.name}--${gameId}-bonus`);
      await clickFirst(session, '.bonus-actions .btn-primary');
      await wait(350);
    } else if (await exists(session, '.bonus')) {
      await clickFirst(session, '.bonus-actions .btn-primary');
      await wait(350);
    }

    if (await exists(session, '.feedback')) {
      if (!sawFeedback) {
        sawFeedback = true;
        await wait(950); // let the verdict flash clear so it isn't read as an overlap
        await probe(session, `${gameId}/feedback`, viewport.name);
        await session.shot(`${viewport.name}--${gameId}-feedback`);
      }
      await clickFirst(session, '.feedback-next');
      await wait(350);
    }
  }

  // Run out the rest of the session to reach the summary.
  for (let i = 0; i < 14; i++) {
    if (await exists(session, '.summary')) break;
    if (await exists(session, '.diff-expert-cta')) await clickFirst(session, '.diff-expert-cta .btn');
    await clickNth(session, '.verdict-btn:not(:disabled)', 1);
    await clickNth(session, '.classify-btn:not(:disabled)', 3);
    await clickNth(session, '.code-line.is-selectable', 1);
    await clickNth(session, '.table-row.is-selectable', 1);
    await clickNth(session, '.hash-row.is-selectable', 1);
    await clickFirst(session, '.mc-btn:not(:disabled)');
    await wait(250);
    await clickFirst(session, '.bonus-actions .btn-primary');
    await wait(250);
    await clickFirst(session, '.feedback-next');
    await wait(300);
  }

  if (await waitFor(session, '.summary', 4000)) {
    await session.eval(`window.scrollTo(0, 0); document.activeElement && document.activeElement.blur()`);
    await wait(250);
    await probe(session, `${gameId}/summary`, viewport.name);
    await session.shot(`${viewport.name}--${gameId}-summary`);
  }
}

async function auditStatic(session, viewport) {
  const screens = [
    ['hub', '#/', '.hub'],
    ['leaderboard', '#/leaderboard', '.leaderboard'],
    ['admin-ops', '#/admin', '.admin-body'],
    ['admin-content', '#/admin/content', '.admin-body'],
    ['admin-settings', '#/admin/settings', '.admin-body'],
    ['admin-diagnostics', '#/admin/diagnostics', '.admin-body'],
    ['gallery', '#/gallery', '.gallery'],
  ];
  for (const [name, hash, sel] of screens) {
    await session.eval(`location.hash = ${JSON.stringify(hash)}`);
    if (!(await waitFor(session, sel, 6000))) {
      report('warn', name, viewport.name, `never rendered ${sel}`);
      continue;
    }
    await wait(300);
    await probe(session, name, viewport.name);
    await session.shot(`${viewport.name}--${name}`);
  }
}

/* ===== Main ============================================================= */

async function main() {
  if (!existsSync(INDEX)) {
    console.error(`${C.red}out/index.html not found — run: npm run build:offline${C.reset}`);
    process.exit(1);
  }
  const chrome = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!chrome) {
    console.error(`${C.red}No Chrome found. Set CHROME_PATH.${C.reset}`);
    process.exit(1);
  }
  if (SHOTS) {
    await rm(SHOT_DIR, { recursive: true, force: true });
    await mkdir(SHOT_DIR, { recursive: true });
  }

  const profile = path.join(os.tmpdir(), `fge-design-${Date.now()}`);
  const proc = spawn(
    chrome,
    [
      HEADFUL ? '--auto-open-devtools-for-tabs' : '--headless=new',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--allow-file-access-from-files',
      '--force-device-scale-factor=1',
      `file://${INDEX}`,
    ],
    { stdio: 'ignore' },
  );

  console.log(
    `${C.bold}Design audit${C.reset} ${C.dim}(${VIEWPORTS.length} viewports, file://)${C.reset}`,
  );

  try {
    const session = await connect();
    await session.send('Page.enable');
    await session.send('Runtime.enable');

    for (const vp of VIEWPORTS) {
      console.log(`\n${C.bold}${vp.name}${C.reset} ${C.dim}${vp.width}×${vp.height}${C.reset}`);
      await session.viewport(vp);
      // Settings persist per profile, so start every viewport from a clean slate.
      await session.eval(`localStorage.clear(); location.hash = '#/'; location.reload()`);
      await wait(1400);

      const before = findings.length;
      await auditStatic(session, vp);
      for (const g of ['gone-phishing', 'sensitive-situation', 'drift-happens']) {
        await auditGame(session, g, vp);
      }
      const found = findings.length - before;
      console.log(
        found === 0
          ? `  ${C.green}clean${C.reset}`
          : `  ${found} finding${found === 1 ? '' : 's'}`,
      );
    }
  } catch (e) {
    console.error(`\n${C.red}${e.stack}${C.reset}`);
    process.exitCode = 1;
  } finally {
    proc.kill();
  }

  // --- Report -----------------------------------------------------------
  const errors = findings.filter((f) => f.severity === 'error');
  const warns = findings.filter((f) => f.severity === 'warn');

  const group = (list) => {
    const byMessage = new Map();
    for (const f of list) {
      const key = `${f.screen} :: ${f.message}`;
      if (!byMessage.has(key)) byMessage.set(key, []);
      byMessage.get(key).push(f.viewport);
    }
    return byMessage;
  };

  const print = (title, list, colour) => {
    if (list.length === 0) return;
    console.log(`\n${colour}${C.bold}${title}${C.reset}`);
    for (const [key, vps] of group(list)) {
      const [screen, message] = key.split(' :: ');
      const where = vps.length === VIEWPORTS.length ? 'all viewports' : vps.join(', ');
      console.log(`  ${colour}•${C.reset} ${C.bold}${screen}${C.reset} — ${message}`);
      console.log(`    ${C.dim}${where}${C.reset}`);
    }
  };

  print(`${errors.length} error(s)`, errors, C.red);
  print(`${warns.length} warning(s)`, warns, C.yellow);

  if (findings.length === 0) {
    console.log(`\n${C.green}${C.bold}No layout defects found.${C.reset}`);
  }
  if (SHOTS) console.log(`\n${C.dim}Screenshots in dist/design/${C.reset}`);

  if (errors.length > 0) process.exitCode = 1;
}

main();
