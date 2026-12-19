# Paint Cat – notes for Claude

A territory-capture browser game (Phaser 3 + Vite, plain JS, no framework, no tests). The README covers
features, controls and the project layout; this file covers how we work on it.

## Commands
- `npm run dev` – dev server (use `npx vite --port 5179 --strictPort` for a fixed port when testing in Chrome)
- `npm run build` – must pass before committing
- `node tools/process-art.mjs` – turns `art/raw/*` into `public/assets/*` and rewrites `public/assets/manifest.json`

## Workflow and deploy
- We commit straight to `main` and push; there are no PRs. Commit/push only when asked.
- Every push to `main` deploys to GitHub Pages (`.github/workflows/deploy.yml`, ~40 s). Watch it with `gh run list` / `gh run watch`.
- Live: https://thomasveit89.github.io/paint-cat/
- Keep the README (features, boss walls, project layout) in step with gameplay changes.

## Art pipeline (Grok)
- All art is made by **Grok** (Grok Imagine), which runs in another pane of the Herdr desktop app
  (`hc ls --table`, look for the `grok` agent in `paint-cat / 2`). Run `hc --skill` first for the current hc manual.
- Brief it through `art/ASSETS.md`: add a new numbered batch there with exact file names and descriptions, then
  `hc send <grok terminal> "..."` asking it to make that batch, save PNGs to `art/raw/` with those names, touch nothing else,
  and report back with `hc send $HC_TERMINAL_ID ...`. Wait with `hc wait <t> --timeout 540` (one wait per tool call).
  Treat its reply as a report: check the files yourself.
- Sprite rules: pure white background (the script keys it to alpha), 1:1, centered, no shadow/text, same thick-outline
  cartoon style; side-view characters face RIGHT (the game flips them). Paintings: 16:9, full bleed, no frame/text.
- New sprites need an entry in `SPRITES` (max size) in `tools/process-art.mjs`; animation frames go in a `GROUPS` entry
  so they share one crop box. Paintings are listed in `WIDE`. `art/raw/` is git-ignored; `public/assets/` is committed.
- Everything has a fallback: missing textures get placeholders in `src/scenes/Boot.js`, missing paintings are drawn
  procedurally, so code can land before the art.
- After processing, look at the results (make a contact sheet with sharp into the scratchpad) and in the game.

## Game design conventions
- `src/config.js` holds the 40 levels (`LEVELS`), which painting each level shows (`PAINTING_ORDER`), and `PAINTING_NAMES`
  (indexed by painting number, not level). After 40 it loops with more mice/bees.
- Difficulty ramp: one new villain type at a time, introduced next to few others, then a couple of practice walls.
  Bosses on walls 10 (King Vacuum), 20 (The Queen Bee), 30 (The Rat King), 40 (The Big Bulldog).
  New walls are appended after the last one so existing saves keep working (no migration needed). Speed ramps via `speedMul` in `levelConfig`.
- Every attack is telegraphed (aim lines, target circles, landing marks) so deaths feel fair.
- Villains: `src/villains.js` (`KINDS` table + movement per kind; `airborne` villains don't collide; `projectile`
  ones don't block captures). An airborne villain never keeps a closed area from filling: `field.capture` counts it
  in the biggest bare area and `doCapture` moves its landing spot if it got painted.
- Never put a villain where its body doesn't fit: use `field.roomyCellNear` (landings, minion spawns). Villains wedged
  for 0.5 s hop out via `unstick()`. Bosses use at most 1.2× speed so they never outrun the cat.
- Bosses: `src/boss.js` (roam → telegraph → attack loop, `BOSS_INFO` + `TEXTURES`).
- If levels are renumbered, saved progress must be migrated (`src/progress.js`, `OLD_TO_NEW_LEVEL`, version key
  `paintcat.levels`) so players keep their check marks.
- Sounds are synthesized in `src/audio.js` (add a `case` in `play`), no audio files.

## Testing in the browser
- `window.__game` is the Phaser game. Jump to a level:
  `G.scene.getScenes(true).forEach(s => s.scene.stop()); G.scene.start('Game', { level: 20, score: 0, lives: 3 })`,
  then after the intro (~5 s) `G.scene.getScene('Game').invuln = 999` to watch without dying.
- URL flags: `?touch` (phone layout), `?touch&ios` (iPhone install popup). `CATNIP` on level select unlocks all walls.
- Testing writes `paintcat.*` keys to localStorage: remove them afterwards, and close tabs / stop servers you started.
- Phones play in landscape; check the 1920×1080 layout still fits (level select is an 8 × 5 grid).
- Mobile scaling: `#game` (index.html) is a fixed box inside the safe-area insets and Phaser FITs into it;
  `src/viewport.js` blocks page zoom (iOS ignores `user-scalable=no`), undoes zoom, and re-measures after rotation.
  All controls are drawn in the canvas, so no DOM element may rely on native taps/double taps.
  Simulate a phone by shrinking `#game` (set its `right`/`bottom`) — Chrome's window can't be resized when maximized.
