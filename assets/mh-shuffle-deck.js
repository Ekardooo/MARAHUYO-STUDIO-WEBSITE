/**
 * <mh-shuffle-deck> — two stacked cards. The front card is interactive; the
 * back one is inert and fanned out behind it. A click on the fanned card (the
 * click lands on this element because inert cards ignore pointers) or on
 * [data-shuffle] tosses the front card aside and tucks it to the back.
 */
class MhShuffleDeck extends HTMLElement {
  #ac;
  #panels = {};
  #reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.querySelectorAll(':scope > [data-stage] > [data-panel]').forEach((p) => { this.#panels[p.dataset.panel] = p; });
    if (!this.#panels.a || !this.#panels.b) return;
    this.#apply('a');

    this.addEventListener('click', (e) => {
      if (e.target.closest('[data-shuffle]')) { this.#shuffle(); return; }
      const front = this.#panels[this.dataset.front];
      if (front.contains(e.target) || e.target.closest('a, button')) return;
      if (this.#inBack(e)) this.#shuffle();
    }, { signal });
    this.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.toggleAttribute('data-hover-back', this.#inBack(e) && !this.#panels[this.dataset.front].contains(e.target));
    }, { signal });
    this.addEventListener('pointerleave', () => this.removeAttribute('data-hover-back'), { signal });
  }

  disconnectedCallback() { this.#ac?.abort(); }

  #inBack(e) {
    const r = this.#panels[this.dataset.front === 'a' ? 'b' : 'a'].getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }

  #apply(front) {
    this.dataset.front = front;
    for (const [key, p] of Object.entries(this.#panels)) {
      p.dataset.pos = key === front ? 'front' : 'back';
      p.inert = key !== front;
    }
    const btn = this.querySelector('[data-shuffle]');
    if (btn) btn.setAttribute('aria-label', front === 'a' ? btn.dataset.labelB : btn.dataset.labelA);
  }

  async #shuffle() {
    if (this.hasAttribute('data-busy')) return;
    const outgoing = this.#panels[this.dataset.front];
    const next = this.dataset.front === 'a' ? 'b' : 'a';
    if (this.#reduced.matches || !outgoing.animate) { this.#apply(next); return; }
    this.setAttribute('data-busy', '');
    this.removeAttribute('data-hover-back');
    const toss = outgoing.animate([
      { transform: 'none', zIndex: 3 },
      { transform: 'translate(-34%, 6%) rotate(-9deg) scale(0.97)', zIndex: 3, offset: 0.45 },
      { transform: 'translate(2.6%, -6.5%) rotate(2.5deg) scale(0.975)', zIndex: 0, filter: 'brightness(0.82) saturate(0.9)' }
    ], { duration: 650, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' });
    outgoing.style.transition = 'none';
    setTimeout(() => this.#apply(next), 290);
    try { await toss.finished; } catch (_) { /* cancelled */ }
    requestAnimationFrame(() => { outgoing.style.transition = ''; });
    this.removeAttribute('data-busy');
  }
}

if (!customElements.get('mh-shuffle-deck')) customElements.define('mh-shuffle-deck', MhShuffleDeck);
