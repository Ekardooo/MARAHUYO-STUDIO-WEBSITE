/** Orders, one order with everything the buyer chose, and all uploaded photos. */
import { ago, api, ask, button, choose, copyButton, count, day, facts, field, h, linkTo, lookAt, mailto, moment, nothing, options, pages, peso, put, run, saved, sheet, sun, tag, tick, watch } from '../lib/ui.js';
import { refresh, state } from '../main.js';

/** The studio's own steps. After these come "sent" and "delivered", which Shopify keeps. Together they are the 7 rays of the sun. */
export const STEPS = [['new', 'New'], ['drawing', 'Drawing'], ['making', 'Making'], ['packing', 'Packing'], ['ready', 'Ready']];
const PAID = { PAID: 'Paid', PENDING: 'Not paid yet', PARTIALLY_PAID: 'Partly paid', AUTHORIZED: 'Payment on hold', REFUNDED: 'Refunded', PARTIALLY_REFUNDED: 'Partly refunded', VOIDED: 'Payment cancelled', EXPIRED: 'Payment expired' };
const SENT = { UNFULFILLED: 'Not sent', FULFILLED: 'Sent', PARTIALLY_FULFILLED: 'Partly sent', IN_PROGRESS: 'Being packed', ON_HOLD: 'On hold', SCHEDULED: 'Scheduled', OPEN: 'Not sent', PENDING_FULFILLMENT: 'Not sent', RESTOCKED: 'Returned', REQUEST_DECLINED: 'Not sent' };
const PARCEL = { LABEL_PRINTED: 'Label made', CONFIRMED: 'Courier has it', IN_TRANSIT: 'On the way', OUT_FOR_DELIVERY: 'Out for delivery', ATTEMPTED_DELIVERY: 'Delivery was tried', READY_FOR_PICKUP: 'Ready for pickup', DELIVERED: 'Delivered', FAILURE: 'Delivery failed', FULFILLED: 'Sent', SUBMITTED: 'Sent', MARKED_AS_FULFILLED: 'Sent' };
const words = (map, key) => map[key] || String(key || '').toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const rays = (o, delivered) => (o.cancelled ? 0 : delivered ? 7 : o.sent === 'FULFILLED' ? 6 : STEPS.findIndex(([k]) => k === o.stage) + 1);
const stepName = (o) => (o.cancelled ? 'Cancelled' : o.sent === 'FULFILLED' ? 'Sent' : STEPS.find(([k]) => k === o.stage)?.[1] || 'New');

export const thumb = (order) => {
  const url = order.photos[0]?.url || order.items.find((i) => i.image)?.image;
  return url ? h('img.thumb', { src: url, alt: '', loading: 'lazy' }) : h('i.thumb');
};
export const row = (order) => h('a.row.order', { href: `#/orders/${order.id}` },
  thumb(order),
  h('span.grow', h('b', order.who), h('small', `${order.name}, ${order.items.map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.title}` : i.title)).join(', ')}`), h('small', [ago(order.at), order.city].filter(Boolean).join(', '))),
  h('span.where', sun(rays(order)), h('small', stepName(order))),
  h('span.end', h('b', peso(order.total)), h('small', { class: order.owed > 0 && !order.cancelled ? 'owed' : '' }, words(PAID, order.paid))));

export async function list(view, { params }) {
  const filter = params.get('filter') || 'open'; const q = params.get('q') || '';
  const to = (f, words2) => { const p = new URLSearchParams({ filter: f, ...(words2 ? { q: words2 } : {}) }); location.hash = `#/orders?${p}`; };
  const search = h('input', { type: 'search', placeholder: 'Name, order number, email or item', value: q, 'aria-label': 'Search orders' });
  const into = h('div');
  put(view,
    h('header.top', h('h1', 'Orders')),
    h('form.search', { onsubmit: (e) => { e.preventDefault(); to('all', search.value.trim()); } }, search, h('button.btn.line', h('span', 'Search'))),
    choose('Which orders', [['open', 'To make and send'], ['unpaid', 'Not paid'], ['sent', 'Sent'], ['all', 'All'], ['cancelled', 'Cancelled']], filter, (f) => to(f, search.value.trim())),
    into,
  );
  await pages(into, async (after) => { const r = await api(`orders?${new URLSearchParams({ filter, q, ...(after ? { after } : {}) })}`); return { rows: r.orders, next: r.next }; }, row,
    q ? nothing('No order matches', `Nothing was found for “${q}”.`, linkTo('See all orders', '#/orders?filter=all')) : nothing(filter === 'open' ? 'Nothing to make right now' : 'No orders here', filter === 'open' ? 'New orders from the shop show up here by themselves.' : 'Try another group above.', filter !== 'all' && linkTo('See all orders', '#/orders?filter=all')));
}

