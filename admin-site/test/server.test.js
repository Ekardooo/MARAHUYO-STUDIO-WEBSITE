/** Checks the real server against a pretend Shopify: logins, limits, orders, vouchers, order codes, messages and reviews. */
import assert from 'node:assert/strict';
import { webcrypto as crypto } from 'node:crypto';
import { after, before, test } from 'node:test';
import { signProxy } from './fake-shopify.js';
import { start } from './run.js';

let app; const base = 'http://127.0.0.1:8791';
before(async () => { app = await start(8791); });
after(() => app.stop());

/** A browser without the browser: keeps cookies and sends what the admin page sends. */
function visitor() {
  const jar = new Map();
  const call = async (path, body, headers = {}) => {
    const r = await fetch(base + path, { redirect: 'manual', method: body === undefined ? 'GET' : 'POST', headers: { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(body === undefined ? {} : { 'Content-Type': 'application/json', 'X-MH': '1', Origin: base }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    r.headers.getSetCookie().forEach((c) => { const [k, v] = c.split(';')[0].split(/=(.*)/s); if (/Max-Age=0/.test(c)) jar.delete(k); else jar.set(k, v); });
    const type = r.headers.get('Content-Type') || ''; return { status: r.status, headers: r.headers, body: type.includes('json') ? await r.json() : await r.text() };
  };
  const api = async (path, body) => { const r = await call(`/api/admin/${path}`, body); assert.equal(r.status, 200, `${path}: ${JSON.stringify(r.body)}`); return r.body; };
  const shopify = async (as) => {
    app.shop.as = as; const first = await call('/auth/shopify'); assert.equal(first.status, 302);
    const back = (await fetch(first.headers.get('Location'), { redirect: 'manual' })).headers.get('Location');
    return call(back.slice(base.length));
  };
  return { call, api, shopify, jar };
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
async function totp(secret, shift = 0) {
  let bits = ''; for (const c of secret) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(bits.match(/.{8}/g), (b) => parseInt(b, 2)), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const counter = new Uint8Array(8); new DataView(counter.buffer).setBigUint64(0, BigInt(Math.floor(Date.now() / 30000) + shift));
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, counter)); const at = mac[19] & 15;
  return String((((mac[at] & 127) << 24) | (mac[at + 1] << 16) | (mac[at + 2] << 8) | mac[at + 3]) % 1e6).padStart(6, '0');
}
const passKey = async (password, { salt, rounds }) => Buffer.from(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: rounds }, await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']), 256)).toString('hex');
const login = async (who, email, password, code, remember = true) => {
  const key = await passKey(password, (await who.call('/auth/start', { email })).body); const one = await who.call('/auth/password', { email, key, remember });
  return one.status === 200 ? who.call('/auth/code', { code }) : one;
};

const owner = visitor(); let secret; let backup;

test('a stranger sees only the login page', async () => {
  const v = visitor(); const page = await v.call('/');
  assert.match(page.body, /<title>Log in<\/title>/); assert.doesNotMatch(page.body, /admin|staff|employee/i);
  for (const path of ['orders', 'home', 'me', 'security', 'threads/photo/x', 'nothing']) assert.equal((await v.call(`/api/admin/${path}`)).status, 401);
  for (const path of ['/app/', '/app/main.js', '/app/app.css', '/app/pages/orders.js']) assert.equal((await v.call(path)).headers.get('Location'), '/');
  for (const path of ['/in/..%2fapp/main.js', '/gunita/..%2Fapp%2fmain.js', '/in/%5c..%5capp/main.js']) assert.equal((await v.call(path)).status, 404, path);
  assert.equal((await v.call('/api/admin/vouchers', { kind: 'percent' })).status, 401);
  assert.match(page.headers.get('Content-Security-Policy'), /script-src 'self'/);
});

test('only Shopify staff get in, and the owner says yes to the rest', async () => {
  assert.equal((await owner.shopify('owner')).headers.get('Location'), '/');
  assert.deepEqual(await owner.api('me'), { name: 'Test Owner', email: 'owner@example.com', owner: true, hasPassword: false, shop: 'marahuyostudioph.myshopify.com', handle: 'h31sd0-jj' });
  assert.match((await owner.call('/')).body, /\/app\/main\.js/);
  assert.equal((await visitor().shopify('stranger')).headers.get('Location'), '/?why=staff');
  const helper = visitor(); assert.equal((await helper.shopify('helper')).headers.get('Location'), '/?why=wait'); assert.equal((await helper.call('/api/admin/me')).status, 401);
  await owner.api('security/team', { id: '2', allow: true });
  assert.equal((await helper.shopify('helper')).headers.get('Location'), '/'); assert.equal((await helper.api('me')).owner, false);
  assert.equal((await helper.call('/api/admin/security/team', { id: '2', allow: true })).status, 403); assert.deepEqual((await helper.api('security')).log, []);
  await owner.api('security/team', { id: '2', allow: false }); assert.equal((await helper.call('/api/admin/me')).status, 401);
});

test('a forged or repeated Shopify answer is refused', async () => {
  const v = visitor(); const first = await v.call('/auth/shopify'); app.shop.as = 'owner';
  const back = new URL((await fetch(first.headers.get('Location'), { redirect: 'manual' })).headers.get('Location'));
  assert.equal((await visitor().call(back.pathname + back.search)).headers.get('Location'), '/?why=no', 'another browser can’t use the answer');
  const forged = new URL(back); forged.searchParams.set('code', 'helper'); assert.equal((await v.call(forged.pathname + forged.search)).headers.get('Location'), '/?why=no');
  assert.equal((await v.call(back.pathname + back.search)).headers.get('Location'), '/?why=no', 'an answer works once');
});

test('password with a code, each code once, backup codes once', async () => {
  const setup = await owner.api('security/password/start', {}); secret = setup.secret;
  assert.equal((await owner.call('/api/admin/security/password', { key: await passKey('tatlong bibe sa ilog', setup), code: '000000' })).status, 400);
  const used = await totp(secret, -1);
  backup = (await owner.api('security/password', { key: await passKey('tatlong bibe sa ilog', setup), code: used })).backup; assert.equal(backup.length, 8);
  const v = visitor();
  assert.equal((await login(v, 'owner@example.com', 'mali', '')).status, 401); assert.equal((await login(v, 'nobody@example.com', 'mali', '')).status, 401);
  assert.equal((await login(v, 'owner@example.com', 'tatlong bibe sa ilog', used)).status, 401, 'a used code is refused');
  const now = await totp(secret); assert.equal((await v.call('/auth/code', { code: now })).status, 200); assert.equal((await v.api('me')).hasPassword, true);
  assert.equal((await login(visitor(), 'owner@example.com', 'tatlong bibe sa ilog', now)).status, 401);
  assert.equal((await login(visitor(), 'owner@example.com', 'tatlong bibe sa ilog', backup[0])).status, 200); assert.equal((await login(visitor(), 'owner@example.com', 'tatlong bibe sa ilog', backup[0])).status, 401);
  assert.equal((await owner.api('security')).backupLeft, 7);
  await v.call('/auth/out', {}); assert.equal((await v.call('/api/admin/me')).status, 401);
});

test('guessing gets stopped', async () => {
  const v = visitor(); let last; const wrong = 'a'.repeat(64);
  for (let i = 0; i < 8; i++) last = await v.call('/auth/password', { email: 'guess@example.com', key: wrong });
  assert.equal(last.status, 429);
});

test('changes need the admin’s own page', async () => {
  assert.equal((await owner.call('/api/admin/settings', {}, { 'X-MH': '' })).status, 403);
  assert.equal((await owner.call('/api/admin/settings', {}, { Origin: 'https://evil.example' })).status, 403);
});

test('orders show every choice, photo and price', async () => {
  const { orders } = await owner.api('orders?filter=open'); assert.deepEqual(orders.map((o) => o.name), ['#1006', '#1005', '#1004', '#1003']);
  const o = await owner.api('orders/1006'); const lamp = o.items[0];
  assert.deepEqual(lamp.details[0], { name: 'Name / Title', value: 'Lola Rosing at 80' }); assert.equal(lamp.photos.length, 1); assert.ok(!JSON.stringify(lamp).includes('_draft'));
  const g = await owner.api('orders/1005'); assert.equal(g.items[0].photos.length, 2); assert.equal(g.items[0].videos.length, 1);
  assert.equal((await owner.api('orders?filter=all&q=1002')).orders.length, 1);
  assert.equal((await owner.api('orders/1006/stage', { stage: 'making' })).stage, 'making'); assert.equal((await owner.call('/api/admin/orders/1006/stage', { stage: 'moon' })).status, 400);
  assert.equal((await owner.api('orders/1006/edit', { note: 'Bagong note' })).note, 'Bagong note');
  assert.equal((await owner.api('orders/1006/edit', { address: { firstName: 'Lia', address1: '1 New Street', city: 'Lipa', provinceCode: 'PH-BTG' } })).address.city, 'Lipa');
  assert.equal((await owner.api('orders/1004/paid', {})).money.owed, 0);
  const sent = await owner.api('orders/1003/send', { company: 'LBC', number: '123', url: 'https://example.com/123', notify: true }); assert.equal(sent.parcels[0].tracking[0].number, '123'); assert.equal(sent.canSend, false);
  assert.equal((await owner.call('/api/admin/orders/1003/send', {})).status, 409); assert.equal((await owner.call('/api/admin/orders/1005/send', { number: '1', url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await owner.api(`orders/1003/tracking`, { parcel: sent.parcels[0].id, company: 'LBC', number: '456' })).parcels[0].tracking[0].number, '456');
  assert.equal((await owner.api('photos')).groups.length, 2); assert.equal((await owner.api('customers/101')).list.length, 2); assert.equal((await owner.api('home')).month.orders, 5);
});

test('vouchers of every kind', async () => {
  const many = await owner.api('vouchers', { kind: 'amount', value: '100', count: 30, prefix: 'MV', uses: '1', least: '1,000', ends: '2027-12-31' }); assert.equal(many.codes.length, 30); assert.match(many.codes[0].code, /^MV-[A-Z2-9]{4}-[A-Z2-9]{4}$/); assert.equal(many.limit, 1);
  const d = app.shop.discounts[0]; assert.equal(d.endsAt, '2027-12-31T15:59:59.000Z'); assert.equal(d.minimumRequirement.subtotal.greaterThanOrEqualToSubtotal, '1000');
  assert.equal((await owner.api('vouchers', { kind: 'shipping', own: 'free ship', who: 'new' })).codes[0].code, 'FREESHIP'); assert.deepEqual(app.shop.discounts[0].context, { customerSegments: { add: ['gid://shopify/Segment/1'] } });
  assert.equal((await owner.call('/api/admin/vouchers', { kind: 'shipping', own: 'FREESHIP' })).status, 422);
  const cat = (await owner.api('catalog')).products; const gift = await owner.api('vouchers', { kind: 'gift', variant: cat[5].variants[0].id }); assert.match(gift.title, /^Free Sampaguita/);
  await owner.api('vouchers', { kind: 'percent', value: '15', products: [cat[0].id], who: 'one', customer: '101' }); assert.equal(app.shop.discounts[0].customerGets.value.percentage, 0.15);
  for (const bad of [{ kind: 'percent', value: '101' }, { kind: 'percent', value: 'x' }, { kind: 'amount', value: '0' }, { kind: 'gift' }, { kind: 'moon' }, { kind: 'percent', value: 5, count: 251 }, { kind: 'percent', value: 5, own: 'AB' }, { kind: 'percent', value: 5, ends: '2020-01-01' }, { kind: 'percent', value: 5, who: 'one' }]) assert.equal((await owner.call('/api/admin/vouchers', bad)).status, 400, JSON.stringify(bad));
  assert.equal((await owner.api(`vouchers/${many.id}/off`, {})).status, 'EXPIRED'); assert.equal((await owner.api(`vouchers/${many.id}/on`, {})).status, 'ACTIVE');
  assert.equal((await owner.api(`vouchers/${many.id}/code-off`, { code: many.codes[3].id })).count, 29);
  const cards = await owner.api('cards', { value: '500', count: 2 }); assert.equal(cards.made.length, 2); assert.equal((await owner.api('cards')).cards[0].left, 500);
});

test('order codes: paid, agreed price, free, and nothing left behind when one step fails', async () => {
  const cat = (await owner.api('catalog')).products; const lamp = cat[0]; const v = lamp.variants[0]; const items = [{ variant: v.id, quantity: 1, details: [{ name: 'Name / Title', value: 'Para kay Nanay' }, { name: 'Notes', value: '' }] }];
  const code = await owner.api('codes', { name: 'Lia', source: 'Facebook', items, paid: true, agreed: String(v.price - 100), shipping: '150' });
  assert.match(code.code, /^MH[A-Z]{10}$/); assert.equal(code.amount, v.price + 50); assert.equal(code.status, 'on');
  const card = app.shop.cards.find((c) => c.code === code.code); assert.equal(Number(card.value), v.price + 50);
  const entry = app.shop.entries.at(-1); assert.equal(entry.handle, code.code.toLowerCase()); const order = JSON.parse(entry.fields.order);
  assert.deepEqual(order.items, [{ h: lamp.handle, id: Number(v.id), q: 1, p: { 'Name / Title': 'Para kay Nanay' } }]); assert.equal(order.discount, app.shop.discounts[0].codes[0].code); assert.equal(app.shop.discounts[0].customerGets.value.discountAmount.amount, '100.00');
  assert.equal((await owner.call('/api/admin/codes', { source: 'Facebook', items })).status, 400, 'needs the payment tick'); assert.equal((await owner.call('/api/admin/codes', { source: 'Facebook', items, paid: true, agreed: String(v.price + 1) })).status, 400);

  const free = await owner.api('codes', { source: 'free', items, freeShipping: true }); const fo = JSON.parse(app.shop.entries.at(-1).fields.order); assert.equal(fo.free, true); assert.equal(fo.discount.split(',').length, 2); assert.equal(free.amount, 0);

  app.shop.fail = 'Entry'; const cardsBefore = app.shop.cards.filter((c) => c.on).length; const failed = await owner.call('/api/admin/codes', { source: 'Facebook', items, paid: true, agreed: String(v.price - 5) }); app.shop.fail = '';
  assert.equal(failed.status, 502); assert.equal(app.shop.cards.filter((c) => c.on).length, cardsBefore); assert.equal(app.shop.discounts[0].status, 'EXPIRED');

  card.left = '0'; const all = await owner.api('codes'); assert.equal(all.codes.find((c) => c.code === code.code).status, 'used'); assert.equal(all.older[0].code, 'MHERGRTAKWVC');
  assert.equal((await owner.call(`/api/admin/codes/${code.code}/off`, {})).status, 409); assert.equal((await owner.api(`codes/${free.code}/off`, {})).status, 'off');
});

const PIXEL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
const shop = (path, body, params) => visitor().call(`/shop/${path}?${signProxy(params)}`, body);

test('messages from the shop arrive, get answered, and stay private', async () => {
  assert.equal((await visitor().call('/shop/message', { name: 'x' })).status, 401, 'only through the shop');
  const sent = await shop('message', { kind: 'complaint', name: 'Lia Santos', email: 'Lia@Example.com', body: 'May basag po ang salamin.', order: '#1006', photos: [PIXEL] }, { logged_in_customer_id: '101' }); assert.equal(sent.status, 200); const { link } = sent.body;
  const [t] = (await owner.api('threads?kind=complaint')).threads; assert.equal(t.name, 'Lia Santos'); assert.equal(t.unread, 1); assert.equal((await owner.api('home/counts')).complaints, 1);
  const full = await owner.api(`threads/${t.id}`); assert.equal(full.posts[0].photos.length, 1); const photo = await owner.call(`/api/admin/threads/photo/${full.posts[0].photos[0]}`); assert.equal(photo.headers.get('Content-Type'), 'image/jpeg');
  await owner.api(`threads/${t.id}/reply`, { body: 'Pasensya na po, gagawan namin ng bago.' });
  const theirs = (await shop('thread', { link })).body; assert.equal(theirs.posts.length, 2); assert.equal(theirs.posts[1].who, 'Marahuyo'); assert.equal(theirs.status, 'working'); assert.ok(!('email' in theirs));
  assert.equal((await shop('photo', undefined, { link, id: full.posts[0].photos[0] })).status, 200); assert.equal((await shop('photo', undefined, { link: 'x'.repeat(32), id: full.posts[0].photos[0] })).status, 404);
  await owner.api(`threads/${t.id}/edit`, { status: 'solved' }); await shop('thread', { link, body: 'Salamat!' }); assert.equal((await owner.api(`threads/${t.id}`)).status, 'working');
  assert.equal((await shop('mine', {}, { logged_in_customer_id: '101' })).body.threads.length, 1); assert.equal((await shop('mine', {})).body.threads.length, 0); assert.equal((await owner.api('customers/101')).talks.length, 1);
  assert.equal((await shop('message', { name: 'A', email: 'bad', body: 'x' })).status, 400); assert.equal((await shop('message', { name: 'A', email: 'a@b.co', body: 'x', photos: ['data:image/svg+xml;base64,AAAA'] })).status, 400);
  await shop('message', { name: 'Bot', email: 'a@b.co', body: 'x', website: 'spam' }); assert.equal((await owner.api('threads')).threads.length, 0, 'robots are dropped');
  await owner.api(`threads/${t.id}/remove`, {}); assert.equal((await shop('thread', { link })).status, 404);
});

test('reviews wait for a yes', async () => {
  await shop('review', { name: 'Miguel', email: 'm@example.com', rating: 5, keepsake: 'Gunita', body: 'Ang ganda!' }); const [r] = (await owner.api('reviews')).reviews; assert.equal(r.quote, 'Ang ganda!'); assert.equal(app.shop.reviewEntries.length, 0);
  await owner.api(`reviews/${r.id}/show`, { featured: true }); assert.equal(app.shop.reviewEntries[0].fields.featured, 'true'); assert.equal((await owner.call(`/api/admin/reviews/${r.id}/show`, {})).status, 409);
  await owner.api(`reviews/${r.id}/hide`, {}); assert.equal(app.shop.reviewEntries.length, 0); assert.equal((await owner.api('reviews?status=hidden')).reviews.length, 1);
});

test('settings keep what the owner types, and refuse bad links', async () => {
  const s = await owner.api('settings', { couriers: [{ name: 'LBC', url: 'https://example.com/{number}' }, { name: '' }], replies: [], links: [], prefix: 'mv-26' }); assert.deepEqual(s.couriers, [{ name: 'LBC', url: 'https://example.com/{number}' }]); assert.equal(s.prefix, 'MV26');
  assert.equal((await owner.call('/api/admin/settings', { links: [{ name: 'x', url: 'javascript:alert(1)' }] })).status, 400);
});
