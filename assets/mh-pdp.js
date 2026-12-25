// <mh-pdp>: delivery estimate (business days for making, skipping the holidays in snippets/mh-holidays.liquid, calendar days for delivery, Manila time) and rail arrows.
if (!customElements.get('mh-pdp')) {
  customElements.define('mh-pdp', class extends HTMLElement {
    connectedCallback() {
      if (this.ready) return;
      this.ready = true;
      this.eta();
      this.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rail-prev],[data-rail-next]');
        if (!b) return;
        const rail = this.querySelector('#' + (b.dataset.railPrev || b.dataset.railNext));
        if (!rail) return;
        const dir = b.dataset.railNext ? 1 : -1;
        const rtl = getComputedStyle(rail).direction === 'rtl' ? -1 : 1;
        const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
        rail.scrollBy({ left: dir * rtl * rail.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' });
      });
    }

    eta() {
      const box = this.querySelector('[data-eta]');
      if (!box) return;
      const lang = document.documentElement.lang || 'en';
      // "Today" in Manila, as a plain calendar date.
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-');
      const today = new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2]));
      const off = new Set(window.mhHolidays || []);
      const addBiz = (d, n) => { const r = new Date(d); let left = n; while (left > 0) { r.setUTCDate(r.getUTCDate() + 1); const w = r.getUTCDay(); if (w !== 0 && w !== 6 && !off.has(r.toISOString().slice(0, 10))) left--; } return r; };
      const addDays = (d, n) => { const r = new Date(d); r.setUTCDate(r.getUTCDate() + n); return r; };
      const fmt = (d, opts) => new Intl.DateTimeFormat(lang, Object.assign({ timeZone: 'UTC' }, opts)).format(d);
      const n = (k) => Number(box.dataset[k]);
      const madeMax = addBiz(today, n('makeMax'));
      // Both ends of the arrival window count from the finish date, so it can never start before the piece is made.
      const arriveMin = addDays(madeMax, n('shipMin'));
      const arriveMax = addDays(madeMax, n('shipMax'));
      const short = { month: 'short', day: 'numeric' };
      const set = (sel, txt) => { const el = box.querySelector(sel); if (el) el.textContent = txt; };
      set('[data-eta-today]', fmt(today, { weekday: 'short', month: 'short', day: 'numeric' }));
      set('[data-eta-made]', fmt(madeMax, short));
      set('[data-eta-arrive]', fmt(arriveMin, short) + ' – ' + fmt(arriveMax, short));
    }
  });
}
