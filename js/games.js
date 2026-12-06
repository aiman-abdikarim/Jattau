// Play screen: reader levels 1–4 (tap to reveal) and bonus games.
import { getText, addSession, recordWord, getSessions, uid } from './store.js';
import { tokenize, textHTML, hintHTML, blankHTML, norm, isStopWord, makeChunks, levenshtein, speechLang, wordTokens, textLang } from './text.js';
import { esc, icons, fmtDuration, vibrate, shuffle, seeded, confetti, pct } from './ui.js';
import { MODES, LEVELS, starsFor, accOf } from './modes.js';
import { t as tr } from './i18n.js';
import { speak, stopSpeak, pauseSpeak, resumeSpeak } from './tts.js';
import { READING_BEDS, readingBed, setReadingBed } from './music.js';
import { playSfx, sfxEnabled, toggleSfx } from './sfx.js';
import { sparkle, comboBurst, flipOpen, revealResult } from './motion.js';

export function renderPlay(view, id, mode) {
  const text = getText(id);
  if (!text || !MODES[mode]) { location.hash = text ? `#/reader/${id}` : '#/reader'; return; }
  const tokens = tokenize(text.content);
  const md = MODES[mode];

  view.innerHTML = `
  <section class="play">
    <div class="play-top glass">
      <a class="icon-btn" href="#/reader/${id}" aria-label="${tr('Выйти')}">${icons.close}</a>
      <div class="play-title"><span>${md.icon} ${md.level ? `${tr('Уровень {n}', { n: md.level })} · ` : ''}${esc(md.name)} — ${esc(text.title)}</span><div class="progress"><i id="pbar"></i></div></div>
      <button type="button" class="icon-btn sfx-btn" id="sfx"></button>
      <div class="score-pill" id="score">✓ 0</div>
    </div>
    <div class="stage glass reading" id="stage"></div>
    <div class="controls glass" id="controls"></div>
  </section>`;

  const $score = view.querySelector('#score');
  bindSfxToggle(view.querySelector('#sfx'));
  const ctx = {
    id, text, tokens, mode, view,
    marks: text.marks || {},
    stage: view.querySelector('#stage'),
    controls: view.querySelector('#controls'),
    start: Date.now(),
    correct: 0, total: 0, combo: 0, maxCombo: 0,
    mistakes: new Set(),
    timers: [], cleanups: [],
    later(fn, ms) { this.timers.push(setTimeout(fn, ms)); },
    onKey(fn) { document.addEventListener('keydown', fn); this.cleanups.push(() => document.removeEventListener('keydown', fn)); },
    progress(p) { view.querySelector('#pbar').style.width = `${Math.min(1, Math.max(0, p)) * 100}%`; },
    paintScore(label) {
      $score.innerHTML = label ?? `✓ ${this.correct}${this.combo >= 2 ? ` <span class="combo">🔥${this.combo}</span>` : ''}`;
      $score.classList.remove('bump'); void $score.offsetWidth; $score.classList.add('bump');
    },
    // record final result for one target word
    result(i, ok) {
      if (ok) { this.correct++; this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); }
      else { this.combo = 0; this.mistakes.add(i); }
      recordWord(id, i, ok);
      this.paintScore();
      if (ok) comboBurst($score, this.combo);
    },
    buzz(el) {
      vibrate(30);
      if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    },
    finish() { finish(this); },
  };

  (PLAYERS[mode])(ctx);
  return () => {
    ctx.timers.forEach(clearTimeout);
    ctx.cleanups.forEach((f) => f());
    stopSpeak();
  };
}

// ---------- shared ----------
function getTargets(ctx) {
  const marked = Object.keys(ctx.marks).map(Number).filter((i) => ctx.tokens[i]?.t === 'word').sort((a, b) => a - b);
  if (marked.length) return marked;
  const words = wordTokens(ctx.tokens).filter((t) => t.v.length >= 4 && !isStopWord(t.v)).map((t) => t.i);
  return words.filter((_, k) => k % 3 === 0);
}

