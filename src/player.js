import { OPEN, CLAIMED, TRAIL, DIRS } from './field.js';
import { CELL, FIELD_X, FIELD_Y, PLAYER_SPEED } from './config.js';

const same = (a, b) => a && b && a.x === b.x && a.y === b.y;
const reverse = (d) => ({ x: -d.x, y: -d.y });

// The cat: always moving. On the border it runs along the edge; arrows steer it into the wall to paint.
export class Player {
  constructor(field, cx, cy) {
    this.field = field;
    this.cx = cx; this.cy = cy;          // the cell we're leaving / sitting on
    this.tx = cx; this.ty = cy;          // the cell we're moving to
    this.progress = 0;
    this.dir = { x: 1, y: 0 };
    this.hand = 1;                        // which side the bare wall is on while running the border
    this.mode = 'border';                 // 'border' | 'drawing'
    this.queued = null; this.queuedAt = 0;
    this.trailPoints = [];                // turn points of the current paint line (cells)
    this.trailStart = null;
    this.speedMul = 1;
    this.events = [];                     // drained by the game: {type: 'startCut'|'capture'|'hitTrail'|'turn'}
    this.time = 0;
    this.hand = this.sideOpen(cx, cy, this.dir, 1) ? 1 : -1;
    this.pickNext();
  }

  get px() { return FIELD_X + (this.cx + (this.tx - this.cx) * this.progress) * CELL + CELL / 2; }
  get py() { return FIELD_Y + (this.cy + (this.ty - this.cy) * this.progress) * CELL + CELL / 2; }

  press(name) {
    const d = DIRS[name];
    this.queued = d; this.queuedAt = this.time;
    // instant turnaround on the border feels much better than waiting for the next cell
    if (this.mode === 'border' && same(d, reverse(this.dir)) && this.field.isBorder(this.cx, this.cy)) {
      [this.cx, this.tx] = [this.tx, this.cx];
      [this.cy, this.ty] = [this.ty, this.cy];
      this.progress = 1 - this.progress;
      this.dir = d;
      this.hand = -this.hand;
      this.queued = null;
    }
  }

  update(dt) {
    this.time += dt;
    if (this.queued && this.time - this.queuedAt > 0.4) this.queued = null;
    this.progress += PLAYER_SPEED * this.speedMul * dt;
    let guard = 0;
    while (this.progress >= 1 && guard++ < 4) {
      this.progress -= 1;
      this.cx = this.tx; this.cy = this.ty;
      this.arrive();
      // just closed a shape: wait until the game has filled it before choosing a way to go
      if (this.awaitingCapture) { this.progress = 0; return; }
    }
  }

  arrive() {
    const f = this.field;
    if (this.mode === 'drawing') {
      const v = f.get(this.cx, this.cy);
      if (v === CLAIMED) {
        this.mode = 'border';
        this.trailPoints.push({ x: this.cx, y: this.cy });
        this.events.push({ type: 'capture' });
        this.awaitingCapture = true;
        this.tx = this.cx; this.ty = this.cy;
        return; // direction is picked in resumeAfterCapture(), once the field is updated
      } else if (v === OPEN) {
        f.set(this.cx, this.cy, TRAIL);
      }
    }
    this.pickNext();
  }

  // Called by the game right after it filled the captured area.
  // Keep the flow of the movement: continue the way we were heading before the last turn
  // (e.g. up -> right -> down lands and keeps going right). A straight cut keeps the old running direction.
  resumeAfterCapture() {
    this.awaitingCapture = false;
    const f = this.field;
    const d = this.dir;
    const perps = [{ x: -d.y, y: d.x }, { x: d.y, y: -d.x }];
    const pref = this.prevDir;
    if (pref && same(pref, perps[1])) perps.reverse();
    const order = [...perps, d, reverse(d)];
    if (!f.isBorder(this.cx, this.cy)) {
      const b = f.nearestBorder(this.cx, this.cy);
      if (b) { this.cx = this.tx = b.x; this.cy = this.ty = b.y; }
    }
    for (const c of order) {
      const nx = this.cx + c.x, ny = this.cy + c.y;
      if (!f.isBorder(nx, ny)) continue;
      this.dir = c; this.tx = nx; this.ty = ny;
      this.hand = this.computeHand(nx, ny, c) || this.hand;
      return;
    }
    this.pickNext();
  }

