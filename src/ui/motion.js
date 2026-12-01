// @ts-check

/**
 * Tactile motion, matte-glass pointer sheen, and smooth accordion transitions.
 * All motion honors prefers-reduced-motion.
 */

const EASE_OUT_QUINT = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Returns true when the user prefers reduced motion.
 * @returns {boolean}
 */
export function prefersReducedMotion() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Smoothly tweens a numeric value inside an element using quintic ease-out.
 * @param {HTMLElement} el
 * @param {number} from
 * @param {number} to
 * @param {number} [durationMs]
 * @param {(val: number) => string} [formatFn]
 * @returns {() => void} Cancel handle
 */
export function animateNumber(el, from, to, durationMs = 650, formatFn = (v) => String(Math.round(v))) {
  if (!el) return () => {};
  if (prefersReducedMotion() || durationMs <= 0 || from === to) {
    el.textContent = formatFn(to);
    return () => {};
  }

  let rafId = 0;
  let cancelled = false;
  const start = performance.now();

  /** @param {number} now */
  function tick(now) {
    if (cancelled) return;
    const elapsed = now - start;
    const t = Math.min(1, elapsed / durationMs);
    const eased = 1 - Math.pow(1 - t, 5);
    const current = from + (to - from) * eased;
    el.textContent = formatFn(current);
    if (t < 1) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      el.textContent = formatFn(to);
    }
  }

  rafId = window.requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    window.cancelAnimationFrame(rafId);
  };
}

/**
 * Attaches delegated pointer-tracked matte-glass specular sheen to `.glass-interactive` cards.
 * Uses rAF throttling and skips touch/reduced-motion devices.
 * @param {ParentNode} [root]
 */
export function initGlassSheen(root = document) {
  if (typeof window === 'undefined' || prefersReducedMotion()) return;
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;

  /** @type {HTMLElement | null} */
  let activeEl = null;
  let pendingX = 0;
  let pendingY = 0;
  let rafScheduled = false;

  function flush() {
    rafScheduled = false;
    if (!activeEl) return;
    const rect = activeEl.getBoundingClientRect();
    activeEl.style.setProperty('--mx', `${Math.round(pendingX - rect.left)}px`);
    activeEl.style.setProperty('--my', `${Math.round(pendingY - rect.top)}px`);
  }

  root.addEventListener(
    'pointermove',
    (ev) => {
      const target = /** @type {HTMLElement | null} */ (ev.target);
      const card = target ? /** @type {HTMLElement | null} */ (target.closest('.glass-interactive')) : null;

      if (activeEl && activeEl !== card) {
        activeEl.style.removeProperty('--mx');
        activeEl.style.removeProperty('--my');
      }

      activeEl = card;
      if (!card) return;

      const e = /** @type {PointerEvent} */ (ev);
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (!rafScheduled) {
        rafScheduled = true;
        window.requestAnimationFrame(flush);
      }
    },
    { passive: true }
  );

  root.addEventListener(
    'pointerleave',
    () => {
      if (activeEl) {
        activeEl.style.removeProperty('--mx');
        activeEl.style.removeProperty('--my');
        activeEl = null;
      }
    },
    { passive: true }
  );
}

/** @type {WeakMap<HTMLDetailsElement, Animation | null>} */
const accordionAnimMap = new WeakMap();

/**
 * Programmatically opens or closes a `<details>` card with smooth height + opacity animation.
 * @param {HTMLDetailsElement} detailsEl
 * @param {boolean} shouldOpen
 */
export function setDetailsOpenSmooth(detailsEl, shouldOpen) {
  if (!detailsEl || detailsEl.open === shouldOpen) return;

  const summary = detailsEl.querySelector('summary');
  const body = detailsEl.querySelector('.subscore-body');

  if (prefersReducedMotion() || !summary || !body || typeof detailsEl.animate !== 'function') {
    detailsEl.open = shouldOpen;
    return;
  }

  const prevAnim = accordionAnimMap.get(detailsEl);
  if (prevAnim) {
    prevAnim.cancel();
    accordionAnimMap.set(detailsEl, null);
  }

  detailsEl.style.overflow = 'hidden';

  if (shouldOpen) {
    const startHeight = detailsEl.offsetHeight;
    detailsEl.open = true;
    const endHeight = detailsEl.offsetHeight;

    const anim = detailsEl.animate(
      { height: [`${startHeight}px`, `${endHeight}px`] },
      { duration: 320, easing: EASE_OUT_QUINT }
    );
    body.animate(
      { opacity: [0, 1], transform: ['translateY(-4px)', 'translateY(0)'] },
      { duration: 280, easing: EASE_OUT_QUINT }
    );
    accordionAnimMap.set(detailsEl, anim);
    anim.onfinish = () => {
      detailsEl.style.overflow = '';
      accordionAnimMap.set(detailsEl, null);
    };
    anim.oncancel = () => {
      detailsEl.style.overflow = '';
    };
  } else {
    const startHeight = detailsEl.offsetHeight;
    const endHeight = summary.getBoundingClientRect().height;

    const anim = detailsEl.animate(
      { height: [`${startHeight}px`, `${endHeight}px`] },
      { duration: 260, easing: EASE_OUT_QUINT }
    );
    accordionAnimMap.set(detailsEl, anim);
    anim.onfinish = () => {
      detailsEl.open = false;
      detailsEl.style.overflow = '';
      accordionAnimMap.set(detailsEl, null);
    };
    anim.oncancel = () => {
      detailsEl.style.overflow = '';
    };
  }
}

/**
 * Enhances a native `<details>` element with smooth open/close transitions.
 * @param {HTMLDetailsElement} detailsEl
 */
export function enhanceAccordionDetails(detailsEl) {
  const summary = detailsEl.querySelector('summary');
  if (!summary) return;

  summary.addEventListener('click', (e) => {
    if (prefersReducedMotion()) return;
    e.preventDefault();
    setDetailsOpenSmooth(detailsEl, !detailsEl.open);
  });
}
