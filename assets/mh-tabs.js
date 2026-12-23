// Header tabs: glides the lamp light between tabs (and from one page to the next), plays each tab's icon,
// folds the icons away on scroll, and moves the preview card. The tabs are plain links without this file.
const nav = document.querySelector('.mh-rail');
const list = nav?.querySelector('ul');
const lamp = nav?.querySelector('.mh-rail-lamp');

if (nav && list && lamp) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const links = [...list.querySelectorAll('.mh-tab-link')];
  const current = links.find((a) => a.getAttribute('aria-current') === 'page');
  const KEY = 'mh-tab-from';

  const place = (link) => {
    if (!link) {
      lamp.style.opacity = '0';
      return;
    }
    lamp.style.opacity = '';
    const item = link.parentElement;
    lamp.style.width = `${item.offsetWidth}px`;
    lamp.style.transform = `translateX(${item.offsetLeft}px)`;
  };
  const jump = (link) => {
    lamp.setAttribute('data-instant', '');
    place(link);
    lamp.getBoundingClientRect();
    lamp.removeAttribute('data-instant');
  };
  const play = (link) => {
    if (!link || calm.matches) return;
    link.classList.add('is-playing');
    setTimeout(() => link.classList.remove('is-playing'), 1700);
  };

  // Start on the tab the shopper came from, then glide to this page's tab.
  let from;
  try {
    const key = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    from = links.find((a) => a.dataset.tab === key);
  } catch {}
  jump(calm.matches ? current : from || current);
  nav.setAttribute('data-ready', '');
  requestAnimationFrame(() => {
    place(current);
    play(current);
  });

  addEventListener('pagehide', () => {
    try {
      if (current) sessionStorage.setItem(KEY, current.dataset.tab);
    } catch {}
  });
  // The observer always reports once at the start; only later reports are real size changes.
  let seen = false;
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      if (seen) jump(current);
      seen = true;
    }).observe(list);
  }
  document.fonts?.ready.then(() => place(current));

  for (const link of links) {
    link.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && place(link));
    link.addEventListener('focus', () => link.matches(':focus-visible') && place(link));
    link.addEventListener('pointerdown', () => {
      place(link);
      play(link);
    });
  }
  list.addEventListener('pointerleave', () => !nav.querySelector('[data-mh-peek][data-open]') && place(current));
  list.addEventListener('focusout', (e) => !list.contains(e.relatedTarget) && place(current));

  // Icons fold away after a little scrolling. The header keeps its space, so the page never jumps.
  if (!nav.hasAttribute('data-slim')) {
    const header = nav.closest('.sticky');
    let slim = false;
    const check = () => {
      const next = slim ? scrollY > 24 : scrollY > 110;
      if (next === slim) return;
      slim = next;
      nav.toggleAttribute('data-slim', slim);
      if (header) {
        header.classList.add('mh-hdr-keep');
        header.style.marginBottom = slim ? 'var(--mh-rail-fold, 0px)' : '';
      }
    };
    const icon = nav.querySelector('.mh-ti');
    if (icon && header) {
      const link = links[0];
      const full = link.offsetHeight;
      const fold = Math.max(0, full - Math.max(38, full - icon.offsetHeight - 4));
      header.style.setProperty('--mh-rail-fold', `${fold}px`);
    }
    addEventListener('scroll', check, { passive: true });
    check();
  }

  // Preview card, for a mouse on a wide screen.
  const peek = nav.querySelector('[data-mh-peek]');
  if (peek && matchMedia('(hover: hover) and (min-width: 64rem)').matches) {
    const panes = [...peek.querySelectorAll('[data-peek-pane]')];
    let timer;
    const close = () => {
      peek.removeAttribute('data-open');
      peek.setAttribute('inert', '');
      place(current);
    };
    const open = (link) => {
      const pane = panes.find((p) => p.dataset.peekPane === link.dataset.tab);
      if (!pane) {
        close();
        place(link);
        return;
      }
      const box = nav.getBoundingClientRect();
      const tab = link.getBoundingClientRect();
      const x = tab.left + tab.width / 2 - box.left - peek.offsetWidth / 2;
      const wasOpen = peek.hasAttribute('data-open');
      if (!wasOpen) peek.style.transition = 'opacity .2s';
      peek.style.transform = `translateX(${Math.round(Math.max(8, Math.min(x, box.width - peek.offsetWidth - 8)))}px)`;
      if (!wasOpen) {
        peek.getBoundingClientRect();
        peek.style.transition = '';
      }
      panes.forEach((p) => p.toggleAttribute('data-on', p === pane));
      peek.setAttribute('data-open', '');
      peek.removeAttribute('inert');
      place(link);
    };
    for (const link of links) {
      link.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse') return;
        clearTimeout(timer);
        timer = setTimeout(() => open(link), peek.hasAttribute('data-open') ? 60 : 180);
      });
    }
    list.addEventListener('pointerleave', () => {
      clearTimeout(timer);
      timer = setTimeout(close, 180);
    });
    peek.addEventListener('pointerenter', () => clearTimeout(timer));
    peek.addEventListener('pointerleave', () => {
      timer = setTimeout(close, 180);
    });
    addEventListener('keydown', (e) => e.key === 'Escape' && close());
    addEventListener('scroll', () => peek.hasAttribute('data-open') && close(), { passive: true });
  }
}
