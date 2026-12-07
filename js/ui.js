// Small UI helpers: escaping, icons, toasts, sheets, dialogs, formatting.
import { t as tr, uiLang, locale } from './i18n.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const svg = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;

export const icons = {
  book: svg('<path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6.5A2.5 2.5 0 0 0 4 21.5v-2z"/><path d="M8 7h7M8 11h5"/>'),
  pencil: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>'),
  chart: svg('<path d="M3 3v18h18"/><path d="M7 15v2M11 11v6M15 7v10M19 12v5"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  auto: svg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
  edit: svg('<path d="M11 4H4v16h16v-7"/><path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/>'),
  play: svg('<path d="M7 4v16l13-8z" fill="currentColor"/>'),
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>'),
  close: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  upload: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>'),
  download: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>'),
  sparkles: svg('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  refresh: svg('<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>'),
  eye: svg('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
  speaker: svg('<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  speakerOff: svg('<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m23 9-6 6M17 9l6 6"/>'),
  camera: svg('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
  image: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.3-2.5 3.9"/><path d="M12 17h.01"/>'),
  clipboard: svg('<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>'),
};

/**
 * "How it works" button that replays a tour; the click is handled globally in tour.js.
 * @param {string} tourId key of the tour in tour-steps.js
 */
export function tourButtonHTML(tourId) {
  const label = esc(tr('Как это работает'));
  return `<button class="btn btn-ghost btn-tour" data-tour-start="${tourId}" aria-label="${label}" title="${label}">${icons.help}<span>${label}</span></button>`;
}

// ---------- toasts ----------
export function toast(message, { action, onAction, duration = 2600 } = {}) {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = 'toast glass-strong';
  el.innerHTML = `<span>${esc(message)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  root.append(el);
  let timer;
  const close = () => {
    clearTimeout(timer);
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  };
  if (action) el.querySelector('button').onclick = () => { onAction?.(); close(); };
  timer = setTimeout(close, action ? duration + 2400 : duration);
  return close;
}

// ---------- sheets / modals ----------
export function closeAllSheets() {
  document.querySelectorAll('#overlay-root .sheet-wrap').forEach((w) => w._close?.());
}

export function openSheet({ title = '', body, onClose } = {}) {
  const root = document.getElementById('overlay-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-backdrop"></div>
    <div class="sheet glass-strong" role="dialog" aria-modal="true">
      <div class="sheet-grabber"></div>
      <div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-close aria-label="${tr('Закрыть')}">${icons.close}</button></div>
      <div class="sheet-body"></div>
    </div>`;
  const bodyEl = wrap.querySelector('.sheet-body');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body) bodyEl.append(body);
  root.append(wrap);
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));

  let closed = false;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() {
    if (closed) return;
    closed = true;
    wrap.classList.remove('open');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => wrap.remove(), 350);
    onClose?.();
  }
  wrap._close = close;
  wrap.querySelector('.sheet-backdrop').onclick = close;
  wrap.querySelector('[data-close]').onclick = close;
  document.addEventListener('keydown', onKey);
  return { el: wrap.querySelector('.sheet'), body: bodyEl, close };
}

export function confirmDialog({ title, message = '', okText = tr('Да'), cancelText = tr('Отмена'), danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const body = document.createElement('div');
    body.className = 'form';
    body.innerHTML = `
      ${message ? `<p>${esc(message)}</p>` : ''}
      <div class="row-actions end">
        <button class="btn btn-ghost" data-no>${esc(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger-ghost' : 'btn-primary'}" data-yes>${esc(okText)}</button>
      </div>`;
    const s = openSheet({ title: esc(title), body, onClose: () => resolve(result) });
    body.querySelector('[data-no]').onclick = () => s.close();
    body.querySelector('[data-yes]').onclick = () => { result = true; s.close(); };
    setTimeout(() => body.querySelector('[data-yes]').focus(), 50);
  });
}

// ---------- formatting ----------
export function fmtDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return tr('{s} с', { s });
  const m = Math.floor(s / 60);
  if (m < 60) return tr('{m} мин {s} с', { m, s: String(s % 60).padStart(2, '0') });
  const h = Math.floor(m / 60);
  return tr('{h} ч {m} мин', { h, m: m % 60 });
}

export function fmtDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const day = 864e5;
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(now) - startOf(d)) / day);
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  if (diff === 0) return tr('сегодня, {time}', { time });
  if (diff === 1) return tr('вчера, {time}', { time });
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (uiLang() === 'kk') return `${n} ${tr(one)}`;
  if (a > 10 && a < 20) return `${n} ${many}`;
  if (b > 1 && b < 5) return `${n} ${few}`;
  if (b === 1) return `${n} ${one}`;
  return `${n} ${many}`;
}

export const pct = (x) => `${Math.round((x || 0) * 100)}%`;

export function vibrate(ms = 30) {
  try { navigator.vibrate?.(ms); } catch {}
}

export function shuffle(arr, rnd = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// deterministic PRNG (mulberry32) seeded from a string
export function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ringHTML(value, label) {
  const r = 24;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(1, value || 0)));
  return `<div class="ring"><svg viewBox="0 0 56 56"><circle class="track" cx="28" cy="28" r="${r}"/><circle class="val" cx="28" cy="28" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg><b>${label ?? pct(value)}</b></div>`;
}

export function confetti() {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#5ac8fa', '#007aff', '#af52de', '#ff2d55'];
  let html = '';
  for (let i = 0; i < 90; i++) {
    const dur = 2 + Math.random() * 1.8;
    html += `<i style="left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-duration:${dur}s;animation-delay:${Math.random() * .4}s;--dx:${(Math.random() - .5) * 200}px;--rot:${Math.random() * 900 - 450}deg;width:${6 + Math.random() * 7}px"></i>`;
  }
  box.innerHTML = html;
  document.body.append(box);
  setTimeout(() => box.remove(), 4500);
}
