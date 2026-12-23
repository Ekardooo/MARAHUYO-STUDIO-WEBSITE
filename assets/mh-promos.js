// Promos page. Everything here is extra: without it the lamp is lit, the first offer is open and all links work.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 64rem)');
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

// Runs `draw(now)` every frame only while the element is on screen.
const whileVisible = (el, draw) => {
  let frame = 0;
  const tick = (now) => {
    draw(now);
    frame = requestAnimationFrame(tick);
  };
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting) frame = requestAnimationFrame(tick);
  }).observe(el);
};

// 1. The room: pull the cord to switch the lamp; the cursor is a small light while it is dark.
const room = document.querySelector('[data-mh-room]');
const cord = room?.querySelector('[data-mh-cord]');
if (room && cord && !calm) {
  cord.hidden = false;
  let auto = 0;
  const set = (lit) => {
    clearTimeout(auto);
    room.toggleAttribute('data-lit', lit);
    cord.setAttribute('aria-pressed', String(lit));
  };
  set(false);
  auto = setTimeout(() => set(true), 6000);

  let pull = 0;
  let speed = 0;
  let held = null;
  let sway = 5;
  let swaySpeed = 0;
  let dragged = false;
  cord.addEventListener('pointerdown', (e) => {
    clearTimeout(auto);
    held = e.clientY - pull;
    dragged = false;
    cord.setPointerCapture(e.pointerId);
  });
  cord.addEventListener('pointermove', (e) => {
    if (held === null) return;
    pull = clamp(e.clientY - held, 0, 95);
    if (pull > 8) dragged = true;
  });
  const drop = () => {
    if (held === null) return;
    held = null;
    if (pull > 34) set(!room.hasAttribute('data-lit'));
    swaySpeed += 40;
  };
  cord.addEventListener('pointerup', drop);
  cord.addEventListener('pointercancel', drop);
  cord.addEventListener('click', () => {
    if (dragged) return;
    speed = 620;
    swaySpeed += 40;
    set(!room.hasAttribute('data-lit'));
  });
  room.addEventListener('pointermove', (e) => {
    const box = room.getBoundingClientRect();
    room.style.setProperty('--x', `${e.clientX - box.left}px`);
    room.style.setProperty('--y', `${e.clientY - box.top}px`);
  });

  const canvas = room.querySelector('canvas');
  const pen = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  new ResizeObserver(() => {
    w = canvas.width = canvas.clientWidth;
    h = canvas.height = canvas.clientHeight;
  }).observe(canvas);
  const embers = Array.from({ length: wide.matches ? 46 : 22 }, () => ({ life: Math.random(), x: Math.random(), size: 0.8 + Math.random() * 2, drift: Math.random() * 6, pace: 0.1 + Math.random() * 0.12 }));
  let glow = 0;
  let last = performance.now();
  whileVisible(room, (now) => {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    if (held === null) {
      speed += (-190 * pull - 15 * speed) * dt;
      pull += speed * dt;
    } else speed = 0;
    swaySpeed += (-26 * sway - 1.1 * swaySpeed) * dt;
    sway += swaySpeed * dt;
    cord.style.setProperty('--pull', `${pull.toFixed(1)}px`);
    cord.style.setProperty('--sway', `${sway.toFixed(2)}deg`);

    glow += ((room.hasAttribute('data-lit') ? 1 : 0) - glow) * dt * 2;
    pen.clearRect(0, 0, w, h);
    if (glow < 0.02) return;
    pen.fillStyle = '#FFDFA0';
    for (const m of embers) {
      m.life += m.pace * dt;
      if (m.life > 1) {
        m.life = 0;
        m.x = Math.random();
      }
      const middle = wide.matches ? 0.72 : 0.5;
      const x = (middle + (m.x - 0.5) * (0.25 + m.life * 0.5)) * w + Math.sin(now / 900 + m.drift) * 14;
      pen.globalAlpha = glow * Math.sin(m.life * Math.PI) * 0.8;
      pen.beginPath();
      pen.arc(x, h * (0.85 - m.life * 0.8), m.size, 0, 7);
      pen.fill();
    }
  });
}

