/** Messages, complaints and reviews. */
import { ago, api, ask, button, choose, copyButton, field, h, linkTo, lookAt, mailto, moment, nothing, pages, put, run, saved, sheet, tag, watch } from '../lib/ui.js';
import { badges, go, refresh, state } from '../main.js';

const STATUS = [['new', 'New'], ['working', 'Working on it'], ['solved', 'Solved']];
const mark = (s) => tag(STATUS.find(([k]) => k === s)[1], s === 'solved' ? 'good' : 'wait');
const recount = () => api('home/counts').then(badges).catch(() => {});

export async function list(view, { args: [which], params }) {
  const complaint = which === 'complaints'; const status = params.get('status') || ''; const into = h('div'); const { links } = await api('settings');
  put(view, h('header.top', h('div', h('h1', complaint ? 'Complaints' : 'Messages'), h('p', complaint ? 'Problems buyers sent from the shop. Talk to them and fix it here.' : 'Everything buyers wrote on the shop’s Contact page.'))),
    choose('Which', [['', 'All'], ...STATUS], status, (s) => { location.hash = `#/${which}${s ? `?status=${s}` : ''}`; }), into,
    !complaint && links.length > 0 && h('section.elsewhere', h('h2', 'Chats in other apps'), h('p.soft', 'These apps don’t let other pages show their chats, so they open in a new tab. You can change this list in Settings.'), h('div.acts', links.map((l) => linkTo(l.name, l.url)))));
  await pages(into, async (after) => { const r = await api(`threads?${new URLSearchParams({ kind: complaint ? 'complaint' : 'message', status, ...(after ? { after } : {}) })}`); return { rows: r.threads, next: r.next }; },
    (t) => h('a.row', { href: `#/${which}/${t.id}`, class: t.unread ? 'unread' : '' }, h('i.letter', (t.name || '?')[0].toUpperCase()), h('span.grow', h('b', t.name), h('small', [t.topic, t.order].filter(Boolean).join(', ')), h('small', `${t.side === 'studio' ? 'You: ' : ''}${t.last}`)), h('span.end', mark(t.status), h('small', ago(t.updated)))),
    status ? nothing('None here', 'Try another group above.') : complaint ? nothing('No complaints', 'If a buyer reports a problem on the shop, it lands here.') : nothing('No messages yet', 'When someone writes on the shop’s Contact page, it lands here.'));
}

/** Makes a chosen photo small enough to send. */
async function shrink(file) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('That photo could not be opened. Choose a JPG or PNG.'); });
  const k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height)); const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.85, 0.7, 0.5, 0.3]) { const data = canvas.toDataURL('image/jpeg', q); if (data.length < 1100000) return data; }
  throw new Error('That photo is too big.');
}

