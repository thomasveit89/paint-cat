import { FONT } from './config.js';

// A row of keyboard shortcuts drawn as little keycaps on a dark bar, centered at (cx, y).
// items: [[['L'], 'choose a wall'], [['←', '↑', '↓', '→'], 'move'], ...]
export function keyHints(scene, cx, y, items, { size = 28, depth = 0 } = {}) {
  const c = scene.add.container(0, y).setDepth(depth);
  const g = scene.add.graphics();
  c.add(g);
  const capH = Math.round(size * 1.55);
  const pad = Math.round(size * 0.45);
  const keyStyle = { fontFamily: FONT, fontStyle: '700', fontSize: Math.round(size * 0.85), color: '#fff4e0' };
  const labelStyle = { fontFamily: FONT, fontStyle: '500', fontSize: size, color: '#fff4e0' };

  let x = 0;
  const caps = [];
  items.forEach(([keys, label], i) => {
    if (i > 0) x += size * 1.4; // space between groups
    keys.forEach((k, j) => {
      if (j > 0) x += 6;
      const t = scene.add.text(0, -3, k, keyStyle).setOrigin(0.5);
      const w = Math.max(capH, t.width + pad * 2);
      caps.push({ x, w });
      t.setX(x + w / 2);
      c.add(t);
      x += w;
    });
    const l = scene.add.text(x + size * 0.45, 0, label, labelStyle).setOrigin(0, 0.5);
    c.add(l);
    x = l.x + l.width;
  });

  // background bar
  const barPad = size * 0.7;
  g.fillStyle(0x1c1411, 0.82).fillRoundedRect(-barPad, -capH / 2 - barPad * 0.6, x + barPad * 2, capH + barPad * 1.2, (capH + barPad) / 2);
  // keycaps: dark base + raised top face
  for (const { x: kx, w } of caps) {
    g.fillStyle(0x0e0907, 1).fillRoundedRect(kx, -capH / 2 + 4, w, capH, 8);
    g.fillStyle(0x5a4234, 1).fillRoundedRect(kx, -capH / 2, w, capH - 3, 8);
    g.fillStyle(0x6e5241, 1).fillRoundedRect(kx + 3, -capH / 2 + 2, w - 6, capH * 0.45, 6);
    g.fillStyle(0x5a4234, 1).fillRoundedRect(kx + 3, -capH / 2 + capH * 0.25, w - 6, capH * 0.55, 6);
  }
  c.setX(cx - x / 2);
  return c;
}
