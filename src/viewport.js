// Keeps the whole game on screen on phones and tablets.
//  - The page must never zoom: iOS Safari ignores "user-scalable=no", so a pinch or a double tap on the
//    dark bars next to the game (outside the canvas, which blocks them itself) would zoom the page in.
//  - If it is zoomed anyway (e.g. Safari keeps a zoom after rotating), snap it back.
//  - After rotating or when the browser bars slide in/out, the size settles late: re-measure a few times.
// The game box itself stays inside the safe area (notch, rounded corners, home bar): see #game in index.html.

export function keepGameOnScreen(game) {
  const opts = { passive: false };

  // iOS pinch gestures
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, (e) => e.preventDefault(), opts);
  // two fingers down = start of a pinch; any finger drag must never scroll or zoom the page
  document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) e.preventDefault(); }, opts);
  document.addEventListener('touchmove', (e) => e.preventDefault(), opts);
  // double tap to zoom (all controls are drawn in the canvas, so no page element needs a native double tap)
  let lastEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = performance.now();
    if (now - lastEnd < 350) e.preventDefault();
    lastEnd = now;
  }, opts);
  document.addEventListener('dblclick', (e) => e.preventDefault(), opts);

  const meta = document.querySelector('meta[name=viewport]');
  const base = meta?.getAttribute('content') || '';
  const unzoom = () => {
    const vv = window.visualViewport;
    if (!meta || !vv || vv.scale <= 1.01) return;
    // rewriting the viewport tag makes Safari drop the zoom
    meta.setAttribute('content', base.replace(/initial-scale=[^,]*/, 'initial-scale=1.0001'));
    requestAnimationFrame(() => meta.setAttribute('content', base));
  };

  let timers = [];
  const refit = () => {
    timers.forEach(clearTimeout);
    // now, and again once the browser has finished moving things around
    timers = [0, 150, 400, 900].map((ms) => setTimeout(() => { unzoom(); game.scale.refresh(); }, ms));
  };
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', refit);
  window.visualViewport?.addEventListener('resize', refit);
  document.addEventListener('fullscreenchange', refit);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refit(); });
  refit();
}
