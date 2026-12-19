import Phaser from 'phaser';
import { W, H, FONT, COLORS, PAINTING_NAMES, LEVEL_COUNT, levelConfig, LIVES } from '../config.js';
import { audio } from '../audio.js';
import { progress } from '../progress.js';
import { keyHints } from '../ui.js';
import { IS_TOUCH, button } from '../touch.js';

const COLS = 8;
const CARD_W = 210, CARD_H = 118;
const GAP_X = 22, GAP_Y = 32;

const txt = (size, color = '#fff4e0', weight = '700') => ({
  fontFamily: FONT, fontStyle: weight, fontSize: size, color, stroke: '#3b2a20', strokeThickness: Math.max(4, size / 7),
});

// Grid of all walls. Levels unlock as you reach them; finished ones get a check mark.
// Secret: type CATNIP to unlock everything.
export class LevelSelect extends Phaser.Scene {
  constructor() { super('LevelSelect'); }

  create() {
    const g = this.add.graphics();
    g.fillStyle(0x3a2a22).fillRect(0, 0, W, H);
    g.fillStyle(0x433128);
    for (let x = 0; x < W; x += 80) g.fillRect(x, 0, 40, H);

    this.add.text(W / 2, 76, 'Choose a wall', txt(76)).setOrigin(0.5);
    if (IS_TOUCH) {
      this.add.text(W / 2, H - 48, 'Tap a wall to paint it', txt(34, '#fff4e0', '500')).setOrigin(0.5);
      button(this, 150, 80, '←  Back', () => this.back(), { w: 220, h: 84, size: 36, color: COLORS.coral });
    } else {
      keyHints(this, W / 2, H - 48, [
        [['←', '↑', '↓', '→'], 'choose'],
        [['SPACE'], 'paint!'],
        [['ESC'], 'back'],
      ], { size: 26 });
    }

    const gridW = COLS * CARD_W + (COLS - 1) * GAP_X;
    const x0 = (W - gridW) / 2 + CARD_W / 2;
    const y0 = 172 + CARD_H / 2;
    this.cards = [];
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const col = i % COLS, row = Math.floor(i / COLS);
      this.cards.push(this.makeCard(i + 1, x0 + col * (CARD_W + GAP_X), y0 + row * (CARD_H + GAP_Y)));
    }

    this.sel = Math.min(progress.reached, LEVEL_COUNT) - 1;
    this.highlight(true);

    const kb = this.input.keyboard;
    const move = (dx, dy) => {
      const col = this.sel % COLS, row = Math.floor(this.sel / COLS);
      const nc = Phaser.Math.Clamp(col + dx, 0, COLS - 1);
      const nr = Phaser.Math.Clamp(row + dy, 0, Math.ceil(LEVEL_COUNT / COLS) - 1);
      const n = Math.min(LEVEL_COUNT - 1, nr * COLS + nc);
      if (n !== this.sel) { this.sel = n; this.highlight(); audio.play('blip'); }
    };
    kb.on('keydown-LEFT', () => move(-1, 0));
    kb.on('keydown-RIGHT', () => move(1, 0));
    kb.on('keydown-UP', () => move(0, -1));
    kb.on('keydown-DOWN', () => move(0, 1));
    kb.on('keydown-A', () => move(-1, 0));
    kb.on('keydown-D', () => move(1, 0));
    kb.on('keydown-W', () => move(0, -1));
    kb.on('keydown-S', () => move(0, 1));
    kb.on('keydown-SPACE', () => this.start());
    kb.on('keydown-ENTER', () => this.start());
    kb.on('keydown-ESC', () => this.back());
    kb.on('keydown-BACKSPACE', () => this.back());
    kb.on('keydown-F', () => this.scale.toggleFullscreen());
    kb.on('keydown-M', () => audio.toggleMute());

