/* Marahuyo home 3-tab keepsake showcase (snippets/mh-home-3tab.liquid).
   Tabs restyle the band and play each keepsake's entrance; arrow keys move between tabs;
   a sideways swipe on the photos switches tab on phones; #silahis, #gunita or #pahina in
   the address opens that tab; tapping a small photo swaps it with the large one. */
(() => {
  const HASH = { silahis: 'sil', gunita: 'gun', pahina: 'pah' };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function init(root) {
    if (!root || root.dataset.ready) return;
    root.dataset.ready = '1';
    const tabs = [...root.querySelectorAll('[data-tab]')];
    const panels = [...root.querySelectorAll('[data-panel]')];
    if (!tabs.length) return;

    const show = (key, animate) => {
      root.dataset.theme = key;
      tabs.forEach((t) => {
        const on = t.dataset.tab === key;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      panels.forEach((p) => {
        const on = p.dataset.panel === key;
        p.hidden = !on;
        p.classList.toggle('is-active', on);
        p.classList.remove('is-entering');
        if (on && animate && !reduce.matches) {
          void p.offsetWidth;
          p.classList.add('is-entering');
        }
      });
    };
    const current = () => tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');

    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(t.dataset.tab, true));
      t.addEventListener('keydown', (e) => {
        let n = null;
        if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') n = 0;
        else if (e.key === 'End') n = tabs.length - 1;
        if (n === null) return;
        e.preventDefault();
        tabs[n].focus();
        show(tabs[n].dataset.tab, true);
      });
    });

    // Swipe the photos sideways to change keepsake; vertical scrolling is left alone.
    root.querySelectorAll('[data-bento]').forEach((bento) => {
      let x = 0, y = 0;
      bento.addEventListener('touchstart', (e) => { if (e.touches.length === 1) { x = e.touches[0].clientX; y = e.touches[0].clientY; } }, { passive: true });
      bento.addEventListener('touchend', (e) => {
        const t = e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - x, dy = t.clientY - y;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        const n = (current() + (dx < 0 ? 1 : -1) + tabs.length) % tabs.length;
        show(tabs[n].dataset.tab, true);
      }, { passive: true });

      // Tap a small photo to make it the large one.
      bento.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-swap]');
        if (!btn) return;
        const fig = btn.closest('[data-photo]');
        const main = bento.querySelector('[data-photo].is-main');
        if (!fig || !main || fig === main) return;
        const a = main.querySelector('img'), b = fig.querySelector('img');
        const ca = main.querySelector('figcaption'), cb = fig.querySelector('figcaption');
        if (a && b) {
          const keep = { src: a.src, srcset: a.srcset, alt: a.alt };
          a.src = b.src; a.srcset = b.srcset; a.alt = b.alt;
          b.src = keep.src; b.srcset = keep.srcset; b.alt = keep.alt;
        }
        if (ca && cb) {
          const c = ca.textContent; ca.textContent = cb.textContent; cb.textContent = c;
          btn.setAttribute('aria-label', btn.getAttribute('aria-label').replace(/:.*$/, ': ' + cb.textContent));
        }
        if (!reduce.matches) {
          main.classList.remove('is-swapped'); void main.offsetWidth; main.classList.add('is-swapped');
        }
      });
    });

    const fromHash = HASH[(location.hash || '').slice(1).toLowerCase()];
    show(fromHash || tabs[0].dataset.tab, false);
    if (fromHash) root.scrollIntoView({ block: 'start' });
  }

  const boot = () => document.querySelectorAll('[data-mh-3tab]').forEach(init);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
