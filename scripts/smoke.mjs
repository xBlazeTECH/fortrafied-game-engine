#!/usr/bin/env node
/**
 * Booth smoke test. MVP.md M9.2–M9.5.
 *
 * Launches headless Chrome against the OFFLINE build loaded over file://,
 * plays each game to the summary screen, and reports what it saw. This is the
 * failure mode that matters most (SPEC §14) and it should never be verified
 * by hand alone.
 *
 * Drives Chrome over the DevTools Protocol using Node's built-in WebSocket —
 * no puppeteer, no dependency. Keeps the zero-dependency line.
 *
 *   node scripts/smoke.mjs [--headful] [--shots]
 */

import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'out', 'index.html');
const SHOT_DIR = path.join(ROOT, 'dist', 'smoke');

const HEADFUL = process.argv.includes('--headful');
const SHOTS = process.argv.includes('--shots');
const PORT = 9333;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  // macOS
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  // Linux / CI runners
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/opt/google/chrome/chrome',
  // Windows
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

const C = { red: '\x1b[31m', green: '\x1b[32m', dim: '\x1b[2m', bold: '\x1b[1m', reset: '\x1b[0m' };

let failures = 0;
const check = (ok, label, detail = '') => {
  if (ok) {
    console.log(`  ${C.green}✓${C.reset} ${label}`);
  } else {
    failures += 1;
    console.log(`  ${C.red}✗${C.reset} ${label}${detail ? `\n      ${C.dim}${detail}${C.reset}` : ''}`);
  }
  return ok;
};

/* ===== CDP ============================================================== */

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
      }, 15000);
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

  async shot(name) {
    if (!SHOTS) return;
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    await writeFile(path.join(SHOT_DIR, `${name}.png`), Buffer.from(data, 'base64'));
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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
      /* chrome not up yet */
    }
    await wait(250);
  }
  throw new Error('could not attach to Chrome');
}

/* ===== Page helpers ===================================================== */

/** Clicks the first element whose text matches. Returns false if not found. */
const clickByText = (session, selector, text) =>
  session.eval(`(() => {
    const els = [...document.querySelectorAll(${JSON.stringify(selector)})];
    const el = els.find(e => (e.innerText || '').trim().toLowerCase().includes(${JSON.stringify(
      text.toLowerCase(),
    )}));
    if (!el) return false;
    el.click();
    return true;
  })()`);

