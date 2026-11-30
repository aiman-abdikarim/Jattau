// Reader levels and bonus games metadata + progress helpers.
import { getSessions } from './store.js';
import { t as tr } from './i18n.js';

export const MODES = {
  l1: { level: 1, name: 'Весь текст', icon: '📄', desc: 'Прочитайте текст целиком. Всё на экране.', scored: false },
  l2: { level: 2, name: 'Эмодзи и картинки', icon: '🖼️', desc: 'Отмеченные слова заменены подсказками. Нажмите, чтобы увидеть слово.', scored: true },
  l3: { level: 3, name: 'Часть слов скрыта', icon: '🫣', desc: 'Подсказки + около трети слов спрятаны.', scored: true },
  l4: { level: 4, name: 'Почти всё скрыто', icon: '🫥', desc: 'Большинство слов скрыты — рассказывайте по памяти.', scored: true },
  quiz: { name: 'Выбери слово', icon: '🎯', desc: 'Угадайте спрятанное слово из четырёх вариантов.', scored: true, bonus: true },
  type: { name: 'Напиши слово', icon: '⌨️', desc: 'Впишите слово по подсказке.', scored: true, bonus: true },
  build: { name: 'Собери фразу', icon: '🧩', desc: 'Расставьте слова в правильном порядке.', scored: true, bonus: true },
};

// translated on read
for (const m of Object.values(MODES)) {
  const { name, desc } = m;
  Object.defineProperty(m, 'name', { get: () => tr(name) });
  Object.defineProperty(m, 'desc', { get: () => tr(desc) });
}

export const LEVELS = ['l1', 'l2', 'l3', 'l4'];
export const GAMES = ['quiz', 'type', 'build'];
export const ORDER = [...LEVELS, ...GAMES];

export const accOf = (s) => (s.total ? s.correct / s.total : 1);

export function starsFor(acc) {
  if (acc >= 0.9) return 3;
  if (acc >= 0.7) return 2;
  if (acc >= 0.4) return 1;
  return 0;
}

export function starsHTML(n, total = 3) {
  let s = '';
  for (let i = 0; i < total; i++) s += `<span class="${i < n ? '' : 'off'}">⭐</span>`;
  return `<span class="stars">${s}</span>`;
}

export function bestByMode(textId) {
  const out = {};
  for (const s of getSessions(textId)) out[s.mode] = Math.max(out[s.mode] ?? 0, accOf(s));
  return out;
}

export function attemptsByMode(textId) {
  const out = {};
  for (const s of getSessions(textId)) out[s.mode] = (out[s.mode] || 0) + 1;
  return out;
}

// Mastery = average best accuracy over the four reader levels (level 1 counts as done once read).
export function mastery(textId) {
  const b = bestByMode(textId);
  return LEVELS.reduce((sum, m) => sum + (b[m] ?? 0), 0) / LEVELS.length;
}

// The level the learner should do next.
export function nextLevel(textId) {
  const b = bestByMode(textId);
  for (const m of LEVELS) {
    if (b[m] === undefined) return m;
    if (MODES[m].scored && starsFor(b[m]) < 2) return m;
  }
  return null;
}
