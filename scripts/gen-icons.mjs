/*
 * Rasterize public/icon.svg into the PNG sizes browsers want for installability
 * (Android 192/512 + iOS apple-touch 180). Dev-only: run `npm run icons` after
 * editing the SVG. The generated PNGs are committed so the build has no runtime
 * image dependency.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = await readFile(join(root, 'public/icon.svg'));

const targets = [
  { size: 192, file: 'icon-192.png' },
  { size: 512, file: 'icon-512.png' },
  { size: 180, file: 'apple-touch-icon.png' },
];

// Flatten onto the board green so there are no transparent corners — this makes
// the PNGs safe to use as maskable (adaptive) icons on Android.
const BG = '#0b2417';

for (const { size, file } of targets) {
  const out = join(root, 'public', file);
  await sharp(svg, { density: 384 }).resize(size, size).flatten({ background: BG }).png().toFile(out);
  console.log(`wrote public/${file} (${size}x${size})`);
}
