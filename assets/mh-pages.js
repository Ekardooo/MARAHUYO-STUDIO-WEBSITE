/* Gift sets, Valentine's, Help and Track my order: set prices, order-by dates, and a ready-written message to us.
   Holidays come from snippets/mh-holidays.liquid. Set prices come from snippets/mh-page-gift-sets.liquid. */
(() => {
  const all = (s, r = document) => [...r.querySelectorAll(s)];
  const peso = (cents) => '₱' + (cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const NAME = { s: 'Silahis lamp', g: 'Gunita living photos', p: 'Pahina booklet' };

  all('[data-mhx-set]').forEach((box) => {
    const P = JSON.parse(box.querySelector('[data-prices]').textContent);
    const q = (s) => box.querySelector(s);
    let ed = 'diwa', on = 'sg';
    const list = (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
    const draw = () => {
      const row = P[ed], ks = ['s', 'g', 'p'].filter((k) => on.includes(k)), key = ks.join('');
      const title = ed[0].toUpperCase() + ed.slice(1);
      const price = row.set[key] || 0, sum = ks.reduce((t, k) => t + row[k], 0), save = ks.every((k) => row[k]) ? sum - price : 0;
      all('.mhx-k', box).forEach((b) => {
        b.setAttribute('aria-pressed', on.includes(b.dataset.k));
        b.querySelector('i').textContent = row[b.dataset.k] ? peso(row[b.dataset.k]) : '';
      });
      all('.mhx-seg button', box).forEach((b) => b.setAttribute('aria-pressed', b.dataset.e === ed));
      q('[data-pr]').textContent = price ? peso(price) : 'Pick two';
      q('[data-was]').textContent = price && save > 0 ? peso(sum) : '';
      q('[data-sv]').textContent = price && save > 0 ? 'You save ' + peso(save) : '';
      const what = { s: 'a lamp with your drawing', g: '6 living photos', p: 'a booklet with ' + row.slides + ' photo slides' };
      q('[data-note]').textContent = price ? title + ' edition: ' + list(ks.map((k) => what[k])) + '. Free shipping.' : 'Tap two or three keepsakes to see the set price.';
      const go = q('[data-order]');
      go.setAttribute('aria-disabled', !price);
      const msg = 'Hi! I would like the ' + title + ' gift set: ' + list(ks.map((k) => NAME[k])) + ', ' + peso(price) + '.\n\nI need it by: \nWhat I want written on it: ';
      if (price) go.href = box.dataset.contact + '?message=' + encodeURIComponent(msg); else go.removeAttribute('href');
    };
    box.addEventListener('click', (e) => {
      const k = e.target.closest('.mhx-k'), s = e.target.closest('[data-e]');
      if (k) on = on.includes(k.dataset.k) ? on.replace(k.dataset.k, '') : on + k.dataset.k;
      if (s) ed = s.dataset.e;
      if (k || s) draw();
    });
    all('[data-pick]').forEach((a) => a.addEventListener('click', () => { on = a.dataset.pick; ed = 'diwa'; draw(); }));
    draw();
  });

  // Dates: 2 working days for the drawing, 10 for making, then 7 calendar days for delivery, counted back from the day needed.
  const off = new Set(window.mhHolidays || []);
  const iso = (d) => d.toISOString().slice(0, 10);
  const day = (s) => new Date(s + 'T00:00:00Z');
  const add = (d, n) => { const r = new Date(d); r.setUTCDate(r.getUTCDate() + n); return r; };
  const works = (d) => d.getUTCDay() % 6 !== 0 && !off.has(iso(d));
  const back = (d, n) => { let r = d; while (n > 0) { r = add(r, -1); if (works(r)) n--; } return r; };
  const today = day(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()));
  const plan = (need) => { const ship = add(need, -7), make = back(ship, 10); return { ship, make, order: back(make, 3) }; };
  const say = (d, o) => new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: 'UTC' }, o)).format(d);
  const long = { weekday: 'short', month: 'long', day: 'numeric' }, short = { month: 'short', day: 'numeric' };

  all('[data-mhx-when]').forEach((w) => {
    const input = w.querySelector('input'), q = (s) => w.querySelector(s);
    input.min = iso(today);
    all('[data-d]', w).forEach((b) => { b.hidden = day(b.dataset.d) < today; });
    const draw = () => {
      if (!input.value) return;
      const need = day(input.value), r = plan(need), left = Math.round((r.order - today) / 864e5), ok = left >= 0;
      q('[data-o]').textContent = ok ? 'Order by ' + say(r.order, long) : 'Too close to promise';
      q('[data-m]').textContent = !ok ? 'Message us first. We will tell you honestly if we can make it.' : left === 0 ? 'That is today.' : 'That is ' + left + (left === 1 ? ' day' : ' days') + ' from now.';
      const ol = q('[data-steps]');
      ol.textContent = '';
      if (ok) [[r.order, 'Your order and photos reach us'], [r.make, 'Drawing ready, making starts'], [r.ship, 'Leaves our studio'], [need, 'In your hands, at the latest']].forEach(([d, t]) => {
        const li = document.createElement('li');
        [say(d, short), t].forEach((x) => { const s = document.createElement('span'); s.textContent = x; li.append(s); });
        ol.append(li);
      });
      all('[data-d]', w).forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === input.value));
    };
    w.addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) { input.value = b.dataset.d; draw(); } });
    input.addEventListener('input', draw);
    draw();
  });

  all('[data-orderby]').forEach((p) => {
    const r = plan(day(p.dataset.orderby)), late = r.order < today;
    p.querySelector('[data-date]').textContent = say(r.order, long);
    p.hidden = late;
    const alt = p.parentElement.querySelector('[data-toolate]');
    if (alt) alt.hidden = !late;
  });
})();
