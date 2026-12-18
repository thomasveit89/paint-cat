import { W, H, FONT, COLORS } from './config.js';
import { IS_TOUCH, button } from './touch.js';
import { audio } from './audio.js';

// "Add to Home Screen" help.
// Android/Chrome hands us its real install prompt (beforeinstallprompt). iPhone/iPad Safari has no such
// API, so there we explain the two taps. Add ?touch&ios to the URL to preview the iPhone popup on a desktop.

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });
window.addEventListener('appinstalled', () => { deferredPrompt = null; localStorage.setItem(SEEN, 'installed'); });

const SEEN = 'paintcat.installHint';
const params = new URLSearchParams(location.search);
const IS_IOS = params.has('ios') || /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS reports as a Mac
// Installed app: iOS says so directly; elsewhere the home-screen app opens with ?app (start_url in the
// web manifest). Not "display-mode: fullscreen": that also matches a browser that is merely full screen.
const INSTALLED = navigator.standalone === true || params.has('app') || window.matchMedia('(display-mode: standalone)').matches;

// worth offering? phones/tablets in the browser, not already running as the installed app
export const canOfferInstall = () => IS_TOUCH && !INSTALLED && localStorage.getItem(SEEN) !== 'installed';
// show the popup by itself only on the very first visit
export const shouldAutoShow = () => canOfferInstall() && !localStorage.getItem(SEEN);

export function installPopup(scene) {
  localStorage.setItem(SEEN, 'shown');
  const D = 200;
  const parts = [];
  const close = () => parts.forEach((p) => p.destroy());

  // dim everything; the overlay also swallows taps meant for the buttons underneath
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x1c1411, 0.72).setDepth(D).setInteractive();
  dim.on('pointerup', close);
  parts.push(dim);

  const pw = 1080, ph = 640, px = W / 2, py = H / 2 - 10;
  const panel = scene.add.container(px, py).setDepth(D + 1);
  const g = scene.add.graphics();
  g.fillStyle(0x0e0907, 0.5).fillRoundedRect(-pw / 2 + 8, -ph / 2 + 14, pw, ph, 40);
  g.fillStyle(COLORS.ink).fillRoundedRect(-pw / 2 - 6, -ph / 2 - 6, pw + 12, ph + 12, 44);
  g.fillStyle(0xfff4e0).fillRoundedRect(-pw / 2, -ph / 2, pw, ph, 40);
  panel.add(g);
  // the panel itself eats taps, so tapping it doesn't close the popup
  const hit = scene.add.rectangle(0, 0, pw, ph, 0, 0).setInteractive();
  panel.add(hit);
  parts.push(panel);

  if (scene.textures.exists('appicon')) {
    const icon = scene.add.image(-pw / 2 + 150, -ph / 2 + 150, 'appicon').setDisplaySize(166, 166);
    const ring = scene.add.graphics().lineStyle(10, COLORS.ink).strokeRoundedRect(icon.x - 85, icon.y - 85, 170, 170, 18);
    panel.add([icon, ring]);
    scene.tweens.add({ targets: icon, angle: { from: -4, to: 4 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  const tx = -pw / 2 + 280;
  panel.add(scene.add.text(tx, -ph / 2 + 70, 'Get Paint Cat as an app!', {
    fontFamily: FONT, fontStyle: '700', fontSize: 56, color: '#3b2a20',
  }));
  panel.add(scene.add.text(tx, -ph / 2 + 150, 'Full screen, no browser bars,\nright on your home screen.', {
    fontFamily: FONT, fontStyle: '500', fontSize: 36, color: '#6b5040', lineSpacing: 6,
  }));

  const steps = IS_IOS
    ? [
      ['1', 'Tap the Share button  ⬆︎  in Safari', '(on newer iPhones it sits in the  •••  menu)'],
      ['2', 'Scroll down and tap', '"Add to Home Screen"'],
    ]
    : deferredPrompt
      ? null
      : [
        ['1', 'Open the browser menu  ⋮', ''],
        ['2', 'Tap "Add to Home screen"', 'or "Install app"'],
      ];

  if (steps) {
    steps.forEach(([n, a, b], i) => {
      const y = -30 + i * 120;
      const badge = scene.add.graphics();
      badge.fillStyle(COLORS.teal).fillCircle(-pw / 2 + 110, y + 26, 34);
      panel.add(badge);
      panel.add(scene.add.text(-pw / 2 + 110, y + 24, n, { fontFamily: FONT, fontStyle: '700', fontSize: 44, color: '#fff4e0' }).setOrigin(0.5));
      panel.add(scene.add.text(-pw / 2 + 175, y, a, { fontFamily: FONT, fontStyle: '700', fontSize: 40, color: '#3b2a20' }));
      if (b) panel.add(scene.add.text(-pw / 2 + 175, y + 50, b, { fontFamily: FONT, fontStyle: '500', fontSize: 32, color: '#8a6a55' }));
    });
    parts.push(button(scene, px, py + ph / 2 - 80, 'Got it!', () => { audio.play('blip'); close(); }, { w: 320, h: 100, size: 46, depth: D + 2 }));
  } else {
    // Android/Chrome: the real install prompt
    panel.add(scene.add.text(0, 10, 'One tap and it sits on your home screen,\nright next to your other apps.', {
      fontFamily: FONT, fontStyle: '500', fontSize: 38, color: '#3b2a20', align: 'center', lineSpacing: 8,
    }).setOrigin(0.5));
    parts.push(button(scene, px - 190, py + ph / 2 - 120, 'Install', async () => {
      const p = deferredPrompt;
      close();
      if (!p) return;
      deferredPrompt = null;
      p.prompt();
      try { await p.userChoice; } catch { /* ignore */ }
    }, { w: 340, h: 110, size: 48, depth: D + 2 }));
    parts.push(button(scene, px + 190, py + ph / 2 - 120, 'Not now', () => { audio.play('blip'); close(); }, { w: 300, h: 110, size: 42, color: COLORS.coral, depth: D + 2 }));
  }

  // pop in
  panel.setScale(0.85).setAlpha(0);
  scene.tweens.add({ targets: panel, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
  return close;
}
