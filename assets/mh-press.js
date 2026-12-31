/*
  Marahuyo button animations: one short, soft movement for every button, link and choice, picked by what the button does.
  Works on any page by itself, with no markup changes: <script src="mh-press.js" defer></script>

  The kinds (put data-press="<kind>" on an element to choose one by hand, data-press="none" to switch it off):
    order  gold rays, like the sun in the logo      Add to Cart, Checkout
    go     a light sweeps across                    main buttons and button-shaped links
    link   a gold thread draws under the words      text links
    tab    a small hop                              shop tabs
    pick   snaps on like a magnet, with a gold ring choices, colors, sizes, filters
    check  a small tilt                             checkboxes and on/off switches
    fold   a soft dip                               questions and menus that open
    menu cart search account close  the icon stretches, swings, tilts, nods, spins
    prev next up down               the arrow leans the way it goes; plus hops, minus dips
    remove a tiny wiggle                            Remove, Clear
    photo  tilts like a print, with a soft flash    photo uploads
    copy   tilts like a ticket                      Copy, voucher codes
    send   leans forward                            messages, sign-ups, reviews
    play   one heartbeat                            play, scan
    card   presses in                               pictures and product cards
    nope   shakes its head                          an order button while a step is still missing

  It never delays or blocks a click, and moves nothing for people who ask their device for less motion.
  Other code can play one: window.mhPress.play(element, 'order').
  Speed and on/off for the shop: Theme settings > Button animations (snippets/mh-press.liquid).
*/
(() => {
  if (window.mhPress || !Element.prototype.animate) return;

  const GOLD = '#C9963B';
  const EASE = 'cubic-bezier(.3,.7,.3,1)';
  const speed = Number(document.currentScript?.dataset.speed) || 1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const PRESSABLE = 'a[href], button, summary, label, shopify-account, input[type="submit"], input[type="button"], input[type="reset"], '
    + 'input[type="checkbox"], input[type="radio"], [data-press], [role="button"], [role="tab"], [role="switch"], [role="option"], [role="menuitem"]';

  /* ---------- which element, and which kind ---------- */

  // A choice inside or beside a label moves the whole label, not the hidden dot. Labels of text boxes do nothing.
  const targetOf = (event) => {
    const el = event.composedPath().find((n) => n instanceof Element && n.matches(PRESSABLE));
    if (!el || el.dataset.press === 'none') return null;
    const field = el.matches('input') ? el : el.tagName === 'LABEL' ? el.control : null;
    if (el.tagName === 'LABEL' && !/^(checkbox|radio|file)$/.test(field?.type || '')) return null;
    if (field && /^(checkbox|radio)$/.test(field.type)) {
      const label = el.tagName === 'LABEL' ? el : field.closest('label') || field.labels?.[0];
      if (label && label.getClientRects().length) return label;
    }
    return el;
  };

  const kindOf = (el) => {
    if (el.dataset.press) return el.dataset.press;
    const has = (s) => el.matches(s);
    const box = el.getBoundingClientRect();
    const icon = box.width <= 64 && box.height <= 64;
    const words = (el.getAttribute('aria-label') || el.textContent || el.value || '').trim().toLowerCase();
    const command = el.getAttribute('command') || '';
    const opens = el.getAttribute('commandfor') || '';
    const field = el.tagName === 'LABEL' ? el.control : el.tagName === 'INPUT' ? el : null;

    if (field?.type === 'file') return 'photo';
    if (field?.type === 'checkbox') return field.closest('form')?.querySelectorAll(`[name="${CSS.escape(field.name)}"]`).length > 1 ? 'pick' : 'check';
    if (field?.type === 'radio') return 'pick';

    if (has('shopify-account')) return 'account';
    if (opens === 'mobile-nav-drawer' && command === 'show-modal') return 'menu';
    if (opens === 'cart-drawer' && command === 'show-modal') return 'cart';
    if (opens === 'predictive-search' && command === 'show-modal') return 'search';
    if (/remove/.test(command) || /^(remove|delete|clear)\b/.test(words)) return 'remove';
    if (icon && (command === 'close' || /^close\b/.test(words))) return 'close';

    if (/--(prev|pop)/.test(command) || has('[data-kh-step="-1"]') || /^(previous|back)\b/.test(words)) return 'prev';
    if (/--next/.test(command) || has('[data-kh-step="1"]') || /^next\b/.test(words)) return 'next';
    if (has('[data-decrement], [data-delta^="-"], [data-mh-qty-step^="-"]') || /^(decrease\b|[−–-]$)/.test(words)) return 'down';
    if (has('[data-increment], [data-delta], [data-mh-qty-step]') || /^(increase\b|\+$)/.test(words)) return 'up';

    if (has('[name="add"], [name="return_to"], [name="checkout"], [data-checkout], [data-ck-submit], [data-order]')) return 'order';
    if (has('a[href^="/checkout"], a[href^="/cart/c/"]') || (el.type === 'submit' && /\/cart\/add/.test(el.form?.getAttribute('action') || ''))) return 'order';
    if (/copy/.test(command) || /^copy\b/.test(words) || has('[data-copy]')) return 'copy';
    if (/\b(play|scan)\b/.test(words) && !has('a')) return 'play';
    if (has('[role="switch"], [data-room-toggle], [data-switch]')) return 'check';
    if (has('.mh-tab-link')) return 'tab';
    if (has('[aria-pressed], [role="tab"], [role="option"], [aria-selected]')) return 'pick';
    if (has('summary, [aria-expanded], [aria-haspopup]')) return 'fold';
    if (el.type === 'submit' && el.form) return el.form.querySelector('input[type="email"], textarea') ? 'send' : 'go';

    // What is left is links and plain buttons: tell them apart by how they look.
    const css = getComputedStyle(el);
    const filled = css.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(css.backgroundColor);
    const edged = parseFloat(css.borderTopWidth) > 0 && css.borderTopStyle !== 'none' && parseFloat(css.borderLeftWidth) > 0;
    if (box.height > 96 || (box.height > 64 && el.querySelector('img, picture'))) return 'card';
    if (filled || edged) return 'go';
    if (has('a') && !(icon && el.querySelector('svg, img'))) return 'link';
    return icon ? 'pick' : 'go';
  };

  /* ---------- movement ---------- */

  const running = new WeakMap();
  // Added on top of whatever transform the element already has, so nothing jumps out of place.
  const move = (el, frames, duration, easing = EASE) => {
    running.get(el)?.cancel();
    const run = el.animate(frames.map((f) => (typeof f === 'string' ? { transform: f } : f)), { duration: duration * speed, easing, composite: 'add' });
    running.set(el, run);
    return run;
  };
  // Every button moves about the same few pixels, whatever its size, and never past the edge of the screen.
  const grow = (el, px) => {
    const r = el.getBoundingClientRect();
    const room = Math.min(px, r.left, innerWidth - r.right);
    return 1 + (px < 0 ? Math.max(px * 2 / r.width, -0.16) : Math.min(Math.max(room, 0) * 2 / Math.max(r.width, 1), 0.14));
  };
  const squish = (el, inward, outward, duration) => move(el, ['scale(1)', `scale(${grow(el, -inward)})`, `scale(${grow(el, outward)})`, 'scale(1)'], duration);
  const iconOf = (el) => el.querySelector('svg, img') || el;

  /* ---------- gold light, drawn above the page so it never moves the layout ---------- */

  let layer;
  const above = () => {
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'mh-press-layer';
      layer.setAttribute('aria-hidden', 'true');
      layer.style.cssText = 'position:fixed;inset:0;width:auto;height:auto;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none;z-index:2147483000;display:block';
      if ('popover' in layer) layer.popover = 'manual';
    }
    const open = [...document.querySelectorAll('dialog[open]')].pop();
    const home = layer.showPopover ? document.body : open || document.body;
    if (layer.parentNode !== home) home.append(layer);
    // Shown again each time, so it also sits above a drawer that opened later.
    if (layer.showPopover) {
      if (layer.matches(':popover-open')) layer.hidePopover();
      layer.showPopover();
    }
    return layer;
  };
  const clear = () => {
    if (!layer) return;
    layer.replaceChildren();
    if (layer.hidePopover && layer.matches(':popover-open')) layer.hidePopover();
    layer.remove();
  };
  const draw = (css) => {
    const mark = document.createElement('i');
    mark.style.cssText = `position:absolute;display:block;${css}`;
    return mark;
  };
  const show = (marks, runs) => {
    above().append(...marks);
    Promise.allSettled(runs().map((run) => run.finished)).then(() => {
      marks.forEach((mark) => mark.remove());
      if (layer && !layer.childElementCount) clear();
    });
  };
  const place = (r) => `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;`;

  const rays = (el) => {
    const r = el.getBoundingClientRect();
    const count = 12;
    const marks = [];
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.PI / count;
      // Follow the edge of the button: clamp an oval onto its box.
      const x = r.left + r.width / 2 + Math.max(-1, Math.min(1, Math.cos(a) * 1.15)) * (r.width / 2 + 3);
      const y = r.top + r.height / 2 + Math.max(-1, Math.min(1, Math.sin(a) * 1.6)) * (r.height / 2 + 3);
      const turn = Math.atan2(y - r.top - r.height / 2, (x - r.left - r.width / 2) * (r.height / r.width)) + Math.PI / 2;
      const mark = draw(`left:${x - 1.25}px;top:${y - 9}px;width:2.5px;height:${i % 2 ? 7 : 10}px;border-radius:2px;background:${GOLD};transform-origin:50% 100%;opacity:0`);
      mark.turn = `rotate(${turn}rad)`;
      marks.push(mark);
    }
    show(marks, () => marks.map((mark) => mark.animate([
      { opacity: 0, transform: `${mark.turn} translateY(2px) scaleY(.2)` },
      { opacity: 1, transform: `${mark.turn} translateY(-3px) scaleY(1)`, offset: 0.4 },
      { opacity: 0, transform: `${mark.turn} translateY(-11px) scaleY(.4)` },
    ], { duration: 560 * speed, delay: 70 * speed, easing: 'ease-out', fill: 'backwards' })));
  };

  const ring = (el) => {
    const r = el.getBoundingClientRect();
    const mark = draw(`${place(r)}box-sizing:border-box;border:2px solid ${GOLD};border-radius:${getComputedStyle(el).borderRadius};opacity:0`);
    show([mark], () => [mark.animate([
      { opacity: 0.9, transform: 'none' },
      { opacity: 0, transform: `scale(${1 + 12 / r.width}, ${1 + 12 / r.height})` },
    ], { duration: 380 * speed, delay: 60 * speed, easing: 'ease-out' })]);
  };

  const sweep = (el, flash) => {
    const box = draw(`${place(el.getBoundingClientRect())}overflow:hidden;border-radius:${getComputedStyle(el).borderRadius}`);
    const light = draw(flash
      ? 'inset:0;background:#F5EFE6;opacity:0'
      : 'top:0;bottom:0;left:0;width:40%;background:linear-gradient(90deg,transparent,rgba(245,239,230,.5),transparent);opacity:0');
    box.append(light);
    show([box], () => [flash
      ? light.animate([{ opacity: 0 }, { opacity: 0.6, offset: 0.25 }, { opacity: 0 }], { duration: 340 * speed, easing: 'ease-out' })
      : light.animate([{ opacity: 1, transform: 'translateX(-130%) skewX(-18deg)' }, { opacity: 1, transform: 'translateX(280%) skewX(-18deg)' }], { duration: 420 * speed, easing: 'ease-in-out' })]);
  };

  const thread = (el) => {
    const marks = [...el.getClientRects()].filter((r) => r.width > 4).slice(0, 3)
      .map((r) => draw(`left:${r.left}px;top:${r.bottom - Math.max(1, (r.height - 22) / 2)}px;width:${r.width}px;height:2px;border-radius:2px;background:${GOLD};transform:scaleX(0)`));
    if (!marks.length) return;
    show(marks, () => marks.map((mark) => mark.animate([
      { transform: 'scaleX(0)', transformOrigin: '0 50%', opacity: 1 },
      { transform: 'scaleX(1)', transformOrigin: '0 50%', opacity: 1, offset: 0.6 },
      { transform: 'scaleX(1)', transformOrigin: '0 50%', opacity: 0 },
    ], { duration: 460 * speed, easing: 'ease-out' })));
  };

  // Calm motion (29 Dec 2026, merchant request): nothing hops, wiggles, tilts, shakes or springs.
  // Every press is a soft dim-and-return, plus a gentle gold light on main buttons and choices.
  const soft = (el, low = 0.8, duration = 280) => {
    running.get(el)?.cancel();
    const run = el.animate([{ opacity: 1 }, { opacity: low }, { opacity: 1 }], { duration: duration * speed, easing: 'ease-in-out' });
    running.set(el, run);
    return run;
  };
  const PLAY = {
    order: (el) => { soft(el, 0.85, 320); sweep(el); },
    go: (el) => { soft(el, 0.85); sweep(el); },
    link: (el) => thread(el),
    tab: (el) => soft(el),
    pick: (el) => { soft(el, 0.85); ring(el); },
    check: (el) => soft(el),
    fold: (el) => soft(el),
    menu: (el) => soft(iconOf(el), 0.6),
    cart: (el) => soft(iconOf(el), 0.6),
    search: (el) => soft(iconOf(el), 0.6),
    account: (el) => soft(iconOf(el), 0.6),
    close: (el) => soft(iconOf(el), 0.6),
    prev: (el) => soft(iconOf(el), 0.6),
    next: (el) => soft(iconOf(el), 0.6),
    up: (el) => soft(el, 0.7),
    down: (el) => soft(el, 0.7),
    remove: (el) => soft(iconOf(el), 0.6),
    photo: (el) => sweep(el, true),
    copy: (el) => { soft(el, 0.85); sweep(el); },
    send: (el) => { soft(el, 0.85); sweep(el); },
    play: (el) => soft(el, 0.75, 360),
    card: (el) => soft(el, 0.9),
    nope: (el) => soft(el, 0.6, 420),
  };

  const play = (el, kind) => {
    if (calm.matches || !el?.isConnected || !el.getClientRects().length) return;
    (PLAY[kind] || PLAY.go)(el);
  };

  // An order or send button that is stopped by an unfinished step shakes its head instead of celebrating.
  const stopped = (form) => !!form && (!!form.querySelector('[data-mh-missing]') || (!form.noValidate && !!form.querySelector(':invalid')));

  let last;
  let lastAt = 0;
  addEventListener('click', (event) => {
    if (calm.matches) return;
    try {
      const el = targetOf(event);
      // Pressing a label also presses its dot; both arrive here, only the first one plays.
      if (!el || (el === last && event.timeStamp - lastAt < 40)) return;
      last = el;
      lastAt = event.timeStamp;
      const kind = kindOf(el);
      if (el.getAttribute('aria-disabled') === 'true') play(el, 'nope');
      else if (el.type === 'submit' && el.form) setTimeout(() => play(el, stopped(el.form) ? 'nope' : kind));
      else play(el, kind);
    } catch (error) {
      // An animation must never get in the way of the button itself.
      console.warn('mh-press', error);
    }
  }, { capture: true, passive: true });

  // The gold light is fixed to the screen, so drop it when the page scrolls away under it or is left.
  let top = scrollY;
  addEventListener('scroll', () => { if (Math.abs(scrollY - top) > 24) { top = scrollY; clear(); } }, { passive: true });
  addEventListener('pagehide', clear);

  window.mhPress = { play, kindOf, kinds: Object.keys(PLAY) };
})();
