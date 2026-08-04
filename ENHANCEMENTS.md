# Fortrafied Game Engine — Enhancements Task List

**Goal:** everything that turns a working prototype into a booth-grade product.
**Companion docs:** [SPEC.md](SPEC.md) (design authority) · [MVP.md](MVP.md) (prerequisite)

### How to read this

- Sections mirror [MVP.md](MVP.md) component-for-component, so `E4` extends `M4`.
- Task IDs (`E4.7`) are stable and never renumber.
- **Priority** — 🥇 do next (materially improves the booth experience) · 🥈 valuable, not urgent · 🥉 nice to have.
- Nothing here blocks a first booth outing. If time is short, **E7 content volume beats everything else** — the engine is done long before the content is.

---

## Components

| # | Component | Extends | Theme |
|---|---|---|---|
| [E0](#e0--platform--tooling) | Platform & tooling | M0 | CI depth, versioning, developer speed |
| [E1](#e1--content-pack-layer) | Content pack layer | M1 | Schema v2, authoring ergonomics, the Studio |
| [E2](#e2--engine-core) | Engine core | M2 | Richer modes, adaptive difficulty, analytics-free insight |
| [E3](#e3--interaction-layer) | Interaction layer | M3 | New interactions, hints, richer bonus behavior |
| [E4](#e4--artifact-layer) | Artifact layer | M4 | The remaining ~10 renderers, chrome fidelity, QR |
| [E5](#e5--app-shell--screens) | App shell & screens | M5 | Attract loop, polish, motion, sound |
| [E6](#e6--leaderboard--data) | Leaderboard & data | M6 | Full staff panel, exports, retention discipline |
| [E7](#e7--content-depth) | Content depth | M7 | Full pools, review process, seasonal packs |
| [E8](#e8--booth-operations) | Booth operations | M8 | Kiosk hardening, multi-machine, event kit |
| [E9](#e9--quality--accessibility) | Quality & accessibility | M9 | Full WCAG AA, soak testing, localization |
| [E10](#e10--new-game-modes) | New game modes | — | Gauntlet, head-to-head, and the fourth game |

---

## E0 — Platform & tooling

- [x] 🥈 **E0.1** — **PR workflow** (`.github/workflows/pr.yml`) — runs every gate, then uploads the **offline bundle** and gameplay screenshots as downloadable artifacts and posts/updates a single PR comment with a content summary. *GitHub Pages serves one site per repo, so a per-PR URL would need a second host or a third-party action; for this app a runnable `file://` bundle is arguably a better preview anyway, since that is the primary booth delivery mode.*
- [x] 🥈 **E0.2** — `npm run check:versions` — fails when a pack's content changed without a `pack.version` bump. Covers committed **and** working-tree edits, so it catches the mistake before you push, not after. Version drives loader merge order and the admin's staleness warning.
- [ ] 🥉 **E0.3** — Bundle-size budget in CI — this app must stay small enough to run from a USB stick.
- [x] 🥉 **E0.4** — `npm run new:pack` and `npm run new:artifact` — scaffold a pack (valid on the first run, wired into both delivery targets and the manifest) or a renderer (registered in both registries, gallery sample and style block added).
- [x] 🥈 **E0.5** — *Partly delivered during MVP.* `npm run smoke -- --shots` captures every feedback, summary, and leaderboard screen. Still needs baseline comparison to be true regression testing.
- [x] 🥉 **E0.6** — `npm run lint:tokens` — flags hex in **components** that duplicates an existing design token. Deliberately does not scan `globals.css` (hex belongs there) and does not flag brand colours in artifact chrome; five files are exempt with a stated reason each, and `token-lint-ignore` is the escape hatch.

## E1 — Content pack layer

- [x] 🥇 **E1.1** — **Admin → Content tab.** Live validation with path-prefixed errors; an invalid pack cannot be saved.
- [x] 🥇 **E1.2** — Edits apply immediately and are playable from the editor via **▶ Play this game**. Persisted to this browser rather than session-only — see the SPEC §10 note.
- [x] 🥇 **E1.3** — Round-by-round editor with the full round list, add/duplicate/delete/reorder, and per-interaction answer controls.
- [x] 🥈 **E1.4** — **Download JSON** emits the edited pack ready to commit.
- [x] 🥈 **E1.5** — **Admin → Diagnostics** — what loaded, from where, at what version, with load errors and warnings separated.
- [x] 🥈 **E1.6** — **Migration framework** (`lib/engine/migrations.ts`) — packs are upgraded to the current schema before validation, so a booth laptop holding an older pack keeps working. A pack from a *newer* schema is rejected with an explanation rather than guessed at. **Still on v1 deliberately:** every field added since release is optional and additive, and inventing a breaking change to justify a bump would make every existing pack need a migration for no benefit. The machinery is tested and the header documents how to add v2.
- [x] 🥈 **E1.7** — **`round.weight`** — relative draw probability via weighted sampling without replacement (exponential-key method), so `roundCount` semantics are unchanged and draws stay deterministic per seed. `weight: 0` benches a round without deleting the authoring work; validation errors if the whole pool is benched.
- [ ] 🥉 **E1.8** — Pack-level `locale` field and per-locale round text.
- [x] 🥉 **E1.9** — **Shared vocabularies** in `content/vocabularies/` — a pack writes `"vocabulary": { "imports": ["data-types"] }` instead of restating PII. Imports merge in order and a pack's own term wins, so a game can reword one term without forking the file. Sensitive Situation now imports both shared sets: its vocabulary block went from **1,453 bytes to 46**.
- [x] 🥉 **E1.10** — **[docs/AUTHORING.md](docs/AUTHORING.md)** — a worked, copy-pasteable example per interaction plus renderer selection, metadata mismatch guidance, and the rules that save a rewrite. `npm run check:docs` extracts every JSON example and validates it, so the guide cannot rot.

## E2 — Engine core

- [x] 🥈 **E2.1** — **`time-attack` mode** — one session clock (`timing.sessionSeconds`), the whole pool drawn, rounds served until the clock expires. The session clock **pauses during feedback**: charging a player for reading the explanation would teach them to skip the only part that teaches anything.
- [x] 🥈 **E2.2** — **Lives / fail-out** — `rules.livesAllowed`, hearts in the HUD, and an `out-of-lives` end reason distinct from `completed`.
- [x] 🥈 **E2.3** — **Adaptive difficulty**, opt-in per pack (`rules.adaptiveDifficulty`). Reorders only the *upcoming* rounds, so the drawn set, `roundCount`, and per-seed determinism are all unchanged — a run is the same rounds met in a different order, which keeps analytics honest.
- [x] 🥈 **E2.4** — **Replay data on every result** — position, difficulty, interaction, renderer, tags, resolved-at, and a full `breakdown` (base, speed, streak ×, expert ×, penalty, bonus, time-remaining fraction). A test asserts the breakdown reconciles exactly with `pointsAwarded`. This is the raw material for E2.8.
- [x] 🥉 **E2.5** — **Hints**, opt-in per pack (`rules.hintsEnabled`). The cost is stated on the button *before* the choice, and charged once however many times the hint is reopened.
- [x] 🥉 **E2.6** — **Deterministic seeded shuffle already implemented** — `drawRounds(game, seed)` uses `mulberry32`, and the reducer is pure so a seed replays an exact round order (asserted in `session.test.ts`). What is missing is only *surfacing* the seed so a specific booth run can be replayed; folded into E2.8's session record.
- [x] 🥉 **E2.7** — **Pause/resume**, configured **per machine** rather than per game (`pauseEnabled`, `pauseHotkey` in Settings) — whether a rep can interrupt a player depends on booth staffing, not on the game. Off by default; an unattended kiosk should not offer a way to freeze itself. The hotkey is live mid-round, the overlay is opaque so a paused round can't still be read, every clock stops, all input is refused, and `pausedMs` is subtracted from duration so an interruption never corrupts the leaderboard tie-break.
- [x] 🥈 **E2.8** — **Analytics** (`lib/engine/analytics.ts`, [docs/ANALYTICS.md](docs/ANALYTICS.md)) — per-session and per-round records with a full score breakdown, aggregated into eleven views: overview, by game, **by round sorted hardest-first** (the content review queue), difficulty calibration, by renderer, by position, **verdict bias** (false negatives vs false positives kept separate — a missed phish is a breach, a flagged legitimate email is friction), **classification confusion** with over/under rates, most-missed bonus terms, timing, and drop-off. Exports as LLM-ready JSON with precomputed aggregates and inline field notes. **Anonymous by construction**, enforced by a structural test that walks the payload for identifier-shaped fields and email-shaped values. Abandoned runs are recorded deliberately.

## E3 — Interaction layer

- [ ] 🥈 **E3.1** — `multi-select` interaction with partial credit, for "select all that apply" rounds.
- [ ] 🥈 **E3.2** — `hotspot` interaction — click the suspicious region directly on a rendered artifact. The most visceral option for Gone Phishing.
- [ ] 🥉 **E3.3** — `ordering` interaction — sequence incident-response steps. **Click-to-place, no drag** ([SPEC §12.1](SPEC.md)).
- [ ] 🥉 **E3.4** — `slider` interaction with banded scoring — "how much data is exposed?"
- [x] 🥈 **E3.5** — *Superseded.* Drift's second step is now **"tap the remaining differences"** rather than a severity pick or a why-confirm — it rewards reading the whole diff, reuses the tap gesture, and adds a new bonus kind (`diff-lines`) whose terms come from the round instead of a vocabulary.
- [x] 🥈 **E3.6** — **Per-chip bonus feedback** (`BonusRecap`) — the chips come back marked ✓ spotted / ○ missed / ✕ wasn't there, with a legend, revealing in sequence. Replaces a comma-separated sentence: the player just made a spatial choice, so showing the same chips back in the same shape reads far faster than re-parsing them as prose. Plus **`VerdictFlash`** — an immediate icon-and-word verdict over the round, so the one-bit answer arrives without waiting for the reasoning — and **score animation**: the HUD total rolls with an eased count-up and the delta floats off it (`ScorePop`). All motion routes through `lib/engine/motion.ts` so `prefers-reduced-motion` is honoured in one place; when set, animations do not play slower, they do not play at all.
- [x] 🥇 **E3.9** — Bonus chips can render each term's description on-screen (`bonus.showTermDescriptions`). Descriptions were previously in a `title` tooltip, i.e. invisible on the touchscreen the game is played on. *(Added during the Sensitive Situation difficulty pass.)*
- [ ] 🥉 **E3.7** — Confidence weighting — let a player stake points on a call.
- [ ] 🥉 **E3.8** — Multi-risky-line Drift rounds with `requireAll` and partial credit.

## E4 — Artifact layer

> The MVP ships 9 renderers. These are the remaining ~10, plus fidelity work. **Each is additive and touches no engine code** — that's the whole point of the two-axis split.

- [x] 🥇 **E4.1** — `comms/ChatView` — Teams and Slack chrome, EXTERNAL pill, attachments.
- [x] 🥇 **E4.2** — `comms/SocialView` — LinkedIn InMail / connection request with account-age and mutual-connection signals.
- [x] 🥇 **E4.3** — `comms/QrPromptView` — **real, scannable codes** from a dependency-free encoder (`lib/qr.ts`, verified against published RS and BCH reference vectors). Payloads are forced onto an inert allowlist, so content cannot author a live lure.
- [x] 🥈 **E4.4** — `comms/VoicemailView` — transcript card, deterministic waveform, no audio.
- [x] 🥇 **E4.5** — `docs/PdfView` — viewer chrome, page count, signature blocks.
- [x] 🥇 **E4.6** — `docs/RecordView` — `hr` and `ehr` flavors from one component.
- [x] 🥈 **E4.7** — `docs/CsvView` — raw export with line numbers, distinct from SheetView.
- [x] 🥈 **E4.8** — `docs/DbTableView` — query, column types, row count.
- [x] 🥈 **E4.9** — `docs/ContractView` — numbered clauses, key-term highlight, signature block.
- [x] 🥈 **E4.10** — `docs/SlidesView` — deck chrome, slide sorter, footer markings, speaker notes.
- [x] 🥈 **E4.11** — `docs/CadView` — vector drawing with a title block that carries export-control markings.
- [x] 🥇 **E4.12** — `code-pane` flavors: `json`, `registry`, `nginx`, `iam-policy`, `kubernetes`, each with its own key detection.
- [ ] 🥈 **E4.13** — Google chrome variants across document renderers. **Partly done:** `doc`, `sheet`, and `slides` support `chrome: 'google'`; `pdf`, `csv`, `db-table`, `record`, `contract`, `cad` do not.
- [x] 🥈 **E4.14** — **Standardised sensitivity labels** (`lib/engine/labels.ts`). A label is authored once — source, value, optional sublabel, applied date, method — and the engine derives **both** the branded product chip **and the document properties that product really writes**: `MSIP_Label_<guid>_*` for Purview, `bjDocumentSecurityLabel` / `bjDocumentLabelXML` for Fortra DCS, and *nothing at all* for Google Drive, because Drive labels live in Drive and a downloaded file carries no trace of them. Authors never restate the same fact twice and the chip can't drift from the docprops. Editable in **#/admin/content** with a product dropdown and a live preview of the properties each choice writes. Unknown products degrade to a generic chip that still names itself, so older content and unlisted tools keep working.
- [x] 🥉 **E4.15** — **Artifact gallery at `#/gallery`** — every renderer with a sample payload, a Playing/Feedback toggle, and a warning for any renderer lacking a sample. Doubles as payload-shape documentation for authors.

## E5 — App shell & screens

- [ ] 🥇 **E5.1** — **Attract loop** — full-screen idle cycle: title, top scores, "Can you beat 1,240?" Any input dismisses. The single biggest driver of booth foot traffic.
- [ ] 🥇 **E5.2** — Summary screen QR to fortrafied.com for follow-up ([SPEC §16.2](SPEC.md)).
- [x] 🥈 **E5.3** — Score roll-up animation and streak-multiplier flourish. Roll-up delivered with E3.6 (`useCountUp` + `ScorePop`); the flourish fires on the **multiplier rising**, not on every correct answer — the multiplier climbing is the streak's whole payoff, and a badge that pulses every round stops meaning anything. The HUD swells once and the new multiplier floats clear. Suppressed both in React (`usePrefersReducedMotion`) and in CSS.
- [x] 🥈 **E5.4** — **Sound** (`lib/engine/sound.ts`). Eight cues — verdict, bonus, streak, start, finish — **synthesised with the Web Audio API, not inlined as base64** as [SPEC §16.4](SPEC.md) proposed: synthesis costs zero bundle bytes, needs no decoding, and works identically over `file://`. **Muted by default**, because an expo hall is loud and the next booth is three metres away; staff enable it and set volume in **#/admin/settings**, with audition buttons. The `AudioContext` is created lazily on the first cue (browsers block autoplay before a gesture) and every call is wrapped — a locked-down kiosk profile yields silence, never an exception mid-round. Smoke asserts the negative case: **0 tones with default settings**, tones once enabled.
- [x] 🥈 **E5.5** — Summary: **"What you missed"** (`missedTells()` in `grading.ts`, `MissedTells.tsx`). Each term now carries **its description** — mid-round there is no time to read what "Lookalike Domain" means; the summary is the one screen a player lingers on, so the definition goes there, attached to the thing they just failed to spot. Terms resolve **per round**, so `diff-lines` works too (the earlier label-only version read the shared vocabulary and silently showed nothing for Drift Happens). **Missed** and **flagged-but-not-there** stay in separate lists: failing to spot a real indicator and inventing one that wasn't there are different mistakes, and merging them would teach the wrong lesson.
- [x] 🥇 **E5.10** — **Fortra product theme** ([DESIGNSPEC.md](DESIGNSPEC.md)). Derived from three product pages in [templates/](templates/) — Cloud Email Protection, Suspicious Email Analysis, and the platform landing page — rather than from the marketing site. Navy → neutral charcoal, cyan → the mint/teal accent family, 12–18px radii → 4px, and the topbar that appears on all three references now sits on every screen. Four product components were lifted wholesale because they already *are* what the game was hand-rolling: the **trust banner** (the summary's verdict header and the round verdict flash), **signal pills** (bonus chips — the reference's pass/fail/neutral maps exactly onto hit/false-positive/unselected), **factor rows** (feedback explanations and the missed-tells recap), and **underline tabs** (admin). Six divergences are recorded in DESIGNSPEC §7, of which the sharpest: the reference hardcodes white on all three trust-banner fills, which is **2.12:1** on the suspicious orange — this build computes the foreground instead. `lib/engine/theme.test.ts` re-measures every published ratio against the real stylesheet, and asserts the two reference pairs still fail so the divergence cannot be quietly reverted.
- [ ] 🥈 **E5.6** — Per-game visual identity beyond accent color: background treatment, iconography. The three shipped accents are now in the Fortra family (mint / amber / cyan), so this is about treatment, not colour.
- [ ] 🥉 **E5.7** — Share card image generated client-side from the summary.
- [ ] 🥉 **E5.8** — Hub sorting/filtering once more than ~6 games exist.
- [ ] 🥉 **E5.9** — Transition polish between rounds so the artifact swap doesn't flash.

## E6 — Leaderboard & data

- [x] 🥇 **E6.1** — **Admin page** at `#/admin` (aliases `#/studio`, `#/staff`). *No PIN* — a static bundle can't hide one, so it's unlisted and honest about it.
- [x] 🥇 **E6.2** — **Export scores CSV.**
- [x] 🥇 **E6.3** — **Export emails CSV**, alongside a delete control.
- [x] 🥇 **E6.4** — **Per-game score reset**, with the row count named in the confirm step.
- [x] 🥈 **E6.5** — **Admin → Settings** — idle timeout, leaderboard dwell, kiosk mode, lead capture on/off, per-game visibility.
- [ ] 🥈 **E6.6** — **Retention guard** — warn (or auto-purge) when captured leads are older than N days. If PII is going to sit on a laptop, it should not sit there indefinitely.
- [ ] 🥈 **E6.7** — All-time vs. today filter, so a fresh day starts with a beatable board.
- [ ] 🥉 **E6.8** — Merge leaderboards exported from multiple booth machines.
- [ ] 🥉 **E6.9** — Cross-game combined leaderboard.

## E7 — Content depth

> **The highest-leverage section in this document.** The engine will be finished long before the content is, and content is what a security-literate crowd actually judges.

- [ ] 🥇 **E7.1** — *(partly done)* Gone Phishing **5 → 9 rounds** (draws 6). Still short of the ~20 target.
- [ ] 🥇 **E7.2** — *(partly done)* Sensitive Situation **5 → 13 rounds** (draws 5), spanning every document renderer. Close to the ~18 target.
- [ ] 🥇 **E7.3** — *(partly done)* Drift Happens **5 → 8 rounds** (draws 5), covering all three config renderers and 6 flavors.
- [ ] 🥇 **E7.4** — Practitioner review pass on every explanation ([SPEC §16.7](SPEC.md)). One wrong SPF explanation costs more credibility than the game earns.
- [ ] 🥈 **E7.5** — Difficulty calibration from real play data — retire rounds nobody misses and rounds everybody misses.
- [ ] 🥈 **E7.6** — Legitimate-but-alarming items expanded; this is what stops the game teaching tone-matching.
- [ ] 🥈 **E7.7** — Theme packs: healthcare, financial services, manufacturing/ITAR — retarget the booth by swapping a JSON file.
- [ ] 🥉 **E7.8** — Event-specific packs (RSA, Black Hat) with topical content.
- [ ] 🥉 **E7.9** — A fourth game authored **entirely in JSON** using existing interactions and renderers — the real proof the architecture worked.

## E8 — Booth operations

- [ ] 🥇 **E8.1** — True kiosk mode: fullscreen lock, suppressed navigation, no way out without the staff PIN. **Partly done:** `KioskControls` gives a fullscreen toggle and suppresses the context menu (MVP M8.7); the PIN-gated lockdown is not built, and a PIN in a static bundle can't actually enforce it (SPEC §10.1).
- [ ] 🥈 **E8.2** — Signed/notarized launchers so macOS Gatekeeper doesn't block `start-booth.command` in front of an attendee.
- [ ] 🥈 **E8.3** — Config file for per-event settings: enabled games, idle timeouts, PIN, branding.
- [ ] 🥈 **E8.4** — Booth setup checklist and a 1-page staff card (how to reset, how to export, how to answer "where does my email go?").
- [ ] 🥈 **E8.5** — Screen-size profiles: 1080p laptop, 4K booth monitor, tablet kiosk.
- [ ] 🥉 **E8.6** — Multi-machine sync via exported JSON on a USB stick, for a shared board across several stations.
- [ ] 🥉 **E8.7** — Service worker so the hosted version also works offline once loaded.
- [ ] 🥉 **E8.8** — Optional printed-receipt style score slip.

## E9 — Quality & accessibility

- [ ] 🥇 **E9.1** — Full WCAG AA audit: contrast, focus order, live regions, screen-reader pass on a complete game.
- [ ] 🥇 **E9.2** — Live-region announcements. **Partly done:** timer warnings, feedback, and the modified banner use `role="status"`; bonus outcomes and score changes do not.
- [x] 🥈 **E9.3** — `prefers-reduced-motion` is honoured globally in `globals.css` (animations and transitions reduced to 0.01ms), and the E3.6 score roll-up and E5.3 streak flourish also check it in React so the motion is never scheduled at all. Re-check whenever new motion lands.
- [ ] 🥇 **E9.4** — Soak test — 30 min minimum (MVP M9.8, never run), then 4+ hours with memory profiling. `scripts/smoke.mjs` is the harness to extend.
- [ ] 🥇 **E9.5** — Cross-browser matrix: Safari, Chrome, Edge, Firefox, on macOS and Windows. **Raised to 🥇** — `scripts/smoke.mjs` covers Chrome/macOS today, and Windows is the last unverified part of the primary delivery path.
- [ ] 🥈 **E9.6** — Touchscreen field test on the actual booth hardware, not a simulation.
- [ ] 🥉 **E9.7** — High-contrast and larger-text modes for expo-hall lighting.
- [ ] 🥉 **E9.8** — Localization scaffolding (pairs with E1.8).
- [ ] 🥉 **E9.9** — Timing analysis — are 15/20/25s round budgets actually right? Instrument locally and find out.

## E10 — New game modes

- [ ] 🥈 **E10.1** — **Gauntlet** — all three games back to back, cumulative score, its own board ([SPEC §16.5](SPEC.md)). The session model already supports an ordered list of games.
- [ ] 🥈 **E10.2** — Head-to-head: two players, split screen or alternating turns. Draws a crowd better than anything else on this list.
- [ ] 🥉 **E10.3** — Team mode for booth-hosted tournaments at set times.
- [ ] 🥉 **E10.4** — Daily challenge — a fixed seeded round set, so scores are comparable across machines and across the day.
- [ ] 🥉 **E10.5** — Practice mode: untimed, explanation-first, for attendees who want to learn rather than compete.
- [ ] 🥉 **E10.6** — Speedrun mode: fixed round set, ranked purely on total time.

---

## Suggested order after MVP

1. **E7.1–E7.4** — content volume and accuracy. Nothing else matters as much.
2. **E5.1** — attract loop. The cheapest large gain in booth traffic.
3. **E6.1–E6.4** — staff panel and exports, closing the loop opened by MVP's lead capture.
4. **E1.1–E1.3** — Studio, which makes all further content work faster.
5. **E4.1–E4.6, E4.12** — the renderers that unlock the most new content.
6. **E9.1–E9.2** — accessibility audit before wide public use.
7. **E10.1–E10.2** — new modes, once the core is proven at a real event.
