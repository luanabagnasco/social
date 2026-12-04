// Prepara le immagini dei post: l'opera intera, senza bordo.
// Instagram accetta proporzioni fra 4:5 e 1.91:1; il fondo del sito compare solo dove l'opera esce da questi limiti.
// - post singolo: la proporzione dell'opera (portata dentro i limiti);
// - carosello: tutte le slide devono avere la stessa forma: quella comune della serie, oppure 4:5 se le opere differiscono.
// Rigenera solo ciò che è cambiato.
//
// Uso: SITE_DIR=<repo del sito> node automazione/prepara.mjs
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT, config, loadSite, readJson, canvasPath, carouselPath } from './comune.mjs';

const siteDir = process.env.SITE_DIR;
if (!siteDir) throw new Error('Manca SITE_DIR (cartella della repo del sito).');

const { width: W, min_ratio: MIN, max_ratio: MAX, background, quality } = config.canvas;
const clamp = (r) => Math.min(MAX, Math.max(MIN, r));
const manifestPath = join(ROOT, 'automazione', 'tele.json');
const manifest = await readJson(manifestPath, {});
const series = await loadSite(siteDir);
let made = 0;

async function canvas(src, ratio, rel, hashBase) {
  const H = Math.round(W / ratio);
  const hash = createHash('sha256').update(hashBase).update(JSON.stringify({ W, H, background, quality })).digest('hex');
  if (manifest[rel] === hash && existsSync(join(ROOT, rel))) return;
  const art = await sharp(src).rotate().resize(W, H, { fit: 'inside' }).toBuffer({ resolveWithObject: true });
  const out = join(ROOT, rel);
  await mkdir(dirname(out), { recursive: true });
  await sharp({ create: { width: W, height: H, channels: 3, background } })
    .composite([{ input: art.data, left: Math.round((W - art.info.width) / 2), top: Math.round((H - art.info.height) / 2) }])
    .jpeg({ quality, mozjpeg: true })
    .toFile(out);
  manifest[rel] = hash;
  made++;
}

for (const s of series) {
  const items = [];
  for (const w of s.works) {
    const src = await readFile(w.image);
    const m = await sharp(src).metadata();
    const r = (m.orientation ?? 1) >= 5 ? m.height / m.width : m.width / m.height;
    items.push({ w, src, ratio: clamp(r), hash: createHash('sha256').update(src).digest('hex') });
  }
  const same = items.every((x) => Math.abs(x.ratio - items[0].ratio) < 0.01);
  const carouselRatio = same ? items[0].ratio : MIN;
  for (const x of items) {
    await canvas(x.src, x.ratio, canvasPath(s.id, x.w.key), x.hash);
    const crel = carouselPath(s.id, x.w.key);
    if (Math.abs(x.ratio - carouselRatio) < 0.01) {
      if (existsSync(join(ROOT, crel))) { await rm(join(ROOT, crel)); delete manifest[crel]; }
    } else {
      await canvas(x.src, carouselRatio, crel, x.hash);
    }
  }
}
await writeFile(manifestPath, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 2) + '\n');
console.log(`Serie per i social: ${series.length}. Immagini nuove o aggiornate: ${made}.`);
