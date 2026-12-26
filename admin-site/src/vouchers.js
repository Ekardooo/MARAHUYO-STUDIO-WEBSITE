/** Vouchers (Shopify discount codes) and gift cards. */
import { note } from './db.js';
import { gql } from './shopify.js';
import { Problem, json, pick, text } from './util.js';

const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no O, I, L, 0 or 1, which look alike
const num = (id) => String(id || '').split('/').pop();
const BASICS = 'title status startsAt endsAt createdAt';
const CODED = `${BASICS} usageLimit asyncUsageCount appliesOncePerCustomer codesCount { count } codes(first: $codes) { nodes { id code asyncUsageCount } pageInfo { hasNextPage } }`;
const DISCOUNT = `id discount { __typename ... on DiscountCodeBasic { summary ${CODED} } ... on DiscountCodeFreeShipping { summary ${CODED} } ... on DiscountCodeBxgy { summary ${CODED} } ... on DiscountCodeApp { ${CODED} }
  ... on DiscountAutomaticBasic { summary ${BASICS} } ... on DiscountAutomaticFreeShipping { summary ${BASICS} } ... on DiscountAutomaticBxgy { summary ${BASICS} } ... on DiscountAutomaticApp { ${BASICS} } }`;

function voucher({ id, discount: d }) {
  const automatic = d.__typename.startsWith('DiscountAutomatic');
  return {
    id: num(id), title: d.title, gives: d.summary || '', status: d.status, starts: d.startsAt, ends: d.endsAt, made: d.createdAt, automatic, kind: /FreeShipping/.test(d.__typename) ? 'shipping' : /Bxgy/.test(d.__typename) ? 'gift' : 'money',
    limit: d.usageLimit ?? null, used: d.asyncUsageCount || 0, once: Boolean(d.appliesOncePerCustomer), count: d.codesCount?.count || 0,
    codes: (d.codes?.nodes || []).map((c) => ({ id: num(c.id), code: c.code, used: c.asyncUsageCount })), moreCodes: Boolean(d.codes?.pageInfo.hasNextPage),
  };
}
const one = async (env, id) => {
  const { discountNode } = await gql(env, `query Voucher($id: ID!, $codes: Int!) { discountNode(id: $id) { ${DISCOUNT} } }`, { id, codes: 250 });
  if (!discountNode) throw new Problem(404, 'This voucher isn’t in Shopify.');
  return voucher(discountNode);
};
const nodeId = (id) => { if (!/^\d+$/.test(id || '')) throw new Problem(400, 'That link is not right.'); return `gid://shopify/DiscountCodeNode/${id}`; };

const amount = (value, name) => {
  const n = Number(String(value ?? '').replace(/[₱,\s]/g, ''));
  if (!Number.isFinite(n) || n < 0 || n > 1000000) throw new Problem(400, `${name} isn’t a number that works.`);
  return Math.round(n * 100) / 100;
};
const whole = (value, name, min, max) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new Problem(400, `${name} must be a whole number from ${min} to ${max}.`);
  return n;
};
/** Dates are typed as Manila dates: a voucher starts at midnight and ends at the last second of its last day. */
const date = (value, end) => {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Problem(400, 'Please choose the date again.');
  return new Date(`${value}T${end ? '23:59:59' : '00:00:00'}+08:00`);
};
export const cleanCode = (value) => text(value, 40).toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9_-]/g, '');

function codesFor(body) {
  if (body.own) {
    const code = cleanCode(body.own);
    if (code.length < 4) throw new Problem(400, 'Your own code needs at least 4 letters or numbers.');
    return [code];
  }
  const count = whole(body.count ?? 1, 'How many', 1, 250);
  const prefix = cleanCode(body.prefix).replace(/-+$/, '').slice(0, 12);
  const out = new Set();
  while (out.size < count) { const s = pick(CHARS, 8); out.add(`${prefix ? `${prefix}-` : ''}${s.slice(0, 4)}-${s.slice(4)}`); }
  return [...out];
}

