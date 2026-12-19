import Phaser from 'phaser';
import {
  W, H, CELL, COLS, ROWS, FIELD_X, FIELD_Y, FIELD_W, FIELD_H, TARGET, SQUASH_SHARE,
  COLORS, FONT, PAINTING_NAMES, levelConfig, LIVES, LEVEL_COUNT,
} from '../config.js';
import { Field, OPEN, CLAIMED, TRAIL } from '../field.js';
import { Player } from '../player.js';
import { FieldVillain, BorderSpider, KINDS } from '../villains.js';
import { Boss } from '../boss.js';
import { audio } from '../audio.js';
import { progress } from '../progress.js';
import { IS_TOUCH, enableSwipe, button } from '../touch.js';

const txt = (size, color = '#fff4e0', stroke = '#3b2a20', weight = '700') => ({
  fontFamily: FONT, fontStyle: weight, fontSize: size, color, stroke, strokeThickness: Math.max(4, size / 7),
});

export class Game extends Phaser.Scene {
  constructor() { super('Game'); }

  init(data) {
    this.level = data.level || 1;
    this.score = data.score || 0;
    this.lives = data.lives ?? LIVES;
    progress.reach(Math.min(this.level, LEVEL_COUNT));
  }

  create() {
    this.cfg = levelConfig(this.level);
    this.field = new Field(COLS, ROWS);
    this.state = 'intro';
    this.paused = false;
    this.invuln = 0;
    this.shield = false;
    this.speedTimer = 0;
    this.freezeTimer = 0;
    this.combo = 1;
    this.lastCapture = -99;
    this.elapsed = 0;
    this.powerups = [];
    this.nextPowerup = 7;
    this.revealQueue = [];
    this.revealPos = 0;
    this.revealDist = 0;

    this.buildRoom();
    this.buildCanvases();
    this.edgeG = this.add.graphics().setDepth(3);
    this.trailG = this.add.graphics().setDepth(4);
    this.redrawEdges();

    this.player = new Player(this.field, Math.floor(COLS / 2), ROWS - 1);
    this.cat = this.add.image(0, 0, 'cat_walk1').setDepth(55);
    this.catScale = (IS_TOUCH ? 120 : 105) / this.cat.height;
    this.hop = 0;
    this.markerG = this.add.graphics().setDepth(56);
    this.dripT = 0;
    this.cat.setScale(this.catScale);
    this.catFrame = 0; this.catFrameT = 0;
    this.shieldRing = this.add.circle(0, 0, 60).setStrokeStyle(5, 0xff8fc0, 0.9).setFillStyle(0xff8fc0, 0.12).setDepth(31).setVisible(false);

    this.spawnVillains();

    this.dust = this.add.particles(0, 0, 'dot', {
      speed: { min: 20, max: 90 }, scale: { start: 1.4, end: 0 }, lifespan: 600, tint: [0xb8b0a6, 0x8a837b], alpha: { start: 0.7, end: 0 }, emitting: false,
    }).setDepth(18);
    this.paint = this.add.particles(0, 0, 'dot', {
      speed: { min: 30, max: 160 }, scale: { start: 0.9, end: 0 }, lifespan: { min: 300, max: 700 },
      gravityY: 300, tint: [COLORS.teal, 0x4fd6cd, COLORS.tealDark], emitting: false,
    }).setDepth(35);
    this.confetti = this.add.particles(0, 0, 'dot', {
      speed: { min: 150, max: 500 }, scale: { start: 0.8, end: 0.2 }, lifespan: 1400, gravityY: 500,
      tint: [COLORS.teal, COLORS.coral, COLORS.mustard, 0xffffff, 0x9b7bff], emitting: false, rotate: { min: 0, max: 360 },
    }).setDepth(90);

    this.buildHud();
    this.setupInput();
    this.syncCat(0);

    this.cameras.main.fadeIn(350, 28, 20, 17);
    this.showIntro();
  }

  // ------------------------------------------------------------------ setup
  buildRoom() {
    const g = this.add.graphics().setDepth(0);
    // cozy studio wallpaper
    g.fillStyle(0x3a2a22).fillRect(0, 0, W, H);
    g.fillStyle(0x433128);
    for (let x = 0; x < W; x += 80) g.fillRect(x, 0, 40, H);
    // wooden frame around the canvas
    const pad = 16;
    g.fillStyle(0x1c1411, 0.6).fillRoundedRect(FIELD_X - pad + 6, FIELD_Y - pad + 10, FIELD_W + pad * 2, FIELD_H + pad * 2, 14);
    g.fillStyle(COLORS.ink).fillRoundedRect(FIELD_X - pad - 4, FIELD_Y - pad - 4, FIELD_W + pad * 2 + 8, FIELD_H + pad * 2 + 8, 16);
    g.fillStyle(0xb07a4a).fillRoundedRect(FIELD_X - pad, FIELD_Y - pad, FIELD_W + pad * 2, FIELD_H + pad * 2, 12);
    g.fillStyle(0xc98f5a).fillRoundedRect(FIELD_X - pad + 3, FIELD_Y - pad + 3, FIELD_W + pad * 2 - 6, 6, 3);
    g.fillStyle(COLORS.ink).fillRect(FIELD_X - 3, FIELD_Y - 3, FIELD_W + 6, FIELD_H + 6);
  }

