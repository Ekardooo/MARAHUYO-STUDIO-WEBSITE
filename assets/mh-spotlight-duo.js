/**
 * <mh-spotlight-duo> — a warm spotlight follows the pointer over each direct
 * [data-panel] child, written as --mx / --my in percent of the panel. Keyboard
 * focus inside a panel lights it too.
 */
class MhSpotlightDuo extends HTMLElement {
  #ac;

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.querySelectorAll(':scope > [data-panel]').forEach((panel) => {
      let frame = 0;
      const move = (e) => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const r = panel.getBoundingClientRect();
          panel.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
          panel.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
        });
      };
      panel.addEventListener('pointerenter', (e) => { panel.setAttribute('data-lit', ''); panel.setAttribute('data-touched', ''); this.setAttribute('data-used', ''); move(e); }, { signal });
      panel.addEventListener('pointermove', move, { signal });
      panel.addEventListener('pointerdown', move, { signal });
      panel.addEventListener('pointerleave', () => panel.removeAttribute('data-lit'), { signal });
      panel.addEventListener('focusin', () => panel.setAttribute('data-lit', ''), { signal });
      panel.addEventListener('focusout', () => panel.removeAttribute('data-lit'), { signal });
    });
  }

  disconnectedCallback() { this.#ac?.abort(); }
}

if (!customElements.get('mh-spotlight-duo')) customElements.define('mh-spotlight-duo', MhSpotlightDuo);
