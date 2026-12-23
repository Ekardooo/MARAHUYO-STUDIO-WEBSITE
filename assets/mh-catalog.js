// <mh-catalog>: filter (category, edition, price, availability), sort and grid density for a product grid.
// Desktop/tablet controls and the phone bottom sheet share one state. Density is saved per screen size
// (phone / tablet / desktop) in localStorage under "mh-grid-density".
const PRICE = { p1: [0, 10000], p2: [10000, 70000], p3: [70000, 130000], p4: [130000, Infinity] };

if (!customElements.get('mh-catalog')) {
  customElements.define('mh-catalog', class extends HTMLElement {
    connectedCallback() {
      if (this.ready) return;
      this.ready = true;
      this.grid = this.querySelector('[data-cat-grid]');
      this.items = [...this.grid.children];
      this.state = { cat: 'all', ed: new Set(), price: new Set(), avail: false, sort: 'featured' };
      this.labels = {};
      this.querySelectorAll('[data-cat-inline] input[data-f]').forEach((i) => {
        this.labels[i.dataset.f + ':' + i.value] = i.closest('label').querySelector('span')?.textContent.trim();
      });
      this.sheet = this.querySelector('[data-cat-sheet]');

      // Keep our controls from triggering a surrounding search form's live refresh.
      this.addEventListener('input', (e) => { if (e.target.closest('input[data-f]')) e.stopPropagation(); });
      this.addEventListener('change', (e) => {
        const i = e.target.closest('input[data-f]');
        if (!i) return;
        e.stopPropagation();
        const f = i.dataset.f;
        if (f === 'cat' || f === 'sort') this.state[f] = i.value;
        else if (f === 'avail') this.state.avail = i.checked;
        else this.state[f][i.checked ? 'add' : 'delete'](i.value);
        if (f === 'cat' || f === 'sort') i.closest('details')?.removeAttribute('open');
        this.apply();
      });
      this.addEventListener('click', (e) => {
        const t = e.target;
        const d = t.closest('[data-grid-bp]');
        if (d) return this.density(d.dataset.gridBp, d.dataset.cols);
        const chip = t.closest('[data-chip]');
        if (chip) return this.remove(chip.dataset.chip);
        if (t.closest('[data-cat-clear]')) return this.clear();
        if (t.closest('[data-cat-open-sheet]')) { this.sheet?.showModal(); return; }
        if (t.closest('[data-cat-close-sheet]')) { this.sheet?.close(); return; }
      });
      this.sheet?.addEventListener('click', (e) => { if (e.target === this.sheet) this.sheet.close(); });
      // One dropdown open at a time; outside click or Escape closes it.
      this.querySelectorAll('details.mh-cat-dd').forEach((dd) => dd.addEventListener('toggle', () => {
        if (dd.open) this.querySelectorAll('details.mh-cat-dd[open]').forEach((o) => { if (o !== dd) o.removeAttribute('open'); });
      }));
      this.outside = (e) => { if (!e.target.closest?.('details.mh-cat-dd')) this.querySelectorAll('details.mh-cat-dd[open]').forEach((o) => o.removeAttribute('open')); };
      this.esc = (e) => { if (e.key === 'Escape') this.querySelectorAll('details.mh-cat-dd[open]').forEach((o) => { o.removeAttribute('open'); o.querySelector('summary')?.focus(); }); };
      document.addEventListener('click', this.outside);
      document.addEventListener('keydown', this.esc);
      this.syncDensity();
      this.apply();
    }

    disconnectedCallback() {
      document.removeEventListener('click', this.outside);
      document.removeEventListener('keydown', this.esc);
      this.ready = false;
    }

    density(bp, cols) {
      this.dataset['d' + bp] = cols;
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem('mh-grid-density') || '{}'); } catch (_) { saved = {}; }
      saved[bp] = Number(cols);
      try { localStorage.setItem('mh-grid-density', JSON.stringify(saved)); } catch (_) { /* storage blocked */ }
      this.syncDensity();
    }

    syncDensity() {
      this.querySelectorAll('[data-grid-bp]').forEach((b) => b.setAttribute('aria-pressed', String(this.dataset['d' + b.dataset.gridBp] === b.dataset.cols)));
    }

    match(li) {
      const s = this.state, d = li.dataset;
      if (s.cat !== 'all' && d.cat !== s.cat) return false;
      if (s.ed.size) {
        const eds = (d.ed || '').split(' ');
        if (![...s.ed].some((e) => eds.includes(e))) return false;
      }
      if (s.price.size) {
        if (d.price === '') return false;
        const p = Number(d.price);
        if (![...s.price].some((k) => p >= PRICE[k][0] && p < PRICE[k][1])) return false;
      }
      if (s.avail && d.avail !== '1') return false;
      return true;
    }

    async order() {
      const s = this.state.sort;
      const num = (li, k) => Number(li.dataset[k] || 0);
      let list = [...this.items];
      if (s === 'best') {
        const rank = await this.bestRank();
        if (rank) list.sort((a, b) => (rank.get(a.dataset.pid) ?? 1e6) - (rank.get(b.dataset.pid) ?? 1e6) || num(a, 'i') - num(b, 'i'));
        else list.sort((a, b) => num(a, 'i') - num(b, 'i'));
      } else if (s === 'low' || s === 'high') {
        const dir = s === 'low' ? 1 : -1;
        list.sort((a, b) => {
          const pa = a.dataset.price === '' ? null : num(a, 'price');
          const pb = b.dataset.price === '' ? null : num(b, 'price');
          if (pa === null || pb === null) return (pa === null) - (pb === null);
          return (pa - pb) * dir || num(a, 'i') - num(b, 'i');
        });
      } else if (s === 'new') list.sort((a, b) => num(b, 'new') - num(a, 'new') || num(a, 'i') - num(b, 'i'));
      else if (s === 'cat') list.sort((a, b) => a.dataset.catname.localeCompare(b.dataset.catname) || a.dataset.title.localeCompare(b.dataset.title));
      else list.sort((a, b) => num(a, 'i') - num(b, 'i'));
      list.forEach((li) => this.grid.appendChild(li));
    }

    // Best Selling: read the store's own best-selling order for this listing once, then sort by it.
    async bestRank() {
      if (this.rank !== undefined) return this.rank;
      const url = this.dataset.bestUrl;
      this.rank = null;
      if (!url) return null;
      try {
        const html = await (await fetch(url, { credentials: 'same-origin' })).text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const ids = [...doc.querySelectorAll('[data-cat-grid] [data-pid]')].map((li) => li.dataset.pid);
        if (ids.length) this.rank = new Map(ids.map((id, i) => [id, i]));
      } catch (_) { this.rank = null; }
      return this.rank;
    }

    async apply() {
      let n = 0;
      this.items.forEach((li) => {
        const ok = this.match(li);
        li.hidden = !ok;
        if (ok) n++;
      });
      await this.order();
      const tpl = n === 1 ? this.dataset.tOne : this.dataset.tOther;
      this.querySelectorAll('[data-cat-count]').forEach((c) => { c.textContent = (tpl || '[n]').replace('[n]', n); });
      this.querySelectorAll('[data-cat-show]').forEach((b) => { b.textContent = (this.dataset.tShow || '[n]').replace('[n]', n); });
      this.querySelectorAll('[data-cat-found]').forEach((b) => { b.textContent = (this.dataset.tFound || '[n]').replace('[n]', n); });
      const empty = this.querySelector('[data-cat-empty]');
      if (empty) empty.hidden = n > 0;
      this.sync();
      this.chips();
    }

    active() {
      const s = this.state, out = [];
      if (s.cat !== 'all') out.push('cat:' + s.cat);
      s.ed.forEach((v) => out.push('ed:' + v));
      s.price.forEach((v) => out.push('price:' + v));
      if (s.avail) out.push('avail:1');
      return out;
    }

    sync() {
      const s = this.state;
      this.querySelectorAll('input[data-f]').forEach((i) => {
        const f = i.dataset.f;
        i.checked = f === 'cat' || f === 'sort' ? s[f] === i.value : f === 'avail' ? s.avail : s[f].has(i.value);
        i.closest('label')?.toggleAttribute('data-on', i.checked);
      });
      const all = this.dataset.tAll || 'All';
      const val = (f, list) => this.querySelectorAll('[data-cat-val="' + f + '"]').forEach((el) => { el.textContent = list; });
      const many = (f, set) => (set.size === 0 ? all : set.size === 1 ? this.labels[f + ':' + [...set][0]] : String(set.size));
      val('cat', s.cat === 'all' ? all : this.labels['cat:' + s.cat]);
      val('ed', many('ed', s.ed));
      val('price', many('price', s.price));
      val('avail', s.avail ? this.dataset.tIn || 'In stock' : all);
      val('sort', this.labels['sort:' + s.sort] || '');
      const on = { cat: s.cat !== 'all', ed: s.ed.size > 0, price: s.price.size > 0, avail: s.avail };
      this.querySelectorAll('details.mh-cat-dd').forEach((dd) => {
        const v = dd.querySelector('[data-cat-val]');
        dd.toggleAttribute('data-active', !!(v && on[v.dataset.catVal]));
      });
      const count = this.active().length;
      this.querySelectorAll('[data-cat-badge]').forEach((b) => { b.hidden = !count; b.textContent = count; });
    }

    chips() {
      const box = this.querySelector('[data-cat-chips]');
      if (!box) return;
      const act = this.active();
      box.replaceChildren();
      act.forEach((key) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mh-cat-chip';
        b.dataset.chip = key;
        const label = this.labels[key] || key;
        b.setAttribute('aria-label', (this.dataset.tRemove || '[x]').replace('[x]', label));
        b.innerHTML = '<span></span><span aria-hidden="true">×</span>';
        b.firstChild.textContent = label;
        box.appendChild(b);
      });
      if (act.length) {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'mh-cat-clearall';
        c.dataset.catClear = '';
        c.textContent = this.querySelector('[data-cat-clear]')?.textContent.trim() || 'Clear all';
        box.appendChild(c);
      }
    }

    remove(key) {
      const [f, v] = key.split(':');
      if (f === 'cat') this.state.cat = 'all';
      else if (f === 'avail') this.state.avail = false;
      else this.state[f].delete(v);
      this.apply();
    }

    clear() {
      this.state.cat = 'all';
      this.state.ed.clear();
      this.state.price.clear();
      this.state.avail = false;
      this.apply();
    }
  });
}
