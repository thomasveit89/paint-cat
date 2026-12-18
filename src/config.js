// Global layout + tuning. The game renders at 1920x1080 and is scaled to fit the screen.
export const W = 1920;
export const H = 1080;

export const CELL = 10;            // px per grid cell
export const COLS = 184;           // field width in cells
export const ROWS = 92;            // field height in cells
export const FIELD_X = (W - COLS * CELL) / 2; // 40
export const FIELD_Y = 120;
export const FIELD_W = COLS * CELL;
export const FIELD_H = ROWS * CELL;

export const TARGET = 0.75;        // share of the wall to paint to clear a level
export const SQUASH_SHARE = 0.10;  // a villain trapped in a pocket smaller than this gets squashed
export const PLAYER_SPEED = 17;    // cells per second
export const LIVES = 3;

export const COLORS = {
  bg: 0x2a1f1a,
  ink: 0x3b2a20,
  cream: 0xfff4e0,
  coral: 0xff7a6b,
  teal: 0x22b8b0,
  tealDark: 0x14807a,
  mustard: 0xf2b632,
};

export const FONT = 'Fredoka, "Arial Rounded MT Bold", sans-serif';

export const PAINTING_NAMES = [
  'Sunny Meadow',
  'Coral Dreams',
  'Rooftop Moon',
  'Yarn Galaxy',
  'Autumn Tea',
  'Koi Garden',
  'Winter Village',
  'Jungle Falls',
  'Candy Land',
  'Sunset Beach',
  'Café de Paris',
  'Balloon Hills',
  'Haunted Castle',
  'Desert Oasis',
  'Sunken Treasure',
  'Mountain Lake',
  'Big Top',
  'Northern Lights',
  'Neon City',
  'The Cheese Throne',
];

// Villains per level: a gentle ramp. One new thing at a time, each new villain type first appears
// alongside few others. Boss walls at 10 and 20. After 20 it loops with more and faster pests.
const LEVELS = [
  { mouse: 1 },                                              // 1
  { mouse: 2 },                                              // 2
  { mouse: 1, vacuum: 1 },                                   // 3  new: vacuum
  { mouse: 2, vacuum: 1 },                                   // 4
  { mouse: 1, spider: 1 },                                   // 5  new: border spider
  { mouse: 2, spider: 1 },                                   // 6
  { mouse: 1, bee: 1, spider: 1 },                           // 7  new: bee
  { mouse: 2, vacuum: 1, spider: 1 },                        // 8
  { mouse: 1, crab: 1, vacuum: 1, spider: 1 },               // 9  new: crab
  { boss: 'vacuum', spider: 1 },                             // 10 BOSS: King Vacuum
  { mouse: 2, crab: 1, spider: 1 },                          // 11
  { dasher: 1, mouse: 1, vacuum: 1, spider: 1 },             // 12 new: dasher
  { bee: 2, mouse: 1, spider: 1 },                           // 13
  { crab: 2, dasher: 1, spider: 1 },                         // 14
  { mouse: 2, bee: 1, vacuum: 1, spider: 1 },                // 15
  { dasher: 1, crab: 1, bee: 1, vacuum: 1, spider: 1 },      // 16
  { mouse: 2, dasher: 1, bee: 1, spider: 2 },                // 17
  { crab: 2, bee: 1, vacuum: 1, dasher: 1, spider: 2 },      // 18
  { mouse: 2, dasher: 1, bee: 1, crab: 1, vacuum: 1, spider: 2 }, // 19
  { boss: 'rat', bee: 1, spider: 1 },                        // 20 BOSS: The Rat King
];
export const LEVEL_COUNT = LEVELS.length;

export function levelConfig(n) {
  const loop = Math.floor((n - 1) / LEVELS.length);
  const cfg = { ...LEVELS[(n - 1) % LEVELS.length] };
  if (loop > 0) {
    cfg.mouse = (cfg.mouse || 0) + loop;
    cfg.bee = (cfg.bee || 0) + Math.floor(loop / 2);
  }
  // starts a bit slower than before and ramps gently: L1 0.85, L10 ~1.12, L20 ~1.42
  cfg.speedMul = Math.min(1.6, 0.85 + (n - 1) * 0.03);
  cfg.painting = ((n - 1) % PAINTING_NAMES.length) + 1;
  return cfg;
}
