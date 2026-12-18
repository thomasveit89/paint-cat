import { defineConfig } from 'vite';

// Relative base so the game works from any sub-path (e.g. GitHub Pages: user.github.io/paint-cat/).
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2000 }, // Phaser is one big chunk, that's expected
});
