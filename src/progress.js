// Which walls the player has reached and cleared, saved in the browser.
const KEY_REACHED = 'paintcat.reached';
const KEY_CLEARED = 'paintcat.cleared';

function load() {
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
