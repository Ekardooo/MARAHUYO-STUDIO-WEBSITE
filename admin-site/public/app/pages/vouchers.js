/** Vouchers of every kind, gift cards, and their QR tags. */
import { PRINTS, tagPng, tagSvg } from '../lib/tag.js';
import { api, ask, button, choose, copyButton, count, day, field, h, linkTo, nothing, options, pages, peso, put, run, save, tag, tick, today, watch } from '../lib/ui.js';
import { go, refresh, state } from '../main.js';

const voucherTag = (code) => ({ kind: 'voucher', code, link: `https://${state.me.shop}/discount/${encodeURIComponent(code)}` });
const cardTag = (code) => ({ kind: 'card', code, link: `https://${state.me.shop}/collections/all?view=code-card#${code}` });
const STATUS = { ACTIVE: ['On', 'good'], EXPIRED: ['Ended', ''], SCHEDULED: ['Starts later', 'wait'] };
const tabs = (on) => h('div.tabs', [['Vouchers', '#/vouchers'], ['Gift cards', '#/vouchers/cards']].map(([name, href]) => h('a', { href, 'aria-current': name === on ? 'page' : undefined }, name)));

/** The print and picture buttons, the same for vouchers, gift cards and order codes. */
export function tagTools(tags, name) {
  const pdf = (kind) => async () => { save(`${name}-${kind}.pdf`, new Blob([Uint8Array.from(PRINTS[kind](tags), (c) => c.charCodeAt(0))], { type: 'application/pdf' })); };
  return h('div.tools',
    tags.length === 1 && button('Save as picture', { done: 'Picture saved' }, async () => save(`${name}.png`, await tagPng(tags[0]))),
    button(tags.length === 1 ? 'Print the tag' : 'Print the tags', { title: 'A4, ten tags on a page, front and back' }, pdf('tags')),
    button('Print QR stickers', { title: 'A4, 42 stickers on a page' }, pdf('stickers')),
    button('File for a print shop', { title: 'One tag on a page, with bleed and print colors' }, pdf('shop')));
}
export const tagPicture = (t) => h('div.tagpic', { svg: tagSvg(t) });

export async function list(view) {
  const into = h('div');
  put(view, h('header.top', h('h1', 'Vouchers'), h('div.acts', linkTo('Make vouchers', '#/vouchers/new', { kind: 'main' }))), tabs('Vouchers'), into);
  await pages(into, async (after) => { const r = await api(`vouchers${after ? `?after=${encodeURIComponent(after)}` : ''}`); return { rows: r.vouchers, next: r.next }; },
    (v) => h('a.row', v.automatic ? { href: `https://admin.shopify.com/store/${state.me.shop.split('.')[0]}/discounts/${v.id}`, target: '_blank', rel: 'noopener noreferrer' } : { href: `#/vouchers/${v.id}` },
      h('span.grow', h('b', v.title), h('small', v.gives), h('small', [v.automatic ? 'Works by itself, no code. Opens in Shopify' : count(v.count, 'code'), v.ends ? `${v.status === 'EXPIRED' ? 'ended' : 'until'} ${day(v.ends)}` : 'no end date'].join(', '))),
      h('span.end', tag(...(STATUS[v.status] || [v.status])), !v.automatic && h('small', `Used ${count(v.used, 'time')}`))),
    nothing('No vouchers yet', 'Make one voucher, or a whole batch with different codes to print.', linkTo('Make vouchers', '#/vouchers/new', { kind: 'main' })));
}