    // secret code
    this.typed = '';
    kb.on('keydown', (e) => {
      if (e.key.length !== 1) return;
      this.typed = (this.typed + e.key.toUpperCase()).slice(-6);
      if (this.typed === 'CATNIP') this.unlockAll();
    });
    this.events.once('shutdown', () => kb.removeAllListeners());
    this.cameras.main.fadeIn(250, 28, 20, 17);
  }

  makeCard(level, x, y) {
    const cfg = levelConfig(level);
    const unlocked = level <= progress.reached;
    const done = progress.cleared.has(level);
    const c = this.add.container(x, y);

    const frame = this.add.graphics();
    frame.fillStyle(COLORS.ink).fillRoundedRect(-CARD_W / 2 - 9, -CARD_H / 2 - 9, CARD_W + 18, CARD_H + 18, 12);
    frame.fillStyle(0xb07a4a).fillRoundedRect(-CARD_W / 2 - 6, -CARD_H / 2 - 6, CARD_W + 12, CARD_H + 12, 10);
    c.add(frame);

    const key = 'paint' + cfg.painting;
    const img = this.textures.exists(key) ? this.add.image(0, 0, key) : this.add.rectangle(0, 0, CARD_W, CARD_H, 0x7ec8f0);
    img.setDisplaySize(CARD_W, CARD_H);
    c.add(img);

    const band = this.add.rectangle(0, CARD_H / 2 - 18, CARD_W, 36, 0x1c1411, 0.72);
    c.add(band);
    const name = unlocked ? PAINTING_NAMES[(cfg.painting - 1) % PAINTING_NAMES.length] : '???';
    c.add(this.add.text(-CARD_W / 2 + 10, CARD_H / 2 - 18, `${level}`, txt(24, '#ffe27a')).setOrigin(0, 0.5));
    const label = this.add.text(-CARD_W / 2 + 46, CARD_H / 2 - 18, name, txt(20, '#fff4e0', '500')).setOrigin(0, 0.5);
    if (label.width > CARD_W - 54) label.setScale((CARD_W - 54) / label.width);
    c.add(label);

    if (cfg.boss) {
      const tag = this.add.text(CARD_W / 2 - 10, -CARD_H / 2 + 10, '👑 BOSS', txt(20, '#ff7a6b')).setOrigin(1, 0);
      c.add(tag);
    }

    let lock = null;
    if (!unlocked) {
      img.setTint?.(0x2a2a2a);
      lock = this.add.graphics();
      lock.lineStyle(9, 0xfff4e0, 0.9).beginPath().arc(0, -18, 20, Math.PI, 0).strokePath();
      lock.fillStyle(0xfff4e0, 0.9).fillRoundedRect(-28, -18, 56, 42, 8);
      lock.fillStyle(COLORS.ink).fillCircle(0, 0, 6).fillRect(-3, 0, 6, 12);
      c.add(lock);
    }
    if (done) {
      const badge = this.add.graphics();
      badge.fillStyle(COLORS.ink).fillCircle(-CARD_W / 2 + 24, -CARD_H / 2 + 24, 20);
      badge.fillStyle(COLORS.teal).fillCircle(-CARD_W / 2 + 24, -CARD_H / 2 + 24, 16);
      badge.lineStyle(5, 0xffffff).beginPath()
        .moveTo(-CARD_W / 2 + 15, -CARD_H / 2 + 24).lineTo(-CARD_W / 2 + 22, -CARD_H / 2 + 31).lineTo(-CARD_W / 2 + 33, -CARD_H / 2 + 17).strokePath();
      c.add(badge);
    }
    c.setSize(CARD_W, CARD_H).setInteractive({ useHandCursor: unlocked });
    c.on('pointerup', () => {
      const i = level - 1;
      if (this.sel !== i) { this.sel = i; this.highlight(); }
      this.start();
    });
    return { level, c, frame, img, lock, unlocked, x, y };
  }

  highlight(instant = false) {
    this.cards.forEach((card, i) => {
      const on = i === this.sel;
      this.tweens.killTweensOf(card.c);
      card.c.setDepth(on ? 10 : 0);
      if (instant) card.c.setScale(on ? 1.1 : 1);
      else this.tweens.add({ targets: card.c, scale: on ? 1.1 : 1, duration: 160, ease: 'Back.easeOut' });
      card.frame.clear();
      const pad = on ? 12 : 9;
      card.frame.fillStyle(on ? COLORS.mustard : COLORS.ink).fillRoundedRect(-CARD_W / 2 - pad, -CARD_H / 2 - pad, CARD_W + pad * 2, CARD_H + pad * 2, 14);
      card.frame.fillStyle(0xb07a4a).fillRoundedRect(-CARD_W / 2 - 6, -CARD_H / 2 - 6, CARD_W + 12, CARD_H + 12, 10);
    });
  }

  start() {
    const card = this.cards[this.sel];
    if (!card.unlocked) {
      audio.play('tick');
      this.tweens.add({ targets: card.c, x: card.x + 10, duration: 50, yoyo: true, repeat: 3, onComplete: () => card.c.setX(card.x) });
      return;
    }
    audio.init();
    audio.play('go');
    if (!this.scale.isFullscreen) this.scale.startFullscreen();
    this.input.keyboard.removeAllListeners();
    this.cameras.main.fadeOut(300, 28, 20, 17);
    this.time.delayedCall(320, () => this.scene.start('Game', { level: card.level, score: 0, lives: LIVES }));
  }

  back() {
    audio.play('blip');
    this.scene.start('Title');
  }

  unlockAll() {
    progress.unlockAll(LEVEL_COUNT);
    audio.init();
    audio.play('oneup');
    const t = this.add.text(W / 2, H / 2, '🐾 All walls unlocked! 🐾', txt(80, '#ffe27a')).setOrigin(0.5).setDepth(100).setScale(0);
    this.tweens.add({ targets: t, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.time.delayedCall(1100, () => this.scene.restart());
  }
}
