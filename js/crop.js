// Crop frame over an image preview: drag inside to move, pull handles to resize, drag outside to draw a new frame.
// The frame is kept in fractions (0..1) of the image, so it maps directly onto the original pixels.

/** Smallest allowed frame side, as a fraction of the image side. */
const MIN_CROP_FRACTION = 0.05;
export const FULL_FRAME = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });
const HANDLES = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Shifts the frame by (dx, dy) without letting it leave the image. */
function moveBox(from, dx, dy) {
  return {
    ...from,
    x: clamp(from.x + dx, 0, 1 - from.w),
    y: clamp(from.y + dy, 0, 1 - from.h),
  };
}

/** Moves the edges named by the handle ('n', 'se', …), keeping at least MIN_CROP_FRACTION per side. */
function resizeBox(from, handle, dx, dy) {
  let left = from.x;
  let top = from.y;
  let right = from.x + from.w;
  let bottom = from.y + from.h;
  if (handle.includes('w')) left = clamp(left + dx, 0, right - MIN_CROP_FRACTION);
  if (handle.includes('e')) right = clamp(right + dx, left + MIN_CROP_FRACTION, 1);
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - MIN_CROP_FRACTION);
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + MIN_CROP_FRACTION, 1);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Frame spanned by two points, in any drag direction. */
function drawBox(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

const isTooSmall = (box) => box.w < MIN_CROP_FRACTION || box.h < MIN_CROP_FRACTION;

/**
 * Attaches a crop frame to `stage` (a positioned wrapper sized exactly to its <img>).
 * Returns `reset()` to select the whole image and `get()` for the current frame in fractions.
 */
export function createCropper(stage) {
  const box = document.createElement('div');
  box.className = 'crop-box';
  box.innerHTML = HANDLES.map((h) => `<i class="crop-handle" data-h="${h}"></i>`).join('');
  stage.append(box);

  let crop = { ...FULL_FRAME };
  let drag = null;

  function applyBox() {
    box.style.left = `${crop.x * 100}%`;
    box.style.top = `${crop.y * 100}%`;
    box.style.width = `${crop.w * 100}%`;
    box.style.height = `${crop.h * 100}%`;
  }

  function pointAt(e) {
    const r = stage.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width, 0, 1),
      y: clamp((e.clientY - r.top) / r.height, 0, 1),
    };
  }

  function startDrag(e) {
    if (e.button > 0) return;
    e.preventDefault();
    const handle = e.target.closest('.crop-handle')?.dataset.h;
    const mode = handle || (e.target.closest('.crop-box') ? 'move' : 'draw');
    drag = { mode, start: pointAt(e), from: { ...crop } };
    stage.setPointerCapture(e.pointerId);
  }

  function onMove(e) {
    if (!drag) return;
    const p = pointAt(e);
    const dx = p.x - drag.start.x;
    const dy = p.y - drag.start.y;
    if (drag.mode === 'move') crop = moveBox(drag.from, dx, dy);
    else if (drag.mode === 'draw') crop = drawBox(drag.start, p);
    else crop = resizeBox(drag.from, drag.mode, dx, dy);
    applyBox();
  }

  function endDrag() {
    if (!drag) return;
    if (drag.mode === 'draw' && isTooSmall(crop)) crop = drag.from;
    drag = null;
    applyBox();
  }

  stage.addEventListener('pointerdown', startDrag);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  applyBox();

  return {
    reset() {
      crop = { ...FULL_FRAME };
      drag = null;
      applyBox();
    },
    get: () => ({ ...crop }),
  };
}
