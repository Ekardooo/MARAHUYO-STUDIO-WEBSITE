/**
 * <mh-scroll-stack> — pins its stage below the sticky header and maps scroll
 * progress through its own height to --p (0 → 1): panel b rises over panel a.
 * Reduced-motion visitors keep the plain stacked layout.
 */
class MhScrollStack extends HTMLElement {
  #ac;
  #frame = 0;
  #reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  #panels = {};

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.querySelectorAll(':scope > [data-pin] > [data-panel]').forEach((p) => { this.#panels[p.dataset.panel] = p; });
    if (!this.#panels.a || !this.#panels.b) return;
    const setup = () => {
      if (this.#reduced.matches) {
        this.removeAttribute('data-ready');

        return;
      }
      this.#measure();
      this.setAttribute('data-ready', '');
      this.#update();
    };
    setup();
    this.#reduced.addEventListener('change', setup, { signal });
    window.addEventListener('scroll', () => this.#queue(), { signal, passive: true });
    window.addEventListener('resize', () => { this.#measure(); this.#queue(); }, { signal });
    this.addEventListener('focusin', (e) => {
      if (!this.hasAttribute('data-ready')) return;
      const panel = e.target.closest('[data-panel]');
      if (panel && panel.dataset.panel !== this.dataset.side) this.#jump(panel.dataset.panel);
    }, { signal });
    this.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-jump]');
      if (jump) this.#jump(jump.dataset.jump);
    }, { signal });
  }

  disconnectedCallback() {
    this.#ac?.abort();
    cancelAnimationFrame(this.#frame);
  }

  #measure() {
    const header = document.querySelector('body > header, header.sticky, .sticky:has(> header), [data-sticky-header]');
    const top = header && getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().height : 0;
    this.style.setProperty('--mh-stack-top', top + 'px');
    this.style.setProperty('--mh-stack-vh', (window.innerHeight - top) + 'px');
  }

  #queue() {
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(() => this.#update());
  }

  #progress() {
    const r = this.getBoundingClientRect();
    const top = parseFloat(this.style.getPropertyValue('--mh-stack-top')) || 0;
    const travel = r.height - (window.innerHeight - top);
    if (travel <= 0) return 0;
    const raw = (top - r.top) / travel;
    return Math.min(1, Math.max(0, (raw - 0.12) / 0.76));
  }

  #update() {
    if (!this.hasAttribute('data-ready')) return;
    const p = this.#progress();
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    this.style.setProperty('--p', eased.toFixed(4));
    const side = eased >= 0.5 ? 'b' : 'a';
    if (this.dataset.side !== side) {
      this.dataset.side = side;


    }
  }

  #jump(side) {
    const top = parseFloat(this.style.getPropertyValue('--mh-stack-top')) || 0;
    const r = this.getBoundingClientRect();
    const travel = r.height - (window.innerHeight - top);
    const target = window.scrollY + r.top - top + (side === 'b' ? travel * 0.9 : 0);
    window.scrollTo({ top: target, behavior: 'smooth' });
  }
}

if (!customElements.get('mh-scroll-stack')) customElements.define('mh-scroll-stack', MhScrollStack);
