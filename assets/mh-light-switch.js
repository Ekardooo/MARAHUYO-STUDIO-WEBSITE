/**
 * <mh-light-switch> — a wall switch flips the stage between panel a (night)
 * and panel b (day). The day scene blooms from the switch's position, which
 * is written to --sx / --sy so the circle grows from under the shopper's click.
 */
class MhLightSwitch extends HTMLElement {
  #ac;
  #switch;

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.#switch = this.querySelector('[data-switch]');
    if (!this.#switch) return;
    this.#apply('a');
    this.#origin();
    this.#switch.addEventListener('click', () => this.#toggle(), { signal });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => this.#origin());
      ro.observe(this);
      signal.addEventListener('abort', () => ro.disconnect());
    }
    this.addEventListener('animationend', () => this.removeAttribute('data-flicker'), { signal });
  }

  disconnectedCallback() { this.#ac?.abort(); }

  #origin() {
    const r = this.getBoundingClientRect();
    const s = this.#switch.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.style.setProperty('--sx', (((s.left + s.width / 2) - r.left) / r.width * 100).toFixed(2) + '%');
    this.style.setProperty('--sy', (((s.top + s.height / 2) - r.top) / r.height * 100).toFixed(2) + '%');
  }

  #toggle() {
    this.#origin();
    this.#apply(this.dataset.state === 'a' ? 'b' : 'a');
    this.removeAttribute('data-flicker');
    void this.offsetWidth;
    this.setAttribute('data-flicker', '');
  }

  #apply(state) {
    this.dataset.state = state;
    this.#switch.setAttribute('aria-checked', String(state === 'b'));
    this.querySelectorAll(':scope > [data-stage] > [data-panel]').forEach((p) => {
      p.inert = p.dataset.panel !== state;
    });
  }
}

if (!customElements.get('mh-light-switch')) customElements.define('mh-light-switch', MhLightSwitch);