  // Which side of travel direction d is the bare wall on? 1 = right, -1 = left, 0 = can't tell.
  computeHand(x, y, d) {
    let score = 0;
    for (const k of [-1, 0, 1]) {
      const px = x + d.x * k, py = y + d.y * k;
      for (const h of [1, -1]) {
        const v = this.field.get(px - d.y * h, py + d.x * h);
        if (v === OPEN || v === TRAIL) score += h;
      }
    }
    return Math.sign(score);
  }

  sideOpen(x, y, d, hand) {
    // the cell to the right (hand=1) or left (hand=-1) of travel direction d
    const s = { x: -d.y * hand, y: d.x * hand };
    const v = this.field.get(x + s.x, y + s.y);
    return v === OPEN || v === TRAIL;
  }

  pickNext() {
    const f = this.field;
    const { cx, cy } = this;
    if (this.mode === 'drawing') {
      if (this.queued && !same(this.queued, reverse(this.dir)) && !same(this.queued, this.dir)) {
        this.prevDir = this.dir;
        this.dir = this.queued; this.queued = null;
        this.trailPoints.push({ x: cx, y: cy });
        this.events.push({ type: 'turn' });
      } else if (same(this.queued, this.dir)) this.queued = null;
      const nx = cx + this.dir.x, ny = cy + this.dir.y;
      if (f.get(nx, ny) === TRAIL) { this.events.push({ type: 'hitTrail' }); }
      this.tx = nx; this.ty = ny;
      return;
    }

    // --- border mode ---
    if (!f.isBorder(cx, cy)) {
      const b = f.nearestBorder(cx, cy);
      if (b) { this.cx = this.tx = b.x; this.cy = this.ty = b.y; }
    }
    if (this.queued) {
      const d = this.queued;
      const nx = this.cx + d.x, ny = this.cy + d.y;
      const v = f.get(nx, ny);
      if (v === OPEN) {
        this.mode = 'drawing';
        this.prevDir = this.dir;
        this.dir = d; this.queued = null;
        this.trailStart = { x: this.cx, y: this.cy };
        this.trailPoints = [{ x: this.cx, y: this.cy }];
        this.tx = nx; this.ty = ny;
        this.events.push({ type: 'startCut' });
        return;
      }
      if (f.isBorder(nx, ny)) {
        this.hand = this.sideOpen(nx, ny, d, 1) ? 1 : this.sideOpen(nx, ny, d, -1) ? -1 : this.hand;
        this.dir = d; this.queued = null;
        this.tx = nx; this.ty = ny;
        return;
      }
    }
    // follow the border, keeping the bare wall on our `hand` side (re-checked each step so it can't drift)
    const d = this.dir;
    this.hand = this.computeHand(this.cx, this.cy, d) || this.hand;
    const cands = [d, { x: -d.y, y: d.x }, { x: d.y, y: -d.x }];
    let fallback = null;
    for (const c of cands) {
      const nx = this.cx + c.x, ny = this.cy + c.y;
      if (!f.isBorder(nx, ny)) continue;
      if (this.sideOpen(nx, ny, c, this.hand) || this.sideOpen(this.cx, this.cy, c, this.hand)) {
        this.dir = c; this.tx = nx; this.ty = ny; return;
      }
      if (!fallback) fallback = c;
    }
    const r = reverse(d);
    if (!fallback && f.isBorder(this.cx + r.x, this.cy + r.y)) { fallback = r; this.hand = -this.hand; }
    if (fallback) { this.dir = fallback; this.tx = this.cx + fallback.x; this.ty = this.cy + fallback.y; }
    else { this.tx = this.cx; this.ty = this.cy; }
  }

  // after losing a life: back to where the cut started
  resetTo(cell) {
    this.mode = 'border';
    this.awaitingCapture = false;
    this.cx = this.tx = cell.x; this.cy = this.ty = cell.y;
    this.progress = 0;
    this.trailPoints = [];
    this.queued = null;
    this.pickNext();
  }
}