/* ---------- One order ---------- */
const photo = (p, label) => h('button.shot', { type: 'button', title: p.name, onclick: () => lookAt(p.url, label || p.name) }, h('img', { src: p.url, alt: p.name, loading: 'lazy' }), h('small', p.name));

function steps(o) {
  const delivered = o.parcels.some((p) => p.delivered || p.status === 'DELIVERED'); const at = rays(o, delivered);
  const all = [...STEPS.map(([, n]) => n), 'Sent', 'Delivered'];
  return h('section.steps', { 'aria-label': 'Where this order is' }, sun(at, 'large'),
    o.cancelled ? h('p', `Cancelled on ${day(o.cancelled)}.`) : h('ol', all.map((name, i) => {
      const mine = STEPS[i]; const now = i + 1 === at;
      const el = mine && o.canSend ? button(name, { kind: 'step', 'aria-current': now ? 'step' : undefined }, async () => { if (!now) { await api(`orders/${o.id}/stage`, { stage: mine[0] }); await refresh(); } }) : h('span.btn.step', { 'aria-current': now ? 'step' : undefined }, h('span', name));
      return h('li', { class: i < at ? 'on' : '' }, el);
    })));
}

function item(i) {
  return h('article.item', h('div.head', i.image ? h('img.thumb', { src: i.image, alt: '' }) : h('i.thumb'), h('div.grow', h('h3', i.quantity > 1 ? `${i.quantity} × ${i.title}` : i.title), h('p', [i.variant !== 'Default Title' && i.variant, i.sku && `SKU ${i.sku}`].filter(Boolean).join(', '))), h('b', peso(i.total))),
    i.details.length ? facts(i.details.map((d) => [d.name, d.value])) : h('p.soft', 'The buyer didn’t fill in any details for this item.'),
    i.photos.length > 0 && h('div.shots', i.photos.map((p) => photo(p, `${i.title}: ${p.name}`))),
    i.videos.length > 0 && h('ul.plain', i.videos.map((v) => h('li', h('a', { href: v.url, target: '_blank', rel: 'noopener noreferrer' }, `Video: ${v.name}`)))));
}

async function sendSheet(o, parcel) {
  const { couriers } = await api('settings'); const now = parcel?.tracking[0] || {};
  const company = h('select', options([...new Set([now.company, ...couriers.map((c) => c.name), 'Other'].filter(Boolean))].map((c) => [c, c]), now.company));
  const other = h('input', { value: '', maxLength: 60 }); const otherBox = field('Name of the courier', other); otherBox.hidden = company.value !== 'Other';
  company.addEventListener('change', () => { otherBox.hidden = company.value !== 'Other'; });
  const number = h('input', { value: now.number || '', autocomplete: 'off', maxLength: 80 }); const notify = tick('Email the buyer about it', { checked: true });
  const form = h('form.keep', field('Courier', company), otherBox, field('Tracking number', number, parcel ? '' : 'You can leave this blank and add it later.'), notify,
    h('div.acts', h('button.btn.main', h('span', parcel ? 'Save tracking' : 'Mark as sent'))));
  const { close } = sheet(parcel ? 'Change tracking' : 'Send this order', form);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(form.querySelector('button.main'), async () => {
      const name = company.value === 'Other' ? other.value : company.value; const page = couriers.find((c) => c.name === name)?.url || '';
      if (parcel && !number.value.trim()) throw new Error('Type the tracking number.');
      await api(`orders/${o.id}/${parcel ? 'tracking' : 'send'}`, { parcel: parcel?.id, company: name, number: number.value, url: page.replace('{number}', encodeURIComponent(number.value.trim())), notify: notify.querySelector('input').checked });
      close(); await refresh();
    }, parcel ? 'Tracking saved' : 'Marked as sent');
  });
}
function parcels(o) {
  return h('section.card', h('h2', 'Delivery'),
    o.parcels.map((p) => h('div.parcel', h('p', h('b', words(PARCEL, p.status)), ` since ${day(p.delivered || p.at)}`, p.due && !p.delivered ? `, expected ${day(p.due)}` : ''),
      p.tracking.map((t) => h('p', [t.company, t.number].filter(Boolean).join(' '), t.number && ' ', t.number && copyButton('Copy number', t.number, { kind: 'quiet' }), t.url && linkTo('Track it', t.url, { kind: 'quiet' }))),
      p.events.length > 0 && h('ol.trail', p.events.map((e) => h('li', h('b', e.message || words(PARCEL, e.status)), h('small', [moment(e.happenedAt), e.city].filter(Boolean).join(', '))))),
      button(p.tracking.length ? 'Change tracking' : 'Add tracking', { kind: 'quiet' }, () => sendSheet(o, p)))),
    !o.parcels.length && h('p.soft', o.cancelled ? 'This order was cancelled.' : 'Not sent yet.'),
    o.canSend && !o.cancelled && button('Send this order', { kind: 'main' }, () => sendSheet(o)),
    o.shipping && h('p.soft', `Buyer chose: ${o.shipping}`));
}