// 2. Offers: the panel you point at (or swipe to) opens, and its price drops from the old amount to the new one.
const row = document.querySelector('[data-mh-deals]');
if (row) {
  const panels = [...row.children];
  const roll = (panel) => {
    const el = panel.querySelector('strong');
    const from = Number(el.dataset.from);
    const to = Number(el.dataset.to);
    el.dataset.text ||= el.textContent;
    if (calm || !(from > to)) return;
    const start = performance.now() + 220;
    const run = (el.dataset.run = String(start));
    const tick = (now) => {
      if (el.dataset.run !== run) return;
      const t = clamp((now - start) / 950, 0, 1);
      const value = Math.round(from - (from - to) * (1 - (1 - t) ** 3));
      el.textContent = t < 1 ? el.dataset.text.replace(/[\d,.]+/, value.toLocaleString('en-US')) : el.dataset.text;
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const open = (panel) => {
    if (panel.hasAttribute('data-on')) return;
    panels.forEach((p) => p.toggleAttribute('data-on', p === panel));
    roll(panel);
  };
  for (const panel of panels) {
    const link = panel.querySelector('a');
    panel.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && wide.matches && open(panel));
    link.addEventListener('focus', () => wide.matches && open(panel));
    link.addEventListener('pointermove', (e) => {
      if (calm || e.pointerType !== 'mouse') return;
      const box = link.getBoundingClientRect();
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      link.style.setProperty('--mx', `${x}px`);
      link.style.setProperty('--my', `${y}px`);
      link.style.setProperty('--px', `${((0.5 - x / box.width) * 22).toFixed(1)}px`);
      link.style.setProperty('--py', `${((0.5 - y / box.height) * 16).toFixed(1)}px`);
    });
  }
  // The first price drops when the row comes into view; on phones the card in the middle is the open one.
  new IntersectionObserver((entries, seen) => {
    if (!entries[0].isIntersecting) return;
    seen.disconnect();
    roll(panels.find((p) => p.hasAttribute('data-on')) || panels[0]);
  }, { threshold: 0.45 }).observe(row);
  const swipe = new IntersectionObserver((entries) => {
    if (wide.matches) return;
    for (const entry of entries) if (entry.isIntersecting) open(entry.target);
  }, { root: row, threshold: 0.75 });
  panels.forEach((p) => swipe.observe(p));
}

// 3. Gift tags: each one is a small pendulum. Pass over it, tap it, or grab it and let go.
const line = document.querySelector('[data-mh-tags]');
if (line && !calm) {
  const tags = [...line.querySelectorAll('li')].map((el) => ({ el, angle: 0, speed: 0, grab: null, moved: false }));
  whileVisible(line, () => {
    const dt = 1 / 60;
    for (const tag of tags) {
      if (tag.grab === null) {
        tag.speed += (-34 * tag.angle - 1.7 * tag.speed) * dt;
        tag.angle += tag.speed * dt;
      }
      tag.el.style.setProperty('--swing', `${tag.angle.toFixed(2)}deg`);
    }
  });
  const push = (tag, force) => { tag.speed = clamp(tag.speed + force, -90, 90); };
  for (const tag of tags) {
    tag.el.addEventListener('dragstart', (e) => e.preventDefault());
    tag.el.addEventListener('pointerenter', (e) => push(tag, e.movementX < 0 ? 34 : -34));
    tag.el.addEventListener('pointerdown', (e) => {
      tag.moved = false;
      if (e.pointerType === 'mouse') tag.grab = e.clientX;
      else push(tag, 30);
    });
    tag.el.addEventListener('click', (e) => tag.moved && e.preventDefault(), true);
  }
  addEventListener('pointermove', (e) => {
    const tag = tags.find((t) => t.grab !== null);
    if (!tag) return;
    const angle = clamp((tag.grab - e.clientX) / 6, -28, 28);
    if (Math.abs(angle) > 1.5) tag.moved = true;
    tag.angle = angle;
    tag.speed = 0;
  });
  addEventListener('pointerup', () => tags.forEach((t) => { t.grab = null; }));
  const list = line.querySelector('ul');
  let x = list.scrollLeft;
  list.addEventListener('scroll', () => {
    const d = list.scrollLeft - x;
    x = list.scrollLeft;
    tags.forEach((tag) => push(tag, clamp(d * 0.5, -7, 7)));
  }, { passive: true });
  // One gentle breeze when the tags come into view.
  new IntersectionObserver((entries, seen) => {
    if (!entries[0].isIntersecting) return;
    seen.disconnect();
    tags.forEach((tag, i) => setTimeout(() => push(tag, 30), i * 130));
  }, { threshold: 0.3 }).observe(line);
}
