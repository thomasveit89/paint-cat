# Paint Cat 🐱🎨

A cozy territory-capture game: a painter cat rolls paint across a bare wall to reveal a painting,
while mice, a robot vacuum, crabs, bees and a border-crawling spider try to ruin the wet paint.
Paint 75% of the wall to clear it. Boss walls at levels 5 and 10.

All artwork made with Grok Imagine; sounds and music are synthesized in the browser.

## Play
Arrows (or WASD) to steer · F fullscreen · M mute · P pause (Q quits)

Press **L** on the title screen to choose a wall. Walls unlock as you reach them.

## Develop
```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

New art goes into `art/raw/` (see `art/ASSETS.md`), then `node tools/process-art.mjs`
removes the white background, crops and resizes it into `public/assets/`.

Built with [Phaser 3](https://phaser.io) and [Vite](https://vite.dev).
Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
