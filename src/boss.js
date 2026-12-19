import { FieldVillain } from './villains.js';
import { CELL, FIELD_X, FIELD_Y, FIELD_W, FIELD_H, COLS, ROWS } from './config.js';
import { OPEN, TRAIL } from './field.js';
import { audio } from './audio.js';

export const BOSS_INFO = {
  vacuum: { kind: 'bossVacuum', name: 'King Vacuum', speed: 110 },
  rat: { kind: 'bossRat', name: 'The Rat King', speed: 130 },
  bee: { kind: 'bossBee', name: 'The Queen Bee', speed: 125 },
  dog: { kind: 'bossDog', name: 'The Big Bulldog', speed: 90 },
};

// the Bulldog's bark: a cone in front of it
export const BARK = { r: 380, half: 0.42 };

const TEXTURES = {
  vacuum: ['boss_vacuum', 'boss_vacuum_angry'],
  rat: ['boss_rat', 'boss_rat_jump'],
  bee: ['boss_bee', 'boss_bee_angry'],
  dog: ['boss_dog', 'boss_dog_bark'],
};

// Bosses can't be squashed. Each runs a loop: roam -> telegraph (clearly shown) -> attack -> roam.
//  King Vacuum: red face + aim line, then a straight charge. Every 3rd round it spits dust bunnies.
//  Rat King:   red target circle on your wet line, then a leap with a shockwave. Every 3rd round it calls mice.
//  Queen Bee:  hovers, shows three aim lines fanned at you, then fires three stingers. Every 3rd round she calls bees.
//  Bulldog:    plods after you, growls while a red cone aims at you, then BARKS: your wet line inside the cone is hit.
//              Every 3rd round it howls for puppies.
export class Boss extends FieldVillain {
  constructor(scene, field, type, x, y, speedMul) {
    const info = BOSS_INFO[type];
    super(scene, field, info.kind, x, y, info.speed * speedMul, Math.random);
    this.type = type;
    this.name = info.name;
    this.isBoss = true;
    this.protect = true;
    this.speedMul = speedMul;
    this.roamSpeed = info.speed * speedMul;
    this.phase = 'roam';
    this.phaseT = 3.5;
    this.cycle = 0;
    this.airborne = false;
    this.lift = 0;
    this.fx = scene.add.graphics().setDepth(19);
    // telegraphs (cones, target circles) stay on the wall
    this.fxMask = scene.make.graphics({ add: false }).fillStyle(0xffffff).fillRect(FIELD_X, FIELD_Y, FIELD_W, FIELD_H);
    this.fx.setMask(this.fxMask.createGeometryMask());
    this.sprite.setDepth(22);
    [this.texIdle, this.texAct] = TEXTURES[type];
    if (!scene.textures.exists(this.texIdle)) this.texIdle = this.frames[0];
    if (!scene.textures.exists(this.texAct)) this.texAct = this.texIdle;
  }

  // the more of the wall is painted, the angrier (more frequent attacks)
  get rage() { return 1 + this.field.percent * 0.9; }

  setPhase(p, dur) { this.phase = p; this.phaseT = dur; this.phaseDur = dur; this.enter(p); }

  update(dt, frozen) {
    if (!this.alive) return;
    if (frozen) { this.sprite.setPosition(this.x, this.y - this.lift); this.drawFx(); return; }
    this.t += dt;
    this.phaseT -= dt * (this.phase === 'roam' ? this.rage : 1);
    if (this.type === 'vacuum') this.updateVacuum(dt);
    else if (this.type === 'bee') this.updateBee(dt);
    else if (this.type === 'dog') this.updateDog(dt);
    else this.updateRat(dt);
    this.drawFx();
  }

  move(dt, speed) {
    this.baseSpeed = speed;
    super.update(dt, false);
  }

