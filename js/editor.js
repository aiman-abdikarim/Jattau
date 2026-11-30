// Editor mode: list texts, compose/edit text, mark words with emoji / images / blanks, auto-replace.
import { getTexts, getText, saveText, deleteText, snapshotText, restoreText, uid, exportData, importData, resetWordStats } from './store.js';
import { tokenize, textHTML, hintHTML, previewHTML, remapMarks, norm, isStopWord, wordTokens, textLang } from './text.js';
import { esc, icons, toast, openSheet, confirmDialog, fmtDate, plural, shuffle } from './ui.js';
import { searchEmoji, matchWord, englishFor } from './emoji.js';
import { searchImages, fileToDataURL, isImageURL } from './media.js';
import { openPhotoSheet } from './ocr.js';
import { t as tr } from './i18n.js';

// ---------- list ----------
export function renderEditorList(view) {
  const texts = getTexts();
  view.innerHTML = `
  <section class="page">
    <div class="page-head">
      <div><h1>${tr('Редактор')}</h1><p class="sub">${tr('Добавьте текст и замените ключевые слова эмодзи, картинками или пропусками')}</p></div>
      <div class="head-actions">
        <a class="btn" href="#/editor/photo">${icons.camera}<span>${tr('С фото')}</span></a>
        <a class="btn btn-primary" href="#/editor/new">${icons.plus}<span>${tr('Новый текст')}</span></a>
      </div>
    </div>
    ${texts.length ? `<div class="grid">${texts.map(cardHTML).join('')}</div>` : `
      <div class="glass empty">
        <div class="big">✍️</div>
        <h2>${tr('Пока нет текстов')}</h2>
        <p class="sub">${tr('Вставьте стихотворение, речь или определение — или сфотографируйте страницу.')}</p>
        <div class="row-actions center">
          <a class="btn" href="#/editor/photo">${icons.camera} ${tr('С фото')}</a>
          <a class="btn btn-primary" href="#/editor/new">${icons.plus} ${tr('Добавить текст')}</a>
        </div>
      </div>`}
    <div class="row-actions">
      <button class="btn btn-ghost btn-sm" data-act="export">${icons.download} ${tr('Экспорт')}</button>
      <label class="btn btn-ghost btn-sm">${icons.upload} ${tr('Импорт')}<input type="file" accept="application/json,.json" hidden data-act="import"></label>
    </div>
  </section>`;

  view.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'delete') {
      const t = getText(b.dataset.id);
      const ok = await confirmDialog({ title: tr('Удалить текст?'), message: tr('«{title}» и его статистика будут удалены.', { title: t.title }), okText: tr('Удалить'), danger: true });
      if (!ok) return;
      const snap = snapshotText(t.id);
      deleteText(t.id);
      renderEditorList(freshView(view));
      toast(tr('Текст удалён'), { action: tr('Отменить'), onAction: () => { restoreText(snap); renderEditorList(freshView(view)); } });
    }
    if (b.dataset.act === 'export') {
      const blob = new Blob([exportData()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `jattau-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  });
  view.querySelector('[data-act="import"]').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const n = importData(await f.text());
      toast(tr('Импортировано: {n}', { n: plural(n, 'текст', 'текста', 'текстов') }));
      renderEditorList(freshView(view));
    } catch {
      toast(tr('Не удалось прочитать файл'));
    }
  });
}

// replace view node to drop old listeners
function freshView(view) {
  const v = view.cloneNode(false);
  view.replaceWith(v);
  return v;
}

function cardHTML(t) {
  const tokens = tokenize(t.content);
  const words = wordTokens(tokens).length;
  const marks = Object.keys(t.marks || {}).length;
  return `
  <article class="card glass">
    <h3>${esc(t.title)}</h3>
    <p class="preview">${previewHTML(t, 30)}</p>
    <div class="meta"><span>📝 ${plural(words, 'слово', 'слова', 'слов')}</span><span>✨ ${plural(marks, 'подсказка', 'подсказки', 'подсказок')}</span><span>🕐 ${fmtDate(t.updatedAt)}</span></div>
    <div class="card-actions">
      <a class="btn btn-sm btn-primary" href="#/editor/${t.id}">${icons.sparkles} ${tr('Разметить')}</a>
      <a class="btn btn-sm" href="#/editor/${t.id}/text">${icons.edit} ${tr('Текст')}</a>
      <a class="btn btn-sm" href="#/reader/${t.id}">${icons.play} ${tr('Учить')}</a>
      <button class="icon-btn danger" data-act="delete" data-id="${t.id}" aria-label="${tr('Удалить')}" title="${tr('Удалить')}">${icons.trash}</button>
    </div>
  </article>`;
}

// ---------- compose ----------
export function renderCompose(view, id, { photo = false } = {}) {
  const t = id ? getText(id) : null;
  if (id && !t) { location.hash = '#/editor'; return; }
  view.innerHTML = `
  <section class="page narrow">
    <a class="back" href="${t ? `#/editor/${t.id}` : '#/editor'}">${icons.back} ${tr('Назад')}</a>
    <h1>${t ? tr('Изменить текст') : tr('Новый текст')}</h1>
    <div class="glass panel form">
      <label class="field"><span>${tr('Название')}</span>
        <input id="title" maxlength="80" placeholder="${tr('Например: Стихотворение к понедельнику')}" value="${esc(t?.title || '')}">
      </label>
      <label class="field"><span>${tr('Текст для заучивания')}</span>
        <textarea id="content" rows="10" placeholder="${tr('Вставьте сюда текст…')}">${esc(t?.content || '')}</textarea>
      </label>
      <div class="form-foot">
        <div class="row-actions">
          <button class="btn btn-ghost btn-sm" id="photo">${icons.camera} ${tr('С фото')}</button>
          <button class="btn btn-ghost btn-sm" id="paste">${icons.clipboard} ${tr('Вставить из буфера')}</button>
          <span class="fine" id="count"></span>
        </div>
        <div class="row-actions">
          ${!t ? `<label class="pill" style="cursor:pointer"><input type="checkbox" id="auto" checked> ✨ ${tr('Авто-эмодзи')}</label>` : ''}
          <button class="btn btn-primary" id="save">${t ? tr('Сохранить') : tr('Далее: разметка →')}</button>
        </div>
      </div>
    </div>
  </section>`;
  const $title = view.querySelector('#title');
  const $content = view.querySelector('#content');
  const $count = view.querySelector('#count');
  const upd = () => { $count.textContent = plural(wordTokens(tokenize($content.value)).length, 'слово', 'слова', 'слов'); };
  $content.addEventListener('input', upd);
  upd();
  if (!t && !photo) setTimeout(() => $content.focus(), 100);

  const openPhoto = () => openPhotoSheet({
    onText: (txt, confidence) => {
      const cur = $content.value.trim();
      $content.value = cur ? `${cur}\n\n${txt}` : txt;
      upd();
      $content.focus();
      const n = wordTokens(tokenize(txt)).length;
      toast(`${tr('Распознано {n}', { n: plural(n, 'слово', 'слова', 'слов') })}${confidence < 70 ? tr(' — проверьте ошибки') : ''}${tr('. Можно добавить ещё страницу.')}`, { duration: 4000 });
    },
  });
  view.querySelector('#photo').onclick = openPhoto;
  if (photo) setTimeout(openPhoto, 250);

  view.querySelector('#paste').onclick = async () => {
    try {
      const s = await navigator.clipboard.readText();
      if (s) { $content.value = s; upd(); }
    } catch {
      toast(tr('Нет доступа к буферу — вставьте текст сочетанием ⌘V / Ctrl+V'));
    }
  };

  view.querySelector('#save').onclick = () => {
    const content = $content.value.replace(/\r\n/g, '\n').trim();
    if (!wordTokens(tokenize(content)).length) {
      $content.classList.add('shake');
      setTimeout(() => $content.classList.remove('shake'), 500);
      toast(tr('Добавьте текст'));
      return;
    }
    let title = $title.value.trim();
    if (!title) title = wordTokens(tokenize(content)).slice(0, 4).map((x) => x.v).join(' ') + '…';
    if (t) {
      if (t.content !== content) {
        t.marks = remapMarks(t.content, t.marks, content);
        resetWordStats(t.id);
      }
      t.title = title;
      t.content = content;
      saveText(t);
      toast(tr('Сохранено'));
      location.hash = `#/editor/${t.id}`;
    } else {
      const nt = { id: uid(), title, content, marks: {}, createdAt: Date.now() };
      if (view.querySelector('#auto')?.checked) nt.marks = autoEmojiMarks(tokenize(content), {}, 0.25);
      saveText(nt);
      const n = Object.keys(nt.marks).length;
      if (n) toast(tr('Автоматически добавлено {n}', { n: plural(n, 'эмодзи', 'эмодзи', 'эмодзи') }));
      location.hash = `#/editor/${nt.id}`;
    }
  };
}

