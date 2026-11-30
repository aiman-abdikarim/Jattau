// Short UI sounds for interactive play. Synthesized in the browser — no audio files.
const STORAGE_KEY = 'jattau.sfx';
const MASTER_GAIN = 0.22;
const REPEAT_GAP_MS = 70;
const PENTATONIC = [392, 440, 494, 523.25, 587.33, 659.25, 783.99];

let enabled = readEnabled();
let audioCtx = null;
let master = null;
let audioFailed = false;
let lastName = '';
let lastAt = 0;

function readEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '0';
  } catch (e) {
    console.error(e);
    return true;
  }
}

export function sfxEnabled() {
  return enabled;
}

export function toggleSfx() {
  enabled = !enabled;
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch (e) {
    console.error(e);
  }
  if (master && audioCtx) {
    master.gain.cancelScheduledValues(audioCtx.currentTime);
    master.gain.setValueAtTime(enabled ? MASTER_GAIN : 0.0001, audioCtx.currentTime);
  }
  return enabled;
}

function context() {
  if (audioFailed) return null;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      audioCtx = new Ctx();
      master = audioCtx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch((e) => console.error(e));
    return audioCtx;
  } catch (e) {
    console.error(e);
    audioFailed = true;
    return null;
  }
}

function tone({ freq, dur = 0.12, type = 'sine', gain = 0.35, delay = 0, slide = 0 }) {
  const ctx = context();
  if (!ctx || !master) return;
  try {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide) osc.frequency.linearRampToValueAtTime(Math.max(40, freq + slide), start + dur);
    const attack = Math.min(0.015, dur * 0.3);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp);
    amp.connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  } catch (e) {
    console.error(e);
  }
}

function chime(base) {
  tone({ freq: base, dur: 0.11, type: 'sine', gain: 0.34 });
  tone({ freq: base * 1.26, dur: 0.16, type: 'triangle', gain: 0.25, delay: 0.07 });
}

function rising(notes, step, dur) {
  notes.forEach((freq, i) => tone({ freq, dur, type: 'triangle', gain: 0.24, delay: i * step }));
}

function allow(name) {
  const now = performance.now();
  if (name === lastName && now - lastAt < REPEAT_GAP_MS) return false;
  lastName = name;
  lastAt = now;
  return true;
}

const PLAY = {
  tap() { tone({ freq: 680, dur: 0.06, type: 'triangle', gain: 0.22 }); },
  hide() { tone({ freq: 440, dur: 0.07, type: 'sine', gain: 0.14, slide: -160 }); },
  show() { tone({ freq: 280, dur: 0.18, type: 'sine', gain: 0.14, slide: 360 }); },
  cover() { tone({ freq: 640, dur: 0.16, type: 'sine', gain: 0.12, slide: -280 }); },
  ok(combo) {
    const step = Math.max(0, Math.min(6, combo));
    chime(523.25 * (2 ** (step / 12)));
    if (step >= 3) tone({ freq: 523.25 * (2 ** ((step + 7) / 12)), dur: 0.14, type: 'triangle', gain: 0.16, delay: 0.14 });
  },
  almost() {
    tone({ freq: 440, dur: 0.09, type: 'sine', gain: 0.24 });
    tone({ freq: 554.37, dur: 0.13, type: 'triangle', gain: 0.18, delay: 0.08 });
  },
  bad() {
    tone({ freq: 220, dur: 0.12, type: 'triangle', gain: 0.22, slide: -70 });
    tone({ freq: 164.81, dur: 0.14, type: 'sine', gain: 0.12, delay: 0.04 });
  },
  hint() { tone({ freq: 880, dur: 0.08, type: 'sine', gain: 0.16 }); },
  place(index) {
    tone({ freq: PENTATONIC[Math.max(0, index) % PENTATONIC.length], dur: 0.07, type: 'triangle', gain: 0.26 });
  },
  chunk() { rising([523.25, 659.25, 783.99], 0.07, 0.12); },
  meh() { tone({ freq: 349.23, dur: 0.18, type: 'sine', gain: 0.14 }); },
  mild() {
    tone({ freq: 523.25, dur: 0.12, type: 'sine', gain: 0.18 });
    tone({ freq: 659.25, dur: 0.16, type: 'triangle', gain: 0.16, delay: 0.1 });
  },
  good() { rising([523.25, 659.25, 783.99], 0.08, 0.14); },
  win() { rising([523.25, 659.25, 783.99, 1046.5], 0.09, 0.16); },
  record() {
    tone({ freq: 1174.7, dur: 0.1, type: 'triangle', gain: 0.16, delay: 0.42 });
    tone({ freq: 1567.98, dur: 0.18, type: 'sine', gain: 0.14, delay: 0.52 });
  },
};

export function playSfx(name, extra = 0) {
  if (!enabled || !allow(name)) return;
  PLAY[name]?.(extra);
}