function addressSheet(o) {
  const a = o.address || {}; const box = (key, label, more = {}) => field(label, h('input', { name: key, value: a[key] || '', maxLength: 120, autocomplete: 'off', ...more }));
  const form = h('form.keep', h('div.two', box('firstName', 'First name'), box('lastName', 'Last name')), box('address1', 'House, street and barangay', { required: true }), box('address2', 'Unit or landmark'),
    h('div.two', box('city', 'City or town', { required: true }), box('zip', 'ZIP code', { inputMode: 'numeric' })), field('Province code', h('input', { name: 'provinceCode', value: a.provinceCode || '', maxLength: 10 }), `Now: ${a.province || 'none'}. Shopify uses short codes, such as PH-BTG for Batangas and PH-00 for Metro Manila.`), box('phone', 'Phone', { type: 'tel' }),
    h('div.acts', h('button.btn.main', h('span', 'Save address'))));
  const { close } = sheet('Change the address', form);
  form.addEventListener('submit', (event) => { event.preventDefault(); run(form.querySelector('button.main'), async () => { await api(`orders/${o.id}/edit`, { address: Object.fromEntries(new FormData(form)) }); close(); await refresh(); }, 'Address saved'); });
}

export async function one(view, { args: [id] }) {
  const o = await api(`orders/${id}`); const a = o.address;
  const note = watch(h('textarea', { value: o.note, rows: 4, maxLength: 5000 })); const tags = watch(h('input', { value: o.tags.join(', '), maxLength: 1000 }));
  const name = a ? [a.firstName, a.lastName].filter(Boolean).join(' ') : o.customer?.name || 'Guest';
  const gunita = o.items.some((i) => /gunita|webar/i.test(`${i.title} ${i.details.map((d) => d.name).join(' ')}`)) && !o.cancelled && !(o.money.owed > 0);
  const lines = a ? [name, a.address1, a.address2, [a.city, a.province, a.zip].filter(Boolean).join(', '), a.phone].filter(Boolean) : [];
  const m = o.money; const n = o.items.reduce((sum, i) => sum + i.quantity, 0);
  put(view,
    h('a.back', { href: '#/orders' }, 'Orders'),
    h('header.top', h('div', h('h1', `${name}, ${o.name}`), h('p', `${moment(o.at)}, ${count(n, 'piece')} `, tag(words(PAID, o.paid), m.owed > 0 ? 'wait' : 'good'), ' ', tag(words(SENT, o.sent), o.sent === 'FULFILLED' ? 'good' : ''))),
      h('div.acts', gunita && linkTo('Gunita QR for this order', `#/gunita?${new URLSearchParams({ order_ref: o.name, for_name: a?.firstName || '', source: 'shop', product: o.items.some((i) => /pahina/i.test(i.title)) ? 'pahina' : 'gunita', paid_at: new Date(o.at).toISOString(), paid_by: 'shopify' })}`, { kind: 'main' }), button('Print work slip', {}, () => print()), linkTo('Open in Shopify', `https://admin.shopify.com/store/${state.me.shop.split('.')[0]}/orders/${o.id}`))),
    steps(o),
    h('div.split',
      h('div', h('section.items', h('h2', 'What to make'), o.items.map(item)),
        o.extra.length > 0 && h('section.card', h('h2', 'From the cart'), facts(o.extra.map((x) => [x.key, x.value]))),
        h('section.card', h('h2', 'Notes'), field('Buyer’s note and yours', note, 'Only you see this. It is saved on the order in Shopify.'), field('Tags', tags, 'Put a comma between tags.'),
          h('div.acts', button('Save notes', { kind: 'main', done: 'Notes saved' }, async () => { await api(`orders/${o.id}/edit`, { note: note.value, tags: tags.value.split(',') }); saved(); })))),
      h('aside',
        h('section.card', h('h2', 'Buyer'), h('p', o.customer ? h('a', { href: `#/customers/${o.customer.id}` }, o.customer.name) : name, o.customer && h('small', `${count(o.customer.orders, 'order')}, ${peso(o.customer.spent)} in all`)),
          o.email && h('p', h('a', { href: mailto(o.email, `Your Marahuyo order ${o.name}`, `Hi ${a?.firstName || name},\n\n`) }, o.email)), o.phone && h('p', h('a', { href: `tel:${o.phone}` }, o.phone))),
        h('section.card', h('h2', 'Send to'), lines.length ? h('address', lines.map((l) => h('span', l))) : h('p.soft', 'No address on this order.'),
          h('div.acts', lines.length > 0 && copyButton('Copy address', lines.join('\n'), { kind: 'quiet' }), !o.cancelled && button('Change', { kind: 'quiet' }, () => addressSheet(o)))),
        parcels(o),
        h('section.card.money', h('h2', 'Payment'), facts([['Items', peso(m.items)], ['Discount', m.off ? `− ${peso(m.off)}` : ''], ['Shipping', m.shipping ? peso(m.shipping) : 'Free'], ['Tip', m.tip ? peso(m.tip) : ''], ['Total', peso(m.total)], ['Received', peso(m.got)], ['Refunded', m.back ? peso(m.back) : ''], ['Still to pay', m.owed > 0 ? peso(m.owed) : '']]),
          o.codes.length > 0 && h('p.soft', `Codes used: ${o.codes.join(', ')}`), o.gateways.length > 0 && h('p.soft', `Paid with: ${o.gateways.join(', ').replace(/_/g, ' ')}`),
          o.canPay && !o.cancelled && button('Mark as paid', {}, async () => { if (await ask('Mark this order as paid?', `Do this only after you have seen ${peso(m.owed)} in your GCash or bank. Shopify can’t undo it.`, 'Yes, it’s paid', false)) { await api(`orders/${o.id}/paid`, {}); await refresh(); } }),
          h('a.soft', { href: o.page, target: '_blank', rel: 'noopener noreferrer' }, 'See the buyer’s order page')))),
  );
}

/* ---------- Photos ---------- */
export async function photos(view) {
  const into = h('div');
  put(view, h('header.top', h('div', h('h1', 'Photos'), h('p', 'Every picture and video buyers uploaded with their orders, newest first.'))), into);
  let seen = false;
  await pages(into, async (after) => { const r = await api(`photos${after ? `?after=${encodeURIComponent(after)}` : ''}`); seen ||= r.groups.length > 0; return { rows: r.groups, next: r.next }; },
    (g) => h('section.album', h('h2', h('a', { href: `#/orders/${g.id}` }, `${g.who}, ${g.name}`), h('small', day(g.at))), h('div.shots', g.photos.map((p) => photo(p, `${p.item}: ${p.name}`))), g.videos.map((v) => h('p', h('a', { href: v.url, target: '_blank', rel: 'noopener noreferrer' }, `Video: ${v.name}`)))),
    nothing('No photos yet', 'When a buyer adds photos to an order, they show up here and inside the order.'));
}