// ---------- auto replace ----------
const langOf = (tokens) => textLang(tokens.map((t) => t.v).join(''));

function candidates(tokens, marks, lang) {
  const min = lang === 'kk' ? 2 : 3; // Kazakh has meaningful 2-letter roots: ай, су, үй, ит
  return wordTokens(tokens).filter((t) => !marks[t.i] && t.v.length >= min && !isStopWord(t.v) && !/^\d+$/.test(t.v));
}

// Pick `count` items spread evenly through the text, preferring higher score.
function pickSpread(items, count) {
  if (items.length <= count) return items;
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const chosen = sorted.slice(0, count);
  return chosen.sort((a, b) => a.tok.i - b.tok.i);
}

export function autoEmojiMarks(tokens, marks, density) {
  const out = { ...marks };
  const total = wordTokens(tokens).length;
  const want = Math.max(1, Math.round(total * density));
  const lang = langOf(tokens);
  const seen = new Set();
  const items = [];
  for (const tok of candidates(tokens, marks, lang)) {
    const m = matchWord(tok.v, lang);
    if (!m) continue;
    const n = norm(tok.v);
    items.push({ tok, emoji: m.emoji, score: (seen.has(n) ? 0 : 10) + tok.v.length });
    seen.add(n);
  }
  for (const it of pickSpread(items, want)) out[it.tok.i] = { type: 'emoji', value: it.emoji };
  return out;
}

