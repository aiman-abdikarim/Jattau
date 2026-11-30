// Text tokenization and rendering helpers.
import { esc } from './ui.js';

const WORD_RE = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

export function tokenize(content = '') {
  const tokens = [];
  let last = 0;
  for (const m of content.matchAll(WORD_RE)) {
    if (m.index > last) tokens.push({ t: 'sep', v: content.slice(last, m.index) });
    tokens.push({ t: 'word', v: m[0] });
    last = m.index + m[0].length;
  }
  if (last < content.length) tokens.push({ t: 'sep', v: content.slice(last) });
  tokens.forEach((t, i) => (t.i = i));
  return tokens;
}

export const norm = (w) => String(w ?? '').toLowerCase().replace(/ё/g, 'е').trim();

export const wordTokens = (tokens) => tokens.filter((t) => t.t === 'word');

const STOP = new Set(`и в во не что он на я с со как а то все всё она так его но да ты к у же вы за бы по только ее её мне было вот от меня еще ещё нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее неё сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это эта свой своей своих который которая которые мое моё твой твоя наш ваш весь вся очень лишь пусть the a an and or of to in is are was were be been it its that this with for on as at by from his her their they them he she we you i me my our your not but so if then than there here what which who whom will would can could should do does did have has had
және мен бен пен да де та те ол бұл сол осы мына анау біз сіз сен олар оның менің сенің біздің сіздің олардың өз өзі өзім өзің бар жоқ емес еді екен үшін сияқты секілді деп деді бір әр барлық бәрі көп аз қандай қалай неге неліктен кім не қашан қайда қайдан тағы енді әлі ғана ма ме ба бе па пе ғой қой болып болды болады болса бол дейін кейін арқылы туралы сондықтан бірақ немесе яғни әрі ал егер онда мұнда сонда ешкім ештеңе тек өте ең мені сені оны бізді сізді оларды маған саған оған бізге сізге оларға менде сенде онда`.split(/\s+/));

// 'kk' | 'ru' | 'en' — dominant language of a text
export function textLang(text) {
  const s = String(text);
  if ((s.match(/[әғқңөұүһі]/gi) || []).length >= Math.max(2, s.length * 0.005)) return 'kk';
  if (/[а-яё]/i.test(s)) return 'ru';
  return 'en';
}

export const isStopWord = (w) => STOP.has(norm(w));

// Keep marks attached to the same word occurrences after the text is edited.
export function remapMarks(oldContent, marks, newContent) {
  if (oldContent === newContent) return { ...(marks || {}) };
  const keyOf = (toks) => {
    const seen = {};
    const map = {};
    for (const t of toks) {
      if (t.t !== 'word') continue;
      const n = norm(t.v);
      seen[n] = (seen[n] || 0) + 1;
      map[t.i] = `${n}#${seen[n]}`;
    }
    return map;
  };
  const oldKeys = keyOf(tokenize(oldContent));
  const newKeys = keyOf(tokenize(newContent));
  const inv = {};
  for (const [i, k] of Object.entries(newKeys)) inv[k] = +i;
  const out = {};
  for (const [i, m] of Object.entries(marks || {})) {
    const k = oldKeys[i];
    if (k && inv[k] !== undefined) out[inv[k]] = m;
  }
  return out;
}

export const sepHTML = (s) => esc(s).replace(/\n/g, '<br>');

export function textHTML(tokens, wordFn) {
  return tokens.map((t) => (t.t === 'word' ? wordFn(t) : sepHTML(t.v))).join('');
}

export function blankHTML(word) {
  return `<span class="hint-blank" style="--len:${Math.min(12, String(word).length)}"></span>`;
}

export function hintHTML(mark, word) {
  if (!mark) return esc(word);
  if (mark.type === 'emoji') return `<span class="hint-emoji">${esc(mark.value)}</span>`;
  if (mark.type === 'image')
    return `<img class="hint-img" src="${esc(mark.value)}" alt="" loading="lazy" draggable="false" referrerpolicy="no-referrer">`;
  return blankHTML(word);
}

// Short preview with hints rendered inline (used in lists).
export function previewHTML(text, maxWords = 26) {
  const tokens = tokenize(text.content);
  const marks = text.marks || {};
  let words = 0;
  let out = '';
  for (const t of tokens) {
    if (t.t === 'word') {
      if (words >= maxWords) { out += '…'; break; }
      words++;
      out += marks[t.i] ? hintHTML(marks[t.i], t.v) : esc(t.v);
    } else {
      out += esc(t.v.replace(/\n+/g, ' '));
    }
  }
  return out;
}

// Group word indices into sentence-like chunks (for the "build" game).
export function makeChunks(tokens) {
  const sents = [];
  let cur = [];
  for (const t of tokens) {
    if (t.t === 'word') cur.push(t.i);
    else if (/[.!?…;:\n—]/.test(t.v) && cur.length) { sents.push(cur); cur = []; }
  }
  if (cur.length) sents.push(cur);
  const out = [];
  for (const s of sents) {
    if (s.length <= 9) { out.push(s); continue; }
    const n = Math.ceil(s.length / 8);
    const size = Math.ceil(s.length / n);
    for (let j = 0; j < s.length; j += size) out.push(s.slice(j, j + size));
  }
  const res = [];
  for (const ch of out) {
    if (ch.length < 2 && res.length) res[res.length - 1].push(...ch);
    else res.push(ch);
  }
  if (res.length > 1 && res[0].length < 2) { res[1].unshift(...res[0]); res.shift(); }
  return res;
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

export function speechLang(text) {
  if (/[әғқңөұүһі]/i.test(text)) return 'kk-KZ';
  if (/[а-яё]/i.test(text)) return 'ru-RU';
  return 'en-US';
}
