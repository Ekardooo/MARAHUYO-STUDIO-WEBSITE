/**
 * Order codes for people who ordered and paid outside the website.
 * One code of 12 letters stands for the exact items ("Paid order" entry, read by the shop's Order Code page) and for the money
 * already paid (a Shopify gift card with the same code). Extra items the buyer adds are paid at checkout like any other order.
 * A free code (a remake or a gift) has no gift card: a one-time discount of exactly these items covers it instead.
 */
import { note } from './db.js';
import { gql } from './shopify.js';
import { Problem, json, pick, text } from './util.js';
import { makeCard } from './vouchers.js';

// Letters only: Shopify puts dashes around numbers in an entry's handle, and then the shop's lookup would miss it.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const num = (id) => String(id || '').split('/').pop();
const cents = (value) => Math.round(Number(String(value ?? '').replace(/[₱,\s]/g, '')) * 100);
const pesos = (value) => (value / 100).toFixed(2);

export async function catalog(env) {
  const all = []; let after = null;
  do {
    const { products } = await gql(env, `query Catalog($after: String) { products(first: 60, after: $after, query: "status:active", sortKey: TITLE) { pageInfo { hasNextPage endCursor } nodes { id handle title
      featuredMedia { preview { image { url(transform: { maxWidth: 160 }) } } } variants(first: 100) { nodes { id title price availableForSale } } } } }`, { after });
    all.push(...products.nodes); after = products.pageInfo.hasNextPage ? products.pageInfo.endCursor : null;
  } while (after && all.length < 600);
  return json({ products: all.map((p) => ({ id: num(p.id), handle: p.handle, title: p.title, image: p.featuredMedia?.preview?.image?.url || '',
    variants: p.variants.nodes.map((v) => ({ id: num(v.id), title: v.title === 'Default Title' ? '' : v.title, price: Number(v.price), ok: v.availableForSale })) })) });
}

const off = {
  gift_card_id: ['CardOff', 'giftCardDeactivate', 'GiftCard'], discount_id: ['DiscountOff', 'discountCodeDeactivate', 'DiscountCodeNode'],
};
/** Turns off every part of a code. Money first, so a half-finished cancel never leaves a card that still pays. */
async function undo(env, row) {
  for (const [field, [name, mutation, kind]] of Object.entries(off)) {
    for (const id of (row[field] || '').split(',').filter(Boolean)) await gql(env, `mutation ${name}($id: ID!) { ${mutation}(id: $id) { userErrors { field message } } }`, { id: `gid://shopify/${kind}/${id}` });
  }
  if (row.entry_id) await gql(env, 'mutation EntryOff($id: ID!) { metaobjectDelete(id: $id) { deletedId userErrors { field message } } }', { id: `gid://shopify/Metaobject/${row.entry_id}` });
}

