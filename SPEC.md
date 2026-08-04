# Fortrafied Game Engine — Project Specification

**Status:** Draft v0.2 — all three starter games specified (§17)
**Owner:** Fortrafied
**Last updated:** 2026-07-31

---

## 1. Purpose

A reusable, static, offline-capable web application that runs short, timed cybersecurity mini-games at conference booths and trade shows.

Two jobs:

1. **Draw and hold a crowd.** A passer-by should understand what the game is within ~3 seconds and finish a run in 60–90 seconds.
2. **Be the reliable fallback.** When booth internet dies and the live SaaS demo is unavailable, this app still runs — from a local folder, on a plane, in a basement expo hall.

The engine is content-agnostic. New games and new rounds ship as **JSON content packs**, with no application code changes.

### Non-goals

- No backend, database, login, or external API.
- No analytics, telemetry, or network calls of any kind at runtime.
- Not a training LMS. No certificates, no progress tracking across sessions.
- Not a general quiz platform — the render types are deliberately security-flavored.

---

## 2. Audience & tone

Technical cybersecurity practitioners (SOC analysts, security engineers, IT/GRC, CISOs) at a vendor booth.

- **Substantive enough** that a practitioner doesn't roll their eyes — real headers, real config diffs, real DLP edge cases.
- **Approachable enough** that a non-specialist walking by can still play and score.
- **Fast.** Every screen readable at a glance from 4 feet away. Large type, high contrast, no dense paragraphs during play. Depth lives in the post-round explanation, not the question.

---

## 3. Locked decisions

| # | Decision | Choice | Consequence |
|---|---|---|---|
| 1 | Offline delivery | **Must work both via `file://` double-click and over a local/hosted HTTP server** | Forces a hash-based client router and a dual-mode content loader (§9) |
| 2 | Content packs | **Manifest + runtime `fetch`, plus an in-app pack loader (`#/studio`)** | Drop-in packs over HTTP; bundled fallback for `file://`; staff can paste/upload a pack to preview live |
| 3 | Player identity | **3-letter arcade initials + optional email capture** | Leaderboard is localStorage-only, per-machine. Email is opt-in and staff-exportable (§11) |
| 4 | Session shape | **Quick Play — pick one game, ~60–90s** | Session model is still an ordered list of games, so a Gauntlet mode is additive later |
| 5 | Second answer dimension | **Post-answer bonus window** that replaces the reveal dwell | One shared `bonus` phase serves all three games (§6.4). Round length barely changes |
| 6 | Classification partial credit | **Upward only** — over-classifying earns partial, under-classifying earns zero | Models real DLP risk. Requires ordered classification ranks (§17.2) |
| 7 | Drift answer mechanic | **Click the drifted line** | Config panes render as selectable rows, not raw text (§17.3). MC available per-round as fallback |
| 8 | Drift difficulty | **Player picks Normal/Expert at briefing**, Expert carries a score multiplier | Presentation is a session-level setting, not per-round content |

### 3.2 The structural pattern

All three games are the same shape: **one graded primary answer, plus an optional second dimension.**

| Game | Primary answer | Bonus dimension |
|---|---|---|
| Gone Phishing | Legitimate / Suspicious | Which suspicious indicators |
| Sensitive Situation | Classification level | Which data types |
| Drift Happens | Which line drifted | Which other lines changed |

This is why the engine has **one** bonus phase, **one** bonus scoring path, and **one** vocabulary mechanism rather than three per-game implementations. Any fourth game that fits this shape needs no new engine code.

### 3.1 Note on decision 3

Optional email capture stores attendee PII in `localStorage` on the demo machine. This is in tension with Fortrafied's privacy-first, client-side-only positioning, and the booth staff should be prepared to answer "where does that go?" — the honest answer is "this laptop, and nowhere else, until we export or wipe it."

Mitigations built into the design and **required** for implementation:

- Email field is **opt-in**, never pre-filled, never required to submit a score or appear on the leaderboard.
- A visible one-line disclosure sits next to the field: *"Stored only in this browser. Never transmitted."*
- Emails are **never rendered on the leaderboard** — initials only.
- Staff controls (§11.3): export captured leads to CSV, and **Purge all data** (one click, confirm dialog).
- A recommended end-of-day operating procedure: export, then purge.

---

## 4. Tech stack

