/**
 * <mh-code-maker> — the owner's order code maker (snippets/mh-page-code-maker.liquid).
 * Works out the gift card amount from live shop prices and writes the "Paid order" details that
 * templates/search.paid-order.liquid reads. Nothing is sent or saved from this page.
 */
// Letters only: Shopify puts dashes around numbers in an entry's handle, and then the exact lookup would miss it. No O, I or L.
const MHM_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
// The shop's shipping rule: first order with a main product is free, and so is ₱1,250 or more. Same as Shopify's settings.
// While Theme settings > free_shipping_all is on, every order ships free (data-free-shipping).
const MHM_SHIPPING = 15000;
const MHM_FREE_FROM = 125000;
// Main products come first in the list, and count for free shipping on a first order.
const MHM_MAIN = ['silahis-memory-lamp', 'gunita-photo-magnets', 'pahina-memory-booklet', 'pahina-booklet-no-photos'];
const MHM_DETAILS = {
  'silahis-memory-lamp': ['Name / Title', 'Quote', 'Base Design', 'Stain Finish', 'Light Color', 'Notes'],
  'gunita-photo-magnets': ['Names', 'Dates', 'Videos', 'Notes'],
  'pahina-memory-booklet': ['Cover Title', 'Cover Colour', 'Message', 'Notes'],
  'pahina-booklet-no-photos': ['Cover Title', 'Cover Colour', 'Message', 'Notes'],
};
const peso = (cents) => `₱${(cents / 100).toLocaleString('en-PH', { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
const plain = (cents) => String(cents / 100);

class MhCodeMaker extends HTMLElement {
  #copies = {};

  connectedCallback() {
    if (this.dataset.ready) return;
    this.dataset.ready = 'true';
    this.catalog = JSON.parse(document.getElementById('mhm-catalog').textContent).filter(Boolean);
    const order = (p) => (MHM_MAIN.includes(p.h) ? MHM_MAIN.indexOf(p.h) : 9);
    this.catalog.sort((a, b) => order(a) - order(b) || a.t.localeCompare(b.t));
    this.#addLine();
    this.addEventListener('input', () => this.#changed());
    this.addEventListener('click', (event) => this.#click(event));
  }

  $(selector) { return this.querySelector(selector); }

  #click(event) {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[data-add]')) this.#addLine();
    if (button.matches('[data-remove]')) { button.closest('.mhm-line').remove(); this.#changed(); }
    if (button.matches('[data-make]')) this.#make();
    if (button.matches('[data-new]')) location.reload();
    if (button.dataset.copy) this.#copy(button);
  }

  #addLine() {
    const line = this.$('[data-line]').content.firstElementChild.cloneNode(true);
    const product = line.querySelector('[data-product]');
    const variant = line.querySelector('[data-variant]');
    const details = line.querySelector('[data-details]');
    this.catalog.forEach((p) => product.add(new Option(p.t, p.h)));
    const fill = () => {
      const chosen = this.catalog.find((p) => p.h === product.value);
      variant.replaceChildren(...chosen.v.map((v) => new Option(`${v.t === 'Default Title' ? 'Isa lang' : v.t}, ${peso(v.c)}`, v.id)));
      details.value = (MHM_DETAILS[chosen.h] || ['Notes']).map((key) => `${key}: `).join('\n');
    };
    product.addEventListener('input', fill); // runs before the page-wide input listener adds up the prices
    fill();
    this.$('[data-lines]').append(line);
    this.#changed();
  }

  #lines() {
    return [...this.querySelectorAll('.mhm-line')].map((line) => {
      const h = line.querySelector('[data-product]').value;
      const id = Number(line.querySelector('[data-variant]').value);
      const variant = this.catalog.find((p) => p.h === h).v.find((v) => v.id === id);
      const q = Math.max(1, Math.round(Number(line.querySelector('[data-qty]').value)) || 1);
      const p = {};
      let last = '';
      line.querySelector('[data-details]').value.split('\n').forEach((row) => {
        const at = row.indexOf(':');
        const key = at > 0 && at <= 30 ? row.slice(0, at).trim() : '';
        const value = key ? row.slice(at + 1).trim() : row.trim();
        if (key) last = key;
        if (!value) return;
        const name = key || last || 'Notes';
        p[name] = p[name] ? `${p[name]}\n${value}` : value;
      });
      return { h, id, q, p, cents: variant.c * q };
    });
  }

  #money() {
    const lines = this.#lines();
    const shop = lines.reduce((sum, line) => sum + line.cents, 0);
    const typed = Math.round(Number(this.$('[data-agreed]').value.replace(/[₱,\s]/g, '')) * 100);
    const badPrice = Number.isNaN(typed) || typed < 0 || typed > shop;
    const items = typed && !badPrice ? typed : shop;
    const first = this.$('[name="first"]:checked').value === 'yes' && lines.some((line) => MHM_MAIN.includes(line.h));
    const shipping = 'freeShipping' in this.dataset || first || items >= MHM_FREE_FROM ? 0 : MHM_SHIPPING;
    return { lines, shop, less: shop - items, shipping, total: items + shipping, badPrice };
  }

  /** Any edit makes the old code wrong, so it is hidden and the payment has to be checked again. */
  #changed() {
    const { shop, less, shipping, total } = this.#money();
    const rows = [['Presyo sa shop', peso(shop)]];
    if (less) rows.push(['Bawas', `− ${peso(less)}`]);
    rows.push(['Shipping', shipping ? peso(shipping) : 'Libre'], ['Dapat nabayaran', peso(total)]);
    this.$('[data-sum]').replaceChildren(...rows.flatMap(([a, b]) => {
      const dt = document.createElement('dt'); dt.textContent = a;
      const dd = document.createElement('dd'); dd.textContent = b;
      return [dt, dd];
    }));
    this.$('[data-total]').textContent = peso(total);
    this.$('[data-err]').textContent = '';
    if (this.total !== undefined && this.total !== total) this.$('[data-paid]').checked = false;
    this.total = total;
    this.$('[data-result]').hidden = true;
  }

  #random(length) {
    const limit = 256 - (256 % MHM_LETTERS.length);
    let out = '';
    while (out.length < length) {
      for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
        if (byte < limit && out.length < length) out += MHM_LETTERS[byte % MHM_LETTERS.length];
      }
    }
    return out;
  }

  #make() {
    const { lines, less, total, badPrice } = this.#money();
    const error = badPrice ? 'Mas mataas sa presyo ng shop ang napag-usapang presyo, o hindi ito numero. Pakitingnan.'
      : !this.$('[data-paid]').checked ? 'I-tick muna na nakita mo na ang buong bayad.' : '';
    this.$('[data-err]').textContent = error;
    if (error) return;

    const code = `MH${this.#random(10)}`;
    const pretty = code.replace(/(.{4})(?=.)/g, '$1-');
    const discount = less ? `SET${this.#random(9)}` : '';
    const name = this.$('[data-name]').value.trim();
    const link = `${this.dataset.link}#${pretty}`;
    const order = { name, discount, items: lines.map(({ h, id, q, p }) => ({ h, id, q, p })) };
    const message = `Hi${name ? ` ${name}` : ''}! Natanggap na namin ang bayad mo, salamat!\n\n`
      + `Ito ang order code mo: ${pretty}\n\n`
      + `1. Buksan ito: ${link}\n`
      + '2. I-check ang pangalan, petsa at mga detalye.\n'
      + '3. Pindutin ang Go to checkout, ilagay ang address, number at email mo, tapos tapusin ang order. Wala ka nang babayaran.\n\n'
      + 'Isang beses lang magagamit ang code, kaya huwag mo itong ibigay sa iba. Kapag may mali, message mo muna kami bago mag-checkout.';

    this.#copies = { code, amount: plain(total), order: JSON.stringify(order), message, discount, less: plain(less) };
    this.$('[data-code]').textContent = pretty;
    this.$('[data-amount]').textContent = peso(total);
    this.$('[data-less]').textContent = peso(less);
    this.$('[data-discount-step]').hidden = !less;
    this.$('[data-message]').textContent = message;
    this.$('[data-test]').href = link;
    this.querySelectorAll('[data-copy].done').forEach((el) => el.classList.remove('done'));
    this.$('[data-result]').hidden = false;
    this.$('[data-result-title]').focus();
  }

  async #copy(button) {
    const text = this.#copies[button.dataset.copy];
    try {
      await navigator.clipboard.writeText(text);
      button.classList.add('done');
      this.$('[data-status]').textContent = 'Na-copy na.';
    } catch {
      prompt('I-copy ito:', text);
    }
  }
}

if (!customElements.get('mh-code-maker')) customElements.define('mh-code-maker', MhCodeMaker);