export async function one(view, { args: [id] }) {
  const v = await api(`vouchers/${id}`); const tags = v.codes.filter((c) => !(v.limit && c.used >= v.limit)).map((c) => voucherTag(c.code));
  const on = v.status === 'ACTIVE'; const each = v.limit ? `Each code works ${count(v.limit, 'time')}.` : 'Codes can be used many times.';
  put(view,
    h('a.back', { href: '#/vouchers' }, 'Vouchers'),
    h('header.top', h('div', h('h1', v.title), h('p', v.gives)), h('div.acts', tag(...(STATUS[v.status] || [v.status])),
      on ? button('Turn off', { kind: 'risky' }, async () => { if (await ask('Turn this voucher off?', `All ${count(v.count, 'code')} in it stop working. You can turn it on again later.`, 'Turn off')) { await api(`vouchers/${id}/off`, {}); await refresh(); } })
        : button('Turn on', { kind: 'main' }, async () => { await api(`vouchers/${id}/on`, {}); await refresh(); }))),
    h('div.split.tagside',
      h('div', h('p', `${each} ${v.once ? 'Each customer can use it once. ' : ''}${v.starts ? `Starts ${day(v.starts)}` : ''}${v.ends ? `, last day ${day(v.ends)}` : ', no last day'}. Used ${count(v.used, 'time')} so far.`),
        tags.length > 0 && tagTools(tags, `vouchers-${id}`), tags.length > 1 && copyButton('Copy all unused codes', () => tags.map((t) => t.code).join('\n')),
        v.moreCodes && h('p.note', 'Only the first 250 codes are shown here.'),
        h('div.rows', v.codes.map((c) => h('div.row', h('span.grow', h('b.code', c.code), h('small', c.used ? `Used ${count(c.used, 'time')}` : 'Not used yet')),
          copyButton('Copy link', voucherTag(c.code).link, { kind: 'quiet' }), button('Picture', { kind: 'quiet' }, async () => save(`${c.code}.png`, await tagPng(voucherTag(c.code)))),
          v.codes.length > 1 && button('Turn off', { kind: 'quiet' }, async () => { if (await ask(`Turn off ${c.code}?`, 'This one code stops working for good. The others stay.', 'Turn off')) { await api(`vouchers/${id}/code-off`, { code: c.id }); await refresh(); } }))))),
      h('aside', v.codes[0] ? tagPicture(voucherTag(v.codes[0].code)) : h('p.soft', 'Shopify is still adding the codes. Open this page again in a minute.'))),
  );
}

/** Lets the person choose products or one exact item from the shop. */
let shop = null;
export const catalog = async () => { shop ||= (await api('catalog')).products; return shop; };
export async function pickProducts(chosen, many = true) {
  const all = await catalog(); const { sheet } = await import('../lib/ui.js');
  return new Promise((done) => {
    const picked = new Set(chosen); const search = h('input', { type: 'search', placeholder: 'Search products', 'aria-label': 'Search products', autofocus: true }); const rows = h('div.rows.pick');
    const draw = () => rows.replaceChildren(...all.filter((p) => p.title.toLowerCase().includes(search.value.trim().toLowerCase())).map((p) => {
      const inside = [p.image ? h('img.thumb', { src: p.image, alt: '', loading: 'lazy' }) : h('i.thumb'), h('span.grow', h('b', p.title), h('small', p.variants.length > 1 ? `${count(p.variants.length, 'choice')}, from ${peso(Math.min(...p.variants.map((v) => v.price)))}` : peso(p.variants[0]?.price)))];
      return many ? h('label.row', h('input', { type: 'checkbox', checked: picked.has(p.id), onchange: (e) => (e.target.checked ? picked.add(p.id) : picked.delete(p.id)) }), inside)
        : h('button.row', { type: 'button', onclick: () => { picked.clear(); picked.add(p.id); close(); } }, inside);
    }));
    search.addEventListener('input', draw); draw();
    const { box, close } = sheet(many ? 'Choose products' : 'Choose an item', search, rows, many && h('div.acts.stick', button('Done', { kind: 'main' }, () => close())));
    box.addEventListener('close', () => done(all.filter((p) => picked.has(p.id))));
  });
}