async function create(env, me, body) {
  const kinds = { percent: 'percent off', amount: 'pesos off', shipping: 'free shipping', gift: 'free item' };
  if (!kinds[body.kind]) throw new Problem(400, 'Choose what the voucher gives.');
  const codes = codesFor(body);
  const starts = date(body.starts) || new Date(); const ends = date(body.ends, true);
  if (ends && ends < new Date()) throw new Problem(400, 'The last day is already over. Choose a later date.');
  if (ends && ends < starts) throw new Problem(400, 'The last day comes before the first day.');

  const d = {
    code: codes[0], startsAt: starts.toISOString(), endsAt: ends?.toISOString() ?? null, appliesOncePerCustomer: Boolean(body.once),
    usageLimit: body.uses === '' || body.uses === null || body.uses === undefined ? null : whole(body.uses, 'Uses per code', 1, 100000),
    combinesWith: { orderDiscounts: Boolean(body.withOrder), productDiscounts: Boolean(body.withProduct), ...(body.kind === 'shipping' ? {} : { shippingDiscounts: Boolean(body.withShipping) }) },
    context: { all: 'ALL' },
  };
  const least = body.least ? amount(body.least, 'The minimum') : 0;
  if (least) d.minimumRequirement = { subtotal: { greaterThanOrEqualToSubtotal: String(least) } };
  else if (body.leastPieces) d.minimumRequirement = { quantity: { greaterThanOrEqualToQuantity: String(whole(body.leastPieces, 'The minimum pieces', 1, 1000)) } };
  if (body.who === 'new') {
    const { segments } = await gql(env, 'query New { segments(first: 50) { nodes { id name query } } }');
    const segment = segments.nodes.find((s) => /^number_of_orders\s*=\s*0$/.test(s.query)) || segments.nodes.find((s) => s.name === "Customers who haven't purchased");
    if (!segment) throw new Problem(409, 'Shopify has no group for new customers. Make one in Shopify under Customers, Segments.');
    d.context = { customerSegments: { add: [segment.id] } };
  } else if (body.who === 'one') {
    if (!/^\d+$/.test(body.customer || '')) throw new Problem(400, 'Choose the customer this voucher is for.');
    d.context = { customers: { add: [`gid://shopify/Customer/${body.customer}`] } };
  }

  const products = (Array.isArray(body.products) ? body.products : []).filter((id) => /^\d+$/.test(id)).slice(0, 100).map((id) => `gid://shopify/Product/${id}`);
  const items = products.length ? { products: { productsToAdd: products } } : { all: true };
  let gives = 'Free shipping';
  if (body.kind === 'percent') {
    const value = amount(body.value, 'The percent');
    if (!value || value > 100) throw new Problem(400, 'The percent must be from 1 to 100.');
    d.customerGets = { items, value: { percentage: Math.round(value * 100) / 10000 } }; gives = `${value}% off`;
  } else if (body.kind === 'amount') {
    const value = amount(body.value, 'The amount');
    if (!value) throw new Problem(400, 'Type how many pesos off.');
    d.customerGets = { items, value: { discountAmount: { amount: String(value), appliesOnEachItem: false } } }; gives = `PHP ${value} off`;
  } else if (body.kind === 'gift') {
    // One free piece: its own price is taken off once, so a second piece still has to be paid.
    if (!/^\d+$/.test(body.variant || '')) throw new Problem(400, 'Choose the free item.');
    const id = `gid://shopify/ProductVariant/${body.variant}`;
    const { productVariant: v } = await gql(env, 'query Gift($id: ID!) { productVariant(id: $id) { id price title product { title } } }', { id });
    if (!v) throw new Problem(404, 'That item isn’t in the shop anymore.');
    d.customerGets = { items: { products: { productVariantsToAdd: [id] } }, value: { discountAmount: { amount: v.price, appliesOnEachItem: false } } };
    gives = `Free ${v.product.title}${v.title === 'Default Title' ? '' : `, ${v.title}`}`;
  } else {
    d.destination = { all: true };
    if (body.maxShipping) d.maximumShippingPrice = String(amount(body.maxShipping, 'The highest shipping fee'));
  }
  d.title = text(body.title, 120) || `${gives}, ${codes.length} ${codes.length === 1 ? 'voucher' : 'vouchers'}, ${starts.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' })}`;

  const shipping = body.kind === 'shipping';
  const data = await gql(env, shipping
    ? 'mutation MakeShipping($d: DiscountCodeFreeShippingInput!) { made: discountCodeFreeShippingCreate(freeShippingCodeDiscount: $d) { codeDiscountNode { id } userErrors { field message } } }'
    : 'mutation MakeVoucher($d: DiscountCodeBasicInput!) { made: discountCodeBasicCreate(basicCodeDiscount: $d) { codeDiscountNode { id } userErrors { field message } } }', { d });
  const id = data.made.codeDiscountNode.id;
  let failed = 0;
  if (codes.length > 1) {
    const { discountRedeemCodeBulkAdd: add } = await gql(env, 'mutation AddCodes($id: ID!, $codes: [DiscountRedeemCodeInput!]!) { discountRedeemCodeBulkAdd(discountId: $id, codes: $codes) { bulkCreation { id } userErrors { field message } } }', { id, codes: codes.slice(1).map((code) => ({ code })) });
    // Shopify adds the codes a moment later. Wait for it, so nobody prints a code that doesn't work yet.
    for (let i = 0; i < 10; i++) {
      const { discountRedeemCodeBulkCreation: job } = await gql(env, 'query Adding($id: ID!) { discountRedeemCodeBulkCreation(id: $id) { done failedCount } }', { id: add.bulkCreation.id });
      failed = job?.failedCount || 0;
      if (job?.done) break;
      await new Promise((r) => { setTimeout(r, 700); });
    }
  }
  await note(env, me.name, `Made ${codes.length} voucher${codes.length === 1 ? '' : 's'}: ${gives}`);
  return { ...(await one(env, id)), failed };
}

