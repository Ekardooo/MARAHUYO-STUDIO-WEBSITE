/**
 * <mh-my-code> — order code page (snippets/mh-page-my-code.liquid).
 * 1. Looks the code up at /search?view=paid-order and shows the items it stands for.
 * 2. Puts those items in the cart, then applies the gift card that has the same code, so the order is already paid.
 * If the gift card can't be applied from here, the buyer is shown how to paste the code at checkout.
 * A rejected or empty gift card never reaches checkout, so nobody is asked to pay twice.
 * A free order has no gift card; its one-time discount codes must bring the items to zero instead.
 * The buyer can go to checkout, or keep shopping: extra items are the only thing left to pay (snippets/mh-cart-paid.liquid).
 */
const MH_CODE_LENGTH = 12;
const MH_API = '/api/2026-10/graphql.json';
const MH_APPLY = `mutation ApplyOrderCode($cartId: ID!, $codes: [String!]!) {
  cartGiftCardCodesUpdate(cartId: $cartId, giftCardCodes: $codes) {
    cart { checkoutUrl appliedGiftCards { lastCharacters amountUsed { amount } balance { amount } } }
    userErrors { message }
    warnings { message }
  }
}`;
const MH_TEXT = {
  short: 'The code has 12 letters. Please check it against your tag or our chat message.',
  missing: 'We could not find that code. Please check it against your tag or our chat message.',
  offline: 'We could not check your code just now. Please check your internet and try again.',
  sold: 'One of these items can’t be ordered right now. Your payment is safe. Please message us so we can fix it.',
  used: 'This code can’t be used now. If you already checked out, your order is in My orders. If not, please message us and don’t pay again.',
  again: 'This code has already been used, or it was turned off. Please message us if you did not use it.',
  cart: 'We could not put your items in the cart. Please try again.',
};

class MhMyCode extends HTMLElement {
  #code = '';
  #order = null;