function openAutoSheet(text, tokens, onDone) {
  const body = document.createElement('div');
  body.className = 'form';
  body.innerHTML = `
    <p>${tr('Подберём слова и заменим их автоматически. Всё можно поправить вручную или отменить.')}</p>
    <div class="field"><span>${tr('Чем заменять')}</span>
      <div class="segmented" data-g="kind">
        <button data-v="emoji" class="active">😀 ${tr('Эмодзи')}</button>
        <button data-v="mix">✨ ${tr('Эмодзи + фото')}</button>
        <button data-v="image">🖼️ ${tr('Фото')}</button>
      </div>
    </div>
    <div class="field"><span>${tr('Сколько слов')}</span>
      <div class="segmented" data-g="density">
        <button data-v="0.12">${tr('Мало')}</button>
        <button data-v="0.22" class="active">${tr('Средне')}</button>
        <button data-v="0.35">${tr('Много')}</button>
      </div>
    </div>
    <label class="pill" style="align-self:flex-start;cursor:pointer"><input type="checkbox" id="over"> ${tr('Заменить и уже отмеченные слова')}</label>
    <p class="fine" id="auto-note">${tr('Эмодзи подбираются мгновенно и без интернета.')}</p>
    <div id="auto-progress" hidden><div class="progress"><i id="auto-bar"></i></div><p class="fine" id="auto-status" style="margin-top:8px"></p></div>
    <button class="btn btn-primary full" id="go">${icons.sparkles} ${tr('Заменить автоматически')}</button>`;
  const sheet = openSheet({ title: '✨ ' + tr('Авто-замена'), body });
  const opts = { kind: 'emoji', density: 0.22 };
  body.querySelectorAll('.segmented').forEach((seg) => {
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      opts[seg.dataset.g] = seg.dataset.g === 'density' ? +b.dataset.v : b.dataset.v;
      body.querySelector('#auto-note').textContent =
        opts.kind === 'emoji' ? tr('Эмодзи подбираются мгновенно и без интернета.')
          : opts.kind === 'mix' ? tr('Где есть подходящий эмодзи — эмодзи, для остальных слов ищем фото в интернете.')
            : tr('Для каждого выбранного слова ищем фото в Openverse и Wikimedia Commons (нужен интернет).');
    });
  });

  body.querySelector('#go').onclick = async () => {
    const before = JSON.parse(JSON.stringify(text.marks || {}));
    const base = body.querySelector('#over').checked ? {} : { ...before };
    const go = body.querySelector('#go');
    go.disabled = true;
    let marks = { ...base };
    const total = wordTokens(tokens).length;
    const want = Math.max(1, Math.round(total * opts.density));

    if (opts.kind === 'emoji') {
      marks = autoEmojiMarks(tokens, base, opts.density);
    } else {
      // score candidates: emoji-matchable words and longer words first
      const seen = new Set();
      const lang = langOf(tokens);
      const items = candidates(tokens, base, lang).map((tok) => {
        const m = matchWord(tok.v, lang);
        const n = norm(tok.v);
        const s = (m ? 20 : 0) + Math.min(tok.v.length, 10) + (seen.has(n) ? -30 : 0) + Math.random();
        seen.add(n);
        return { tok, m, score: s };
      });
      const chosen = pickSpread(items, want);
      const needImg = [];
      for (const it of chosen) {
        if (opts.kind === 'mix' && it.m) marks[it.tok.i] = { type: 'emoji', value: it.m.emoji };
        else needImg.push(it);
      }
      if (needImg.length) {
        body.querySelector('#auto-progress').hidden = false;
        const bar = body.querySelector('#auto-bar');
        const status = body.querySelector('#auto-status');
        let done = 0, found = 0;
        const cache = new Map();
        const queue = [...needImg];
        const worker = async () => {
          while (queue.length) {
            const it = queue.shift();
            const n = norm(it.tok.v);
            try {
              if (!cache.has(n)) cache.set(n, searchImages(it.tok.v, it.m?.en || englishFor(it.tok.v, lang), lang));
              const res = await cache.get(n);
              if (res[0]) { marks[it.tok.i] = { type: 'image', value: res[0].url }; found++; }
              else if (it.m) marks[it.tok.i] = { type: 'emoji', value: it.m.emoji };
            } catch {
              if (it.m) marks[it.tok.i] = { type: 'emoji', value: it.m.emoji };
            }
            done++;
            bar.style.width = `${(done / needImg.length) * 100}%`;
            status.textContent = tr('Ищем картинки: {done} из {total} · найдено {found}', { done, total: needImg.length, found });
          }
        };
        await Promise.all([worker(), worker(), worker()]);
      }
    }

    const added = Object.keys(marks).filter((k) => JSON.stringify(marks[k]) !== JSON.stringify(before[k])).length;
    text.marks = marks;
    saveText(text);
    sheet.close();
    onDone();
    if (!added) {
      toast(opts.kind === 'emoji' ? tr('Не нашлось подходящих эмодзи — попробуйте «Эмодзи + фото»') : tr('Ничего не добавлено'));
      return;
    }
    toast(tr('Заменено слов: {n}', { n: added }), {
      action: tr('Отменить'),
      onAction: () => { text.marks = before; saveText(text); onDone(); },
    });
  };
}

