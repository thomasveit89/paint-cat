// The wall as a grid of cells: OPEN (bare wall), CLAIMED (painted) or TRAIL (wet paint line).
export const OPEN = 0;
export const CLAIMED = 1;
export const TRAIL = 2;

export const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export class Field {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.cells = new Uint8Array(cols * rows);
    for (let x = 0; x < cols; x++) {
      this.cells[x] = CLAIMED;
      this.cells[(rows - 1) * cols + x] = CLAIMED;
    }
    for (let y = 0; y < rows; y++) {
      this.cells[y * cols] = CLAIMED;
      this.cells[y * cols + cols - 1] = CLAIMED;
    }
    this.interior = (cols - 2) * (rows - 2);
    this.claimedInterior = 0;
  }

  idx(x, y) { return y * this.cols + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.cols && y < this.rows; }
  get(x, y) { return this.inside(x, y) ? this.cells[y * this.cols + x] : -1; }
  set(x, y, v) { this.cells[y * this.cols + x] = v; }
  isOpen(x, y) { return this.get(x, y) === OPEN; }

  // A border cell is a painted cell that touches bare wall (8-neighbourhood). The cat runs on these.
  isBorder(x, y) {
    if (this.get(x, y) !== CLAIMED) return false;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const v = this.get(x + dx, y + dy);
        if (v === OPEN || v === TRAIL) return true;
      }
    return false;
  }

  get percent() { return this.claimedInterior / this.interior; }

  // Close the trail. villainCells: [{cx, cy, ref, protect, float}] for villains living in the open field.
  // A villain in the air (float) doesn't hold on to the area under it: it counts as being in the biggest bare
  // area, and lands somewhere there afterwards. Otherwise a leap would keep a just-closed area from filling.
  // Returns { trail, filled (ordered by distance from the trail, for the reveal animation),
  //           squashed: [ref], filledCount }
  capture(villainCells, squashShare) {
    const { cols, rows, cells } = this;
    const trail = [];
    for (let i = 0; i < cells.length; i++) if (cells[i] === TRAIL) { cells[i] = CLAIMED; trail.push(i); }

    // label open regions (4-connected)
    const label = new Int32Array(cells.length).fill(-1);
    const regions = [];
    const queue = new Int32Array(cells.length);
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] !== OPEN || label[i] !== -1) continue;
      const id = regions.length;
      let head = 0, tail = 0;
      queue[tail++] = i; label[i] = id;
      while (head < tail) {
        const c = queue[head++];
        const x = c % cols, y = (c / cols) | 0;
        if (x > 0) { const n = c - 1; if (cells[n] === OPEN && label[n] === -1) { label[n] = id; queue[tail++] = n; } }
        if (x < cols - 1) { const n = c + 1; if (cells[n] === OPEN && label[n] === -1) { label[n] = id; queue[tail++] = n; } }
        if (y > 0) { const n = c - cols; if (cells[n] === OPEN && label[n] === -1) { label[n] = id; queue[tail++] = n; } }
        if (y < rows - 1) { const n = c + cols; if (cells[n] === OPEN && label[n] === -1) { label[n] = id; queue[tail++] = n; } }
      }
      regions.push({ id, size: tail, cells: queue.slice(0, tail), villains: [], protect: false });
    }

    let biggest = null;
    for (const r of regions) if (!biggest || r.size > biggest.size) biggest = r;
    for (const v of villainCells) {
      const id = v.float ? (biggest ? biggest.id : -1) : this.regionOf(label, v.cx, v.cy);
      if (id >= 0) { regions[id].villains.push(v.ref); if (v.protect) regions[id].protect = true; }
    }

    const withVillains = regions.filter((r) => r.villains.length);
    let largest = null;
    for (const r of withVillains) if (!largest || r.size > largest.size) largest = r;

    const toFill = [];
    const squashed = [];
    for (const r of regions) {
      if (!r.villains.length) toFill.push(r);
      else if (r !== largest && !r.protect && r.size < squashShare * this.interior) {
        toFill.push(r);
        squashed.push(...r.villains);
      }
    }

    // mark and order by BFS distance from the trail for a nice "paint flowing" reveal
    const fillMark = new Uint8Array(cells.length);
    let filledCount = 0;
    for (const r of toFill) for (const c of r.cells) { fillMark[c] = 1; filledCount++; }
    const ordered = [];
    let head = 0;
    const q = [];
    const seen = new Uint8Array(cells.length);
    for (const t of trail) { q.push(t); seen[t] = 1; }
    // distance stored parallel to q
    const qd = new Int32Array(cells.length + trail.length);
    for (let k = 0; k < trail.length; k++) qd[k] = 0;
    while (head < q.length) {
      const c = q[head]; const d = qd[head]; head++;
      const x = c % cols, y = (c / cols) | 0;
      const ns = [x > 0 ? c - 1 : -1, x < cols - 1 ? c + 1 : -1, y > 0 ? c - cols : -1, y < rows - 1 ? c + cols : -1];
      for (const n of ns) {
        if (n < 0 || seen[n] || !fillMark[n]) continue;
        seen[n] = 1; qd[q.length] = d + 1; q.push(n);
        ordered.push({ i: n, d: d + 1 });
      }
    }
    for (const r of toFill) for (const c of r.cells) if (!seen[c]) ordered.push({ i: c, d: 1 });

    for (const r of toFill) for (const c of r.cells) cells[c] = CLAIMED;
    this.claimedInterior += trail.length + filledCount;

    return { trail, filled: ordered, squashed, filledCount };
  }

  regionOf(label, cx, cy) {
    for (let r = 0; r <= 3; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = cx + dx, y = cy + dy;
          if (this.inside(x, y) && label[this.idx(x, y)] >= 0) return label[this.idx(x, y)];
        }
    return -1;
  }

  clearTrail() {
    const out = [];
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] === TRAIL) { this.cells[i] = OPEN; out.push(i); }
    return out;
  }

  randomOpenCell(rng = Math.random, avoid = null, minDist = 0) {
    for (let tries = 0; tries < 500; tries++) {
      const x = 2 + Math.floor(rng() * (this.cols - 4));
      const y = 2 + Math.floor(rng() * (this.rows - 4));
      if (this.get(x, y) !== OPEN) continue;
      // keep a margin from painted cells
      let ok = true;
      for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3 && ok; dx++) if (this.get(x + dx, y + dy) !== OPEN) ok = false;
      if (!ok) continue;
      if (avoid && avoid.some((p) => Math.hypot(p.cx - x, p.cy - y) < minDist)) continue;
      return { x, y };
    }
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] === OPEN) return { x: i % this.cols, y: (i / this.cols) | 0 };
    return null;
  }

  // The nearest cell whose whole square of radius `room` (in cells) is bare wall, searched in rings out to maxR.
  // For putting a villain somewhere it fits. Falls back to any bare cell, then null.
  roomyCellNear(cx, cy, room, maxR = 90) {
    const fits = (x, y) => {
      for (let dy = -room; dy <= room; dy++)
        for (let dx = -room; dx <= room; dx++) if (this.get(x + dx, y + dy) !== OPEN) return false;
      return true;
    };
    let fallback = null;
    const check = (x, y) => {
      if (this.get(x, y) !== OPEN) return false;
      if (fits(x, y)) return true;
      if (!fallback) fallback = { x, y };
      return false;
    };
    if (check(cx, cy)) return { x: cx, y: cy };
    for (let r = 1; r <= maxR; r++) {
      // walk the ring's edge only
      for (let d = -r; d <= r; d++) {
        if (check(cx + d, cy - r)) return { x: cx + d, y: cy - r };
        if (check(cx + d, cy + r)) return { x: cx + d, y: cy + r };
        if (d > -r && d < r) {
          if (check(cx - r, cy + d)) return { x: cx - r, y: cy + d };
          if (check(cx + r, cy + d)) return { x: cx + r, y: cy + d };
        }
      }
    }
    return fallback;
  }

  nearestBorder(cx, cy) {
    let best = null, bd = Infinity;
    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < this.cols; x++) {
        if (!this.isBorder(x, y)) continue;
        const d = Math.abs(x - cx) + Math.abs(y - cy);
        if (d < bd) { bd = d; best = { x, y }; }
      }
    return best;
  }
}