  // ------------------------------------------------------------ King Vacuum
  updateVacuum(dt) {
    const p = this.scene.player;
    switch (this.phase) {
      case 'roam':
        this.angle += Math.sin(this.t * 0.7 + this.turnPhase) * 1.1 * dt;
        this.move(dt, this.roamSpeed);
        if (this.phaseT <= 0) {
          this.cycle++;
          if (this.cycle % 3 === 0) this.setPhase('spit', 0.9);
          else this.setPhase('warn', 1.15);
        }
        break;
      case 'warn':
        // tracks you for a moment, then locks the aim
        if (this.phaseT > 0.45) this.aim = Math.atan2(p.py - this.y, p.px - this.x);
        this.sprite.setPosition(this.x + (Math.random() - 0.5) * 6, this.y + (Math.random() - 0.5) * 6);
        if (this.phaseT <= 0) this.setPhase('charge', 1.3);
        break;
      case 'charge':
        this.angle = this.aimLocked ?? this.aim;
        this.move(dt, 560 * this.speedMul);
        this.aimLocked = this.angle; // keep the bounced heading
        if (Math.random() < dt * 40) this.scene.dust.emitParticleAt(this.x - Math.cos(this.angle) * 70, this.y - Math.sin(this.angle) * 70, 1);
        if (this.phaseT <= 0) { this.aimLocked = null; this.setPhase('roam', 4 + Math.random() * 1.5); }
        break;
      case 'spit':
        if (this.phaseT <= 0.45 && !this.spat) {
          this.spat = true;
          for (let i = 0; i < 2; i++) this.scene.spawnMinion('dust', this.x, this.y, 10);
          audio.play('pop');
        }
        this.animate(dt);
        if (this.phaseT <= 0) { this.spat = false; this.setPhase('roam', 4 + Math.random() * 1.5); }
        break;
    }
  }

  // ------------------------------------------------------------ Rat King
  updateRat(dt) {
    switch (this.phase) {
      case 'roam':
        this.move(dt, this.roamSpeed);
        if (this.phaseT <= 0) {
          this.cycle++;
          if (this.cycle % 3 === 0) this.setPhase('summon', 1);
          else this.setPhase('crouch', 1.35);
        }
        break;
      case 'crouch':
        this.sprite.setPosition(this.x + (Math.random() - 0.5) * 4, this.y);
        if (this.phaseT <= 0) this.setPhase('leap', 0.75);
        break;
      case 'leap': {
        const k = 1 - this.phaseT / this.phaseDur;
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        this.x = this.from.x + (this.target.x - this.from.x) * e;
        this.y = this.from.y + (this.target.y - this.from.y) * e;
        this.lift = Math.sin(Math.PI * k) * 170;
        this.animate(dt);
        if (this.phaseT <= 0) this.land();
        break;
      }
      case 'summon':
        if (this.phaseT <= 0.5 && !this.summoned) {
          this.summoned = true;
          const minions = this.scene.villains.filter((v) => v.alive && v.minion && v.kind === 'mouse').length;
          for (let i = 0; i < Math.min(2, 4 - minions); i++) this.scene.spawnMinion('mouse', this.x, this.y);
          audio.play('squeak');
        }
        this.animate(dt);
        if (this.phaseT <= 0) { this.summoned = false; this.setPhase('roam', 3.5 + Math.random() * 1.5); }
        break;
    }
  }

  // ------------------------------------------------------------ Queen Bee
  updateBee(dt) {
    const p = this.scene.player;
    switch (this.phase) {
      case 'roam':
        // lazy figure-of-eight drift
        this.angle += Math.sin(this.t * 0.8 + this.turnPhase) * 1.3 * dt;
        this.move(dt, this.roamSpeed);
        if (this.phaseT <= 0) {
          this.cycle++;
          if (this.cycle % 3 === 0) this.setPhase('summon', 1);
          else this.setPhase('aim', 1.3);
        }
        break;
      case 'aim':
        // follows you for a while, then the aim locks for the last moment so you can step aside
        if (this.phaseT > 0.5) this.aim = Math.atan2(p.py - this.y, p.px - this.x);
        this.sprite.setPosition(this.x + (Math.random() - 0.5) * 5, this.y - 10 + (Math.random() - 0.5) * 5);
        if (this.phaseT <= 0) this.setPhase('fire', 0.6);
        break;
      case 'fire':
        if (!this.fired) {
          this.fired = true;
          for (const da of [-0.32, 0, 0.32]) {
            const a = this.aim + da;
            this.scene.spawnStinger(this.x + Math.cos(a) * 80, this.y + Math.sin(a) * 80, a);
          }
          audio.play('sting');
          this.scene.tweens.add({ targets: this.sprite, scale: this.baseScale * 0.9, duration: 90, yoyo: true });
        }
        this.animate(dt);
        if (this.phaseT <= 0) { this.fired = false; this.setPhase('roam', 3.2 + Math.random() * 1.5); }
        break;
      case 'summon':
        if (this.phaseT <= 0.5 && !this.summoned) {
          this.summoned = true;
          const minions = this.scene.villains.filter((v) => v.alive && v.minion && v.kind === 'bee').length;
          for (let i = 0; i < Math.min(2, 4 - minions); i++) this.scene.spawnMinion('bee', this.x, this.y, 14);
          audio.play('buzz');
        }
        this.animate(dt);
        if (this.phaseT <= 0) { this.summoned = false; this.setPhase('roam', 3.5 + Math.random() * 1.5); }
        break;
    }
  }

