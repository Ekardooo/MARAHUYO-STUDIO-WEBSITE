/** <mh-code-card>: shows the code of a scanned QR (after the # in the address), then the button to use it. */
class MhCodeCard extends HTMLElement {
  connectedCallback() {
    if (this.dataset.ready) return;
    this.dataset.ready = 'true';
    this.stage = this.querySelector('.mhk-stage');
    this.tag = this.querySelector('[data-tag]');
    this.tag.addEventListener('click', () => this.stage.classList.toggle('is-turned'));
    this.querySelector('[data-copy]').addEventListener('click', () => this.#copy(this.code, 'Code copied.'));
    this.querySelector('[data-give]').addEventListener('click', () => this.#give());
    addEventListener('hashchange', () => this.#read());
    this.#read();
  }

  #read() {
    let typed = '';
    try { typed = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken link is the same as no code */ }
    const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const kind = /^MH[A-Z]{10}$/.test(code) ? 'order' : /^GC[A-Z0-9]{6,18}$/.test(code) ? 'gift' : 'none';
    this.code = kind === 'none' ? '' : code;
    this.querySelectorAll('[data-kind]').forEach((el) => { el.hidden = el.dataset.kind !== kind; });
    this.querySelectorAll('[data-front]').forEach((el) => { el.hidden = el.dataset.front !== (kind === 'gift' ? 'gift' : 'order'); });

    const pretty = this.code.replace(/(.{4})(?=.)/g, '$1-');
    this.querySelector('[data-code]').replaceChildren(...(this.code.match(/.{1,4}/g) || []).map((part, i) => {
      const line = document.createElement('b');
      line.textContent = part;
      line.style.setProperty('--i', i);
      return line;
    }));
    const out = this.querySelector('[data-out]');
    out.textContent = pretty;
    for (const el of [out, this.querySelector('[data-more]'), this.querySelector('[data-care]')]) el.hidden = !this.code;

    const open = this.querySelector('[data-open]');
    open.hidden = kind === 'gift';
    open.textContent = kind === 'order' ? 'Open my order' : 'Type my code';
    open.href = this.dataset.go + (kind === 'order' ? `#${this.code}` : '');
    this.querySelector('[data-shop]').hidden = kind !== 'gift';

    this.stage.classList.remove('is-turned');
    clearTimeout(this.timer);
    if (this.code) this.timer = setTimeout(() => this.stage.classList.add('is-turned'), 900);
  }

  async #copy(text, done) {
    const say = this.querySelector('[data-say]');
    try {
      await navigator.clipboard.writeText(text);
      say.textContent = done;
    } catch {
      getSelection().selectAllChildren(this.querySelector('[data-out]'));
      say.textContent = 'Press and hold the code to copy it.';
    }
  }

  async #give() {
    const gift = { title: 'A gift from Marahuyo', text: 'I have a gift for you. Open it here:', url: location.href };
    if (navigator.share) {
      try { await navigator.share(gift); return; } catch (error) { if (error.name === 'AbortError') return; }
    }
    this.#copy(`${gift.text} ${gift.url}`, 'Link copied. Paste it in a message to them.');
  }
}

if (!customElements.get('mh-code-card')) customElements.define('mh-code-card', MhCodeCard);
