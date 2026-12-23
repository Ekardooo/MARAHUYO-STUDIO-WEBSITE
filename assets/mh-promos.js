// Promos: each gift tag is a small pendulum. A passing cursor, a tap or a swipe pushes it; it settles by itself.
const line = document.querySelector('[data-mh-tags]');

if (line && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const tags = [...line.querySelectorAll('li')].map((el) => ({ el, angle: 0, speed: 0 }));
  let frame = 0;
  let last = 0;
  const step = (now) => {
    const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
    last = now;
    let moving = false;
    for (const tag of tags) {
      tag.speed += (-34 * tag.angle - 1.9 * tag.speed) * dt;
      tag.angle += tag.speed * dt;
      if (Math.abs(tag.angle) > 0.05 || Math.abs(tag.speed) > 0.3) moving = true;
      else tag.angle = tag.speed = 0;
      tag.el.style.setProperty('--swing', `${tag.angle.toFixed(2)}deg`);
    }
    frame = moving ? requestAnimationFrame(step) : 0;
  };
  const push = (tag, force) => {
    tag.speed = Math.max(-55, Math.min(55, tag.speed + force));
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  };
  for (const tag of tags) {
    tag.el.addEventListener('pointerenter', (e) => push(tag, e.movementX < 0 ? -34 : 34));
    tag.el.addEventListener('pointerdown', () => push(tag, 26));
  }
  const list = line.querySelector('ul');
  let x = list.scrollLeft;
  list.addEventListener('scroll', () => {
    const d = list.scrollLeft - x;
    x = list.scrollLeft;
    tags.forEach((tag) => push(tag, Math.max(-7, Math.min(7, -d * 0.5))));
  }, { passive: true });
  // One gentle breeze when the page opens.
  tags.forEach((tag, i) => setTimeout(() => push(tag, 22), 250 + i * 130));
}
