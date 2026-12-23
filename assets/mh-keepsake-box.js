/**
 * <mh-keepsake-box> — the cart page's gold ribbon.
 * Liquid writes which steps are already done (data-step-chosen / -touch / -note).
 * The gift-note step also follows the note textarea (#cart-note) live, so the
 * ribbon ties the moment the buyer writes their first words. Partial refreshes
 * replace this element, and it re-reads its state on connect.
 */
class KeepsakeBox extends HTMLElement {
  #ac;

  connectedCallback() {
    this.#ac = new AbortController();
    const cart = this.closest('s-cart') ?? this.parentElement;
    const note = cart?.querySelector('textarea[name="note"]');
    if (note) {
      this.#setNote(note.value.trim() !== '');
      note.addEventListener('input', () => this.#setNote(note.value.trim() !== ''), { signal: this.#ac.signal });
    }
    this.#render(false);
    // Tie the bow a beat after the box opens so the buyer sees it happen.
    requestAnimationFrame(() => requestAnimationFrame(() => this.toggleAttribute('data-ready', true)));
  }

  disconnectedCallback() {
    this.#ac?.abort();
  }

  #setNote(hasNote) {
    if (hasNote === this.hasAttribute('data-step-note')) return;
    this.toggleAttribute('data-step-note', hasNote);
    this.#render(true);
  }

  #render(announce) {
    const steps = ['data-step-chosen', 'data-step-touch', 'data-step-note'].filter((a) => this.hasAttribute(a)).length;
    this.style.setProperty('--p', String(steps / 3));
    const wasDone = this.hasAttribute('data-done');
    const done = steps === 3;
    this.toggleAttribute('data-done', done);
    const status = this.querySelector('[data-ribbon-status]');
    if (status && announce && done !== wasDone) {
      status.textContent = done ? this.dataset.doneText : this.dataset.hintText;
    }
  }
}

if (!customElements.get('mh-keepsake-box')) customElements.define('mh-keepsake-box', KeepsakeBox);
