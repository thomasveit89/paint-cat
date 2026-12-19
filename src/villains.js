import { CLAIMED, OPEN, TRAIL } from './field.js';
import { CELL, FIELD_X, FIELD_Y, FONT } from './config.js';

const toCell = (px, py) => ({ cx: Math.floor((px - FIELD_X) / CELL), cy: Math.floor((py - FIELD_Y) / CELL) });

// Per villain kind: animation frames (used if the textures exist), fallback texture, size on screen, hit radius.
export const KINDS = {
  mouse:  { frames: ['mouse_run1', 'mouse_run2', 'mouse_run3', 'mouse_run2'], fallback: 'mouse', size: 84, r: 27, fps: 12 },
  dasher: { frames: ['mouse_run1', 'mouse_run2', 'mouse_run3', 'mouse_run2'], fallback: 'mouse', size: 84, r: 27, fps: 12, tint: 0xc9a0ff },
  vacuum: { frames: ['vacuum2'], fallback: 'vacuum', size: 104, r: 38, fps: 0 },
  crab:   { frames: ['crab1', 'crab2'], fallback: 'crab1', size: 82, r: 28, fps: 7 },
  bee:    { frames: ['bee1', 'bee2'], fallback: 'bee1', size: 74, r: 24, fps: 20 },
  spider: { frames: ['spider_walk1', 'spider_walk2'], fallback: 'spider', size: 62, r: 18, fps: 10 },
  dust:   { frames: ['dustbunny'], fallback: 'dust_ph', size: 54, r: 18, fps: 0 },
  dog:    { frames: ['dog_run1', 'dog_run2'], fallback: 'dog_ph', size: 92, r: 28, fps: 9 },
  puppy:  { frames: ['dog_run1', 'dog_run2'], fallback: 'dog_ph', size: 64, r: 20, fps: 13 },
  frog:   { frames: ['frog_sit'], fallback: 'frog_ph', size: 80, r: 26, fps: 0 },
  stinger: { frames: ['stinger'], fallback: 'stinger_ph', size: 56, r: 14, fps: 0 },
  bossVacuum: { frames: ['boss_vacuum'], fallback: 'vacuum2', size: 230, r: 84, fps: 0 },
  bossRat:    { frames: ['boss_rat'], fallback: 'mouse', size: 230, r: 70, fps: 0 },
  bossBee:    { frames: ['boss_bee'], fallback: 'bee1', size: 230, r: 70, fps: 0 },
  bossDog:    { frames: ['boss_dog'], fallback: 'dog_ph', size: 240, r: 76, fps: 0 },
};

function framesFor(scene, kind) {
  const k = KINDS[kind];
  const f = k.frames.filter((t) => scene.textures.exists(t));
  return f.length ? f : [k.fallback];
}

// Field villains live in the bare part of the wall and bounce off painted areas.
// Movement styles (all "random but predictable"):
//   mouse  – straight lines, bounces
//   dasher – creeps, then lunges, on a steady rhythm
//   vacuum – smooth wandering curves
//   crab   – only moves straight left/right or up/down, switches axis on a fixed beat
//   bee    – flies straight but in a wavy line
//   frog   – sits, crouches (a landing mark shows where), then leaps. Harmless in the air, so it can
//            jump over the wet line, but it never jumps across paint
//   dog    – chases the cat, but only while it paints: on the edge the dog wanders. When you start a line it
//            needs a moment to notice ("!"), then steers after you, turning slowly; stops to sniff now and then
//   puppy  – the Bulldog's minion: a small, quicker-turning dog that notices you faster and never sniffs
//   stinger – the Queen Bee's dart: flies straight and pops on anything painted
export class FieldVillain {
  constructor(scene, field, kind, x, y, speed, rng) {
    this.scene = scene; this.field = field; this.kind = kind;
    this.def = KINDS[kind];
    this.x = x; this.y = y;
    this.baseSpeed = speed;
    this.r = this.def.r;
    let a = (Math.floor(rng() * 4) * Math.PI) / 2 + Math.PI / 4 + (rng() - 0.5) * 0.5;
    if (kind === 'crab') a = (Math.floor(rng() * 4) * Math.PI) / 2;
    this.angle = a;
    this.vx = Math.cos(a) * speed; this.vy = Math.sin(a) * speed;
    this.t = rng() * 10;
    this.turnPhase = rng() * Math.PI * 2;
    this.crabTimer = 2 + rng() * 1.5;
    this.sniffT = 2.5 + rng() * 2;
    this.alive = true;

    this.frames = framesFor(scene, kind);
    this.frameT = 0; this.frameI = 0;
    this.sprite = scene.add.image(x, y, this.frames[0]).setDepth(20);
    this.baseScale = this.def.size / Math.max(this.sprite.width, this.sprite.height);
    this.sprite.setScale(this.baseScale);
    this.spins = kind === 'vacuum' && this.frames[0] === 'vacuum';
    if (kind === 'frog') {
      this.hop = 'sit';
      this.hopT = 0.8 + rng() * 1.2;
      this.lift = 0;
      this.mark = scene.add.graphics().setDepth(19);
      this.texJump = scene.textures.exists('frog_jump') ? 'frog_jump' : this.frames[0];
    }
  }