  // ------------------------------------------------------------ Big Bulldog
  updateDog(dt) {
    const p = this.scene.player;
    switch (this.phase) {
      case 'roam':
        // mostly wanders, slowly drifting your way
        this.angle += Math.sin(this.t * 0.7 + this.turnPhase) * 0.9 * dt;
        this.steerTo(p.px, p.py, 0.35, dt);
        this.move(dt, this.roamSpeed);
        if (this.phaseT <= 0) {
          this.cycle++;
          if (this.cycle % 3 === 0) this.setPhase('howl', 1.1);
          else this.setPhase('growl', 1.35);
        }
        break;
      case 'growl':
        // aims at you, then holds still for the last moment so you can get out of the cone
        if (this.phaseT > 0.5) this.aim = Math.atan2(p.py - this.y, p.px - this.x);
        this.sprite.setPosition(this.x + (Math.random() - 0.5) * 7, this.y + (Math.random() - 0.5) * 3);
        if (this.phaseT <= 0) this.setPhase('bark', 0.55);
        break;
      case 'bark':
        this.animate(dt);
        if (this.phaseT <= 0) this.setPhase('roam', 3.2 + Math.random() * 1.3);
        break;
      case 'howl':
        if (this.phaseT <= 0.5 && !this.summoned) {
          this.summoned = true;
          const minions = this.scene.villains.filter((v) => v.alive && v.minion && v.kind === 'puppy').length;
          for (let i = 0; i < Math.min(2, 4 - minions); i++) this.scene.spawnMinion('puppy', this.x, this.y, 12);
        }
        this.animate(dt);
        if (this.phaseT <= 0) { this.summoned = false; this.setPhase('roam', 3.5 + Math.random() * 1.5); }
        break;
    }
  }

  pickLanding() {
    const p = this.scene.player;
    const f = this.field;
    // drawing? aim at a random spot of the wet line. Otherwise somewhere near the cat.
    let cells = [];
    if (p.mode === 'drawing') {
      for (let i = 0; i < f.cells.length; i++) if (f.cells[i] === TRAIL) cells.push(i);
    }
    let tx, ty;
    if (cells.length) {
      const i = cells[Math.floor(Math.random() * cells.length)];
      tx = i % COLS; ty = Math.floor(i / COLS);
    } else {
      tx = Math.floor((p.px - FIELD_X) / CELL + (Math.random() - 0.5) * 30);
      ty = Math.floor((p.py - FIELD_Y) / CELL + (Math.random() - 0.5) * 30);
    }
    const c = this.nearestFree(tx, ty, 6) || this.nearestFree(tx, ty, 40) || { x: Math.floor((this.x - FIELD_X) / CELL), y: Math.floor((this.y - FIELD_Y) / CELL) };
    return { x: FIELD_X + c.x * CELL + CELL / 2, y: FIELD_Y + c.y * CELL + CELL / 2 };
  }

