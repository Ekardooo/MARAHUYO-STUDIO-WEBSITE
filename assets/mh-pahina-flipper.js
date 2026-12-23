/**
 * <mh-pahina-flipper> — flip through the photo slides nested in a Pahina booklet.
 * Slides are the caller's [data-slide] figures. Numbered thumbnails are built here.
 * Commands (commandfor this element): --prev, --next, --slide (reads data-index on the
 * invoker), --scan (toggles the WebAR phone preview). Swipe the stage to change slide,
 * tap it to scan; a mouse hovering the stage scans too.
 * setCount(n) shows only the first n slides (the 6 / 9 / 12 slide switcher calls it).
 * Viewed slides pull out to the left, accordion-style; Pahina never shows a page turn.
 */
class MhPahinaFlipper extends HTMLElement {
  #ac;
  #all = [];
  #slides = [];
  #index = 0;
  #playTimer = 0;

  connectedCallback() {
    this.#ac = new AbortController();
    const signal = this.#ac.signal;
    this.#all = [...this.querySelectorAll('[data-slide]')];
    this.#slides = this.#all.slice();
    if (!this.#slides.length) return;
    this.#buildThumbs();

    this.addEventListener('command', (e) => {
      if (e.command === '--prev') this.go(this.#index - 1);
      else if (e.command === '--next') this.go(this.#index + 1);
      else if (e.command === '--slide') this.go(Number(e.source?.dataset.index || 0));
      else if (e.command === '--scan') this.#scan(!this.hasAttribute('data-scanning'));
    }, { signal });

    const stage = this.querySelector('[data-stage]');
    let startX = 0, startY = 0, tracking = false;
    stage?.addEventListener('pointerdown', (e) => { tracking = true; startX = e.clientX; startY = e.clientY; }, { signal });
    stage?.addEventListener('pointerup', (e) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) this.go(this.#index + (dx < 0 ? 1 : -1));
      else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && e.pointerType !== 'mouse') this.#scan(!this.hasAttribute('data-scanning'));
    }, { signal });
    stage?.addEventListener('pointercancel', () => { tracking = false; }, { signal });
    stage?.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.#scan(true); }, { signal });
    stage?.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.#scan(false); }, { signal });

    this.querySelector('[data-thumbs]')?.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      this.go(this.#index + (e.key === 'ArrowRight' ? 1 : -1));
      this.querySelectorAll('[data-thumb]')[this.#index]?.focus();
    }, { signal });

    this.go(0, true);
  }

  setCount(n) {
    if (!this.#all.length) return;
    const count = Math.max(1, Math.min(Number(n) || this.#all.length, this.#all.length));
    this.#slides = this.#all.slice(0, count);
    this.#all.slice(count).forEach((s) => { s.dataset.pos = 'off'; s.inert = true; });
    this.dataset.count = String(count);
    this.#buildThumbs();
    this.go(Math.min(this.#index, count - 1), true);
  }

  disconnectedCallback() {
    this.#ac?.abort();
    clearTimeout(this.#playTimer);
  }

  #buildThumbs() {
    const list = this.querySelector('[data-thumbs]');
    if (!list) return;
    const label = this.dataset.labelSlide || 'Slide [n]';
    list.replaceChildren(...this.#slides.map((slide, i) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.thumb = '';
      btn.dataset.index = String(i);
      btn.setAttribute('commandfor', this.id);
      btn.setAttribute('command', '--slide');
      btn.className = 'mh-pf-thumb';
      const img = slide.querySelector('img');
      if (img) {
        const t = document.createElement('img');
        t.src = img.currentSrc || img.src;
        t.alt = '';
        t.loading = 'lazy';
        t.width = 64;
        t.height = 48;
        btn.append(t);
      }
      const n = document.createElement('span');
      n.textContent = label.replace('[n]', String(i + 1));
      btn.append(n);
      li.append(btn);
      return li;
    }));
  }

  go(i, silent = false) {
    const total = this.#slides.length;
    this.#index = (i + total) % total;
    this.#slides.forEach((slide, k) => {
      const offset = k - this.#index;
      let pos = 'hidden';
      if (offset < 0) pos = 'turned';
      else if (offset === 0) pos = 'current';
      else if (offset <= 3) pos = `stack-${offset}`;
      slide.dataset.pos = pos;
      slide.inert = offset !== 0;
    });
    this.querySelectorAll('[data-thumb]').forEach((b, k) => b.setAttribute('aria-current', String(k === this.#index)));
    const counter = this.querySelector('[data-counter]');
    const of = (this.dataset.labelOf || '[n] / [total]').replace('[n]', String(this.#index + 1)).replace('[total]', String(total));
    if (counter) counter.textContent = of;
    const live = this.querySelector('[data-live]');
    if (live && !silent) live.textContent = of;
    // Scroll only the thumbnail strip (never the page) so the active thumbnail stays in view.
    const list = this.querySelector('[data-thumbs]');
    const thumb = this.querySelectorAll('[data-thumb]')[this.#index];
    if (list && thumb && !silent) {
      const left = thumb.offsetLeft - list.offsetLeft - (list.clientWidth - thumb.offsetWidth) / 2;
      list.scrollTo({ left, behavior: 'smooth' });
    }
    this.#syncPhone();
    if (this.hasAttribute('data-scanning')) this.#scan(true, true);
  }

  #syncPhone() {
    const src = this.#slides[this.#index]?.querySelector('img');
    const screen = this.querySelector('[data-phone-img]');
    if (src && screen) screen.src = src.currentSrc || src.src;
  }

  #scan(on, restart = false) {
    clearTimeout(this.#playTimer);
    const video = this.querySelector('.mh-pf-video');
    const btn = this.querySelector('[data-scan-btn]');
    if (!on) {
      this.removeAttribute('data-scanning');
      this.removeAttribute('data-playing');
      video?.pause?.();
      btn?.setAttribute('aria-pressed', 'false');
      return;
    }
    if (restart) this.removeAttribute('data-playing');
    this.setAttribute('data-scanning', '');
    btn?.setAttribute('aria-pressed', 'true');
    this.#playTimer = setTimeout(() => {
      this.setAttribute('data-playing', '');
      video?.play?.().catch(() => {});
    }, 900);
  }
}

if (!customElements.get('mh-pahina-flipper')) customElements.define('mh-pahina-flipper', MhPahinaFlipper);
