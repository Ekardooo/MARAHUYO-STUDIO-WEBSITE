/**
 * <mh-tilt-cards> — each direct [data-panel] child leans toward a mouse
 * pointer and carries a glare spot at --gx / --gy. Touch and pen get a one-time
 * sheen when the card scrolls into view instead of a tilt.
 */
class MhTiltCards extends HTMLElement {
  #ac;
  #reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    const max = parseFloat(this.dataset.max) || 7;
    const cards = [...this.querySelectorAll(':scope > [data-panel]')];

    cards.forEach((card) => {
      let frame = 0;
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || this.#reduced.matches) return;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const r = card.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width;
          const y = (e.clientY - r.top) / r.height;
          card.setAttribute('data-active', '');
          card.style.setProperty('--ry', ((x - 0.5) * 2 * max).toFixed(2) + 'deg');
          card.style.setProperty('--rx', ((0.5 - y) * 2 * max * 0.75).toFixed(2) + 'deg');
          card.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
          card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
        });
      }, { signal });
      card.addEventListener('pointerleave', () => {
        cancelAnimationFrame(frame);
        card.removeAttribute('data-active');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      }, { signal });
      card.addEventListener('animationend', () => card.removeAttribute('data-sheen'), { signal });
    });

    if (!this.#reduced.matches && 'IntersectionObserver' in window && window.matchMedia('(hover: none)').matches) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          io.unobserve(en.target);
          en.target.setAttribute('data-sheen', '');
        });
      }, { threshold: 0.6 });
      cards.forEach((c) => io.observe(c));
      signal.addEventListener('abort', () => io.disconnect());
    }
  }

  disconnectedCallback() { this.#ac?.abort(); }
}

if (!customElements.get('mh-tilt-cards')) customElements.define('mh-tilt-cards', MhTiltCards);
