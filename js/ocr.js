// Text from camera / photo: capture or pick an image, recognise it with Tesseract.js (loaded on demand).
import { esc, icons, openSheet, toast } from './ui.js';
import { t as tr, uiLang } from './i18n.js';
import { createCropper, FULL_FRAME } from './crop.js';

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

let libPromise = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  libPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TESSERACT_URL;
    s.async = true;
    s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('no lib')));
    s.onerror = () => { libPromise = null; reject(new Error('load failed')); };
    document.head.append(s);
  });
  return libPromise;
}

// one cached worker per language set
let worker = null;
let workerLangs = '';
let progressCb = null;
async function getWorker(langs) {
  const T = await loadTesseract();
  if (worker && workerLangs === langs) return worker;
  if (worker) { try { await worker.terminate(); } catch {} worker = null; }
  worker = await T.createWorker(langs, 1, { logger: (m) => progressCb?.(m) });
  workerLangs = langs;
  return worker;
}

/** Longest side of the image passed to Tesseract, px. */
const MAX_OCR_SIDE = 2400;
/** Small crops are enlarged at most this much: Tesseract reads tiny glyphs poorly. */
const MAX_UPSCALE = 2;

// Cut out the crop frame (fractions 0..1), fit it to MAX_OCR_SIDE and convert to grayscale — faster and usually more accurate.
function prepareImage(src, crop = FULL_FRAME) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const sx = crop.x * img.naturalWidth;
      const sy = crop.y * img.naturalHeight;
      const sw = Math.max(1, crop.w * img.naturalWidth);
      const sh = Math.max(1, crop.h * img.naturalHeight);
      const s = Math.min(MAX_UPSCALE, MAX_OCR_SIDE / Math.max(sw, sh));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(sw * s));
      c.height = Math.max(1, Math.round(sh * s));
      const g = c.getContext('2d');
      g.filter = 'grayscale(1) contrast(1.25)';
      g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = () => reject(new Error('bad image'));
    img.src = src;
  });
}

// Tidy OCR output: fix hyphenation, drop junk lines, optionally merge lines into paragraphs.
export function cleanOcrText(raw, keepLines = true) {
  let t = raw.replace(/\r/g, '').replace(/[ \t]+/g, ' ');
  t = t.replace(/(\p{L})[-‐‑]\n(\p{Ll})/gu, '$1$2'); // сло-\nво → слово
  const lines = t.split('\n').map((l) => l.trim()).filter((l, i, a) => l || (a[i - 1] && a[i - 1].trim()));
  const useful = lines.filter((l) => !l || /\p{L}{2,}/u.test(l));
  if (keepLines) return useful.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return useful.join('\n').split(/\n{2,}/).map((p) => p.replace(/\n/g, ' ')).join('\n\n').trim();
}

const isTouch = () => matchMedia('(pointer: coarse)').matches;