  blocked(px, py) {
    const { cx, cy } = toCell(px, py);
    return this.field.get(cx, cy) === CLAIMED || this.field.get(cx, cy) === -1;
  }

  update(dt, frozen) {
    if (!this.alive) { this.mark?.clear(); return; }
    this.t += dt;
    if (this.kind === 'frog') return this.updateFrog(dt, frozen);
    if (frozen) { this.sprite.setPosition(this.x, this.y); return; }
    if (this.kind === 'stinger') return this.updateStinger(dt);

    let speed = this.baseSpeed;
    let wobble = 0;
    switch (this.kind) {
      case 'dasher': {
        const s = Math.sin(this.t * 2.2);
        speed = this.baseSpeed * (s > 0.6 ? 2.6 : 0.45);
        break;
      }
      case 'vacuum':
        this.angle += Math.sin(this.t * 0.9 + this.turnPhase) * 1.4 * dt;
        break;
      case 'crab':
        this.crabTimer -= dt;
        if (this.crabTimer <= 0) {
          this.crabTimer = 2.4;
          // turn 90°, alternating left and right so the path is readable
          this.crabTurn = (this.crabTurn || 1) * -1;
          this.angle += (Math.PI / 2) * this.crabTurn;
          this.bump();
        }
        // scuttle: little speed pulses
        speed = this.baseSpeed * (0.6 + 0.6 * Math.abs(Math.sin(this.t * 9)));
        break;
      case 'bee':
        wobble = Math.cos(this.t * 5 + this.turnPhase) * 160;
        break;
      case 'dog':
      case 'puppy': {
        const dog = this.kind === 'dog';
        if (dog) {
          this.sniffT -= dt;
          if (this.sniffT < 0) {
            // sniffing: stands still for a moment, a window to slip past
            speed = 0;
            if (this.sniffT < -1.1) this.sniffT = 2.4 + Math.random() * 1.2;
            break;
          }
        }
        const p = this.scene.player;
        if (p.mode !== 'drawing') {
          // you're safe on the edge: it loses interest and roams
          this.alertT = 0;
          this.angle += Math.sin(this.t * 0.9 + this.turnPhase) * 1.2 * dt;
          speed = this.baseSpeed * 0.8;
          break;
        }
        // you started painting: a moment to notice you, then the chase
        if (!this.alertT) this.notice();
        this.alertT += dt;
        if (this.alertT > (dog ? 0.7 : 0.4)) this.steerTo(p.px, p.py, dog ? 0.95 : 1.5, dt);
        break;
      }
      default:
        break;
    }
    this.vx = Math.cos(this.angle) * speed - Math.sin(this.angle) * wobble;
    this.vy = Math.sin(this.angle) * speed + Math.cos(this.angle) * wobble;

    const r = this.r * 0.8;
    const nx = this.x + this.vx * dt;
    const sx = Math.sign(this.vx);
    let bx = false, by = false;
    if (this.blocked(nx + sx * r, this.y) || this.blocked(nx + sx * r, this.y - r * 0.7) || this.blocked(nx + sx * r, this.y + r * 0.7)) bx = true;
    else this.x = nx;
    const ny = this.y + this.vy * dt;
    const sy = Math.sign(this.vy);
    if (this.blocked(this.x, ny + sy * r) || this.blocked(this.x - r * 0.7, ny + sy * r) || this.blocked(this.x + r * 0.7, ny + sy * r)) by = true;
    else this.y = ny;
    // reflect the heading: only flip the part that points into the wall
    if (bx && Math.sign(Math.cos(this.angle)) === sx) this.angle = Math.PI - this.angle;
    if (by && Math.sign(Math.sin(this.angle)) === sy) this.angle = -this.angle;
    if (bx || by) this.bump();

    // wedged in (a corner, a strip narrower than the body): hop to the nearest spot with room
    const moving = speed > 1 || Math.abs(wobble) > 1;
    if (moving && bx && by) this.stuckT = (this.stuckT || 0) + dt;
    else this.stuckT = Math.max(0, (this.stuckT || 0) - dt * 0.5);
    if (this.stuckT > 0.5) { this.stuckT = 0; this.unstick(); }

    if (this.blocked(this.x, this.y)) this.unstick();

    this.animate(dt, speed);
  }