  coverDraw(ctx, img, w, h) {
    const s = Math.max(w / img.width, h / img.height);
    const dw = img.width * s, dh = img.height * s;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  buildCanvases() {
    // bare wall
    const wallTex = this.recreateCanvasTexture('wallTex');
    const wctx = wallTex.getContext();
    if (this.textures.exists('wall')) {
      this.coverDraw(wctx, this.textures.get('wall').getSourceImage(), FIELD_W, FIELD_H);
    } else {
      wctx.fillStyle = '#f3e6d0'; wctx.fillRect(0, 0, FIELD_W, FIELD_H);
      for (let i = 0; i < 2500; i++) {
        wctx.fillStyle = Math.random() < 0.5 ? 'rgba(120,90,60,0.07)' : 'rgba(255,255,255,0.25)';
        const r = Math.random() * 3 + 0.5;
        wctx.beginPath(); wctx.arc(Math.random() * FIELD_W, Math.random() * FIELD_H, r, 0, 7); wctx.fill();
      }
    }
    wallTex.refresh();

    // the painting that gets revealed
    this.paintCanvas = document.createElement('canvas');
    this.paintCanvas.width = FIELD_W; this.paintCanvas.height = FIELD_H;
    const pctx = this.paintCanvas.getContext('2d');
    const key = 'paint' + this.cfg.painting;
    if (this.textures.exists(key)) this.coverDraw(pctx, this.textures.get(key).getSourceImage(), FIELD_W, FIELD_H);
    else this.proceduralPainting(pctx);

    // Layers, bottom to top: the painting, the bare wall, the white "fresh paint" shine.
    // Painting a cell erases it from the wall layer, all on the GPU: nothing is re-uploaded while
    // playing (re-sending a canvas every frame made captures lag on phones).
    const paintTex = this.recreateCanvasTexture('paintTex');
    paintTex.getContext().drawImage(this.paintCanvas, 0, 0);
    paintTex.refresh();
    this.add.image(FIELD_X, FIELD_Y, 'paintTex').setOrigin(0).setDepth(1);
    this.wallRT = this.add.renderTexture(FIELD_X, FIELD_Y, FIELD_W, FIELD_H).setOrigin(0).setDepth(2);
    this.wallRT.draw('wallTex', 0, 0);
    this.flashRT = this.add.renderTexture(FIELD_X, FIELD_Y, FIELD_W, FIELD_H).setOrigin(0).setDepth(2.5).setAlpha(0).setVisible(false);
    this.revealG = this.make.graphics({ add: false }).fillStyle(0xffffff, 1);
    this.revealPending = false;
    this.flashing = false;
    // the starting border is already painted
    for (let i = 0; i < this.field.cells.length; i++) if (this.field.cells[i] === CLAIMED) this.revealCell(i);
    this.flushReveal();
  }

  recreateCanvasTexture(key, w = FIELD_W, h = FIELD_H) {
    if (this.textures.exists(key)) this.textures.remove(key);
    return this.textures.createCanvas(key, w, h);
  }

  // apply this frame's newly painted cells: one erase (and one shine) draw call
  flushReveal() {
    if (!this.revealPending) return;
    this.wallRT.erase(this.revealG);
    if (this.flashing) this.flashRT.draw(this.revealG);
    this.revealG.clear().fillStyle(0xffffff, 1);
    this.revealPending = false;
  }

  // start a new white shine
  resetFlash() {
    this.flashRT.clear();
  }

  proceduralPainting(ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD_H);
    const palettes = [['#7ec8f0', '#fde2a8'], ['#1d6f8f', '#7fe0d0'], ['#2b2457', '#e88a6a'], ['#120f2e', '#5a3d8f'], ['#f2a65a', '#fde7c0']];
    const p = palettes[(this.cfg.painting - 1) % palettes.length];
    sky.addColorStop(0, p[0]); sky.addColorStop(1, p[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(FIELD_W * 0.8, FIELD_H * 0.25, 90, 0, 7); ctx.fill();
    const hills = ['#7cc46a', '#5aa85a', '#3f8a4f'];
    hills.forEach((c, i) => {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, FIELD_H);
      for (let x = 0; x <= FIELD_W; x += 20) ctx.lineTo(x, FIELD_H * (0.55 + i * 0.13) + Math.sin(x / (180 + i * 60) + i) * 50);
      ctx.lineTo(FIELD_W, FIELD_H); ctx.fill();
    });
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = ['#ff7a6b', '#fff4e0', '#f2b632', '#c98cff'][i % 4];
      ctx.beginPath(); ctx.arc(Math.random() * FIELD_W, FIELD_H * 0.7 + Math.random() * FIELD_H * 0.3, 6 + Math.random() * 6, 0, 7); ctx.fill();
    }
  }

  revealCell(i) {
    this.revealG.fillRect((i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL);
    this.revealPending = true;
  }

  redrawEdges() {
    const g = this.edgeG; g.clear();
    const f = this.field;
    // Collect the edge pieces, merged into long straight runs: a few dozen lines instead of thousands.
    const segs = [];
    const open = (x, y) => f.get(x, y) !== CLAIMED;
    for (const side of [-1, 1]) {
      for (let y = 1; y < ROWS - 1; y++) { // horizontal edges above (-1) / below (+1) open cells
        let start = -1;
        for (let x = 1; x <= COLS - 1; x++) {
          const on = x < COLS - 1 && open(x, y) && !open(x, y + side);
          if (on && start < 0) start = x;
          if (!on && start >= 0) {
            const py = FIELD_Y + (y + (side > 0 ? 1 : 0)) * CELL;
            segs.push(FIELD_X + start * CELL, py, FIELD_X + x * CELL, py);
            start = -1;
          }
        }
      }
      for (let x = 1; x < COLS - 1; x++) { // vertical edges left (-1) / right (+1) of open cells
        let start = -1;
        for (let y = 1; y <= ROWS - 1; y++) {
          const on = y < ROWS - 1 && open(x, y) && !open(x + side, y);
          if (on && start < 0) start = y;
          if (!on && start >= 0) {
            const px = FIELD_X + (x + (side > 0 ? 1 : 0)) * CELL;
            segs.push(px, FIELD_Y + start * CELL, px, FIELD_Y + y * CELL);
            start = -1;
          }
        }
      }
    }
    const stroke = (w, color, alpha, off = 0) => {
      g.lineStyle(w, color, alpha);
      g.beginPath();
      for (let k = 0; k < segs.length; k += 4) { g.moveTo(segs[k] + off, segs[k + 1] + off); g.lineTo(segs[k + 2] + off, segs[k + 3] + off); }
      g.strokePath();
    };
    stroke(10, 0x000000, 0.12, 3); // soft shadow onto the bare wall
    stroke(5, COLORS.ink, 1);
  }

  spawnVillains() {
    this.villains = [];
    const rng = Math.random;
    const avoid = [{ cx: this.player.cx, cy: this.player.cy }];
    const add = (kind, speed) => {
      const c = this.field.randomOpenCell(rng, avoid, 30);
      // chasers get the boss speed cap: the cat must always be able to outrun a dog
      const mul = kind === 'dog' ? Math.min(this.cfg.speedMul, 1.2) : this.cfg.speedMul;
      const v = new FieldVillain(this, this.field, kind, FIELD_X + c.x * CELL + CELL / 2, FIELD_Y + c.y * CELL + CELL / 2, speed * mul, rng);
      v.speedMul = mul;
      avoid.push({ cx: c.x, cy: c.y });
      this.villains.push(v);
    };
    const speeds = { mouse: 200, dasher: 150, vacuum: 150, crab: 170, bee: 170, frog: 0, dog: 112 };
    for (const [kind, speed] of Object.entries(speeds))
      for (let i = 0; i < (this.cfg[kind] || 0); i++) add(kind, speed);
    this.spiders = [];
    for (let i = 0; i < (this.cfg.spider || 0); i++) {
      const sx = i % 2 ? COLS - 1 : Math.floor(COLS / 2);
      const sy = i % 2 ? Math.floor(ROWS / 2) : 0;
      this.spiders.push(new BorderSpider(this, this.field, sx, sy, 8 * this.cfg.speedMul));
    }
    this.boss = null;
    if (this.cfg.boss) {
      this.boss = new Boss(this, this.field, this.cfg.boss, FIELD_X + FIELD_W * 0.78, FIELD_Y + FIELD_H * 0.45, this.cfg.speedMul);
      this.villains.push(this.boss);
    }
    for (const v of [...this.villains, ...this.spiders]) { if (v !== this.boss) v.sprite.setScale(0); }
  }

  buildHud() {
    const d = 50;
    const bar = this.add.graphics().setDepth(d);
    bar.fillStyle(0x1c1411, 0.85).fillRoundedRect(20, 14, W - 40, 82, 22);
    // lives
    this.lifeIcons = [];
    for (let i = 0; i < 5; i++) {
      const im = this.add.image(70 + i * 62, 55, 'cat_head').setDepth(d + 1);
      im.setScale(54 / im.height);
      this.lifeIcons.push(im);
    }
    this.levelText = this.add.text(70 + 3 * 62 + 10, 55, '', txt(36)).setOrigin(0, 0.5).setDepth(d + 1);
    // progress
    this.barX = 760; this.barW = 520;
    this.progressG = this.add.graphics().setDepth(d + 1);
    this.pctText = this.add.text(this.barX + this.barW / 2, 55, '', txt(30)).setOrigin(0.5).setDepth(d + 2);
    this.scoreText = this.add.text(W - 130, 55, '', txt(48, '#ffe27a')).setOrigin(1, 0.5).setDepth(d + 1);
    // pause button (handy on touch screens, clickable on desktop too)
    const pb = this.add.container(W - 70, 55).setDepth(d + 1);
    const pg = this.add.graphics();
    pg.fillStyle(COLORS.ink).fillCircle(0, 0, 32);
    pg.fillStyle(0x5a4234).fillCircle(0, 0, 27);
    pg.fillStyle(0xfff4e0).fillRoundedRect(-11, -13, 8, 26, 3).fillRoundedRect(3, -13, 8, 26, 3);
    pb.add(pg);
    pb.setSize(72, 72).setInteractive({ useHandCursor: true });
    pb.on('pointerup', () => { if (this.state === 'play' && !this.paused) this.togglePause(); });
    // active power-ups
    this.puIcons = {
      fish: this.add.image(this.barX + this.barW + 60, 55, 'fish').setDepth(d + 1),
      clock: this.add.image(this.barX + this.barW + 125, 55, 'clock').setDepth(d + 1),
      yarn: this.add.image(this.barX + this.barW + 190, 55, 'yarn').setDepth(d + 1),
    };
    for (const im of Object.values(this.puIcons)) im.setScale(50 / Math.max(im.width, im.height)).setAlpha(0.15);
    this.shownPct = 0;
    this.updateHud(true);
  }

  updateHud(force = false) {
    this.lifeIcons.forEach((im, i) => im.setVisible(i < Math.min(this.lives, 5)));
    this.levelText.setX(70 + Math.min(this.lives, 5) * 62 + 6);
    this.levelText.setText(`Level ${this.level}`);
    const pct = this.field.percent;
    this.shownPct += (pct - this.shownPct) * (force ? 1 : 0.15);
    const g = this.progressG; g.clear();
    const x = this.barX, y = 34, w = this.barW, h = 42;
    g.fillStyle(COLORS.ink).fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 24);
    g.fillStyle(0x5a463a).fillRoundedRect(x, y, w, h, 20);
    const fw = Math.max(0, Math.min(1, this.shownPct)) * w;
    if (fw > 8) {
      const col = this.shownPct >= TARGET ? COLORS.mustard : COLORS.teal;
      g.fillStyle(col).fillRoundedRect(x, y, fw, h, Math.min(20, fw / 2));
      g.fillStyle(0xffffff, 0.25).fillRoundedRect(x + 6, y + 6, Math.max(0, fw - 12), 8, 4);
    }
    const tx = x + TARGET * w;
    g.fillStyle(COLORS.coral).fillRect(tx - 3, y - 10, 6, h + 20);
    this.pctText.setText(`${Math.floor(this.shownPct * 100)}%  /  ${Math.round(TARGET * 100)}%`);
    this.scoreText.setText(this.score.toLocaleString());
    this.puIcons.fish.setAlpha(this.speedTimer > 0 ? 1 : 0.15);
    this.puIcons.clock.setAlpha(this.freezeTimer > 0 ? 1 : 0.15);
    this.puIcons.yarn.setAlpha(this.shield ? 1 : 0.15);
  }

