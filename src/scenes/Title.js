import Phaser from 'phaser';
import { W, H, FONT, COLORS } from '../config.js';
import { audio } from '../audio.js';

export class Title extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    if (this.textures.exists('title')) {
      const bg = this.add.image(W / 2, H / 2, 'title');
      bg.setScale(Math.max(W / bg.width, H / bg.height));
      this.tweens.add({ targets: bg, scale: bg.scale * 1.04, duration: 9000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else {
      const g = this.add.graphics();
      g.fillGradientStyle(0xffe3b8, 0xffe3b8, 0xffb59e, 0xffb59e, 1).fillRect(0, 0, W, H);
      for (let i = 0; i < 14; i++) {
        const s = this.add.image(Phaser.Math.Between(100, W - 100), Phaser.Math.Between(150, H - 100), 'splat')
          .setScale(Phaser.Math.FloatBetween(0.6, 1.6)).setAlpha(0.35).setTint([COLORS.teal, COLORS.coral, COLORS.mustard][i % 3]);
        s.rotation = Math.random() * 6;
      }
      const cat = this.add.image(W / 2, H * 0.64, 'cat_walk1').setScale(1.6);
      this.tweens.add({ targets: cat, y: cat.y - 18, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    const title = this.add.text(W / 2, 190, 'PAINT CAT', {
      fontFamily: FONT, fontStyle: '700', fontSize: 170, color: '#fff4e0',
      stroke: '#3b2a20', strokeThickness: 18,
      shadow: { offsetX: 0, offsetY: 10, color: '#3b2a20', fill: true, blur: 0, stroke: true },
    }).setOrigin(0.5);
    title.setTint(0xfff4e0, 0xfff4e0, 0x7ee0d8, 0x7ee0d8);
    this.tweens.add({ targets: title, angle: { from: -2, to: 2 }, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const sub = this.add.text(W / 2, 320, 'Paint the wall. Dodge the pests.', {
      fontFamily: FONT, fontStyle: '500', fontSize: 44, color: '#3b2a20', backgroundColor: '#fff4e0cc', padding: { x: 24, y: 8 },
    }).setOrigin(0.5);

    const press = this.add.text(W / 2, H - 150, 'Press SPACE to start', {
      fontFamily: FONT, fontStyle: '700', fontSize: 64, color: '#ffffff', stroke: '#3b2a20', strokeThickness: 12,
    }).setOrigin(0.5);
    this.tweens.add({ targets: press, scale: 1.08, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.add.text(W / 2, H - 70, 'L choose a wall   ·   ←↑↓→ move   ·   F fullscreen   ·   M mute   ·   P pause', {
      fontFamily: FONT, fontStyle: '500', fontSize: 32, color: '#fff4e0', stroke: '#3b2a20', strokeThickness: 8,
    }).setOrigin(0.5);

    const best = Number(localStorage.getItem('paintcat.best') || 0);
    if (best) this.add.text(W - 40, 30, `Best: ${best.toLocaleString()}`, {
      fontFamily: FONT, fontStyle: '700', fontSize: 40, color: '#fff4e0', stroke: '#3b2a20', strokeThickness: 10,
    }).setOrigin(1, 0);

    this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    this.input.keyboard.on('keydown-M', () => audio.toggleMute());
    const start = () => {
      audio.init();
      audio.play('go');
      if (!this.scale.isFullscreen) this.scale.startFullscreen();
      this.cameras.main.fadeOut(300, 28, 20, 17);
      this.time.delayedCall(320, () => this.scene.start('Game', { level: 1, score: 0, lives: 3 }));
    };
    this.input.keyboard.once('keydown-SPACE', start);
    this.input.keyboard.once('keydown-L', () => { audio.init(); audio.play('blip'); this.scene.start('LevelSelect'); });
    this.events.once('shutdown', () => this.input.keyboard.removeAllListeners());
    this.input.keyboard.once('keydown-ENTER', start);
    this.input.once('pointerdown', start);
  }
}