export function openPhotoSheet({ onText }) {
  const canLive = !isTouch() && !!navigator.mediaDevices?.getUserMedia;
  const body = document.createElement('div');
  body.className = 'form';
  body.innerHTML = `
    <div class="photo-drop" id="drop" tabindex="0">
      <video id="video" playsinline muted hidden></video>
      <div class="crop-stage" id="stage" hidden><img id="preview" alt="" draggable="false"></div>
      <div class="photo-placeholder" id="ph">
        <div class="big">📷</div>
        <b>${tr('Сфотографируйте страницу с текстом')}</b>
        <span class="fine">${tr('или выберите фото, перетащите его сюда, вставьте ⌘V / Ctrl+V')}</span>
      </div>
    </div>
    <div class="crop-bar" id="crop-bar" hidden>
      <span class="fine">${tr('Выделите рамкой область с нужным текстом')}</span>
      <button class="btn btn-ghost btn-sm" id="crop-reset">${tr('Весь кадр')}</button>
    </div>
    <div class="row-actions center">
      ${canLive
        ? `<button class="btn" id="cam">${icons.camera} ${tr('Камера')}</button><button class="btn btn-primary" id="shot" hidden>${icons.camera} ${tr('Снять')}</button>`
        : `<label class="btn">${icons.camera} ${tr('Сфотографировать')}<input type="file" accept="image/*" capture="environment" hidden id="capture"></label>`}
      <label class="btn">${icons.image} ${tr('Выбрать фото')}<input type="file" accept="image/*" hidden id="pick"></label>
    </div>
    <div class="field"><span>${tr('Язык текста')}</span>
      <div class="segmented" id="lang">
        <button data-v="rus+eng" class="${uiLang() === 'kk' ? '' : 'active'}">Рус + Eng</button>
        <button data-v="rus">${tr('Русский')}</button>
        <button data-v="eng">English</button>
        <button data-v="kaz+rus" class="${uiLang() === 'kk' ? 'active' : ''}">Қазақша</button>
      </div>
    </div>
    <label class="pill" style="align-self:flex-start;cursor:pointer"><input type="checkbox" id="keep" checked> ${tr('Сохранять переносы строк (для стихов)')}</label>
    <div id="ocr-progress" hidden><div class="progress"><i id="ocr-bar"></i></div><p class="fine" id="ocr-status" style="margin-top:8px"></p></div>
    <button class="btn btn-primary full" id="go" disabled>${icons.sparkles} ${tr('Распознать текст')}</button>
    <p class="fine">${tr('Распознавание идёт прямо в браузере. При первом запуске загружается языковой пакет (несколько МБ).')}</p>`;

  let stream = null;
  let imageSrc = null;
  let busy = false;
  const stopStream = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const sheet = openSheet({
    title: tr('📷 Текст с фото'),
    body,
    onClose: () => { stopStream(); document.removeEventListener('paste', onPaste); progressCb = null; },
  });

  const $video = body.querySelector('#video');
  const $preview = body.querySelector('#preview');
  const $stage = body.querySelector('#stage');
  const $cropBar = body.querySelector('#crop-bar');
  const $ph = body.querySelector('#ph');
  const $go = body.querySelector('#go');
  const cropper = createCropper($stage);
  body.querySelector('#crop-reset').addEventListener('click', () => cropper.reset());

  function setImage(src) {
    stopStream();
    imageSrc = src;
    $video.hidden = true;
    $preview.src = src;
    $stage.hidden = false;
    $cropBar.hidden = false;
    cropper.reset();
    $ph.hidden = true;
    $go.disabled = false;
    body.querySelector('#shot')?.setAttribute('hidden', '');
  }
  function setFile(file) {
    if (!file || !file.type.startsWith('image/')) { toast(tr('Нужен файл изображения')); return; }
    const r = new FileReader();
    r.onload = () => setImage(r.result);
    r.readAsDataURL(file);
  }

  body.querySelector('#pick').addEventListener('change', (e) => setFile(e.target.files[0]));
  body.querySelector('#capture')?.addEventListener('change', (e) => setFile(e.target.files[0]));

  body.querySelector('#cam')?.addEventListener('click', async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
      $video.srcObject = stream;
      await $video.play();
      $video.hidden = false;
      $stage.hidden = true;
      $cropBar.hidden = true;
      $ph.hidden = true;
      body.querySelector('#shot').hidden = false;
    } catch {
      toast(tr('Нет доступа к камере — выберите фото из файлов'));
    }
  });
  body.querySelector('#shot')?.addEventListener('click', () => {
    if (!stream) return;
    const c = document.createElement('canvas');
    c.width = $video.videoWidth;
    c.height = $video.videoHeight;
    c.getContext('2d').drawImage($video, 0, 0);
    setImage(c.toDataURL('image/jpeg', 0.92));
  });

  // drag & drop and paste
  const $drop = body.querySelector('#drop');
  $drop.addEventListener('dragover', (e) => { e.preventDefault(); $drop.classList.add('over'); });
  $drop.addEventListener('dragleave', () => $drop.classList.remove('over'));
  $drop.addEventListener('drop', (e) => { e.preventDefault(); $drop.classList.remove('over'); setFile(e.dataTransfer.files[0]); });
  function onPaste(e) {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (item) { e.preventDefault(); setFile(item.getAsFile()); }
  }
  document.addEventListener('paste', onPaste);

  let langs = uiLang() === 'kk' ? 'kaz+rus' : 'rus+eng';
  body.querySelector('#lang').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    body.querySelectorAll('#lang button').forEach((x) => x.classList.toggle('active', x === b));
    langs = b.dataset.v;
  });

  $go.addEventListener('click', async () => {
    if (!imageSrc || busy) return;
    busy = true;
    $go.disabled = true;
    const $bar = body.querySelector('#ocr-bar');
    const $status = body.querySelector('#ocr-status');
    body.querySelector('#ocr-progress').hidden = false;
    const labels = {
      'loading tesseract core': tr('Загружаем распознаватель'),
      'initializing tesseract': tr('Запускаем распознаватель'),
      'loading language traineddata': tr('Загружаем языковой пакет'),
      'initializing api': tr('Готовимся'),
      'recognizing text': tr('Распознаём текст'),
    };
    progressCb = (m) => {
      $status.textContent = `${labels[m.status] || m.status}… ${m.progress ? Math.round(m.progress * 100) + '%' : ''}`;
      const base = m.status === 'recognizing text' ? 0.3 : 0;
      const span = m.status === 'recognizing text' ? 0.7 : 0.3;
      $bar.style.width = `${(base + span * (m.progress || 0)) * 100}%`;
    };
    try {
      $status.textContent = tr('Загружаем распознаватель…');
      const [w, canvas] = await Promise.all([getWorker(langs), prepareImage(imageSrc, cropper.get())]);
      const { data } = await w.recognize(canvas);
      const text = cleanOcrText(data.text || '', body.querySelector('#keep').checked);
      if (!text) {
        $status.textContent = tr('Текст не найден. Попробуйте более чёткое фото при хорошем освещении.');
        busy = false;
        $go.disabled = false;
        return;
      }
      onText(text, data.confidence);
      sheet.close();
    } catch (err) {
      console.error(err);
      $status.textContent = tr('Не удалось распознать. Проверьте подключение к интернету (нужно для первой загрузки) и попробуйте снова.');
      busy = false;
      $go.disabled = false;
    }
  });

  return sheet;
}
