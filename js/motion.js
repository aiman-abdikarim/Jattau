// Motion layer: GSAP (ScrollTrigger, SplitText, Flip, CustomEase), canvas-confetti and View Transitions.
// Libraries load lazily from the CDN; every export is a safe no-op until they arrive,
// when they fail to load, or when the user prefers reduced motion.

const GSAP_BASE = 'https://cdn.jsdelivr.net/npm/gsap@3.15.1/';
const CONFETTI_URL = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.4/dist/confetti.module.mjs';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const FINE_POINTER = '(hover: hover) and (pointer: fine)';
const MOTION_CLASS = 'motion-on';
const REVEALING_CLASS = 'is-revealing';
const TILTING_CLASS = 'is-tilting';

const EASE_OUT = 'jattau.out';
const EASE_SPRING = 'jattau.spring';
const EASE_CURVES = {
  [EASE_OUT]: '.2,.8,.2,1',
  [EASE_SPRING]: '.2,.9,.25,1.05',
};

const HEADING_SELECTOR = '.page-head h1, .lesson-hero h1';
const INTRO_SELECTOR = '.page > .back, .page-head .sub, .page-head p, .page-head .head-actions, .lesson-hero .meta, .lesson-hero .row-actions';
const BLOCK_SELECTOR = [
  '.page > .grid > *',
  '.page > .modes > *',
  '.page > .stat-tiles > *',
  '.page > .section-title',
  '.page > .panel',
  '.page > .glass',
  '.page > .row-actions',
].join(', ');
const COUNTER_SELECTOR = '.tile b, .ring b';
const RING_SELECTOR = '.ring .val';
const BAR_SELECTOR = '.chart .bar i';
const TILT_SELECTOR = '.card, .mode-card';
const COUNTER_PATTERN = /^(\d+)(%?)$/;

const HEADING_STAGGER_S = 0.45;
const BLOCK_STAGGER_S = 0.07;
const BLOCK_SHIFT_PX = 36;
const BLOCK_START = 'top 94%';
const BAR_STAGGER_S = 0.035;
const COUNTER_DURATION_S = 1.1;
const RING_DURATION_S = 1.2;
const TILT_MAX_DEG = 7;
const TILT_LIFT_PX = -4;
const TILT_PERSPECTIVE_PX = 900;
const TILT_RETURN_S = 0.6;
const PARALLAX_RANGE = 40;
const PARALLAX_DURATION_S = 1.6;
const THEME_REVEAL_MS = 700;
const THEME_REVEAL_EASING = 'cubic-bezier(.2, .8, .2, 1)';
const TAB_MOVE_S = 0.55;
const FIREWORKS_DURATION_MS = 2600;
const FIREWORKS_INTERVAL_MS = 240;
const COMBO_MILESTONES = new Set([3, 5, 10, 15, 20]);
const PARTY_COLORS = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#5ac8fa', '#007aff', '#af52de', '#ff2d55'];
const SUCCESS_COLORS = ['#30d158', '#34c759', '#5ac8fa', '#ffd60a'];
const GOLD_COLORS = ['#ffd60a', '#ff9f0a', '#fff3b0'];

let gsap = null;
let ScrollTrigger = null;
let SplitText = null;
let Flip = null;
let confetti = null;
let loading = null;
let viewContext = null;
let fireworksTimer = null;

/**
 * Starts loading the animation libraries once. Never rejects: on failure the app keeps its CSS-only motion.
 * @returns {Promise<boolean>} whether GSAP is available
 */
export function loadMotion() {
  loading ??= Promise.all([loadGsap(), loadConfetti()]).then(([gsapReady]) => {
    if (gsapReady) initGlobalEffects();
    return gsapReady;
  });
  return loading;
}

/**
 * Waits for the libraries, but no longer than `timeoutMs`, so a slow CDN never blocks the first screen.
 * @param {number} timeoutMs
 */
export function motionReady(timeoutMs) {
  const timeout = new Promise((resolve) => setTimeout(() => resolve(false), timeoutMs));
  return Promise.race([loadMotion(), timeout]);
}

/** True when GSAP is loaded and the user has not asked for reduced motion. */
export function motionOn() {
  return Boolean(gsap) && !matchMedia(REDUCED_MOTION).matches;
}

/**
 * Plays the entrance choreography for a freshly rendered route: split headline, staggered intro,
 * scroll-triggered cards, counters, progress rings and chart bars. Animations are scoped to a
 * GSAP context that {@link leaveView} reverts.
 * @param {HTMLElement} view
 */