// ---------- mark (word replacement) ----------
export function renderMark(view, id) {
  const text = getText(id);
  if (!text) { location.hash = '#/editor'; return; }
  const tokens = tokenize(text.content);
  text.marks ||= {};

  view.innerHTML = `
  <section class="page">
    <a class="back" href="#/editor">${icons.back} ${tr('Все тексты')}</a>
    <div class="page-head">
      <div><h1>${esc(text.title)}</h1><p class="sub">${tr('Нажмите на слово, чтобы заменить его эмодзи, картинкой или скрыть')}</p></div>
      <div class="head-actions">
        <button class="btn" id="auto">${icons.sparkles} ${tr('Авто-замена')}</button>
        <a class="btn" href="#/editor/${id}/text">${icons.edit} ${tr('Текст')}</a>
        <a class="btn btn-primary" href="#/reader/${id}">${icons.play} ${tr('Учить')}</a>
      </div>
    </div>
    <div class="glass reading editor-text" id="text"></div>
    <div class="row-actions" style="justify-content:space-between">
      <span class="pill" id="info"></span>
      <button class="btn btn-ghost btn-sm btn-danger" id="clear">${icons.trash} ${tr('Убрать все подсказки')}</button>
    </div>
  </section>`;

  const $text = view.querySelector('#text');
  const paint = () => {
    $text.innerHTML = textHTML(tokens, (tok) => {
      const m = text.marks[tok.i];
      if (m) return `<button class="w mark editable ${m.type === 'blank' ? 'blank-mark' : ''}" data-i="${tok.i}"><span class="mark-hint">${hintHTML(m, tok.v)}</span><span class="mark-cap">${esc(tok.v)}</span></button>`;
      return `<button class="w editable" data-i="${tok.i}">${esc(tok.v)}</button>`;
    });
    const n = Object.keys(text.marks).length;
    view.querySelector('#info').textContent = `✨ ${tr('{a} из {b}', { a: plural(n, 'подсказка', 'подсказки', 'подсказок'), b: plural(wordTokens(tokens).length, 'слова', 'слов', 'слов') })}`;
  };
  paint();

  $text.addEventListener('click', (e) => {
    const b = e.target.closest('.w.editable');
    if (b) openWordSheet(text, tokens[+b.dataset.i], paint);
  });
  view.querySelector('#auto').onclick = () => openAutoSheet(text, tokens, paint);
  view.querySelector('#clear').onclick = async () => {
    if (!Object.keys(text.marks).length) return;
    const ok = await confirmDialog({ title: tr('Убрать все подсказки?'), okText: tr('Убрать'), danger: true });
    if (!ok) return;
    const before = text.marks;
    text.marks = {};
    saveText(text);
    paint();
    toast(tr('Подсказки удалены'), { action: tr('Отменить'), onAction: () => { text.marks = before; saveText(text); paint(); } });
  };
}