  animate(dt, speed) {
    const sp = this.sprite;
    if (this.frames.length > 1) {
      this.frameT += dt * this.def.fps * Math.max(0.4, speed / Math.max(1, this.baseSpeed));
      if (this.frameT >= 1) { this.frameT = 0; this.frameI = (this.frameI + 1) % this.frames.length; sp.setTexture(this.frames[this.frameI]); }
    }
    sp.setPosition(this.x, this.y);
    const facingLeft = Math.cos(this.angle) < 0;
    switch (this.kind) {
      case 'vacuum':
        if (this.spins) sp.rotation += dt * 1.5;
        else { sp.rotation = Math.sin(this.t * 3) * 0.08; sp.y = this.y + Math.sin(this.t * 6) * 2; }
        break;
      case 'crab':
        sp.rotation = Math.sin(this.t * 14) * 0.1;
        sp.y = this.y + Math.abs(Math.sin(this.t * 9)) * -5;
        break;
      case 'dust':
        sp.rotation = Math.sin(this.t * 10) * 0.25;
        sp.y = this.y - Math.abs(Math.sin(this.t * 12)) * 6;
        break;
      case 'bee':
        sp.setFlipX(facingLeft);
        sp.rotation = Math.sin(this.t * 5) * 0.2;
        break;
      default: // mice and dogs
        sp.setFlipX(facingLeft);
        if (speed === 0 && this.kind === 'dog') { sp.rotation = Math.sin(this.t * 22) * 0.06; sp.y = this.y + 4; break; }
        sp.rotation = (facingLeft ? -1 : 1) * Math.atan2(this.vy, Math.abs(this.vx)) * 0.35;
        if (this.frames.length === 1) { sp.rotation += Math.sin(this.t * 18) * 0.08; sp.y = this.y + Math.abs(Math.sin(this.t * 14)) * -4; }
    }
  }

