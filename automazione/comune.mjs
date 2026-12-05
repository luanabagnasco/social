// Funzioni comuni: lettura delle serie pubblicate sul sito, ordine della pagina Work, didascalie.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = new URL('..', import.meta.url).pathname;
export const config = JSON.parse(await readFile(join(ROOT, 'automazione', 'config.json'), 'utf8'));

export async function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(await readFile(path, 'utf8'));
}

/**
 * Legge le serie pubblicate dalla repo del sito (cartella SITE_DIR) nell'ordine della pagina Work:
 * blocchi dei cicli e blocco delle serie autonome ordinati per `order`, serie per `order` dentro ogni blocco.
 * Tiene solo le serie con i social attivi e almeno un'opera con social sì.
 */
export async function loadSite(siteDir) {
  const content = join(siteDir, 'src', 'content');
  const cycles = {};
  for (const f of await readdir(join(content, 'cycles'))) {
    if (f.endsWith('.json')) cycles[f.replace(/\.json$/, '')] = JSON.parse(await readFile(join(content, 'cycles', f), 'utf8'));
  }
  const settings = await readJson(join(content, 'settings', 'work.json'), {});
  const standaloneOrder = settings.standalone_order ?? 1000;

  const series = [];
  for (const id of await readdir(join(content, 'series'))) {
    const p = join(content, 'series', id, 'series.json');
    if (!existsSync(p)) continue;
    const s = JSON.parse(await readFile(p, 'utf8'));
    const cycle = cycles[s.cycle] ? s.cycle : '';
    series.push({
      id,
      dir: join(content, 'series', id),
      title: s.title,
      cycle,
      cycleTitle: cycle ? cycles[cycle].title : '',
      blockOrder: cycle ? cycles[cycle].order ?? 99 : standaloneOrder,
      standalone: !cycle,
      order: s.order ?? 999,
      years: s.year_end && s.year_end !== s.year_start ? `${s.year_start}–${s.year_end}` : `${s.year_start}`,
      social: s.social ?? { enabled: true, text: '', hashtags: '' },
      creditNote: s.credit_note ?? '',
      medium: s.medium ?? '',
      formats: s.formats ?? [],
      edition: s.edition ?? '',
      works: (s.works ?? [])
        .filter((w) => w.social !== false)
        .map((w) => ({
          key: w.key,
          title: w.title,
          alt: w.alt ?? '',
          image: join(content, 'series', id, w.image.replace(/^\.\//, '')),
          credit: w.credit ?? '',
          medium: w.medium ?? '',
          formats: w.formats ?? [],
        })),
    });
  }
  series.sort(
    (a, b) => a.blockOrder - b.blockOrder || (a.standalone === b.standalone ? 0 : a.standalone ? 1 : -1) || a.order - b.order,
  );
  return series.filter((s) => s.social.enabled !== false && s.social.text && s.works.length > 0);
}

const num = (x) => String(Number(Number(x).toFixed(2)));
/** Misure come sul sito: convenzione delle gallerie, altezza × larghezza. */
export const formats = (f) => f.map((x) => `${num(x.height)} × ${num(x.width)} ${x.unit}`).join(', ');
/** Edizione come sul sito: «Edition of 5 + 1 AP»; una dicitura libera resta com'è. */
export const edition = (e) => (/^\d+(\s*\+\s*\d+\s*AP)?$/i.test(e.trim()) ? `Edition of ${e.trim()}` : e.trim());

/** Didascalia: riga del titolo, testo social della serie (senza i segni del corsivo), riga dei dati.
 *  - carosello: «Serie · Ciclo · Anno» e i dati della serie;
 *  - opera singola (`work`): «Opera · Serie · Ciclo · Anno» e i dati dell'opera.
 *  I crediti delle immagini di origine restano sul sito, non nelle didascalie (scelta di Luana). */
export function caption(s, work) {
  const head = [work?.title, s.title, s.cycleTitle, s.years].filter(Boolean).join(' · ');
  const text = s.social.text.replace(/\*([^*]+)\*/g, '$1').trim();
  const medium = work?.medium || s.medium;
  const fmts = work?.formats?.length ? work.formats : s.formats;
  const data = [medium, fmts.length ? formats(fmts) : '', s.edition ? edition(s.edition) : ''].filter(Boolean).join(' · ');
  const parts = [head, text];
  if (data) parts.push(data);
  if (s.social.hashtags) parts.push(s.social.hashtags.trim());
  return parts.join('\n\n');
}

/** Tela del post singolo (proporzione dell'opera) e tela per il carosello (proporzione comune della serie).
 *  La tela del carosello esiste solo quando è diversa da quella singola. */
export const canvasPath = (seriesId, key) => join('tele', seriesId, `${key}.jpg`);
export const carouselPath = (seriesId, key) => join('tele', seriesId, 'carosello', `${key}.jpg`);
