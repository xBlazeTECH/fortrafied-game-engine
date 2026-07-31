#!/usr/bin/env node
/**
 * Builds the booth bundle. MVP.md M8.
 *
 * Produces dist/fortrafied-game-engine-<version>.zip containing:
 *   out/                  the static app
 *   start-booth.command   macOS launcher
 *   start-booth.bat       Windows launcher
 *   BOOTH-README.txt      the one page a booth rep actually needs
 *
 * The app runs by double-clicking out/index.html with no server at all
 * (SPEC §9.1). The launchers exist for the other capability: served over
 * HTTP, content packs in out/content/ are picked up at runtime, so staff can
 * drop in a new pack without a rebuild.
 *
 * Uses the system `zip` — no archiver dependency.
 */

import { spawnSync } from 'node:child_process';
import { chmod, mkdir, readFile, rm, writeFile, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out');
const DIST = path.join(ROOT, 'dist');

const pkg = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
const NAME = `fortrafied-game-engine-${pkg.version}`;
const STAGE = path.join(DIST, NAME);

if (!existsSync(path.join(OUT, 'index.html'))) {
  console.error('out/index.html not found — run: npm run build:offline');
  process.exit(1);
}

console.log(`Packaging ${NAME}…`);

await rm(STAGE, { recursive: true, force: true });
await mkdir(STAGE, { recursive: true });
await cp(OUT, path.join(STAGE, 'out'), { recursive: true });

/* ---- launchers ---------------------------------------------------------- */

const MAC = `#!/bin/bash
# Fortrafied Game Engine — booth launcher (macOS)
#
# You do NOT need this to play. Double-clicking out/index.html works offline.
# Use this when you want to drop new content packs into out/content/ without
# rebuilding the app.

cd "$(dirname "$0")"

PORT=8080
while lsof -i :$PORT >/dev/null 2>&1; do PORT=$((PORT+1)); done

echo "Fortrafied Game Engine"
echo "Serving on http://localhost:$PORT"
echo "Close this window to stop."
echo ""

( sleep 1; open "http://localhost:$PORT" ) &

if command -v python3 >/dev/null 2>&1; then
  python3 -m http.server $PORT --directory out
elif command -v npx >/dev/null 2>&1; then
  npx --yes serve out -l $PORT
else
  echo "No python3 or npx found."
  echo "Open out/index.html directly instead — it works without a server."
  read -n 1 -s
fi
`;

const WIN = `@echo off
REM Fortrafied Game Engine - booth launcher (Windows)
REM
REM You do NOT need this to play. Double-clicking out\\index.html works offline.
REM Use this when you want to drop new content packs into out\\content\\
REM without rebuilding the app.

cd /d "%~dp0"
set PORT=8080

echo Fortrafied Game Engine
echo Serving on http://localhost:%PORT%
echo Close this window to stop.
echo.

start "" "http://localhost:%PORT%"

where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server %PORT% --directory out
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  npx --yes serve out -l %PORT%
  goto :eof
)

echo No python or npx found.
echo Open out\\index.html directly instead - it works without a server.
pause
`;

const README = `FORTRAFIED GAME ENGINE — BOOTH GUIDE
${'='.repeat(52)}

Version ${pkg.version}

TO START THE GAMES
------------------
Open the "out" folder and double-click index.html.

That's it. No install, no internet, no login. The whole thing runs in the
browser and nothing ever leaves the machine.

If the browser opens a blank page, try a different browser (Chrome or Edge
are the safest bets).


DURING THE DAY
--------------
* Attendee picks a game from the menu and plays a short timed run.
* At the end they can add 3 initials to the leaderboard.
* There's an optional "email me my score" box. It is NOT required —
  they can leave it blank or skip the whole screen.
* The machine returns to the menu on its own after each run.

If someone asks "where does my email go?", the honest answer is:
"It's saved on this laptop only. It is never sent anywhere. We export it
at the end of the day, and we wipe the laptop."


THE ADMIN PAGE
--------------
Add  #/admin  to the end of the address bar (the # matters).
There is no password.

  Ops          See all scores. Export scores or captured emails to CSV.
               Reset one game's scores. Purge everything.
  Content      Edit any game: timers, scoring, and the rounds themselves.
  Settings     Idle timeout, kiosk mode, which games appear on this machine,
               and whether to offer the email box at all.
  Diagnostics  Which content loaded and whether anything failed.


TO RESET THE LEADERBOARD
------------------------
Admin -> Ops -> "Reset <game>" for one game, or "Purge all data" for
everything.


AT THE END OF THE EVENT
-----------------------
Admin -> Ops. Export the scores CSV and the emails CSV if you want them,
then "Purge all data" before the laptop goes back in the case.


IF THE GAMES LOOK WRONG
-----------------------
If an orange bar says "Running locally edited content", someone changed the
content on this laptop. Click Revert on that bar to put it back to what
shipped.


ADDING NEW GAME CONTENT
-----------------------
Content lives in out/content/ as .json files.

Over a plain double-click (file://), the games are baked in and adding a
pack needs a rebuild.

To add a pack WITHOUT rebuilding, launch with:
  macOS    start-booth.command
  Windows  start-booth.bat

then drop the .json into out/content/ and add its filename to
out/content/manifest.json.


IF SOMETHING GOES WRONG
-----------------------
1. Refresh the page (Cmd-R / Ctrl-R).
2. Close the browser and open out/index.html again.
3. Try another browser.
4. The games are independent — if one misbehaves, the other two still work.
`;

await writeFile(path.join(STAGE, 'start-booth.command'), MAC, 'utf8');
await writeFile(path.join(STAGE, 'start-booth.bat'), WIN, 'utf8');
await writeFile(path.join(STAGE, 'BOOTH-README.txt'), README, 'utf8');
await chmod(path.join(STAGE, 'start-booth.command'), 0o755);

/* ---- zip ---------------------------------------------------------------- */

const zipPath = path.join(DIST, `${NAME}.zip`);
await rm(zipPath, { force: true });

const zip = spawnSync('zip', ['-rq', zipPath, NAME], { cwd: DIST });
if (zip.status !== 0) {
  console.error('zip failed — the staged folder is still usable at:', STAGE);
  process.exit(1);
}

const { size } = await import('node:fs').then((fs) => fs.promises.stat(zipPath));
console.log(`\n  ${path.relative(ROOT, zipPath)}  (${(size / 1024 / 1024).toFixed(1)} MB)`);
console.log(`  staged at ${path.relative(ROOT, STAGE)}\n`);
console.log('Booth machines: unzip, open out/index.html.');