  // nearest cell (within r) that is bare wall or wet line, with a little room around it
  nearestFree(cx, cy, r) {
    const f = this.field;
    let best = null, bd = Infinity;
    for (let y = Math.max(1, cy - r); y <= Math.min(ROWS - 2, cy + r); y++)
      for (let x = Math.max(1, cx - r); x <= Math.min(COLS - 2, cx + r); x++) {
        const v = f.get(x, y);
        if (v !== OPEN && v !== TRAIL) continue;
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d < bd) { bd = d; best = { x, y }; }
      }
    return best;
  }

  land() {
    this.airborne = false;
    this.lift = 0;
    this.scene.bossShockwave(this.x, this.y, 115);
    // landed on paint that dried meanwhile? hop to the closest bare spot
    if (this.blocked(this.x, this.y)) {
      const c = this.nearestFree(Math.floor((this.x - FIELD_X) / CELL), Math.floor((this.y - FIELD_Y) / CELL), 60);
      if (c && this.field.get(c.x, c.y) === OPEN) { this.x = FIELD_X + c.x * CELL + 5; this.y = FIELD_Y + c.y * CELL + 5; } else this.relocate();
    }
    this.setPhase('roam', 3.5 + Math.random() * 1.5);
  }

  enter(p) {
    const sp = this.sprite;
    if (p === 'warn') { audio.play('bossWarn', 0); sp.setTexture(this.texAct); }
    if (p === 'aim') { audio.play('bossWarn', 1); sp.setTexture(this.texAct); }
    if (p === 'growl') { audio.play('growl'); }
    if (p === 'bark') {
      sp.setTexture(this.texAct);
      this.scene.tweens.add({ targets: sp, scale: this.baseScale * 1.15, duration: 90, yoyo: true });
      this.scene.bossCone(this.x, this.y, this.aim, BARK.r, BARK.half);
    }
    if (p === 'howl') {
      sp.setTexture(this.texAct);
      audio.play('howl');
      this.scene.tweens.add({ targets: sp, scaleY: this.baseScale * 1.1, duration: 300, yoyo: true });
    }
    if (p === 'charge') { audio.play('bossCharge'); this.scene.cameras.main.shake(200, 0.004); }
    if (p === 'spit') { sp.setTexture(this.texAct); this.scene.tweens.add({ targets: sp, scale: this.baseScale * 1.2, duration: 200, yoyo: true }); }
    if (p === 'roam') sp.setTexture(this.texIdle);
    if (p === 'crouch') {
      this.target = this.pickLanding();
      audio.play('bossWarn', 1);
      this.scene.tweens.add({ targets: sp, scaleY: this.baseScale * 0.82, scaleX: this.baseScale * 1.1, duration: 300 });
    }
    if (p === 'leap') {
      this.airborne = true;
      this.from = { x: this.x, y: this.y };
      sp.setTexture(this.texAct);
      audio.play('jump');
      this.scene.tweens.add({ targets: sp, scaleY: this.baseScale, scaleX: this.baseScale, duration: 120 });
    }
    if (p === 'summon') { sp.setTexture(this.texAct); this.scene.tweens.add({ targets: sp, angle: { from: -8, to: 8 }, duration: 120, yoyo: true, repeat: 3, onComplete: () => sp.setAngle(0) }); }
  }

  animate(dt) {
    const sp = this.sprite;
    if (this.phase === 'warn' || this.phase === 'crouch' || this.phase === 'aim' || this.phase === 'growl') return; // shaking is handled in the phase
    sp.setPosition(this.x, this.y - this.lift);
    if (this.type === 'vacuum') {
      sp.rotation = Math.sin(this.t * 2.5) * 0.06;
      sp.y += Math.sin(this.t * 5) * 3;
    } else if (this.type === 'dog') {
      // heavy waddle
      sp.rotation = Math.sin(this.t * 6) * 0.07;
      if (this.phase === 'roam') sp.y -= Math.abs(Math.sin(this.t * 6)) * 5;
    } else if (this.type === 'bee') {
      // hovering: bobs up and down, leans into the flight direction
      sp.y += -10 + Math.sin(this.t * 4) * 9;
      sp.rotation = Math.cos(this.angle) * 0.12 + Math.sin(this.t * 2) * 0.04;
    } else {
      sp.setFlipX(Math.cos(this.angle) < 0);
      if (this.phase === 'roam') sp.y -= Math.abs(Math.sin(this.t * 7)) * 8;
      if (this.phase === 'leap') sp.setScale(this.baseScale * (1 + this.lift / 600));
    }
  }

  drawFx() {
    const g = this.fx; g.clear();
    if (!this.alive) return;
    const t = this.t;
    if (this.phase === 'warn' && this.aim !== undefined) {
      // dashed red aim line
      const len = 520, dash = 26;
      const a = this.aim, blink = 0.5 + 0.5 * Math.sin(t * 30);
      g.lineStyle(8, 0xff3b3b, 0.35 + blink * 0.5);
      for (let d = 90; d < len; d += dash * 2) {
        const ex = this.x + Math.cos(a) * (d + dash), ey = this.y + Math.sin(a) * (d + dash);
        if (ex < FIELD_X || ey < FIELD_Y || ex > FIELD_X + COLS * CELL || ey > FIELD_Y + ROWS * CELL) break;
        g.lineBetween(this.x + Math.cos(a) * d, this.y + Math.sin(a) * d, this.x + Math.cos(a) * (d + dash), this.y + Math.sin(a) * (d + dash));
      }
      g.fillStyle(0xff3b3b, 0.15 + blink * 0.2).fillCircle(this.x, this.y, 100);
    }
    if ((this.phase === 'crouch' || this.phase === 'leap') && this.target) {
      const k = this.phase === 'crouch' ? 1 - this.phaseT / this.phaseDur : 1;
      const r = 115;
      const blink = 0.5 + 0.5 * Math.sin(t * 24);
      g.fillStyle(0xff3b3b, 0.12 + 0.15 * k).fillCircle(this.target.x, this.target.y, r);
      g.lineStyle(6, 0xff3b3b, 0.5 + blink * 0.5).strokeCircle(this.target.x, this.target.y, r * (0.4 + 0.6 * k));
      g.lineStyle(4, 0xff3b3b, 0.8).strokeCircle(this.target.x, this.target.y, r);
      g.lineBetween(this.target.x - 22, this.target.y, this.target.x + 22, this.target.y);
      g.lineBetween(this.target.x, this.target.y - 22, this.target.x, this.target.y + 22);
    }
    if (this.phase === 'aim' && this.aim !== undefined) {
      // three dashed aim lines, fanned out; they blink faster once the aim is locked
      const locked = this.phaseT <= 0.5;
      const blink = 0.5 + 0.5 * Math.sin(t * (locked ? 40 : 22));
      g.lineStyle(7, 0xffb000, 0.35 + blink * 0.55);
      for (const da of [-0.32, 0, 0.32]) {
        const a = this.aim + da, dash = 22;
        for (let d = 90; d < 620; d += dash * 2) {
          const ex = this.x + Math.cos(a) * (d + dash), ey = this.y + Math.sin(a) * (d + dash);
          if (ex < FIELD_X || ey < FIELD_Y || ex > FIELD_X + COLS * CELL || ey > FIELD_Y + ROWS * CELL) break;
          g.lineBetween(this.x + Math.cos(a) * d, this.y + Math.sin(a) * d, ex, ey);
        }
      }
    }
    if ((this.phase === 'growl' || this.phase === 'bark') && this.aim !== undefined) {
      const { r, half } = BARK;
      const a = this.aim;
      if (this.phase === 'growl') {
        const k = 1 - this.phaseT / this.phaseDur;
        const locked = this.phaseT <= 0.5;
        const blink = 0.5 + 0.5 * Math.sin(t * (locked ? 40 : 20));
        g.fillStyle(0xff3b3b, 0.1 + 0.18 * k);
        g.slice(this.x, this.y, r, a - half, a + half, false).fillPath();
        g.lineStyle(5, 0xff3b3b, 0.45 + blink * 0.5);
        g.slice(this.x, this.y, r, a - half, a + half, false).strokePath();
      } else {
        // sound waves rolling out through the cone
        const k = 1 - this.phaseT / this.phaseDur;
        for (let i = 0; i < 3; i++) {
          const rr = r * Math.min(1, k * 1.6 - i * 0.2);
          if (rr <= 20) continue;
          g.lineStyle(10 - i * 2, 0xfff4e0, Math.max(0, 0.9 - k));
          g.beginPath(); g.arc(this.x, this.y, rr, a - half, a + half, false); g.strokePath();
        }
      }
    }
    if (this.type === 'rat' || this.type === 'bee') {
      // shadow on the wall
      const s = 1 - Math.min(0.5, this.lift / 400);
      g.fillStyle(0x000000, 0.18 * s).fillEllipse(this.x, this.y + 78, 130 * s, 36 * s);
    }
  }

  destroy() { this.fx.destroy(); this.fxMask.destroy(); super.destroy(); }
}
