// Header search: authors by name and known titles, texts by title and full body.
import { AUTHORS } from './literature.js';
import { getTexts } from './store.js';
import { norm } from './text.js';
import { esc, icons } from './ui.js';
import { t as tr } from './i18n.js';

const MIN_QUERY = 2;
const NARROW_SEARCH = '(max-width: 760px)';
const AUTHOR_LIMIT = 6;
const TEXT_LIMIT = 8;

const has = (value, query) => norm(value).includes(query);

function highlight(value, query) {
  const raw = String(value ?? '');
  const at = norm(raw).indexOf(query);
  if (at < 0) return esc(raw);
  return `${esc(raw.slice(0, at))}<mark>${esc(raw.slice(at, at + query.length))}</mark>${esc(raw.slice(at + query.length))}`;
}

function snippet(content, query) {
  const raw = String(content ?? '').replace(/\s+/g, ' ').trim();
  const at = norm(raw).indexOf(query);
  if (at < 0) return '';
  const start = Math.max(0, at - 28);
  const end = Math.min(raw.length, at + query.length + 42);
  const piece = `${start > 0 ? '…' : ''}${raw.slice(start, end)}${end < raw.length ? '…' : ''}`;
  return highlight(piece, query);
}

function findAuthors(query) {
  const found = [];
  for (const author of AUTHORS) {
    const title = author.titles.find((item) => has(item, query));
    const nameHit = has(author.name, query);
    if (!nameHit && !title) continue;
    found.push({
      href: `#/reader/a/${author.id}`,
      name: author.name,
      nameHtml: highlight(author.name, query),
      meta: title && !nameHit ? `${author.years} · ${title}` : author.years,
      rank: nameHit ? (norm(author.name).startsWith(query) ? 0 : 1) : 2,
    });
  }
  found.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'kk'));
  return found.slice(0, AUTHOR_LIMIT);
}

function findTexts(query) {
  const saved = getTexts();
  const savedById = new Map(saved.map((text) => [text.id, text]));
  const catalogIds = new Set();
  const found = [];

  for (const author of AUTHORS) {
    for (const poem of author.poems) {
      catalogIds.add(poem.id);
      const body = savedById.get(poem.id)?.content ?? poem.content;
      const titleHit = has(poem.title, query);
      const bodyHit = has(body, query);
      if (!titleHit && !bodyHit) continue;
      found.push({
        href: `#/reader/${poem.id}`,
        title: poem.title,
        titleHtml: highlight(poem.title, query),
        meta: author.name,
        snippet: bodyHit ? snippet(body, query) : '',
        rank: titleHit ? 0 : 1,
      });
    }
  }

  for (const text of saved) {
    if (catalogIds.has(text.id)) continue;
    const titleHit = has(text.title, query);
    const bodyHit = has(text.content, query);
    if (!titleHit && !bodyHit) continue;
    found.push({
      href: `#/reader/${text.id}`,
      title: text.title,
      titleHtml: highlight(text.title, query),
      meta: tr('Мои тексты'),
      snippet: bodyHit ? snippet(text.content, query) : '',
      rank: titleHit ? 0 : 1,
    });
  }

  found.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'kk'));
  return found.slice(0, TEXT_LIMIT);
}

let form;
let input;
let panel;
let active = -1;

function hits() {
  return [...panel.querySelectorAll('.header-hit')];
}

function paintActive() {
  const rows = hits();
  rows.forEach((row, index) => row.classList.toggle('active', index === active));
  rows[active]?.scrollIntoView({ block: 'nearest' });
  input.setAttribute('aria-activedescendant', rows[active]?.id || '');
}

function narrowSearch() {
  return window.matchMedia(NARROW_SEARCH).matches;
}

function expandSearch() {
  if (!narrowSearch() || !form) return;
  form.classList.add('is-open');
}

export function collapseSearch() {
  form?.classList.remove('is-open');
}

function openHit(row) {
  if (!row) return;
  const href = row.getAttribute('href');
  closeSearch();
  collapseSearch();
  input.blur();
  if (location.hash !== href) location.hash = href;
}

function render() {
  const query = norm(input.value);
  if (query.length < MIN_QUERY) {
    closeSearch();
    return;
  }
  const authors = findAuthors(query);
  const texts = findTexts(query);
  if (!authors.length && !texts.length) {
    panel.innerHTML = `<p class="header-empty">${esc(tr('Ничего не найдено'))}</p>`;
  } else {
    const authorRows = authors.map((item, index) => `
      <a class="header-hit" id="hit-a-${index}" role="option" href="${esc(item.href)}">
        <b>${item.nameHtml}</b>
        <small>${highlight(item.meta, query)}</small>
      </a>`).join('');
    const textRows = texts.map((item, index) => `
      <a class="header-hit" id="hit-t-${index}" role="option" href="${esc(item.href)}">
        <b>${item.titleHtml}</b>
        <small>${esc(item.meta)}${item.snippet ? ` · ${item.snippet}` : ''}</small>
      </a>`).join('');
    panel.innerHTML = `
      ${authors.length ? `<h4>${esc(tr('Авторы'))}</h4>${authorRows}` : ''}
      ${texts.length ? `<h4>${esc(tr('В тексте'))}</h4>${textRows}` : ''}`;
  }
  panel.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  active = hits().length ? 0 : -1;
  paintActive();
}

export function closeSearch() {
  if (!panel) return;
  panel.hidden = true;
  panel.innerHTML = '';
  input?.setAttribute('aria-expanded', 'false');
  input?.removeAttribute('aria-activedescendant');
  active = -1;
}

export function initSearch() {
  form = document.getElementById('header-search');
  input = document.getElementById('header-query');
  panel = document.getElementById('header-results');
  if (!form || !input || !panel) return;
  form.querySelector('.header-search-icon').innerHTML = icons.search;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    openHit(hits()[active] || hits()[0]);
  });
  input.addEventListener('input', render);
  input.addEventListener('focus', () => {
    expandSearch();
    render();
  });
  input.addEventListener('keydown', (event) => {
    const rows = hits();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!rows.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      active = (active + step + rows.length) % rows.length;
      paintActive();
    } else if (event.key === 'Escape') {
      closeSearch();
      collapseSearch();
      input.blur();
    }
  });
  panel.addEventListener('mousemove', (event) => {
    const row = event.target.closest('.header-hit');
    const index = hits().indexOf(row);
    if (index >= 0 && index !== active) {
      active = index;
      paintActive();
    }
  });
  panel.addEventListener('click', (event) => {
    const row = event.target.closest('.header-hit');
    if (!row) return;
    event.preventDefault();
    openHit(row);
  });
  document.addEventListener('pointerdown', (event) => {
    if (form.contains(event.target)) return;
    closeSearch();
    collapseSearch();
  });
}