const clickFirst = (session, selector) =>
  session.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.click();
    return true;
  })()`);

const clickNth = (session, selector, n) =>
  session.eval(`(() => {
    const el = document.querySelectorAll(${JSON.stringify(selector)})[${n}];
    if (!el) return false;
    el.click();
    return true;
  })()`);

/** Picks the middle option. For spot-diff the risky line is almost never the
 *  first one, and the smoke test cannot know the answer — this just raises the
 *  chance of exercising the post-correct paths. */
const clickMiddle = (session, selector) =>
  session.eval(`(() => {
    const els = document.querySelectorAll(${JSON.stringify(selector)});
    if (!els.length) return false;
    els[Math.floor(els.length / 2)].click();
    return true;
  })()`);

const clickLast = (session, selector) =>
  session.eval(`(() => {
    const els = document.querySelectorAll(${JSON.stringify(selector)});
    if (!els.length) return false;
    els[els.length - 1].click();
    return true;
  })()`);

const exists = (session, selector) =>
  session.eval(`!!document.querySelector(${JSON.stringify(selector)})`);

const text = (session, selector) =>
  session.eval(`(document.querySelector(${JSON.stringify(selector)})||{}).innerText || ''`);

const countOf = (session, selector) =>
  session.eval(`document.querySelectorAll(${JSON.stringify(selector)}).length`);

/** Waits for a selector, polling. */
async function waitFor(session, selector, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await exists(session, selector)) return true;
    await wait(120);
  }
  return false;
}

/* ===== The run ========================================================== */

async function playGame(session, gameId, title) {
  console.log(`\n${C.bold}${title}${C.reset}`);

  await session.eval(`location.hash = '#/play/${gameId}'`);
  check(await waitFor(session, '.briefing'), 'briefing screen renders');
  await session.shot(`${gameId}-briefing`);

  const isDrift = gameId === 'drift-happens';
  if (isDrift) {
    check(await exists(session, '.mode-picker'), 'Normal/Expert toggle offered');
  }

  await clickByText(session, 'button', 'Start');
  check(await waitFor(session, '.hud', 6000), 'HUD appears');

  // Clear the 3-2-1 countdown.
  check(await waitFor(session, '.round-stage', 9000), 'first round renders');
  await session.shot(`${gameId}-round`);

  let rounds = 0;
  let sawBonus = false;
  let sawFeedback = false;
  let sawCorrect = false;

  for (let i = 0; i < 12; i++) {
    if (await exists(session, '.summary')) break;

    if (await exists(session, '.round-stage')) {
      // Expert mode gates the answer behind the baseline reveal.
      if (await clickByText(session, 'button', 'Show current config')) {
        await wait(200);
      }

      // The correct answer is deliberately not in the DOM while playing, so
      // the smoke test can't know it. Instead it picks the option most likely
      // to be right for the current packs — "Suspicious", "Restricted" — so
      // that the post-answer paths (bonus phase, streak, partial credit) get
      // exercised rather than always short-circuiting on a wrong answer.
      const answered =
        (await clickNth(session, '.verdict-btn:not(:disabled)', 1)) ||
        (await clickLast(session, '.classify-btn:not(:disabled)')) ||
        (await clickMiddle(session, '.code-line.is-selectable')) ||
        (await clickMiddle(session, '.table-row.is-selectable')) ||
        (await clickMiddle(session, '.hash-row.is-selectable')) ||
        (await clickFirst(session, '.mc-btn:not(:disabled)'));

      if (answered) {
        rounds += 1;
        await wait(350);
      }
    }

    if (await exists(session, '.bonus')) {
      if (!sawBonus) await session.shot(`${gameId}-bonus`);
      sawBonus = true;
      // Two shapes: chips, or (Drift's diff-lines) the artifact panes
      // themselves. Try a chip, else tap a still-selectable line.
      const picked =
        (await clickFirst(session, '.chip')) ||
        (await clickFirst(session, '.code-line.is-selectable')) ||
        (await clickFirst(session, '.table-row.is-selectable')) ||
        (await clickFirst(session, '.hash-row.is-selectable'));
      if (picked) await wait(150);
      // The primary action is labelled "Lock in N" or "Nothing to flag".
      await clickFirst(session, '.bonus-actions .btn-primary');
      await wait(300);
    }

    if (await exists(session, '.feedback')) {
      sawFeedback = true;
      if (await exists(session, '.feedback-correct')) sawCorrect = true;
      await session.shot(`${gameId}-feedback-${rounds}`);
      await clickFirst(session, '.feedback-next');
      await wait(350);
    }
  }

  check(rounds >= 3, `played ${rounds} rounds`);
  check(sawFeedback, 'feedback shown after answering');

  // The bonus phase deliberately only runs after a correct answer (SPEC §6.4),
  // and the smoke test cannot know the answers — so assert the rule, not luck.
  if (sawCorrect) {
    check(sawBonus, 'bonus phase ran after a correct answer');
  } else {
    check(!sawBonus, 'no correct answers this run, so the bonus correctly never ran');
  }

  const reachedSummary = await waitFor(session, '.summary', 6000);
  check(reachedSummary, 'reached the summary screen');

  if (reachedSummary) {
    // The initials field autofocuses, which scrolls the trust banner out of
    // frame; screenshots are for reviewing the design, so start at the top.
    await session.eval(`window.scrollTo(0, 0)`);
    await wait(120);
    await session.shot(`${gameId}-summary`);
    // The summary header is the product's trust banner: verdict left, score
    // right (DESIGNSPEC §5.2).
    const score = await text(session, '.trust-score-value');
    check(/\d/.test(score), `final score rendered (${score.trim()})`);
    const tier = (await text(session, '.trust-status')).trim();
    check(tier.length > 0, `trust banner states a verdict ("${tier}")`);
    check((await countOf(session, '.recap-dot')) >= 3, 'per-round recap rendered');

    // E5.5 — the recap must agree with what the run actually recorded. A run
    // where every bonus pick happened to be a hit correctly shows nothing, so
    // the expectation is read from the session rather than assumed.
    const expected = await session.eval(`(() => {
      const s = JSON.parse(localStorage.getItem('fge_analytics') || '[]').slice(-1)[0];
      if (!s) return null;
      const miss = new Set(), fp = new Set();
      for (const r of s.rounds) {
        for (const id of r.bonus?.misses ?? []) miss.add(id);
        for (const id of r.bonus?.falsePositives ?? []) fp.add(id);
      }
      return JSON.stringify([Math.min(miss.size, 4) + Math.min(fp.size, 3), miss.size]);
    })()`);

    if (expected) {
      const [wantItems, missCount] = JSON.parse(expected);
      const shown = await countOf(session, '.missed-item');
      check(shown === wantItems, `recap lists every wrong term (${shown} of ${wantItems})`);

      // diff-lines terms are raw config lines with no description; every
      // authored vocabulary term has one, and the description IS the teaching.
      if (missCount > 0 && gameId !== 'drift-happens') {
        const desc = (await text(session, '.missed-desc')).trim();
        check(desc.length > 10, `recap explains the term ("${desc.slice(0, 40)}…")`);
      }
    }

    // Save a score so the leaderboard has something to show.
    await session.eval(`(() => {
      const input = document.querySelector('.initials-input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, 'QA1');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await wait(150);
    await clickByText(session, '.summary-actions button', 'Save score');
    check(await waitFor(session, '.leaderboard', 6000), 'score saved and leaderboard shown');
    await session.shot(`${gameId}-leaderboard`);
  }
}

/** Dispatches a real key event through the CDP input domain — not a synthetic
 *  DOM event, so this exercises the same path a booth keyboard would. */
async function pressKey(session, key) {
  const codes = {
    '1': { code: 'Digit1', keyCode: 49, text: '1' },
    '2': { code: 'Digit2', keyCode: 50, text: '2' },
    '4': { code: 'Digit4', keyCode: 52, text: '4' },
    Enter: { code: 'Enter', keyCode: 13, text: '\r' },
    ArrowDown: { code: 'ArrowDown', keyCode: 40 },
    Escape: { code: 'Escape', keyCode: 27 },
  };
  const spec = codes[key];
  for (const type of ['keyDown', 'keyUp']) {
    await session.send('Input.dispatchKeyEvent', {
      type: type === 'keyDown' && spec.text ? 'keyDown' : type,
      key,
      code: spec.code,
      windowsVirtualKeyCode: spec.keyCode,
      nativeVirtualKeyCode: spec.keyCode,
      ...(type === 'keyDown' && spec.text ? { text: spec.text } : {}),
    });
  }
  await wait(140);
}

/**
 * M9.5 — a full game played without a pointer. Every interaction must be
 * reachable from the keyboard; this proves it rather than asserting it.
 */
async function keyboardOnlyRun(session) {
  console.log(`\n${C.bold}Keyboard-only playthrough${C.reset} ${C.dim}(Gone Phishing)${C.reset}`);

  await session.eval(`location.hash = '#/'`);
  await wait(300);
  await session.eval(`location.hash = '#/play/gone-phishing'`);
  check(await waitFor(session, '.briefing'), 'briefing reached');

  // START is autofocused, so Enter alone should begin the game.
  await pressKey(session, 'Enter');
  check(await waitFor(session, '.round-stage', 9000), 'started with Enter — no pointer used');

  let answered = 0;
  for (let i = 0; i < 14; i++) {
    if (await exists(session, '.summary')) break;

    if ((await exists(session, '.round-stage')) && !(await exists(session, '.feedback'))) {
      if (!(await exists(session, '.bonus'))) {
        await pressKey(session, '2'); // "Suspicious"
        answered += 1;
      }
    }
    if (await exists(session, '.bonus')) {
      await pressKey(session, '1'); // toggle first chip
      await pressKey(session, 'Enter'); // lock in
    }
    if (await exists(session, '.feedback')) {
      await pressKey(session, 'Enter'); // next round (button is autofocused)
    }
    await wait(200);
  }

  check(answered >= 3, `answered ${answered} rounds by keyboard`);
  check(await waitFor(session, '.summary', 6000), 'reached summary without a pointer');
}

/**
 * The admin page can persist content edits, so a bug here doesn't just break
 * one screen — it can leave a booth machine running content nobody intended.
 * The revert path matters as much as the save path.
 */
async function adminChecks(session) {
  console.log(`\n${C.bold}Admin${C.reset}`);

  await session.eval(`location.hash = '#/admin'`);
  check(await waitFor(session, '.admin'), 'admin page renders at #/admin');
  check((await countOf(session, '.admin-tab')) === 4, 'all four tabs present');

  // Aliases kept from the original two-screen design.
  await session.eval(`location.hash = '#/studio'`);
  await wait(400);
  check(
    (await text(session, '.admin-tab.is-on')).includes('Content'),
    '#/studio alias opens the Content tab',
  );

  check(await exists(session, '.admin-savebar'), 'content editor loaded');

  // Edit -> save -> verify it reaches the hub -> revert. The whole point.
  // The field is found by its label, not by the copy it happens to hold —
  // rewording a tagline in a content pack must not break the smoke test.
  await session.eval(`(() => {
    const field = [...document.querySelectorAll('.afield')]
      .find(f => f.querySelector('.afield-label')?.innerText.startsWith('Tagline'));
    const input = field?.querySelector('.afield-input');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'SMOKE TEST TAGLINE');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await wait(400);
  check((await text(session, '.admin-status')).includes('Unsaved'), 'edit marks the pack dirty');

  await clickByText(session, 'button', 'Save to this machine');
  await wait(1200);
  check(await exists(session, '.modbanner'), 'modified banner warns the machine has diverged');

  await session.eval(`location.hash = '#/'`);
  await wait(800);
  check(
    (await session.eval(
      `[...document.querySelectorAll('.game-card-tagline')].map(e => e.innerText).join('|')`,
    )).includes('SMOKE TEST TAGLINE'),
    'edited content is live on the hub',
  );

  await clickByText(session, '.modbanner-link', 'Revert');
  await wait(1200);
  check(!(await exists(session, '.modbanner')), 'revert clears the banner');
  check(
    !(await session.eval(`!!localStorage.getItem('fge_content_overrides')`)),
    'revert clears stored overrides',
  );

  // E5.4 — the toggle is the only way a booth turns sound on, and auditioning
  // must not throw on a machine that cannot play anything.
  await session.eval(
    `localStorage.setItem('fge_settings', JSON.stringify({ soundEnabled: true, soundVolume: 40 })); location.hash = '#/admin/settings'; location.reload()`,
  );
  await wait(1400);
  await session.eval(`location.hash = '#/admin/settings'`);
  await wait(600);
  await session.shot('admin-settings');
  check(await exists(session, '.admin-sound-audition'), 'sound controls offered in settings');
  check(
    await clickFirst(session, '.admin-sound-audition button'),
    'auditioning a cue does not throw',
  );

  await session.eval(`location.hash = '#/admin/diagnostics'`);
  await wait(600);
  check((await countOf(session, '.admin-src')) === 3, 'diagnostics accounts for all three packs');
}


/**
 * Sound and the streak flourish. E5.3 / E5.4.
 *
 * Headless Chrome has no speakers, so "did it play" is answered structurally:
 * AudioContext is instrumented before the app boots and the oscillators it
 * starts are counted. The important assertion is the negative one — a booth
 * that has not opted in must stay silent.
 */
async function soundAndStreakChecks(session) {
  console.log(`\n${C.bold}Sound and streak flourish${C.reset}`);

  const instrument = `(() => {
    window.__osc = 0;
    const Real = window.AudioContext;
    window.AudioContext = function () {
      const ctx = new Real();
      const create = ctx.createOscillator.bind(ctx);
      ctx.createOscillator = () => { window.__osc++; return create(); };
      return ctx;
    };
    return true;
  })()`;

  // Muted is the default, so the first pass asserts silence without touching
  // settings at all.
  await session.eval(`localStorage.removeItem('fge_settings'); location.hash = '#/'; location.reload()`);
  await wait(1200);
  await session.eval(instrument);
  await playRoundsQuickly(session);
  const mutedCount = await session.eval(`window.__osc`);
  check(Number(mutedCount) === 0, `silent by default (${mutedCount} tones)`);

  await session.eval(
    `localStorage.setItem('fge_settings', JSON.stringify({ soundEnabled: true, soundVolume: 60 })); location.reload()`,
  );
  await wait(1200);
  await session.eval(instrument);
  const streakSeen = await playRoundsQuickly(session, true);
  const count = await session.eval(`window.__osc`);
  check(Number(count) > 0, `cues play once enabled (${count} tones)`);
  check(streakSeen, 'streak flourish rendered when the multiplier rose');
}

/** Plays a few rounds of Gone Phishing, answering "Suspicious" each time so a
 *  streak actually builds. Returns whether the multiplier flourish appeared. */
async function playRoundsQuickly(session, watchStreak = false) {
  await session.eval(`location.hash = '#/play/gone-phishing'`);
  await waitFor(session, '.briefing');
  await clickByText(session, 'button', 'Start');
  await waitFor(session, '.round-stage', 9000);

  let sawFlourish = false;
  for (let i = 0; i < 6; i++) {
    if (await exists(session, '.summary')) break;
    if (await exists(session, '.round-stage')) {
      await clickNth(session, '.verdict-btn:not(:disabled)', 1);
      await wait(200);
      if (watchStreak && (await exists(session, '.hud-streak-burst'))) sawFlourish = true;
    }
    if (await exists(session, '.bonus')) {
      await clickFirst(session, '.chip');
      await clickFirst(session, '.bonus-actions .btn-primary');
      await wait(250);
      if (watchStreak && (await exists(session, '.hud-streak-burst'))) sawFlourish = true;
    }
    if (await exists(session, '.feedback')) {
      await clickFirst(session, '.feedback-next');
      await wait(250);
    }
  }
  return sawFlourish;
}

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

  const profile = await mkdir(path.join(os.tmpdir(), `fge-smoke-${Date.now()}`), {
    recursive: true,
  });

  const proc = spawn(
    chrome,
    [
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      ...(HEADFUL ? [] : ['--headless=new']),
      '--window-size=1440,1000',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-features=Translate',
      // Containerised CI runners cannot use the Chrome sandbox. Scoped to CI
      // so a developer's local run keeps it.
      ...(process.env.CI ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
      `file://${INDEX}`,
    ],
    { stdio: 'ignore' },
  );

  console.log(`${C.bold}Booth smoke test${C.reset} ${C.dim}(file://, offline build)${C.reset}`);

  let session;
  try {
    session = await connect();
    await session.send('Page.enable');
    await session.send('Runtime.enable');

    // Collect console errors — a booth machine must not be throwing.
    const consoleErrors = [];
    session.ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
      }
    });

    console.log(`\n${C.bold}Offline load${C.reset}`);
    check(await waitFor(session, '.hub'), 'hub renders from file://');
    check((await countOf(session, '.game-card')) === 3, 'all three games loaded');
    check(
      (await text(session, '.hub-privacy')).includes('Offline'),
      'runtime fetch correctly unavailable on file://',
    );
    await session.shot('hub');

    await playGame(session, 'gone-phishing', 'Gone Phishing');
    await playGame(session, 'sensitive-situation', 'Sensitive Situation');
    await playGame(session, 'drift-happens', 'Drift Happens');

    await keyboardOnlyRun(session);
    await soundAndStreakChecks(session);
    await adminChecks(session);

    console.log(`\n${C.bold}Hygiene${C.reset}`);
    check(consoleErrors.length === 0, 'no console errors', consoleErrors.slice(0, 3).join(' | '));
  } catch (e) {
    failures += 1;
    console.error(`\n${C.red}${e.stack}${C.reset}`);
  } finally {
    proc.kill();
  }

  console.log('');
  if (failures > 0) {
    console.log(`${C.red}${C.bold}${failures} check(s) failed${C.reset}`);
    process.exit(1);
  }
  console.log(`${C.green}${C.bold}All checks passed${C.reset}`);
  if (SHOTS) console.log(`${C.dim}Screenshots in dist/smoke/${C.reset}`);
}

await main();
