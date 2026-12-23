/**
 * <mh-search-glow> — the Memory Finder hero on the search page.
 * Sets --glow (0 to 1) from how much the buyer has typed, so the sunburst
 * blooms brighter as the search takes shape. While the field is empty and
 * unfocused, it types example searches into the placeholder (skipped when the
 * buyer prefers reduced motion).
 */
class SearchGlow extends HTMLElement {
  #ac;
  #timer;

  connectedCallback() {
    this.#ac = new AbortController();
    const input = this.querySelector('input[name="q"]');
    if (!input) return;
    const { signal } = this.#ac;
    const update = () => this.style.setProperty('--glow', String(Math.min(input.value.trim().length / 10, 1)));
    input.addEventListener('input', update, { signal });
    update();

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let phrases = [];
    try { phrases = JSON.parse(this.dataset.phrases || '[]'); } catch { phrases = []; }
    if (reduce || !phrases.length) return;

    const base = input.getAttribute('placeholder') || '';
    let phrase = 0;
    let chars = 0;
    let deleting = false;
    const tick = () => {
      if (input.value !== '' || document.activeElement === input) {
        input.setAttribute('placeholder', base);
        this.#timer = setTimeout(tick, 900);
        return;
      }
      const text = phrases[phrase];
      chars += deleting ? -1 : 1;
      input.setAttribute('placeholder', text.slice(0, chars) + (deleting ? '' : '|'));
      let delay = deleting ? 35 : 70;
      if (!deleting && chars >= text.length) { deleting = true; delay = 1600; }
      if (deleting && chars <= 0) { deleting = false; phrase = (phrase + 1) % phrases.length; delay = 400; }
      this.#timer = setTimeout(tick, delay);
    };
    this.#timer = setTimeout(tick, 1200);
    signal.addEventListener('abort', () => clearTimeout(this.#timer));
  }

  disconnectedCallback() {
    this.#ac?.abort();
  }
}

if (!customElements.get('mh-search-glow')) customElements.define('mh-search-glow', SearchGlow);
