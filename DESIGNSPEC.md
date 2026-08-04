# Design Spec — Fortra product theme

Derived from three reference pages in [templates/](templates/):

| File | Source product | What it establishes |
|---|---|---|
| [`welcome-page-reference.html`](templates/welcome-page-reference.html) | Fortra platform home | Hero, feature strip, stat grid, CTA, footer, button family |
| [`question-page-reference.html`](templates/question-page-reference.html) | Suspicious Email Analysis (incident detail) | Shell, cards, uppercase field grid, tabs, zebra tables |
| [`results-reference.html`](templates/results-reference.html) | Cloud Email Protection (message detail) | Trust banner, signal pills, factor rows, collapsibles, data tables |

The last two are the product this booth game is imitating. That matters more than
it sounds: a practitioner who has triaged a real phishing report should recognise
the surface, because recognition is what makes a marketing demo land. The goal is
not a colour swap — it is that **the game's verdict screen and Cloud Email
Protection's verdict screen are visibly the same idea**.

**Contents**

1. [What the three pages agree on](#1-what-the-three-pages-agree-on)
2. [Colour](#2-colour)
3. [Type](#3-type)
4. [Shape, spacing, borders](#4-shape-spacing-borders)
5. [Components](#5-components)
6. [Mapping onto the game](#6-mapping-onto-the-game)
7. [Deliberate divergences](#7-deliberate-divergences)
8. [Contrast audit](#8-contrast-audit)

---

## 1. What the three pages agree on

All three share, byte-for-byte, the same:

- `background: #17191c`, `color: #e6e6e6`
- `font-family: "Segoe UI", Arial, sans-serif`
- a topbar: `#1e4a4a` dark teal, `FORTRA` wordmark in `#5fd0d0`, a `#4a7373`
  vertical divider, then the **product name** in plain white
- cards: `#202225` on `#2a2d31` borders at `4px` radius
- a teal/mint accent family used for every affordance that means "act" or "good"

That consistency is the theme. Two of the three also share a 220px sidebar
(`#1c1e22`) and a `.shell { display: flex }` layout; the marketing page drops the
sidebar for a full-width single column. **The topbar is the invariant, the
sidebar is not** — which is the licence this project needs, since a kiosk game
has no navigation tree.

---

## 2. Colour

### Surfaces

| Token | Value | Where the references use it |
|---|---|---|
| `--bg` | `#17191c` | page background, all three |
| `--bg-deep` | `#14171a` | hero band, slightly darker than the page |
| `--surface` | `#202225` | cards |
| `--surface-2` | `#26292e` | zebra rows, nav hover, inset URL boxes |
| `--surface-3` | `#1c1e22` | sidebar, feature strip, footer nav |
| `--border` | `#2a2d31` | every card, section rule, and table row |
| `--border-2` | `#3a3d42` | outline-button borders, inset boxes |

Six surface values inside a 12-unit lightness range. The palette works by
*stacking near-identical greys*, not by contrast — depth comes from the 1px
`#2a2d31` rules, not from tonal jumps.

### Brand

| Token | Value | Role |
|---|---|---|
| `--brand-teal` | `#1e4a4a` | topbar only |
| `--brand-teal-line` | `#4a7373` | the divider inside the topbar |
| `--brand-cyan` | `#5fd0d0` | the `FORTRA` wordmark, and only that |
| `--accent` | `#2fd0a0` | links, tab underline, active borders, badges |
| `--accent-hi` | `#6fe0c0` | solid buttons, hero stat numbers, feature icons |
| `--accent-deep` | `#2a4a44` | filled circle behind a feature icon |
| `--on-accent` | `#0d1f1c` | text on a solid mint button |

Note the discipline: **`#5fd0d0` is the logo and nothing else**. The interactive
mint (`#2fd0a0` / `#6fe0c0`) is a different hue, so "Fortra" never reads as a
button. Worth preserving.

### Status

The results page is the authority here, because it is the page whose whole job is
communicating a verdict.

| Token | Value | Meaning | Reference usage |
|---|---|---|---|
| `--bad` | `#c96a5c` | malicious / untrusted | trust banner, down-chevrons, pill borders |
| `--warn` | `#e2a83a` | suspicious | trust banner, warn chevrons |
| `--good` | `#2fae8f` | trusted / pass | trust banner, up-chevrons, pass pills |
| `--bad-fg` | `#e2a89e` | bad text on dark | fail pill text, collapsible header |
| `--good-fg` | `#6fd7bd` | good text on dark | pass pill text |
| `--bad-bg` | `#2a1f22` | error banner fill | enforcement error |
| `--bad-line` | `#7a3b3b` | error banner border, solid warn pill | |

Three tiers, not two. The real product grades *untrusted → suspicious → trusted*
on a numeric Trust Score, and the banner colour is a function of that score. The
game already scores every round; this is a direct fit.

### Text

| Token | Value | Role |
|---|---|---|
| `--text` | `#e6e6e6` | body |
| `--text-hi` | `#f0f0f0` | field values — deliberately brighter than body |
| `--text-muted` | `#b5b9c0` | descriptions, supporting copy |
| `--text-dim` | `#9aa0a8` | field labels |
| `--text-faint` | `#8a8f98` | breadcrumbs, copy icons, disabled nav |

A five-step text ramp on a six-step surface ramp. Hierarchy in this design is
carried almost entirely by **text colour**, not by size — most of the page is
13–15px, and importance is signalled by how bright it is.

---

## 3. Type

`"Segoe UI", Arial, sans-serif` throughout — the app already uses this.

| Role | Reference | Notes |
|---|---|---|
| Page title | `26px / 400` | **Light weight at large size.** Titles are not bold. |
| Hero title | `34px / 400` | Same restraint, larger. |
| Card title | `18px / 600` | Semibold, the heaviest common weight. |
| Section subheading | `15px / 600` | |
| Body | `14px / 400` | |
| Description | `13.5px, line-height 1.5` | always `--text-muted` |
| Small / meta | `13px` | breadcrumbs, pills, buttons |
| Field label (stacked) | `11px / 700`, uppercase, `0.5px` tracking | the signature detail |
| Button | `13px / 700`, uppercase, `0.5px` tracking | |
| Stat number | `30px / 700`, `--accent-hi` | the one place a number is loud |

Two rules worth stating outright, because both invert the current app:

1. **Big text is light, small text is heavy.** `26px/400` titles above
   `11px/700` uppercase labels. The current app does the opposite — `800`-weight
   titles.
2. **Uppercase + tracking is reserved for labels and buttons.** Never for
   headings, never for body.

---

## 4. Shape, spacing, borders

- **Radius: `3px` buttons, `4px` cards / banners / boxes / tables, `20px` pills,
  `50%` avatars and icon circles.** Essentially square. This is the single
  loudest visual difference from the current app's `12px`/`18px`.
- **Borders: 1px `#2a2d31` everywhere.** Emphasis is a 2px bottom border in
  `--accent` (active tab) or a 2px full border in `--accent` (selected
  thumbnail). Never a shadow — **there is not one `box-shadow` in any of the
  three files**.
- Card padding `20px 24px`; main content padding `20px 28px`.
- Card bottom margin `20–24px`.
- Field grid: two columns, `row-gap: 18px`, `column-gap: 40px` (stacked variant);
  or `110px 1fr 110px 1fr` with `row-gap: 16px` (inline variant).
- Tables: `border-collapse: collapse`, either zebra `#26292e` on odd rows **or**
  a 1px bottom rule per row — the two references pick one each, never both.
- Separated list rows (`.factor-row`) use `border-top` with
  `:first-of-type { border-top: none }` rather than `border-bottom` — so the
  group never ends on a dangling rule.

---

## 5. Components

Nine patterns worth lifting.

### 5.1 Topbar
Full width, `#1e4a4a`, `12px 20px`. Left: glyph cluster, `FORTRA` in `#5fd0d0`,
1px divider, **product name**. Right: context, notifications, avatar. Present on
all three pages, unchanged. This is the strongest single signal of "same
product family".

### 5.2 Trust banner
The results page's centrepiece: a full-width block, `20px 24px`, `4px` radius,
background = the status colour, a shield glyph and the status word at `28px` on
the left, `Trust Score` label at `13px` over the value at `22px/600` on the
right. Class swaps between `.untrusted` / `.suspicious` / `.trusted`.

### 5.3 Signal pills
`border-radius: 20px`, `6px 14px`, `13px`, glyph + label. Four variants:
`pass` (mint border, mint text), `fail` (salmon border, salmon text), `warn`
(**solid** `#7a3b3b` fill, white text — reserved for the single most damning
finding), `neutral` (grey). Severity is encoded as *outline vs fill*, not just
hue.

### 5.4 Factor row
`icon | title + status | description`, split by `border-top`. The icon is a
direction glyph: `▼▼` red = malicious, `▼` orange = suspicious, `▬` / `▲` teal =
neutral-to-good. The middle column is a fixed `180px`. This is the product's
"here is *why* we scored it that way" component — the closest thing in the
reference set to a teaching moment.

### 5.5 Card with title row
`.card-title-row` puts the `18px/600` title left and either a badge or a cluster
of `.btn-outline` actions right.

### 5.6 Field grid
Two variants (stacked uppercase / inline `110px 1fr`). Values are `--text-hi`;
links inside values are `--accent`; a copy glyph in `--text-faint` trails
copyable values.

### 5.7 Tabs
Flat row, `32px` gaps, 1px bottom rule across the whole row, active tab gets
white text and a `2px solid var(--accent)` bottom border. No pills, no fills.

### 5.8 Collapsible
1px bordered block, header row with label left and count + caret right, body
separated by a top rule. Gets `border-color: --bad-line` and salmon header text
when it holds malicious content.

### 5.9 Stat block
Big mint number (`30px/700`), muted description, category label (`16px/600`),
then a list of underlined mint links. The marketing page's rhythm.

### Buttons

| Class | Style |
|---|---|
| `.btn-solid` | `#6fe0c0` fill, `#0d1f1c` text, `3px`, uppercase 13px/700 |
| `.btn-outline-green` | transparent, `1px #6fe0c0`, mint text, same metrics |
| `.btn-outline` | transparent, `1px #3a3d42`, `#d5d5d5` text, `8px 14px` |
| `.link-btn` | no border, `#2fd0a0`, `13px/600`, glyph + label |

Marketing CTAs carry a trailing `↗`; in-app actions carry a leading glyph.

---

## 6. Mapping onto the game

The reference set is a triage product; this is a triage game. Most components map
without invention:

| Reference component | Game surface |
|---|---|
| Topbar | Every screen — wordmark + the current game as "product name" |
| Hero + CTAs | Hub header, briefing screen |
| Feature strip (icon circle + heading + copy) | Game cards on the hub |
| **Trust banner** | **Verdict flash and summary header** — status colour by result |
| Trust Score | Round points / session score, in the banner's right slot |
| **Signal pills** | **Bonus phase chips** — pass/fail/neutral map to hit/false-positive/unselected |
| **Factor rows** | **Feedback explanation** and the "What you missed" recap |
| Uppercase field grid | Artifact metadata panel, HUD stat labels |
| Collapsible (malicious variant) | Metadata panel, with the suspect variant |
| Tabs | Admin tabs |
| Data table | Leaderboard |
| Stat block (big mint number) | Summary stats |
| Error banner | Out-of-lives / timeout notices |

Two of these are not cosmetic. **Signal pills** already encode
hit/miss/false-positive in the exact three-way distinction the bonus phase grades
on, and **factor rows** are structurally the explanation component the feedback
screen hand-rolled. Adopting them makes the game read as the product's own
output rather than as a quiz with the product's colours.

---

## 7. Deliberate divergences

Six places where the references are followed in spirit but not literally. Each is
a booth constraint the source app does not have.

1. **Type scale stays larger.** The references are a desk app at 13–15px. This is
   read from ~4 feet on a booth monitor (SPEC §12). The *ratios, weights, casing,
   and colour ramp* are adopted; the absolute sizes stay on the existing booth
   scale.
2. **Touch targets stay 64px.** Reference buttons are `12px 20px` — fine for a
   mouse, too small for a finger on a kiosk. Reference *styling*, existing
   `--touch` minimum.
3. **No sidebar.** A kiosk game has no navigation tree; the marketing page shows
   the topbar works without one.
4. **Trust-banner foreground is computed, not `#fff`.** The reference hardcodes
   white on all three status colours. White on `#e2a83a` is **2.12:1** and on
   `#2fae8f` is **2.77:1** — both fail AA, and one of them is the *suspicious*
   state, which this game shows constantly. The existing contrast guard
   (`lib/engine/contrast.ts`) already picks black or white per background; it
   gets used here. Divergence in service of the same intent.
5. **Per-game accents move into the Fortra family.** The current
   blue/purple/orange trio is off-brand. Accents are re-picked so each game stays
   distinguishable while every one of them reads as Fortra.
6. **`#6a5acd` is ignored.** The avatar purple appears in all three files but is
   a per-user identicon colour, not a brand value. Building on it would be
   reading noise as signal.

---

## 8. Contrast audit

Measured, not assumed. Against `--bg #17191c` unless noted.

| Pair | Ratio | |
|---|---|---|
| `--text` `#e6e6e6` | 14.11 | AA |
| `--text-muted` `#b5b9c0` | 8.95 | AA |
| `--text-dim` `#9aa0a8` on card | 6.05 | AA |
| `--text-faint` `#8a8f98` | 5.42 | AA |
| `--accent-hi` `#6fe0c0` | 10.99 | AA |
| `--accent` `#2fd0a0` | 8.93 | AA |
| `--accent` on card `#202225` | 8.09 | AA |
| `--brand-cyan` on topbar `#1e4a4a` | 5.35 | AA |
| white on topbar | 9.84 | AA |
| `--good` `#2fae8f` | 6.35 | AA |
| `--warn` `#e2a83a` | 8.30 | AA |
| `--bad` `#c96a5c` | 4.78 | AA |
| `--good-fg` `#6fd7bd` | 10.17 | AA |
| `--bad-fg` `#e2a89e` | 8.66 | AA |
| `--on-accent` `#0d1f1c` on `#6fe0c0` | 10.65 | AA |
| black on `--warn` | 9.90 | AA |
| black on `--good` | 7.57 | AA |
| black on `--bad` | 5.70 | AA |
| ~~white on `--warn`~~ | **2.12** | **fails — see §7.4** |
| ~~white on `--good`~~ | **2.77** | **fails — see §7.4** |

Every colour carried over passes AA at normal size. The two that do not are the
two the reference gets wrong, and both are replaced by the contrast guard.
