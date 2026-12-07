// Product tour: dims the page, glides a spotlight between elements and explains them in a floating glass card.
// Steps may live on different routes; the tour navigates there and waits for the target to render.
import { esc, icons } from './ui.js';
import { t as tr } from './i18n.js';
import { sparkle } from './motion.js';
import { TOURS } from './tour-steps.js';

const STORAGE_KEY = 'jattau.tour.v1';
const AUTO_START_DELAY_MS = 900;
const TARGET_WAIT_MS = 3000;
const LEAVE_MS = 320;
const FOLLOW_TAU_MS = 120;
const MAX_FRAME_MS = 64;
const SPOT_PADDING_PX = 8;
const SPOT_MAX_RADIUS_PX = 30;
const POP_GAP_PX = 18;
const VIEW_MARGIN_PX = 12;
const ARROW_INSET_PX = 28;
const TOP_SAFE_PX = 88;
const BOTTOM_SAFE_PX = 140;
const COMPACT_BOTTOM_SAFE_RATIO = 0.5;
const COMPACT_QUERY = '(max-width: 640px)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const SIDES = ['bottom', 'top', 'right', 'left'];

/** Popover placements that are not attached to a side of the target. */
const Dock = Object.freeze({ TOP: 'dock-top', BOTTOM: 'dock-bottom', CENTER: 'center' });

/** Card buttons, matched by `data-tour-act`. */
const Act = Object.freeze({ NEXT: 'next', BACK: 'back', SKIP: 'skip', CLOSE: 'close' });

/** Routes where a tour starts by itself on the first visit. */
const AUTO_ROUTES = Object.freeze({ '#/reader': 'reader', '#/editor': 'editor' });

let state = null;
let autoTimer = null;

/** Wires every `[data-tour-start="<id>"]` button in the app to its tour. */
export function initTour() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-tour-start]');
    if (button) startTour(button.dataset.tourStart);
  });
}

/** Schedules the tour for the current route if the user has never seen it. Call after every route render. */
export function autoStartTour() {
  clearTimeout(autoTimer);
  if (state) return;
  const id = AUTO_ROUTES[(location.hash || '#/reader').replace(/\/$/, '')];
  if (!id || readSeen()[id]) return;
  autoTimer = setTimeout(() => startTour(id), AUTO_START_DELAY_MS);
}

/**
 * Opens a tour from its first step. Ignored while another tour is running.
 * @param {string} id key of {@link TOURS}
 */
export function startTour(id) {
  const tour = TOURS[id];
  if (!tour || state) return;
  clearTimeout(autoTimer);
  markSeen(id);
  state = createState(tour);
  mountOverlay(state);
  document.addEventListener('keydown', onKey);
  state.frame = requestAnimationFrame(tick);
  goTo(0, 1);
}

// ---------- storage ----------

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (error) {
    console.warn('[tour] saved progress is unreadable, showing tours again', error);
    return {};
  }
}

function markSeen(id) {
  const seen = { ...readSeen(), [id]: true };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seen));
  } catch (error) {
    console.warn('[tour] progress not saved, the tour may start again next time', error);
  }
}

// ---------- lifecycle ----------

function createState(tour) {
  return {
    tour,
    index: -1,
    step: null,
    el: null,
    side: null,
    radius: 0,
    token: 0,
    frame: 0,
    last: 0,
    snap: true,
    spot: { x: 0, y: 0, w: innerWidth, h: innerHeight, r: 0 },
    pos: { x: 0, y: 0 },
    demoCleanup: null,
    returnFocus: document.activeElement,
  };
}

function mountOverlay(s) {
  const root = document.createElement('div');
  root.className = 'tour';
  root.innerHTML = overlayHTML(s.tour.steps.length);
  document.body.append(root);
  s.root = root;
  s.spotEl = root.querySelector('.tour-spot');
  s.pop = root.querySelector('.tour-pop');
  s.body = root.querySelector('.tour-body');
  s.dots = [...root.querySelectorAll('.tour-dots i')];
  root.querySelector('.tour-card').addEventListener('click', onCardClick);
}

