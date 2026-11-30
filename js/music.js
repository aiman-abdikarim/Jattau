// Background beds under read-aloud. Synthesized in the browser — no audio files.
const STORAGE_KEY = 'jattau.bed';
const FADE_SEC = 1.2;
const STOP_FADE_SEC = 0.45;
const CHORD_SEC = 9;
const CHORD_STEP_SEC = 6.4;
const ATTACK_SEC = 2.1;
const RELEASE_SEC = 2.6;
const MELODY_SEC = 4.2;
const MELODY_DELAY_SEC = 1.5;
const LOOKAHEAD_SEC = 3;
const PUMP_MS = 500;
const PREVIEW_MS = 2800;
const LOWPASS_HZ = 1100;
const LFO_HZ = 0.055;
const LFO_DEPTH = 0.03;

const CHORDS = [
  [130.81, 164.81, 196.0, 261.63],
  [110.0, 164.81, 220.0, 329.63],
  [87.31, 130.81, 174.61, 261.63],
  [98.0, 146.83, 196.0, 293.66],
];
const CHORD_GAINS = [0.2, 0.11, 0.08, 0.055];
const MELODY = [392.0, 329.63, 349.23, 392.0, 329.63, 293.66, 349.23, 261.63];
const MELODY_GAIN = 0.05;
const BED_GAIN = { calm: 0.09, rain: 0.045, fire: 0.22, forest: 0.14, river: 0.15 };

export const READING_BEDS = [
  { id: 'off', name: 'Без фона' },
  { id: 'calm', name: 'Спокойная' },
  { id: 'rain', name: 'Дождь' },
  { id: 'fire', name: 'Костёр' },
  { id: 'forest', name: 'Лес' },
  { id: 'river', name: 'Река' },
];

let ctx = null;
let master = null;
let noise = null;
let active = null;
let wanted = false;
let held = false;
let previewTimer = null;
let bedId = readBed();

function readBed() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return READING_BEDS.some((bed) => bed.id === saved) ? saved : 'calm';
  } catch (err) {
    console.error(err);
    return 'calm';
  }
}

function saveBed(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch (err) {
    console.error(err);
  }
}

function context() {
  if (ctx) return ctx;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return null;
  ctx = new Audio();
  master = ctx.createGain();
  master.gain.value = 1;
  master.connect(ctx.destination);
  const lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  lfo.frequency.value = LFO_HZ;
  depth.gain.value = LFO_DEPTH;
  lfo.connect(depth);
  depth.connect(master.gain);
  lfo.start();
  return ctx;
}

function noiseBuffer() {
  if (noise) return noise;
  const length = ctx.sampleRate * 2;
  noise = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return noise;
}

function stopNode(node) {
  try {
    node.stop();
  } catch (err) {
    if (err?.name !== 'InvalidStateError') console.error(err);
  }
}

function clearPreview() {
  clearTimeout(previewTimer);
  previewTimer = null;
}

function tone(bed, freq, when, dur, peak, type) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const attackEnd = when + Math.min(ATTACK_SEC, dur * 0.45);
  const end = when + dur;
  const releaseAt = Math.min(end - 0.05, Math.max(attackEnd + 0.05, end - RELEASE_SEC));
  osc.type = type;
  osc.frequency.setValueAtTime(freq, when);
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(peak, attackEnd);
  amp.gain.setValueAtTime(peak, releaseAt);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(amp);
  amp.connect(bed.filter);
  osc.start(when);
  osc.stop(when + dur + 0.05);
  bed.oscs.push(osc);
}

function scheduleCalm(bed) {
  const horizon = ctx.currentTime + LOOKAHEAD_SEC;
  while (bed === active && bed.nextAt < horizon) {
    const chord = CHORDS[bed.chordIndex % CHORDS.length];
    chord.forEach((freq, index) => {
      tone(bed, freq, bed.nextAt, CHORD_SEC, CHORD_GAINS[index], index === 0 ? 'sine' : 'triangle');
    });
    tone(bed, MELODY[bed.chordIndex % MELODY.length], bed.nextAt + MELODY_DELAY_SEC, MELODY_SEC, MELODY_GAIN, 'sine');
    bed.chordIndex += 1;
    bed.nextAt += CHORD_STEP_SEC;
  }
}

