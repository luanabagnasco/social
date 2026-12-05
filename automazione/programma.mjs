// Programma su Buffer i post Instagram delle prossime settimane negli slot liberi.
//
// Regole (decise da Luana):
// - slot lunedì, mercoledì, venerdì alle 19:00 (config.json); il lunedì un carosello, gli altri giorni un'opera singola;
// - i caroselli seguono l'ordine della pagina Work; una serie nuova passa in cima alla coda;
// - le opere singole di una serie escono solo dopo il suo carosello (almeno `single_after_carousel_days` giorni dopo),
//   a rotazione fra le serie: prima la serie che da più tempo non esce;
// - finito tutto, si ricomincia il giro;
// - uno slot è occupato se in quel giorno c'è già un post programmato sul canale (anche fatto a mano);
// - mai più di `max_scheduled` post programmati sul canale (limite del piano gratuito di Buffer).
//
// Uso: SITE_DIR=<repo del sito> BUFFER_API_KEY=... [DRY_RUN=1] node automazione/programma.mjs
import { writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, config, loadSite, readJson, caption, canvasPath, carouselPath } from './comune.mjs';

const siteDir = process.env.SITE_DIR;
const apiKey = process.env.BUFFER_API_KEY;
const dryRun = ['1', 'true', 'yes'].includes(String(process.env.DRY_RUN ?? '').toLowerCase());
if (!siteDir) throw new Error('Manca SITE_DIR (cartella della repo del sito).');
if (!apiKey) throw new Error('Manca BUFFER_API_KEY.');

const statePath = join(ROOT, 'automazione', 'stato.json');
const state = await readJson(statePath, { round: 1, known: null, priority: [], carousels: {}, singles: {}, history: [] });
const DAY = 86400000;

// ---------- Buffer ----------
async function gql(query, variables) {
  const res = await fetch('https://api.buffer.com', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) throw new Error(`Buffer: HTTP ${res.status} ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
}

async function scheduledPosts() {
  const out = [];
  let after = null;
  do {
    const data = await gql(
      `query Scheduled($input: PostsInput!, $after: String) {
        posts(input: $input, first: 100, after: $after) {
          edges { node { id dueAt status } }
          pageInfo { hasNextPage endCursor }
        }
      }`,
      { input: { organizationId: config.organizationId, filter: { status: ['scheduled'], channelIds: [config.channelId] } }, after },
    );
    out.push(...data.posts.edges.map((e) => e.node));
    after = data.posts.pageInfo.hasNextPage ? data.posts.pageInfo.endCursor : null;
  } while (after);
  return out;
}

async function createPost(text, images, dueAt) {
  const data = await gql(
    `mutation CreatePost($input: CreatePostInput!) {
      createPost(input: $input) {
        __typename
        ... on PostActionSuccess { post { id dueAt } }
        ... on MutationError { message }
      }
    }`,
    {
      input: {
        channelId: config.channelId,
        text,
        schedulingType: 'automatic',
        mode: 'customScheduled',
        dueAt,
        assets: images.map((i) => ({ image: { url: i.url, metadata: { altText: i.alt } } })),
        metadata: { instagram: { type: 'post', shouldShareToFeed: true } },
      },
    },
  );
  const r = data.createPost;
  if (!r.post) throw new Error(`Buffer non ha creato il post (${r.__typename}): ${r.message ?? ''}`);
  return r.post;
}

// ---------- date nel fuso di Zurigo ----------
const tz = config.timezone;
const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const weekday = (dateStr) => new Date(`${dateStr}T12:00:00Z`).getUTCDay();
/** Istante UTC corrispondente a data e ora locali nel fuso `tz`. */
function zoned(dateStr, time) {
  const guess = new Date(`${dateStr}T${time}:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  );
  const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess.getTime() - (asLocal - guess.getTime()));
}

// ---------- contenuti ----------
const series = await loadSite(siteDir);
const byId = Object.fromEntries(series.map((s) => [s.id, s]));
const order = series.map((s) => s.id);

// Serie nuove: la prima volta si registrano tutte come note; dopo, ogni serie mai vista passa in cima alla coda dei caroselli.
if (!state.known) state.known = [...order];
for (const id of order) {
  if (!state.known.includes(id)) {
    state.known.push(id);
    state.priority.push(id);
  }
}
state.priority = state.priority.filter((id) => byId[id] && !state.carousels[id]);

const pendingCarousels = () => [...state.priority, ...order.filter((id) => !state.priority.includes(id))].filter((id) => !state.carousels[id]);
const pendingWorks = (id) => byId[id].works.filter((w) => !state.singles[id]?.[w.key]);
const lastSingle = (id) => Math.max(0, ...Object.values(state.singles[id] ?? {}).map((x) => Date.parse(x.due)));

function nextCarousel() {
  const id = pendingCarousels()[0];
  return id ? { type: 'carousel', id, works: byId[id].works } : null;
}