  // a "!" pops up over a dog that just noticed the cat painting
  notice() {
    this.alertT = 0.0001;
    const t = this.scene.add.text(this.x, this.y - this.r - 26, '!', {
      fontFamily: FONT, fontStyle: '700', fontSize: 46, color: '#ff7a6b', stroke: '#3b2a20', strokeThickness: 8,
    }).setOrigin(0.5).setDepth(30).setScale(0);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: t, alpha: 0, y: t.y - 20, delay: 550, duration: 250, onComplete: () => t.destroy() });
  }

  // turn toward a point, at most `rate` radians per second
  steerTo(x, y, rate, dt) {
    const want = Math.atan2(y - this.y, x - this.x);
    const diff = Math.atan2(Math.sin(want - this.angle), Math.cos(want - this.angle));
    this.angle += Math.max(-rate * dt, Math.min(rate * dt, diff));
  }

  // ------------------------------------------------------------ frog
  updateFrog(dt, frozen) {
    const sp = this.sprite;
    const m = this.mark; m.clear();
    if (this.scene.state !== 'play' && this.hop !== 'leap') { sp.setPosition(this.x, this.y); return; }
    if (!frozen) this.hopT -= dt;
    if (this.hop === 'sit') {
      sp.setPosition(this.x, this.y + Math.sin(this.t * 3) * 1.5);
      sp.setScale(this.baseScale * (1 + Math.sin(this.t * 3) * 0.03), this.baseScale * (1 - Math.sin(this.t * 3) * 0.03));
      if (this.hopT <= 0) {
        this.target = this.pickHop();
        if (this.target) { this.hop = 'crouch'; this.hopT = 0.55; sp.setFlipX(this.target.x < this.x); }
        else this.hopT = 0.5;
      }
    } else if (this.hop === 'crouch') {
      const k = 1 - this.hopT / 0.55;
      sp.setPosition(this.x + (Math.random() - 0.5) * 3 * k, this.y + 6 * k);
      sp.setScale(this.baseScale * (1 + 0.18 * k), this.baseScale * (1 - 0.25 * k));
      this.drawMark(k);
      if (this.hopT <= 0) {
        this.hop = 'leap'; this.hopDur = 0.6 / Math.max(1, this.speedMul || 1) ** 0.5; this.hopT = this.hopDur;
        this.from = { x: this.x, y: this.y };
        this.airborne = true;
        sp.setTexture(this.texJump);
        sp.setScale(this.baseScale);
      }
    } else if (this.hop === 'leap') {
      if (frozen && this.scene.state === 'play') { this.drawMark(1); sp.setPosition(this.x, this.y - this.lift); return; }
      const k = Math.min(1, 1 - this.hopT / this.hopDur);
      this.x = this.from.x + (this.target.x - this.from.x) * k;
      this.y = this.from.y + (this.target.y - this.from.y) * k;
      this.lift = Math.sin(Math.PI * k) * 90;
      sp.setPosition(this.x, this.y - this.lift).setScale(this.baseScale * (1 + this.lift / 450));
      sp.rotation = (sp.flipX ? 1 : -1) * Math.cos(Math.PI * k) * 0.35;
      // shadow under the frog in the air
      m.fillStyle(0x000000, 0.16).fillEllipse(this.x, this.y + 22, 60 * (1 - this.lift / 250), 18 * (1 - this.lift / 250));
      this.drawMark(1);
      if (k >= 1) {
        this.hop = 'sit'; this.hopT = (1.2 + Math.random() * 0.8) / (this.speedMul || 1);
        this.airborne = false; this.lift = 0; sp.rotation = 0;
        sp.setTexture(this.frames[0]);
        this.bump();
        this.scene.dust?.emitParticleAt(this.x, this.y + 20, 6);
        if (this.blocked(this.x, this.y)) this.unstick();
      }
    }
  }

  drawMark(k) {
    const { x, y } = this.target;
    const r = 30;
    this.mark.fillStyle(0x3fae4a, 0.12 + 0.18 * k).fillCircle(x, y, r);
    this.mark.lineStyle(4, 0x2b7a33, 0.4 + 0.5 * k).strokeCircle(x, y, r * (0.5 + 0.5 * k));
  }

  // a spot about one hop away that is bare wall, reached without crossing paint (the wet line is fine)
  pickHop() {
    const f = this.field;
    const dist = 230 * (this.speedMul || 1);
    const okCell = (px, py) => { const { cx, cy } = toCell(px, py); const v = f.get(cx, cy); return v === OPEN || v === TRAIL; };
    for (const scale of [1, 0.7, 0.45]) {
      const a0 = Math.random() * Math.PI * 2;
      for (let i = 0; i < 8; i++) {
        const a = a0 + (i * Math.PI) / 4;
        const d = dist * scale;
        const tx = this.x + Math.cos(a) * d, ty = this.y + Math.sin(a) * d;
        let ok = true;
        for (let s = CELL / 2; s <= d && ok; s += CELL / 2) ok = okCell(this.x + Math.cos(a) * s, this.y + Math.sin(a) * s);
        if (!ok) continue;
        // land on bare wall with a little room around
        const r = this.r * 0.8;
        const room = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([ox, oy]) => {
          const { cx, cy } = toCell(tx + ox, ty + oy); return f.get(cx, cy) === OPEN;
        });
        if (room) return { x: tx, y: ty };
      }
    }
    return null;
  }

  // ------------------------------------------------------------ stinger
  updateStinger(dt) {
    this.x += Math.cos(this.angle) * this.baseSpeed * dt;
    this.y += Math.sin(this.angle) * this.baseSpeed * dt;
    const sp = this.sprite;
    sp.setPosition(this.x, this.y).setRotation(this.angle);
    if (this.blocked(this.x + Math.cos(this.angle) * 14, this.y + Math.sin(this.angle) * 14)) this.pop();
  }

  pop() {
    this.alive = false;
    this.scene.dust?.emitParticleAt(this.x, this.y, 8);
    this.scene.tweens.add({ targets: this.sprite, scale: 0, alpha: 0, duration: 150, onComplete: () => this.sprite.destroy() });
  }

  bump() {
    // chasers press against edges every frame: squish at most a few times a second
    if (this.t - (this.lastBump ?? -1) < 0.35) return;
    this.lastBump = this.t;
    this.scene.tweens.add({ targets: this.sprite, scaleX: this.baseScale * 1.2, scaleY: this.baseScale * 0.85, duration: 60, yoyo: true });
  }

  // move to the nearest bare spot that fits the body, with a puff of dust
  unstick() {
    const { cx, cy } = toCell(this.x, this.y);
    const c = this.field.roomyCellNear(cx, cy, Math.ceil(this.r / CELL));
    if (!c) return this.relocate();
    this.scene.dust?.emitParticleAt(this.x, this.y, 10);
    this.x = FIELD_X + c.x * CELL + CELL / 2;
    this.y = FIELD_Y + c.y * CELL + CELL / 2;
    this.angle += Math.PI * (0.5 + Math.random());
    this.scene.dust?.emitParticleAt(this.x, this.y, 10);
  }

  relocate() {
    const c = this.field.randomOpenCell(Math.random);
    if (!c) return;
    this.x = FIELD_X + c.x * CELL + CELL / 2;
    this.y = FIELD_Y + c.y * CELL + CELL / 2;
  }

  // a frog in the air already counts as being where it lands
  cell() { return this.airborne && this.target ? toCell(this.target.x, this.target.y) : toCell(this.x, this.y); }

  touchesTrail(isTrail) {
    const r = this.r * 0.7;
    const c0 = toCell(this.x - r, this.y - r), c1 = toCell(this.x + r, this.y + r);
    for (let y = c0.cy; y <= c1.cy; y++)
      for (let x = c0.cx; x <= c1.cx; x++) {
        if (!isTrail(x, y)) continue;
        const px = FIELD_X + x * CELL + CELL / 2, py = FIELD_Y + y * CELL + CELL / 2;
        if (Math.hypot(px - this.x, py - this.y) < r + CELL / 2) return true;
      }
    return false;
  }

  destroy() { this.alive = false; this.mark?.destroy(); this.sprite.destroy(); }
}

