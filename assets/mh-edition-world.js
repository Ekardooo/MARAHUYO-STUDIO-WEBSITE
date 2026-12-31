/**
 * <mh-edition-world> — page-wide Diwa / Tala / Hiraya switch. Sets data-edition on
 * itself so every child styled by edition (cards, prices, links marked
 * data-only="diwa|tala|hiraya") follows. Commands (commandfor this element):
 * --diwa, --tala, --hiraya. Tala works only when a Tala pill is rendered.
 * Starts from ?edition= or the last choice this session.
 * A compact floating switch appears once the top switch scrolls away.
 */
class MhEditionWorld extends HTMLElement {
  #ac;
  #io;

  #valid(ed) {
    if (ed === 'diwa' || ed === 'hiraya') return true;
    return ed === 'tala' && !!this.querySelector('[data-ew-pill="tala"]');
  }

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.addEventListener('command', (e) => {
      const ed = String(e.command || '').replace(/^--/, '');
      if (this.#valid(ed)) this.#set(ed, true);
    }, { signal });
    // Buttons inside the page body that can't know this element's id.
    this.addEventListener('click', (e) => {
      const proxy = e.target.closest('[data-ew-proxy]');
      if (proxy) this.#set(this.#valid(proxy.dataset.ewProxy) ? proxy.dataset.ewProxy : 'diwa', true);
    }, { signal });

    let start = (new URLSearchParams(window.location.search).get('edition') || '').toLowerCase(); start = ({ vintage: 'diwa', premium: 'hiraya' })[start] || start;
    if (!this.#valid(start)) {
      try { start = sessionStorage.getItem('mh-edition-v2') || ''; } catch (_) { start = ''; }
    }
    this.#set(this.#valid(start) ? start : (this.dataset.edition || 'diwa'), false);

    const bar = this.querySelector('[data-ew-bar]');
    const float = this.querySelector('[data-ew-float]');
    if (bar && float && 'IntersectionObserver' in window) {
      const seen = { bar: true, world: true };
      this.#io = new IntersectionObserver((entries) => {
        entries.forEach((en) => { seen[en.target === bar ? 'bar' : 'world'] = en.isIntersecting; });
        float.toggleAttribute('data-visible', !seen.bar && seen.world);
      });
      this.#io.observe(bar);
      this.#io.observe(this);
    }
  }

  disconnectedCallback() {
    this.#ac?.abort();
    this.#io?.disconnect();
  }

  #set(edition, remember) {
    this.dataset.edition = edition;
    this.querySelectorAll('[data-ew-pill]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ewPill === edition)));
    const status = this.querySelector('[data-ew-status]');
    if (status) status.textContent = status.dataset[edition] || '';
    if (remember) {
      try { sessionStorage.setItem('mh-edition-v2', edition); } catch (_) { /* storage blocked */ }
    }
  }
}

if (!customElements.get('mh-edition-world')) customElements.define('mh-edition-world', MhEditionWorld);
