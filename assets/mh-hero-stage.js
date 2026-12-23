// <mh-hero-stage>: the homepage hero shows one hero keepsake at a time. Medallion buttons switch it; it
// prev/next arrows and progress dots follow along; it advances on its own every few seconds (paused on hover, focus, hidden tab or reduced motion); phones can swipe.
// Elements carrying data-stage-href-<key> (e.g. the Personalize button) follow the keepsake on display.
if (!customElements.get('mh-hero-stage')) {
  customElements.define('mh-hero-stage', class extends HTMLElement {
    connectedCallback() {
      this.keys = [...this.querySelectorAll('[data-stage-pick]')].map((b) => b.dataset.stagePick);
      if (!this.keys.length) return;
      const fit = () => this.style.setProperty("--mh-hero-top", Math.max(0, Math.round(this.getBoundingClientRect().top + scrollY)) + "px");
      fit(); addEventListener("resize", fit); addEventListener("load", fit);
      this.ms = Number(this.dataset.interval || 6500);
      this.style.setProperty('--mh-stage-ms', this.ms + 'ms');
      this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.hold = 0;
      this.addEventListener('click', (e) => {
        const b = e.target.closest('[data-stage-pick]');
        if (b) { this.show(b.dataset.stagePick); this.stopped = true; this.sync(); }
        const s = e.target.closest('[data-stage-step]');
        if (s) { this.step(Number(s.dataset.stageStep)); this.stopped = true; this.sync(); }
        if (e.target.closest('[data-stage-toggle]')) { this.stopped = !this.stopped; this.sync(); }
      });
      this.addEventListener('keydown', (e) => {
        if (!e.target.closest('[data-stage-pick]') || !['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
        e.preventDefault();
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
        const next = this.keys[(this.keys.indexOf(this.current) + step + this.keys.length) % this.keys.length];
        this.show(next); this.stopped = true; this.sync();
        this.querySelector('[data-stage-pick="' + next + '"]').focus();
      });
      const pause = () => { this.hold++; this.sync(); };
      const resume = () => { this.hold = Math.max(0, this.hold - 1); this.sync(); };
      this.addEventListener('pointerenter', pause); this.addEventListener('pointerleave', resume);
      this.addEventListener('focusin', pause); this.addEventListener('focusout', resume);
      document.addEventListener('visibilitychange', () => this.sync());
      let x0 = null;
      const area = this.querySelector('[data-stage-swipe]') || this;
      area.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
      area.addEventListener('touchend', (e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) < 40) return;
        const i = this.keys.indexOf(this.current);
        this.show(this.keys[(i + (dx < 0 ? 1 : -1) + this.keys.length) % this.keys.length]);
        this.stopped = true; this.sync();
      }, { passive: true });
      this.show(this.dataset.start || this.keys[0]);
      this.stopped = this.still;
      this.sync();
    }

    show(key) {
      this.current = key;
      this.querySelectorAll('[data-stage-dot]').forEach((d) => d.toggleAttribute('data-active', d.dataset.stageDot === key));
      this.querySelectorAll('[data-stage-slide], [data-plaque]').forEach((el) => {
        const on = (el.dataset.stageSlide || el.dataset.plaque) === key;
        el.toggleAttribute('data-active', on);
        el.setAttribute('aria-hidden', String(!on));
      });
      this.querySelectorAll('[data-stage-pick]').forEach((b) => {
        const on = b.dataset.stagePick === key;
        b.setAttribute('aria-pressed', String(on));
        // Restart the progress ring on the active medallion.
        const c = b.querySelector('.mh-medal__ring circle');
        if (on && c) { c.style.animation = 'none'; void c.getBoundingClientRect(); c.style.animation = ''; }
      });
      this.querySelectorAll('[data-stage-href-' + key + ']').forEach((a) => { a.href = a.getAttribute('data-stage-href-' + key); });
      this.querySelectorAll('[data-stage-follow]').forEach((a) => {
        const href = a.getAttribute('data-stage-href-' + key);
        if (href) a.href = href;
      });
      const live = this.querySelector('[data-stage-live]');
      const name = this.querySelector('[data-stage-pick="' + key + '"]')?.dataset.stageName;
      if (live && name) live.textContent = name;
      this.restart();
    }

    step(dir) {
      const i = this.keys.indexOf(this.current);
      this.show(this.keys[(i + dir + this.keys.length) % this.keys.length]);
    }

    sync() {
      const playing = !this.stopped && !this.hold && !document.hidden;
      this.toggleAttribute('data-playing', playing);
      const t = this.querySelector('[data-stage-toggle]');
      if (t) {
        t.setAttribute('aria-pressed', String(!this.stopped));
        t.setAttribute('aria-label', this.stopped ? t.dataset.labelPlay : t.dataset.labelPause);
        t.toggleAttribute('data-paused', !!this.stopped);
      }
      this.restart();
    }

    restart() {
      clearTimeout(this.timer);
      if (!this.hasAttribute('data-playing')) return;
      this.timer = setTimeout(() => {
        const i = this.keys.indexOf(this.current);
        this.show(this.keys[(i + 1) % this.keys.length]);
      }, this.ms);
    }

    disconnectedCallback() { clearTimeout(this.timer); }
  });
}