  setupInput() {
    const kb = this.input.keyboard;
    const map = { UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
    for (const [k, dir] of Object.entries(map)) {
      kb.on('keydown-' + k, () => { if (this.state === 'play' && !this.paused) this.player.press(dir); });
    }
    kb.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');
    kb.on('keydown-F', () => this.scale.toggleFullscreen());
    kb.on('keydown-M', () => { const m = audio.toggleMute(); this.toast(m ? 'Sound off' : 'Sound on'); });
    const pause = () => { if (this.state === 'play') this.togglePause(); };
    kb.on('keydown-P', pause);
    kb.on('keydown-Q', () => { if (this.paused) this.quit(); });
    // touch: swipe to steer, tap to continue after a win / game over
    enableSwipe(this, (dir) => { if (this.state === 'play' && !this.paused) this.player.press(dir); }, { onTap: () => this.onSpace() });
    kb.on('keydown-ESC', pause);
    kb.on('keydown-SPACE', () => this.onSpace());
    kb.on('keydown-ENTER', () => this.onSpace());
    this.events.once('shutdown', () => { kb.removeAllListeners(); audio.stopMusic(); });
  }

  // ------------------------------------------------------------------ flow
  showIntro() {
    const name = PAINTING_NAMES[(this.cfg.painting - 1) % PAINTING_NAMES.length];
    const group = [];
    const panel = this.add.graphics().setDepth(100);
    panel.fillStyle(0x1c1411, 0.55).fillRect(0, 0, W, H);
    group.push(panel);
    const boss = this.boss;
    const t1 = boss
      ? this.add.text(W / 2, H / 2 - 120, `BOSS WALL!`, txt(120, '#ff7a6b')).setOrigin(0.5).setDepth(101)
      : this.add.text(W / 2, H / 2 - 120, `Level ${this.level}`, txt(120)).setOrigin(0.5).setDepth(101);
    const t2 = this.add.text(W / 2, H / 2, boss ? `Level ${this.level} · ${boss.name} appears!` : `“${name}”`, txt(56, '#7ee0d8')).setOrigin(0.5).setDepth(101);
    const t3 = this.add.text(W / 2, H / 2 + 90, `Paint ${Math.round(TARGET * 100)}% of the wall!`, txt(40)).setOrigin(0.5).setDepth(101);
    group.push(t1, t2, t3);
    [t1, t2, t3].forEach((t, i) => { t.setScale(0); this.tweens.add({ targets: t, scale: 1, delay: i * 120, duration: 400, ease: 'Back.easeOut' }); });

    // villains pop in
    [...this.villains, ...this.spiders].forEach((v, i) => {
      if (v === boss) return;
      this.tweens.add({ targets: v.sprite, scale: v.baseScale, delay: 300 + i * 150, duration: 400, ease: 'Back.easeOut' });
    });
    if (boss) {
      // the boss drops in from above the wall, shakes the room and roars
      boss.sprite.setDepth(102);
      boss.lift = 1100;
      this.tweens.add({
        targets: boss, lift: 0, delay: 500, duration: 650, ease: 'Bounce.easeOut',
        onStart: () => audio.play('roar'),
        onComplete: () => { boss.sprite.setDepth(22); },
      });
      this.time.delayedCall(800, () => { this.cameras.main.shake(400, 0.015); audio.play('boom'); this.dust.emitParticleAt(boss.x, boss.y + 70, 30); });
    }

    let n = 3;
    const count = this.add.text(W / 2, H / 2 + 230, '', txt(110, '#ffe27a')).setOrigin(0.5).setDepth(101);
    group.push(count);
    const tick = () => {
      if (n > 0) {
        count.setText(String(n)); count.setScale(1.6);
        this.tweens.add({ targets: count, scale: 1, duration: 300, ease: 'Back.easeOut' });
        audio.play('tick');
        n--;
        this.time.delayedCall(650, tick);
      } else {
        count.setText('GO!');
        audio.play('go');
        this.tweens.add({ targets: group, alpha: 0, duration: 300, delay: 250, onComplete: () => group.forEach((o) => o.destroy()) });
        this.state = 'play';
        audio.startMusic(this.level - 1, !!this.cfg.boss);
      }
    };
    this.time.delayedCall(900, tick);
  }

  quit() {
    this.tweens.resumeAll();
    this.state = 'leaving';
    this.scene.start('Title');
  }

  togglePause() {
    this.paused = !this.paused;
    if (this.paused) {
      audio.stopMusic();
      this.pauseLayer = [
        this.add.rectangle(W / 2, H / 2, W, H, 0x1c1411, 0.6).setDepth(100),
        this.add.text(W / 2, H / 2 - 30, 'Paused', txt(110)).setOrigin(0.5).setDepth(101),
        button(this, W / 2 - 200, H / 2 + 110, '▶  Continue', () => { if (this.paused) this.togglePause(); }, { w: 340, h: 100, size: 44, depth: 102 }),
        button(this, W / 2 + 200, H / 2 + 110, 'Quit', () => this.quit(), { w: 340, h: 100, size: 44, color: COLORS.coral, depth: 102 }),
      ];
      if (!IS_TOUCH) this.pauseLayer.push(this.add.text(W / 2, H / 2 + 220, 'P to continue   ·   Q to quit', txt(34)).setOrigin(0.5).setDepth(101));
      this.tweens.pauseAll();
    } else {
      this.pauseLayer.forEach((o) => o.destroy());
      this.tweens.resumeAll();
      audio.startMusic(this.level - 1, !!this.cfg.boss);
    }
  }

  onSpace() {
    if (this.state === 'clearReady') {
      this.state = 'leaving';
      audio.play('go');
      this.cameras.main.fadeOut(350, 28, 20, 17);
      this.time.delayedCall(370, () => this.scene.restart({ level: this.level + 1, score: this.score, lives: this.lives }));
    } else if (this.state === 'overReady') {
      this.state = 'leaving';
      this.cameras.main.fadeOut(350, 28, 20, 17);
      this.time.delayedCall(370, () => this.scene.start('Title'));
    }
  }

  // ------------------------------------------------------------------ loop
  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 1 / 20);
    this.processReveal(dt);
    this.updateHud();
    if (this.paused) return;

