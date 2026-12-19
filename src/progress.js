// Which walls the player has reached and cleared, saved in the browser.
import { OLD_TO_NEW_LEVEL } from './config.js';

const KEY_REACHED = 'paintcat.reached';
const KEY_CLEARED = 'paintcat.cleared';
const KEY_VERSION = 'paintcat.levels';

// Progress saved with the original 20 levels: move each level to where it sits in the 30-level list,
// so finished walls keep their check mark and the new walls in between are unlocked.
function migrate() {
  if (localStorage.getItem(KEY_VERSION) === '30') return;
  try {
    const map = (n) => OLD_TO_NEW_LEVEL[Math.min(n, OLD_TO_NEW_LEVEL.length) - 1] || 1;
    const reached = Number(localStorage.getItem(KEY_REACHED) || 0);
    if (reached > 0) localStorage.setItem(KEY_REACHED, String(map(reached)));
    const cleared = JSON.parse(localStorage.getItem(KEY_CLEARED) || '[]');
    if (cleared.length) localStorage.setItem(KEY_CLEARED, JSON.stringify(cleared.map(map)));
  } catch (e) {}
  localStorage.setItem(KEY_VERSION, '30');
}

function load() {
  migrate();
  let cleared = [];
  try { cleared = JSON.parse(localStorage.getItem(KEY_CLEARED) || '[]'); } catch (e) { cleared = []; }
  return {
    reached: Math.max(1, Number(localStorage.getItem(KEY_REACHED) || 1)),
    cleared: new Set(cleared),
  };
}

export const progress = {
  ...load(),

  reach(level) {
    if (level > this.reached) {
      this.reached = level;
      localStorage.setItem(KEY_REACHED, String(level));
    }
  },

  clear(level) {
    this.cleared.add(level);
    localStorage.setItem(KEY_CLEARED, JSON.stringify([...this.cleared]));
  },

  unlockAll(count) {
    this.reach(count);
  },
};
