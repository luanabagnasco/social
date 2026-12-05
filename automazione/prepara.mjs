// Prepara le immagini dei post: l'opera intera appesa a una parete chiara, con un'ombra marcata.
// Nessuna stanza e nessuna foto: la parete è disegnata (sfumatura dall'alto, bordi appena più scuri).
// Tutte le immagini sono 4:5 (1080 × 1350), quindi valgono sia per i post singoli sia per i caroselli.
// L'opera occupa l'80% dell'altezza (verticali) o il 92% della larghezza (orizzontali).
// Rigenera solo ciò che è cambiato.
//
// Uso: SITE_DIR=<repo del sito> node automazione/prepara.mjs
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT, config, loadSite, readJson, canvasPath } from './comune.mjs';

const siteDir = process.env.SITE_DIR;
if (!siteDir) throw new Error('Manca SITE_DIR (cartella della repo del sito).');

const C = config.canvas;
const { width: W, height: H } = C;
const manifestPath = join(ROOT, 'automazione', 'tele.json');
const manifest = await readJson(manifestPath, {});
const series = await loadSite(siteDir);
let made = 0;

// Parete: sfumatura verticale e bordi leggermente più scuri.
const wall = await sharp(
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.wall_top}"/><stop offset="1" stop-color="${C.wall_bottom}"/></linearGradient>
      <radialGradient id="v" cx="0.5" cy="0.5" r="1.0"><stop offset="0.6" stop-color="${C.wall_edge}" stop-opacity="0"/><stop offset="1" stop-color="${C.wall_edge}" stop-opacity="0.35"/></radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/><rect width="${W}" height="${H}" fill="url(#v)"/>
  </svg>`),
).png().toBuffer();

function shadowSvg(x, y, w, h) {
  const s = C.shadow;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${s.blur / 2}"/></filter>
    <rect x="${x + s.dx}" y="${y + s.dy}" width="${w}" height="${h}" fill="${s.color}" fill-opacity="${s.opacity}" filter="url(#b)"/>
  </svg>`);
}

for (const s of series) {
  for (const w of s.works) {
    const src = await readFile(w.image);
    const rel = canvasPath(s.id, w.key);
    const hash = createHash('sha256').update(src).update(JSON.stringify(C)).digest('hex');
    if (manifest[rel] === hash && existsSync(join(ROOT, rel))) continue;
    const meta = await sharp(src).rotate().metadata();
    const [iw, ih] = (meta.orientation ?? 1) >= 5 ? [meta.height, meta.width] : [meta.width, meta.height];
    const fill = iw > ih ? C.fill_landscape : C.fill_portrait;
    const k = Math.min((W * fill) / iw, (H * C.fill_portrait) / ih);
    const aw = Math.round(iw * k), ah = Math.round(ih * k);
    const x = Math.round((W - aw) / 2), y = Math.round((H - ah) / 2) - 20;
    const art = await sharp(src).rotate().resize(aw, ah).toBuffer();
    const out = join(ROOT, rel);
    await mkdir(dirname(out), { recursive: true });
    await sharp(wall)
      .composite([{ input: shadowSvg(x, y, aw, ah), left: 0, top: 0 }, { input: art, left: x, top: y }])
      .flatten({ background: C.wall_bottom })
      .jpeg({ quality: C.quality, mozjpeg: true })
      .toFile(out);
    manifest[rel] = hash;
    made++;
  }
}
// Le tele separate per i caroselli non servono più: ora tutte le immagini sono 4:5.
for (const s of series) {
  const dir = join(ROOT, 'tele', s.id, 'carosello');
  if (existsSync(dir)) await rm(dir, { recursive: true, force: true });
}
for (const k of Object.keys(manifest)) if (k.includes('/carosello/')) delete manifest[k];
await writeFile(manifestPath, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 2) + '\n');
console.log(`Serie per i social: ${series.length}. Immagini nuove o aggiornate: ${made}.`);