async function make(env, me, body) {
  const free = body.source === 'free';
  const lines = (Array.isArray(body.items) ? body.items : []).slice(0, 30).map((l) => ({
    id: text(l.variant, 30), q: Number(l.quantity),
    p: Object.fromEntries((Array.isArray(l.details) ? l.details : []).slice(0, 30).map((d) => [text(d.name, 60), text(d.value, 1500)]).filter(([k, v]) => k && v)),
  }));
  if (!lines.length) throw new Problem(400, 'Add at least one item.');
  if (lines.some((l) => !/^\d+$/.test(l.id) || !Number.isInteger(l.q) || l.q < 1 || l.q > 100)) throw new Problem(400, 'Check the items and how many of each.');
  if (!free && !body.paid) throw new Problem(400, 'Tick the box first, after you have seen the full payment.');

  const { nodes } = await gql(env, 'query Prices($ids: [ID!]!) { nodes(ids: $ids) { ... on ProductVariant { id title price availableForSale product { handle title } } } }', { ids: [...new Set(lines.map((l) => `gid://shopify/ProductVariant/${l.id}`))] });
  const found = new Map(nodes.filter(Boolean).map((v) => [num(v.id), v]));
  for (const l of lines) {
    const v = found.get(l.id);
    if (!v) throw new Problem(409, 'One of the items isn’t in the shop anymore. Choose it again.');
    if (!v.availableForSale) throw new Problem(409, `${v.product.title} can’t be ordered right now, so the buyer could not check out.`);
  }
  const shop = lines.reduce((sum, l) => sum + cents(found.get(l.id).price) * l.q, 0);
  const agreed = body.agreed === '' || body.agreed === undefined || body.agreed === null ? shop : cents(body.agreed);
  const shipping = body.shipping ? cents(body.shipping) : 0;
  if (!free && (!Number.isFinite(agreed) || agreed <= 0 || agreed > shop)) throw new Problem(400, 'The agreed price must be above zero and not higher than the shop price.');
  if (!Number.isFinite(shipping) || shipping < 0 || shipping > 1000000) throw new Problem(400, 'The shipping isn’t a number that works.');

  const code = `MH${pick(LETTERS, 10)}`;
  const name = text(body.name, 40); const words = text(body.note, 500);
  const amount = free ? 0 : agreed + shipping;
  const shown = lines.map((l) => ({ title: found.get(l.id).product.title, variant: found.get(l.id).title === 'Default Title' ? '' : found.get(l.id).title, quantity: l.q, details: l.p }));
  await env.DB.prepare('INSERT INTO order_codes (code, name, source, amount, items, note, who, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(code, name, text(body.source, 30) || 'chat', amount, JSON.stringify(shown), words, me.name, Math.floor(Date.now() / 1000)).run();
  const row = {};
  const keep = (part) => { Object.assign(row, part); const k = Object.keys(part); return env.DB.prepare(`UPDATE order_codes SET ${k.map((f) => `${f} = ?`).join(', ')} WHERE code = ?`).bind(...Object.values(part), code).run(); };
  try {
    const less = free ? shop : shop - agreed;
    const discounts = []; const ids = [];
    if (less) {
      const discount = `SET${pick(LETTERS, 9)}`;
      const { made } = await gql(env, 'mutation MakeVoucher($d: DiscountCodeBasicInput!) { made: discountCodeBasicCreate(basicCodeDiscount: $d) { codeDiscountNode { id } userErrors { field message } } }', { d: {
        title: `Order code ${code.slice(-4)}${free ? ', free' : ', agreed price'}`, code: discount, startsAt: new Date().toISOString(), usageLimit: 1, context: { all: 'ALL' }, combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: true },
        customerGets: { items: { all: true }, value: { discountAmount: { amount: pesos(less), appliesOnEachItem: false } } }, minimumRequirement: { subtotal: { greaterThanOrEqualToSubtotal: pesos(shop) } },
      } });
      discounts.push(discount); ids.push(num(made.codeDiscountNode.id));
      await keep({ discount_id: ids.join(','), discount_code: discounts.join(',') });
    }
    if (free && body.freeShipping) {
      const discount = `SHIP${pick(LETTERS, 8)}`;
      const { made } = await gql(env, 'mutation MakeShipping($d: DiscountCodeFreeShippingInput!) { made: discountCodeFreeShippingCreate(freeShippingCodeDiscount: $d) { codeDiscountNode { id } userErrors { field message } } }', { d: {
        title: `Order code ${code.slice(-4)}, free shipping`, code: discount, startsAt: new Date().toISOString(), usageLimit: 1, context: { all: 'ALL' }, combinesWith: { orderDiscounts: true, productDiscounts: true }, destination: { all: true },
      } });
      discounts.push(discount); ids.push(num(made.codeDiscountNode.id));
      await keep({ discount_id: ids.join(','), discount_code: discounts.join(',') });
    }
    if (!free) await keep({ gift_card_id: (await makeCard(env, { code, value: amount / 100, note: `Order code for ${name || 'a buyer'}, paid by ${text(body.source, 30) || 'chat'}` })).id });
    const order = { name, discount: discounts.join(','), ...(free ? { free: true } : {}), items: lines.map((l) => ({ h: found.get(l.id).product.handle, id: Number(l.id), q: l.q, p: l.p })) };
    const { metaobjectCreate: entry } = await gql(env, 'mutation Entry($m: MetaobjectCreateInput!) { metaobjectCreate(metaobject: $m) { metaobject { id } userErrors { field message } } }', { m: {
      type: 'paid_order', handle: code.toLowerCase(), capabilities: { publishable: { status: 'ACTIVE' } }, fields: [{ key: 'code', value: code }, { key: 'order', value: JSON.stringify(order) }],
    } });
    await keep({ entry_id: num(entry.metaobject.id), status: 'on' });
  } catch (error) {
    // Nothing half-made may keep working.
    const clean = await undo(env, row).then(() => true, () => false);
    await keep({ status: clean ? 'failed' : 'check' });
    throw clean ? error : new Problem(502, `The code stopped halfway and could not be cleaned up. Open Shopify and turn off the gift card or discount ending in ${code.slice(-4)}. (${error.message})`);
  }
  await note(env, me.name, `Made order code ending ${code.slice(-4)}${free ? ' (free)' : ` for PHP ${pesos(amount)}`}`);
  return read(env, code);
}

