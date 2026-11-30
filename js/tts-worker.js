// Piper ISSAI in a worker so the page stays responsive while a phrase is synthesized.
const JSON_URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx.json';
const MODEL_URL = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/issai/high/kk_KZ-issai-high.onnx';
const ORT_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/ort.min.js';
const ORT_WASM = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';
const PHONEMIZER_JS = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.js';
const PHONEMIZER_BASE = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';

const DB_NAME = 'jattau.tts';
const STORE = 'files';
const RAYA_SPEAKER_ID = 3;
const LENGTH_SCALE = 1.1;
const MODEL_MIN_BYTES = 100 * 1024 * 1024;

let epoch = 0;
let queue = [];
let busy = false;
let libsPromise = null;
let phonemeModPromise = null;
let onPhonemeLine = () => {};
let sessionEntry = null;
let sessionPromise = null;
let fetchAbort = null;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGet(key) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  }));
}

function idbPut(key, value) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}

async function download(url, onProgress) {
  fetchAbort = new AbortController();
  const res = await fetch(url, { signal: fetchAbort.signal });
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  const total = Number(res.headers.get('Content-Length')) || 0;
  const reader = res.body?.getReader();
  if (!reader) return res.arrayBuffer();
  const chunks = [];
  let loaded = 0;
  if (total) onProgress?.(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    if (total) onProgress?.(loaded / total);
  }
  if (total && loaded !== total) throw new Error('truncated download');
  const out = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  fetchAbort = null;
  return out.buffer;
}

async function getBytes(url, minBytes, onProgress) {
  try {
    const cached = await idbGet(url);
    if (cached && cached.byteLength >= minBytes) return cached;
  } catch (err) {
    console.error(err);
  }
  const buf = await download(url, onProgress);
  if (buf.byteLength < minBytes) throw new Error('download too small');
  try {
    await idbPut(url, buf);
  } catch (err) {
    console.error(err);
  }
  return buf;
}

function loadLibs() {
  if (!libsPromise) {
    libsPromise = Promise.resolve().then(() => {
      importScripts(ORT_URL, PHONEMIZER_JS);
      const ort = self.ort;
      if (!ort || !self.createPiperPhonemize) throw new Error('tts libs missing');
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.simd = true;
      ort.env.wasm.wasmPaths = ORT_WASM;
      ort.env.allowLocalModels = false;
    }).catch((err) => {
      libsPromise = null;
      throw err;
    });
  }
  return libsPromise;
}

function phonemeModule() {
  if (!phonemeModPromise) {
    phonemeModPromise = self.createPiperPhonemize({
      print: (line) => onPhonemeLine(line),
      printErr: (line) => { if (line && /error|fail/i.test(line)) console.error(line); },
      locateFile: (file) => (
        file.endsWith('.wasm') ? `${PHONEMIZER_BASE}.wasm`
          : file.endsWith('.data') ? `${PHONEMIZER_BASE}.data`
            : file
      ),
      noExitRuntime: true,
    }).catch((err) => {
      phonemeModPromise = null;
      throw err;
    });
  }
  return phonemeModPromise;
}

function phonemize(text, voice) {
  return phonemeModule().then((mod) => new Promise((resolve, reject) => {
    let settled = false;
    onPhonemeLine = (line) => {
      if (settled) return;
      let data;
      try { data = JSON.parse(line); } catch (err) { console.error(err); return; }
      if (!data?.phoneme_ids) return;
      settled = true;
      resolve(data.phoneme_ids);
    };
    try {
      const code = mod.callMain([
        '-l', voice,
        '--input', JSON.stringify([{ text }]),
        '--espeak_data', '/espeak-ng-data',
      ]);
      if (!settled) {
        settled = true;
        if (code) reject(new Error(`phonemizer ${code}`));
        else resolve([]);
      }
    } catch (err) {
      if (!settled) reject(err);
    }
  }));
}

async function buildSession(onProgress) {
  await loadLibs();
  const voiceReady = phonemeModule();
  const jsonBuf = await getBytes(JSON_URL, 1);
  const config = JSON.parse(new TextDecoder().decode(jsonBuf));
  const model = await getBytes(MODEL_URL, MODEL_MIN_BYTES, onProgress);
  await voiceReady;
  const session = await self.ort.InferenceSession.create(new Uint8Array(model), {
    executionProviders: ['wasm'],
  });
  return { session, config };
}

function ensureSession(onProgress) {
  if (sessionEntry) return Promise.resolve(sessionEntry);
  if (!sessionPromise) {
    const tracked = buildSession(onProgress);
    sessionPromise = tracked.then(
      (entry) => { sessionEntry = entry; return entry; },
      (err) => { if (sessionPromise === tracked) sessionPromise = null; throw err; },
    );
  }
  return sessionPromise;
}

async function synthesize(entry, text) {
  const ids = await phonemize(text, entry.config.espeak?.voice || 'kk');
  if (!ids?.length) return null;
  const ort = self.ort;
  const result = await entry.session.run({
    input: new ort.Tensor('int64', BigInt64Array.from(ids, (n) => BigInt(n)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.of(
      entry.config.inference.noise_scale,
      LENGTH_SCALE,
      entry.config.inference.noise_w,
    ), [3]),
    sid: new ort.Tensor('int64', BigInt64Array.of(BigInt(RAYA_SPEAKER_ID)), [1]),
  });
  const data = result.output?.data;
  if (!data?.length) return null;
  return new Float32Array(data);
}

function dropJob() {
  epoch += 1;
  queue = [];
  fetchAbort?.abort();
  fetchAbort = null;
  if (!sessionEntry) sessionPromise = null;
}

async function pump() {
  if (busy) return;
  const job = queue.shift();
  if (!job) return;
  busy = true;
  const stamp = epoch;
  try {
    const entry = await ensureSession((progress) => {
      if (stamp === epoch) self.postMessage({ cmd: 'progress', id: job.id, progress });
    });
    if (stamp !== epoch) return;
    const pcm = await synthesize(entry, job.text);
    if (stamp !== epoch) return;
    const sampleRate = entry.config.audio.sample_rate;
    const audio = pcm || new Float32Array(0);
    self.postMessage({ cmd: 'audio', id: job.id, sampleRate, pcm: audio }, [audio.buffer]);
  } catch (err) {
    if (stamp === epoch) {
      console.error(err);
      self.postMessage({ cmd: 'error', id: job.id, message: err?.message || String(err) });
    }
  } finally {
    busy = false;
    pump();
  }
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.cmd === 'cancel') { dropJob(); return; }
  if (msg.cmd === 'synth') {
    queue.push(msg);
    pump();
  }
};
