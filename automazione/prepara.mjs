// Genera le tele 4:5 (opera intera, centrata, con margine nel colore di fondo del sito)
// per tutte le opere con social sì delle serie pubblicate. Rigenera solo se l'immagine del sito è cambiata.
//
// Uso: SITE_DIR=<repo del sito> node automazione/prepara.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT, config, loadSite, readJson, canvasPath } from './comune.mjs';

const siteDir = process.env.SITE_DIR;
if (!siteDir) throw new Error('Manca SITE_DIR (cartella della repo del sito).');

const { width: W, height: H, margin, background, quality } = config.canvas;
const manifestPath = join(ROOT, 'automazione', 'tele.json');
const manifest = await readJson(manifestPath, {});
const series = await loadSite(siteDir);
let made = 0;

for (const s of series) {
  for (const w of s.works) {
    const src = await readFile(w.image);
    const hash = createHash('sha256').update(src).update(JSON.stringify(config.canvas)).digest('hex');
    const rel = canvasPath(s.id, w.key);
    if (manifest[rel] === hash) continue;
    const m = Math.round(W * margin);
    const art = await sharp(src).rotate().resize(W - 2 * m, H - 2 * m, { fit: 'inside' }).toBuffer({ resolveWithObject: true });
    const out = join(ROOT, rel);
    await mkdir(dirname(out), { recursive: true });
    await sharp({ create: { width: W, height: H, channels: 3, background } })
      .composite([{ input: art.data, left: Math.round((W - art.info.width) / 2), top: Math.round((H - art.info.height) / 2) }])
      .jpeg({ quality, mozjpeg: true })
      .toFile(out);
    manifest[rel] = hash;
    made++;
  }
}
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`Serie per i social: ${series.length}. Tele nuove o aggiornate: ${made}.`);