Mirrors [fortrafied.com](https://fortrafied.com) (`fortrafied.github.io`) so the two codebases stay familiar to the same maintainers.

| Layer | Choice |
|---|---|
| Framework | Next.js 15.1.10, `output: 'export'` |
| UI | React 19, TypeScript 5.7.3 (`strict: true`) |
| Styling | **Pure CSS**, single `app/globals.css`. No Tailwind, no CSS-in-JS, no component library |
| State | React hooks + a single `useReducer` engine store. No Redux/Zustand |
| Validation | Hand-rolled `validatePack()` (§8.4). No Zod — keeps the dependency count at zero |
| Runtime deps | **Zero.** `next`, `react`, `react-dom` only |
| Hosting | GitHub Pages via Actions, plus a portable `dist/` zip for booth laptops |

### 4.1 Static export constraints

Inherited verbatim from the main site. **Not available:**

- `app/api/` routes, Server Actions, middleware, ISR, Draft Mode
- `getServerSideProps` / any server-only data fetching
- `next/image` with the default loader (use `unoptimized: true` or static imports)
- Runtime-resolved dynamic routes

If unsure whether a Next.js feature survives static export, verify with `npm run build` before committing.

### 4.2 Design tokens

**Superseded — the authority is now [DESIGNSPEC.md](DESIGNSPEC.md).**

This section originally carried the palette from `fortrafied.github.io`: a navy
page (`#0a0e17`), a cyan accent (`#4fc3f7`), and 12–18px radii. That was the
marketing site's theme, not the product's.

The theme is now derived from three **Fortra product** pages captured in
[templates/](templates/) — the Cloud Email Protection message detail, the
Suspicious Email Analysis incident detail, and the platform landing page. Since
this game exists to stand in for those products when a live demo fails, looking
like them is the point, not a nicety:

```
--bg:          #17191c   /* neutral charcoal, not navy */
--surface:     #202225
--border:      #2a2d31
--brand-teal:  #1e4a4a   /* the topbar, on every reference page */
--brand-cyan:  #5fd0d0   /* the FORTRA wordmark, and nothing else */
--accent:      #2fd0a0   /* links, tabs, badges */
--accent-hi:   #6fe0c0   /* solid buttons, stat numbers */
--good/warn/bad: #2fae8f / #e2a83a / #c96a5c   /* the Trust Score bands */
--radius:      4px       /* near-square; the references have no shadows at all */
```

DESIGNSPEC §2–5 lists every token with the reference line it came from, §6 maps
each product component onto a game surface, and §7 records the six places the
references are deliberately **not** followed — the type scale and touch targets
stay booth-sized, and the trust banner's foreground is computed rather than the
reference's hardcoded white, which fails AA on two of its three fills.

Booth-specific additions that survive unchanged:

- **Type scale is one step larger than both the main site and the product
  references.** Body 18px, prompts 24–28px, timer 48px, score 64px. The
  references are a desk app at 13–15px; this is read from ~4 feet.
- Per-game `accent` color, supplied by the content pack, applied via a CSS
  custom property on the game root — the engine never hardcodes a game's
  color. The three shipped accents were re-picked into the Fortra family
  (DESIGNSPEC §7.5).
- Motion: fast (120–200ms), used only for feedback and score changes. Respect
  `prefers-reduced-motion`.

`lib/engine/theme.test.ts` re-measures every contrast claim against the real
stylesheet, so DESIGNSPEC §8's published ratios cannot go stale.

---

## 5. Repository layout

```
fortrafied-game-engine/
├── SPEC.md                          # this file
├── AGENTS.md / CLAUDE.md            # agent guidance (mirrors main site)
├── next.config.ts                   # output: 'export', assetPrefix for file://
├── package.json
│
├── app/
│   ├── layout.tsx                   # root layout, fonts, globals.css
│   ├── page.tsx                     # THE only route — mounts <AppRouter/>
│   ├── globals.css                  # all styles
│   │
│   ├── components/
│   │   ├── AppRouter.tsx            # hash router (§7)
│   │   ├── HubScreen.tsx            # game picker
│   │   ├── AttractLoop.tsx          # idle screensaver
│   │   ├── GameShell.tsx            # HUD chrome: timer, score, streak, progress
│   │   ├── RoundStage.tsx           # composes artifact renderer + interaction
│   │   ├── BonusPhase.tsx           # shared second-dimension picker (§6.4)
│   │   ├── MetadataPanel.tsx        # shared docprops/headers/labels drawer
│   │   ├── FeedbackOverlay.tsx      # correct/incorrect + explanation
│   │   ├── SummaryScreen.tsx        # session summary + initials entry
│   │   ├── LeaderboardScreen.tsx
│   │   ├── StudioScreen.tsx         # pack loader / validator (§10)
│   │   └── StaffPanel.tsx           # hidden ops controls (§11.3)
│   │
│   ├── interactions/                # ← AXIS 1: how the player answers (GRADED)
│   │   ├── registry.ts              # interaction id -> module map
│   │   ├── types.ts                 # InteractionModule contract
│   │   ├── verdict.tsx              # binary call        → Gone Phishing
│   │   ├── classify.tsx             # level + data types → Sensitive Situation
│   │   ├── spotDiff.tsx             # line select        → Drift Happens
│   │   └── multipleChoice.tsx       # generic fallback
│   │
│   ├── artifacts/                   # ← AXIS 2: what it looks like (PRESENTATIONAL)
│   │   ├── registry.ts              # renderer id -> component map
│   │   ├── types.ts                 # ArtifactProps contract
│   │   ├── comms/                   # Email, Sms, Chat, Social, QrPrompt,
│   │   │                            #   MfaPush, Voicemail
│   │   ├── docs/                    # Doc, Sheet, Slides, Pdf, Csv, DbTable,
│   │   │                            #   Cad, Record, Contract
│   │   └── config/                  # CodePane, TablePane, HashPane
│   │
│   └── lib/engine/
│       ├── types.ts                 # ContentPack, GameDef, Round, Session…
│       ├── schema.ts                # validatePack()
│       ├── loader.ts                # dual-mode pack loading (§9)
│       ├── session.ts               # reducer + state machine (§6)
│       ├── scoring.ts               # pure scoring functions (§12)
│       ├── timer.ts                 # rAF timer hook
│       ├── storage.ts               # namespaced localStorage helpers
│       └── leaderboard.ts           # entries, ranking, CSV export
│
├── content/                         # build-time bundled packs (file:// baseline)
│   ├── gone-phishing.json
│   ├── sensitive-situation.json
│   └── drift-happens.json
│
├── public/content/                  # runtime-fetched packs (HTTP mode)
│   ├── manifest.json
│   └── *.json                       # usually symlinked/copied from ../content
│
└── scripts/
    ├── validate-packs.mjs           # CI gate — validates every pack
    └── package-offline.mjs          # builds the booth-laptop zip
```

**Convention:** the main site's `page.tsx` + `<Name>Client.tsx` split does not apply here, because there is only one route. Every component under `app/components/`, `app/interactions/`, and `app/artifacts/` is `'use client'`.

---

## 6. Engine architecture

### 6.1 Session state machine

```
        ┌────────┐
        │  idle  │ ◄── attract loop after N seconds of no input
        └───┬────┘
            │ selectGame
        ┌───▼────────┐
        │ briefing   │  game title, 1-line rules, "Press START"
        └───┬────────┘
            │ start
        ┌───▼────────┐
   ┌───► │ playing    │  timer running, awaiting answer
   │    └───┬────────┘
   │        │ answer | timeout
   │    ┌───▼────────┐
   │    │ bonus      │  optional 2nd dimension, own short clock, skippable
   │    └───┬────────┘  (bypassed entirely when bonus.enabled = false)
   │        │ submit | skip | bonus timeout
   │    ┌───▼────────┐
   │    │ feedback   │  correct/incorrect + explanation, timer paused
   │    └───┬────────┘
   │        │ next (auto after revealMs, or on input)
   └────────┤ rounds remain?
            │ no
        ┌───▼────────┐
        │ summary    │  score, accuracy, per-round recap, initials entry
        └───┬────────┘
            │ submit | skip
        ┌───▼────────┐
        │ leaderboard│  → auto-returns to idle after N seconds
        └────────────┘
```

Implemented as one `useReducer` in `lib/engine/session.ts`. The reducer is **pure and synchronous** — timers dispatch `TICK`, nothing else touches state. This makes the whole engine unit-testable without a DOM.

### 6.2 Core types

```ts
// lib/engine/types.ts

export interface ContentPack {
  schemaVersion: 1;
  pack: PackMeta;
  game: GameDef;
}

export interface PackMeta {
  id: string;              // 'gone-phishing' — unique, kebab-case
  name: string;
  version: string;         // semver, bumped on content change
  author?: string;
  updated?: string;        // ISO date
  description?: string;
}

export interface GameDef {
  id: string;
  title: string;           // 'Gone Phishing'
  tagline: string;         // one line, ≤ 60 chars, shown on the hub card
  howToPlay: string[];     // 1–3 bullets, shown on the briefing screen
  icon: string;            // emoji or HTML entity — no image files
  accent: string;          // hex, drives --game-accent
  rules: GameRules;
  timing: TimingConfig;
  scoring: ScoringConfig;
  bonus: BonusConfig;      // the optional 2nd dimension (§6.4)
  feedback: FeedbackConfig;
  vocabulary: Vocabulary;  // shared term lists referenced by rounds (§6.5)
  rounds: Round[];
}

export interface GameRules {
  mode: 'fixed-rounds' | 'time-attack';
  roundCount?: number;     // fixed-rounds: how many to draw from the pool
  shuffleRounds: boolean;
  shuffleOptions: boolean;
  difficultyRamp: boolean; // order the drawn rounds easy → hard
  livesAllowed?: number;   // omit for no fail-out
}

export interface TimingConfig {
  perRoundSeconds: number;      // 0 = untimed round
  sessionSeconds?: number;      // time-attack only: total clock
  warnAtSeconds: number;        // timer turns amber/urgent
  countdownBeforeStart: number; // 3-2-1, 0 to disable
}

export interface ScoringConfig {
  basePoints: number;
  difficultyMultiplier: Record<Difficulty, number>;
  speedBonus: { maxBonus: number };
  streak: { enabled: boolean; bonusPerStep: number; maxMultiplier: number };
  penalty: { wrong: number; timeout: number; hint: number };
  overCreditFactor?: number;   // upward-only partial credit, §11.1. Default 0.4
  expertMultiplier?: number;   // applied when presentation = 'sequential', §17.3
  floorAtZero: boolean;
}

export interface FeedbackConfig {
  revealMs: number;          // auto-advance delay; 0 = require input
  showExplanation: boolean;
  showCorrectAnswer: boolean;
}

export type Difficulty = 'easy' | 'medium' | 'hard';
```

### 6.3 Round & artifact model

A round is the join of the two registry axes (§8.3): one **interaction** that grades, one **artifact** that renders.

```ts
export interface Round {
  id: string;
  interaction: InteractionId;   // AXIS 1 — how the player answers (graded)
  artifact: ArtifactRef;        // AXIS 2 — what they're looking at (presentational)
  difficulty: Difficulty;
  tags?: string[];              // 'bec', 'pci', 'iam' — filtering + authoring
  prompt: RoundPrompt;
  answer: RoundAnswer;
  bonusOptions?: string[];      // vocabulary ids offered as chips, incl. distractors
  explanation: Explanation;
  hint?: string;
  points?: number;              // overrides scoring.basePoints
  timeLimitSeconds?: number;    // overrides timing.perRoundSeconds
}

/** AXIS 2. Presentational only — never graded, never inspected by the engine. */
export interface ArtifactRef<TPayload = unknown> {
  renderer: string;             // 'email' | 'sms' | 'doc' | 'code-pane' …
  chrome?: string;              // 'microsoft' | 'google' | 'ios' | 'generic'
  flavor?: string;              // syntax/format token: 'yaml' | 'registry' | 'xlsx'
  payload: TPayload;            // renderer-specific content
  metadata?: ArtifactMetadata;  // shared drawer, rendered by <MetadataPanel/>
}

/** Cross-cutting. Rendered identically for every artifact type (§6.6). */
export interface ArtifactMetadata {
  properties?: Array<{ label: string; value: string; suspect?: boolean }>;
  labels?: Array<{ source: string; value: string; suspect?: boolean }>;
  markings?: { header?: string; footer?: string; watermark?: string; suspect?: boolean };
}

/** Primary is always graded. Bonus is graded only when bonus.enabled. */
export interface RoundAnswer<TPrimary = unknown, TBonus = unknown> {
  primary: TPrimary;
  bonus?: TBonus;
}

export interface RoundPrompt {
  instruction: string;       // 'Phish or legit?' — ≤ 70 chars, always visible
  subject?: string;          // optional secondary line
  bonusInstruction?: string; // 'Which tells did you spot?'
}

export interface Explanation {
  headline: string;          // ≤ 80 chars, large
  detail: string;            // 1–3 sentences
  indicators?: string[];     // free-text bullets beyond the tagged vocabulary
  reference?: { label: string; url: string };  // rendered as text offline
}
```

### 6.4 The bonus phase

One implementation, three uses (§3.2). Runs after the primary answer, on its own short clock, and **replaces the reveal dwell** rather than extending the round.

```ts
export interface BonusConfig {
  enabled: boolean;
  kind: 'indicators' | 'data-types' | 'severity';
  windowSeconds: number;         // 0 = untimed (needs the idle backstop, §12)
  pointsPerCorrect: number;
  penaltyPerFalsePositive: number;
  requireAll: boolean;           // all-or-nothing vs. per-item credit
  skippable: boolean;            // default true — one tap advances
  floorAtZero: boolean;          // bonus contribution never goes negative
}
```

**When the phase runs.** The bonus is a follow-up to a call the player got right, so it is offered only when *all* of these hold:

| Condition | Why |
|---|---|
| `bonus.enabled` | The game-level switch |
| The player answered — no timeout | They never made a call, so there is nothing to follow up |
| The primary answer earned credit (`partial > 0`) | Asking "which tells did you spot?" of someone who just called a phish legitimate is incoherent, and it lengthens a round they have already lost |
| `answer.bonus` is non-empty | A legitimate email has no indicators to find (§17.1) |

Otherwise the round goes straight to feedback — which is where a player who got it wrong learns what the tells *were*. That's the teaching moment, and it doesn't require them to guess first.

**Hard requirement:** `bonus.enabled: false` must cleanly remove the phase with **zero** effect on anything else — the primary answer, its scoring, the leaderboard, the summary, and round pacing all behave as if the feature never existed. The reducer skips `bonus → feedback` directly; scoring adds a zero term; the summary omits the column. This is called out explicitly because Sensitive Situation requires the data-type selector to be independently switchable (§17.2).

Bonus points **never** carry a speed bonus and **never** advance the streak. Momentum belongs to the primary answer, so a player who ignores the bonus entirely can still top the leaderboard on speed and accuracy.

### 6.5 Vocabulary

Shared, pack-level term lists. Rounds reference terms **by id** rather than repeating strings, which gives consistent chip labels, consistent scoring, and a "tells you missed most often" recap on the summary screen.

```ts
export interface Vocabulary {
  indicators?: VocabItem[];
  dataTypes?: VocabItem[];
  severities?: VocabItem[];
  classifications?: ClassificationLevel[];  // ordered — enables adjacency (§11.1)
}

export interface VocabItem {
  id: string;                // 'lookalike-domain'
  label: string;             // 'Lookalike Domain'
  description?: string;      // shown in feedback and on the summary
}

export interface ClassificationLevel extends VocabItem {
  rank: number;              // 0 = least sensitive; ordering drives partial credit
}
```

#### Per-round terms: `diff-lines`

Three of the four bonus kinds read a shared, game-level vocabulary. **`diff-lines` is the exception** — its terms are the round's own config lines, so there is nothing to share between rounds and no `vocabulary` list backing it. `bonusTermsFor()` derives them from the diff payload, excluding the line the player already answered with.

It is also the one kind with **no chips**: the diff panes stay live and the player taps lines directly. Rendering config lines as pills would be unreadable and would duplicate what is already on screen. Resolved lines render as found and are not re-selectable, so re-tapping the answer cannot score as a false positive.

`round.bonusOptions` selects which terms appear as chips for that round. **It must include distractors** — plausible terms that don't apply — or "select everything" wins every time. Validation enforces a minimum ratio of distractors to correct terms.

### 6.6 Metadata panel

Every artifact may carry `metadata`, rendered by one shared `<MetadataPanel/>` as a collapsible drawer: Word docprops, email headers, Purview/DCS/Google Drive labels, header/footer/watermark markings.

The gameplay payoff is **mismatch**. A footer stamped `Internal Use Only` on a document full of SSNs, or a Purview label that disagrees with the content, is the most interesting content this engine can carry. The `suspect` flag lets an author mark a metadata item as misleading; feedback highlights it, and the explanation calls it out.

The engine **never derives the answer from metadata** — the pack's `answer.primary` is authoritative. Metadata is evidence for the player, not logic for the engine.

### 6.7 Runtime session types

```ts
export interface RoundResult {
  roundId: string;
  correct: boolean;
  partial: number;           // 0–1; 1 on an exact primary answer
  answered: boolean;         // false = timed out
  msElapsed: number;
  pointsAwarded: number;     // primary + speed + streak
  bonus: BonusResult | null; // null when the bonus phase is disabled or skipped
  hintUsed: boolean;
  streakAfter: number;
}

export interface BonusResult {
  selected: string[];        // vocabulary ids the player chose
  hits: string[];            // correct
  misses: string[];          // correct but not selected
  falsePositives: string[];  // selected but not correct
  pointsAwarded: number;
}

export interface SessionState {
  phase: 'idle' | 'briefing' | 'countdown' | 'playing' | 'bonus' | 'feedback' | 'summary' | 'leaderboard';
  gameId: string | null;
  presentation: 'side-by-side' | 'sequential';  // Drift Happens Normal/Expert (§17.3)
  rounds: Round[];           // the drawn, shuffled, ordered set
  index: number;
  score: number;
  streak: number;
  bestStreak: number;
  lives: number | null;
  results: RoundResult[];
  roundStartedAt: number | null;
  msRemaining: number;
}
```

---

## 7. Routing

A **hash router**, not the Next.js file router. This is the single decision that makes `file://` viable — `#/leaderboard` requires no server path resolution and no rewrite rules.

| Hash | Screen |
|---|---|
| `#/` | Hub — game picker |
| `#/play/:gameId` | Briefing → play → feedback loop |
| `#/summary` | Session summary + initials entry |
| `#/leaderboard` | Leaderboard (filterable by game) |
| `#/studio` | Pack loader / validator (§10) — unlisted |
| `#/staff` | Staff panel (§11.3) — unlisted, PIN-gated |

`app/page.tsx` is the only Next.js route. It renders `<AppRouter/>`, which subscribes to `hashchange`. Unknown hashes redirect to `#/`.

---

## 8. Content pack format

### 8.1 Full example (skeleton)

```json
{
  "schemaVersion": 1,
  "pack": {
    "id": "gone-phishing",
    "name": "Gone Phishing",
    "version": "1.0.0",
    "author": "Fortrafied",
    "updated": "2026-07-31",
    "description": "Spot the phish before the clock runs out."
  },
  "game": {
    "id": "gone-phishing",
    "title": "Gone Phishing",
    "tagline": "Real inbox. Fake senders. 60 seconds.",
    "howToPlay": ["Read the message", "Call it: phish or legit", "Speed is worth points"],
    "icon": "🎣",
    "accent": "#4fc3f7",
    "rules": {
      "mode": "fixed-rounds",
      "roundCount": 8,
      "shuffleRounds": true,
      "shuffleOptions": true,
      "difficultyRamp": true
    },
    "timing": {
      "perRoundSeconds": 15,
      "warnAtSeconds": 5,
      "countdownBeforeStart": 3
    },
    "scoring": {
      "basePoints": 100,
      "difficultyMultiplier": { "easy": 1, "medium": 1.25, "hard": 1.5 },
      "speedBonus": { "maxBonus": 50 },
      "streak": { "enabled": true, "bonusPerStep": 0.1, "maxMultiplier": 2 },
      "penalty": { "wrong": 0, "timeout": 0, "hint": 25 },
      "floorAtZero": true
    },
    "bonus": {
      "enabled": true,
      "kind": "indicators",
      "windowSeconds": 6,
      "pointsPerCorrect": 15,
      "penaltyPerFalsePositive": 10,
      "requireAll": false,
      "skippable": true,
      "floorAtZero": true
    },
    "feedback": {
      "revealMs": 2500,
      "showExplanation": true,
      "showCorrectAnswer": true
    },
    "vocabulary": {
      "indicators": [
        { "id": "lookalike-domain", "label": "Lookalike Domain",
          "description": "Sender domain imitates a trusted brand." },
        { "id": "urgent-language", "label": "Urgent Language",
          "description": "Manufactured time pressure to short-circuit judgment." },
        { "id": "credential-request", "label": "Credential Request" },
        { "id": "link-mismatch", "label": "External Link Mismatch" }
      ]
    },
    "rounds": [ /* see §8.2 */ ]
  }
}
```

### 8.2 Round example (`verdict` × `email`)

```json
{
  "id": "gp-004",
  "interaction": "verdict",
  "difficulty": "medium",
  "tags": ["bec", "display-name-spoof"],
  "prompt": {
    "instruction": "Phish or legit?",
    "bonusInstruction": "Which tells did you spot?"
  },
  "artifact": {
    "renderer": "email",
    "chrome": "microsoft",
    "payload": {
      "from": { "display": "Microsoft 365 Security", "address": "no-reply@ms-365-secure.co" },
      "to": "you@contoso.com",
      "subject": "Unusual sign-in activity — action required",
      "receivedAt": "Tue 09:41",
      "body": "We detected a sign-in from Lagos, NG. If this wasn't you, verify your identity within 24 hours or your account will be suspended.",
      "links": [{ "text": "Verify my account", "href": "https://ms365-secure.co/verify?id=8823" }],
      "attachments": []
    },
    "metadata": {
      "properties": [
        { "label": "Return-Path", "value": "bounce@mail-relay-77.ru", "suspect": true },
        { "label": "SPF", "value": "fail (sender IP is 45.9.148.x)", "suspect": true },
        { "label": "DKIM", "value": "none", "suspect": true }
      ]
    }
  },
  "answer": {
    "primary": "suspicious",
    "bonus": ["lookalike-domain", "urgent-language", "link-mismatch"]
  },
  "bonusOptions": [
    "lookalike-domain", "urgent-language", "link-mismatch",
    "credential-request", "unexpected-attachment", "shortened-url"
  ],
  "explanation": {
    "headline": "Lookalike domain + manufactured urgency",
    "detail": "Microsoft never sends security notices from ms-365-secure.co. The 24-hour suspension threat is the pressure tell.",
    "indicators": [
      "Sender domain is not microsoft.com",
      "Display name doesn't match the address",
      "Deadline-based coercion",
      "Link host differs from the claimed brand"
    ]
  }
}
```

### 8.3 The two-axis registry

The extension point, split along the seam that actually exists in the content:

- **Interactions** decide *how the player answers* and own **all grading logic**. There are very few.
- **Artifacts** decide *what the thing looks like*. They are purely presentational, know nothing about answers, and are freely reusable across games.

Reading the three game descriptions literally suggests ~34 distinct views. Split this way it's **4 interactions × ~19 renderers**, and most of the apparent variety collapses into `chrome` and `flavor` tokens — Word vs. Google Docs is one renderer with two chromes; 14 Drift config formats are three renderers with syntax flavors.

```ts
// app/interactions/types.ts — AXIS 1 (graded)
export interface InteractionModule<TPrimary, TBonus> {
  component: React.ComponentType<InteractionProps<TPrimary>>;
  gradePrimary(response: unknown, answer: TPrimary, cfg: ScoringConfig):
    { correct: boolean; partial: number };
  gradeBonus?(selected: string[], answer: TBonus):
    { hits: string[]; misses: string[]; falsePositives: string[] };
  validate(round: Round, game: GameDef): string[];  // authoring errors, run by CI
}

// app/artifacts/types.ts — AXIS 2 (presentational)
export interface ArtifactProps<TPayload> {
  payload: TPayload;
  chrome?: string;
  flavor?: string;
  phase: 'playing' | 'bonus' | 'feedback';
  /** Set by spot-diff rounds only. Artifacts that support line selection
   *  call onSelectLine; every other renderer ignores these entirely. */
  selectable?: boolean;
  selectedLineIds?: string[];
  revealLineIds?: string[];        // highlighted during feedback
  onSelectLine?(lineId: string): void;
}
```

**Interactions (4):**

| id | Player action | Bonus dimension | Game |
|---|---|---|---|
| `verdict` | Two large buttons | indicators | Gone Phishing |
| `classify` | Level select (+ optional data types) | data types | Sensitive Situation |
| `spot-diff` | Tap the drifted line | severity | Drift Happens |
| `multiple-choice` | 2–4 options, single select | any | universal fallback |

**Artifact renderers (~19), grouped:**

| Group | Renderers | `chrome` / `flavor` |
|---|---|---|
| `comms/` | `email`, `sms`, `chat`, `social`, `qr-prompt`, `mfa-push`, `voicemail` | `microsoft`, `google`, `slack`, `teams`, `linkedin`, `ios`, `android` |
| `docs/` | `doc`, `sheet`, `slides`, `pdf`, `csv`, `db-table`, `cad`, `record`, `contract` | `microsoft`, `google`, `generic`; `record` flavors: `hr`, `ehr` |
| `config/` | `code-pane`, `table-pane`, `hash-pane` | `ini`, `yaml`, `json`, `registry`, `nginx`, `iam-policy`, `firewall` |

Adding a new **communication format, document type, or config syntax** = one file in `app/artifacts/` + one registry line, and it immediately works with every existing interaction. Adding new **content** using existing renderers requires no code at all.

An unknown `renderer` degrades gracefully to a generic monospace/plain renderer with a console warning, so a half-authored pack still plays rather than crashing the booth. An unknown `interaction` is a hard validation failure — there's no safe way to grade it.

### 8.4 Validation

`lib/engine/schema.ts` exports `validatePack(input: unknown): { pack?: ContentPack; errors: string[] }`.

Checks:

- `schemaVersion === 1`; required fields present and correctly typed
- `pack.id` and `game.id` are kebab-case and match
- Every `round.interaction` exists in the interaction registry (hard failure)
- Every `round.artifact.renderer` exists in the artifact registry (warning — degrades, §8.3)
- Each round passes its interaction's `validate()`
- **Every vocabulary id referenced by `answer.bonus` or `bonusOptions` is defined in `game.vocabulary`** — the most common authoring mistake by a wide margin
- `answer.bonus` ⊆ `bonusOptions` — a correct term the player was never offered is unwinnable
- `bonusOptions` contains **at least as many distractors as correct terms** (§6.5)
- `classifications` ranks are unique and contiguous from 0
- Round `id`s unique within the pack; `roundCount` ≤ `rounds.length`
- Numeric ranges sane (non-negative times, multipliers > 0)
- Prompt/tagline length budgets respected — long strings break the booth layout at 4 feet, and this is a real bug, not a nit

Errors are **human-readable and path-prefixed**: `game.rounds[4].answer: index 5 out of range (3 options)`.

`scripts/validate-packs.mjs` runs this over every pack in `content/` and `public/content/`, and is a **required CI step** — an invalid pack fails the build rather than the booth.

---

## 9. Content loading (dual-mode)

Satisfies "works from `file://` **and** over HTTP" without forking the codebase.

```
1. BUNDLED baseline
   content/*.json imported at build time (resolveJsonModule).
   Always present. This is what makes file:// work.

2. RUNTIME overlay  (best effort)
   fetch('content/manifest.json')  ← relative path, no leading slash
     ├─ success → fetch each listed pack, validate, MERGE by pack.id
     │            (runtime pack with same id + higher version wins)
     └─ failure → silently keep bundled set  (this is the file:// path)

3. SIDELOADED  (in-memory, session only)
   Packs pasted/uploaded via #/studio. Highest precedence. Never persisted.
```

`manifest.json`:

```json
{
  "schemaVersion": 1,
  "packs": ["gone-phishing.json", "sensitive-situation.json", "drift-happens.json"]
}
```

**Result:** over HTTP, adding a game is *drop a JSON file + add a manifest line*. Over `file://`, the bundled set is served and adding a game needs a rebuild — an accepted, documented tradeoff of the zero-setup mode.

Loader failures never blank the app. A pack that fails validation is skipped, logged to console, and surfaced in `#/studio`; the remaining games still play.

### 9.1 Making `file://` actually work

Three requirements:

1. **Hash router** (§7) — no path-based routing.
2. **Relative asset paths** — `assetPrefix: './'` so `_next/*` references resolve from the folder.
3. **No image/font files.** Icons are emoji/HTML entities, fonts are system stack — the main site's convention, and it removes a whole class of path bugs.

#### ✅ Spike result (M0.6, 2026-07-31) — **PASSED**

Verified against Next.js **15.5.22** (upgraded from the main site's 15.1.10 — see below), built with `OFFLINE_BUILD=1 npm run build` and loaded from `file:///…/out/index.html` in headless Chrome on macOS:

| Check | Result |
|---|---|
| `_next/*` script and CSS refs are relative (`./_next/…`) | ✅ |
| Page loads and React hydrates with no server | ✅ |
| CSS applies (dark theme, tokens, accent button) | ✅ |
| Hash navigation between routes | ✅ |
| Deep link `index.html#/leaderboard` resolves | ✅ |
| Unknown hash falls back to hub | ✅ |

`OFFLINE_BUILD=1` gates `assetPrefix: './'` so the Pages build keeps using `basePath` and the booth build uses relative paths — one codebase, two targets, no forked config.

**Still to verify at M9.2:** Safari on macOS, and Chrome/Edge on Windows. Chrome-on-macOS passing is strong evidence but is not the whole booth matrix.

#### Next.js version divergence

Pinned to **15.5.22**, not the main site's 15.1.10. `npm audit` on 15.1.10 reported a *critical* advisory (GHSA-3h52-269p-cp9r, dev-server origin verification). None of the reported advisories affect a static export at runtime — they need a server — but the dev-server one is a genuine exposure on developer machines, and shipping a security vendor's app on a knowingly-critical dependency is not defensible. 15.5.22 clears it. Remaining `postcss`/`sharp` advisories are build-time only; `sharp` backs image optimization, which this app never invokes.

**Fallback (build anyway):** `scripts/package-offline.mjs` producing a zip with `out/` plus a `start-booth.command` (macOS) / `start-booth.bat` (Windows) that runs a bundled static server and opens the browser. Now redundant for *launching*, but still worth building because it enables drop-in content packs on booth laptops (§9), which the `file://` path cannot do.

---

## 10. Studio (`#/studio`)

Unlisted authoring aid for building new packs at or before the booth.

- Paste JSON, or drag a `.json` file in
- Live validation with path-prefixed errors (§8.4)
- **Play it immediately** — sideloads into the session at highest precedence
- **Download normalized pack** — re-serialized with consistent key order and defaults filled in, ready to commit to `content/`
- Round-by-round preview: step through every round in feedback state to proof explanations

#### ⚠️ Decision reversed — edits now persist

This section originally said *"never persists — deliberate, so a booth machine can't drift from the committed content."* The shipped admin page (§10.1) **does** persist edits to `localStorage`, because being unable to fix a typo on a booth laptop without a rebuild is a worse problem than drift.

Drift is instead handled by making it impossible to miss:

- A **modified banner** appears app-wide, on every screen, whenever this machine runs edited content.
- **Revert** restores the shipped pack in one click, from the banner or the editor.
- **Download JSON** produces a committable pack, so a good edit becomes real for every booth rather than living on one laptop.
- **Diagnostics** flags an edit that was based on a pack version the deploy has since moved past.

Sideloaded packs (pasted into the raw JSON editor without saving) still evaporate on refresh.

---

### 10.1 The admin page (as built)

One page at `#/admin`, four tabs. `#/studio` and `#/staff` are kept as aliases onto the Content and Ops tabs.

| Tab | Contents |
|---|---|
| **Ops** | Score table, export scores CSV, export captured emails CSV, per-game reset, purge all data |
| **Content** | Pack picker → game settings form, round editor (add/duplicate/delete/reorder), raw JSON editor. Live validation; save is blocked while errors exist |
| **Settings** | Idle abandon timeout, leaderboard dwell, kiosk mode, lead capture on/off, per-game visibility — all per machine |
| **Diagnostics** | Environment, every loaded pack with its source and version, load errors and warnings |

**There is no authentication, by design and by necessity.** A PIN in a static bundle is readable by anyone who opens devtools, so shipping one would imply protection that doesn't exist. What actually limits exposure:

- Every edit is stored in the visitor's own browser. Someone who finds the URL on the public site changes their copy and nobody else's — the deployed content is untouchable from the client.
- The only genuinely sensitive control is the captured-emails export, which only has data on a booth machine. That machine is attended.

If real protection is ever required, it needs a backend — which §1 excludes. The honest alternative is to build the admin only into the offline booth bundle so the public site doesn't contain it at all.

---

## 11. Scoring, leaderboard, and data

### 11.1 Scoring model

Pure functions in `lib/engine/scoring.ts`, all synchronous and unit-tested.

```
roundPoints =
  round(
    (base × difficultyMultiplier[difficulty]           // correctness
     + speedBonus)                                     // speed
    × streakMultiplier                                 // momentum
  ) − hintPenalty

where
  speedBonus       = round(maxBonus × (msRemaining / msLimit))   // 0 if untimed
  streakMultiplier = min(1 + streak × bonusPerStep, maxMultiplier)
  wrong answer     → −penalty.wrong,  streak resets to 0
  timeout          → −penalty.timeout, streak resets to 0
  floorAtZero      → session score never drops below 0
```

Design intent: **speed and streak are the drama.** Booth crowds respond to a visibly climbing multiplier. Default penalties are 0 — punishing wrong answers makes casual players quit; withholding bonus is enough of a signal.

`gradePrimary()` returns `partial ∈ [0,1]`, which scales the correctness term only. A partial answer earns **no speed bonus and does not advance the streak** — it is credit, not a win.

#### Bonus scoring

```
bonusPoints = (hits × pointsPerCorrect) − (falsePositives × penaltyPerFalsePositive)
              floored at 0 when floorAtZero
              all-or-nothing when requireAll (any miss or FP → 0)
```

No speed component, no streak effect (§6.4). The false-positive penalty is what makes the bonus a real decision — without it, selecting every chip is optimal and the phase teaches nothing.

#### Upward-only classification credit (decision 6)

Classification levels are ranked (`Public 0 → Internal 1 → Confidential 2 → Restricted 3`). Credit depends on the **direction** of the error:

```
delta = guess.rank − answer.rank

delta === 0                        → 1.0    exact
delta > 0   (over-classified)      → overCreditFactor ^ delta     default 0.4
delta < 0   (under-classified)     → 0.0
```

So guessing Restricted for a Confidential document earns 40%; guessing Confidential for a Restricted one earns nothing. Over-classifying is a business friction; under-classifying is a breach. The scoring should say so.

The feedback screen must **name this rule when it fires** — "Over-classified. Safer direction, partial credit." Otherwise a practitioner who scores 40 on a 100-point round has no idea why, and at a booth they will ask.

### 11.2 Leaderboard

`localStorage`, per-machine, per-game.

```ts
interface LeaderboardEntry {
  id: string;              // crypto.randomUUID()
  gameId: string;
  initials: string;        // exactly 3 chars, A–Z 0–9, uppercased
  score: number;
  accuracy: number;        // 0–1
  bestStreak: number;
  durationMs: number;
  bonusPoints: number;     // 0 when the bonus phase was disabled or skipped
  mode?: string;           // 'normal' | 'expert' — Drift Happens, §17.3
  packVersion: string;     // scores from different content versions are comparable-ish
  createdAt: string;       // ISO
  email?: string;          // opt-in only, NEVER rendered on the board
}
```

- Keys namespaced `fge_*` (`fge_leaderboard`, `fge_settings`, `fge_leads`).
- All access guarded with `typeof window !== 'undefined'`.
- Top 10 per game displayed; full set retained until purged.
- Ranking: score desc → durationMs asc → createdAt asc.
- A just-set entry is highlighted and scrolled into view on the leaderboard screen.
- Corrupt or unparseable storage is discarded and reinitialized — never a white screen.

### 11.3 Staff panel (`#/staff`)

PIN-gated (PIN in `config/settings.json`, not a secret — it's a mis-tap guard, not security).

- **Export leaderboard → CSV**
- **Export captured leads → CSV** (initials, email, score, timestamp)
- **Purge all data** — leaderboard + leads, confirm dialog, single click
- **Reset leaderboard for one game** — between demo shifts
- Toggle attract loop; set idle timeout
- Pack diagnostics: which packs loaded, from where, at what version, with any validation errors

**Documented operating procedure:** export at end of day, then purge. Ship it in the README.

---

## 12. Booth ergonomics

Requirements that follow from "unattended kiosk in a loud hall":

- **Attract loop.** After N seconds idle (default 45) on the hub, cycle a full-screen title/leaderboard/"Can you beat 1,240?" attract screen. Any input dismisses it.
- **Self-resetting.** Leaderboard auto-returns to the hub after 20s. No session can strand the machine mid-round; an idle timeout during play abandons to the hub.
- **Touch-first.** All targets ≥ 64px. Works on a touchscreen kiosk, a laptop trackpad, and keyboard.
- **Keyboard shortcuts.** `1`–`4` select options, `Space`/`Enter` advance, `Esc` abandons to hub. Practitioners will speedrun it.
- **Fullscreen toggle** and a suppressed context menu in kiosk mode.
- **No dead ends.** Every screen has a visible way back to `#/`.

### 12.1 Accessibility

- WCAG AA contrast on all text, including on per-game accent backgrounds — the engine must check contrast when applying a pack's `accent`, and fall back to a safe foreground.
- Correct/incorrect is **never signalled by color alone** — always an icon plus a word.
- Full keyboard operability; visible focus rings; live regions announcing timer warnings and results.
- `prefers-reduced-motion` disables the timer pulse, score roll-up, and transitions.
- No drag-and-drop anywhere. Every interaction is tap/click/keyboard — chips toggle, lines select, options press. This is a deliberate constraint: drag is the least reliable input on a shared booth touchscreen and the hardest to make accessible.
- `code-pane` line selection is fully keyboard-navigable (`↑`/`↓`/`Enter`) and rows meet the 64px touch target (§17.3).

---

## 13. Build, deploy, and offline packaging

```bash
npm run dev            # next dev --turbo
npm run build          # static export → out/
npm run validate       # node scripts/validate-packs.mjs
npm run package        # node scripts/package-offline.mjs → dist/fortrafied-game-engine-<version>.zip
```

- **GitHub Pages:** Actions workflow mirroring the main site's `nextjs.yml` — `npm ci`, `npm run validate`, `next build`, deploy `out/`. `basePath` injected via `PAGES_BASE_PATH`.
- **CI gate:** `npm run validate` runs before build. An invalid pack fails CI.
- **Booth zip:** `out/` + `start-booth.command` / `start-booth.bat` + a one-page `BOOTH-README.txt` (how to launch, how to reset the leaderboard, how to export leads, who to call).
- `package-lock.json` **must** be committed — CI uses `npm ci`.
- `out/` and `dist/` are git-ignored.

---

## 14. Testing

No test runner is currently in the main site's stack; introduce **`node:test` + `tsx`** (dev dependency only, zero runtime cost) rather than pulling in Jest/Vitest.

| Layer | Coverage |
|---|---|
| `scoring.ts` | Every formula branch: speed bonus at 0/50/100% clock, streak cap, partial credit, floor-at-zero |
| `session.ts` | Reducer transitions, timeout path, lives exhaustion, end-of-rounds |
| `schema.ts` | A fixture per validation rule, each asserting the exact error string |
| Packs | `validate-packs.mjs` over all real content |
| Interactions | `gradePrimary()` / `gradeBonus()` per interaction — pure, no DOM needed. Includes the upward-only credit matrix and the `bonus.enabled: false` regression (§17.2) |
| Manual | A `file://` double-click smoke test on macOS + Windows before every booth event. **Non-negotiable** — it's the failure mode that matters most |

---

## 15. Delivery phases

| Phase | Deliverable | Exit criteria |
|---|---|---|
| **0. Spike** | Next.js export + hash router + `assetPrefix` | A built `out/index.html` routes correctly when double-clicked. Settles §9.1 risk |
| **1. Engine core** | types, schema, loader, session reducer, scoring, storage | Unit tests green; a hardcoded 3-round fixture is playable end to end |
| **2. Shell & chrome** | Hub, GameShell HUD, feedback, summary, leaderboard, theming | One game fully playable and good-looking on a 1080p booth screen |
| **3a. Interactions** | `verdict`, `classify`, `spot-diff`, `multiple-choice` + shared `BonusPhase` | Each has a component, grading, `validate()`, and a keyboard path. Bonus toggles off cleanly (§6.4) |
| **3b. Artifacts** | The renderers §17 calls for, chrome/flavor tokens, `MetadataPanel` | Each recognizable in <1s at 4 feet; `code-pane` rows meet the 64px target |
| **4. Content** | The three starter packs | Reviewed by a practitioner for technical accuracy (§16.7) |
| **5. Booth hardening** | Attract loop, kiosk mode, staff panel, offline zip, a11y pass | Runs unattended for an hour without intervention; passes `file://` smoke test |

---

## 16. Open questions

~~1. Per-game render types~~ — **Resolved.** Replaced by the two-axis registry (§8.3).

2. **QR generation.** Gone Phishing's `qr-prompt` needs *real, scannable* codes (attendees will scan them), and a summary-screen QR to fortrafied.com would be useful. Both conflict with the zero-runtime-dependency rule. Options: (a) commit a ~200-line QR encoder to `lib/`, (b) pre-render SVGs for a fixed set of inert payloads, (c) accept one small dependency. *Recommendation: (b) for content, since the payloads are authored anyway and inert-by-construction is the safer property.*

3. **Fortrafied branding** — reuse the main site's Navbar/Footer, or full-bleed kiosk with no site chrome? *Recommendation: full-bleed. Booth chrome competes with the game and wastes vertical space that the artifact renderers need.*

4. **Sound.** ~~A correct/incorrect sting materially increases booth engagement, but expo halls are loud and neighbors get annoyed.~~ **Decided, built (E5.4, `lib/engine/sound.ts`).** Muted by default with a staff toggle and volume in **#/admin/settings**. Cues are **synthesised with the Web Audio API rather than inlined as base64** — the proposal here was base64, but synthesis costs zero bundle bytes on a build that has to fit on a USB stick, needs no decoding, and behaves identically over `file://`. There are no audio assets anywhere in the project. Rising intervals for good, falling for bad; every cue is under 400 ms and sits on top of feedback that is already complete without it (icon, word, colour, explanation). `voicemail` stays transcript-only, as recommended.

5. **Gauntlet mode** — deferred, but the session model shouldn't foreclose it.

6. **Content volume** — §17 proposes ~20 / ~18 / ~16 round pools drawn down to 8 / 7 / 6. That keeps repeat plays fresh for staff and returning attendees, but it's ~54 authored rounds. Confirm the appetite, or ship thinner pools for v1 and grow them (content packs make this trivially additive).

7. **Content review.** Who signs off on technical accuracy? These artifacts will be read closely by people who do this for a living, and one wrong SPF explanation costs more credibility than the game earns.

---

## 17. Game specifications

### 17.1 Gone Phishing

**Themes:** Email Security · Phishing Simulation · Anti-Phishing · Security Awareness Training · Human Risk Reduction

**One-liner:** Real inbox. Fake senders. Call it before the clock does.

#### Loop

1. One communication renders full-bleed, styled to look like the real client.
2. Player calls it: **Legitimate** or **Suspicious**. Two buttons, thumb-sized.
3. Bonus window (~6s): tap the indicators they spotted, from a chip set containing distractors.
4. Feedback: verdict, the real indicators highlighted **on the artifact itself**, and a one-paragraph why.

#### Composition

- **Interaction:** `verdict`, `answer.primary ∈ { "legitimate" | "suspicious" }`
- **Bonus:** `kind: "indicators"`
- **Artifacts:** `email`, `sms`, `chat` (Teams/Slack chrome), `social` (LinkedIn chrome), `qr-prompt`, `mfa-push`, `voicemail`

Each renderer must be **recognizable in under a second from across a booth** — the iOS message bubble, the Teams compose bar, the MFA "Approve / Deny" sheet, the LinkedIn InMail card. Fidelity of chrome is what sells the artifact; the body text carries the puzzle.

Two renderers need special handling:

- **`qr-prompt`** — the QR must be a real, scannable code, generated client-side to an inert payload (`https://fortrafied.com/qr-demo`), never an actual lure. Booth attendees *will* scan it. Generating QR without a dependency means a small committed generator or pre-rendered SVGs — flagged in §16.
- **`voicemail`** — a transcript card with a fake waveform and duration. No audio playback — §16.4 settled that sound means short synthesised cues only, never artifact audio.

#### Indicator vocabulary (starter)

`spoofed-sender` · `lookalike-domain` · `urgent-language` · `unexpected-attachment` · `credential-request` · `shortened-url` · `qr-code-lure` · `mfa-fatigue` · `link-mismatch` · `unusual-payment-request` · `external-sender` · `reply-to-mismatch` · `generic-greeting` · `too-good-to-be-true`

#### Authoring rules

1. **Legitimate items must be genuinely scary.** A real Microsoft security alert, a real password-expiry notice. If every alarming message is a phish, the game teaches pattern-matching on tone instead of on evidence — and practitioners will spot the tell in one round.
2. **Legitimate rounds get `bonus: []`** — no indicators to find. The bonus phase auto-skips, and this must be a supported, non-degenerate case.
3. **Distractors matter.** `bonusOptions` for an email phish should include `qr-code-lure` even though there's no QR.
4. **Headers are the expert path.** Put SPF/DKIM/DMARC failures and `Return-Path` mismatches in `artifact.metadata`. Casual players ignore the drawer and play on vibes; practitioners open it and get certainty. Same round, two depths.

#### Config

```
timing:  perRoundSeconds 15 · warnAtSeconds 5 · countdownBeforeStart 3
rules:   fixed-rounds · roundCount 8 · shuffle · difficultyRamp
scoring: base 100 · speedBonus 50 · streak +10%/step, cap 2.0 · penalties 0
bonus:   6s · +15/correct · −10/false positive · floorAtZero
pool:    ~20 rounds, balanced ~55% suspicious / 45% legitimate
```

---

### 17.2 Sensitive Situation

**Themes:** Data Classification · Data Security · DLP · DSPM · Compliance · Sensitive Data Handling

**One-liner:** Open the file. Call the classification. Don't under-label it.

#### Loop

1. A realistic document/record preview renders, with a **Properties** drawer holding docprops, labels, or headers.
2. Player picks one classification: **Public / Internal / Confidential / Restricted**.
3. Bonus window: tap the kinds of protected data present. **Four chips per round** — the correct terms plus plausible near-misses.
4. Feedback: correct level, the passages that drove it, and — when relevant — the marking that was *wrong*.

#### Composition

- **Interaction:** `classify`, `answer.primary` = a classification id
- **Bonus:** `kind: "data-types"`
- **Artifacts:** `doc`, `sheet`, `slides`, `pdf`, `email`, `csv`, `db-table`, `cad`, `record` (`hr` / `ehr` flavors), `contract`

Microsoft and Google variants are **the same renderer with `chrome: "microsoft" | "google"`** — different title bar, ribbon, and accent. One component, two skins, no duplicated logic.

#### Classification vocabulary

| id | label | rank | definition |
|---|---|---|---|
| `public` | Public | 0 | Safe for public release |
| `internal` | Internal | 1 | Business information not intended for public release |
| `confidential` | Confidential | 2 | Sensitive business, customer, or operational information |
| `restricted` | Restricted | 3 | Regulated data, credentials, payroll, SSNs, export-controlled content, M&A, security keys |

Ranks drive the upward-only partial credit in §11.1. **Definitions are shown in-game**, on the briefing screen and as tap-to-expand text under each option — a booth player cannot be expected to know Fortrafied's taxonomy cold, and guessing blind isn't a game.

#### Data-type vocabulary

Labelled plain-English-first with the acronym retained, so a passer-by can play and a practitioner still reads their own taxonomy:

| id | Label | Covers |
|---|---|---|
| `pii` | Personal data (PII) | Names, addresses, national IDs, dates of birth |
| `pci` | Payment cards (PCI) | Card numbers, expiry dates, security codes |
| `phi` | Health data (PHI) | Diagnoses, treatment, allergies tied to a person |
| `financial` | Financial records | Salary, revenue, forecasts, bank details, M&A |
| `credentials` | Credentials & keys | Passwords, API keys, tokens, private keys |
| `ip` | Intellectual property | Designs, source code, formulas, unreleased detail |
| `itar-cui` | Export-controlled (ITAR/CUI) | Defence or dual-use technical data |

This deliberately mirrors **fortrafied.com's own builtin classifier set** (PII, PCI, PHI, Financial, Credentials). Naming the categories the product detects is the reason the game belongs at a Fortrafied booth; specific data types ("Names", "Addresses", "SSNs") were considered and rejected — they need no judgment, and the list grows rather than shrinks.

**Difficulty is tuned by curation, not by vocabulary size.** Every round offers exactly **4** chips with at least as many distractors as correct answers, so "select everything" always loses points. An earlier version offered all 7 terms on almost every round against ~1.4 correct answers, which made the bonus a memory test rather than a judgment.

`financial` is never offered as correct alongside `pci` on the same round — card data is financial, and overlapping terms make a round two reasonable people would score differently.

#### The data-type toggle (hard requirement)

Per §6.4, `bonus.enabled: false` must remove the data-type step completely — the player is asked *only* for the classification, scoring is unaffected, and no other part of the game changes shape. Both configurations ship as validated packs, and **both are covered by tests**, because this is an explicit product requirement and therefore a regression risk.

#### Metadata mismatch — the heart of the game

The most valuable content is documents where the **marking disagrees with the contents**:

- A deck footered `Internal Use Only` whose appendix lists customer PANs → **Restricted**
- A Purview label of `Confidential` on a genuinely public press release → **Public** (over-labeled)
- A CAD file with no marking at all whose title block reads `ITAR-CONTROLLED` → **Restricted**
- An HR record correctly labeled, to prove markings aren't always lies

Author these with `metadata.*.suspect: true`. Feedback highlights the misleading marking and names it. This is where a DLP vendor's game earns its credibility with a DLP-literate crowd.

#### Config

```
timing:  perRoundSeconds 20 · warnAtSeconds 6      (reading takes longer than judging)
rules:   fixed-rounds · roundCount 7 · shuffle · difficultyRamp
scoring: base 100 · speedBonus 40 · overCreditFactor 0.4 · penalties 0
bonus:   10s · +12/correct · −5/false positive · 4 chips · descriptions shown
pool:    ~18 rounds spanning every renderer, ≥5 with suspect metadata
```

---

### 17.3 Drift Happens

**Themes:** File Integrity Monitoring · Secure Configuration Management · Change Detection · Configuration Drift · Baseline Monitoring · "Who Changed What?"

**One-liner:** Two configs. Several changes. One of them will get you owned.

#### Loop

1. **Normal:** known-good on the left, current on the right, side by side.
   **Expert:** known-good alone, then *Continue* → current only. The comparison happens in the player's head.
2. Player taps the risky line.
3. Bonus window: tap **every other line that changed**. The risky one is already marked and locked.
4. Feedback: the risky line highlighted, benign changes dimmed and labeled as benign, and a sentence on what it exposes.

#### Composition

- **Interaction:** `spot-diff`, `answer.primary = { lineIds: string[] }`
- **Bonus:** `kind: "diff-lines"` — the remaining differences
- **Artifacts:** `code-pane` (ini · yaml · json · registry · nginx · iam-policy · firewall), `table-pane` (AD group membership, DB permissions, cloud storage ACLs), `hash-pane` (file integrity comparison)

The 14 view types in the brief are **three renderers plus a `flavor` token**. Firewall rules, Linux config, Kubernetes YAML, Windows registry, GPO, IAM policy, and web server config are all "lines of monospace text with syntax coloring."

#### Line model

```json
{
  "left":  [{ "id": "l1", "text": "deny  0.0.0.0/0:22" }],
  "right": [{ "id": "r1", "text": "allow 0.0.0.0/0:22" }],
  "diffs": [
    { "lineId": "r1", "kind": "changed", "risky": true,
      "severity": "critical", "why": "Exposes SSH to the entire internet." },
    { "lineId": "r7", "kind": "changed", "risky": false,
      "why": "Revision comment bumped. Cosmetic." }
  ]
}
```

**Every round must carry benign diffs alongside the risky one.** A round with exactly one difference isn't a game, it's a spot-the-highlight exercise. Target 3–5 total diffs, 1 risky (occasionally 2, with `requireAll`).

#### Interaction detail (decision 7)

- Lines render as **full-width selectable rows with ≥64px hit height**, not raw text — a 14px monospace line is an unhittable touch target, and this is the single biggest usability risk in the game.
- Monospace, syntax-colored by flavor, generous line spacing. Panes scroll independently in Normal mode; scroll position is **synced** between panes.
- Keyboard: `↑`/`↓` move the row cursor, `Enter` selects.
- A round may set `interaction: "multiple-choice"` instead when the drift isn't localized to one line (e.g. "three separate ACL entries were widened") — the fallback exists, but click-the-line is the default and should carry the pool.

#### Normal vs. Expert (decision 8)

Chosen by the player on the briefing screen, stored on the session, applied to every round in the run.

| | Normal | Expert |
|---|---|---|
| Presentation | side-by-side | sequential, one pane at a time |
| Baseline review | always visible | untimed, player taps *Continue* |
| Round clock | starts at round start | starts when the current config appears |
| Score | ×1.0 | `expertMultiplier`, default ×1.5 |
| Leaderboard | filterable by mode | filterable by mode |

**Expert's baseline-review step is deliberately untimed.** Timing memorization rewards fast reading rather than security judgment, and it punishes anyone who blinks. The clock starts when the current config appears.

Both modes share identical round content — presentation is a session setting, never authored per round. One pool, two difficulties, no duplicated authoring.

#### Config

```
timing:  perRoundSeconds 25 · warnAtSeconds 8      (reading a diff is the whole task)
rules:   fixed-rounds · roundCount 6 · shuffle · difficultyRamp
scoring: base 120 · speedBonus 60 · expertMultiplier 1.5 · penalties 0
bonus:   8s · tap the remaining diffs · +20 each · −15 per wrong flag
pool:    ~16 rounds spanning all three renderers and ≥8 flavors
```
