# Paint Cat 🐱🎨

### ▶ Play now: **[thomasveit89.github.io/paint-cat](https://thomasveit89.github.io/paint-cat/)**

A cozy territory-capture game for the browser. A chubby painter cat rolls paint across a bare wall,
and every area you close off reveals a piece of a hidden painting. Mice, a robot vacuum, crabs, bees, a leaping frog, a cat-chasing dog and a
border-crawling spider try to bump into the cat or its wet paint line. Paint **75% of the wall** to finish it.

Works on desktop, tablets and phones.

## Features

- **40 walls**, each with its own painting: from Sunny Meadow and Lavender Fields to Moon Picnic and the Bone Palace
- **A gentle difficulty ramp**: one villain at first, new pest types are introduced one at a time
- **Boss walls** on level 10 (👑 King Vacuum: telegraphed charges, dust bunnies), level 20 (👑 The Queen Bee: fires fans of stingers, calls in bees), level 30 (👑 The Rat King: leaps onto your wet line with a shockwave, calls in mice) and level 40 (👑 The Big Bulldog: barks a cone at your wet line, calls in puppies)
- **Power-ups**: 🐟 fish (speed), ⏰ clock (freeze the pests), 🧶 yarn (one-hit shield), ❤️ heart (extra life)
- **Squash bonus**: trap a pest in a small pocket and it gets flattened
- **Level select** with saved progress: walls unlock as you reach them, finished ones get a ✓
- **Sound and music** synthesized live in the browser, no audio files
- **Installable** as an app on phones and tablets ("Add to Home Screen")

## How to play

The cat never stops moving. It runs along the painted edge on its own; steer it into the bare wall to paint a line.
Close the line on any edge and the area without pests gets painted. If a pest touches the cat or the wet line,
you lose a life (3 to start).

| | Desktop | Phone / tablet |
|---|---|---|
| Steer | Arrow keys or WASD | Swipe anywhere (one finger can draw an "L") |
| Choose a wall | **L** on the title screen | **Choose a wall** button |
| Pause | **P** or Esc (then **Q** quits) | ⏸ button in the top bar |
| Fullscreen | **F** | "Add to Home Screen" (opens like an app) |
| Mute | **M** | |

Phones play in landscape. Progress and best score are saved in your browser.

On a phone, the title screen offers **Get the app**: on Android it opens the browser's install prompt,
on iPhone/iPad it shows how to use Share → "Add to Home Screen". It pops up by itself once, on the first visit.

## Made with

- **Artwork:** every sprite, painting and the app icon were generated with **Grok Imagine**, in one consistent cartoon style
- **Code:** written with **Claude Code**
- **Engine:** [Phaser 3](https://phaser.io), bundled with [Vite](https://vite.dev)

## Develop

```sh
npm install
npm run dev        # local dev server
npm run build      # static site in dist/
```

Handy while testing:
- add `?touch` to the URL to see the phone/tablet layout on a desktop
- add `?touch&ios` to preview the iPhone "Add to Home Screen" popup
- type `CATNIP` on the level select screen to unlock all walls

### Project layout

```
src/
  main.js            Phaser setup
  config.js          layout, levels, painting names, tuning
  field.js           the wall grid: capturing areas, squashing pests
  player.js          the cat: border running, cutting, input buffering
  villains.js        mice, dasher, vacuum, crab, bee, frog, dog, border spider
  boss.js            King Vacuum, the Queen Bee, the Rat King and the Big Bulldog
  audio.js           synthesized sound effects and music
  progress.js        saved progress (localStorage)
  touch.js / ui.js   swipe input, buttons, keycap hints
  scenes/            Boot, Title, LevelSelect, Game
public/assets/       processed game art
art/ASSETS.md        the art list used to brief Grok
tools/process-art.mjs  turns raw art into game-ready assets
```

### Adding art

Raw images go into `art/raw/` (kept out of git because of their size; see `art/ASSETS.md` for names and briefs).
Then run:

```sh
node tools/process-art.mjs
```

It removes the white background from sprites, crops animation frames to a shared box so they don't jitter,
resizes paintings to 1920×1080, and builds the app icons.

### Deploy

Every push to `main` builds the game and publishes it to GitHub Pages via `.github/workflows/deploy.yml`.
