// Playback on the main thread. Kazakh synthesis runs in tts-worker.js.
import { toast } from './ui.js';
import { t as tr } from './i18n.js';
import { pauseReadingMusic, primeReadingMusic, startReadingMusic, stopReadingMusic } from './music.js';

const MAX_CHUNK_CHARS = 400;
const BROWSER_RATE = 0.92;
const PLAYBACK_POLL_MS = 80;
const PREFETCH = 1;

let generation = 0;
let notify = null;
let paused = false;
let audioCtx = null;
let nextAt = 0;
let sources = [];
let cues = [];
let cueTimer = null;
let worker = null;
let synthSeq = 0;
const pendingSynth = new Map();
let browserUtterance = null;

const stale = (my) => my !== generation;
const isAbort = (err) => err?.name === 'AbortError';

function abortErr() {
  return new DOMException('aborted', 'AbortError');
}

function phraseRanges(text) {
  const cuts = [];
  let from = 0;
  for (const match of text.matchAll(/\n+|(?<=[.!?…])\s+/g)) {
    cuts.push([from, match.index]);
    from = match.index + match[0].length;
  }
  cuts.push([from, text.length]);
  const ranges = [];
  for (const [start, end] of cuts) addRange(text, start, end, ranges);
  return ranges;
}

function addRange(text, start, end, out) {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(text[from])) from += 1;
  while (to > from && /\s/.test(text[to - 1])) to -= 1;
  if (from >= to) return;
  if (to - from <= MAX_CHUNK_CHARS) {
    out.push({ text: text.slice(from, to), start: from, end: to });
    return;
  }
  let cut = text.lastIndexOf(' ', from + MAX_CHUNK_CHARS);
  if (cut <= from) cut = Math.min(to, from + MAX_CHUNK_CHARS);
  addRange(text, from, cut, out);
  addRange(text, cut, to, out);
}

function openAudio() {
  if (!audioCtx || audioCtx.state === 'closed') audioCtx = new AudioContext();
  if (!paused) audioCtx.resume().catch((err) => console.error(err));
}

function clearCues() {
  cues = [];
  if (cueTimer) { clearTimeout(cueTimer); cueTimer = null; }
}

function haltAudio() {
  for (const src of sources) {
    try { src.stop(); } catch (err) { console.error(err); }
  }
  sources = [];
  nextAt = 0;
  clearCues();
  paused = false;
  if (audioCtx?.state === 'suspended') audioCtx.resume().catch((err) => console.error(err));
}

function armCues(my, onState) {
  if (cueTimer) return;
  const tick = () => {
    cueTimer = null;
    if (stale(my) || !audioCtx) return;
    while (cues.length && audioCtx.currentTime >= cues[0].at - 0.03) {
      const cue = cues.shift();
      if (!stale(my)) onState?.({ phase: paused ? 'paused' : 'speaking', phrase: cue.phrase });
    }
    if (cues.length && !stale(my)) cueTimer = setTimeout(tick, PLAYBACK_POLL_MS);
  };
  tick();
}

function enqueue(pcm, sampleRate, my, phrase, onState) {
  if (stale(my) || !audioCtx || !pcm?.length) return 0;
  const samples = pcm instanceof Float32Array ? pcm : Float32Array.from(pcm);
  const buffer = audioCtx.createBuffer(1, samples.length, sampleRate);
  buffer.getChannelData(0).set(samples);
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  src.connect(audioCtx.destination);
  const start = Math.max(audioCtx.currentTime + 0.05, nextAt);
  src.start(start);
  nextAt = start + buffer.duration;
  sources.push(src);
  src.onended = () => { sources = sources.filter((item) => item !== src); };
  cues.push({ at: start, phrase });
  armCues(my, onState);
  return nextAt;
}

function waitUntil(until, my) {
  return new Promise((resolve) => {
    const tick = () => {
      if (stale(my) || !audioCtx || audioCtx.currentTime >= until - 0.05) { resolve(); return; }
      setTimeout(tick, PLAYBACK_POLL_MS);
    };
    tick();
  });
}

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./tts-worker.js', import.meta.url));
  worker.onmessage = (ev) => {
    const msg = ev.data || {};
    const job = pendingSynth.get(msg.id);
    if (msg.cmd === 'progress') {
      job?.onProgress?.(msg.progress);
      return;
    }
    if (!job) return;
    pendingSynth.delete(msg.id);
    if (msg.cmd === 'audio') job.resolve(msg);
    else job.reject(new Error(msg.message || 'tts failed'));
  };
  worker.onerror = (ev) => {
    console.error(ev.message || ev);
    const err = new Error(ev.message || 'tts worker failed');
    for (const job of pendingSynth.values()) job.reject(err);
    pendingSynth.clear();
  };
  return worker;
}

function cancelWorker() {
  if (!worker) return;
  worker.postMessage({ cmd: 'cancel' });
  const err = abortErr();
  for (const job of pendingSynth.values()) job.reject(err);
  pendingSynth.clear();
}

function requestSynth(text, onProgress) {
  const id = ++synthSeq;
  return new Promise((resolve, reject) => {
    pendingSynth.set(id, { resolve, reject, onProgress });
    ensureWorker().postMessage({ cmd: 'synth', id, text });
  });
}

