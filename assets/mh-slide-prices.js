// <mh-slide-prices>: when a Pahina slide-count chip changes, swap the Diwa and Hiraya prices inside it.
if (!customElements.get('mh-slide-prices')) {
  customElements.define('mh-slide-prices', class extends HTMLElement {
    connectedCallback() {
      this.addEventListener('change', (e) => {
        const input = e.target.closest('input[data-sp-count]');
        if (input) this.apply(input.value);
      });
    }

    apply(count) {
      let all = {};
      try { all = JSON.parse(this.querySelector('script[data-sp-prices]')?.textContent || '{}'); } catch { return; }
      const prices = all[count];
      if (!prices) return;
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.querySelectorAll('[data-sp-price]').forEach((el) => {
        const next = prices[el.dataset.spPrice];
        if (!next || el.textContent === next) return;
        el.textContent = next;
        if (!still && el.animate) {
          el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,.8,.24,1)' });
        }
      });
    }
  });
}