const scrollToEl = (el) => el?.scrollIntoView({ block: 'center', behavior: 'smooth' });

function bindSfxToggle(btn) {
  const paint = () => {
    const on = sfxEnabled();
    btn.classList.toggle('is-off', !on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', tr(on ? 'Выключить звук' : 'Включить звук'));
    btn.title = tr(on ? 'Звук включён' : 'Звук выключен');
    btn.innerHTML = on ? icons.speaker : icons.speakerOff;
  };
  paint();
  btn.onclick = () => {
    const on = toggleSfx();
    paint();
    if (on) playSfx('ok');
  };
}

function clearSpoken(stage) {
  stage.querySelectorAll('.w.is-read, .w.is-current').forEach((el) => {
    el.classList.remove('is-read', 'is-current');
  });
}

function markSpoken(stage, tokens, phrase) {
  let pos = 0;
  let current = null;
  for (const token of tokens) {
    const next = pos + token.v.length;
    if (token.t === 'word') {
      const el = stage.querySelector(`.w[data-i="${token.i}"]`);
      if (el) {
        const overlaps = next > phrase.start && pos < phrase.end;
        el.classList.toggle('is-current', overlaps);
        el.classList.toggle('is-read', next <= phrase.start);
        if (overlaps && !current) current = el;
      }
    }
    pos = next;
  }
  current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function buttonFace(icon, label) {
  return `${icon}<span class="btn-label">${esc(label)}</span>`;
}

function iconButton(className, id, icon, label, extra = '') {
  return `<button type="button" class="${className}" id="${id}" aria-label="${esc(label)}" ${extra}>${buttonFace(icon, label)}</button>`;
}

function ttsButton(ctx) {
  ctx.later(() => {
    const root = ctx.controls.querySelector('#tts');
    const toggle = root?.querySelector('#tts-toggle');
    const stop = root?.querySelector('#tts-stop');
    if (!toggle || !stop) return;
    let phase = 'idle';
    const showFace = (icon, label) => {
      toggle.innerHTML = buttonFace(icon, label);
      toggle.setAttribute('aria-label', label);
    };
    const showStatus = (label) => {
      toggle.innerHTML = `<span class="btn-label">${esc(label)}</span>`;
      toggle.setAttribute('aria-label', label);
    };
    const paint = (progress) => {
      stop.hidden = phase === 'idle';
      if (phase === 'loading') {
        const pct = progress == null ? '' : ` ${Math.round(progress * 100)}%`;
        showStatus(`${tr('Загружаем голос…')}${pct}`);
      } else if (phase === 'preparing') {
        showStatus(tr('Готовим голос…'));
      } else if (phase === 'speaking') {
        showFace(icons.pause, tr('Пауза'));
      } else if (phase === 'paused') {
        showFace(icons.play, tr('Продолжить'));
      } else {
        showFace(icons.speaker, tr('Озвучить'));
      }
    };
    const onState = (state) => {
      phase = state.phase;
      if (state.phrase) markSpoken(ctx.stage, ctx.tokens, state.phrase);
      if (state.phase === 'idle') clearSpoken(ctx.stage);
      paint(state.progress);
    };
    toggle.onclick = () => {
      if (phase === 'speaking') { pauseSpeak(); return; }
      if (phase === 'paused') { resumeSpeak(); return; }
      if (phase === 'loading' || phase === 'preparing') return;
      speak(ctx.text.content, { lang: speechLang(ctx.text.content), onState });
      phase = 'preparing';
      paint();
    };
    stop.onclick = () => stopSpeak();
    bindBedMenu(ctx, root.querySelector('#bed'));
  }, 0);
  return `<div class="tts-player" id="tts">
    ${iconButton('btn btn-ghost', 'tts-toggle', icons.speaker, tr('Озвучить'))}
    ${iconButton('btn btn-ghost', 'tts-stop', icons.stop, tr('Стоп'), 'hidden')}
    ${bedMenu()}
  </div>`;
}

function bedMenu() {
  const current = readingBed();
  const name = READING_BEDS.find((bed) => bed.id === current)?.name || 'Спокойная';
  const items = READING_BEDS.map((bed) => `<li role="none">
    <button type="button" role="option" data-bed="${bed.id}" aria-selected="${bed.id === current}">${tr(bed.name)}</button>
  </li>`).join('');
  return `<div class="bed-menu" id="bed">
    <button type="button" class="btn btn-ghost btn-sm" id="bed-toggle" aria-haspopup="listbox" aria-expanded="false" aria-controls="bed-list" aria-label="${esc(tr('Фон'))}: ${esc(tr(name))}">${buttonFace(icons.music, tr(name))}</button>
    <ul class="bed-list" id="bed-list" role="listbox" aria-label="${tr('Фон')}" hidden>${items}</ul>
  </div>`;
}

function bindBedMenu(ctx, root) {
  const toggle = root?.querySelector('#bed-toggle');
  const list = root?.querySelector('#bed-list');
  if (!toggle || !list) return;
  let open = false;
  const paint = () => {
    const current = readingBed();
    const name = READING_BEDS.find((bed) => bed.id === current)?.name || 'Спокойная';
    const label = tr(name);
    toggle.innerHTML = buttonFace(icons.music, label);
    toggle.setAttribute('aria-label', `${tr('Фон')}: ${label}`);
    toggle.setAttribute('aria-expanded', String(open));
    list.hidden = !open;
    list.querySelectorAll('[data-bed]').forEach((btn) => {
      btn.setAttribute('aria-selected', String(btn.dataset.bed === current));
    });
  };
  toggle.onclick = (ev) => {
    ev.stopPropagation();
    open = !open;
    paint();
  };
  list.onclick = (ev) => {
    const btn = ev.target.closest('[data-bed]');
    if (!btn) return;
    ev.stopPropagation();
    setReadingBed(btn.dataset.bed);
    open = false;
    paint();
  };
  const close = () => {
    if (!open) return;
    open = false;
    paint();
  };
  const onDoc = (ev) => { if (!root.contains(ev.target)) close(); };
  const onKey = (ev) => { if (ev.key === 'Escape') close(); };
  document.addEventListener('click', onDoc);
  document.addEventListener('keydown', onKey);
  ctx.cleanups.push(() => {
    document.removeEventListener('click', onDoc);
    document.removeEventListener('keydown', onKey);
  });
  paint();
}

// ---------- reader levels ----------
function levelPlayer(level) {
  return (ctx) => {
    const { tokens, marks } = ctx;
    const words = wordTokens(tokens);
    ctx.progress((level - 1) / 4);

    if (level === 1) {
      ctx.stage.innerHTML = textHTML(tokens, (t) => `<span class="w" data-i="${t.i}">${esc(t.v)}</span>`);
      ctx.paintScore('📖');
      ctx.controls.innerHTML = `
        <p class="prompt prompt-desktop">${tr('Прочитайте текст внимательно, можно вслух')}</p>
        <div class="row-actions center">${ttsButton(ctx)}${iconButton('btn btn-primary', 'done', icons.check, tr('Прочитал ✓'))}</div>`;
      ctx.controls.querySelector('#done').onclick = () => ctx.finish();
      return;
    }

    // hidden set: marked words show hints; levels 3–4 also hide plain words
    const rnd = seeded(ctx.id + ':' + ctx.text.content.length);
    const plain = words.filter((t) => !marks[t.i]);
    const order = [...shuffle(plain.filter((t) => !isStopWord(t.v)), rnd), ...shuffle(plain.filter((t) => isStopWord(t.v)), rnd)];
    const frac = level === 3 ? 0.35 : level === 4 ? 0.85 : 0;
    const hidden = new Set(order.slice(0, Math.round(order.length * frac)).map((t) => t.i));
    words.forEach((t) => { if (marks[t.i]) hidden.add(t.i); });
    const holes = words.filter((t) => hidden.has(t.i)).map((t) => t.i);
    ctx.total = holes.length;

    const cover = (i) => (marks[i] ? hintHTML(marks[i], tokens[i].v) : blankHTML(tokens[i].v));
    ctx.stage.innerHTML = textHTML(tokens, (t) =>
      hidden.has(t.i) ? `<button class="w hole" data-i="${t.i}" aria-label="${tr('Показать слово')}">${cover(t.i)}</button>` : `<span class="w" data-i="${t.i}">${esc(t.v)}</span>`);

    const peeked = new Set();
    const tips = {
      2: tr('Вспомните слова за подсказками. Нажмите на эмодзи или картинку, чтобы увидеть слово.'),
      3: tr('Часть слов спрятана. Прочитайте текст по памяти, нажимайте на пропуски, если забыли.'),
      4: tr('Почти всё скрыто. Расскажите текст по памяти и нажимайте только там, где не вспомнили.'),
    };
    ctx.controls.innerHTML = `
      <p class="prompt">${tips[level]}</p>
      ${holes.length ? '' : `<p class="sub">${tr('В тексте нет подсказок — добавьте их в редакторе, чтобы этот уровень стал интереснее.')}</p>`}
      <p class="sub" id="peeks">${tr('Подсмотрено: {a} из {b}', { a: 0, b: holes.length })}</p>
      <div class="row-actions center">
        ${ttsButton(ctx)}
        ${iconButton('btn btn-ghost', 'all', icons.eye, tr('Показать все'))}
        ${iconButton('btn btn-primary', 'done', icons.check, tr('Готово ✓'))}
      </div>`;
    const $peeks = ctx.controls.querySelector('#peeks');
    ctx.paintScore(`✓ ${holes.length}`);

    const toggle = (el, forceOpen) => {
      const i = +el.dataset.i;
      const open = forceOpen ?? !el.classList.contains('peek');
      el.classList.toggle('peek', open);
      el.classList.toggle('peeked', !open && peeked.has(i));
      el.innerHTML = open ? esc(tokens[i].v) : cover(i);
      if (open) flipOpen(el);
      playSfx(open ? 'tap' : 'hide');
      if (open && !peeked.has(i)) {
        peeked.add(i);
        $peeks.textContent = tr('Подсмотрено: {a} из {b}', { a: peeked.size, b: holes.length });
        ctx.paintScore(`✓ ${holes.length - peeked.size}`);
      }
    };
    ctx.stage.addEventListener('click', (e) => {
      const el = e.target.closest('.w.hole');
      if (el) toggle(el);
    });

    let revealedAll = false;
    ctx.controls.querySelector('#all').onclick = () => {
      // "show all" reveals without counting as forgotten — learner checks themselves
      revealedAll = !revealedAll;
      const holeEls = [...ctx.stage.querySelectorAll('.w.hole')];
      holeEls.forEach((el) => {
        const i = +el.dataset.i;
        el.classList.toggle('peek', revealedAll);
        el.innerHTML = revealedAll ? esc(tokens[i].v) : cover(i);
      });
      if (revealedAll) flipOpen(holeEls);
      ctx.controls.querySelector('#all').innerHTML = revealedAll ? `${icons.eye} ${tr('Скрыть все')}` : `${icons.eye} ${tr('Показать все')}`;
      playSfx(revealedAll ? 'show' : 'cover');
    };
    ctx.controls.querySelector('#done').onclick = () => {
      for (const i of holes) ctx.result(i, !peeked.has(i));
      ctx.finish();
    };
  };
}

// ---------- quiz: choose the word ----------
const FILLER = {
  ru: ['солнце', 'дорога', 'ветер', 'город', 'море', 'книга', 'время', 'сердце', 'окно', 'берег'],
  kk: ['күн', 'жол', 'жел', 'қала', 'теңіз', 'кітап', 'уақыт', 'жүрек', 'терезе', 'тау'],
  en: ['sun', 'road', 'wind', 'city', 'sea', 'book', 'time', 'heart', 'window', 'river'],
};

function buildOptions(tokens, i) {
  const filler = FILLER[textLang(tokens.map((t) => t.v).join(''))] || FILLER.ru;
  const correct = tokens[i].v.toLowerCase();
  const seen = new Set([norm(correct)]);
  let pool = [];
  for (const t of wordTokens(tokens)) {
    const n = norm(t.v);
    if (!seen.has(n) && n.length > 1) { seen.add(n); pool.push(t.v.toLowerCase()); }
  }
  pool = shuffle(pool).sort((a, b) => Math.abs(a.length - correct.length) - Math.abs(b.length - correct.length));
  const pick = shuffle(pool.slice(0, 8)).slice(0, 3);
  for (const f of shuffle(filler)) { if (pick.length >= 3) break; if (!seen.has(f)) { seen.add(f); pick.push(f); } }
  return shuffle([correct, ...pick]);
}

function paintSlots(ctx, targets) {
  const tset = new Set(targets);
  ctx.stage.innerHTML = textHTML(ctx.tokens, (t) =>
    tset.has(t.i) ? `<span class="w slot pending" data-i="${t.i}">${hintHTML(ctx.marks[t.i], t.v)}</span>` : `<span class="w">${esc(t.v)}</span>`);
  return (i) => ctx.stage.querySelector(`[data-i="${i}"]`);
}

function solveSlot(el, word, wrong) {
  el.className = `w solved${wrong ? ' was-wrong' : ''}`;
  el.innerHTML = esc(word);
  if (!wrong) sparkle(el);
}

function quiz(ctx) {
  const targets = getTargets(ctx);
  ctx.total = targets.length;
  const slot = paintSlots(ctx, targets);
  let k = 0, missed = false, locked = false;

  function step() {
    if (k >= targets.length) return ctx.finish();
    missed = false; locked = false;
    const i = targets[k];
    const el = slot(i);
    el.classList.replace('pending', 'current');
    scrollToEl(el);
    ctx.progress(k / targets.length);
    const opts = buildOptions(ctx.tokens, i);
    ctx.controls.innerHTML = `
      <p class="prompt">${tr('Какое слово спрятано?')} <span class="muted">${k + 1} / ${targets.length}</span></p>
      <div class="options">${opts.map((o, n) => `<button class="opt" data-v="${esc(o)}"><kbd>${n + 1}</kbd>${esc(o)}</button>`).join('')}</div>`;
  }

  ctx.controls.addEventListener('click', (e) => {
    const b = e.target.closest('.opt');
    if (!b || locked || b.disabled) return;
    const i = targets[k];
    if (norm(b.dataset.v) === norm(ctx.tokens[i].v)) {
      locked = true;
      b.classList.add('right');
      if (!missed) ctx.result(i, true);
      playSfx(missed ? 'almost' : 'ok', ctx.combo);
      solveSlot(slot(i), ctx.tokens[i].v, missed);
      k++;
      ctx.later(step, 650);
    } else {
      b.classList.add('wrong');
      b.disabled = true;
      ctx.buzz();
      playSfx('bad');
      if (!missed) { missed = true; ctx.result(i, false); }
    }
  });
  ctx.onKey((e) => {
    const n = +e.key;
    if (n >= 1 && n <= 4) ctx.controls.querySelectorAll('.opt')[n - 1]?.click();
  });
  step();
}

// ---------- type the word ----------
function typeGame(ctx) {
  const targets = getTargets(ctx);
  ctx.total = targets.length;
  const slot = paintSlots(ctx, targets);
  ctx.controls.innerHTML = `
    <p class="prompt" id="tp"></p>
    <form class="type-row" id="tf" autocomplete="off">
      <input class="input" id="ti" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="${tr('Введите слово')}">
      <button class="btn btn-primary">${icons.play.replace('fill="currentColor"', 'fill="currentColor" style="transform:scale(.8)"')}</button>
    </form>
    <p class="feedback" id="fb"></p>
    <div class="row-actions center">
      <button class="btn btn-ghost btn-sm" type="button" id="hint">💡 ${tr('Подсказка')}</button>
      <button class="btn btn-ghost btn-sm" type="button" id="skip">${tr('Не знаю')}</button>
    </div>`;
  const $in = ctx.controls.querySelector('#ti');
  const $fb = ctx.controls.querySelector('#fb');
  const $tp = ctx.controls.querySelector('#tp');
  let k = 0, attempts = 0, hintLen = 0, locked = false;

  function step() {
    if (k >= targets.length) return ctx.finish();
    attempts = 0; hintLen = 0; locked = false;
    const i = targets[k];
    const el = slot(i);
    el.classList.replace('pending', 'current');
    scrollToEl(el);
    ctx.progress(k / targets.length);
    $tp.innerHTML = `${tr('Напишите спрятанное слово')} <span class="muted">${k + 1} / ${targets.length} · ${tr('букв: {n}', { n: ctx.tokens[i].v.length })}</span>`;
    $in.value = '';
    $in.placeholder = tr('Введите слово');
    $fb.textContent = '';
    $fb.className = 'feedback';
    $in.focus({ preventScroll: true });
  }
  function complete(ok, msg, cls) {
    locked = true;
    const i = targets[k];
    ctx.result(i, ok);
    playSfx(cls === 'ok' ? 'ok' : cls === 'warn' ? 'almost' : 'bad', ctx.combo);
    solveSlot(slot(i), ctx.tokens[i].v, !ok);
    $fb.textContent = msg;
    $fb.className = `feedback ${cls}`;
    k++;
    ctx.later(step, ok ? 750 : 1400);
  }
  ctx.controls.querySelector('#tf').addEventListener('submit', (e) => {
    e.preventDefault();
    if (locked) return;
    const ans = norm($in.value);
    if (!ans) return;
    const word = ctx.tokens[targets[k]].v;
    const target = norm(word);
    const clean = attempts === 0 && hintLen === 0;
    if (ans === target) complete(clean, clean ? tr('Верно! 🎉') : tr('Верно: {w}', { w: word }), clean ? 'ok' : 'warn');
    else if (target.length >= 5 && levenshtein(ans, target) <= 1) complete(clean, tr('Почти! Правильно: {w}', { w: word }), 'warn');
    else {
      attempts++;
      ctx.buzz($in);
      if (attempts >= 3) complete(false, tr('Правильный ответ: {w}', { w: word }), 'bad');
      else {
        playSfx('bad');
        $fb.textContent = tr('Не то… осталось попыток: {n}', { n: 3 - attempts });
        $fb.className = 'feedback bad';
        $in.select();
      }
    }
  });
  ctx.controls.querySelector('#hint').onclick = () => {
    if (locked) return;
    const word = ctx.tokens[targets[k]].v;
    hintLen = Math.min(word.length - 1, hintLen + 1);
    playSfx('hint');
    $in.placeholder = word.slice(0, hintLen) + '…';
    $fb.textContent = tr('Начинается на «{s}»', { s: word.slice(0, hintLen) });
    $fb.className = 'feedback warn';
    $in.focus({ preventScroll: true });
  };
  ctx.controls.querySelector('#skip').onclick = () => {
    if (!locked) complete(false, tr('Правильный ответ: {w}', { w: ctx.tokens[targets[k]].v }), 'bad');
  };
  step();
}

// ---------- build the phrase ----------
function build(ctx) {
  const { tokens } = ctx;
  const chunks = makeChunks(tokens);
  ctx.total = chunks.reduce((s, c) => s + c.length, 0);
  ctx.stage.innerHTML = `<div class="build-done" id="bd"></div><div class="build-line" id="bl"></div>`;
  ctx.controls.innerHTML = `
    <p class="prompt" id="bp"></p>
    <div class="chips" id="chips"></div>
    <div class="row-actions center"><button class="btn btn-ghost btn-sm" id="hint">💡 ${tr('Подсказка')}</button></div>`;
  const $bd = ctx.stage.querySelector('#bd');
  const $bl = ctx.stage.querySelector('#bl');
  const $chips = ctx.controls.querySelector('#chips');
  let c = 0, pos = 0, missed = false, placed = 0;

  const rangeHTML = (ci) => {
    const from = ci === 0 ? 0 : chunks[ci][0];
    const to = ci === chunks.length - 1 ? tokens.length : chunks[ci + 1][0];
    return textHTML(tokens.slice(from, to), (t) => esc(t.v));
  };

  function step() {
    if (c >= chunks.length) return ctx.finish();
    const ch = chunks[c];
    pos = 0; missed = false;
    $bl.innerHTML = '';
    ctx.controls.querySelector('#bp').innerHTML = `${tr('Нажимайте на слова по порядку')} <span class="muted">${tr('фраза {a} / {b}', { a: c + 1, b: chunks.length })}</span>`;
    let order = ch.map((_, k) => k);
    for (let n = 0; n < 10 && ch.length > 1; n++) {
      order = shuffle(order);
      if (order.some((v, k) => v !== k)) break;
    }
    $chips.innerHTML = order.map((k) => {
      const t = tokens[ch[k]];
      const m = ctx.marks[t.i];
      const hint = m && m.type === 'emoji' ? `${esc(m.value)} ` : '';
      return `<button class="chip" data-w="${esc(norm(t.v))}">${hint}${esc(t.v)}</button>`;
    }).join('');
    scrollToEl($bl);
  }

  $chips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip:not(.gone)');
    if (!b) return;
    const ch = chunks[c];
    const expected = ch[pos];
    if (b.dataset.w === norm(tokens[expected].v)) {
      b.classList.remove('wrong', 'pulse');
      b.classList.add('gone');
      $bl.insertAdjacentHTML('beforeend', `<span class="placed">${esc(tokens[expected].v)}</span>`);
      ctx.result(expected, !missed);
      missed = false;
      pos++; placed++;
      ctx.progress(placed / ctx.total);
      $chips.querySelectorAll('.pulse').forEach((x) => x.classList.remove('pulse'));
      if (pos >= ch.length) {
        playSfx('chunk');
        $bd.insertAdjacentHTML('beforeend', `<span class="chunk">${rangeHTML(c)}</span>`);
        sparkle($bd.lastElementChild);
        $bl.innerHTML = '';
        c++;
        ctx.later(step, 450);
      } else playSfx('place', pos - 1);
    } else {
      b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong');
      ctx.buzz();
      playSfx('bad');
      missed = true;
    }
  });
  ctx.controls.querySelector('#hint').onclick = () => {
    const expected = chunks[c]?.[pos];
    if (expected === undefined) return;
    const n = norm(tokens[expected].v);
    const b = [...$chips.querySelectorAll('.chip:not(.gone)')].find((x) => x.dataset.w === n);
    if (b) { b.classList.add('pulse'); missed = true; playSfx('hint'); }
  };
  step();
}

