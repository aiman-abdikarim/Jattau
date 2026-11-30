// Free image search (Openverse + Wikimedia Commons) and local upload helpers.
// Non-English words are first translated (Wikidata labels, then MyMemory) so the
// English-indexed sources find relevant pictures — important for Kazakh.
import { kkStems } from './emoji.js';
import { norm } from './text.js';

async function fetchJSON(url, ms = 9000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function openverse(q) {
  const j = await fetchJSON(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20&mature=false`);
  return (j.results || []).map((x) => ({ url: x.thumbnail || x.url, title: x.title || '' })).filter((x) => x.url);
}

async function wikimedia(q) {
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=20&gsrsearch=${encodeURIComponent(q + ' filetype:bitmap')}&prop=imageinfo&iiprop=url&iiurlwidth=320`;
  const j = await fetchJSON(u);
  const pages = Object.values(j.query?.pages || {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return pages
    .map((p) => ({ url: p.imageinfo?.[0]?.thumburl, title: (p.title || '').replace(/^File:/, '') }))
    .filter((x) => x.url && !/\.(svg|tif|tiff|pdf)/i.test(x.title));
}

// ---------- translation to English ----------
const TR_KEY = 'jattau.tr.v1';
let trCache = {};
try { trCache = JSON.parse(localStorage.getItem(TR_KEY) || '{}'); } catch {}
const saveTr = () => { try { localStorage.setItem(TR_KEY, JSON.stringify(trCache)); } catch {} };

const NOT_A_THING = /village|settlement|district|rural|family name|given name|surname|disambiguation|wikimedia|album|film|song|genus/i;

// Exact-label Wikidata hit for a term → { id, en } (en = English label)
async function wikidataFind(term, lang) {
  const u = `https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&type=item&limit=7&language=${lang}&uselang=en&search=${encodeURIComponent(term)}`;
  const j = await fetchJSON(u, 7000);
  const hit = (j.search || []).find((x) =>
    norm(x.match?.text || '') === norm(term) && x.label && /^[a-z][a-z0-9\s'’-]*$/.test(x.label) /* lowercase = common noun, not a name */ && x.label.split(' ').length <= 3 && !NOT_A_THING.test(x.description || ''));
  return hit ? { id: hit.id, en: hit.label, term } : null;
}

async function wikidataImage(id) {
  const j = await fetchJSON(`https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&origin=*&property=P18&entity=${id}`, 7000);
  const file = j.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
  return file ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=320` : null;
}

const EN_FILLER = /^(?:(?:my|your|our|his|her|their|its|the|a|an|in|at|on|to|from|of|with|by|for|into)\s+)+/i;
async function myMemory(word, lang) {
  const j = await fetchJSON(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=${lang}|en`, 7000);
  let r = String(j.responseData?.translatedText || '').toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
  r = r.replace(EN_FILLER, '').trim();
  if (!r || r === norm(word) || /[а-яәғқңөұүһі]/i.test(r) || r.split(' ').length > 4) return null;
  if (looksTransliterated(r, word)) return null; // "кітабымды" → "kitabs" is not a translation
  return r;
}

const LAT = { а: 'a', ә: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', қ: 'k', л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'u', ү: 'u', ф: 'f', х: 'h', һ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', і: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya' };
function looksTransliterated(en, word) {
  const lat = [...norm(word)].map((c) => LAT[c] ?? c).join('').replace(/[^a-z]/g, '');
  const e = en.replace(/[^a-z]/g, '');
  const pre = Math.min(4, lat.length, e.length);
  return pre >= 3 && lat.slice(0, pre) === e.slice(0, pre);
}

// word → { en, image } (cached). lang: 'kk' | 'ru'
export async function toEnglish(word, lang) {
  const key = `${lang}:${norm(word)}`;
  if (trCache[key]) return trCache[key];
  const w = norm(word);
  const stems = lang === 'kk'
    ? kkStems(w).filter((x) => x !== w && x.length >= 3).sort((a, b) => b.length - a.length).slice(0, 6)
    : [];
  const exact = wikidataFind(w, lang).catch(() => null);
  const mm = myMemory(word, lang).catch(() => null);
  const stemHits = Promise.allSettled(stems.map((x) => wikidataFind(x, lang)));
  const withImage = async (hit) => ({ en: hit.en.toLowerCase(), image: await wikidataImage(hit.id).catch(() => null) });
  let res = null;
  const ex = await exact;
  if (ex) res = await withImage(ex); // the word itself is a Wikidata item: best case
  else {
    const en = await mm; // translation handles inflected forms: тауларда → mountains
    if (en) res = { en, image: null };
    else {
      const hit = (await stemHits).map((r) => (r.status === 'fulfilled' ? r.value : null)).find(Boolean);
      if (hit) res = await withImage(hit); // кітабымды → кітап → book
    }
  }
  if (res) { trCache[key] = res; saveTr(); }
  return res || { en: null, image: null };
}

// Search both sources with an English query (translating when needed) and interleave.
export async function searchImages(query, english, lang = 'ru') {
  let en = english;
  let first = [];
  if (!en && lang !== 'en' && !/^[a-z\s'-]+$/i.test(query)) { // dictionary English wins (ай → moon, not month)
    try {
      const r = await toEnglish(query, lang);
      if (r.image) first.push({ url: r.image, title: r.en || query });
      en = r.en;
    } catch {}
  }
  const tasks = [openverse(en || query), wikimedia(en || query)];
  if (en && norm(en) !== norm(query)) tasks.push(wikimedia(query));
  const settled = await Promise.allSettled(tasks);
  if (settled.every((x) => x.status === 'rejected') && !first.length) throw new Error('offline');
  const lists = [first, ...settled.map((x) => (x.status === 'fulfilled' ? x.value : []))];
  const out = [];
  const seen = new Set();
  const max = Math.max(...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) {
    for (const l of lists) { const x = l[i]; if (x && !seen.has(x.url)) { seen.add(x.url); out.push(x); } }
  }
  return out;
}

export function fileToDataURL(file, max = 360) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s));
      c.height = Math.max(1, Math.round(img.height * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/webp', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

export function isImageURL(s) {
  return /^https?:\/\/\S+$/i.test(s.trim()) || /^data:image\//.test(s.trim());
}