export function enterView(view) {
  leaveView();
  if (!motionOn()) return;
  view.classList.remove('view-enter');
  viewContext = gsap.context(() => {
    if (view.querySelector('.play')) {
      enterPlay(view);
      return;
    }
    const intro = gsap.timeline({ defaults: { ease: EASE_OUT } });
    view.querySelectorAll(HEADING_SELECTOR).forEach((heading) => splitHeading(intro, heading));
    revealIntro(intro, view);
    revealBlocks(view);
    view.querySelectorAll(COUNTER_SELECTOR).forEach(countUp);
    view.querySelectorAll(RING_SELECTOR).forEach(drawRing);
    growBars(view);
  }, view);
}

/** Reverts every animation and scroll trigger created for the current route and stops celebrations. */
export function leaveView() {
  stopFireworks();
  confetti?.reset();
  viewContext?.revert();
  viewContext = null;
}

/** Moves the "liquid" tab highlight to the active tab with a Flip animation. */
export function moveTabIndicator() {
  const indicator = document.querySelector('.tab-indicator');
  const target = document.querySelector('.tabbar a.active');
  if (!indicator) return;
  const wasHidden = indicator.hidden;
  indicator.hidden = !target;
  if (!target || indicator.parentElement === target) return;
  if (wasHidden || !motionOn()) {
    target.prepend(indicator);
    return;
  }
  const state = Flip.getState(indicator);
  target.prepend(indicator);
  Flip.from(state, { duration: TAB_MOVE_S, ease: 'elastic.out(1, 0.75)', absolute: true });
}

/**
 * Applies a theme change as a circular reveal growing from the pressed control (View Transitions API).
 * Falls back to an instant switch in browsers without the API.
 * @param {Element|null} origin element the reveal starts from
 * @param {() => void} apply synchronous DOM update that switches the theme
 */
export function themeTransition(origin, apply) {
  if (!document.startViewTransition || matchMedia(REDUCED_MOTION).matches || !origin) {
    apply();
    return;
  }
  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const transition = document.startViewTransition(apply);
  transition.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: THEME_REVEAL_MS, easing: THEME_REVEAL_EASING, pseudoElement: '::view-transition-new(root)' },
    );
  }).catch((error) => console.warn('[motion] theme transition skipped', error));
}

/**
 * Small burst of particles from an element, used for a correct answer.
 * @param {Element|null} el
 */
export function sparkle(el) {
  if (!confetti || !el) return;
  confetti({
    ...originOf(el),
    particleCount: 26,
    spread: 70,
    startVelocity: 22,
    gravity: 0.9,
    scalar: 0.7,
    ticks: 90,
    colors: SUCCESS_COLORS,
    disableForReducedMotion: true,
  });
}

/**
 * Emoji fire burst from the score pill when the combo reaches a milestone.
 * @param {Element|null} el
 * @param {number} combo current combo length
 */
export function comboBurst(el, combo) {
  if (!confetti || !el || !COMBO_MILESTONES.has(combo)) return;
  const fire = confetti.shapeFromText({ text: '🔥', scalar: 2 });
  confetti({
    ...originOf(el),
    shapes: [fire],
    scalar: 2,
    particleCount: 8 + combo,
    spread: 100,
    startVelocity: 26,
    ticks: 110,
    flat: true,
    disableForReducedMotion: true,
  });
  if (motionOn()) gsap.fromTo(el, { scale: 1.35, rotation: -8 }, { scale: 1, rotation: 0, duration: 0.7, ease: 'elastic.out(1.2, 0.4)', clearProps: 'transform' });
}

/**
 * Flips revealed words open like cards.
 * @param {Element|Element[]} targets
 */
export function flipOpen(targets) {
  if (!motionOn()) return;
  gsap.fromTo(targets,
    { rotationX: -90, transformPerspective: 400, transformOrigin: '50% 60%' },
    { rotationX: 0, duration: 0.55, ease: 'back.out(2.2)', stagger: { amount: 0.4 }, clearProps: 'transform' });
}

/**
 * Animates the results card: counts the percentage up, staggers stats and actions,
 * shoots fireworks for three stars and gold stars for a new record.
 * @param {HTMLElement} wrap the `.result-wrap` element
 * @param {{ stars: number, celebrate: boolean, record: boolean }} outcome
 * @returns {boolean} whether the confetti celebration was handled here
 */
export function revealResult(wrap, { stars, celebrate, record }) {
  if (motionOn()) {
    const pctEl = wrap.querySelector('.big-pct');
    if (pctEl) countUp(pctEl);
    gsap.from(wrap.querySelectorAll('.result-stats > div, .mistakes, .result-actions > *'), {
      autoAlpha: 0, y: 24, duration: 0.6, stagger: 0.08, delay: 0.35, ease: EASE_SPRING, clearProps: 'all',
    });
  }
  if (!confetti) return false;
  if (record) goldStars(wrap.querySelector('.badge'));
  if (celebrate && stars === 3) fireworks();
  return true;
}