  connectedCallback() {
    if (this.dataset.ready) return;
    this.dataset.ready = 'true';
    this.form = this.querySelector('[data-form]');
    this.input = this.form.elements.code;
    this.scene = this.querySelector('[data-scene]');
    this.box = this.querySelector('[data-box]');

    this.input.addEventListener('input', () => this.#typed());
    this.form.addEventListener('submit', (event) => { event.preventDefault(); this.#open(); });
    this.querySelector('[data-checkout]').addEventListener('click', (event) => this.#fill(event.currentTarget));
    this.querySelector('[data-more]').addEventListener('click', (event) => this.#fill(event.currentTarget, this.dataset.shop));
    this.querySelector('[data-again]').addEventListener('click', () => this.#reset());
    this.querySelector('[data-copy]').addEventListener('click', (event) => this.#copy(event.currentTarget));
    this.#turnable();

    // The link we send in chat ends with #CODE. The part after # never leaves the phone.
    const fromLink = decodeURIComponent(location.hash.slice(1));
    if (fromLink) {
      this.input.value = fromLink;
      history.replaceState(null, '', location.pathname + location.search);
    }
    if (this.input.value) this.#typed();
  }

  #clean(value) { return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, MH_CODE_LENGTH); }
  #pretty(code) { return code.replace(/(.{4})(?=.)/g, '$1-'); }

  #typed() {
    const caretAtEnd = this.input.selectionStart === this.input.value.length;
    const code = this.#clean(this.input.value);
    const before = this.#clean(this.input.value.slice(0, this.input.selectionStart)).length;
    this.input.value = this.#pretty(code);
    if (!caretAtEnd) {
      const caret = this.#pretty(code.slice(0, before)).length;
      this.input.setSelectionRange(caret, caret);
    }
    this.#say('[data-msg]', '');
    this.#light(code.length);
  }

  #light(count) {
    this.querySelectorAll('[data-ray]').forEach((ray, i) => ray.classList.toggle('on', i < count));
    this.scene.style.setProperty('--lit', count / MH_CODE_LENGTH);
  }

  #say(where, text) {
    const el = this.querySelector(where);
    el.textContent = text;
    if (where === '[data-msg]') this.input.toggleAttribute('aria-invalid', Boolean(text));
    if (!text) return;
    this.scene.classList.remove('is-no');
    void this.scene.offsetWidth;
    this.scene.classList.add('is-no');
  }

  #show(step) {
    this.querySelectorAll('[data-step]').forEach((el) => { el.hidden = el.dataset.step !== step; });
    this.querySelector(`[data-step="${step}"] :is([tabindex="-1"], input)`)?.focus({ preventScroll: step === 'order' });
  }

  #busy(button, text) {
    button.dataset.label ??= button.textContent;
    button.setAttribute('aria-busy', String(Boolean(text)));
    button.disabled = Boolean(text);
    button.textContent = text || button.dataset.label;
  }

  async #open() {
    const code = this.#clean(this.input.value);
    if (code.length < MH_CODE_LENGTH) { this.#say('[data-msg]', MH_TEXT.short); this.input.focus(); return; }
    const button = this.querySelector('[data-open]');
    this.#busy(button, 'Opening…');
    try {
      const url = `${this.dataset.search}?view=paid-order&type=product&q=${encodeURIComponent(code.toLowerCase())}`;
      const [order, cart] = await Promise.all([this.#json(url), this.#json(this.#path('cart.js')).catch(() => null)]);
      if (!order.ok) { this.#say('[data-msg]', MH_TEXT.missing); return; }
      this.#code = code;
      this.#order = order;
      this.#render(cart);
    } catch {
      this.#say('[data-msg]', MH_TEXT.offline);
    } finally {
      this.#busy(button, '');
    }
  }

  #render(cart) {
    const { name, items } = this.#order;
    this.querySelector('[data-hello]').textContent = name ? `${name}, here is your order` : 'Here is your order';
    const list = this.querySelector('[data-items]');
    const rise = this.querySelector('[data-rise]');
    list.replaceChildren();
    rise.replaceChildren();
    items.forEach((item) => {
      const row = document.createElement('li');
      const picture = document.createElement(item.image ? 'img' : 'i');
      if (item.image) { picture.src = item.image; picture.alt = ''; }
      const text = document.createElement('div');
      const title = document.createElement('b');
      title.textContent = (item.quantity > 1 ? `${item.quantity} × ` : '') + (item.title || 'Item');
      text.append(title);
      if (item.variant) { const v = document.createElement('span'); v.textContent = item.variant; text.append(v); }
      const details = Object.entries(item.properties).filter(([key]) => !key.startsWith('_'));
      if (details.length) {
        const dl = document.createElement('dl');
        details.forEach(([key, value]) => {
          const line = document.createElement('div');
          const dt = document.createElement('dt'); dt.textContent = `${key}: `;
          const dd = document.createElement('dd'); dd.textContent = value;
          line.append(dt, dd);
          dl.append(line);
        });
        text.append(dl);
      }
      row.append(picture, text);
      list.append(row);
    });
    const pictures = items.filter((item) => item.image).slice(0, 3);
    pictures.forEach((item, i) => {
      const img = new Image();
      img.src = item.image;
      img.alt = '';
      img.style.setProperty('--x', `${(i - (pictures.length - 1) / 2) * 92}px`);
      rise.append(img);
    });

    const soldOut = items.some((item) => !item.available);
    this.querySelector('[data-checkout]').hidden = soldOut;
    this.querySelector('[data-more]').hidden = soldOut;
    this.querySelector('[data-keep]').checked = false;
    this.querySelector('[data-cart-note]').hidden = soldOut || !this.#others(cart).length;
    this.#say('[data-order-msg]', soldOut ? MH_TEXT.sold : '');
    this.#show('order');
    requestAnimationFrame(() => requestAnimationFrame(() => this.scene.classList.add('is-open')));
    this.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  /** What is in the cart now, without items from an order code: those go in again when their code is opened. */
  #others(cart) { return (cart?.items || []).filter((line) => !line.properties?._code); }

  /** Puts the order in the cart, pays it, then goes to checkout, or to `next` to add more. */
  async #fill(button, next = '') {
    const buttons = [this.querySelector('[data-checkout]'), this.querySelector('[data-more]')];
    const done = () => { this.#busy(button, ''); buttons.forEach((b) => { b.disabled = false; }); };
    this.#say('[data-order-msg]', '');
    buttons.forEach((b) => { b.disabled = true; });
    this.#busy(button, 'Filling your cart…');
    const last = this.#code.slice(-4);
    let old = null;
    let filled = null;
    try {
      old = await this.#json(this.#path('cart.js'));
      const kept = this.querySelector('[data-keep]').checked ? this.#others(old) : [];
      await this.#post('cart/clear.js', {});
      await this.#post('cart/add.js', {
        items: [
          ...this.#order.items.map(({ id, quantity, properties }) => ({ id, quantity, properties: { ...properties, _code: last } })),
          ...kept.map(MhMyCode.#line),
        ],
      });
      filled = await this.#post('cart/update.js', {
        attributes: { 'Paid in chat': `Code ending ${last}`, _paid: '' },
        ...(this.#order.discount ? { discount: this.#order.discount } : {}),
      });
    } catch {
      await this.#restore(old);
      done();
      this.#say('[data-order-msg]', MH_TEXT.cart);
      return;
    }

    this.#busy(button, 'Adding your payment…');
    const paid = this.#order.free ? this.#covered(filled) : await this.#pay();
    if (paid.status === 'ok') {
      if (paid.cents) await this.#post('cart/update.js', { attributes: { _paid: String(paid.cents) } }).catch(() => {});
      location.href = next || paid.url;
      // Coming back with the phone's back button shows this page as it was left.
      setTimeout(done, 4000);
      return;
    }
    done();
    if (paid.status === 'rejected') {
      await this.#restore(old);
      this.#say('[data-order-msg]', this.#order.free ? MH_TEXT.again : MH_TEXT.used);
      buttons.forEach((b) => { b.hidden = true; });
      return;
    }
    this.querySelector('[data-code-out]').textContent = this.#pretty(this.#code);
    this.#show('paste');
  }

  static #line(line) { return { id: line.variant_id, quantity: line.quantity, properties: line.properties || {} }; }

  /** A free order: Shopify must have accepted every code, and taken the full price of these items off the cart. */
  #covered(cart) {
    const asked = this.#order.discount.toUpperCase().split(',');
    const taken = (cart.discount_codes || []).filter((d) => d.applicable).map((d) => d.code.toUpperCase());
    const main = asked[0]; // the second code, if any, is for the shipping, which Shopify only checks with an address
    const price = cart.items.filter((line) => line.properties?._code).reduce((sum, line) => sum + line.original_line_price, 0);
    const ok = main && taken.includes(main) && cart.original_total_price - cart.total_price >= price;
    return ok ? { status: 'ok', url: '/checkout' } : { status: 'rejected' };
  }

  /** ok: the card is on the cart. rejected: Shopify refused it or it is empty. unknown: we could not ask. */
  async #pay() {
    try {
      const { token } = await this.#json(this.#path('cart.js'));
      const response = await fetch(MH_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: MH_APPLY, variables: { cartId: `gid://shopify/Cart/${token}`, codes: [this.#code] } }),
      });
      if (!response.ok) return { status: 'unknown' };
      const result = (await response.json()).data?.cartGiftCardCodesUpdate;
      if (!result) return { status: 'unknown' };
      const card = result.cart?.appliedGiftCards?.find(
        ({ lastCharacters }) => this.#code.endsWith(String(lastCharacters).toUpperCase()),
      );
      if (card && Number(card.amountUsed.amount) + Number(card.balance.amount) > 0) {
        return {
          status: 'ok',
          url: result.cart.checkoutUrl || '/checkout',
          cents: Math.round((Number(card.amountUsed.amount) + Number(card.balance.amount)) * 100),
        };
      }
      if (card || (result.cart && !result.cart.appliedGiftCards?.length)) return { status: 'rejected' };
      return { status: 'unknown' };
    } catch {
      return { status: 'unknown' };
    }
  }

  async #restore(old) {
    if (!old) return;
    try {
      await this.#post('cart/clear.js', {});
      const codes = (old.discount_codes || []).map((d) => d.code).join(',');
      await this.#post('cart/update.js', {
        attributes: { 'Paid in chat': old.attributes?.['Paid in chat'] || '', _paid: old.attributes?._paid || '' },
        discount: codes,
      });
      if (old.items.length) await this.#post('cart/add.js', { items: old.items.map(MhMyCode.#line) });
    } catch { /* The message on screen matters more than the old cart. */ }
  }

  #reset() {
    this.#order = null;
    this.scene.classList.remove('is-open');
    this.input.value = '';
    this.#typed();
    this.#show('code');
  }

  async #copy(button) {
    try {
      await navigator.clipboard.writeText(this.#code);
      button.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(this.querySelector('[data-code-out]'));
    }
  }

  #path(file) { return `${this.dataset.root.replace(/\/$/, '')}/${file}`; }

  async #json(url, options) {
    const response = await fetch(url, { cache: 'no-store', ...options });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }

  #post(file, body) {
    return this.#json(this.#path(file), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  }

  /** Drag to turn the box. Only sideways drags count, so the page still scrolls on phones. */
  #turnable() {
    let start = null;
    let turn = -28;
    this.scene.addEventListener('pointerdown', (event) => {
      start = { x: event.clientX, turn };
      this.box.classList.add('is-held');
      this.scene.setPointerCapture(event.pointerId);
    });
    this.scene.addEventListener('pointermove', (event) => {
      if (!start) return;
      turn = start.turn + (event.clientX - start.x) * 0.5;
      this.scene.style.setProperty('--ry', `${turn}deg`);
    });
    const end = () => { start = null; this.box.classList.remove('is-held'); };
    this.scene.addEventListener('pointerup', end);
    this.scene.addEventListener('pointercancel', end);
  }
}

if (!customElements.get('mh-my-code')) customElements.define('mh-my-code', MhMyCode);