function overlayHTML(total) {
  return `
    <div class="tour-blocker"></div>
    <div class="tour-spot is-empty" aria-hidden="true"></div>
    <div class="tour-pop" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
      <div class="tour-card glass-strong">
        <span class="tour-arrow" aria-hidden="true"></span>
        <div class="tour-head">
          <div class="tour-dots" aria-hidden="true">${'<i></i>'.repeat(total)}</div>
          <span class="tour-count"></span>
          <button class="icon-btn tour-close" data-tour-act="${Act.CLOSE}" aria-label="${esc(tr('Закрыть подсказки'))}">${icons.close}</button>
        </div>
        <div class="tour-body" aria-live="polite"></div>
        <div class="tour-foot">
          <button class="btn btn-ghost btn-sm" data-tour-act="${Act.SKIP}">${esc(tr('Пропустить'))}</button>
          <button class="btn btn-ghost btn-sm" data-tour-act="${Act.BACK}">${icons.back}<span>${esc(tr('Назад'))}</span></button>
          <span class="tour-spacer"></span>
          <button class="btn btn-primary btn-sm" data-tour-act="${Act.NEXT}"></button>
        </div>
      </div>
    </div>`;
}

function endTour() {
  const s = state;
  if (!s) return;
  state = null;
  cancelAnimationFrame(s.frame);
  s.demoCleanup?.();
  document.removeEventListener('keydown', onKey);
  s.root.classList.add('is-leaving');
  setTimeout(() => s.root.remove(), LEAVE_MS);
  if (s.returnFocus?.isConnected) s.returnFocus.focus({ preventScroll: true });
}

// ---------- navigation ----------

/**
 * Moves to a step, skipping steps whose route or target is unavailable (e.g. the user has no texts).
 * @param {number} index
 * @param {1|-1} direction where to keep looking when a step has to be skipped
 */
async function goTo(index, direction) {
  const s = state;
  if (!s) return;
  if (index < 0) {
    s.pop.classList.remove('is-busy');
    return;
  }
  if (index >= s.tour.steps.length) {
    endTour();
    return;
  }
  const token = ++s.token;
  const step = s.tour.steps[index];
  s.pop.classList.add('is-busy');
  const target = await resolveTarget(step);
  if (state !== s || token !== s.token) return;
  if (target === undefined) {
    goTo(index + direction, direction);
    return;
  }
  showStep(s, index, step, target);
}

/** @returns {Promise<Element|null|undefined>} the target, null for a centered step, undefined when the step must be skipped */
async function resolveTarget(step) {
  const route = step.route?.();
  if (step.route && !route) return undefined;
  if (route && location.hash !== route) location.hash = route;
  if (!step.target) return null;
  return (await waitFor(step.target)) ?? undefined;
}

function waitFor(selector) {
  const started = performance.now();
  return new Promise((resolve) => {
    const poll = () => {
      const el = visibleElement(selector);
      if (el || performance.now() - started > TARGET_WAIT_MS) resolve(el);
      else requestAnimationFrame(poll);
    };
    poll();
  });
}

function visibleElement(selector) {
  const el = document.querySelector(selector);
  if (!el) return null;
  const box = el.getBoundingClientRect();
  return box.width || box.height ? el : null;
}

function showStep(s, index, step, target) {
  s.index = index;
  s.step = step;
  s.el = target;
  s.side = null;
  s.radius = target ? radiusOf(target, step) : 0;
  s.spotEl.classList.toggle('is-empty', !target);
  if (target) revealTarget(target);
  renderStep(s);
  s.pop.classList.remove('is-busy');
}

function radiusOf(el, step) {
  const own = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  return Math.min(own + (step.pad ?? SPOT_PADDING_PX), SPOT_MAX_RADIUS_PX);
}