export async function vouchers(request, env, me, path, params) {
  const [id, action] = path.split('/');
  if (request.method === 'GET') {
    if (id) return json(await one(env, nodeId(id)));
    const { discountNodes: found } = await gql(env, `query Vouchers($after: String, $codes: Int!) { discountNodes(first: 25, after: $after, sortKey: CREATED_AT, reverse: true) { pageInfo { hasNextPage endCursor } nodes { ${DISCOUNT} } } }`, { after: params.get('after') || null, codes: 1 });
    return json({ vouchers: found.nodes.map(voucher), next: found.pageInfo.hasNextPage ? found.pageInfo.endCursor : null });
  }
  const body = await request.json().catch(() => ({}));
  if (!id) return json(await create(env, me, body));
  const gid = nodeId(id);
  if (action === 'off' || action === 'on') {
    const verb = action === 'off' ? 'Deactivate' : 'Activate';
    await gql(env, `mutation Switch($id: ID!) { discountCode${verb}(id: $id) { userErrors { field message } } }`, { id: gid });
    await note(env, me.name, `Turned ${action} voucher ${id}`);
  } else if (action === 'code-off') {
    const codeId = text(body.code, 30);
    if (!/^\d+$/.test(codeId)) throw new Problem(400, 'Choose the code to turn off.');
    await gql(env, 'mutation CodeOff($id: ID!, $ids: [ID!]) { discountCodeRedeemCodeBulkDelete(discountId: $id, ids: $ids) { job { id } userErrors { field message } } }', { id: gid, ids: [`gid://shopify/DiscountRedeemCode/${codeId}`] });
    await note(env, me.name, `Turned off one code of voucher ${id}`);
  } else throw new Problem(404, 'Not found');
  return json(await one(env, gid));
}

const CARD = 'id maskedCode lastCharacters enabled createdAt expiresOn note balance { amount } initialValue { amount } customer { id displayName }';
const card = (c) => ({ id: num(c.id), last: c.lastCharacters.toUpperCase(), on: c.enabled, made: c.createdAt, ends: c.expiresOn, note: c.note || '', left: Number(c.balance.amount), value: Number(c.initialValue.amount), who: c.customer?.displayName || '' });

export async function giftCards(request, env, me, path, params) {
  const [id, action] = path.split('/');
  if (request.method === 'GET') {
    const { giftCards: found } = await gql(env, `query Cards($after: String) { giftCards(first: 25, after: $after, sortKey: CREATED_AT, reverse: true) { pageInfo { hasNextPage endCursor } nodes { ${CARD} } } }`, { after: params.get('after') || null });
    return json({ cards: found.nodes.map(card), next: found.pageInfo.hasNextPage ? found.pageInfo.endCursor : null });
  }
  const body = await request.json().catch(() => ({}));
  if (id && action === 'off') {
    if (!/^\d+$/.test(id)) throw new Problem(400, 'That link is not right.');
    await gql(env, 'mutation CardOff($id: ID!) { giftCardDeactivate(id: $id) { userErrors { field message } } }', { id: `gid://shopify/GiftCard/${id}` });
    await note(env, me.name, `Turned off gift card ${id}`);
    return json({ ok: true });
  }
  if (id) throw new Problem(404, 'Not found');
  const value = amount(body.value, 'The amount'); const count = whole(body.count ?? 1, 'How many', 1, 20); const ends = date(body.ends, true);
  if (!value) throw new Problem(400, 'Type how much each card holds.');
  if (ends && ends < new Date()) throw new Problem(400, 'The last day is already over. Choose a later date.');
  const made = [];
  try {
    for (let i = 0; i < count; i++) made.push(await makeCard(env, { code: `GC${pick('ABCDEFGHJKMNPQRSTUVWXYZ', 10)}`, value, note: text(body.note, 500), ends: ends && body.ends }));
  } catch (error) { if (!made.length) throw error; }
  await note(env, me.name, `Made ${made.length} gift card${made.length === 1 ? '' : 's'} of PHP ${value}`);
  return json({ made, value, short: count - made.length });
}

export async function makeCard(env, { code, value, note: words, ends }) {
  const { giftCardCreate: r } = await gql(env, 'mutation MakeCard($input: GiftCardCreateInput!) { giftCardCreate(input: $input) { giftCard { id } giftCardCode userErrors { field message } } }',
    { input: { code, initialAmount: { amount: value.toFixed(2), currencyCode: 'PHP' }, ...(words ? { note: words } : {}), ...(ends ? { expiresOn: ends } : {}) } });
  return { id: num(r.giftCard.id), code };
}