function nextSingle(due, previousId, strict = true) {
  const minGap = (strict ? config.single_after_carousel_days : 0) * DAY;
  const eligible = order.filter((id) => state.carousels[id] && due - Date.parse(state.carousels[id].due) >= Math.max(minGap, 1) && pendingWorks(id).length);
  // In modo normale la stessa serie non esce due volte di fila; se resta solo quella, meglio il prossimo carosello.
  const pool = strict ? eligible.filter((id) => id !== previousId) : eligible;
  if (!pool.length) return null;
  pool.sort((a, b) => lastSingle(a) - lastSingle(b) || order.indexOf(a) - order.indexOf(b));
  const id = pool[0];
  return { type: 'single', id, works: [pendingWorks(id)[0]] };
}

function choose(kind, due, previousId) {
  const all = () => !pendingCarousels().length && order.every((id) => !pendingWorks(id).length);
  if (series.length && all()) {
    // Giro completo: si ricomincia.
    state.round += 1;
    state.carousels = {};
    state.singles = {};
    state.priority = [];
    console.log(`Giro completato: comincia il giro ${state.round}.`);
  }
  if (kind === 'carousel') return nextCarousel() ?? nextSingle(due, previousId) ?? nextSingle(due, previousId, false);
  return nextSingle(due, previousId) ?? nextCarousel() ?? nextSingle(due, previousId, false);
}

// ---------- slot liberi ----------
const existing = await scheduledPosts();
const busyDays = new Set(existing.filter((p) => p.dueAt).map((p) => ymd(new Date(p.dueAt))));
let budget = config.max_scheduled - existing.length;
console.log(`Post già programmati sul canale: ${existing.length} (massimo ${config.max_scheduled}).`);

const now = process.env.NOW ? Date.parse(process.env.NOW) : Date.now();
const first = Math.max(now + 2 * 3600000, Date.parse(`${config.start_date}T00:00:00Z`));
const slots = [];
for (let t = first; t <= now + config.horizon_days * DAY; t += DAY) {
  const day = ymd(new Date(t));
  for (const s of config.slots.filter((x) => x.weekday === weekday(day))) {
    const due = zoned(day, s.time);
    if (due.getTime() > now + 3600000 && !slots.some((x) => x.day === day)) slots.push({ day, due, kind: s.kind });
  }
}

let previousId = state.history.at(-1)?.series ?? null;
let created = 0;
for (const slot of slots) {
  if (busyDays.has(slot.day)) {
    console.log(`${slot.day}: occupato (c'è già un post).`);
    continue;
  }
  if (budget <= 0) {
    console.log(`${slot.day}: limite di post programmati raggiunto, si riprende la prossima settimana.`);
    break;
  }
  const pick = choose(slot.kind, slot.due.getTime(), previousId);
  if (!pick) {
    console.log(`${slot.day}: niente da pubblicare.`);
    continue;
  }
  const s = byId[pick.id];
  const images = pick.works.map((w) => {
    const c = carouselPath(s.id, w.key);
    const rel = pick.type === 'carousel' && existsSync(join(ROOT, c)) ? c : canvasPath(s.id, w.key);
    if (!existsSync(join(ROOT, rel))) throw new Error(`Manca l'immagine ${rel}: eseguire prima prepara.mjs.`);
    return { url: `${config.raw_base}/${rel}`, alt: w.alt };
  });
  const text = caption(s, pick.type === 'single' ? pick.works[0] : undefined);
  const label = pick.type === 'carousel' ? `carosello ${s.title} (${images.length} immagini)` : `${s.title} — ${pick.works[0].title}`;
  console.log(`${slot.day} 19:00: ${label}`);
  if (dryRun) {
    console.log(`   ${text.split('\n')[0]}`);
  } else {
    const post = await createPost(text, images, slot.due.toISOString());
    const due = slot.due.toISOString();
    if (pick.type === 'carousel') state.carousels[s.id] = { due, post: post.id };
    else (state.singles[s.id] ??= {})[pick.works[0].key] = { due, post: post.id };
    state.history.push({ due, type: pick.type, series: s.id, works: pick.works.map((w) => w.key), post: post.id, round: state.round });
    created++;
  }
  if (dryRun) {
    // Nella prova si aggiorna lo stato solo in memoria, per mostrare la sequenza completa.
    const due = slot.due.toISOString();
    if (pick.type === 'carousel') state.carousels[s.id] = { due };
    else (state.singles[s.id] ??= {})[pick.works[0].key] = { due };
  }
  previousId = s.id;
  busyDays.add(slot.day);
  budget--;
}

if (dryRun) {
  console.log('Prova: nessun post creato, stato non salvato.');
} else {
  await writeFile(statePath, JSON.stringify(state, null, 2) + '\n');
  console.log(`Post creati: ${created}.`);
}