export async function make(view, { params }) {
  const { prefix } = await api('settings');
  const f = { kind: 'percent', who: params.get('customer') ? 'one' : 'all', codes: 'many', customer: params.get('customer') || '', customerName: params.get('name') || '', products: [], on: 'all', gift: null, least: 'none' };
  const val = (input) => input.value.trim();
  const num = (props) => h('input', { inputMode: 'decimal', autocomplete: 'off', ...props });
  const value = num({ value: '10' }); const valueField = field('How many percent off', value);
  const maxShipping = num({ placeholder: 'No limit' }); const maxField = field('Highest shipping fee it covers', maxShipping, 'Leave blank to cover any shipping fee.');
  const many = num({ value: '10', inputMode: 'numeric' }); const pre = h('input', { value: prefix, maxLength: 12, autocomplete: 'off' }); const own = h('input', { maxLength: 40, autocomplete: 'off', placeholder: 'SALAMAT2027' });
  const uses = num({ value: '1', inputMode: 'numeric' }); const once = tick('Each customer can use it only once', { checked: true });
  const least = num({ placeholder: '1000' }); const pieces = num({ placeholder: '2', inputMode: 'numeric' });
  const starts = h('input', { type: 'date', value: today() }); const ends = h('input', { type: 'date', min: today() });
  const title = h('input', { maxLength: 120, placeholder: 'Made for you if left blank' });
  const withShipping = tick('Also works with free shipping', { checked: true }); const withProduct = tick('Also works with product discounts'); const withOrder = tick('Also works with other order discounts');

  const giftPick = h('div'); const giftBox = h('div.field', h('b.label', 'Free item'), giftPick);
  const drawGift = () => {
    const select = f.gift && h('select', { 'aria-label': 'Which one', onchange: (e) => { f.variant = e.target.value; draw(); } }, options(f.gift.variants.map((v) => [v.id, `${v.title || 'One kind'}, ${peso(v.price)}`]), f.variant));
    giftPick.replaceChildren(...[f.gift && h('p', h('b', f.gift.title)), select, button(f.gift ? 'Choose another item' : 'Choose the item', {}, async () => { const [p] = await pickProducts(f.gift ? [f.gift.id] : [], false); if (p) { f.gift = p; f.variant = p.variants[0].id; drawGift(); draw(); } })].filter(Boolean));
  };
  drawGift();
  const productList = h('p.soft'); const productBox = h('div.field', productList, button('Choose products', {}, async () => { f.products = await pickProducts(f.products.map((p) => p.id)); draw(); }));
  const personList = h('div.rows.pick'); const personSearch = h('input', { type: 'search', placeholder: 'Name, email or phone', 'aria-label': 'Find the customer' });
  const personNow = h('p'); const personBox = h('div.field', personNow, h('div.search', personSearch, button('Find', {}, async () => {
    const r = await api(`customers?${new URLSearchParams({ q: val(personSearch) })}`);
    personList.replaceChildren(...(r.customers.length ? r.customers.slice(0, 8).map((c) => h('button.row', { type: 'button', onclick: () => { f.customer = c.id; f.customerName = c.name; personList.replaceChildren(); draw(); } }, h('span.grow', h('b', c.name), h('small', c.email || c.phone)))) : [h('p.soft', 'No customer matches. They need one order or an account in the shop first.')]));
  })), personList);
  const boxes = { value: valueField, max: maxField, gift: giftBox, products: productBox, person: personBox, least: field('Lowest order total', least), pieces: field('Fewest pieces', pieces), many: h('div.two', field('How many codes', many, 'From 1 to 250.'), field('Starts with', pre)), own: field('Your own code', own, 'Letters, numbers and dashes. At least 4.') };

  const preview = h('div'); const says = h('p.says', { role: 'status' });
  function gives() {
    if (f.kind === 'shipping') return `Free shipping${val(maxShipping) ? ` up to ${peso(Number(val(maxShipping)) || 0)}` : ''}`;
    if (f.kind === 'gift') return f.gift ? `Free ${f.gift.title}` : 'A free item';
    const what = f.on === 'some' && f.products.length ? ` ${f.products.map((p) => p.title).join(', ')}` : ' the whole order';
    return f.kind === 'percent' ? `${val(value) || 0}% off${what}` : `${peso(Number(val(value).replace(/,/g, '')) || 0)} off${what}`;
  }
  function draw() {
    const show = { value: ['percent', 'amount'].includes(f.kind), max: f.kind === 'shipping', gift: f.kind === 'gift', products: ['percent', 'amount'].includes(f.kind) && f.on === 'some', person: f.who === 'one', least: f.least === 'money', pieces: f.least === 'pieces', many: f.codes === 'many', own: f.codes === 'own' };
    Object.entries(boxes).forEach(([k, el]) => { el.hidden = !show[k]; });
    onBox.hidden = !show.value; withShipping.hidden = f.kind === 'shipping';
    valueField.querySelector('label').textContent = f.kind === 'percent' ? 'How many percent off' : 'How many pesos off';
    productList.textContent = f.products.length ? f.products.map((p) => p.title).join(', ') : 'No product chosen yet.';
    personNow.replaceChildren(f.customer ? h('span', 'Only for ', h('b', f.customerName || 'the customer you chose')) : 'Find the customer it is for.');
    const n = f.codes === 'own' ? 1 : Number(val(many)) || 1;
    says.replaceChildren(h('b', `${gives()}.`), ` ${f.least === 'money' && val(least) ? `Orders from ${peso(Number(val(least).replace(/,/g, '')) || 0)}. ` : f.least === 'pieces' && val(pieces) ? `Orders with ${val(pieces)} pieces or more. ` : ''}${{ all: 'Anyone can use it.', new: 'Only for a first order.', one: `Only for ${f.customerName || 'one customer'}.` }[f.who]} ${n > 1 ? `${n} different codes, each` : 'One code that'} works ${val(uses) ? count(Number(val(uses)) || 1, 'time') : 'any number of times'}. ${val(ends) ? `Last day ${day(`${val(ends)}T12:00:00+08:00`)}.` : 'No last day.'}`);
    const sample = f.codes === 'own' ? val(own).toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9_-]/g, '') || 'SALAMAT2027' : `${val(pre) ? `${val(pre).toUpperCase().replace(/[^A-Z0-9_-]/g, '')}-` : ''}XXXX-XXXX`;
    preview.replaceChildren(tagPicture(voucherTag(sample)));
  }
  const onBox = h('div', choose('What it works on', [['all', 'The whole order'], ['some', 'Only some products']], 'all', (v) => { f.on = v; draw(); }));
  const form = watch(h('form.make', { novalidate: true, oninput: () => draw() },
    h('fieldset', h('legend', 'What does it give?'), choose('What it gives', [['percent', 'Percent off'], ['amount', 'Pesos off'], ['shipping', 'Free shipping'], ['gift', 'Free item']], 'percent', (v) => { f.kind = v; value.value = v === 'percent' ? '10' : '100'; draw(); }), boxes.value, onBox, boxes.products, boxes.max, boxes.gift),
    h('fieldset', h('legend', 'Who can use it?'), choose('Who', [['all', 'Anyone'], ['new', 'First order only'], ['one', 'One customer']], f.who, (v) => { f.who = v; draw(); }), boxes.person, choose('Lowest order', [['none', 'Any order'], ['money', 'From an amount'], ['pieces', 'From a number of pieces']], 'none', (v) => { f.least = v; draw(); }), boxes.least, boxes.pieces),
    h('fieldset', h('legend', 'Which codes?'), choose('Codes', [['many', 'Different codes made for me'], ['own', 'One code I type']], 'many', (v) => { f.codes = v; if (v === 'own') uses.value = ''; else uses.value ||= '1'; draw(); }), boxes.many, boxes.own, field('How many times each code works', uses, 'Leave blank for no limit.'), once),
    h('fieldset', h('legend', 'When?'), h('div.two', field('First day', starts), field('Last day', ends, 'Leave blank for no last day.'))),
    h('fieldset', h('legend', 'Together with other discounts?'), withShipping, withProduct, withOrder),
    field('Name, only you see it', title),
    h('div.acts.stick', h('button.btn.main', { 'data-press': 'order' }, h('span', 'Make the vouchers')), linkTo('Cancel', '#/vouchers', { kind: 'quiet' }))));
  form.addEventListener('submit', (event) => {
    event.preventDefault(); const on = (t) => t.querySelector('input').checked;
    run(form.querySelector('.btn.main'), async () => {
      if (f.on === 'some' && ['percent', 'amount'].includes(f.kind) && !f.products.length) throw new Error('Choose the products first, or pick “The whole order”.');
      if (f.codes === 'own' && !val(own)) throw new Error('Type your own code first.');
      const made = await api('vouchers', {
        kind: f.kind, value: val(value), title: val(title), ...(f.codes === 'own' ? { own: val(own) } : { count: Number(val(many)), prefix: val(pre) }), least: f.least === 'money' ? val(least) : '', leastPieces: f.least === 'pieces' ? val(pieces) : '',
        starts: val(starts), ends: val(ends), uses: val(uses), once: on(once), who: f.who, customer: f.customer, products: f.on === 'some' ? f.products.map((p) => p.id) : [], variant: f.variant, maxShipping: val(maxShipping), withShipping: on(withShipping), withProduct: on(withProduct), withOrder: on(withOrder),
      });
      if (made.failed) throw new Error(`${count(made.failed, 'code')} could not be added. The rest are ready in Vouchers.`);
      go(`/vouchers/${made.id}`);
    }, 'Vouchers are ready');
  });
  put(view, h('a.back', { href: '#/vouchers' }, 'Vouchers'), h('header.top', h('h1', 'Make vouchers')), h('div.split.tagside', form, h('aside', preview, says)));
  draw();
}

