/** Order codes: for people who ordered and paid outside the website. One code fills their cart with the exact items, already paid. */
import { ago, api, ask, button, choose, copyButton, day, field, h, linkTo, nothing, options, peso, pretty, put, run, tag, tick, watch } from '../lib/ui.js';
import { go, refresh, state } from '../main.js';
import { pickProducts, tagPicture, tagTools } from './vouchers.js';

const STATUS = { on: ['Ready to use', 'wait'], used: ['Used', 'good'], off: ['Turned off', ''], failed: ['Not made', ''], check: ['Check in Shopify', 'wait'], older: ['Made on the shop page', ''] };
const link = (code) => `https://${state.me.shop}/collections/all?view=code-card#${code}`;
const keepsake = (code) => ({ kind: 'keepsake', code: pretty(code), link: link(code) });
const SOURCES = [['Facebook', 'Facebook'], ['Instagram', 'Instagram'], ['TikTok', 'TikTok'], ['In person', 'In person'], ['Other', 'Somewhere else'], ['free', 'Free, a gift or a remake']];
/** What to ask for each product. Same names as the shop's own forms, so orders look the same. */
const DETAILS = {
  'silahis-memory-lamp': ['Name / Title', 'Quote', 'Base Design', 'Stain Finish', 'Light Color', 'Notes'],
  'gunita-photo-magnets': ['Names', 'Dates', 'Videos', 'Notes'],
  'pahina-memory-booklet': ['Cover Title', 'Cover Colour', 'Message', 'Notes'],
  'pahina-booklet-no-photos': ['Cover Title', 'Cover Colour', 'Message', 'Notes'],
};

