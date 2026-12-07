// App shell: hash router, tab bar, theme switch.
import { ensureSeed } from './store.js';
import { icons, closeAllSheets } from './ui.js';
import { uiLang, setUiLang, translateDOM, t } from './i18n.js';
import { renderReaderList, renderSection, renderAuthor, renderLesson } from './reader.js';
import { renderEditorList, renderCompose, renderMark } from './editor.js';
import { renderPlay } from './games.js';
import { renderStats } from './stats.js';
import { initSearch, closeSearch, collapseSearch } from './search.js';
import { motionReady, enterView, leaveView, moveTabIndicator, themeTransition } from './motion.js';
import { initTour, autoStartTour } from './tour.js';

const MOTION_WAIT_MS = 1200;

const routes = [
  [/^#\/reader\/?$/, renderReaderList, 'reader'],
  [/^#\/reader\/s\/([\w-]+)$/, renderSection, 'reader'],
  [/^#\/reader\/a\/([\w-]+)$/, renderAuthor, 'reader'],
  [/^#\/reader\/([\w-]+)$/, renderLesson, 'reader'],
  [/^#\/play\/([\w-]+)\/(\w+)$/, renderPlay, 'play'],
  [/^#\/editor\/?$/, renderEditorList, 'editor'],
  [/^#\/editor\/new$/, (v) => renderCompose(v, null), 'editor'],
  [/^#\/editor\/photo$/, (v) => renderCompose(v, null, { photo: true }), 'editor'],
  [/^#\/editor\/([\w-]+)\/text$/, renderCompose, 'editor'],
  [/^#\/editor\/([\w-]+)$/, renderMark, 'editor'],
  [/^#\/stats\/?$/, renderStats, 'stats'],
];

let cleanup = null;
let lastTab = null;

function route() {
  const hash = location.hash || '#/reader';
  let match = null;
  for (const [re, fn, tab] of routes) {
    const m = hash.match(re);
    if (m) { match = { fn, tab, params: m.slice(1) }; break; }
  }
  if (!match) { location.replace('#/reader'); return; }

  try { cleanup?.(); } catch {}
  cleanup = null;
  leaveView();
  closeAllSheets();

  // fresh <main> so listeners from the previous view are dropped
  const old = document.getElementById('view');
  const view = old.cloneNode(false);
  old.replaceWith(view);
  view.classList.remove('view-enter');
  void view.offsetWidth;
  view.classList.add('view-enter');

  document.body.classList.toggle('playing', match.tab === 'play');
  closeSearch();
  collapseSearch();
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === match.tab));
  document.querySelector('.header-stats')?.classList.toggle('active', match.tab === 'stats');
  if (match.tab !== lastTab || match.tab === 'play') window.scrollTo(0, 0);
  else window.scrollTo(0, 0);
  lastTab = match.tab;

  const r = match.fn(view, ...match.params);
  if (typeof r === 'function') cleanup = r;
  enterView(view);
  moveTabIndicator();
  autoStartTour();
}

// ---------- theme ----------
const THEME_KEY = 'jattau.theme';
function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  else delete root.dataset.theme;
  try { localStorage.setItem(THEME_KEY, t); } catch {}
  document.querySelectorAll('[data-theme-set]').forEach((b) => b.classList.toggle('active', b.dataset.themeSet === t));
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.getElementById('theme-color').content = dark ? '#05060b' : '#eef1f8';
}

function applyLang(l) {
  setUiLang(l);
  translateDOM();
  document.title = t('Jattau — выучи текст');
  document.querySelectorAll('[data-lang-set]').forEach((b) => b.classList.toggle('active', b.dataset.langSet === uiLang()));
}

function initShell() {
  const ti = { book: icons.book, pencil: icons.pencil, chart: icons.chart };
  document.querySelectorAll('.tabbar [data-icon]').forEach((el) => (el.innerHTML = ti[el.dataset.icon]));
  const statsLink = document.querySelector('.header-stats');
  if (statsLink) statsLink.innerHTML = icons.chart;
  const thIcons = { light: icons.sun, auto: icons.auto };
  document.querySelectorAll('[data-theme-set]').forEach((b) => {
    b.innerHTML = thIcons[b.dataset.themeSet];
    b.onclick = () => themeTransition(b, () => applyTheme(b.dataset.themeSet));
  });
  document.querySelectorAll('[data-lang-set]').forEach((b) => {
    b.onclick = () => { if (b.dataset.langSet !== uiLang()) { applyLang(b.dataset.langSet); route(); } };
  });
  applyLang(uiLang());
  let t = 'auto';
  try { t = localStorage.getItem(THEME_KEY) || 'auto'; } catch {}
  if (t === 'dark') t = 'auto';
  applyTheme(t);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    let cur = 'auto';
    try { cur = localStorage.getItem(THEME_KEY) || 'auto'; } catch {}
    if (cur === 'auto') applyTheme('auto');
  });
}

ensureSeed();
initShell();
initSearch();
initTour();
window.addEventListener('hashchange', route);
await motionReady(MOTION_WAIT_MS);
route();
