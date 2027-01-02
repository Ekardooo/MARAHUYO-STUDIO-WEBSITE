// Movement for the new look: header dropdowns on touch and keyboard, the Home slider, and the film window.
// Everything still links and reads without this file.

// Dropdowns open by hover or focus in CSS. Here: first tap opens instead of following the link, Escape closes.
const pops = [...document.querySelectorAll('[data-nq-pop]')];
const setOpen = (item, open) => {
  item.toggleAttribute('data-open', open);
  item.querySelector('a')?.setAttribute('aria-expanded', String(open));
};
for (const item of pops) {
  const link = item.querySelector('a');
  let touch = false;
  link.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; });
  link.addEventListener('click', (e) => {
    if (!touch || item.hasAttribute('data-open')) return;
    e.preventDefault();
    pops.forEach((p) => setOpen(p, p === item));
  });
  const shown = (on) => link.setAttribute('aria-expanded', String(on || item.hasAttribute('data-open')));
  item.addEventListener('pointerenter', () => { item.removeAttribute('data-shut'); shown(true); });
  item.addEventListener('pointerleave', () => { item.removeAttribute('data-shut'); shown(false); });
  item.addEventListener('focusin', () => shown(true));
  item.addEventListener('focusout', (e) => { if (!item.contains(e.relatedTarget)) { item.removeAttribute('data-shut'); setOpen(item, false); } });
  item.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    link.focus();
    setOpen(item, false);
    item.setAttribute('data-shut', '');
  });
}
document.addEventListener('pointerdown', (e) => { pops.forEach((p) => { if (!p.contains(e.target)) setOpen(p, false); }); });

// Home slider: arrows, dots, swipe, and a slow change by itself that stops for good once the shopper uses it.
for (const hero of document.querySelectorAll('[data-nq-hero]')) {
  const slides = [...hero.querySelectorAll('[data-nq-slide]')];
  const dots = [...hero.querySelectorAll('[data-nq-dot]')];
  let at = 0;
  let timer = 0;
  let used = !hero.hasAttribute('data-auto') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const show = (n) => {
    at = (n + slides.length) % slides.length;
    slides.forEach((s, i) => { s.toggleAttribute('data-on', i === at); s.inert = i !== at; });
    dots.forEach((d, i) => (i === at ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
  };
  const stop = () => clearInterval(timer);
  const play = () => { stop(); if (!used) timer = setInterval(() => { if (!document.hidden) show(at + 1); }, 7000); };
  const use = (n) => { used = true; stop(); show(n); };
  hero.addEventListener('click', (e) => {
    const step = e.target.closest('[data-nq-step]');
    const dot = e.target.closest('[data-nq-dot]');
    if (step) use(at + Number(step.dataset.nqStep));
    if (dot) use(Number(dot.dataset.nqDot));
  });
  hero.addEventListener('pointerenter', stop);
  hero.addEventListener('pointerleave', play);
  hero.addEventListener('focusin', stop);
  hero.addEventListener('focusout', play);
  let x0 = null;
  let y0 = 0;
  hero.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  hero.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) use(at + (dx < 0 ? 1 : -1));
  }, { passive: true });
  play();
}

// Film window: start when it opens, pause when it closes, and close on a click outside the picture.
const film = document.getElementById('nq-film');
if (film) {
  const video = film.querySelector('video');
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[commandfor="nq-film"][command="show-modal"]')) return;
    if (!film.open) film.showModal();
    video?.play().catch(() => {});
  });
  film.addEventListener('click', (e) => { if (e.target === film || e.target.closest('.nq-filmbox__x')) film.close(); });
  film.addEventListener('close', () => video?.pause());
}

// The cart's extra row is redrawn with every cart change: keep it open if the buyer opened it.
const cartBody = document.getElementById('cart-drawer-items');
if (cartBody) {
  let open = false;
  cartBody.addEventListener('click', (e) => {
    const row = e.target.closest?.('[data-nq-more] > summary');
    if (row) open = !row.parentElement.open;
  });
  new MutationObserver(() => {
    const row = cartBody.querySelector('[data-nq-more]');
    if (row && open && !row.open) row.open = true;
  }).observe(cartBody, { childList: true, subtree: true });
}
