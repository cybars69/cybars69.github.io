// Writes AVIF and WebP variants of the site's raster images to public/images/opt/, plus a manifest
// (src/data/images.json) that <Picture> reads for widths and intrinsic sizes. Originals are left in place,
// so every existing image URL keeps working.
//   npm run images
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const pub = path.join(root, 'public');
const outDir = path.join(pub, 'images/opt');
fs.mkdirSync(outDir, { recursive: true });

const jobs = [
  { src: '/images/arse.jpg', widths: [240, 480] },
  ...fs
    .readdirSync(path.join(pub, 'images/projects'))
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .map((f) => ({ src: `/images/projects/${f}`, widths: [480, 960] })),
];

const manifest = {};
for (const { src, widths } of jobs) {
  const file = path.join(pub, src);
  const meta = await sharp(file).metadata();
  const base = path.basename(src).replace(/\.[^.]+$/, '');
  const ws = [...new Set(widths.map((w) => Math.min(w, meta.width)))];
  for (const w of ws) {
    const img = sharp(file).resize({ width: w, withoutEnlargement: true });
    await img.clone().avif({ quality: 55, effort: 6 }).toFile(path.join(outDir, `${base}-${w}.avif`));
    await img.clone().webp({ quality: 74 }).toFile(path.join(outDir, `${base}-${w}.webp`));
  }
  manifest[src] = { width: meta.width, height: meta.height, base: `/images/opt/${base}`, widths: ws };
}

fs.writeFileSync(path.join(root, 'src/data/images.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`optimized ${jobs.length} images`);
