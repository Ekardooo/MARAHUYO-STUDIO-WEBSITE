/**
 * <mh-flip-reveal> — a 3D card with a panel on each face.
 * [data-flip-to="a|b"] buttons pick a face; [data-flip-toggle] turns the card.
 * Hovering the toggle tilts the card slightly, as if lifting its corner.
 */
class MhFlipReveal extends HTMLElement {
  #ac;
  #mq = window.matchMedia('(max-width: 767px)');

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.#set(this.#mq.matches ? (this.dataset.mobileSide || 'a') : 'a');
    this.addEventListener('click', (e) => {
      const to = e.target.closest('[data-flip-to]');
      if (to) { this.#set(to.dataset.flipTo); return; }
      if (e.target.closest('[data-flip-toggle]')) this.#set(this.dataset.side === 'a' ? 'b' : 'a');
    }, { signal });
    const corner = this.querySelector('[data-flip-toggle]');
    corner?.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.setAttribute('data-peek', ''); }, { signal });
    corner?.addEventListener('pointerleave', () => this.removeAttribute('data-peek'), { signal });
  }

  disconnectedCallback() { this.#ac?.abort(); }

  #set(side) {
    this.removeAttribute('data-peek');
    this.dataset.side = side;
    this.querySelectorAll(':scope > [data-card] > [data-panel]').forEach((p) => {
      p.inert = p.dataset.panel !== side;
    });
    this.querySelectorAll('[data-flip-to]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.flipTo === side)));
  }
}

if (!customElements.get('mh-flip-reveal')) customElements.define('mh-flip-reveal', MhFlipReveal);
