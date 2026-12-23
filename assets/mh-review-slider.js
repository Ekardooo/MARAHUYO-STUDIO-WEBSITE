/**
 * <mh-review-slider> places [data-slide] cards around the active one with
 * --off (signed distance) and --abs, wiring arrows, dots, swipe, arrow keys
 * and a gentle autoplay that pauses on hover/focus and for reduced motion.
 */
class ReviewSlider extends HTMLElement {
  #ac;
  #i = 0;
  #timer;

  connectedCallback() {
    this.#ac = new AbortController();
    const { signal } = this.#ac;
    this.slides = [...this.querySelectorAll('[data-slide]')];
    this.dots = [...this.querySelectorAll('[data-dot]')];
    this.querySelector('[data-prev]')?.addEventListener('click', () => this.go(this.#i - 1), { signal });
    this.querySelector('[data-next]')?.addEventListener('click', () => this.go(this.#i + 1), { signal });
    this.dots.forEach((d) => d.addEventListener('click', () => this.go(Number(d.dataset.dot)), { signal }));
    this.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') this.go(this.#i - 1);
      if (e.key === 'ArrowRight') this.go(this.#i + 1);
    }, { signal });
    let x0 = null;
    this.addEventListener('pointerdown', (e) => { x0 = e.clientX; }, { signal });
    this.addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) this.go(this.#i + (dx < 0 ? 1 : -1));
    }, { signal });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce && this.slides.length > 1) {
      const start = () => { clearInterval(this.#timer); this.#timer = setInterval(() => this.go(this.#i + 1), 5500); };
      const stop = () => clearInterval(this.#timer);
      ['mouseenter', 'focusin'].forEach((t) => this.addEventListener(t, stop, { signal }));
      ['mouseleave', 'focusout'].forEach((t) => this.addEventListener(t, start, { signal }));
      start();
      signal.addEventListener('abort', stop);
    }
    this.go(0);
  }

  disconnectedCallback() {
    this.#ac?.abort();
  }

  go(n) {
    const len = this.slides.length;
    if (!len) return;
    this.#i = ((n % len) + len) % len;
    this.slides.forEach((s, k) => {
      let off = k - this.#i;
      if (off > len / 2) off -= len;
      if (off < -len / 2) off += len;
      s.style.setProperty('--off', String(off));
      s.style.setProperty('--abs', String(Math.min(Math.abs(off), 2)));
      s.style.zIndex = String(10 - Math.abs(off));
      s.toggleAttribute('data-hidden', Math.abs(off) > 1);
      s.toggleAttribute('inert', off !== 0);
    });
    this.dots.forEach((d, k) => d.setAttribute('aria-current', String(k === this.#i)));
  }
}

if (!customElements.get('mh-review-slider')) customElements.define('mh-review-slider', ReviewSlider);