const LIVE = `query CodeState($ids: [ID!]!) { nodes(ids: $ids) { id ... on GiftCard { enabled balance { amount } initialValue { amount } }
  ... on DiscountCodeNode { codeDiscount { ... on DiscountCodeBasic { status asyncUsageCount } } } } }`;
async function withState(env, rows) {
  const ids = rows.filter((r) => r.status === 'on').map((r) => (r.gift_card_id ? `gid://shopify/GiftCard/${r.gift_card_id}` : `gid://shopify/DiscountCodeNode/${(r.discount_id || '').split(',')[0]}`));
  const nodes = ids.length ? (await gql(env, LIVE, { ids: ids.slice(0, 100) })).nodes.filter(Boolean) : [];
  const state = new Map(nodes.map((n) => [num(n.id), n.codeDiscount ? (n.codeDiscount.asyncUsageCount ? 'used' : n.codeDiscount.status === 'ACTIVE' ? 'on' : 'off')
    : Number(n.balance.amount) < Number(n.initialValue.amount) ? 'used' : n.enabled ? 'on' : 'off']));
  return rows.map((r) => ({
    code: r.code, name: r.name, source: r.source, amount: r.amount / 100, items: JSON.parse(r.items), note: r.note, who: r.who, at: r.created,
    status: r.status === 'on' ? state.get(r.gift_card_id || (r.discount_id || '').split(',')[0]) || 'on' : r.status,
  }));
}
async function read(env, code) {
  const row = await env.DB.prepare('SELECT * FROM order_codes WHERE code = ?').bind(code).first();
  if (!row) throw new Problem(404, 'This code isn’t here.');
  return json((await withState(env, [row]))[0]);
}

export async function codes(request, env, me, path) {
  const [code, action] = path.split('/');
  if (request.method === 'GET') {
    if (code) return read(env, code);
    const rows = (await env.DB.prepare('SELECT * FROM order_codes ORDER BY created DESC LIMIT 100').all()).results;
    const { metaobjects } = await gql(env, 'query Entries { metaobjects(type: "paid_order", first: 100, reverse: true) { nodes { id updatedAt code: field(key: "code") { value } order: field(key: "order") { jsonValue } } } }');
    const known = new Set(rows.map((r) => r.code));
    const older = metaobjects.nodes.filter((e) => e.code?.value && !known.has(e.code.value)).map((e) => ({ code: e.code.value, name: e.order?.jsonValue?.name || '', at: Math.floor(new Date(e.updatedAt) / 1000), status: 'older', items: [], source: '', amount: null, note: '' }));
    return json({ codes: await withState(env, rows), older });
  }
  if (!code) return make(env, me, await request.json().catch(() => ({})));
  if (action === 'off') {
    const row = await env.DB.prepare("SELECT * FROM order_codes WHERE code = ? AND status IN ('on', 'check')").bind(code).first();
    if (!row) throw new Problem(409, 'This code is already off.');
    if ((await withState(env, [row]))[0].status === 'used') throw new Problem(409, 'This code was already used, so there is nothing to turn off. Find the order in Orders.');
    await undo(env, row);
    await env.DB.prepare("UPDATE order_codes SET status = 'off' WHERE code = ?").bind(code).run();
    await note(env, me.name, `Turned off order code ending ${code.slice(-4)}`);
    return read(env, code);
  }
  throw new Problem(404, 'Not found');
}