async function speakPiper(text, my, onState) {
  const parts = phraseRanges(text);
  if (!parts.length) {
    if (!stale(my)) onState?.({ phase: 'idle' });
    return;
  }
  onState?.({ phase: 'preparing' });
  let started = false;
  let endAt = 0;
  let cursor = 0;
  const inFlight = [];
  const reportProgress = (progress) => {
    if (!stale(my)) onState?.({ phase: 'loading', progress });
  };
  const launch = () => {
    while (inFlight.length < PREFETCH && cursor < parts.length && !stale(my)) {
      const part = parts[cursor];
      cursor += 1;
      const progress = started ? null : reportProgress;
      inFlight.push(requestSynth(part.text, progress).then(
        (msg) => ({ part, msg }),
        (err) => ({ part, err }),
      ));
    }
  };
  launch();
  try {
    while (inFlight.length && !stale(my)) {
      const item = await inFlight.shift();
      if (stale(my)) return;
      if (item.err) {
        if (isAbort(item.err)) return;
        item.err.played = started;
        throw item.err;
      }
      launch();
      if (!item.msg.pcm?.length) continue;
      endAt = enqueue(item.msg.pcm, item.msg.sampleRate, my, item.part, onState);
      if (!started && endAt) {
        started = true;
        onState?.({ phase: paused ? 'paused' : 'speaking' });
      }
    }
  } catch (err) {
    if (stale(my) || isAbort(err)) return;
    err.played = err.played || started;
    throw err;
  }
  if (stale(my)) return;
  if (!started) throw new Error('no kazakh audio');
  await waitUntil(endAt, my);
  if (!stale(my)) onState?.({ phase: 'idle' });
}

function boundaryPhrase(text, index, length) {
  if (length > 1) return { start: index, end: index + length };
  let end = index;
  while (end < text.length && !/\s/.test(text[end])) end += 1;
  if (end === index) end = Math.min(text.length, index + 1);
  return { start: index, end };
}

function cancelBrowser() {
  browserUtterance = null;
  if (!('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); } catch (err) { console.error(err); }
}

function speakBrowser(text, lang, my, onState) {
  if (!('speechSynthesis' in window) || !text.trim()) {
    if (!stale(my)) onState?.({ phase: 'idle' });
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    browserUtterance = utterance;
    utterance.lang = lang;
    utterance.rate = BROWSER_RATE;
    const finish = (failed) => {
      if (browserUtterance === utterance) browserUtterance = null;
      if (failed) console.error(failed);
      if (!stale(my)) onState?.({ phase: 'idle' });
      resolve();
    };
    utterance.onstart = () => { if (!stale(my)) onState?.({ phase: 'speaking' }); };
    utterance.onboundary = (ev) => {
      if (stale(my) || typeof ev.charIndex !== 'number') return;
      onState?.({ phase: paused ? 'paused' : 'speaking', phrase: boundaryPhrase(text, ev.charIndex, ev.charLength) });
    };
    utterance.onend = () => finish();
    utterance.onerror = (ev) => {
      if (stale(my) || ev.error === 'canceled' || ev.error === 'interrupted') { resolve(); return; }
      finish(ev.error || ev);
    };
    try {
      speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    } catch (err) {
      finish(err);
    }
  });
}

function handleSpeakError(err, text, lang, my, onState) {
  if (stale(my) || isAbort(err)) return;
  console.error(err);
  if (lang !== 'kk-KZ') {
    onState?.({ phase: 'idle' });
    return;
  }
  toast(tr('Не удалось озвучить по-казахски'));
  if (err.played) {
    onState?.({ phase: 'idle' });
    return;
  }
  return speakBrowser(text, lang, my, onState);
}

function syncMusic(phase) {
  if (phase === 'speaking') startReadingMusic();
  else if (phase === 'paused') pauseReadingMusic();
  else if (phase === 'idle') stopReadingMusic();
}

export function stopSpeak() {
  generation += 1;
  cancelWorker();
  haltAudio();
  cancelBrowser();
  stopReadingMusic();
  const done = notify;
  notify = null;
  done?.({ phase: 'idle' });
}

export function pauseSpeak() {
  if (paused) return;
  paused = true;
  if (audioCtx?.state === 'running') audioCtx.suspend().catch((err) => console.error(err));
  if (browserUtterance) {
    try { speechSynthesis.pause(); } catch (err) { console.error(err); }
  }
  pauseReadingMusic();
  notify?.({ phase: 'paused' });
}

export function resumeSpeak() {
  if (!paused) return;
  paused = false;
  if (audioCtx?.state === 'suspended') audioCtx.resume().catch((err) => console.error(err));
  if (browserUtterance) {
    try { speechSynthesis.resume(); } catch (err) { console.error(err); }
  }
  startReadingMusic();
  notify?.({ phase: 'speaking' });
}

export function speak(text, { lang = 'ru-RU', onState } = {}) {
  stopSpeak();
  const my = generation;
  const report = (state) => {
    syncMusic(state.phase);
    onState?.(state);
  };
  notify = report;
  paused = false;
  primeReadingMusic();
  if (lang === 'kk-KZ') openAudio();
  const task = lang === 'kk-KZ'
    ? speakPiper(text, my, report)
    : speakBrowser(text, lang, my, report);
  return task.catch((err) => handleSpeakError(err, text, lang, my, report));
}
