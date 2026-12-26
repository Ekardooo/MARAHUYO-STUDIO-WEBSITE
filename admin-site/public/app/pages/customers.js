/** Customers: who they are, what they ordered, and what they wrote. */
import { ago, api, button, count, day, facts, field, h, linkTo, mailto, nothing, pages, peso, put, saved, tag, watch } from '../lib/ui.js';
import { row } from './orders.js';

export async function list(view, { params }) {
  const q = params.get('q') || ''; const into = h('div');
  const search = h('input', { type: 'search', placeholder: 'Name, email or phone', value: q, 'aria-label': 'Search customers' });
  put(view, h('header.top', h('h1', 'Customers')), h('form.search', { onsubmit: (e) => { e.preventDefault(); location.hash = `#/customers?${new URLSearchParams({ q: search.value.trim() })}`; } }, search, h('button.btn.line', h('span', 'Search'))), into);
  await pages(into, async (after) => { const r = await api(`customers?${new URLSearchParams({ q, ...(after ? { after } : {}) })}`); return { rows: r.customers, next: r.next }; },
    (c) => h('a.row', { href: `#/customers/${c.id}` }, h('i.letter', (c.name || '?')[0].toUpperCase()), h('span.grow', h('b', c.name), h('small', [c.email || c.phone, c.city].filter(Boolean).join(', '))), h('span.end', h('b', peso(c.spent)), h('small', count(c.orders, 'order')))),
    q ? nothing('No customer matches', `Nothing was found for “${q}”.`, linkTo('See everyone', '#/customers')) : nothing('No customers yet', 'People show up here after they order or make an account in the shop.'));
}

export async function one(view, { args: [id] }) {
  const c = await api(`customers/${id}`); const note = watch(h('textarea', { value: c.note, rows: 4, maxLength: 5000 }));
  put(view,
    h('a.back', { href: '#/customers' }, 'Customers'),
    h('header.top', h('div', h('h1', c.name), h('p', `Here since ${day(c.at)}. ${count(c.orders, 'order')}, ${peso(c.spent)} in all.`)), h('div.acts', linkTo('Make a voucher for them', `#/vouchers/new?${new URLSearchParams({ customer: id, name: c.name })}`))),
    h('div.split',
      h('div', h('h2', 'Orders'), c.list.length ? h('div.rows', c.list.map(row)) : h('p.soft', 'No orders yet.'),
        c.talks.length > 0 && h('section', h('h2', 'Messages'), h('div.rows', c.talks.map((t) => h('a.row', { href: `#/${t.kind}s/${t.id}` }, h('span.grow', h('b', t.topic || (t.kind === 'complaint' ? 'Complaint' : 'Message')), h('small', ago(t.updated))), tag(t.status === 'solved' ? 'Solved' : t.status === 'new' ? 'New' : 'Working on it', t.status === 'solved' ? 'good' : 'wait')))))),
      h('aside',
        h('section.card', h('h2', 'Contact'), facts([['Email', c.email && h('a', { href: mailto(c.email, 'Marahuyo', `Hi ${c.name},\n\n`) }, c.email)], ['Phone', c.phone && h('a', { href: `tel:${c.phone}` }, c.phone)], ['Shop account', { ENABLED: 'Yes', INVITED: 'Invited', DISABLED: 'No account', DECLINED: 'Declined' }[c.account] || c.account], ['Wants news by email', c.news ? 'Yes' : 'No']]),
          c.addresses.map((x) => h('p', x))),
        h('section.card', h('h2', 'Your note'), field('Only you see this', note), h('div.acts', button('Save note', { kind: 'main', done: 'Note saved' }, async () => { await api(`customers/${id}`, { note: note.value }); saved(); }))))),
  );
}