const PLAYERS = { l1: levelPlayer(1), l2: levelPlayer(2), l3: levelPlayer(3), l4: levelPlayer(4), quiz, type: typeGame, build };

// ---------- results ----------
function finish(ctx) {
  if (ctx.finished) return;
  ctx.finished = true;
  ctx.cleanups.forEach((f) => f());
  ctx.cleanups = [];
  const md = MODES[ctx.mode];
  const duration = Date.now() - ctx.start;
  const acc = ctx.total ? ctx.correct / ctx.total : 1;
  const prev = getSessions(ctx.id).filter((s) => s.mode === ctx.mode);
  const prevBest = prev.length ? Math.max(...prev.map(accOf)) : null;
  addSession({ id: uid(), textId: ctx.id, mode: ctx.mode, date: Date.now(), correct: ctx.correct, total: ctx.total, duration, mistakes: [...ctx.mistakes] });
  ctx.progress(1);

  const stars = md.scored ? starsFor(acc) : 3;
  const titles = ['Нужно повторить', 'Неплохо!', 'Отлично!', 'Превосходно!'].map((s) => tr(s));
  const newRecord = md.scored && prevBest !== null && acc > prevBest;
  const li = LEVELS.indexOf(ctx.mode);
  const nextMode = li >= 0 && li < LEVELS.length - 1 && stars >= 2 ? LEVELS[li + 1] : null;
  const mistakes = [...ctx.mistakes].slice(0, 30);

  const wrap = document.createElement('div');
  wrap.className = 'result-wrap';
  wrap.innerHTML = `
    <div class="result glass-strong">
      <div class="big-stars">${[0, 1, 2].map((n) => `<span class="${n < stars ? '' : 'off'}">⭐</span>`).join('')}</div>
      <h2>${md.scored ? titles[stars] : tr('Текст прочитан! 📖')}</h2>
      ${md.scored ? `<div class="big-pct">${pct(acc)}</div>` : `<p class="sub">${tr('Переходите к уровню 2 — там слова заменены подсказками.')}</p>`}
      <div class="result-stats">
        <div><b>${md.scored ? `${ctx.correct}/${ctx.total}` : '✓'}</b><span>${ctx.mode.startsWith('l') ? tr('вспомнил') : tr('верно')}</span></div>
        <div><b>${fmtDuration(duration)}</b><span>${tr('время')}</span></div>
        <div><b>${md.scored ? (ctx.mode.startsWith('l') ? ctx.mistakes.size : `🔥${ctx.maxCombo}`) : '—'}</b><span>${ctx.mode.startsWith('l') ? tr('подсмотрел') : tr('комбо')}</span></div>
      </div>
      ${newRecord ? `<div class="badge">${tr('🏆 Новый рекорд!')}</div>` : ''}
      ${mistakes.length ? `<div class="mistakes"><h3>${tr('Повторите эти слова')}</h3><div class="mistake-list">${mistakes.map((i) => `<span>${ctx.marks[i] && ctx.marks[i].type !== 'blank' ? hintHTML(ctx.marks[i], ctx.tokens[i].v) : ''}${esc(ctx.tokens[i].v)}</span>`).join('')}</div></div>` : ''}
      <div class="result-actions">
        ${nextMode ? `<a class="btn btn-primary" href="#/play/${ctx.id}/${nextMode}">${tr('Уровень {n}', { n: MODES[nextMode].level })}: ${esc(MODES[nextMode].name)} →</a>` : ''}
        <button class="btn ${nextMode ? '' : 'btn-primary'}" id="again">${icons.refresh} ${tr('Пройти заново')}</button>
        <a class="btn btn-ghost" href="#/reader/${ctx.id}">${tr('К уровням урока')}</a>
      </div>
    </div>`;
  ctx.view.append(wrap);
  wrap.querySelector('#again').onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
  playSfx(['meh', 'mild', 'good', 'win'][stars]);
  if (newRecord) playSfx('record');
  const celebrate = md.scored || ctx.mode === 'l1';
  const handled = revealResult(wrap, { stars, celebrate, record: newRecord });
  if (!handled && stars === 3 && celebrate) confetti();
}
