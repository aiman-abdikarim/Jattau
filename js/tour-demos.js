// Looping mini-animations shown inside tour cards. Each mount function fills the element and returns a cleanup.
// State changes are driven by timers; the motion itself is CSS (see "tour" in styles.css).
import { esc } from './ui.js';
import { t as tr, uiLang } from './i18n.js';
import { MODES, LEVELS } from './modes.js';

const LEVEL_STEP_MS = 1900;
const AUTO_STEP_MS = 2200;
const WORD_STAGGER_MS = 45;
const HINTED_FROM_LEVEL = 2;

/** Hint states of a demo word: `e` is its emoji, `h` the first level where it is hidden. */
const LINES = Object.freeze({
  ru: [
    { w: 'У', h: 4 },
    { w: 'лукоморья', e: '🌊' },
    { w: 'дуб', e: '🌳' },
    { w: 'зелёный,', h: 3 },
    { w: 'златая', h: 4 },
    { w: 'цепь', e: '⛓️' },
    { w: 'на', h: 4 },
    { w: 'дубе', h: 3 },
    { w: 'том' },
  ],
  kk: [
    { w: 'Қараңғы', h: 3 },
    { w: 'түнде', e: '🌙' },
    { w: 'тау', e: '⛰️' },
    { w: 'қалғып,', h: 4 },
    { w: 'ұйқыға', e: '😴' },
    { w: 'кетер', h: 3 },
    { w: 'балбырап' },
  ],
});

/** Sentence for the "tap a word" demo: the word between `before` and `after` gets replaced. */
const TAP_LINES = Object.freeze({
  ru: { before: 'У лукоморья', word: 'дуб', after: 'зелёный', picks: ['🌳', '🍃', '🌲'] },
  kk: { before: 'Қараңғы түнде', word: 'тау', after: 'қалғып', picks: ['⛰️', '🏔️', '🌄'] },
});

const CURSOR_SVG = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 3l14 8-6.2 1.6L10 19z" fill="#fff" stroke="#1c1c1e" stroke-width="1.6" stroke-linejoin="round"/></svg>';

const demoLang = () => (uiLang() === 'kk' ? 'kk' : 'ru');

/**
 * Reader levels: words turn into emoji at level 2, then more and more of them hide.
 * @param {HTMLElement} el
 * @returns {() => void} cleanup
 */
export function mountLevelsDemo(el) {
  el.innerHTML = `
    <div class="demo-levels" data-level="1">
      <div class="demo-chip"><b></b><span></span></div>
      <p class="demo-line">${wordsHTML(LINES[demoLang()])}</p>
      <div class="demo-steps">${'<i></i>'.repeat(LEVELS.length)}</div>
    </div>`;
  const box = el.querySelector('.demo-levels');
  let level = 1;
  const show = () => paintLevel(box, level);
  show();
  const timer = setInterval(() => {
    level = (level % LEVELS.length) + 1;
    show();
  }, LEVEL_STEP_MS);
  return () => clearInterval(timer);
}

function paintLevel(box, level) {
  const mode = MODES[LEVELS[level - 1]];
  box.dataset.level = String(level);
  box.classList.toggle('is-hinted', level >= HINTED_FROM_LEVEL);
  const chip = box.querySelector('.demo-chip');
  chip.innerHTML = `<b>${level}</b><span>${esc(mode.name)}</span>`;
  box.querySelectorAll('.demo-steps i').forEach((bar, i) => bar.classList.toggle('on', i < level));
}

/**
 * Editor markup: a cursor taps a word, picks an emoji from a popup and the word becomes a hint.
 * Pure CSS loop, so there is nothing to clean up.
 * @param {HTMLElement} el
 */
export function mountTapDemo(el) {
  const line = TAP_LINES[demoLang()];
  const picks = line.picks.map((emoji) => `<i>${emoji}</i>`).join('');
  el.innerHTML = `
    <div class="demo-tap">
      <p class="demo-line">${esc(line.before)}
        <span class="demo-target">
          <span class="dt-word">${esc(line.word)}</span>
          <span class="dt-emoji">${line.picks[0]}<small>${esc(line.word)}</small></span>
          <span class="dt-ripple"></span>
          <span class="dt-picker">${picks}</span>
          <span class="demo-cursor">${CURSOR_SVG}</span>
        </span>
        ${esc(line.after)}</p>
    </div>`;
}

/**
 * Editor auto-replace: a shimmer sweeps over the text and key words flip into emoji.
 * @param {HTMLElement} el
 * @returns {() => void} cleanup
 */
export function mountAutoDemo(el) {
  el.innerHTML = `
    <div class="demo-auto">
      <span class="demo-auto-btn">✨ ${esc(tr('Авто-замена'))}</span>
      <p class="demo-line">${wordsHTML(LINES[demoLang()])}</p>
    </div>`;
  const box = el.querySelector('.demo-auto');
  const timer = setInterval(() => box.classList.toggle('is-hinted'), AUTO_STEP_MS);
  return () => clearInterval(timer);
}

function wordsHTML(words) {
  return words.map((word, i) => {
    const emoji = word.e ? `<span class="dw-emoji">${word.e}</span>` : '';
    const attrs = `${word.e ? ' data-e' : ''}${word.h ? ` data-h="${word.h}"` : ''}`;
    return `<span class="dw"${attrs} style="--d:${i * WORD_STAGGER_MS}ms"><span class="dw-word">${esc(word.w)}</span>${emoji}</span>`;
  }).join(' ');
}