function loopNoise(bed, { when, type, freq, q, gain }) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  src.buffer = noiseBuffer();
  src.loop = true;
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  amp.gain.value = gain;
  src.connect(filter);
  filter.connect(amp);
  amp.connect(bed.gain);
  src.start(when);
  bed.oscs.push(src);
  return { filter, amp };
}

function burst(bed, when, dur, freq, q, peak) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  src.buffer = noiseBuffer();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  amp.gain.setValueAtTime(peak, when);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(bed.gain);
  src.start(when, Math.random() * 1.5, dur);
  src.stop(when + dur + 0.02);
  bed.oscs.push(src);
  src.onended = () => { bed.oscs = bed.oscs.filter((node) => node !== src); };
}

function startRain(bed, now) {
  loopNoise(bed, { when: now, type: 'highpass', freq: 900, q: 0.4, gain: 0.55 });
  const body = loopNoise(bed, { when: now, type: 'bandpass', freq: 1800, q: 0.5, gain: 0.28 });
  const lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  lfo.frequency.value = 0.08;
  depth.gain.value = 500;
  lfo.connect(depth);
  depth.connect(body.filter.frequency);
  lfo.start(now);
  bed.oscs.push(lfo);
  bed.nextEvent = now + 0.3;
}

function stepRain(bed) {
  const horizon = ctx.currentTime + 0.8;
  while (bed === active && bed.nextEvent < horizon) {
    burst(bed, bed.nextEvent, 0.05 + Math.random() * 0.06, 3000 + Math.random() * 3500, 5, 0.12 + Math.random() * 0.2);
    bed.nextEvent += 0.28 + Math.random() * 0.85;
  }
}

function startFire(bed, now) {
  loopNoise(bed, { when: now, type: 'lowpass', freq: 180, q: 0.6, gain: 0.7 });
  bed.nextEvent = now + 0.12;
}

function stepFire(bed) {
  const horizon = ctx.currentTime + 0.6;
  while (bed === active && bed.nextEvent < horizon) {
    const pop = Math.random() < 0.18;
    burst(
      bed,
      bed.nextEvent,
      pop ? 0.09 : 0.035 + Math.random() * 0.04,
      pop ? 500 + Math.random() * 400 : 1400 + Math.random() * 1800,
      pop ? 1.2 : 3,
      pop ? 0.45 : 0.12 + Math.random() * 0.2,
    );
    bed.nextEvent += 0.06 + Math.random() * 0.16;
  }
}

function startForest(bed, now) {
  const wind = loopNoise(bed, { when: now, type: 'lowpass', freq: 520, q: 0.4, gain: 0.7 });
  const lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  lfo.frequency.value = 0.09;
  depth.gain.value = 0.22;
  lfo.connect(depth);
  depth.connect(wind.amp.gain);
  lfo.start(now);
  bed.oscs.push(lfo);
  bed.nextEvent = now + 1.2;
}

function chirp(bed, when) {
  const base = 980 + Math.random() * 700;
  [0, 0.16].forEach((delay, index) => {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const at = when + delay;
    const dur = index === 0 ? 0.14 : 0.2;
    const freq = base * (index === 0 ? 1 : 1.2);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, at + dur);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(index === 0 ? 0.16 : 0.1, at + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(amp);
    amp.connect(bed.gain);
    osc.start(at);
    osc.stop(at + dur + 0.02);
    bed.oscs.push(osc);
  });
}

function stepForest(bed) {
  if (bed !== active || bed.nextEvent > ctx.currentTime + 1.5) return;
  chirp(bed, bed.nextEvent);
  bed.nextEvent += 2.6 + Math.random() * 3.4;
}

function startRiver(bed, now) {
  loopNoise(bed, { when: now, type: 'lowpass', freq: 640, q: 0.5, gain: 0.62 });
  const top = loopNoise(bed, { when: now, type: 'bandpass', freq: 1100, q: 0.4, gain: 0.22 });
  const lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  lfo.frequency.value = 0.13;
  depth.gain.value = 180;
  lfo.connect(depth);
  depth.connect(top.filter.frequency);
  lfo.start(now);
  bed.oscs.push(lfo);
}

