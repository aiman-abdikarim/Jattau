// Statistics page.
import { getTexts, getText, getSessions, getWordStats, resetAllStats } from './store.js';
import { tokenize, hintHTML } from './text.js';
import { esc, icons, fmtDuration, fmtDate, plural, pct, ringHTML, confirmDialog, toast } from './ui.js';
import { MODES, ORDER, accOf, bestByMode, starsFor, mastery } from './modes.js';
import { t as tr, locale } from './i18n.js';

const dayKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function streak(sessions) {
  const days = new Set(sessions.map((s) => dayKey(s.date)));
  let n = 0;
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function renderStats(view) {
  const sessions = getSessions();
  const scored = sessions.filter((s) => MODES[s.mode]?.scored && s.total);
  const avg = scored.length ? scored.reduce((a, s) => a + accOf(s), 0) / scored.length : 0;
  const time = sessions.reduce((a, s) => a + (s.duration || 0), 0);
  const texts = getTexts();

  // last 14 days activity
  const days = [];
  for (let k = 13; k >= 0; k--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - k);
    days.push({ d, key: dayKey(d), n: 0 });
  }
  const idx = Object.fromEntries(days.map((x, i) => [x.key, i]));
  for (const s of sessions) { const i = idx[dayKey(s.date)]; if (i !== undefined) days[i].n++; }
  const max = Math.max(1, ...days.map((x) => x.n));

  // difficult words
  const hard = [];
  const ws = getWordStats();
  for (const [textId, words] of Object.entries(ws)) {
    const t = getText(textId);
    if (!t) continue;
    const tokens = tokenize(t.content);
    for (const [i, r] of Object.entries(words)) {
      const tok = tokens[i];
      if (!tok || tok.t !== 'word' || !r.w) continue;
      hard.push({ word: tok.v, mark: t.marks?.[i], w: r.w, r: r.r, ratio: r.w / (r.w + r.r) });
    }
  }
  hard.sort((a, b) => b.w - a.w || b.ratio - a.ratio);

  view.innerHTML = `
  <section class="page">
    <div class="page-head"><div><h1>${tr('Статистика')}</h1><p class="sub">${tr('Ваш прогресс в заучивании')}</p></div></div>
    <div class="stat-tiles">
      <div class="tile glass"><span class="tile-icon">🎮</span><b>${sessions.length}</b><span>${plural(sessions.length, 'урок пройден', 'урока пройдено', 'уроков пройдено').replace(/^\d+ /, '')}</span></div>
      <div class="tile glass"><span class="tile-icon">⏱</span><b>${fmtDuration(time)}</b><span>${tr('время обучения')}</span></div>
      <div class="tile glass"><span class="tile-icon">🎯</span><b>${pct(avg)}</b><span>${tr('средняя точность')}</span></div>
      <div class="tile glass"><span class="tile-icon">🔥</span><b>${streak(sessions)}</b><span>${tr('дней подряд')}</span></div>
    </div>

    <div class="glass panel">
      <h3>${tr('Активность за 2 недели')}</h3>
      <div class="chart">
        ${days.map((x) => `<div class="bar ${x.n ? '' : 'zero'}" title="${x.d.toLocaleDateString(locale())}: ${x.n}"><b>${x.n || ''}</b><i style="height:${(x.n / max) * 100}%"></i><small>${x.d.getDate()}</small></div>`).join('')}
      </div>
    </div>

    <div class="glass panel">
      <h3>${tr('Уроки')}</h3>
      ${texts.length ? `<div class="list">${texts.map((t) => {
        const b = bestByMode(t.id);
        const n = getSessions(t.id).length;
        return `
        <a class="list-row" href="#/reader/${t.id}">
          ${ringHTML(mastery(t.id))}
          <div class="grow">
            <b>${esc(t.title)}</b>
            <small>${n ? `${plural(n, 'попытка', 'попытки', 'попыток')} · ${tr('последняя {d}', { d: fmtDate(Math.max(...getSessions(t.id).map((s) => s.date))) })}` : tr('ещё не начат')}</small>
            <div class="mode-bests">${ORDER.filter((m) => b[m] !== undefined).map((m) => `<span class="pill ${starsFor(b[m]) >= 2 ? 'green' : ''}" title="${esc(MODES[m].name)}">${MODES[m].icon} ${MODES[m].scored ? pct(b[m]) : '✓'}</span>`).join('')}</div>
          </div>
        </a>`;
      }).join('')}</div>` : `<p class="sub" style="margin-top:8px">${tr('Нет уроков.')}</p>`}
    </div>

    <div class="glass panel">
      <h3 style="margin-bottom:14px">${tr('Сложные слова')}</h3>
      ${hard.length ? `<div class="word-cloud">${hard.slice(0, 24).map((h) => `<span>${h.mark && h.mark.type !== 'blank' ? hintHTML(h.mark, h.word) : ''}${esc(h.word)}<em>×${h.w}</em></span>`).join('')}</div>` : `<p class="sub">${tr('Пока нет — ошибки и подсмотренные слова появятся здесь.')}</p>`}
    </div>

    ${sessions.length ? `<div class="glass panel">
      <h3 style="margin-bottom:6px">${tr('Последние попытки')}</h3>
      <div class="list">${[...sessions].sort((a, b) => b.date - a.date).slice(0, 10).map((s) => {
        const t = getText(s.textId);
        const md = MODES[s.mode] || { icon: '•', name: s.mode };
        return `<div class="list-row"><span style="font-size:26px">${md.icon}</span><div class="grow"><b>${esc(md.name)} — ${esc(t?.title || '')}</b><small>${fmtDate(s.date)} · ${fmtDuration(s.duration || 0)}</small></div><span class="pill ${md.scored && starsFor(accOf(s)) >= 2 ? 'green' : ''}">${md.scored ? `${s.correct}/${s.total} · ${pct(accOf(s))}` : '✓'}</span></div>`;
      }).join('')}</div>
    </div>
    <div class="row-actions end"><button class="btn btn-ghost btn-sm btn-danger" id="reset">${icons.trash} ${tr('Сбросить всю статистику')}</button></div>` : ''}
  </section>`;

  view.querySelector('#reset')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: tr('Сбросить всю статистику?'), message: tr('Тексты останутся, удалятся только результаты.'), okText: tr('Сбросить'), danger: true });
    if (!ok) return;
    resetAllStats();
    toast(tr('Статистика сброшена'));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}
