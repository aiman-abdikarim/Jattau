// Persistent state in localStorage.
import { tokenize, norm } from './text.js';
import { toast } from './ui.js';
import { t as tr } from './i18n.js';
import { getCatalogText } from './literature.js';

const KEY = 'jattau.data.v1';
const blank = () => ({ texts: [], sessions: [], wordStats: {}, seeded: false });

let data = load();

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.texts)) return Object.assign(blank(), d);
  } catch {}
  return blank();
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    toast(tr('Не хватает места в хранилище браузера. Удалите лишние картинки или тексты.'));
    return false;
  }
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const getTexts = () => [...data.texts].sort((a, b) => b.updatedAt - a.updatedAt);

/** User copy wins. Otherwise a built-in catalog text, returned as a fresh object. */
export const getText = (id) => data.texts.find((t) => t.id === id) || getCatalogText(id);

export function saveText(t) {
  t.updatedAt = Date.now();
  t.marks ||= {};
  const i = data.texts.findIndex((x) => x.id === t.id);
  if (i < 0) data.texts.push(t);
  else data.texts[i] = t;
  save();
  return t;
}

export function deleteText(id) {
  data.texts = data.texts.filter((t) => t.id !== id);
  data.sessions = data.sessions.filter((s) => s.textId !== id);
  delete data.wordStats[id];
  save();
}

export function restoreText(snapshot) {
  data.texts.push(snapshot.text);
  data.sessions.push(...snapshot.sessions);
  if (snapshot.wordStats) data.wordStats[snapshot.text.id] = snapshot.wordStats;
  save();
}

export function snapshotText(id) {
  return {
    text: JSON.parse(JSON.stringify(getText(id))),
    sessions: data.sessions.filter((s) => s.textId === id),
    wordStats: data.wordStats[id],
  };
}

export function addSession(s) {
  data.sessions.push(s);
  save();
}

export const getSessions = (textId) => (textId ? data.sessions.filter((s) => s.textId === textId) : data.sessions);

export function recordWord(textId, idx, ok) {
  const m = (data.wordStats[textId] ||= {});
  const r = (m[idx] ||= { r: 0, w: 0 });
  ok ? r.r++ : r.w++;
}

export const getWordStats = (textId) => (textId ? data.wordStats[textId] || {} : data.wordStats);

export function resetTextProgress(textId) {
  data.sessions = data.sessions.filter((s) => s.textId !== textId);
  delete data.wordStats[textId];
  save();
}

export function resetWordStats(textId) {
  delete data.wordStats[textId];
  save();
}

export function resetAllStats() {
  data.sessions = [];
  data.wordStats = {};
  save();
}

export function exportData() {
  return JSON.stringify({ app: 'jattau', version: 1, exportedAt: new Date().toISOString(), texts: data.texts }, null, 2);
}

export function importData(json) {
  const d = JSON.parse(json);
  const texts = Array.isArray(d) ? d : d.texts;
  if (!Array.isArray(texts)) throw new Error('bad file');
  let n = 0;
  for (const t of texts) {
    if (!t || typeof t.content !== 'string') continue;
    const exists = data.texts.some((x) => x.id === t.id);
    data.texts.push({
      id: exists || !t.id ? uid() : String(t.id),
      title: String(t.title || tr('Без названия')).slice(0, 80),
      content: t.content,
      marks: t.marks && typeof t.marks === 'object' ? t.marks : {},
      createdAt: t.createdAt || Date.now(),
      updatedAt: Date.now(),
    });
    n++;
  }
  save();
  return n;
}

// ---------- demo content ----------
const DEMO = `У лукоморья дуб зелёный;
Златая цепь на дубе том:
И днём и ночью кот учёный
Всё ходит по цепи кругом;
Идёт направо — песнь заводит,
Налево — сказку говорит.
Там чудеса: там леший бродит,
Русалка на ветвях сидит.`;

const DEMO_MARKS = {
  'лукоморья': { type: 'emoji', value: '🌊' },
  'дуб': { type: 'emoji', value: '🌳' },
  'цепь': { type: 'emoji', value: '⛓️' },
  'днем': { type: 'emoji', value: '☀️' },
  'ночью': { type: 'emoji', value: '🌙' },
  'кот': { type: 'emoji', value: '🐈' },
  'направо': { type: 'emoji', value: '👉' },
  'песнь': { type: 'emoji', value: '🎵' },
  'налево': { type: 'emoji', value: '👈' },
  'сказку': { type: 'emoji', value: '📖' },
  'чудеса': { type: 'emoji', value: '✨' },
  'леший': { type: 'emoji', value: '🧌' },
  'русалка': { type: 'emoji', value: '🧜‍♀️' },
  'ветвях': { type: 'emoji', value: '🌿' },
};

export function ensureSeed() {
  if (data.seeded) return;
  data.seeded = true;
  if (!data.texts.length) {
    const marks = {};
    const used = new Set();
    for (const t of tokenize(DEMO)) {
      const n = norm(t.v);
      if (t.t === 'word' && DEMO_MARKS[n] && !used.has(n)) { marks[t.i] = DEMO_MARKS[n]; used.add(n); }
    }
    data.texts.push({
      id: uid(),
      title: 'А. С. Пушкин — «У лукоморья»',
      content: DEMO,
      marks,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  }
  save();
}
