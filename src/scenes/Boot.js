import Phaser from 'phaser';
import { W, H, FONT, COLORS } from '../config.js';

// Loads whatever art exists (public/assets/manifest.json) and draws simple placeholders for the rest.
export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.add.text(W / 2, H / 2, 'Mixing paint…', { fontFamily: FONT, fontSize: 48, color: '#fff4e0' }).setOrigin(0.5);
    this.load.json('manifest', 'assets/manifest.json');
    this.load.image('appicon', 'icons/icon-192.png');
  }

  create() {
    const files = this.cache.json.get('manifest') || [];
    for (const f of files) {
      const key = f.replace(/\.(png|jpg)$/, '');
      this.load.image(key, 'assets/' + f);
    }
    this.load.once('complete', async () => {
      this.makePlaceholders();
      try { await Promise.all([document.fonts.load('700 40px Fredoka'), document.fonts.load('500 40px Fredoka')]); } catch (e) {}
      this.scene.start('Title');
    });
    this.load.start();
  }

  makePlaceholders() {
    const g = this.make.graphics({ add: false });
    const blob = (key, color, size, draw) => {
      if (this.textures.exists(key)) return;
      g.clear();
      draw ? draw(g, size) : (g.fillStyle(COLORS.ink).fillCircle(size / 2, size / 2, size / 2), g.fillStyle(color).fillCircle(size / 2, size / 2, size / 2 - 5));
      g.generateTexture(key, size, size);
    };
    // the cat: fall back to the test sprite if the walk frames don't exist yet
    for (const k of ['cat_walk1', 'cat_walk2', 'cat_happy', 'cat_hurt']) {
      if (!this.textures.exists(k) && this.textures.exists('cat_test')) {
        this.textures.addImage(k, this.textures.get('cat_test').getSourceImage());
      }
    }
    blob('cat_walk1', 0xf5a142, 80);
    blob('cat_walk2', 0xf5a142, 80);
    blob('cat_happy', 0xf5a142, 80);
    blob('cat_hurt', 0xf5a142, 80);
    blob('cat_head', 0xf5a142, 64);
    blob('mouse', 0x9aa0a8, 64);
    blob('vacuum', 0x5b4a7a, 80);
    blob('spider', 0x7a3fa0, 48);
    blob('crab1', 0xe0503a, 64);
    blob('bee1', 0xf2c032, 56);
    blob('dust_ph', 0xa8a29a, 48);
    blob('frog_ph', 0x4fbf5a, 60);
    blob('dog_ph', 0xb07a4a, 64);
    blob('stinger_ph', 0x3b2a20, 40, (g, s) => {
      g.fillStyle(0xf2c032).fillRect(0, s / 2 - 5, s * 0.6, 10);
      g.fillStyle(COLORS.ink).fillTriangle(s * 0.55, s / 2 - 7, s, s / 2, s * 0.55, s / 2 + 7);
    });
    blob('fish', 0x5fa8e8, 56);
    blob('clock', 0xe84a4a, 56);
    blob('yarn', 0xff8fc0, 56);
    blob('heart', 0xe8384f, 56);
    blob('splat', COLORS.teal, 64, (g, s) => {
      g.fillStyle(COLORS.teal);
      g.fillCircle(s / 2, s / 2, s / 3);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; g.fillCircle(s / 2 + Math.cos(a) * s * 0.38, s / 2 + Math.sin(a) * s * 0.38, s / 10); }
    });
    // soft round particle
    if (!this.textures.exists('dot')) {
      g.clear(); g.fillStyle(0xffffff).fillCircle(8, 8, 8); g.generateTexture('dot', 16, 16);
    }
    g.destroy();
  }
}
