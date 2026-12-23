/**
 * <mh-review-wall> deals its [data-tile] children into columns (2 on phones,
 * 3 from 768px), duplicates each column so it can loop seamlessly, and gives
 * each column its own drift speed and direction. Reduced motion keeps the
 * still masonry grid.
 */
class ReviewWall extends HTMLElement {
  #ac;
  #cols = 0;

  connectedCallback() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.#ac = new AbortController();
    const mq = window.matchMedia('(min-width: 768px)');
    this.#build(mq.matches ? 3 : 2);
    mq.addEventListener('change', (e) => this.#build(e.matches ? 3 : 2), { signal: this.#ac.signal });
  }

  disconnectedCallback() {
    this.#ac?.abort();
  }

  #build(count) {
    if (count === this.#cols) return;
    this.#cols = count;
    const source = this.querySelector('[data-wall-source]');
    const tiles = [...source.children].filter((el) => el.hasAttribute('data-tile'));
    if (tiles.length < 2) return;
    this.querySelector('.mh-wall__cols')?.remove();
    const wrap = document.createElement('div');
    wrap.className = 'mh-wall__cols';
    wrap.style.setProperty('--cols', String(count));
    wrap.setAttribute('aria-hidden', 'true');
    const lanes = Array.from({ length: count }, (_, i) => {
      const lane = document.createElement('div');
      lane.className = 'mh-wall__lane';
      const col = document.createElement('div');
      col.className = 'mh-wall__col';
      col.style.setProperty('--dur', `${36 + i * 9}s`);
      if (i % 2 === 1) col.dataset.dir = 'down';
      lane.append(col);
      wrap.append(lane);
      return col;
    });
    tiles.forEach((tile, i) => lanes[i % count].append(tile.cloneNode(true)));
    for (const col of lanes) {
      [...col.children].forEach((c) => col.append(c.cloneNode(true)));
      col.querySelectorAll('a, button, input').forEach((el) => el.setAttribute('tabindex', '-1'));
    }
    this.append(wrap);
    this.toggleAttribute('data-live', true);
  }
}

if (!customElements.get('mh-review-wall')) customElements.define('mh-review-wall', ReviewWall);