export async function one(view, { args: [which, id] }) {
  const [t, { replies }] = await Promise.all([api(`threads/${id}`), api('settings')]); recount();
  const first = t.name.split(' ')[0]; const talk = `https://${state.me.shop}/collections/all?view=talk#${t.link}`;
  const words = watch(h('textarea', { rows: 4, maxLength: 4000, placeholder: `Write to ${first}`, 'aria-label': 'Your answer' })); const shots = []; const small = h('div.shots.mini');
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async () => {
    for (const f of [...file.files].slice(0, 3 - shots.length)) { const data = await shrink(f); shots.push(data); const el = h('button.shot', { type: 'button', title: 'Remove', 'aria-label': 'Remove this photo', onclick: () => { shots.splice(shots.indexOf(data), 1); el.remove(); } }, h('img', { src: data, alt: '' })); small.append(el); }
    file.value = '';
  } });
  const post = (p) => h('li', { class: p.side === 'studio' ? 'mine' : '' }, h('div', p.body && h('p', p.body), p.photos.length > 0 && h('div.shots', p.photos.map((x) => h('button.shot', { type: 'button', onclick: () => lookAt(`/api/admin/threads/photo/${x}`, 'Photo') }, h('img', { src: `/api/admin/threads/photo/${x}`, alt: 'Photo in this message', loading: 'lazy' }))))), h('small', `${p.side === 'studio' ? p.who || 'You' : t.name}, ${moment(p.at)}`));
  const note = watch(h('textarea', { rows: 3, value: t.note, maxLength: 2000 })); const order = watch(h('input', { value: t.order, maxLength: 30 }));
  const edit = (change) => api(`threads/${id}/edit`, change); const other = t.kind === 'complaint' ? 'message' : 'complaint';
  put(view, h('a.back', { href: `#/${which}` }, which === 'complaints' ? 'Complaints' : 'Messages'),
    h('header.top', h('div', h('h1', t.name), h('p', [t.topic, t.order && `about ${t.order}`].filter(Boolean).join(', '), ' ', mark(t.status)))),
    choose('Status', STATUS, t.status, async (s) => { await edit({ status: s }); recount(); await refresh(); }),
    h('div.split', h('div', h('ol.talk', t.posts.map(post)),
      h('form.answer', { onsubmit: (e) => { e.preventDefault(); run(e.target.querySelector('.btn.main'), async () => {
        await api(`threads/${id}/reply`, { body: words.value, photos: shots }); saved();
        await refresh();
        sheet('Your answer is saved', h('p', `${first} can read it on their private page. Tell them by email so they know to look.`), h('div.acts', linkTo('Email them now', mailto(t.email, 'We answered your message', `Hi ${first},\n\nWe answered your message. You can read it and write back here:\n${talk}\n\nMarahuyo`), { kind: 'main' }), copyButton('Copy the page link', talk)));
      }); } }, words, small, h('div.acts', h('button.btn.main', { 'data-press': 'send' }, h('span', 'Send answer')), button('Add photos', { kind: 'quiet' }, () => { if (shots.length >= 3) throw new Error('Three photos is the most for one answer.'); file.click(); }), file,
        replies.length > 0 && h('select', { 'aria-label': 'Use a ready answer', onchange: (e) => { const r = replies[Number(e.target.value)]; if (r) { words.value = r.text.replace(/\{name\}/g, first); words.dispatchEvent(new Event('input', { bubbles: true })); words.focus(); } e.target.value = ''; } }, h('option', { value: '' }, 'Use a ready answer'), replies.map((r, i) => h('option', { value: i }, r.title)))))),
    h('aside', h('section.card', h('h2', 'Buyer'), h('p', h('a', { href: mailto(t.email, `About your message${t.order ? ` (${t.order})` : ''}`, `Hi ${first},\n\n`) }, t.email)), t.phone && h('p', h('a', { href: `tel:${t.phone}` }, t.phone)), h('div.acts', t.customer && linkTo('Their orders', `#/customers/${t.customer}`, { kind: 'quiet' }), t.order && linkTo(`Find ${t.order}`, `#/orders?${new URLSearchParams({ filter: 'all', q: t.order })}`, { kind: 'quiet' }), copyButton('Copy their page link', talk, { kind: 'quiet' }))),
      h('section.card', h('h2', 'Your notes'), field('Order number', order), field('Only you see this', note), h('div.acts', button('Save', { kind: 'main', done: 'Saved' }, async () => { await edit({ note: note.value, order: order.value }); saved(); }))),
      h('div.acts', button(`Move to ${other}s`, { kind: 'quiet' }, async () => { await edit({ kind: other }); recount(); go(`/${other}s/${id}`); }), button('Delete', { kind: 'quiet' }, async () => { if (await ask('Delete this conversation?', 'The messages and photos are gone for good, for you and for the buyer.', 'Delete')) { await api(`threads/${id}/remove`, {}); recount(); go(`/${which}`); } })))));
}

export async function reviews(view, { params }) {
  const status = params.get('status') || 'waiting'; const { reviews: all } = await api(`reviews?status=${status}`);
  const act = (r, what, body, done) => async () => { await api(`reviews/${r.id}/${what}`, body); recount(); await refresh(); return done; };
  put(view, h('header.top', h('div', h('h1', 'Reviews'), h('p', 'Reviews wait here until you say yes. They go on the shop exactly as they were written.'))),
    choose('Which', [['waiting', 'Waiting'], ['shown', 'On the shop'], ['hidden', 'Hidden']], status, (s) => { location.hash = `#/reviews?status=${s}`; }),
    all.length ? h('div.reviews', all.map((r) => h('article.review', h('p.stars', { 'aria-label': `${r.rating} of 5 stars` }, '★'.repeat(r.rating), h('i', '★'.repeat(5 - r.rating))), h('blockquote', r.quote), h('p', h('b', r.name), h('small', [r.keepsake, r.occasion, ago(r.created)].filter(Boolean).join(', '))),
      h('div.acts', status !== 'shown' && button('Show on the shop', { kind: 'main', done: 'It’s on the shop' }, act(r, 'show', {})), status !== 'shown' && button('Show it big', { title: 'Also shows in the big review slider', done: 'It’s on the shop' }, act(r, 'show', { featured: true })), status !== 'hidden' && button(status === 'shown' ? 'Take it off' : 'Hide', { kind: 'quiet' }, act(r, 'hide', {})), h('a.btn.quiet', { href: mailto(r.email, 'Thank you for your review', `Hi ${r.name.split(' ')[0]},\n\n`) }, h('span', 'Email them'))))))
      : nothing({ waiting: 'No reviews are waiting', shown: 'No reviews on the shop yet', hidden: 'Nothing is hidden' }[status], status === 'waiting' ? 'When a buyer writes a review on the shop, it waits here first.' : 'Reviews you choose show up here.'));
}