function openWordSheet(text, tok, repaint) {
  const current = text.marks[tok.i];
  const body = document.createElement('div');
  const startTab = current?.type === 'image' ? 'image' : current?.type === 'blank' ? 'blank' : 'emoji';
  body.innerHTML = `
    <div class="word-preview">${current ? `<span>${hintHTML(current, tok.v)}</span>` : ''}<span>${esc(tok.v)}</span></div>
    <div class="segmented tabs-row">
      <button data-tab="emoji">😀 ${tr('Эмодзи')}</button>
      <button data-tab="image">🖼️ ${tr('Картинка')}</button>
      <button data-tab="blank">▁ ${tr('Пропуск')}</button>
    </div>
    <div class="tab-pane" data-pane="emoji">
      <div class="search">${icons.search}<input type="search" id="eq" placeholder="${tr('Поиск эмодзи')}" value="${esc(norm(tok.v))}"></div>
      <div class="emoji-grid" id="egrid"></div>
      <div class="custom-row"><input class="input" id="ecustom" placeholder="${tr('Или вставьте свой эмодзи')}" maxlength="16"><button class="btn btn-sm" id="ecustom-ok">OK</button></div>
    </div>
    <div class="tab-pane" data-pane="image">
      <form class="search" id="iform">${icons.search}<input type="search" id="iq" value="${esc(tok.v)}" placeholder="${tr('Поиск картинок')}"><button class="btn btn-sm btn-primary">${tr('Найти')}</button></form>
      <div class="img-grid" id="igrid"></div>
      <div class="custom-row"><input class="input" id="iurl" placeholder="${tr('Ссылка на картинку https://…')}"><button class="btn btn-sm" id="iurl-ok">OK</button></div>
      <label class="btn btn-ghost full">${icons.upload} ${tr('Загрузить с устройства')}<input type="file" accept="image/*" hidden id="ifile"></label>
      <p class="fine">${tr('Свободные изображения из Openverse и Wikimedia Commons.')}</p>
    </div>
    <div class="tab-pane" data-pane="blank">
      <p class="sub">${tr('Слово будет скрыто без подсказки — его нужно вспомнить по контексту.')}</p>
      <div class="word-preview" style="font-size:32px">${hintHTML({ type: 'blank' }, tok.v)}</div>
      <button class="btn btn-primary full" id="blank-ok">${tr('Скрыть слово')}</button>
    </div>
    ${current ? `<button class="btn btn-danger-ghost full" id="unmark">${icons.trash} ${tr('Убрать подсказку')}</button>` : ''}`;

  const sheet = openSheet({ title: tr('Заменить слово'), body });
  const apply = (mark) => {
    if (mark) text.marks[tok.i] = mark;
    else delete text.marks[tok.i];
    saveText(text);
    repaint();
    sheet.close();
  };

  // tabs
  let imagesLoaded = false;
  const setTab = (name) => {
    body.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    body.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== name));
    if (name === 'image' && !imagesLoaded) { imagesLoaded = true; runImageSearch(); }
  };
  body.querySelector('.tabs-row').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) setTab(b.dataset.tab);
  });

  // emoji
  const $eq = body.querySelector('#eq');
  const $egrid = body.querySelector('#egrid');
  const paintEmoji = () => {
    const q = $eq.value;
    let list = searchEmoji(q);
    let note = '';
    if (!list.length) { note = `<div class="note">${tr('Ничего не найдено — выберите из всех')}</div>`; list = searchEmoji(''); }
    $egrid.innerHTML = note + list.map((e) => `<button data-e="${esc(e)}" title="${esc(e)}">${e}</button>`).join('');
  };
  $eq.addEventListener('input', paintEmoji);
  paintEmoji();
  $egrid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-e]');
    if (b) apply({ type: 'emoji', value: b.dataset.e });
  });
  body.querySelector('#ecustom-ok').onclick = () => {
    const v = body.querySelector('#ecustom').value.trim();
    if (v) apply({ type: 'emoji', value: v });
  };

  // images
  const $igrid = body.querySelector('#igrid');
  let reqId = 0;
  async function runImageSearch() {
    const q = body.querySelector('#iq').value.trim();
    if (!q) return;
    const my = ++reqId;
    $igrid.innerHTML = '<div class="note"><div class="spinner"></div></div>';
    try {
      const ql = textLang(q) === 'kk' || textLang(text.content) === 'kk' ? 'kk' : textLang(q);
      const res = await searchImages(q, englishFor(q, ql), ql);
      if (my !== reqId) return;
      $igrid.innerHTML = res.length
        ? res.map((r) => `<button data-u="${esc(r.url)}" title="${esc(r.title)}"><img src="${esc(r.url)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')
        : `<div class="note">${tr('Ничего не нашлось. Попробуйте другое слово (например, начальную форму) или английский вариант.')}</div>`;
    } catch {
      if (my === reqId) $igrid.innerHTML = `<div class="note">${tr('Не удалось загрузить картинки. Проверьте интернет, вставьте ссылку или загрузите файл.')}</div>`;
    }
  }
  body.querySelector('#iform').addEventListener('submit', (e) => { e.preventDefault(); runImageSearch(); });
  $igrid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-u]');
    if (b) apply({ type: 'image', value: b.dataset.u });
  });
  body.querySelector('#iurl-ok').onclick = () => {
    const v = body.querySelector('#iurl').value.trim();
    if (isImageURL(v)) apply({ type: 'image', value: v });
    else toast(tr('Нужна ссылка, начинающаяся с https://'));
  };
  body.querySelector('#ifile').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { apply({ type: 'image', value: await fileToDataURL(f) }); } catch { toast(tr('Не удалось открыть изображение')); }
  });

  body.querySelector('#blank-ok').onclick = () => apply({ type: 'blank' });
  body.querySelector('#unmark')?.addEventListener('click', () => apply(null));

  setTab(startTab);
}
