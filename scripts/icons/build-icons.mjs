// Builds the favicon set from scripts/icons/favicon.svg:
//   public/favicon.svg (as is), public/favicon.ico (16/32/48 PNGs), public/apple-touch-icon.png (180, padded)
//   node scripts/icons/build-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '../..');
const svg = fs.readFileSync(path.join(import.meta.dirname, 'favicon.svg'));
fs.copyFileSync(path.join(import.meta.dirname, 'favicon.svg'), path.join(root, 'public/favicon.svg'));

// rasterised at 4x the target size, then scaled down
const VIEWBOX = 120;
const png = (size) => sharp(svg, { density: (72 * size * 4) / VIEWBOX }).resize(size, size).png().toBuffer();

// ICO container holding PNG images (supported by every current browser)
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(png));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((s, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(s, 0);
  e.writeUInt8(s, 1);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(images[i].length, 8);
  e.writeUInt32LE(offset, 12);
  offset += images[i].length;
  return e;
});
fs.writeFileSync(path.join(root, 'public/favicon.ico'), Buffer.concat([header, ...entries, ...images]));

// apple-touch-icon: the glyph on paper with breathing room (iOS adds its own corner mask)
const inner = await png(156);
await sharp({ create: { width: 180, height: 180, channels: 3, background: '#F6F3EA' } })
  .composite([{ input: inner, left: 12, top: 12 }])
  .png()
  .toFile(path.join(root, 'public/apple-touch-icon.png'));
console.log('icons written');
