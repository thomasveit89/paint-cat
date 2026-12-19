// Turns Grok's raw art (art/raw) into game-ready assets (public/assets).
// Sprites: white background flood-filled to transparent from the edges, trimmed, resized.
// Paintings / backgrounds: resized to 1920 wide JPG/PNG.
// Usage: node tools/process-art.mjs
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const RAW = 'art/raw';
const OUT = 'public/assets';
fs.mkdirSync(OUT, { recursive: true });

// name -> max size (px) of the longest side after trimming
const SPRITES = {
  cat_walk1: 256, cat_walk2: 256, cat_hurt: 256, cat_happy: 256, cat_test: 256,
  cat_head: 128, mouse: 192, vacuum: 192, spider: 160,
  fish: 128, clock: 128, yarn: 128, heart: 128, splat: 160,
  mouse_run1: 192, mouse_run2: 192, mouse_run3: 192, spider_walk1: 160, spider_walk2: 160,
  vacuum2: 208, crab1: 192, crab2: 192, bee1: 176, bee2: 176,
  boss_vacuum: 400, boss_vacuum_angry: 400, boss_rat: 400, boss_rat_jump: 400, dustbunny: 128,
  frog_sit: 192, frog_jump: 192, boss_bee: 400, boss_bee_angry: 400, stinger: 112,
  dog_run1: 208, dog_run2: 208, boss_dog: 400, boss_dog_bark: 400,
};
const WIDE = [...Array.from({ length: 40 }, (_, i) => 'paint' + (i + 1)), 'wall', 'title'];

async function keySprite(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const isBg = (i) => {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    return r > 232 && g > 232 && b > 232;
  };
  // flood fill from all edges
  const bg = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop();
    if (bg[i] || !isBg(i)) continue;
    bg[i] = 1;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w);
    if (y < h - 1) stack.push(i + w);
  }
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) { data[i * 4 + 3] = 0; continue; }
    // soften the fringe: pixels next to the background that are light become partly transparent
    const x = i % w, y = (i / w) | 0;
    const nearBg = (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (y > 0 && bg[i - w]) || (y < h - 1 && bg[i + w]);
    if (nearBg) {
      const l = (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
      if (l > 180) data[i * 4 + 3] = Math.max(0, Math.min(255, (255 - l) * 3));
    }
  }
  return { data, w, h };
}

function alphaBox({ data, w, h }) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1 };
}

async function writeSprite(name, keyed, box, maxSide) {
  const width = box.x1 - box.x0 + 1, height = box.y1 - box.y0 + 1;
  await sharp(keyed.data, { raw: { width: keyed.w, height: keyed.h, channels: 4 } })
    .extract({ left: box.x0, top: box.y0, width, height })
    .resize(maxSide, maxSide, { fit: 'inside' })
    .png()
    .toFile(path.join(OUT, name + '.png'));
}

// Animation frames share one crop box so they line up (no jitter between frames).
const GROUPS = [
  ['cat_walk1', 'cat_walk2'],
  ['mouse_run1', 'mouse_run2', 'mouse_run3'],
  ['spider_walk1', 'spider_walk2'],
  ['crab1', 'crab2'],
  ['bee1', 'bee2'],
  ['boss_vacuum', 'boss_vacuum_angry'],
  ['boss_rat', 'boss_rat_jump'],
  ['boss_bee', 'boss_bee_angry'],
  ['frog_sit', 'frog_jump'],
  ['dog_run1', 'dog_run2'],
  ['boss_dog', 'boss_dog_bark'],
];

const files = fs.existsSync(RAW) ? fs.readdirSync(RAW) : [];
const rawPath = {};
for (const f of files) rawPath[path.parse(f).name] = path.join(RAW, f);

const done = new Set();
for (const group of GROUPS) {
  const present = group.filter((n) => rawPath[n]);
  if (!present.length) continue;
  const keyed = {};
  for (const n of present) keyed[n] = await keySprite(rawPath[n]);
  const boxes = present.map((n) => alphaBox(keyed[n]));
  const box = {
    x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)),
  };
  for (const n of present) { await writeSprite(n, keyed[n], box, SPRITES[n]); done.add(n); }
  console.log('frames ', present.join(', '));
}

for (const [name, src] of Object.entries(rawPath)) {
  if (done.has(name)) continue;
  try {
    if (SPRITES[name]) {
      const keyed = await keySprite(src);
      await writeSprite(name, keyed, alphaBox(keyed), SPRITES[name]);
      console.log('sprite ', name);
    } else if (WIDE.includes(name)) {
      await sharp(src).resize(1920, 1080, { fit: 'cover' }).jpeg({ quality: 88 }).toFile(path.join(OUT, name + '.jpg'));
      console.log('image  ', name);
    }
  } catch (e) {
    console.error('failed', name, e.message);
  }
}
// app icons for "Add to Home Screen" / favicon
if (rawPath.icon) {
  fs.mkdirSync('public/icons', { recursive: true });
  for (const [name, size] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180], ['favicon', 64]]) {
    await sharp(rawPath.icon).resize(size, size, { fit: 'cover' }).png().toFile(`public/icons/${name}.png`);
  }
  console.log('icons  ', 'public/icons');
}

// record what exists so the game can load only available assets
const have = fs.readdirSync(OUT).filter((f) => /\.(png|jpg)$/.test(f));
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(have, null, 1));
console.log('manifest:', have.length, 'files');