// The spider crawls along painted borders, so hiding on the edge isn't always safe.
export class BorderSpider {
  constructor(scene, field, cx, cy, speed) {
    this.scene = scene; this.field = field;
    this.cx = this.tx = cx; this.cy = this.ty = cy;
    this.dir = { x: -1, y: 0 };
    this.progress = 0;
    this.speed = speed; // cells/s
    this.t = 0;
    this.alive = true;
    this.kind = 'spider';
    this.r = 18;
    this.frames = framesFor(scene, 'spider');
    this.frameT = 0; this.frameI = 0;
    this.sprite = scene.add.image(0, 0, this.frames[0]).setDepth(21);
    this.baseScale = KINDS.spider.size / Math.max(this.sprite.width, this.sprite.height);
    this.sprite.setScale(this.baseScale);
    this.hand = this.sideOpen(cx, cy, this.dir, 1) ? 1 : -1;
    this.next();
  }

  get x() { return FIELD_X + (this.cx + (this.tx - this.cx) * this.progress) * CELL + CELL / 2; }
  get y() { return FIELD_Y + (this.cy + (this.ty - this.cy) * this.progress) * CELL + CELL / 2; }

  sideOpen(x, y, d, hand) {
    const s = { x: -d.y * hand, y: d.x * hand };
    return this.field.get(x + s.x, y + s.y) === OPEN;
  }