// ---------- loading ----------

async function loadGsap() {
  try {
    const [core, scroll, split, flip, customEase] = await Promise.all(
      ['index.js', 'ScrollTrigger.js', 'SplitText.js', 'Flip.js', 'CustomEase.js'].map((file) => import(GSAP_BASE + file)),
    );
    gsap = core.gsap;
    ScrollTrigger = scroll.ScrollTrigger;
    SplitText = split.SplitText;
    Flip = flip.Flip;
    gsap.registerPlugin(ScrollTrigger, SplitText, Flip, customEase.CustomEase);
    Object.entries(EASE_CURVES).forEach(([name, curve]) => customEase.CustomEase.create(name, curve));
    return true;
  } catch (error) {
    console.warn('[motion] GSAP unavailable, keeping CSS animations', error);
    gsap = null;
    return false;
  }
}

async function loadConfetti() {
  try {
    confetti = (await import(CONFETTI_URL)).default;
  } catch (error) {
    console.warn('[motion] canvas-confetti unavailable, keeping DOM confetti', error);
    confetti = null;
  }
}

// ---------- global effects ----------

function initGlobalEffects() {
  const reduced = matchMedia(REDUCED_MOTION);
  const sync = () => document.documentElement.classList.toggle(MOTION_CLASS, !reduced.matches);
  sync();
  reduced.addEventListener('change', sync);
  if (matchMedia(FINE_POINTER).matches) {
    initTilt();
    initParallax();
  }
}

function initParallax() {
  const bg = document.querySelector('.bg');
  if (!bg) return;
  const moveX = gsap.quickTo(bg, '--px', { duration: PARALLAX_DURATION_S, ease: 'power3' });
  const moveY = gsap.quickTo(bg, '--py', { duration: PARALLAX_DURATION_S, ease: 'power3' });
  window.addEventListener('pointermove', (event) => {
    if (!motionOn()) return;
    moveX((event.clientX / innerWidth - 0.5) * PARALLAX_RANGE);
    moveY((event.clientY / innerHeight - 0.5) * PARALLAX_RANGE);
  }, { passive: true });
}

/** 3D tilt with a cursor-following glare on cards; transforms are cleared when the pointer leaves. */
function initTilt() {
  const movers = new WeakMap();
  const moverFor = (card) => {
    if (!movers.has(card)) {
      gsap.set(card, { transformPerspective: TILT_PERSPECTIVE_PX });
      movers.set(card, {
        rotateX: gsap.quickTo(card, 'rotationX', { duration: 0.5, ease: 'power3' }),
        rotateY: gsap.quickTo(card, 'rotationY', { duration: 0.5, ease: 'power3' }),
      });
    }
    return movers.get(card);
  };
  document.addEventListener('pointermove', (event) => {
    const card = event.target.closest?.(TILT_SELECTOR);
    if (!card || !motionOn() || card.classList.contains(REVEALING_CLASS)) return;
    tiltCard(card, moverFor(card), event);
  }, { passive: true });
  document.addEventListener('pointerout', (event) => {
    const card = event.target.closest?.(TILT_SELECTOR);
    if (!card || card.contains(event.relatedTarget) || !card.classList.contains(TILTING_CLASS)) return;
    movers.delete(card);
    untiltCard(card);
  });
}

function tiltCard(card, mover, event) {
  const box = card.getBoundingClientRect();
  const relX = (event.clientX - box.left) / box.width;
  const relY = (event.clientY - box.top) / box.height;
  if (!card.classList.contains(TILTING_CLASS)) {
    card.classList.add(TILTING_CLASS);
    gsap.to(card, { y: TILT_LIFT_PX, duration: 0.4, ease: EASE_OUT });
  }
  card.style.setProperty('--mx', `${(relX * 100).toFixed(1)}%`);
  card.style.setProperty('--my', `${(relY * 100).toFixed(1)}%`);
  mover.rotateY((relX - 0.5) * TILT_MAX_DEG * 2);
  mover.rotateX((0.5 - relY) * TILT_MAX_DEG * 2);
}

function untiltCard(card) {
  gsap.killTweensOf(card);
  gsap.to(card, {
    rotationX: 0,
    rotationY: 0,
    y: 0,
    duration: TILT_RETURN_S,
    ease: 'elastic.out(1, 0.6)',
    clearProps: 'transform',
    onComplete: () => card.classList.remove(TILTING_CLASS),
  });
}

// ---------- route choreography ----------

