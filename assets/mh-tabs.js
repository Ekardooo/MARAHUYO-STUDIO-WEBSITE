// Header tabs: glides the lamp light to the tab you point at or tap, plays the gold glint on a tap, and moves the
// preview card. On a tap the light moves once to the new tab and the next page opens with it already there, so it
// never slides back to the old tab first. The tabs are plain links without this file.
const nav = document.querySelector('.mh-rail');
const list = nav?.querySelector('ul');
const lamp = nav?.querySelector('.mh-rail-lamp');

if (nav && list && lamp) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const links = [...list.querySelectorAll('.mh-tab-link')];
  const current = links.find((a) => a.getAttribute('aria-current') === 'page');
  const KEY = 'mh-tab-from';
  let leaving = null; // the tab the shopper tapped, while its page loads
  let at = null; // the tab the light sits under

  const place = (link) => {
    if (leaving && link !== leaving) return;
    if (!link) {
      lamp.style.opacity = '0';
      at = null;
      return;
    }
    if (link === at && lamp.style.opacity !== '0') return;
    at = link;
    lamp.style.opacity = '';
    const item = link.parentElement;
    lamp.style.width = `${item.offsetWidth}px`;
    lamp.style.transform = `translateX(${item.offsetLeft}px)`;
  };
  const jump = (link) => {
    lamp.setAttribute('data-instant', '');
    at = null;
    place(link);
    lamp.getBoundingClientRect();
    lamp.removeAttribute('data-instant');
  };
  const play = (link) => {
    if (!link || calm.matches) return;
    link.classList.add('is-playing');
    setTimeout(() => link.classList.remove('is-playing'), 1700);
  };

  // The light opens under this page's tab. It glides in only when the shopper arrived from another tab by some
  // other way than tapping it (the back button, a link in the page).
  let from;
  try {
    const key = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    from = links.find((a) => a.dataset.tab === key);
  } catch {}
  const glide = !calm.matches && from && current && from !== current;
  jump(glide ? from : current);
  nav.setAttribute('data-ready', '');
  if (glide) requestAnimationFrame(() => place(current));

  const remember = (link) => {
    try {
      if (link) sessionStorage.setItem(KEY, link.dataset.tab);
    } catch {}
  };
  addEventListener('pagehide', () => !leaving && remember(current));
  // Coming back with the back button can restore this page as it was left, light and all.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    leaving = null;
    jump(current);
  });

  // The observer always reports once at the start; only later reports are real size changes.
  let seen = false;
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      if (seen && !leaving) jump(at || current);
      seen = true;
    }).observe(list);
  }
  document.fonts?.ready.then(() => !leaving && jump(at || current));

  for (const link of links) {
    link.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && place(link));
    link.addEventListener('focus', () => link.matches(':focus-visible') && place(link));
    link.addEventListener('pointerdown', () => place(link));
    link.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      place(link);
      leaving = link;
      remember(link);
      if (link !== current) play(link);
    });
  }
  list.addEventListener('pointerleave', () => !nav.querySelector('[data-mh-peek][data-open]') && place(current));
  list.addEventListener('focusout', (e) => !list.contains(e.relatedTarget) && place(current));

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