/** Scrolls the target into the area the popover leaves free. Pinned elements (top bar, tab bar) never need it. */
function revealTarget(el) {
  if (isPinned(el)) return;
  const box = el.getBoundingClientRect();
  const bottomSafe = isCompact() ? innerHeight * COMPACT_BOTTOM_SAFE_RATIO : BOTTOM_SAFE_PX;
  if (box.top >= TOP_SAFE_PX && box.bottom <= innerHeight - bottomSafe) return;
  const centered = (innerHeight - box.height) / 2;
  const desired = isCompact() ? TOP_SAFE_PX : Math.max(TOP_SAFE_PX, centered);
  window.scrollTo({ top: scrollY + box.top - desired, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

function isPinned(el) {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    const { position } = getComputedStyle(node);
    if (position === 'fixed' || position === 'sticky') return true;
  }
  return false;
}

// ---------- rendering ----------

function renderStep(s) {
  const { step, index, tour } = s;
  const total = tour.steps.length;
  const last = index === total - 1;
  s.demoCleanup?.();
  s.demoCleanup = null;
  s.body.innerHTML = `${visualHTML(step)}
    <h3 class="tour-title" id="tour-title">${esc(tr(step.title))}</h3>
    <p class="tour-text" id="tour-text">${esc(tr(step.text))}</p>`;
  const demoEl = s.body.querySelector('.tour-demo');
  if (demoEl) s.demoCleanup = step.demo(demoEl) ?? null;
  renderChrome(s, index, total, last);
  if (step.celebrate) requestAnimationFrame(() => sparkle(s.pop.querySelector('.tour-hero') ?? s.pop));
}

function visualHTML(step) {
  if (step.demo) return '<div class="tour-demo"></div>';
  if (!step.hero) return '';
  const orbit = step.hero.orbit.map((emoji, i) => `<span style="--i:${i}">${emoji}</span>`).join('');
  return `<div class="tour-hero" aria-hidden="true"><i class="tour-orbit">${orbit}</i><b>${step.hero.main}</b></div>`;
}

function renderChrome(s, index, total, last) {
  s.root.querySelector('.tour-count').textContent = `${index + 1} / ${total}`;
  s.dots.forEach((dot, i) => {
    dot.classList.toggle('active', i === index);
    dot.classList.toggle('done', i < index);
  });
  s.root.querySelector(`[data-tour-act="${Act.SKIP}"]`).hidden = index > 0 || last;
  s.root.querySelector(`[data-tour-act="${Act.BACK}"]`).hidden = index === 0;
  const next = s.root.querySelector(`[data-tour-act="${Act.NEXT}"]`);
  next.textContent = last ? tr(s.tour.finishLabel) : `${tr('Далее')} →`;
  next.focus({ preventScroll: true });
}

// ---------- animation loop ----------

/** Every frame: follow the target (it may scroll or animate) and ease the spotlight and popover towards it. */
function tick(now) {
  const s = state;
  if (!s) return;
  const dt = Math.min(now - (s.last || now), MAX_FRAME_MS);
  s.last = now;
  const ease = s.snap || prefersReducedMotion() ? 1 : 1 - Math.exp(-dt / FOLLOW_TAU_MS);
  if (s.step) {
    const rect = targetRect(s);
    approach(s.spot, rect ?? centerPoint(), ease);
    paintSpot(s);
    paintPop(s, rect, s.snap ? 1 : ease);
    if (s.snap) {
      s.snap = false;
      s.root.classList.add('is-ready');
    }
  }
  s.frame = requestAnimationFrame(tick);
}

function targetRect(s) {
  if (!s.step.target) return null;
  if (!s.el?.isConnected) s.el = visibleElement(s.step.target);
  if (!s.el) return null;
  const box = s.el.getBoundingClientRect();
  const pad = s.step.pad ?? SPOT_PADDING_PX;
  return { x: box.left - pad, y: box.top - pad, w: box.width + pad * 2, h: box.height + pad * 2, r: s.radius };
}

function centerPoint() {
  return { x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0, r: 0 };
}

function approach(current, goal, ease) {
  for (const key of Object.keys(goal)) current[key] += (goal[key] - current[key]) * ease;
}

function paintSpot(s) {
  const { x, y, w, h, r } = s.spot;
  const style = s.spotEl.style;
  style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  style.width = `${Math.max(0, w).toFixed(1)}px`;
  style.height = `${Math.max(0, h).toFixed(1)}px`;
  style.borderRadius = `${r.toFixed(1)}px`;
}

function paintPop(s, rect, ease) {
  const size = { w: s.pop.offsetWidth, h: s.pop.offsetHeight };
  const goal = placePop(s, rect, size);
  approach(s.pos, { x: goal.x, y: goal.y }, ease);
  s.pop.style.transform = `translate3d(${s.pos.x.toFixed(1)}px, ${s.pos.y.toFixed(1)}px, 0)`;
  s.pop.dataset.side = goal.side;
  if (rect && SIDES.includes(goal.side)) s.pop.style.setProperty('--arrow', `${arrowOffset(goal.side, rect, s.pos, size)}px`);
}

// ---------- placement ----------

/** Keeps the side chosen earlier in the step while it still fits, so the card does not jump during scrolling. */
function placePop(s, rect, size) {
  const view = { w: innerWidth, h: innerHeight };
  if (!rect) return { x: (view.w - size.w) / 2, y: (view.h - size.h) / 2, side: Dock.CENTER };
  if (isCompact()) return dockPop(rect, size, view);
  const order = [s.side, s.step.side, ...SIDES].filter(Boolean);
  for (const side of order) {
    const spot = besidePop(side, rect, size, view);
    if (spot) {
      s.side = side;
      return spot;
    }
  }
  return dockPop(rect, size, view);
}

function besidePop(side, rect, size, view) {
  const vertical = side === 'top' || side === 'bottom';
  const x = vertical ? centerAlong(rect.x, rect.w, size.w, view.w) : sideCoord(side === 'right', rect.x, rect.w, size.w);
  const y = vertical ? sideCoord(side === 'bottom', rect.y, rect.h, size.h) : centerAlong(rect.y, rect.h, size.h, view.h);
  const fits = x >= VIEW_MARGIN_PX && y >= VIEW_MARGIN_PX
    && x + size.w <= view.w - VIEW_MARGIN_PX && y + size.h <= view.h - VIEW_MARGIN_PX;
  return fits ? { x, y, side } : null;
}

function centerAlong(start, length, size, viewLength) {
  return clamp(start + length / 2 - size / 2, VIEW_MARGIN_PX, viewLength - size - VIEW_MARGIN_PX);
}

function sideCoord(after, start, length, size) {
  return after ? start + length + POP_GAP_PX : start - POP_GAP_PX - size;
}

/** Card pinned to the top or bottom edge, away from the target. Used on phones and when no side fits. */
function dockPop(rect, size, view) {
  const toTop = rect.y > view.h / 2;
  const y = toTop ? VIEW_MARGIN_PX : view.h - size.h - VIEW_MARGIN_PX;
  return { x: (view.w - size.w) / 2, y, side: toTop ? Dock.TOP : Dock.BOTTOM };
}

function arrowOffset(side, rect, pos, size) {
  const vertical = side === 'top' || side === 'bottom';
  const center = vertical ? rect.x + rect.w / 2 - pos.x : rect.y + rect.h / 2 - pos.y;
  return clamp(center, ARROW_INSET_PX, (vertical ? size.w : size.h) - ARROW_INSET_PX);
}

// ---------- input ----------

function onCardClick(event) {
  const button = event.target.closest('[data-tour-act]');
  if (!button || !state) return;
  const act = button.dataset.tourAct;
  if (act === Act.NEXT) goTo(state.index + 1, 1);
  else if (act === Act.BACK) goTo(state.index - 1, -1);
  else endTour();
}

function onKey(event) {
  if (!state) return;
  if (event.key === 'Escape') endTour();
  else if (event.key === 'ArrowRight') goTo(state.index + 1, 1);
  else if (event.key === 'ArrowLeft') goTo(state.index - 1, -1);
  else if (event.key === 'Tab') trapFocus(event);
}

/** Keeps keyboard focus inside the card while the page behind it is dimmed. */
function trapFocus(event) {
  const focusable = [...state.pop.querySelectorAll('button:not([hidden])')];
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const inside = state.pop.contains(document.activeElement);
  if (event.shiftKey && (!inside || document.activeElement === first)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
    event.preventDefault();
    first.focus();
  }
}

// ---------- helpers ----------

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function isCompact() {
  return matchMedia(COMPACT_QUERY).matches;
}

function prefersReducedMotion() {
  return matchMedia(REDUCED_MOTION).matches;
}
