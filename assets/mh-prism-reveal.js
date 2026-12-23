/**
 * <mh-prism-reveal> — a three-sided 3D prism with one panel on each face.
 * [data-prism-to="0|1|2"] pills pick a face, [data-prism-next] turns to the
 * next one, arrow keys move between pills, and a horizontal swipe turns it.
 * The prism always turns the short way round, and hidden faces are inert.
 */
class MhPrismReveal extends HTMLElement {
  #ac;
  #ro;
  #index = 0;
  #angle = 0;

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    const card = this.querySelector(':scope > [data-card]');
    this.#ro = new ResizeObserver(() => {
      const n = this.#faces().length || 3;
      const z = card.offsetWidth / (2 * Math.tan(Math.PI / n));
      this.style.setProperty('--mh-prism-z', `${z.toFixed(1)}px`);
    });
    this.#ro.observe(card);
    this.#go(0, true);

    this.addEventListener('click', (e) => {
      const to = e.target.closest('[data-prism-to]');
      if (to) { this.#go(Number(to.dataset.prismTo)); return; }
      if (e.target.closest('[data-prism-next]')) this.#go(this.#index + 1);
    }, { signal });

    this.querySelector('[data-prism-pills]')?.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const rtl = getComputedStyle(this).direction === 'rtl';
      const step = (e.key === 'ArrowRight') !== rtl ? 1 : -1;
      this.#go(this.#index + step);
      this.querySelector(`[data-prism-to="${this.#index}"]`)?.focus();
    }, { signal });

    let startX = null, startY = 0;
    card.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      startX = e.clientX; startY = e.clientY;
    }, { signal });
    card.addEventListener('pointerup', (e) => {
      if (startX === null) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      startX = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) this.#go(this.#index + (dx < 0 ? 1 : -1));
    }, { signal });
    card.addEventListener('pointercancel', () => { startX = null; }, { signal });
  }

  disconnectedCallback() {
    this.#ac?.abort();
    this.#ro?.disconnect();
  }

  #faces() { return [...this.querySelectorAll(':scope > [data-card] > [data-panel]')]; }

  #go(target, instant = false) {
    const n = this.#faces().length || 3;
    const next = ((target % n) + n) % n;
    let delta = next - this.#index;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    if (target === this.#index + 1 && delta < 0) delta += n;
    this.#angle -= delta * (360 / n);
    this.#index = next;
    if (instant) this.setAttribute('data-instant', '');
    this.style.setProperty('--mh-prism-angle', `${this.#angle}deg`);
    this.dataset.face = String(next);
    this.#faces().forEach((f, i) => { f.inert = i !== next; });
    this.querySelectorAll('[data-prism-to]').forEach((b) => {
      const on = Number(b.dataset.prismTo) === next;
      b.setAttribute('aria-pressed', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (instant) requestAnimationFrame(() => requestAnimationFrame(() => this.removeAttribute('data-instant')));
  }
}

if (!customElements.get('mh-prism-reveal')) customElements.define('mh-prism-reveal', MhPrismReveal);