    const frozen = this.freezeTimer > 0 || this.state !== 'play';
    for (const v of this.villains) v.update(dt, frozen);
    if (!frozen) for (const v of this.villains) {
      if (!v.alive || v.life === undefined) continue;
      v.life -= dt;
      if (v.life < 2) v.sprite.setAlpha(Math.floor(v.life * 8) % 2 ? 0.4 : 1);
      if (v.life <= 0) {
        v.alive = false;
        this.dust.emitParticleAt(v.x, v.y, 12);
        this.tweens.add({ targets: v.sprite, scale: 0, duration: 200, onComplete: () => v.sprite.destroy() });
      }
    }
    if (this.villains.length > 30) this.villains = this.villains.filter((v) => v.alive);
    for (const s of this.spiders) s.update(dt, frozen);
    for (const v of this.villains) if (v.alive) v.sprite.setTint(this.freezeTimer > 0 ? 0x9fd8ff : (KINDS[v.kind].tint || 0xffffff));

    if (this.state !== 'play') { this.drawTrail(); return; }

    this.elapsed += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.speedTimer = Math.max(0, this.speedTimer - dt);
    this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    this.player.speedMul = this.speedTimer > 0 ? 1.45 : 1;

    const wasDrawing = this.player.mode === 'drawing';
    this.player.update(dt);
    for (const e of this.player.events.splice(0)) this.handlePlayerEvent(e);
    if (this.state !== 'play') return;

