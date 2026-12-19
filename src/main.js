import Phaser from 'phaser';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/700.css';
import { W, H } from './config.js';
import { Boot } from './scenes/Boot.js';
import { Title } from './scenes/Title.js';
import { Game } from './scenes/Game.js';
import { LevelSelect } from './scenes/LevelSelect.js';
import { keepGameOnScreen } from './viewport.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#1c1411',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Boot, Title, LevelSelect, Game],
});
window.__game = game; // handy for debugging
keepGameOnScreen(game);

// Turned a phone/tablet to portrait mid-game? Pause, so nothing happens behind the "rotate" screen.
const portrait = window.matchMedia('(pointer: coarse) and (orientation: portrait)');
portrait.addEventListener('change', (e) => {
  if (!e.matches) return;
  const g = game.scene.getScene('Game');
  if (g && game.scene.isActive('Game') && g.state === 'play' && !g.paused) g.togglePause();
});
