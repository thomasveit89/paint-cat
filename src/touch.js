import Phaser from 'phaser';
import { FONT, COLORS } from './config.js';

// Phones and tablets: the primary pointer is a finger.
// Add ?touch to the URL to try the phone layout on a desktop.
export const IS_TOUCH = typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch'));

// Swipe anywhere to steer. A long drag can steer several times (e.g. draw an "L" with one finger):
// after each recognised swipe the start point moves to where the finger is now.
export function enableSwipe(scene, onSwipe, { threshold = 28, onTap = null } = {}) {
  let start = null, swiped = false, downAt = 0;
  // measure in screen pixels (works the same for mouse and touch, whatever the game's scale)
  const screen = (p) => {
    const ds = scene.scale.displayScale;
    return { x: p.x / ds.x, y: p.y / ds.y };
  };
  scene.input.on('pointerdown', (p) => { start = screen(p); swiped = false; downAt = performance.now(); });
  scene.input.on('pointermove', (p) => {
    if (!start || !p.isDown) return;
    const s = screen(p);
    const dx = s.x - start.x, dy = s.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    start = s;
    swiped = true;
    onSwipe(dir);
  });
  scene.input.on('pointerup', () => {
    // a short touch without a swipe is a tap
    if (start && !swiped && onTap && performance.now() - downAt < 400) onTap();
    start = null;
  });
}

// A big rounded, tappable button. Returns the container.
export function button(scene, x, y, label, onTap, { w = 360, h = 96, size = 44, color = COLORS.teal, depth = 0 } = {}) {
  const c = scene.add.container(x, y).setDepth(depth);
  const g = scene.add.graphics();
  g.fillStyle(0x0e0907, 1).fillRoundedRect(-w / 2, -h / 2 + 7, w, h, h / 2);
  g.fillStyle(COLORS.ink, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  g.fillStyle(color, 1).fillRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, (h - 12) / 2);
  g.fillStyle(0xffffff, 0.22).fillRoundedRect(-w / 2 + 20, -h / 2 + 12, w - 40, (h - 24) * 0.35, 12);
  const t = scene.add.text(0, -2, label, {
    fontFamily: FONT, fontStyle: '700', fontSize: size, color: '#fff4e0', stroke: '#3b2a20', strokeThickness: Math.max(4, size / 7),
  }).setOrigin(0.5);
  c.add([g, t]);
  c.setSize(w, h).setInteractive({ useHandCursor: true }); // container hit area is centred on (0,0)
  c.on('pointerdown', (p, lx, ly, e) => { e?.stopPropagation?.(); scene.tweens.add({ targets: c, scale: 0.94, duration: 70, yoyo: true }); });
  c.on('pointerup', (p, lx, ly, e) => { e?.stopPropagation?.(); onTap(); });
  return c;
}