const START = { calm: scheduleCalm, rain: startRain, fire: startFire, forest: startForest, river: startRiver };
const STEP = { calm: scheduleCalm, rain: stepRain, fire: stepFire, forest: stepForest };

function pump(bed) {
  if (bed !== active) return;
  STEP[bed.kind]?.(bed);
  bed.timer = setTimeout(() => pump(bed), PUMP_MS);
}

function buildBed(kind, now) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(BED_GAIN[kind], now + FADE_SEC);
  gain.connect(master);
  const bed = { kind, gain, oscs: [], timer: null, nextAt: now + 0.08, nextEvent: now, chordIndex: 0 };
  if (kind === 'calm') {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = LOWPASS_HZ;
    filter.Q.value = 0.5;
    filter.connect(gain);
    bed.filter = filter;
  }
  return bed;
}

function startBed() {
  const audio = context();
  if (!audio || bedId === 'off' || active) return;
  if (audio.state === 'suspended') audio.resume().catch((err) => console.error(err));
  const bed = buildBed(bedId, audio.currentTime);
  active = bed;
  START[bedId]?.(bed, audio.currentTime);
  if (STEP[bedId] || bedId === 'calm') pump(bed);
}

function dropBed() {
  const bed = active;
  active = null;
  if (!bed) return;
  clearTimeout(bed.timer);
  for (const node of bed.oscs) stopNode(node);
  try { bed.gain.disconnect(); } catch (err) { console.error(err); }
}

function fadeBed() {
  const bed = active;
  active = null;
  if (!bed || !ctx) return;
  clearTimeout(bed.timer);
  const now = ctx.currentTime;
  try {
    bed.gain.gain.cancelScheduledValues(now);
    bed.gain.gain.setValueAtTime(bed.gain.gain.value, now);
    bed.gain.gain.linearRampToValueAtTime(0.0001, now + STOP_FADE_SEC);
  } catch (err) {
    console.error(err);
  }
  setTimeout(() => {
    for (const node of bed.oscs) stopNode(node);
    try { bed.gain.disconnect(); } catch (err) { console.error(err); }
    if (!active && ctx?.state === 'running' && (!wanted || bedId === 'off')) {
      ctx.suspend().catch((err) => console.error(err));
    }
  }, STOP_FADE_SEC * 1000 + 40);
  if (ctx.state === 'suspended') ctx.resume().catch((err) => console.error(err));
}

function previewBed() {
  clearPreview();
  if (bedId === 'off') {
    fadeBed();
    return;
  }
  fadeBed();
  startBed();
  previewTimer = setTimeout(() => {
    previewTimer = null;
    if (!wanted) fadeBed();
  }, PREVIEW_MS);
}

export function readingBed() {
  return bedId;
}

export function setReadingBed(id) {
  if (!READING_BEDS.some((bed) => bed.id === id) || id === bedId) return bedId;
  bedId = id;
  saveBed(id);
  if (!wanted) {
    previewBed();
    return bedId;
  }
  if (held) {
    dropBed();
    return bedId;
  }
  fadeBed();
  if (id !== 'off') startBed();
  return bedId;
}

export function primeReadingMusic() {
  const audio = context();
  if (!audio) return;
  if (audio.state === 'suspended') audio.resume().catch((err) => console.error(err));
}

export function startReadingMusic() {
  clearPreview();
  wanted = true;
  held = false;
  if (bedId === 'off') return;
  const audio = context();
  if (!audio) return;
  if (audio.state === 'suspended') audio.resume().catch((err) => console.error(err));
  if (active) return;
  startBed();
}

export function pauseReadingMusic() {
  held = true;
  if (!active || !ctx || ctx.state !== 'running') return;
  ctx.suspend().catch((err) => console.error(err));
}

export function stopReadingMusic() {
  clearPreview();
  wanted = false;
  held = false;
  fadeBed();
}