export async function cards(view) {
  const into = h('div'); const result = h('div'); const num = (value) => h('input', { value, inputMode: 'numeric', autocomplete: 'off' });
  const value = num('500'); const many = num('1'); const ends = h('input', { type: 'date', min: today(1) }); const note = h('input', { maxLength: 500 });
  const form = h('form.make', h('div.two', field('Pesos on each card', value), field('How many cards', many, 'From 1 to 20.')), h('div.two', field('Last day', ends, 'Leave blank for no last day.'), field('Note, only you see it', note)), h('div.acts', h('button.btn.main', { 'data-press': 'order' }, h('span', 'Make gift cards'))));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(form.querySelector('.btn.main'), async () => {
      const r = await api('cards', { value: value.value, count: Number(many.value), ends: ends.value, note: note.value });
      const tags = r.made.map((m) => cardTag(m.code));
      result.replaceChildren(h('section.card.made', h('h2', `${count(r.made.length, 'gift card')} of ${peso(r.value)}`), h('p', h('b', 'Save these codes now.'), ' Shopify shows a full gift card code only once, so they can’t be opened here again.'), h('ul.codes', r.made.map((m) => h('li', h('b.code', m.code)))),
        copyButton(r.made.length > 1 ? 'Copy the codes' : 'Copy the code', r.made.map((m) => m.code).join('\n'), { kind: 'main' }), tagTools(tags, 'gift-cards'), r.short > 0 && h('p.note', `${count(r.short, 'card')} could not be made. Try those again.`)));
      load();
    }, 'Gift cards are ready');
  });
  put(view, h('header.top', h('div', h('h1', 'Gift cards'), h('p', 'A gift card holds money that the buyer can spend in parts. A voucher only takes something off.'))), tabs('Gift cards'), form, result, h('h2', 'Cards you made'), into);
  const load = () => pages(into, async (after) => { const r = await api(`cards${after ? `?after=${encodeURIComponent(after)}` : ''}`); return { rows: r.cards, next: r.next }; },
    (c) => h('div.row', h('span.grow', h('b.code', `ends in ${c.last}`), h('small', [`Made ${day(c.made)}`, c.ends && `last day ${day(c.ends)}`, c.who, c.note].filter(Boolean).join(', '))), h('span.end', h('b', `${peso(c.left)} left`), h('small', `of ${peso(c.value)}`)),
      c.on ? button('Turn off', { kind: 'quiet' }, async () => { if (await ask('Turn this gift card off?', `The ${peso(c.left)} on it can’t be spent anymore. Shopify can’t turn it on again.`, 'Turn off')) { await api(`cards/${c.id}/off`, {}); await refresh(); } }) : tag('Off')),
    nothing('No gift cards yet', 'Cards you make above are listed here with what is left on them.'));
  await load();
}