    if (this.player.mode === 'drawing') {
      if (Math.random() < dt * 25) this.paint.emitParticleAt(this.player.px, this.player.py, 1);
      this.dripT -= dt;
      if (this.dripT <= 0) { this.dripT = 0.12; this.spawnDrip(); }
    }
    this.syncCat(dt);
    this.drawTrail();
    this.updatePowerups(dt);
    this.checkCollisions();
  }

  handlePlayerEvent(e) {
    if (e.type === 'startCut') { audio.play('start'); this.catPop(0.9, 1.12, 10); }
    else if (e.type === 'turn') { audio.play('turn'); this.catPop(); }
    else if (e.type === 'capture') this.doCapture();
    else if (e.type === 'hitTrail') this.die('trail');
  }

  syncCat(dt) {
    const p = this.player;
    const c = this.cat;
    if (p.dir.x !== 0) c.setFlipX(p.dir.x < 0);
    // roller sits on the line: origin near the roller
    c.setOrigin(c.flipX ? 0.13 : 0.87, 0.8);
    this.catFrameT += dt * p.speedMul;
    if (this.catFrameT > 0.12) { this.catFrameT = 0; this.catFrame ^= 1; c.setTexture(this.catFrame ? 'cat_walk2' : 'cat_walk1'); }
    const bob = Math.abs(Math.sin(this.elapsed * 14 * p.speedMul)) * 4;
    c.setPosition(p.px, p.py - bob - this.hop);
    this.drawMarker();
    c.rotation = p.dir.y !== 0 ? (p.dir.y < 0 ? -0.12 : 0.12) * (c.flipX ? -1 : 1) : 0;
    c.setAlpha(this.invuln > 0 ? (Math.floor(this.elapsed * 12) % 2 ? 0.35 : 1) : 1);
    this.shieldRing.setVisible(this.shield).setPosition(p.px + (this.cat.flipX ? 40 : -40), p.py - 45);
    if (this.shield) this.shieldRing.setScale(1 + Math.sin(this.elapsed * 6) * 0.05);
  }

  // The exact paint point (where the roller touches the wall) and, on the border,
  // little arrows showing which way you can cut into the bare wall.
  drawMarker() {
    const g = this.markerG; g.clear();
    if (this.state !== 'play' && this.state !== 'intro') return;
    const p = this.player;
    const x = p.px, y = p.py, t = this.elapsed;
    const pulse = (1 + Math.sin(t * 8) * 0.12) * (IS_TOUCH ? 1.3 : 1);
    g.fillStyle(0x000000, 0.18).fillEllipse(x + 2, y + 4, 30 * pulse, 18 * pulse);
    g.fillStyle(COLORS.ink).fillCircle(x, y, 12 * pulse);
    g.fillStyle(p.mode === 'drawing' ? 0x4fe0d6 : COLORS.teal).fillCircle(x, y, 8.5 * pulse);
    g.fillStyle(0xffffff, 0.8).fillCircle(x - 3, y - 3, 2.6);
    if (p.mode !== 'border') return;
    const f = this.field;
    const dirs = [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }];
    for (const d of dirs) {
      if (f.get(p.cx + d.x, p.cy + d.y) !== OPEN && f.get(p.tx + d.x, p.ty + d.y) !== OPEN) continue;
      const dist = 30 + Math.sin(t * 6) * 4;
      const cx = x + d.x * dist, cy = y + d.y * dist;
      const px = -d.y, py = d.x; // perpendicular
      const tip = { x: cx + d.x * 9, y: cy + d.y * 9 };
      const a = { x: cx - d.x * 5 + px * 9, y: cy - d.y * 5 + py * 9 };
      const b = { x: cx - d.x * 5 - px * 9, y: cy - d.y * 5 - py * 9 };
      const alpha = 0.55 + Math.sin(t * 6) * 0.25;
      g.lineStyle(7, COLORS.ink, alpha).beginPath().moveTo(a.x, a.y).lineTo(tip.x, tip.y).lineTo(b.x, b.y).strokePath();
      g.lineStyle(3.5, 0x7ee0d8, alpha).beginPath().moveTo(a.x, a.y).lineTo(tip.x, tip.y).lineTo(b.x, b.y).strokePath();
    }
  }

  catPop(sx = 1.15, sy = 0.88, hop = 0) {
    this.tweens.killTweensOf(this.cat);
    this.cat.setScale(this.catScale);
    this.tweens.add({ targets: this.cat, scaleX: this.catScale * sx, scaleY: this.catScale * sy, duration: 80, yoyo: true, ease: 'Quad.easeOut' });
    if (hop) { this.tweens.killTweensOf(this); this.hop = 0; this.tweens.add({ targets: this, hop, duration: 170, yoyo: true, ease: 'Quad.easeOut' }); }
  }

  drawTrail() {
    const g = this.trailG; g.clear();
    const p = this.player;
    if (p.mode !== 'drawing' || !p.trailPoints.length) return;
    const pts = p.trailPoints.map((c) => ({ x: FIELD_X + c.x * CELL + CELL / 2, y: FIELD_Y + c.y * CELL + CELL / 2 }));
    pts.push({ x: p.px, y: p.py });
    const line = (w, col, a = 1) => {
      g.lineStyle(w, col, a); g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.strokePath();
      for (const q of pts) g.fillStyle(col, a).fillCircle(q.x, q.y, w / 2);
    };
    const k = IS_TOUCH ? 1.4 : 1;
    line(16 * k, COLORS.ink);
    line(10 * k, COLORS.teal);
    g.lineStyle(3, 0x9ff3ec, 0.8); g.beginPath(); g.moveTo(pts[0].x - 2, pts[0].y - 2);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x - 2, pts[i].y - 2);
    g.strokePath();
    // wet glints sliding along the line
    const offs = (this.elapsed * 90) % 70;
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let d = (70 - ((acc - offs) % 70 + 70) % 70) % 70; d < len; d += 70) {
        const k = d / len;
        g.fillStyle(0xffffff, 0.9).fillCircle(a.x + (b.x - a.x) * k - 2, a.y + (b.y - a.y) * k - 2, 2.5);
      }
      acc += len;
    }
  }

  spawnDrip() {
    const pts = this.player.trailPoints;
    if (!pts.length) return;
    // a random spot on the wet line
    const cells = [];
    for (let i = 1; i <= pts.length; i++) {
      const a = pts[i - 1], b = pts[i] || { x: this.player.cx, y: this.player.cy };
      cells.push(a, b);
    }
    const i = Math.floor(Math.random() * (cells.length / 2)) * 2;
    const a = cells[i], b = cells[i + 1], k = Math.random();
    const x = FIELD_X + (a.x + (b.x - a.x) * k) * CELL + CELL / 2;
    const y = FIELD_Y + (a.y + (b.y - a.y) * k) * CELL + CELL / 2 + 3;
    const d = this.add.image(x, y, 'dot').setTint(COLORS.teal).setDepth(3.5).setScale(0.45, 0.5);
    this.tweens.add({ targets: d, y: y + Phaser.Math.Between(10, 22), scaleY: 0.9, duration: 700, ease: 'Sine.easeIn' });
    this.tweens.add({ targets: d, alpha: 0, delay: 500, duration: 500, onComplete: () => d.destroy() });
  }

  spawnMinion(kind, x, y, life) {
    // appear in open space next to the boss, not wedged against paint
    const c = this.field.roomyCellNear(Math.floor((x - FIELD_X) / CELL), Math.floor((y - FIELD_Y) / CELL), 3, 40);
    if (c) { x = FIELD_X + c.x * CELL + CELL / 2; y = FIELD_Y + c.y * CELL + CELL / 2; }
    const speeds = { dust: 210, mouse: 200, bee: 170, puppy: 135 };
    // called-in pests get the same speed cap as their boss
    const mul = Math.min(this.cfg.speedMul, 1.2);
    const v = new FieldVillain(this, this.field, kind, x, y, (speeds[kind] || 180) * mul, Math.random);
    v.minion = true;
    v.speedMul = mul;
    if (life) v.life = life;
    v.sprite.setScale(0);
    this.tweens.add({ targets: v.sprite, scale: v.baseScale, duration: 300, ease: 'Back.easeOut' });
    this.villains.push(v);
    return v;
  }

  // the Queen Bee's darts: straight, fast, gone as soon as they hit paint
  spawnStinger(x, y, angle) {
    const v = new FieldVillain(this, this.field, 'stinger', x, y, 560 * this.cfg.speedMul, Math.random);
    v.projectile = true;
    v.angle = angle;
    v.life = 4;
    v.sprite.setRotation(angle).setDepth(23);
    this.villains.push(v);
    return v;
  }

  bossShockwave(x, y, r) {
    audio.play('boom');
    this.cameras.main.shake(260, 0.012);
    const ring = this.add.circle(x, y, r, 0xffffff, 0).setStrokeStyle(10, 0xff7a6b, 1).setDepth(19).setScale(0.2);
    this.tweens.add({ targets: ring, scale: 1.1, alpha: 0, duration: 450, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    this.dust.emitParticleAt(x, y + 60, 25);
    if (this.state !== 'play' || this.invuln > 0) return;
    const p = this.player;
    if (p.mode !== 'drawing') return;
    if (Math.hypot(p.px - x, p.py - y) < r) return this.die('villain');
    const c0x = Math.floor((x - r - FIELD_X) / CELL), c1x = Math.floor((x + r - FIELD_X) / CELL);
    const c0y = Math.floor((y - r - FIELD_Y) / CELL), c1y = Math.floor((y + r - FIELD_Y) / CELL);
    for (let cy = c0y; cy <= c1y; cy++)
      for (let cx = c0x; cx <= c1x; cx++) {
        if (this.field.get(cx, cy) !== TRAIL) continue;
        if (Math.hypot(FIELD_X + cx * CELL + 5 - x, FIELD_Y + cy * CELL + 5 - y) < r) return this.die('trailHit', { x: FIELD_X + cx * CELL + 5, y: FIELD_Y + cy * CELL + 5 });
      }
  }

  // the Bulldog's bark: everything in the cone (cat on its wet line, or the line itself) is hit
  bossCone(x, y, a, r, half) {
    audio.play('bark');
    this.cameras.main.shake(220, 0.01);
    if (this.state !== 'play' || this.invuln > 0) return;
    const p = this.player;
    if (p.mode !== 'drawing') return;
    const inCone = (px, py) => {
      const d = Math.hypot(px - x, py - y);
      if (d > r) return false;
      const da = Math.atan2(py - y, px - x) - a;
      return Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) < half || d < 60;
    };
    if (inCone(p.px, p.py)) return this.die('villain');
    const c0x = Math.floor((x - r - FIELD_X) / CELL), c1x = Math.floor((x + r - FIELD_X) / CELL);
    const c0y = Math.floor((y - r - FIELD_Y) / CELL), c1y = Math.floor((y + r - FIELD_Y) / CELL);
    for (let cy = c0y; cy <= c1y; cy++)
      for (let cx = c0x; cx <= c1x; cx++) {
        if (this.field.get(cx, cy) !== TRAIL) continue;
        const px = FIELD_X + cx * CELL + 5, py = FIELD_Y + cy * CELL + 5;
        if (inCone(px, py)) return this.die('trailHit', { x: px, y: py });
      }
  }

  checkCollisions() {
    if (this.invuln > 0) return;
    const p = this.player;
    const isTrail = (x, y) => this.field.get(x, y) === TRAIL;
    if (p.mode === 'drawing') {
      for (const v of this.villains) {
        if (!v.alive || v.airborne) continue;
        if (Math.hypot(v.x - p.px, v.y - p.py) < v.r + 12) return this.die('villain', v);
        if (v.touchesTrail(isTrail)) return this.die('trailHit', v);
      }
    }
    for (const s of this.spiders) {
      if (s.safe > 0) continue; // just jumped to a new edge
      if (Math.hypot(s.x - p.px, s.y - p.py) < 30) return this.die('spider', s);
    }
  }

  // ------------------------------------------------------------------ events
  doCapture() {
    const villainCells = this.villains.filter((v) => v.alive && !v.projectile)
      .map((v) => ({ ...v.cell(), ref: v, protect: !!v.isBoss, float: !!v.airborne }));
    const res = this.field.capture(villainCells, SQUASH_SHARE);
    // anything in mid-leap whose landing spot just got painted lands on the nearest bare spot instead
    for (const v of this.villains) {
      if (!v.alive || !v.airborne || !v.target) continue;
      const tc = { x: Math.floor((v.target.x - FIELD_X) / CELL), y: Math.floor((v.target.y - FIELD_Y) / CELL) };
      if (this.field.get(tc.x, tc.y) === OPEN) continue;
      const c = this.field.roomyCellNear(tc.x, tc.y, Math.ceil(v.r / CELL));
      if (c) v.target = { x: FIELD_X + c.x * CELL + CELL / 2, y: FIELD_Y + c.y * CELL + CELL / 2 };
    }
    this.player.resumeAfterCapture();
    const cells = res.trail.length + res.filledCount;
    const share = cells / this.field.interior;

    // reveal: trail now, filled area flows outward
    for (const i of res.trail) this.revealCell(i);
    this.flushReveal();
    this.revealQueue = this.revealQueue.slice(this.revealPos).concat(res.filled);
    this.revealQueue.sort((a, b) => a.d - b.d);
    this.revealPos = 0; this.revealDist = 0;
    this.redrawEdges();

    // splash along the trail
    for (let k = 0; k < res.trail.length; k += 6) {
      const i = res.trail[k];
      this.paint.emitParticleAt(FIELD_X + (i % COLS) * CELL + 5, FIELD_Y + Math.floor(i / COLS) * CELL + 5, 2);
    }

    // score
    this.combo = this.elapsed - this.lastCapture < 4 ? Math.min(5, this.combo + 1) : 1;
    this.lastCapture = this.elapsed;
    const big = share > 0.1 ? 2 : 1;
    const pts = Math.round(cells * 2 * big * this.combo);
    this.score += pts;
    let sx = 0, sy = 0, n = 0;
    for (let k = 0; k < res.filled.length; k += 11) { const i = res.filled[k].i; sx += i % COLS; sy += Math.floor(i / COLS); n++; }
    const cx = n ? FIELD_X + (sx / n) * CELL : this.player.px;
    const cy = n ? FIELD_Y + (sy / n) * CELL : this.player.py;
    let label = `+${pts.toLocaleString()}`;
    if (big > 1) label += '  BIG!';
    if (this.combo > 1) label += `  x${this.combo} combo`;
    this.floatText(cx, cy, label, share > 0.1 ? 64 : 44, '#ffe27a');
    audio.play('capture', share);
    this.catPop(0.85, 1.2, share > 0.05 ? 34 : 18);
    this.resetFlash();
    this.flashing = true;
    this.tweens.killTweensOf(this.flashRT);
    this.flashRT.setAlpha(0.5).setVisible(true);
    this.tweens.add({
      targets: this.flashRT, alpha: 0, delay: 250, duration: 900,
      onComplete: () => { this.flashing = false; this.flashRT.setVisible(false); },
    });
    if (share > 0.08) { this.cameras.main.shake(180, 0.004); this.cameras.main.flash(120, 255, 250, 230, false); }

    // squashed villains
    for (const v of res.squashed) this.squash(v);

    // power-ups painted over are collected
    for (const pu of this.powerups.slice()) {
      if (this.field.get(pu.cx, pu.cy) === CLAIMED) this.collectPowerup(pu);
    }

    if (this.field.percent >= TARGET) this.time.delayedCall(450, () => this.levelClear());
  }

  squash(v) {
    v.alive = false;
    this.score += 1000;
    audio.play('squash');
    this.floatText(v.x, v.y - 40, 'SQUASHED! +1,000', 48, '#ff7a6b');
    const s = this.add.image(v.x, v.y, 'splat').setDepth(19).setTint(COLORS.coral).setScale(0);
    this.tweens.add({ targets: s, scale: 0.7, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: s, alpha: 0, delay: 1200, duration: 600, onComplete: () => s.destroy() });
    this.tweens.add({
      targets: v.sprite, scaleY: 0.05, scaleX: v.sprite.scaleX * 1.6, duration: 180, ease: 'Quad.easeIn',
      onComplete: () => this.tweens.add({ targets: v.sprite, alpha: 0, duration: 400, onComplete: () => v.destroy() }),
    });
  }

  die(reason, by) {
    if (this.state !== 'play') return;
    if (this.shield) {
      this.shield = false;
      this.invuln = 2;
      audio.play('shield');
      this.toast('Yarn shield saved you!');
      this.cameras.main.shake(150, 0.004);
      return;
    }
    this.state = 'dying';
    this.markerG.clear();
    audio.play('die');
    audio.stopMusic();
    this.cameras.main.shake(300, 0.01);
    const p = this.player;
    // splat where it happened
    const sx = reason === 'trailHit' && by ? by.x : p.px;
    const sy = reason === 'trailHit' && by ? by.y : p.py;
    const s = this.add.image(sx, sy, 'splat').setDepth(29).setScale(0).setTint(COLORS.coral);
    this.tweens.add({ targets: s, scale: 0.8, duration: 200, ease: 'Back.easeOut' });
    this.paint.emitParticleAt(sx, sy, 30);
    this.cat.setTexture('cat_hurt').setAlpha(1);
    this.tweens.add({ targets: this.cat, angle: 360, scale: this.catScale * 1.2, duration: 600, ease: 'Cubic.easeOut' });

    this.time.delayedCall(1300, () => {
      s.destroy();
      this.lives--;
      this.field.clearTrail();
      this.trailG.clear();
      const back = p.trailStart && p.mode === 'drawing' ? p.trailStart : { x: p.cx, y: p.cy };
      p.resetTo(this.field.isBorder(back.x, back.y) ? back : this.field.nearestBorder(back.x, back.y));
      p.trailStart = null;
      this.cat.setAngle(0).setScale(this.catScale).setTexture('cat_walk1');
      if (this.lives <= 0) return this.gameOver();
      this.invuln = 2;
      this.state = 'play';
      audio.startMusic(this.level - 1, !!this.cfg.boss);
    });
  }

  levelClear() {
    if (this.state !== 'play') return;
    this.state = 'clear';
    this.markerG.clear();
    progress.clear(((this.level - 1) % LEVEL_COUNT) + 1);
    progress.reach(Math.min(this.level + 1, LEVEL_COUNT));
    audio.stopMusic();
    audio.play('levelclear');
    const pct = this.field.percent;
    const bonusPct = Math.round((pct - TARGET) * 100) * 500;
    const lifeBonus = this.lives * 250 * this.level;
    this.score += bonusPct + lifeBonus;

    // everything left gets painted in a big wave
    const rest = [];
    const cx = this.player.cx, cy = this.player.cy;
    for (let i = 0; i < this.field.cells.length; i++) {
      if (this.field.cells[i] !== CLAIMED) {
        const d = Math.hypot((i % COLS) - cx, Math.floor(i / COLS) - cy);
        rest.push({ i, d: d * 0.6 });
      }
    }
    rest.sort((a, b) => a.d - b.d);
    this.revealQueue = this.revealQueue.slice(this.revealPos).concat(rest);
    this.revealPos = 0;
    this.trailG.clear();
    this.edgeG.clear();
    this.tweens.add({ targets: this.edgeG, alpha: 0, duration: 300 });

    for (const v of [...this.villains, ...this.spiders]) {
      if (!v.alive) continue;
      if (v.isBoss) { this.defeatBoss(v); continue; }
      v.alive = false;
      this.tweens.add({ targets: v.sprite, scale: 0, angle: 540, duration: 500, ease: 'Back.easeIn', onComplete: () => v.sprite.destroy() });
    }
    for (const pu of this.powerups.slice()) this.removePowerup(pu);

    this.cat.setTexture('cat_happy').setOrigin(0.5).setAngle(0);
    this.tweens.add({ targets: this.cat, x: W / 2, y: H / 2 + 120, scale: this.catScale * 2.4, duration: 700, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.cat, y: H / 2 + 80, delay: 700, duration: 350, yoyo: true, repeat: -1, ease: 'Sine.easeOut' });
    for (let i = 0; i < 6; i++) this.time.delayedCall(i * 250, () => this.confetti.emitParticleAt(Phaser.Math.Between(300, W - 300), Phaser.Math.Between(200, 500), 40));

    const boss = this.boss;
    // milestone messages
    let milestone = null;
    if (this.level % LEVEL_COUNT === 0) milestone = 'You beat all four bosses! The pests are back… and faster.';
    else if (this.level % LEVEL_COUNT === LEVEL_COUNT / 2) milestone = `Halfway there! ${LEVEL_COUNT / 2} more walls, trickier pests ahead.`;
    this.time.delayedCall(boss ? 2000 : 900, () => {
      const panel = this.add.graphics().setDepth(99);
      panel.fillStyle(0x1c1411, 0.75).fillRoundedRect(W / 2 - 480, 150, 960, 330, 30);
      const items = [
        this.add.text(W / 2, 220, boss ? `${boss.name} defeated!` : 'Wall painted!', txt(boss ? 80 : 96, '#ffe27a')).setOrigin(0.5).setDepth(100),
        this.add.text(W / 2, 315, milestone || `Painted ${Math.floor(pct * 100)}% of the wall`, txt(36)).setOrigin(0.5).setDepth(100),
        this.add.text(W / 2, 420, IS_TOUCH ? 'Tap for the next wall' : 'SPACE for the next wall', txt(48, '#7ee0d8')).setOrigin(0.5).setDepth(100),
      ];
      items.forEach((t, i) => { t.setScale(0); this.tweens.add({ targets: t, scale: 1, delay: i * 150, duration: 350, ease: 'Back.easeOut' }); });
      this.tweens.add({ targets: items[2], alpha: 0.4, duration: 600, yoyo: true, repeat: -1, delay: 600 });
      this.state = 'clearReady';
    });
  }

  defeatBoss(b) {
    b.alive = false;
    b.phase = 'dead';
    b.lift = 0;
    b.fx.clear();
    const sp = b.sprite;
    sp.setTexture(b.texAct).setPosition(b.x, b.y).setDepth(60);
    this.tweens.killTweensOf(sp);
    // shake and flash, then burst into paint
    this.tweens.add({ targets: sp, x: b.x + 10, duration: 40, yoyo: true, repeat: 14 });
    let flash = 0;
    this.time.addEvent({ delay: 80, repeat: 13, callback: () => sp.setTint(flash++ % 2 ? 0xffffff : 0xff6b6b) });
    audio.play('bossDefeat');
    this.time.delayedCall(1200, () => {
      this.cameras.main.shake(400, 0.02);
      this.cameras.main.flash(200, 255, 255, 255);
      audio.play('boom');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const s = this.add.image(b.x + Math.cos(a) * 70, b.y + Math.sin(a) * 70, 'splat').setDepth(59).setScale(0)
          .setTint([COLORS.teal, COLORS.coral, COLORS.mustard][i % 3]).setRotation(Math.random() * 6);
        this.tweens.add({ targets: s, scale: 0.9 + Math.random() * 0.5, duration: 250, ease: 'Back.easeOut' });
        this.tweens.add({ targets: s, alpha: 0, delay: 1400, duration: 600, onComplete: () => s.destroy() });
      }
      this.confetti.emitParticleAt(b.x, b.y, 80);
      this.tweens.add({ targets: sp, scale: 0, angle: 720, duration: 450, ease: 'Back.easeIn', onComplete: () => b.destroy() });
    });
  }

  gameOver() {
    this.state = 'over';
    audio.play('gameover');
    const best = Number(localStorage.getItem('paintcat.best') || 0);
    const isBest = this.score > best;
    if (isBest) localStorage.setItem('paintcat.best', String(this.score));
    const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x1c1411, 0).setDepth(98);
    this.tweens.add({ targets: shade, fillAlpha: 0.7, duration: 500 });
    this.cat.setTexture('cat_hurt').setOrigin(0.5).setDepth(101).setAlpha(1);
    this.tweens.add({ targets: this.cat, x: W / 2, y: H / 2 + 110, scale: this.catScale * 2.2, duration: 700, ease: 'Back.easeOut' });
    const items = [
      this.add.text(W / 2, 230, 'Game Over', txt(130, '#ff7a6b')).setOrigin(0.5).setDepth(100),
      this.add.text(W / 2, 350, `Score ${this.score.toLocaleString()}${isBest ? '  ·  NEW BEST!' : `  ·  Best ${best.toLocaleString()}`}`, txt(48, '#ffe27a')).setOrigin(0.5).setDepth(100),
      this.add.text(W / 2, H - 140, IS_TOUCH ? 'Tap to try again' : 'SPACE to try again', txt(52, '#7ee0d8')).setOrigin(0.5).setDepth(100),
    ];
    items.forEach((t, i) => { t.setScale(0); this.tweens.add({ targets: t, scale: 1, delay: 300 + i * 200, duration: 400, ease: 'Back.easeOut' }); });
    this.time.delayedCall(1200, () => { this.state = 'overReady'; });
  }

  // ------------------------------------------------------------------ power-ups
  updatePowerups(dt) {
    this.nextPowerup -= dt;
    if (this.nextPowerup <= 0 && this.powerups.length < 1) {
      this.nextPowerup = Phaser.Math.Between(10, 16);
      // the extra-life heart is rarer, and only shows up when there's room for another life
      const kinds = ['fish', 'fish', 'clock', 'clock', 'yarn', 'yarn'];
      if (this.lives < 5) kinds.push('heart');
      const kind = kinds[Phaser.Math.Between(0, kinds.length - 1)];
      const avoid = this.villains.filter((v) => v.alive).map((v) => v.cell());
      const c = this.field.randomOpenCell(Math.random, avoid, 12);
      if (c) {
        const x = FIELD_X + c.x * CELL + CELL / 2, y = FIELD_Y + c.y * CELL + CELL / 2;
        const glow = this.add.circle(x, y, 44, 0xffe27a, 0.55).setStrokeStyle(4, 0xf2b632, 0.9).setDepth(9);
        const sp = this.add.image(x, y, kind).setDepth(10);
        const sc = 72 / Math.max(sp.width, sp.height);
        sp.setScale(0);
        this.tweens.add({ targets: sp, scale: sc, duration: 400, ease: 'Back.easeOut' });
        this.tweens.add({ targets: glow, scale: 1.25, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
        this.powerups.push({ kind, cx: c.x, cy: c.y, x, y, sprite: sp, glow, life: 12, t: 0 });
      }
    }
    for (const pu of this.powerups.slice()) {
      pu.life -= dt; pu.t += dt;
      pu.sprite.y = pu.y + Math.sin(pu.t * 4) * 5;
      pu.sprite.rotation = Math.sin(pu.t * 3) * 0.15;
      if (pu.life < 3) pu.sprite.setAlpha(Math.floor(pu.t * 8) % 2 ? 0.3 : 1);
      if (pu.life <= 0) { this.removePowerup(pu); continue; }
      if (Math.hypot(pu.x - this.player.px, pu.y - this.player.py) < 48) this.collectPowerup(pu);
    }
  }

  collectPowerup(pu) {
    this.removePowerup(pu);
    this.confetti.emitParticleAt(pu.x, pu.y, 20);
    if (pu.kind === 'fish') { this.speedTimer = 6; audio.play('pickup'); this.floatText(pu.x, pu.y - 30, 'Zoomies!', 44, '#7ee0d8'); }
    if (pu.kind === 'clock') { this.freezeTimer = 4.5; audio.play('freeze'); this.floatText(pu.x, pu.y - 30, 'Freeze!', 44, '#9fd8ff'); }
    if (pu.kind === 'yarn') { this.shield = true; audio.play('pickup'); this.floatText(pu.x, pu.y - 30, 'Yarn shield!', 44, '#ff8fc0'); }
    if (pu.kind === 'heart') {
      this.lives = Math.min(5, this.lives + 1);
      audio.play('oneup');
      this.floatText(pu.x, pu.y - 30, '+1 life!', 52, '#ff7a6b');
      // a little heart flies up to the life counter, then the new cat head pops in
      const icon = this.lifeIcons[this.lives - 1];
      const h = this.add.image(pu.x, pu.y, 'heart').setDepth(60).setScale(pu.sprite.scale);
      this.updateHud();
      icon.setScale(0);
      this.tweens.add({
        targets: h, x: icon.x, y: icon.y, scale: pu.sprite.scale * 0.6, duration: 650, ease: 'Cubic.easeIn',
        onComplete: () => {
          h.destroy();
          this.confetti.emitParticleAt(icon.x, icon.y, 12);
          this.tweens.add({ targets: icon, scale: 54 / icon.height, duration: 350, ease: 'Back.easeOut' });
        },
      });
    }
    this.score += 250;
  }

  removePowerup(pu) {
    this.powerups = this.powerups.filter((p) => p !== pu);
    this.tweens.killTweensOf([pu.sprite, pu.glow]);
    pu.glow.destroy();
    this.tweens.add({ targets: pu.sprite, scale: 0, duration: 200, onComplete: () => pu.sprite.destroy() });
  }

  // ------------------------------------------------------------------ helpers
  processReveal(dt) {
    if (this.revealPos >= this.revealQueue.length) return;
    const remaining = this.revealQueue.length - this.revealPos;
    const maxD = this.revealQueue[this.revealQueue.length - 1].d;
    this.revealDist += dt * Math.max(60, maxD * 2.2);
    let drew = 0;
    while (this.revealPos < this.revealQueue.length && (this.revealQueue[this.revealPos].d <= this.revealDist || drew > remaining)) {
      this.revealCell(this.revealQueue[this.revealPos].i);
      this.revealPos++; drew++;
    }
    if (drew) {
      this.flushReveal();
      // a few paint droplets riding the front of the wave
      const last = this.revealQueue[this.revealPos - 1].i;
      if (Math.random() < 0.6) this.paint.emitParticleAt(FIELD_X + (last % COLS) * CELL, FIELD_Y + Math.floor(last / COLS) * CELL, 1);
    }
    if (this.revealPos >= this.revealQueue.length) { this.revealQueue = []; this.revealPos = 0; this.revealDist = 0; }
  }

  floatText(x, y, s, size, color) {
    const t = this.add.text(x, y, s, txt(size, color)).setOrigin(0.5).setDepth(60).setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 250, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 90, alpha: 0, delay: 700, duration: 700, onComplete: () => t.destroy() });
  }

  toast(s) {
    const t = this.add.text(W / 2, H - 60, s, txt(36)).setOrigin(0.5).setDepth(70);
    this.tweens.add({ targets: t, alpha: 0, delay: 1200, duration: 400, onComplete: () => t.destroy() });
  }
}
