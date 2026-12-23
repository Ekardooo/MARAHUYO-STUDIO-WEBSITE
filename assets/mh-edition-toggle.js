/**
 * <mh-edition-toggle> — a sliding gold pill switch between two edition cards.
 * Commands (commandfor this element): --edition-a, --edition-b. Clicking an
 * unselected card also selects it. Below 768px only the selected card shows;
 * wider screens show both, with the selected one lifted and the other at rest.
 */
class MhEditionToggle extends HTMLElement {
  #ac;
  #mq = window.matchMedia('(max-width: 767px)');

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.addEventListener('command', (e) => {
      if (e.command === '--edition-a') this.#set('a');
      else if (e.command === '--edition-b') this.#set('b');
    }, { signal });
    this.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      const card = e.target.closest('[data-edition]');
      if (card && card.dataset.edition !== this.dataset.active) this.#set(card.dataset.edition);
    }, { signal });
    this.#mq.addEventListener('change', () => this.#set(this.dataset.active || 'a'), { signal });
    this.#set(this.dataset.active || 'a');
  }

  disconnectedCallback() { this.#ac?.abort(); }

  #set(side) {
    this.dataset.active = side;
    this.querySelectorAll('[data-edition]').forEach((card) => {
      const on = card.dataset.edition === side;
      card.toggleAttribute('data-selected', on);
      card.inert = this.#mq.matches && !on;
    });
    this.querySelectorAll('[data-edition-pill]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.editionPill === side)));
  }
}

if (!customElements.get('mh-edition-toggle')) customElements.define('mh-edition-toggle', MhEditionToggle);
