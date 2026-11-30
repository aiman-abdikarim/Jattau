// Reader mode: lesson list and lesson page (levels + bonus games).
import { getTexts, getText, getSessions, resetTextProgress } from './store.js';
import { tokenize, previewHTML, wordTokens } from './text.js';
import { esc, icons, fmtDate, fmtDuration, plural, pct, ringHTML, confirmDialog, toast } from './ui.js';
import { MODES, LEVELS, GAMES, bestByMode, attemptsByMode, starsFor, starsHTML, mastery, nextLevel } from './modes.js';
import { t as tr } from './i18n.js';

export function renderReaderList(view) {
  const texts = getTexts();
  if (!texts.length) {
    view.innerHTML = `
      <section class="page">
        <div class="page-head"><div><h1>${tr('Читатель')}</h1><p class="sub">${tr('Учите тексты в формате игры')}</p></div></div>
        <div class="glass empty">
          <div class="big">📚</div>
          <h2>${tr('Уроков пока нет')}</h2>
          <p class="sub">${tr('Создайте первый текст в редакторе — он сразу появится здесь.')}</p>
          <a class="btn btn-primary" href="#/editor/new">${icons.plus} ${tr('Создать текст')}</a>
        </div>
      </section>`;
    return;
  }
  view.innerHTML = `
  <section class="page">
    <div class="page-head">
      <div><h1>${tr('Читатель')}</h1><p class="sub">${tr('Выберите урок. Четыре уровня — от полного текста до пересказа по памяти.')}</p></div>
    </div>
    <div class="grid">
      ${texts.map((t) => {
        const m = mastery(t.id);
        const nx = nextLevel(t.id);
        const sessions = getSessions(t.id);
        const last = sessions.length ? Math.max(...sessions.map((s) => s.date)) : null;
        const words = wordTokens(tokenize(t.content)).length;
        return `
        <a class="card glass card-link" href="#/reader/${t.id}">
          <div class="card-top">
            <h3>${esc(t.title)}</h3>
            ${ringHTML(m)}
          </div>
          <p class="preview">${previewHTML(t, 30)}</p>
          <div class="meta">
            <span>📝 ${plural(words, 'слово', 'слова', 'слов')}</span>
            ${last ? `<span>🕐 ${fmtDate(last)}</span>` : `<span>✨ ${tr('новый')}</span>`}
          </div>
          <div class="card-actions">
            ${nx ? `<span class="pill accent">${icons.play.replace('<svg', '<svg width="12" height="12"')} ${tr('Уровень {n}', { n: MODES[nx].level })}: ${esc(MODES[nx].name)}</span>` : `<span class="pill green">🏆 ${tr('Все уровни пройдены')}</span>`}
          </div>
        </a>`;
      }).join('')}
    </div>
  </section>`;
}

export function renderLesson(view, id) {
  const t = getText(id);
  if (!t) { location.hash = '#/reader'; return; }
  const best = bestByMode(id);
  const attempts = attemptsByMode(id);
  const sessions = getSessions(id);
  const nx = nextLevel(id);
  const totalTime = sessions.reduce((s, x) => s + (x.duration || 0), 0);
  const marks = Object.keys(t.marks || {}).length;

  const card = (m) => {
    const md = MODES[m];
    const b = best[m];
    const tried = b !== undefined;
    return `
    <a class="mode-card glass ${m === nx ? 'next' : ''}" href="#/play/${id}/${m}">
      <div class="card-top">
        <div class="mode-icon">${md.icon}</div>
        ${md.level ? `<span class="pill ${m === nx ? 'accent' : ''}">${tr('Уровень {n}', { n: md.level })}</span>` : ''}
      </div>
      <h3>${esc(md.name)}</h3>
      <p>${esc(md.desc)}</p>
      <div class="mode-foot">
        ${tried ? (md.scored ? `${starsHTML(starsFor(b))}<span>${tr('лучший {p}', { p: pct(b) })} · ${attempts[m]}×</span>` : `<span>✅ ${tr('прочитано')}</span><span>${attempts[m]}×</span>`) : `<span>${m === nx ? '👉 ' + tr('Начните здесь') : tr('Не пройдено')}</span>`}
        <span class="pill">${tried ? `${icons.refresh.replace('<svg', '<svg width="13" height="13"')} ${tr('Заново')}` : `${icons.play.replace('<svg', '<svg width="12" height="12"')} ${tr('Начать')}`}</span>
      </div>
    </a>`;
  };

  view.innerHTML = `
  <section class="page">
    <a class="back" href="#/reader">${icons.back} ${tr('Уроки')}</a>
    <div class="lesson-hero">
      <div>
        <h1>${esc(t.title)}</h1>
        <div class="meta" style="margin-top:8px">
          <span>✨ ${plural(marks, 'подсказка', 'подсказки', 'подсказок')}</span>
          <span>🎮 ${plural(sessions.length, 'попытка', 'попытки', 'попыток')}</span>
          ${totalTime ? `<span>⏱ ${fmtDuration(totalTime)}</span>` : ''}
        </div>
      </div>
      <div class="row-actions">
        ${ringHTML(mastery(id))}
        <a class="btn btn-primary" href="#/play/${id}/${nx || 'l4'}">${icons.play} ${nx ? tr('Продолжить') : tr('Повторить')}</a>
      </div>
    </div>
    ${!marks ? `<div class="glass panel row-actions" style="justify-content:space-between"><span>💡 ${tr('В тексте нет подсказок. Добавьте эмодзи или картинки — так запоминать легче.')}</span><a class="btn btn-sm" href="#/editor/${id}">${icons.sparkles} ${tr('В редактор')}</a></div>` : ''}
    <h2 class="section-title">${tr('Уровни')}</h2>
    <div class="modes">${LEVELS.map(card).join('')}</div>
    <h2 class="section-title">${tr('Бонус-игры')}</h2>
    <div class="modes">${GAMES.map(card).join('')}</div>
    ${sessions.length ? `
    <div class="row-actions end">
      <a class="btn btn-ghost btn-sm" href="#/stats">${icons.chart} ${tr('Статистика')}</a>
      <button class="btn btn-ghost btn-sm btn-danger" id="reset">${icons.refresh} ${tr('Сбросить прогресс')}</button>
    </div>` : ''}
  </section>`;

  view.querySelector('#reset')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: tr('Сбросить прогресс урока?'), message: tr('Все результаты этого урока будут удалены. Сам текст останется.'), okText: tr('Сбросить'), danger: true });
    if (!ok) return;
    resetTextProgress(id);
    toast(tr('Прогресс сброшен'));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}
