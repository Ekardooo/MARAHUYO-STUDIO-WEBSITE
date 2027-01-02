// <mh-keepsake-hero>: the homepage hero cycles three keepsakes (Silahis, Gunita, Pahina) and loops 3 → 1.
// Pill tabs, side arrows, dots, arrow keys and swipe all switch slides. Each slide has a live preview:
// lamp light modes, Gunita magnet flip + WebAR scan, Pahina page turn + spread view. No autoplay.
if (!customElements.get('mh-keepsake-hero')) {
  customElements.define('mh-keepsake-hero', class extends HTMLElement {
    connectedCallback() {
      this.slides = [...this.querySelectorAll('[data-kh-slide]')];
      if (!this.slides.length) return;
      this.tabs = [...this.querySelectorAll('[role="tab"][data-kh-go]')];
      this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.i = 0;
      this.page = 0;
      const fit = () => { this.style.setProperty('--mh-hero-top', Math.max(0, Math.round(this.getBoundingClientRect().top + scrollY)) + 'px'); this.querySelector('[role="tablist"]')?.setAttribute('aria-orientation', matchMedia('(min-width: 80rem)').matches ? 'vertical' : 'horizontal'); };
      fit();
      addEventListener('resize', fit, { passive: true });

      // Lamp light modes light up only the acrylic: map its box in the photo onto the object-cover crop.
      const glow = this.querySelector('[data-kh-glow]');
      const photo = glow?.parentElement.querySelector('.mh-kh-lamp__night img');
      if (glow && photo) {
        const [ax, ay, aw, ah] = (glow.dataset.acrylic || '').split(',').map(Number);
        const place = () => {
          const box = glow.parentElement.getBoundingClientRect();
          const iw = photo.naturalWidth, ih = photo.naturalHeight;
          if (!iw || !ih || !box.width || [ax, ay, aw, ah].some(isNaN)) return;
          const pos = getComputedStyle(photo).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
          const s = Math.max(box.width / iw, box.height / ih);
          const w = iw * s, h = ih * s;
          const ox = (box.width - w) * (isNaN(pos[0]) ? 0.5 : pos[0]);
          const oy = (box.height - h) * (isNaN(pos[1]) ? 0.5 : pos[1]);
          const L = ox + ax * w, T = oy + ay * h, W = aw * w, H = ah * h;
          Object.assign(glow.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' });
          // The tinted copy of the photo is clipped to the same arch, so White and Ice Blue recolour only the acrylic.
          const lamp = glow.parentElement;
          lamp.style.setProperty('--ax', L + 'px');
          lamp.style.setProperty('--ay', T + 'px');
          lamp.style.setProperty('--ar', Math.max(0, box.width - L - W) + 'px');
          lamp.style.setProperty('--ab', Math.max(0, box.height - T - H) + 'px');
          lamp.style.setProperty('--arx', W / 2 + 'px');
        };
        if (photo.complete) place(); else photo.addEventListener('load', place, { once: true });
        new ResizeObserver(place).observe(glow.parentElement);
      }
      addEventListener('load', fit);

      this.addEventListener('click', (e) => this.onClick(e));
      this.querySelector('[role="tablist"]')?.addEventListener('keydown', (e) => {
        const vertical = e.currentTarget.getAttribute('aria-orientation') === 'vertical';
        const d = (vertical ? { ArrowDown: 1, ArrowUp: -1, Home: 'home', End: 'end' } : { ArrowRight: 1, ArrowLeft: -1, Home: 'home', End: 'end' })[e.key];
        if (d === undefined) return;
        e.preventDefault();
        const rtl = getComputedStyle(this).direction === 'rtl';
        const n = d === 'home' ? 0 : d === 'end' ? this.slides.length - 1 : this.i + (rtl && !vertical ? -d : d);
        this.go(n);
        this.tabs[this.i]?.focus();
      });

      let x0 = null, y0 = null;
      const area = this.querySelector('[data-kh-swipe]') || this;
      area.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      area.addEventListener('touchend', (e) => {
        if (x0 === null) return;
        const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
        x0 = null;
        if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
        this.go(this.i + (dx < 0 ? 1 : -1));
      }, { passive: true });

      const pah = this.querySelector('[data-kh-pahina]');
      this.pages = (pah?.dataset.pages || '').split('|').filter(Boolean);
      this.pages.slice(1, 4).forEach((src) => { const im = new Image(); im.src = src; });

      // Autoplay: every few seconds the gold rail marker glides slowly from the current number to the next,
      // and the hero switches keepsake when it arrives (loops 3 → 1). Any tap, click or key press in the hero
      // stops the marker on the current number; it starts gliding again after the shopper has been idle for a
      // while. Also waits while the hero is off screen or the tab is hidden. Off with reduced motion.
      this.delay = Number(this.dataset.autoplay || 0) * 1000;
      this.idleAfter = Number(this.dataset.autoplayIdle || 15) * 1000;
      this.rail = this.querySelector('.mh-kh__rail');
      this.ind = this.querySelector('.mh-kh__rail-ind');
      this.setPos(0, 0);
      if (this.delay > 0 && !this.still) {
        this.hold = 0;
        this.visible = true;
        const interact = (e) => {
          if (e.target.closest('[data-kh-go], [data-kh-step]') && e.type === 'pointerdown') { this.hold = Date.now() + this.idleAfter; return; }
          this.hold = Date.now() + this.idleAfter;
          this.stopTravel();
        };
        this.addEventListener('pointerdown', interact, { passive: true });
        this.addEventListener('keydown', interact);
        new IntersectionObserver(([en]) => { this.visible = en.isIntersecting; }, { threshold: 0.35 }).observe(this);
        this.toggleAttribute('data-auto', true);
        this.timer = setInterval(() => {
          const busy = document.hidden || !this.visible || Date.now() < this.hold || this.turning;
          if (busy) { this.stopTravel(); return; }
          if (!this.travelling) {
            this.target = (this.i + 1) % this.slides.length;
            this.travelStart = Date.now();
            this.travelling = true;
            this.setPos(this.target, this.delay, 'linear');
            return;
          }
          if (Date.now() - this.travelStart >= this.delay) {
            this.travelling = false;
            this.go(this.target, true);
          }
        }, 200);
      }
    }

    disconnectedCallback() { clearInterval(this.timer); }

    // Moves the gold marker to slide p (0, 1, 2) over ms milliseconds.
    setPos(p, ms, ease) {
      // Switcher cards: while autoplay waits, the gold line under the current card fills; it resets on any change.
      this.tabs.forEach((t, k) => {
        const bar = t.querySelector('.mh-kh__prog');
        if (!bar) return;
        const filling = this.travelling && k === this.i;
        bar.style.transitionProperty = 'transform';
        bar.style.transitionDuration = (filling ? ms : 300) + 'ms';
        bar.style.transitionTimingFunction = filling ? 'linear' : 'ease';
        bar.style.transform = filling ? 'scaleX(1)' : 'scaleX(0)';
      });
      if (!this.ind) return;
      this.ind.style.transitionDuration = (ms || 0) + 'ms';
      this.ind.style.transitionTimingFunction = ease || 'cubic-bezier(.22,.8,.24,1)';
      this.rail?.style.setProperty('--kh-pos', String(p));
    }

    stopTravel() {
      if (!this.travelling) return;
      this.travelling = false;
      this.setPos(this.i, 450);
    }

    go(n, auto) {
      if (!auto) { this.travelling = false; if (this.timer) this.hold = Date.now() + this.idleAfter; }
      const len = this.slides.length;
      this.i = ((n % len) + len) % len;
      this.slides.forEach((s, k) => {
        const on = k === this.i;
        s.toggleAttribute('data-active', on);
        s.toggleAttribute('inert', !on);
      });
      this.tabs.forEach((t, k) => {
        t.setAttribute('aria-selected', String(k === this.i));
        t.tabIndex = k === this.i ? 0 : -1;
      });
      this.querySelectorAll('.mh-kh__dot').forEach((d) => {
        if (Number(d.dataset.khGo) === this.i) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      const c = this.querySelector('[data-kh-count]');
      if (c) c.textContent = String(this.i + 1);
      this.stopScan();
      this.setPos(this.i, auto ? 0 : 500);
    }

    onClick(e) {
      const t = e.target;
      const go = t.closest('[data-kh-go]');
      if (go) return this.go(Number(go.dataset.khGo));
      const step = t.closest('[data-kh-step]');
      if (step) return this.go(this.i + Number(step.dataset.khStep));

      const scene = t.closest('[data-kh-scene]');
      if (scene) return this.setScene(scene.dataset.khScene);
      const mode = t.closest('[data-kh-mode]');
      if (mode) {
        const lamp = this.querySelector('[data-kh-lamp]');
        if (lamp) lamp.dataset.mode = mode.dataset.khMode;
        // Picking a light colour switches the lamp on, so Sunlit flips back to Moonlit.
        if (lamp?.dataset.scene === 'day') this.setScene('night');
        mode.parentElement.querySelectorAll('[data-kh-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b === mode)));
        const name = this.querySelector('[data-kh-mode-name]');
        if (name) name.textContent = mode.textContent.trim();
        return;
      }
      const gun = this.querySelector('[data-kh-gunita]');
      const flip = t.closest('[data-kh-flip]');
      if (flip && gun) {
        const toPrint = gun.dataset.face !== 'print';
        gun.dataset.face = toPrint ? 'print' : 'magnet';
        flip.setAttribute('aria-pressed', String(toPrint));
        return;
      }
      const scan = t.closest('[data-kh-scan]');
      if (scan && gun) {
        if (gun.dataset.scan === 'on') return this.stopScan();
        gun.dataset.scan = 'on';
        scan.setAttribute('aria-pressed', 'true');
        clearTimeout(this.scanTimer);
        this.scanTimer = setTimeout(() => this.stopScan(), 7000);
        return;
      }
      if (t.closest('[data-kh-turn]')) return this.turn();
      const spread = t.closest('[data-kh-spread]');
      if (spread) {
        const pah = this.querySelector('[data-kh-pahina]');
        const on = pah.dataset.spread !== 'on';
        pah.dataset.spread = on ? 'on' : 'off';
        spread.setAttribute('aria-pressed', String(on));
        this.paint();
      }
    }

    setScene(s) {
      const lamp = this.querySelector('[data-kh-lamp]');
      if (!lamp) return;
      lamp.dataset.scene = s;
      lamp.querySelectorAll('[data-kh-scene]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.khScene === s)));
    }

    stopScan() {
      clearTimeout(this.scanTimer);
      const gun = this.querySelector('[data-kh-gunita]');
      if (gun) gun.dataset.scan = 'off';
      this.querySelector('[data-kh-scan]')?.setAttribute('aria-pressed', 'false');
    }

    turn() {
      if (!this.pages.length || this.turning) return;
      const pah = this.querySelector('[data-kh-pahina]');
      const stepBy = pah.dataset.spread === 'on' ? 2 : 1;
      const next = (this.page + stepBy) % this.pages.length;
      const right = pah.querySelector('.mh-kh-book__right');
      if (this.still || !right) { this.page = next; return this.paint(); }
      this.turning = true;
      right.classList.add('is-turning');
      setTimeout(() => { this.page = next; this.paint(); }, 330);
      setTimeout(() => { right.classList.remove('is-turning'); this.turning = false; }, 680);
    }

    paint() {
      const pah = this.querySelector('[data-kh-pahina]');
      if (!pah || !this.pages.length) return;
      const n = this.pages.length;
      const spread = pah.dataset.spread === 'on';
      const left = pah.querySelector('[data-kh-left]');
      const right = pah.querySelector('[data-kh-right]');
      if (left) left.src = this.pages[this.page % n];
      if (right) right.src = this.pages[(spread ? this.page + 1 : this.page) % n];
      this.pages.slice(this.page + 1, this.page + 3).forEach((src) => { const im = new Image(); im.src = src; });
      const label = pah.querySelector('[data-kh-page-label]');
      if (label) {
        const shown = spread ? (this.page % n) + 1 + '–' + (((this.page + 1) % n) + 1) : String((this.page % n) + 1);
        label.textContent = (label.dataset.template || '').replace('[n]', shown).replace('[total]', String(n));
      }
    }
  });
}
