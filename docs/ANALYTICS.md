# Analytics

What the Fortrafied Game Engine measures, what each number means, and how to read the export.

**Companion docs:** [SPEC.md](../SPEC.md) · [AUTHORING.md](AUTHORING.md)

---

## Contents

- [Privacy](#privacy)
- [Getting the data](#getting-the-data)
- [Export shape](#export-shape)
- [Aggregates](#aggregates) — the precomputed answers
- [Session records](#session-records) — the raw rows
- [Round records](#round-records)
- [Reading it well](#reading-it-well)
- [Questions worth asking](#questions-worth-asking)

---

## Privacy

**The export is anonymous by construction.** It contains no names, initials, email addresses, or any free text a player typed — only content identifiers (round ids, renderer names, vocabulary terms) and timing.

This is deliberate rather than incidental. The export exists to be handed to an LLM or a colleague, which means an operator will move it off the machine on purpose. Anything identifying would leave with it. A unit test walks the whole payload and fails if any field is *named* after an identifier or any value *looks* like an email address.

Analytics records are stored in `localStorage` under `fge_analytics`, never transmitted, and cleared by **Admin → Ops → Purge all data** along with every other `fge_*` key.

The leaderboard and the opt-in email capture are separate systems. They are **not** part of this export and never will be.

---

## Getting the data

**Admin → Ops → Analytics → Export analytics JSON.**

The file is `analytics-YYYY-MM-DD.json`. It is self-describing: it carries its schema version, a privacy statement, and a `fieldNotes` block with one-line definitions, so it stays interpretable if it's pasted somewhere without this document.

Sessions are capped at the most recent **1,000** per machine, oldest trimmed first.

---

## Export shape

```jsonc
{
  "schema": "fortrafied-game-engine/analytics",
  "schemaVersion": 1,
  "exportedAt": "2026-07-31T18:20:00.000Z",
  "privacy": "Anonymous by construction…",
  "documentation": "docs/ANALYTICS.md defines every field.",
  "fieldNotes": { },      // inline one-liners for the fields that matter most
  "aggregates": { },      // precomputed — start here
  "sessions": [ ]         // raw rows, for anything the aggregates don't cover
}
```

**Aggregates are precomputed on purpose.** An analysis shouldn't have to derive medians over thousands of rows before it can say anything useful.

---

## Aggregates

### `overview`

| Field | Meaning |
|---|---|
| `sessions` | Runs recorded, including abandoned ones |
| `roundsPlayed` | Total rounds answered or timed out across all runs |
| `completionRate` | Share of runs that ended `completed` |
| `abandonRate` | Share that ended `abandoned` — someone walked away |
| `medianScore` | Median final score. **Median, not mean** — one showoff shouldn't move it |
| `medianAccuracy` | Median share of rounds answered correctly, 0–1 |
| `medianDurationSec` | Median play time, **excluding paused time** |
| `medianSecondsPerRound` | Median time spent on a single round |

### `byGame`

Per-game `sessions`, `medianScore`, `accuracy`, `abandonRate`, `medianDurationSec`. A game with a much higher abandon rate is either too long or too hard for a booth.

### `byRound` — the content review queue

**Sorted hardest-first by accuracy.** The top of this list is what to fix.

| Field | Meaning |
|---|---|
| `plays` | Times this round was served |
| `accuracy` | Share answered correctly, 0–1 |
| `timeoutRate` | Share where the clock ran out. High = too much to read, not too hard |
| `hintRate` | Share where the player asked for the hint |
| `medianSeconds` | Median time spent |
| `avgPoints` | Mean points awarded |

A round at **0.0 accuracy over many plays is usually broken, not hard** — a wrong answer key, an ambiguous artifact, or two defensible answers. Check it before assuming the audience is at fault.

### `byDifficulty` — label calibration

Accuracy and median time per authored difficulty label. **If `hard` scores above `medium`, the labels are wrong.** This is the cheapest way to find mislabelled content.

### `byRenderer`

Accuracy per artifact renderer, worst first. A renderer performing far below the others suggests a presentation problem — unreadable at booth distance, or the evidence is somewhere people don't look.

### `byPosition`

Accuracy by position in the run. Reads as a warm-up and fatigue curve: position 1 lower than position 2 means people are still orienting; a decline at the end means the run is too long.

### `verdictBias` — the metric that matters most

Gone Phishing only. `null` if no verdict rounds were answered.

| Field | Meaning |
|---|---|
| `calls` | Verdict rounds answered (timeouts excluded — a timeout is not a call) |
| `falseNegativeRate` | Share of **phishing** items called legitimate |
| `falsePositiveRate` | Share of **legitimate** items called suspicious |
| `missedPhish` | Raw count of false negatives |
| `flaggedLegitimate` | Raw count of false positives |

**Never collapse these into one accuracy number.** Calling a phish legitimate is a breach. Calling a real email suspicious is friction — annoying, occasionally expensive, not a compromise. A population with a 5% false-negative rate and a 30% false-positive rate is in a very different place from the reverse, and the average hides that completely.

### `classification` — over vs under

Sensitive Situation only. `null` if no classify rounds were answered.

| Field | Meaning |
|---|---|
| `exactRate` | Share classified exactly right |
| `overClassifyRate` | Share given a **higher** sensitivity than correct |
| `underClassifyRate` | Share given a **lower** sensitivity than correct |
| `confusion` | `{ expected, chose, count }`, most frequent first |

Same asymmetry as verdict bias, and the reason scoring is upward-only (SPEC §11.1): **over-classifying is business friction; under-classifying is the breach direction.** The confusion matrix shows exactly which pair people conflate — `restricted → confidential` is a different training problem from `public → internal`.

### `bonusTerms` — which tells get missed

Sorted **least-spotted first**.

| Field | Meaning |
|---|---|
| `offered` | Times this term was a correct answer on a round played |
| `spotted` / `missed` | Times it was caught / not caught |
| `falsePositives` | Times it was selected when it did **not** apply |
| `spotRate` | `spotted / offered`. **`null` when `offered` is 0** |

A `null` spot rate means the term was never a correct answer in any round played — so its `falsePositives` count is the finding. People are flagging something that doesn't apply, which is an over-detection problem, not a missed tell. These sort to the bottom so they never masquerade as the hardest item.

### `timing`

| Field | Meaning |
|---|---|
| `medianSecondsToAnswer` | Across answered rounds only |
| `snapJudgementRate` | Share answered with **>75% of the clock left** |
| `timeoutRate` | Share where the clock ran out |
| `hintRate` | Share where a hint was used |

`snapJudgementRate` is not a quality signal on its own. Pair it with accuracy: fast-and-right is expertise, fast-and-wrong is guessing, and they need opposite responses.

### `dropOff`

Abandoned sessions grouped by how many rounds they completed. A spike at one position points at a specific round; a smooth decline points at run length.

---

## Session records

| Field | Meaning |
|---|---|
| `id` | Random per session. Not linked to any person |
| `gameId`, `packVersion` | Which content, which version — scores across versions aren't comparable |
| `mode` | `normal` or `expert` (Drift Happens presentation) |
| `seed` | **Reproduces the exact round order.** Replay a run that produced odd numbers |
| `startedAt`, `endedAt` | ISO timestamps |
| `durationMs` | Play time, **paused time already subtracted** |
| `pausedMs` | Time spent paused |
| `endReason` | `completed` · `out-of-time` · `out-of-lives` · `abandoned` |
| `score`, `accuracy`, `bestStreak` | Final results |
| `roundsPlayed` / `roundsInRun` | Completed vs drawn. Unequal means the run ended early |
| `options` | Which features were on — these change how the numbers should be read |

**`options` matters.** Accuracy with hints enabled isn't comparable to accuracy without; a `time-attack` run isn't comparable to a fixed-round run. Segment before comparing.

---

## Round records

| Field | Meaning |
|---|---|
| `roundId`, `position` | Which round, and where it fell in the run |
| `difficulty`, `interaction`, `renderer`, `tags` | Content attributes to segment by |
| `answered` | `false` means the clock ran out |
| `correct`, `partial` | `partial` is 0–1; below 1 means partial credit, e.g. over-classification |
| `response` / `expected` | **What they chose, and what was right.** The most useful pair in the file |
| `msElapsed` | Time spent on the round |
| `timeRemainingFraction` | Share of the clock unused, 0–1 |
| `hintUsed`, `pointsAwarded` | |
| `bonus` | `null` if the phase didn't run. Otherwise `hits` / `misses` / `falsePositives` |

`response` vs `expected` is where the interesting analysis lives: not just *that* people got a round wrong, but **which wrong answer they picked**. A round where everyone picks the same wrong option has one problem; a round where wrong answers scatter has another.

---

## Reading it well

**Watch the sample size.** A booth produces tens of sessions, not thousands. Treat `plays < 10` on a round as an anecdote. The aggregates don't hide small n — check `plays` before acting.

**Segment by `packVersion` before comparing.** A round edited between versions is a different round.

**Abandoned sessions are in the data on purpose.** Excluding them makes everything look better and hides the one thing only a booth can tell you.

**Booth conditions are not lab conditions.** People are standing up, in a loud room, with someone waiting. Absolute accuracy will be lower than the same content in a training module — the useful signal is *relative*: which rounds, which terms, which direction of error.

**A locally edited machine is not comparable.** If the modified-content banner was showing, that machine was running content nobody else had. Check `packVersion`.

---

## Questions worth asking

Reasonable prompts to pair with the export:

- *Which rounds should be rewritten or retired, and why?* Look at `byRound` (bottom of the accuracy list) crossed with `timeoutRate` — a slow, wrong round is a different problem from a fast, wrong one.
- *Are the difficulty labels honest?* Compare `byDifficulty` accuracy against the intended ordering.
- *Does this audience under-call or over-call risk?* `verdictBias` and `classification` together.
- *What should the next round of content teach?* `bonusTerms`, least-spotted first.
- *Is the run the right length?* `byPosition` and `dropOff`.
- *Is anyone actually reading the artifacts?* `snapJudgementRate` against accuracy.
- *Which specific confusion should the next training slide address?* `classification.confusion`, plus `response` vs `expected` in the raw rows.