  // The edge under the spider got painted over: jump to an edge that is far from the cat
  // (closest to where it was among those), so it never lands on top of you. Harmless while it appears.
  strand() {
    const f = this.field;
    const p = this.scene.player;
    const MIN_DIST = 45; // cells (~450 px) away from the cat
    let best = null, bd = Infinity, far = null, fd = -1;
    for (let y = 0; y < f.rows; y++)
      for (let x = 0; x < f.cols; x++) {
        if (!f.isBorder(x, y)) continue;
        const dp = Math.abs(x - p.cx) + Math.abs(y - p.cy);
        if (dp > fd) { fd = dp; far = { x, y }; }
        if (dp < MIN_DIST) continue;
        const d = Math.abs(x - this.cx) + Math.abs(y - this.cy);
        if (d < bd) { bd = d; best = { x, y }; }
      }
    const c = best || far;
    if (!c) return;
    this.scene.dust?.emitParticleAt(this.x, this.y, 14);
    this.cx = this.tx = c.x; this.cy = this.ty = c.y;
    this.progress = 0;
    this.safe = 1.5;
    this.hand = this.sideOpen(c.x, c.y, this.dir, 1) ? 1 : -1;
    this.scene.dust?.emitParticleAt(this.x, this.y, 14);
    this.sprite.setAlpha(0);
    this.scene.tweens.add({ targets: this.sprite, alpha: 1, duration: 500 });
  }

  next() {
    const f = this.field;
    if (!f.isBorder(this.cx, this.cy)) this.strand();
    const d = this.dir;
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
    if (!fallback) {
      const r = { x: -d.x, y: -d.y };
      if (f.isBorder(this.cx + r.x, this.cy + r.y)) { fallback = r; this.hand = -this.hand; }
      else {
        // e.g. right after a jump: take any edge direction
        fallback = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].find((q) => f.isBorder(this.cx + q.x, this.cy + q.y));
        if (!fallback) { this.tx = this.cx; this.ty = this.cy; return; }
        this.hand = this.sideOpen(this.cx, this.cy, fallback, 1) ? 1 : -1;
      }
    }
    this.dir = fallback; this.tx = this.cx + fallback.x; this.ty = this.cy + fallback.y;
  }

  update(dt, frozen) {
    this.t += dt;
    if (this.safe > 0) this.safe -= dt;
    if (!frozen) {
      this.progress += this.speed * dt;
      while (this.progress >= 1) { this.progress -= 1; this.cx = this.tx; this.cy = this.ty; this.next(); }
      if (this.frames.length > 1) {
        this.frameT += dt * KINDS.spider.fps;
        if (this.frameT >= 1) { this.frameT = 0; this.frameI = (this.frameI + 1) % this.frames.length; this.sprite.setTexture(this.frames[this.frameI]); }
      }
    }
    this.sprite.setPosition(this.x, this.y);
    // smooth turning instead of snapping
    // the sprite faces DOWN (face at the bottom), so rotate so that "down" points along the walking direction
    const target = Math.atan2(this.dir.y, this.dir.x) - Math.PI / 2;
    let diff = Math.atan2(Math.sin(target - (this.heading ?? target)), Math.cos(target - (this.heading ?? target)));
    this.heading = (this.heading ?? target) + diff * Math.min(1, dt * 14);
    this.sprite.rotation = this.heading + (this.frames.length > 1 ? 0 : Math.sin(this.t * 20) * 0.1);
  }

  cell() { return { cx: this.cx, cy: this.cy }; }
  destroy() { this.alive = false; this.sprite.destroy(); }
}