export async function list(view) {
  const { codes, older } = await api('codes');
  const row = (c) => h(c.status === 'older' ? 'div.row' : 'a.row', c.status === 'older' ? null : { href: `#/codes/${c.code}` }, h('span.grow', h('b', c.name || 'No name'), h('small.code', pretty(c.code)), h('small', [c.items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.title}` : i.title)).join(', '), ago(c.at)].filter(Boolean).join(', '))),
    h('span.end', tag(...STATUS[c.status]), c.amount !== null && h('small', c.source === 'free' ? 'Free' : `${peso(c.amount)} paid`)));
  put(view, h('header.top', h('div', h('h1', 'Order codes'), h('p', 'For people who ordered and paid outside the website. They scan or type the code, and their items are already paid.')), h('div.acts', linkTo('Make an order code', '#/codes/new', { kind: 'main' }))),
    codes.length || older.length ? h('div.rows', codes.map(row), older.map(row)) : nothing('No order codes yet', 'After someone pays you in chat or in person, make their code here and send them the QR.', linkTo('Make an order code', '#/codes/new', { kind: 'main' })));
}

export async function make(view) {
  const lines = []; const box = h('div.lines'); const f = { source: 'Facebook' };
  const name = h('input', { maxLength: 40, autocomplete: 'off' }); const agreed = h('input', { inputMode: 'decimal', autocomplete: 'off', placeholder: 'Same as the shop price' }); const shipping = h('input', { inputMode: 'decimal', autocomplete: 'off', placeholder: '0' });
  const note = h('input', { maxLength: 500 }); const paid = tick(''); const freeShip = tick('Ship it for free too', { checked: true }); const sum = h('dl.facts'); const n = (v) => Number(String(v).replace(/[₱,\s]/g, '')) || 0;
  const shop = () => lines.reduce((t, l) => t + l.product.variants.find((v) => v.id === l.variant.value).price * (Number(l.quantity.value) || 0), 0);
  let before = null;
  function draw() {
    const free = f.source === 'free'; const items = free ? 0 : n(agreed.value) || shop(); const total = items + (free ? 0 : n(shipping.value));
    money.hidden = free; freeBox.hidden = !free; paid.hidden = free;
    paid.querySelector('span').textContent = `I saw the full ${peso(total)} in my GCash or bank`;
    if (before !== null && before !== total) paid.querySelector('input').checked = false; before = total;
    sum.replaceChildren(...[['Shop price', peso(shop())], ...(free ? [['The buyer pays', 'Nothing']] : [['Agreed price', peso(items)], ['Shipping already paid', peso(n(shipping.value))], ['The code covers', peso(total)]])].map(([k, v]) => h('div', h('dt', k), h('dd', v))));
    empty.hidden = lines.length > 0;
  }
  function add(product) {
    const variant = h('select', options(product.variants.map((v) => [v.id, `${v.title || 'One kind'}, ${peso(v.price)}${v.ok ? '' : ' (can’t be ordered now)'}`]), product.variants.find((v) => v.ok)?.id));
    const quantity = h('input', { type: 'number', min: 1, max: 100, value: 1, inputMode: 'numeric' }); const details = h('div.details'); const line = { product, variant, quantity, details: [] };
    const detail = (label = '') => {
      const key = h('input', { value: label, placeholder: 'What', maxLength: 60, 'aria-label': 'What it is' }); const value = h('textarea', { rows: 1, maxLength: 1500, 'aria-label': label || 'Detail' });
      line.details.push({ key, value }); details.append(label ? field(label, value) : h('div.two', key, value)); if (!label) key.focus();
    };
    (DETAILS[product.handle] || ['Notes']).forEach((d) => detail(d));
    const el = h('article.item', h('div.head', product.image ? h('img.thumb', { src: product.image, alt: '' }) : h('i.thumb'), h('h3.grow', product.title), button('Remove', { kind: 'quiet' }, () => { lines.splice(lines.indexOf(line), 1); el.remove(); draw(); })),
      h('div.two', field('Which one', variant), field('How many', quantity)), h('p.soft', 'Fill in what they chose. Leave the rest blank.'), details, button('Add another detail', { kind: 'quiet' }, () => detail()));
    lines.push(line); box.append(el); draw();
  }
  const empty = h('p.soft', 'Nothing added yet.');
  const money = h('div', h('div.two', field('Agreed price of the items', agreed, 'Only if it is lower than the shop price.'), field('Shipping they already paid', shipping, 'Leave blank if shipping is free or not paid yet.')));
  const freeBox = h('div', h('p.soft', 'No money is recorded. These items cost nothing at checkout, one time.'), freeShip);
  const form = watch(h('form.make', { novalidate: true, oninput: draw },
    h('fieldset', h('legend', 'What did they order?'), empty, box, button('Add an item', {}, async () => { const [p] = await pickProducts([], false); if (p) add(p); })),
    h('fieldset', h('legend', 'Where did they pay?'), choose('Source', SOURCES, 'Facebook', (v) => { f.source = v; draw(); }), money, freeBox),
    h('fieldset', h('legend', 'Who is it for?'), h('div.two', field('First name', name, 'Shown when they open the code. Leave blank for a surprise gift.'), field('Note, only you see it', note))),
    h('fieldset', h('legend', 'Check'), sum, paid),
    h('div.acts.stick', h('button.btn.main', { 'data-press': 'order' }, h('span', 'Make the code')), linkTo('Cancel', '#/codes', { kind: 'quiet' }))));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(form.querySelector('.btn.main'), async () => {
      if (!lines.length) throw new Error('Add at least one item first.');
      if (f.source !== 'free' && !paid.querySelector('input').checked) throw new Error('Tick the box after you have seen the full payment.');
      const made = await api('codes', {
        name: name.value, source: f.source, note: note.value, paid: paid.querySelector('input').checked, agreed: agreed.value.trim(), shipping: shipping.value.trim(), freeShipping: freeShip.querySelector('input').checked,
        items: lines.map((l) => ({ variant: l.variant.value, quantity: Number(l.quantity.value), details: l.details.map((d) => ({ name: d.key.value, value: d.value.value })) })),
      });
      go(`/codes/${made.code}`);
    }, 'The code is ready');
  });
  put(view, h('a.back', { href: '#/codes' }, 'Order codes'), h('header.top', h('h1', 'Make an order code')), form); draw();
}

export async function one(view, { args: [code] }) {
  const c = await api(`codes/${code}`); const free = c.source === 'free'; const t = keepsake(code);
  const words = `Hi${c.name ? ` ${c.name}` : ''}! Here is your Marahuyo order code: ${pretty(code)}\n\nOpen this link to see your items, then check out with your address: ${link(code)}\n\nThese items are already ${free ? 'free' : 'paid'}. You can add more items if you like, and pay only for those. Keep the code private, because whoever has it can use it.`;
  put(view, h('a.back', { href: '#/codes' }, 'Order codes'),
    h('header.top', h('div', h('h1', c.name ? `Code for ${c.name}` : 'Order code'), h('p', tag(...STATUS[c.status]), ` ${free ? 'Free' : `${peso(c.amount)} paid by ${c.source}`}, made ${day(c.at)} by ${c.who}`)),
      h('div.acts', ['on', 'check'].includes(c.status) && button('Turn off', { kind: 'risky' }, async () => { if (await ask('Turn this code off?', 'It stops working for good. The money you received stays with you, so refund the buyer yourself if needed.', 'Turn off')) { await api(`codes/${code}/off`, {}); await refresh(); } }))),
    h('div.split.tagside', h('div',
      c.status === 'on' ? [h('p.bigcode', pretty(code)), h('div.tools', copyButton('Copy the message for the buyer', words, { kind: 'main' }), copyButton('Copy the link', link(code)), copyButton('Copy the code', pretty(code)), linkTo('See what they see', link(code))), tagTools([t], `order-code-${code.slice(-4)}`)] : h('p.note', { used: 'The buyer already checked out with this code. Their order is in Orders.', off: 'This code is off and opens nothing.', failed: 'This code was never finished and opens nothing.', check: 'This code stopped halfway. Turn it off, then make a new one.' }[c.status]),
      h('h2', 'What it holds'), c.items.map((i) => h('article.item', h('div.head', h('div.grow', h('h3', i.quantity > 1 ? `${i.quantity} × ${i.title}` : i.title), i.variant && h('p', i.variant))), h('dl.facts', Object.entries(i.details).map(([k, v]) => h('div', h('dt', k), h('dd', v)))))), c.note && h('p.soft', `Your note: ${c.note}`)),
    h('aside', c.status === 'on' && tagPicture(t))));
}
