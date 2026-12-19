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
  'Lavender Fields',
  'Morning Bakery',
  'Pirate Cove',
  'Dino Valley',
  'Honey Kingdom',
  'Sunflower Farm',
  'Venice Canals',
  'Toy Workshop',
  'Lantern Festival',
  'Lighthouse Storm',
  'Pyramid Sunset',
  'Mushroom Forest',
  'Greek Island',
  'Steam Train',
  'Savanna Safari',
  'Cozy Library',
  'Wild West',
  'Rainy Market',
  'Moon Picnic',
  'Bone Palace',
];

// Villains per level: a gentle ramp over 30 walls. One new thing at a time, each new villain type
// first appears alongside few others, then gets a couple of walls to practice before the next one.
// Boss walls at 10, 20, 30 and 40. After 40 it loops with more and faster pests.
const LEVELS = [
  { mouse: 1 },                                              // 1
  { mouse: 2 },                                              // 2
  { mouse: 1, vacuum: 1 },                                   // 3  new: vacuum
  { mouse: 2, vacuum: 1 },                                   // 4
  { mouse: 1, spider: 1 },                                   // 5  new: border spider
  { mouse: 2, spider: 1 },                                   // 6
  { mouse: 1, vacuum: 1, spider: 1 },                        // 7
  { mouse: 1, bee: 1, spider: 1 },                           // 8  new: bee
  { mouse: 2, bee: 1, spider: 1 },                           // 9
  { boss: 'vacuum', spider: 1 },                             // 10 BOSS: King Vacuum
  { mouse: 1, crab: 1, spider: 1 },                          // 11 new: crab
  { mouse: 1, crab: 1, vacuum: 1, spider: 1 },               // 12
  { mouse: 2, crab: 1, bee: 1, spider: 1 },                  // 13
  { dasher: 1, mouse: 1, spider: 1 },                        // 14 new: dasher
  { dasher: 1, mouse: 1, vacuum: 1, spider: 1 },             // 15
  { crab: 2, dasher: 1, spider: 1 },                         // 16
  { bee: 2, mouse: 1, spider: 1 },                           // 17
  { mouse: 2, bee: 1, vacuum: 1, spider: 1 },                // 18
  { dasher: 1, crab: 1, bee: 1, vacuum: 1, spider: 1 },      // 19
  { boss: 'bee', spider: 1 },                                // 20 BOSS: The Queen Bee
  { frog: 1, mouse: 1, spider: 1 },                          // 21 new: frog
  { frog: 1, mouse: 2, spider: 1 },                          // 22
  { frog: 1, crab: 1, bee: 1, spider: 2 },                   // 23 new: a second spider
  { frog: 2, dasher: 1, spider: 1 },                         // 24
  { mouse: 2, dasher: 1, bee: 1, spider: 2 },                // 25
  { frog: 1, crab: 2, bee: 1, spider: 2 },                   // 26
  { crab: 2, bee: 1, vacuum: 1, dasher: 1, spider: 2 },      // 27
  { frog: 2, mouse: 2, dasher: 1, spider: 2 },               // 28
  { mouse: 2, dasher: 1, bee: 1, crab: 1, frog: 1, spider: 2 }, // 29
  { boss: 'rat', spider: 1 },                                // 30 BOSS: The Rat King
  { dog: 1, mouse: 1, spider: 1 },                           // 31 new: dog (chases the cat)
  { dog: 1, crab: 1, spider: 1 },                            // 32
  { dog: 1, frog: 1, bee: 1, spider: 1 },                    // 33
  { dog: 1, mouse: 2, vacuum: 1, spider: 2 },                // 34
  { dog: 2, spider: 1 },                                     // 35 two dogs
  { dog: 1, dasher: 1, crab: 1, bee: 1, spider: 2 },         // 36
  { dog: 1, frog: 2, mouse: 2, spider: 2 },                  // 37
  { dog: 2, bee: 1, crab: 1, dasher: 1, spider: 2 },         // 38
  { dog: 2, mouse: 2, frog: 1, bee: 1, vacuum: 1, spider: 2 }, // 39
  { boss: 'dog', bee: 1, spider: 2 },                        // 40 BOSS: The Big Bulldog
];

// Which painting (paintN.jpg, PAINTING_NAMES[N-1]) each level reveals. Walls 1–10 are the original ones;
// the new paintings 21–30 sit between the original 11–20. Honey Kingdom is the Queen Bee's wall,
// the Cheese Throne stays with the Rat King.
const PAINTING_ORDER = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  21, 11, 22, 12, 23, 13, 24, 14, 15, 25,
  26, 16, 27, 17, 28, 18, 29, 19, 30, 20,
  31, 32, 33, 34, 35, 36, 37, 38, 39, 40,
];

// Where each of the original 20 levels went in the 30-level list (to carry over saved progress).
export const OLD_TO_NEW_LEVEL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 19, 22, 24, 26, 28, 30];

export const LEVEL_COUNT = LEVELS.length;

export function levelConfig(n) {
  const loop = Math.floor((n - 1) / LEVELS.length);
  const cfg = { ...LEVELS[(n - 1) % LEVELS.length] };
  if (loop > 0) {
    cfg.mouse = (cfg.mouse || 0) + loop;
    cfg.bee = (cfg.bee || 0) + Math.floor(loop / 2);
  }
  // starts slow and ramps gently: L1 0.85, L10 ~1.03, L20 ~1.23, L30 ~1.43, then slower: L40 ~1.55
  cfg.speedMul = Math.min(1.65, n <= 30 ? 0.85 + (n - 1) * 0.02 : 1.43 + (n - 30) * 0.012);
  cfg.painting = PAINTING_ORDER[(n - 1) % LEVELS.length];
  return cfg;
}
