# Fortrafied Game Engine — MVP Task List

**Goal:** a working, demoable prototype of all three games — thin in content, complete in architecture.
**Companion docs:** [SPEC.md](SPEC.md) (design authority) · [ENHANCEMENTS.md](ENHANCEMENTS.md) (post-MVP)

### Definition of done

A booth machine can run all three games end to end, offline, with a leaderboard — and adding a fourth artifact renderer or a fiftieth round requires **no engine changes**.

### Scope rules

- **3 artifact renderers per game.** The seam must be proven, not the catalog filled.
- **~5 rounds per pack.** Enough to play a full run; not the authored pool.
- Every interface that will grow later ships with its **registry and validation in place** — the scaling work is adding files, never refactoring.
- Task IDs (`M1.3`) are stable. New MVP work appends; it never renumbers.
- ✂️ marks the **cut line** in a component — items below it are the first thing to drop if the schedule slips.

---

## Components

| # | Component | Depends on | Why it's in the MVP |
|---|---|---|---|
| [M0](#m0--bootstrap--the-file-spike) | Bootstrap & the `file://` spike | — | Settles the highest-risk assumption in the spec before anything is built on it |
| [M1](#m1--content-pack-layer) | Content pack layer | M0 | Types and validation are the contract every later component codes against |
| [M2](#m2--engine-core) | Engine core | M1 | Pure, testable logic — reducer, timer, scoring, storage |
| [M3](#m3--interaction-layer-axis-1) | Interaction layer (axis 1) | M2 | The 3 graded interactions + the shared bonus phase |
| [M4](#m4--artifact-layer-axis-2) | Artifact layer (axis 2) | M1 | 9 renderers, 3 per game, proving reuse across games |
| [M5](#m5--app-shell--screens) | App shell & screens | M2, M3, M4 | Router, hub, HUD, feedback, summary — the playable surface |
| [M6](#m6--leaderboard--data) | Leaderboard & data | M2 | Initials, scores, opt-in capture, purge |
| [M7](#m7--starter-content) | Starter content | M1, M3, M4 | Three thin but real packs |
| [M8](#m8--offline--booth-readiness) | Offline & booth readiness | M5 | The zip, the launcher, the reset behavior |
| [M9](#m9--qa--launch-gate) | QA & launch gate | all | The checklist that says it's actually done |

---

## M0 — Bootstrap & the `file://` spike

> Do this first and completely. [SPEC §9.1](SPEC.md) names relative asset paths as the highest-risk assumption in the project; everything downstream assumes it's settled.

- [x] **M0.1** — `npm init`, install Next, `react@19`, `react-dom@19`, TypeScript 5.7.3. Zero runtime deps beyond these. **Pinned `next@15.5.22`, not the main site's 15.1.10** — 15.1.10 carries a critical dev-server advisory (SPEC §9.1).
- [x] **M0.2** — `next.config.ts` with `output: 'export'`, `basePath: process.env.PAGES_BASE_PATH`, and an `OFFLINE_BUILD` gate for the `file://` target.
- [x] **M0.3** — `tsconfig.json` with `strict: true`, `resolveJsonModule: true`, `@/*` path alias.
- [x] **M0.4** — `app/layout.tsx`, `app/page.tsx`, `app/globals.css` with the §4.2 design tokens as CSS custom properties.
- [x] **M0.5** — Hash router (`lib/router.ts`, `lib/useRoute.ts`, `AppRouter.tsx`): `hashchange` subscription, unknown → `#/`, hydration-safe.
- [x] **M0.6** — 🔴 **THE SPIKE — PASSED.** Relative `./_next/*` refs, React hydrates, CSS applies, hash nav + deep links + unknown-hash fallback all work from `file://` (headless Chrome, macOS). Safari + Windows deferred to M9.2.
- [x] **M0.7** — Verdict recorded in SPEC §9.1 with the results table and the version-divergence rationale.
- [x] **M0.8** — `.gitignore`, `README.md`.
- [x] **M0.9** — GitHub Actions workflow; gates `validate` and `test` **before** build. *(Green-deploy confirmation pending first push — no git remote yet.)*

**Exit:** a built export routes correctly when double-clicked, *and* the same commit deploys to Pages.

---

## M1 — Content pack layer

> The contract. Write these types before writing anything that consumes them.

- [x] **M1.1** — `lib/engine/types.ts`: full type surface (SPEC §6.2–6.6), plus `DiffPayload`/`DiffMarker` for spot-diff.
- [x] **M1.2** — `lib/engine/schema.ts` — `validatePack()` with path-prefixed errors, split into **errors** (reject) and **warnings** (load anyway).
- [x] **M1.3** — Validation rules: required fields, kebab-case ids, `interaction` exists (hard fail), `renderer` exists (warn only).
- [x] **M1.4** — Validation rules: every vocabulary id referenced by `answer.bonus` / `bonusOptions` is defined.
- [x] **M1.5** — Validation rules: `answer.bonus` ⊆ `bonusOptions` (unwinnable check); distractor minimum; unique round ids; `roundCount` ≤ pool; contiguous classification ranks; spot-diff line-id integrity; benign-diff warning.
- [x] **M1.6** — `lib/engine/loader.ts` — bundled build-time import via `content/index.ts` (the `file://` baseline).
- [x] **M1.7** — Loader: runtime `fetch('content/manifest.json')` overlay, merge-by-id with higher semver winning, silent fallback on failure.
- [x] **M1.8** — Loader resilience: invalid packs are skipped into `problems[]`; remaining games still play.
- [x] **M1.9** — `scripts/validate-packs.mjs` + `npm run validate`, wired into CI before build. Also cross-checks `content/` against `public/content/manifest.json` so the two deployment targets can't drift apart.
- [x] **M1.10** — `scripts/ts-hooks.mjs` — Node resolve hooks for extensionless + `@/*` imports, so tests and the validator run the engine's TypeScript directly with no build step. *(Added during M1; not in the original plan.)*
- [x] **M1.11** — `lib/engine/schema.test.ts` — 30 tests, one per validation rule, asserting the exact message text.

**Exit:** an intentionally broken fixture pack produces readable errors and fails CI; a valid one loads in both modes.

---

## M2 — Engine core

> Pure and synchronous. No DOM, no React. This is where the test coverage lives.

- [x] **M2.1** — `lib/engine/session.ts` — `SessionState`, action union, pure reducer, selectors.
- [x] **M2.2** — Phase transitions: `idle → briefing → countdown → playing → bonus → feedback → (loop | summary)`.
- [x] **M2.3** — Round drawing: seeded shuffle (`mulberry32`), `roundCount` slice, `difficultyRamp` applied **after** the slice so the whole pool is still sampled.
- [x] **M2.4** — Answer handling: submit, timeout, streak update/reset, lives, `RoundResult` accumulation.
- [x] **M2.5** — **Bonus bypass** — 6 dedicated tests asserting byte-identical score, streak, pacing, and result shape with the bonus off.
- [x] **M2.6** — `lib/engine/timer.ts` — rAF clock with timestamp deltas and a `maxDeltaMs` clamp, so a slept screen doesn't instantly time the player out.
- [x] **M2.7** — `lib/engine/scoring.ts` — `scoreRound()`: base × difficulty × partial + speed, × streak × expert, − penalties, floor.
- [x] **M2.8** — Scoring: `scoreBonus()` — hits × points − FPs × penalty, `requireAll` and `floorAtZero`. No speed, no streak.
- [x] **M2.9** — Scoring: upward-only classification credit, with the full 4×4 credit matrix asserted in one test.
- [x] **M2.10** — `lib/engine/storage.ts` — `fge_*` namespace, write-probe guard (Safari private mode), corrupt-data recovery, `purgeAll()`.
- [x] **M2.11** — Test harness: `node:test` + native type stripping via `scripts/ts-hooks.mjs`. **No `tsx` dependency needed** — dev deps stay at four.
- [x] **M2.12** — **122 tests passing** across schema, scoring, and session.
- [x] **M2.13** — `lib/engine/grading.ts` — pure per-interaction grading, split from the React components so the reducer stays DOM-free. *(Added during M2; not in the original plan.)*
- [x] **M2.14** — Gameplay rule settled and specced: the bonus phase runs **only** after an answered, credit-earning primary. SPEC §6.4. *(Surfaced by a failing test.)*

**Exit:** `npm test` green; a hardcoded 3-round fixture plays to completion through the reducer with no UI at all.

---

## M3 — Interaction layer (axis 1)

> Few, graded, and where all correctness logic lives.

- [x] **M3.1** — `app/interactions/types.ts` — `InteractionModule`, `InteractionProps` (SPEC §8.3).
- [x] **M3.2** — `app/interactions/registry.ts` — id → module map; unknown id is a hard validation failure.
- [x] **M3.3** — `verdict.tsx` — two full-width buttons (Legitimate / Suspicious), keyboard `1`/`2`, `gradePrimary`, `validate`.
- [x] **M3.4** — `classify.tsx` — 4 ranked level buttons with tap-to-expand definitions, upward-only grading, `validate`.
- [x] **M3.5** — `spotDiff.tsx` — selectable-row model, `gradePrimary` against `answer.primary.lineIds`, `validate` (requires ≥1 risky and ≥1 benign diff).
- [x] **M3.6** — `components/BonusPhase.tsx` — shared chip picker driving all three bonus kinds; multi-select for indicators/data-types, single-select for severity.
- [x] **M3.7** — Bonus phase: own short clock, skip button, auto-advance on timeout; **replaces** the reveal dwell rather than extending the round.
- [x] **M3.8** — `gradeBonus()` — hits / misses / false positives, shared across all three kinds.
- [x] **M3.9** — Keyboard paths for every interaction: `1`–`4` select, `Space`/`Enter` advance, `Esc` abandons.
- [x] **M3.10** — `multipleChoice.tsx` generic fallback (only needed once a Drift round can't localize to a line).

**Exit:** each interaction grades correctly in unit tests and is fully operable without a mouse.

---

## M4 — Artifact layer (axis 2)

> Presentational only. No grading, no answer knowledge. Three per game to prove the seam scales.

- [x] **M4.1** — `app/artifacts/types.ts` — `ArtifactProps` incl. the optional line-selection contract used only by `spot-diff`.
- [x] **M4.2** — `app/artifacts/registry.ts` — renderer id → component; **unknown renderer degrades** to a generic monospace view with a console warning.
- [x] **M4.3** — `components/MetadataPanel.tsx` — shared collapsible drawer for properties / labels / markings, with `suspect` highlighting in feedback.
- [x] **M4.4** — `comms/EmailView.tsx` — header block, body, links, attachments; `chrome: microsoft | google`. **Used by Gone Phishing *and* Sensitive Situation** — the reuse proof.
- [x] **M4.5** — `comms/SmsView.tsx` — iOS-style bubbles, sender number, timestamp.
- [x] **M4.6** — `comms/MfaPushView.tsx` — Approve/Deny sheet, app name, location, request count.
- [x] **M4.7** — `docs/DocView.tsx` — page canvas, header/footer markings, ribbon chrome (`microsoft` | `google`).
- [x] **M4.8** — `docs/SheetView.tsx` — column headers, cell grid, tabs.
- [x] **M4.9** — `config/CodePaneView.tsx` — **selectable rows with ≥64px hit height**, monospace, flavor-based syntax coloring (`ini`, `yaml`, `firewall` at MVP), `↑`/`↓`/`Enter` navigation, synced scroll between panes.
- [x] **M4.10** — `config/TablePaneView.tsx` — selectable rows in table form (AD group membership, ACLs).
- [x] **M4.11** — `config/HashPaneView.tsx` — path / expected hash / actual hash rows with mismatch styling.
- [ ] **M4.12** — Every renderer legible at 1080p from ~4 feet and recognizable in under a second. **Partly done:** verified at 1440×1000 in headless capture; the real 4-feet check needs booth hardware (see E9.6).

**Exit:** 9 renderers, each swappable into its interaction with no code change to the interaction.

---

## M5 — App shell & screens

- [x] **M5.1** — `AppRouter.tsx` — full route table: `#/`, `#/play/:gameId`, `#/summary`, `#/leaderboard`. Unknown game ids redirect rather than stranding on a blank screen.
- [x] **M5.2** — `HubScreen.tsx` — one card per loaded game, per-game accent stripe, best-score badge. Full-bleed kiosk, no site chrome.
- [x] **M5.3** — Per-game accent via CSS custom property with a **contrast guard** (`lib/engine/contrast.ts`) — proven by a full colour-space sweep to clear AA-normal for every possible accent.
- [x] **M5.4** — `BriefingScreen.tsx` — title, howToPlay bullets, START, and the Drift Normal/Expert toggle.
- [x] **M5.5** — `GameShell.tsx` — timer with warn state, live score, streak + multiplier, round progress.
- [x] **M5.6** — 3-2-1 countdown before the first round.
- [x] **M5.7** — `RoundStage.tsx` — composes artifact + interaction; honours `ownsArtifact` so spot-diff isn't drawn twice.
- [x] **M5.8** — `FeedbackBar.tsx` — icon **and** word (never colour alone), explanation, bonus hits/misses/false-positives, indicators.
- [x] **M5.9** — Feedback names the over-classification rule when it fires.
- [x] **M5.10** — `SummaryScreen.tsx` — score, accuracy, best streak, bonus total, per-round recap, most-missed tells, initials entry.
- [x] **M5.11** — Drift **Expert mode** — sequential panes, untimed baseline review, clock starts on reveal, `expertMultiplier` applied.
- [x] **M5.12** — Global: Esc quits, every screen routes back to `#/`.
- [x] **M5.13** — `app/globals.css` — ~1,100 lines covering every screen, artifact chrome, and both registries. *(Added during M5.)*

**Exit:** all three games playable start to finish in a browser.

---

## M6 — Leaderboard & data

> Decision 3 stores attendee PII locally. Purge ships **with** capture, not after it.

- [x] **M6.1** — `lib/engine/leaderboard.ts` — entries, ranking (score ↓ → duration ↑ → createdAt ↑), 500-entry trim so a multi-day booth can't hit quota.
- [x] **M6.2** — 3-char initials entry — arcade styling, A–Z 0–9, normalised and padded.
- [x] **M6.3** — Optional email field: opt-in checkbox, never pre-filled, never required, with the visible disclosure.
- [x] **M6.4** — `LeaderboardScreen.tsx` — top 10, initials only, just-set entry highlighted, auto-returns to the hub after 20s.
- [x] **M6.5** — Filters by game and by Drift mode.
- [x] **M6.6** — **Purge** — `purgeAll()` clears every `fge_*` key including ones no longer written. *(Wired to the staff panel in E6.1; callable today.)*
- [x] **M6.7** — Corrupt storage is discarded and reinitialised; Safari private-mode writes are detected via a probe.

**Exit:** a full session persists, ranks, displays, and can be wiped in one action.

---

## M7 — Starter content

> ~5 rounds each. Real artifacts, real explanations — thin pools, not thin quality.

- [x] **M7.1** — `content/gone-phishing.json` — config + 14-term indicator vocabulary.
- [x] **M7.2** — 5 rounds across `email`, `sms`, `mfa-push` — including a genuinely alarming legitimate Microsoft alert and a legitimate HR mail with an attachment, both with `bonus: []`.
- [x] **M7.3** — SPF/DKIM/DMARC/Return-Path evidence in `artifact.metadata` on four of five rounds.
- [x] **M7.4** — `content/sensitive-situation.json` — 4 ranked classifications with in-game definitions, 7-term data-type vocabulary.
- [x] **M7.5** — 5 rounds across `doc`, `sheet`, `email` — **4 carry `suspect` metadata**, including an over-labelled press release and an unlabelled ITAR document.
- [x] **M7.6** — `content/variants/sensitive-situation-classify-only.json` — same rounds, `bonus.enabled: false`. **The bonus answers are left in the data on purpose**: switching the feature off must be a config change, not a re-authoring job. Validated by CI.
- [x] **M7.7** — `content/drift-happens.json` — config + severity vocabulary.
- [x] **M7.8** — 5 rounds across `code-pane` (firewall/yaml/iam-policy), `table-pane`, `hash-pane` — every round carries benign diffs alongside exactly one risky change.
- [x] **M7.9** — `public/content/manifest.json` + pack copies; the validator cross-checks the two targets.
- [x] **M7.10** — All 6 pack files pass `npm run validate` with zero warnings. *(Practitioner review still outstanding — see note below.)*

**Exit:** three packs load, play, and survive a security-literate read-through.

---

## M8 — Offline & booth readiness

- [x] **M8.1** — `scripts/package-offline.mjs` → `dist/fortrafied-game-engine-0.1.0.zip` (0.3 MB).
- [x] **M8.2** — `start-booth.command` + `start-booth.bat` — auto-picks a free port, opens the browser, falls back through python3/npx.
- [x] **M8.3** — `BOOTH-README.txt` — launching, the "where does my email go?" answer, end-of-event wipe, adding packs.
- [x] **M8.4** — Idle watchdog (`useIdleWatchdog`) abandons to `#/` after 90s of no input — excludes the summary, where someone may be typing.
- [x] **M8.5** — Leaderboard auto-returns to the hub after 20s.
- [x] **M8.6** — All interactive targets ≥64px, including diff rows. *(Verified in CSS; real touchscreen check is M9/E9.6.)*
- [x] **M8.7** — `KioskControls` — fullscreen toggle and suppressed context menu. Right-click still works inside inputs and artifacts so staff can paste and practitioners can select header text.

**Exit:** the zip runs on a clean machine with no network and no toolchain.

---

## M9 — QA & launch gate

- [x] **M9.1** — `npm test` 151 passing · `npm run validate` clean · both builds clean · `tsc --noEmit` clean.
- [ ] **M9.2** — 🔴 **`file://` double-click smoke test.** **macOS/Chrome: PASSING and automated** (`npm run smoke` — all three games offline, keyboard-only run, zero console errors). **Hosted HTTP path also verified live.** **Windows and Safari still outstanding** — no machine available here. Run before any event.
- [x] **M9.3** — Full playthrough of each game — automated in `scripts/smoke.mjs`, all three reach summary and save a score.
- [x] **M9.4** — Drift Expert mode covered by reducer tests; smoke test exercises the baseline-reveal gate.
- [x] **M9.5** — Keyboard-only playthrough — automated in `scripts/smoke.mjs` using real CDP key events. Start, answer, bonus, advance, and summary all reachable with no pointer.
- [x] **M9.6** — Contrast guard verified by sweeping the entire RGB space; the worst-case accent still clears AA-normal. `resolveAccent` has no unreachable fallback branch.
- [x] **M9.7** — Zero network requests at runtime — the smoke test runs entirely from `file://` with no server.
- [ ] **M9.8** — 30-minute unattended soak. Not run. The idle watchdog (M8.4) and leaderboard auto-return (M8.5) are the mechanisms it would exercise.
- [x] **M9.9** — **Pages deploy verified live** at https://fortrafied.com/fortrafied-game-engine/ — hub loads all three games, runtime pack fetch succeeds (not the bundled fallback), a Drift round renders and accepts an answer, zero HTTP failures, zero console errors.
- [ ] **M9.10** — Walk-up test with someone who hasn't seen the games. Needs a human; the single highest-value unchecked item on this list.

**Exit:** MVP shippable to a booth.

---

## Deliberately not in the MVP

Each of these has a home in [ENHANCEMENTS.md](ENHANCEMENTS.md):

Studio pack loader · full staff panel (PIN, CSV export, diagnostics) · attract loop · sound · QR generation · the remaining ~10 artifact renderers · Gauntlet mode · hints · full WCAG AA audit · the complete ~54-round content pools.