function splitHeading(timeline, heading) {
  const split = SplitText.create(heading, { type: 'words,chars', mask: 'words' });
  timeline.from(split.chars, {
    yPercent: 115,
    rotation: 6,
    duration: 0.8,
    stagger: { amount: HEADING_STAGGER_S },
    ease: 'back.out(1.4)',
    onComplete: () => split.revert(),
  }, 0);
}

function revealIntro(timeline, view) {
  const items = view.querySelectorAll(INTRO_SELECTOR);
  if (!items.length) return;
  timeline.from(items, { autoAlpha: 0, y: 16, duration: 0.6, stagger: 0.06, clearProps: 'all' }, 0.1);
}

/** Cards appear when they scroll into view; the ones already visible cascade immediately. */
function revealBlocks(view) {
  const blocks = gsap.utils.toArray(view.querySelectorAll(BLOCK_SELECTOR));
  if (!blocks.length) return;
  gsap.set(blocks, { autoAlpha: 0, y: BLOCK_SHIFT_PX, scale: 0.97 });
  blocks.forEach((block) => block.classList.add(REVEALING_CLASS));
  ScrollTrigger.batch(blocks, {
    start: BLOCK_START,
    once: true,
    onEnter: (batch) => gsap.to(batch, {
      autoAlpha: 1,
      y: 0,
      scale: 1,
      duration: 0.8,
      stagger: BLOCK_STAGGER_S,
      ease: EASE_SPRING,
      overwrite: true,
      clearProps: 'transform,opacity,visibility',
      onComplete: () => batch.forEach((block) => block.classList.remove(REVEALING_CLASS)),
    }),
  });
}

function enterPlay(view) {
  gsap.timeline({ defaults: { ease: EASE_SPRING, clearProps: 'all' } })
    .from(view.querySelector('.play-top'), { autoAlpha: 0, y: -30, duration: 0.6 })
    .from(view.querySelector('.stage'), { autoAlpha: 0, y: 40, scale: 0.97, duration: 0.8 }, 0.08)
    .from(view.querySelector('.controls'), { autoAlpha: 0, y: 50, duration: 0.7 }, 0.18);
}

function countUp(el) {
  const match = el.textContent.trim().match(COUNTER_PATTERN);
  if (!match) return;
  const [, value, suffix] = match;
  const counter = { value: 0 };
  el.textContent = `0${suffix}`;
  gsap.to(counter, {
    value: Number(value),
    duration: COUNTER_DURATION_S,
    ease: 'power3.out',
    onUpdate: () => { el.textContent = `${Math.round(counter.value)}${suffix}`; },
  });
}

function drawRing(circle) {
  const full = circle.getAttribute('stroke-dasharray');
  if (!full) return;
  gsap.from(circle, { attr: { 'stroke-dashoffset': full }, duration: RING_DURATION_S, ease: 'power3.out', delay: 0.2 });
}

function growBars(view) {
  const bars = view.querySelectorAll(BAR_SELECTOR);
  if (!bars.length) return;
  gsap.from(bars, {
    scaleY: 0,
    transformOrigin: '50% 100%',
    duration: 0.9,
    stagger: BAR_STAGGER_S,
    ease: 'elastic.out(1, 0.6)',
    scrollTrigger: { trigger: bars[0].closest('.chart'), start: BLOCK_START, once: true },
  });
}

// ---------- confetti ----------

function originOf(el) {
  const box = el.getBoundingClientRect();
  return { origin: { x: (box.left + box.width / 2) / innerWidth, y: (box.top + box.height / 2) / innerHeight } };
}

function goldStars(el) {
  if (!el) return;
  confetti({
    ...originOf(el),
    shapes: ['star'],
    colors: GOLD_COLORS,
    particleCount: 40,
    spread: 120,
    startVelocity: 30,
    scalar: 1.2,
    ticks: 140,
    disableForReducedMotion: true,
  });
}

/** Random firework bursts from both sides of the screen for a few seconds. */
function fireworks() {
  stopFireworks();
  const end = Date.now() + FIREWORKS_DURATION_MS;
  const burst = (x) => confetti({
    particleCount: 45,
    startVelocity: 32,
    spread: 360,
    ticks: 70,
    origin: { x, y: Math.random() * 0.4 + 0.1 },
    colors: PARTY_COLORS,
    disableForReducedMotion: true,
  });
  fireworksTimer = setInterval(() => {
    if (Date.now() > end) {
      stopFireworks();
      return;
    }
    burst(Math.random() * 0.3 + 0.05);
    burst(Math.random() * 0.3 + 0.65);
  }, FIREWORKS_INTERVAL_MS);
}

function stopFireworks() {
  clearInterval(fireworksTimer);
  fireworksTimer = null;
}
