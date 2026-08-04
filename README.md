# Fortrafied Game Engine

Timed cybersecurity mini-games for conference booths. Static, offline-capable, no backend, no database, no login, no external API.

Three starter games — **Gone Phishing**, **Sensitive Situation**, and **Drift Happens** — all driven by JSON content packs, so new content ships without touching application code.

## Docs

| Doc | What it's for |
|---|---|
| [SPEC.md](SPEC.md) | Design authority — architecture, schema, scoring, game specs |
| [MVP.md](MVP.md) | Task list for a working prototype |
| [ENHANCEMENTS.md](ENHANCEMENTS.md) | Post-MVP task list |
| [docs/AUTHORING.md](docs/AUTHORING.md) | How to write content — a worked example per interaction |
| [docs/ANALYTICS.md](docs/ANALYTICS.md) | What gets measured, what each metric means, how to read the export |

## Commands

### Which build do I want?

| Goal | Command | Then |
|---|---|---|
| Develop locally | `npm run dev` | open http://localhost:3000 |
| Run offline on a booth laptop | `npm run build:offline` | **double-click `out/index.html`** |
| Deploy to GitHub Pages | `npm run build` | CI does this; `out/` needs a web server |

`npm run build` emits **absolute** `/_next/…` asset paths, so double-clicking its `out/index.html` shows a "this build can't run from a folder" notice instead of the app. Both builds print which target they produced.

**Requires Node ≥ 22.18** (CI uses 24). `npm test` and `npm run validate` execute the engine's TypeScript directly via Node's native type stripping — no build step and no `tsx` dependency — and that landed in 22.18. An older Node fails with a clear message rather than a cryptic one.

```bash
npm install
npm run dev             # dev server at localhost:3000
npm test                # engine unit tests (151)
npm run validate        # validate every content pack
npm run build           # static export to out/  (GitHub Pages target)
npm run build:offline   # static export with relative asset paths (file:// target)
npm run smoke           # play all three games from file:// in headless Chrome
npm run package         # zip the booth bundle into dist/

npm run check           # everything CI runs: validate + docs + token lint + tests + typecheck
npm run check:docs      # validate every JSON example in the authoring guide
npm run check:spelling  # spellcheck packs; artifact typos must be declared
npm run check:versions  # fail if a pack changed without a version bump
npm run lint:tokens     # flag components re-typing a design token as raw hex
npm run new:pack -- <id> "<Title>"              # scaffold a content pack
npm run new:artifact -- <group> <id> "<caption>" # scaffold an artifact renderer
```

`npm run smoke` is the check that matters most: it loads the offline build over
`file://`, plays every game to the summary screen, saves a score, runs one game
with the keyboard only, and fails on any console error. Add `-- --shots` to
capture screenshots into `dist/smoke/`, or `-- --headful` to watch it.

## Two deployment targets

**GitHub Pages** — `npm run build`. `basePath` is injected by the Actions workflow. Content packs are fetched at runtime from `public/content/`, so adding a game is a JSON file plus a manifest line.

**Booth laptop, fully offline** — `npm run build:offline`, then double-click `out/index.html`. No server, no toolchain, no network. Asset paths are relative and routing is hash-based specifically to make this work; see [SPEC.md §9.1](SPEC.md).

## Admin

`#/admin` (also reachable as `#/studio` and `#/staff`) — unlisted, and deliberately **not** password-protected: a PIN in a static bundle is readable by anyone, so implying protection would be worse than being clear there is none.

Note the `#`. Routing is hash-based so the app also works from `file://`, which means `…/fortrafied-game-engine/#/admin`, not `/admin`. Path-style URLs are rescued by `404.html` and redirected to the right hash route, so both forms work when hosted — but only the hash form works offline.

| Tab | What it does |
|---|---|
| Ops | Score table, CSV exports, per-game reset, purge all |
| Content | Edit game settings and rounds, with live validation and a raw-JSON editor |
| Settings | Idle timeout, kiosk mode, per-game visibility, lead capture on/off |
| Diagnostics | What loaded, from where, and anything that failed |

**Analytics** live under Ops: per-round behavioural data aggregated into a content review queue, difficulty calibration, verdict bias, classification confusion, and most-missed tells — exportable as LLM-ready JSON with the field definitions travelling in the file. Anonymous by construction: no names, initials, or email addresses, enforced by test.

Edits save to `localStorage` on that machine only — the deployed content can't be changed from the client. Whenever a machine is running edited content, an orange banner says so on every screen, with one-click **Revert**. **Download JSON** produces a committable pack so a good edit can become real for every booth.

## Artifact gallery

`#/gallery` renders every artifact renderer with a sample payload — the fastest way to check nothing broke, and the closest thing to payload-shape documentation for content authors (`app/components/gallery-samples.ts`). It flags any renderer that has no sample.

## Architecture in one paragraph

A round is the join of two registries. **Interactions** (`app/interactions/`) decide how the player answers and own all grading — there are four. **Artifacts** (`app/artifacts/`) decide what the thing looks like and know nothing about answers, so the same `EmailView` serves both Gone Phishing and Sensitive Situation. Adding a communication format, document type, or config syntax is one file plus one registry line, and it works with every existing interaction immediately. The session itself is a pure `useReducer` in `lib/engine/session.ts` with no DOM dependency, which is why the whole game loop is unit-testable.

```
lib/engine/     types · schema · loader · session · scoring · grading · storage
app/interactions/   verdict · classify · spot-diff · multiple-choice
app/artifacts/      comms/ (7) · docs/ (9) · config/ (3)
lib/qr.ts           dependency-free QR encoder for the quishing rounds
content/            the JSON packs
```

## Tech

Next.js 15 (`output: 'export'`) · React 19 · TypeScript · pure CSS. **Zero runtime dependencies** beyond React and Next; four dev dependencies. Tests, pack validation, and the browser smoke test all run on Node's built-ins.

Nothing leaves the browser. There are no network requests at runtime and no analytics.
