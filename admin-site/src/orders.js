/** Orders, the photos inside them, and customers. All of it is read from Shopify each time. */
import { note } from './db.js';
import { gql } from './shopify.js';
import { Problem, isEmail, json, text } from './util.js';

/** Where a piece is in the studio. Kept on the order in Shopify (marahuyo.stage), so the shop can show it too. */
export const STAGES = ['new', 'drawing', 'making', 'packing', 'ready'];

const gid = (kind, id) => { if (!/^\d+$/.test(id || '')) throw new Problem(400, 'That link is not right.'); return `gid://shopify/${kind}/${id}`; };
const num = (id) => String(id || '').split('/').pop().split('?')[0];
const money = (set) => Number(set?.shopMoney?.amount || 0);
const PHOTO = /^https:\/\/[^\s"'<>]+$/i;
const isPhoto = (value) => PHOTO.test(value) && (/\.(jpe?g|png|webp|gif|heic|heif)(\?|$)/i.test(value) || /^https:\/\/([\w-]+\.myshopify\.com|cdn\.shopify\.com)\/.*uploads?\//i.test(value));
const isVideo = (value) => PHOTO.test(value) && /\.(mp4|mov|webm|m4v)(\?|$)/i.test(value);

/** Splits what the buyer filled in into words, photos and videos. Names that start with _ are the shop's own notes. */
function choices(attributes = []) {
  const out = { details: [], photos: [], videos: [] };
  for (const { key, value } of attributes) {
    if (!value) continue;
    const parts = String(value).split(/[\s,]+/).filter(Boolean);
    if (parts.length && parts.every(isPhoto)) parts.forEach((url, i) => out.photos.push({ name: parts.length > 1 ? `${key} ${i + 1}` : key, url }));
    else if (parts.length && parts.every(isVideo)) parts.forEach((url) => out.videos.push({ name: key, url }));
    else if (!key.startsWith('_')) out.details.push({ name: key, value: String(value) });
  }
  return out;
}

const ROW = `id name createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus note tags
  totalPriceSet { shopMoney { amount } } totalOutstandingSet { shopMoney { amount } }
  stage: metafield(namespace: "marahuyo", key: "stage") { value }
  customer { id displayName } shippingAddress { name city province }
  lineItems(first: 20) { nodes { title variantTitle quantity image { url(transform: { maxWidth: 160 }) } customAttributes { key value } } }`;
const LIST = `query Orders($first: Int!, $after: String, $q: String) { orders(first: $first, after: $after, sortKey: CREATED_AT, reverse: true, query: $q) { pageInfo { hasNextPage endCursor } nodes { ${ROW} } } }`;
const ONE = `query Order($id: ID!) { order(id: $id) { id name createdAt cancelledAt cancelReason displayFinancialStatus displayFulfillmentStatus canMarkAsPaid note tags email phone statusPageUrl
  customAttributes { key value } discountCodes paymentGatewayNames
  subtotalPriceSet { shopMoney { amount } } totalDiscountsSet { shopMoney { amount } } totalShippingPriceSet { shopMoney { amount } } totalTipReceivedSet { shopMoney { amount } }
  totalPriceSet { shopMoney { amount } } totalReceivedSet { shopMoney { amount } } totalOutstandingSet { shopMoney { amount } } totalRefundedSet { shopMoney { amount } }
  stage: metafield(namespace: "marahuyo", key: "stage") { value }
  customer { id displayName numberOfOrders amountSpent { amount } note defaultEmailAddress { emailAddress } defaultPhoneNumber { phoneNumber } }
  shippingAddress { firstName lastName address1 address2 city province provinceCode zip country phone }
  shippingLine { title }
  lineItems(first: 100) { nodes { id title variantTitle quantity sku originalUnitPriceSet { shopMoney { amount } } discountedTotalSet { shopMoney { amount } } image { url(transform: { maxWidth: 400 }) } customAttributes { key value } } }
  fulfillmentOrders(first: 10) { nodes { id status } }
  fulfillments(first: 10) { id status displayStatus createdAt deliveredAt estimatedDeliveryAt trackingInfo { company number url } events(first: 20) { nodes { happenedAt message status city } } } } }`;

function row(o) {
  const items = o.lineItems.nodes.map((l) => ({ title: l.title, variant: l.variantTitle, quantity: l.quantity, image: l.image?.url || '', ...choices(l.customAttributes) }));
  return {
    id: num(o.id), name: o.name, at: o.createdAt, cancelled: Boolean(o.cancelledAt), paid: o.displayFinancialStatus, sent: o.displayFulfillmentStatus, note: o.note || '', tags: o.tags,
    total: money(o.totalPriceSet), owed: money(o.totalOutstandingSet), stage: o.stage?.value || 'new', who: o.customer?.displayName || o.shippingAddress?.name || 'Guest', customer: num(o.customer?.id),
    city: [o.shippingAddress?.city, o.shippingAddress?.province].filter(Boolean).join(', '), items, photos: items.flatMap((i) => i.photos.map((p) => ({ ...p, item: i.title }))),
  };
}

const FILTERS = {
  all: '', open: 'fulfillment_status:unfulfilled -status:cancelled', unpaid: '(financial_status:pending OR financial_status:partially_paid OR financial_status:authorized) -status:cancelled',
  sent: 'fulfillment_status:shipped', cancelled: 'status:cancelled',
};
/** A search the person typed can't add its own Shopify search rules. */
const plain = (value) => text(value, 60).replace(/[^\p{L}\p{N}@.#\s_+-]/gu, ' ').replace(/\s+-/g, ' ').trim();

export async function listOrders(env, { filter = 'all', q = '', after = null, first = 25 } = {}) {
  const words = plain(q);
  const query = [FILTERS[filter] || '', words && words.split(/\s+/).filter((w) => !/^(and|or|not)$/i.test(w)).join(' ')].filter(Boolean).join(' ') || null;
  const { orders } = await gql(env, LIST, { first, after, q: query });
  return { orders: orders.nodes.map(row), next: orders.pageInfo.hasNextPage ? orders.pageInfo.endCursor : null };
}

async function readOrder(env, id) {
  const { order: o } = await gql(env, ONE, { id: gid('Order', id) });
  if (!o) throw new Problem(404, 'This order isn’t in Shopify.');
  return {
    id: num(o.id), name: o.name, at: o.createdAt, cancelled: o.cancelledAt, paid: o.displayFinancialStatus, sent: o.displayFulfillmentStatus, canPay: o.canMarkAsPaid, note: o.note || '', tags: o.tags,
    email: o.email || o.customer?.defaultEmailAddress?.emailAddress || '', phone: o.shippingAddress?.phone || o.phone || o.customer?.defaultPhoneNumber?.phoneNumber || '', page: o.statusPageUrl,
    stage: o.stage?.value || 'new', extra: o.customAttributes, codes: o.discountCodes, gateways: o.paymentGatewayNames,
    money: { items: money(o.subtotalPriceSet), off: money(o.totalDiscountsSet), shipping: money(o.totalShippingPriceSet), tip: money(o.totalTipReceivedSet), total: money(o.totalPriceSet), got: money(o.totalReceivedSet), owed: money(o.totalOutstandingSet), back: money(o.totalRefundedSet) },
    customer: o.customer && { id: num(o.customer.id), name: o.customer.displayName, orders: Number(o.customer.numberOfOrders), spent: Number(o.customer.amountSpent.amount), note: o.customer.note || '' },
    address: o.shippingAddress, shipping: o.shippingLine?.title || '',
    items: o.lineItems.nodes.map((l) => ({ id: num(l.id), title: l.title, variant: l.variantTitle, quantity: l.quantity, sku: l.sku, each: money(l.originalUnitPriceSet), total: money(l.discountedTotalSet), image: l.image?.url || '', ...choices(l.customAttributes) })),
    canSend: o.fulfillmentOrders.nodes.some((f) => ['OPEN', 'IN_PROGRESS'].includes(f.status)),
    parcels: o.fulfillments.filter((f) => f.status !== 'CANCELLED').map((f) => ({ id: num(f.id), at: f.createdAt, status: f.displayStatus || f.status, delivered: f.deliveredAt, due: f.estimatedDeliveryAt, tracking: f.trackingInfo, events: f.events.nodes })),
  };
}

const link = (value) => { if (!value) return undefined; try { const url = new URL(value); if (url.protocol === 'https:') return url.href; } catch { /* falls through */ } throw new Problem(400, 'The tracking link must start with https://'); };

export async function orders(request, env, me, path, params) {
  const [id, action] = path.split('/');
  if (!id) return json(await listOrders(env, { filter: params.get('filter') || 'all', q: params.get('q') || '', after: params.get('after') || null }));
  if (request.method === 'GET') return json(await readOrder(env, id));
  const body = await request.json().catch(() => ({}));
  const orderId = gid('Order', id);

  if (action === 'stage') {
    if (!STAGES.includes(body.stage)) throw new Problem(400, 'Choose a step from the list.');
    await gql(env, 'mutation Stage($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { field message } } }',
      { m: [{ ownerId: orderId, namespace: 'marahuyo', key: 'stage', type: 'single_line_text_field', value: body.stage }] });
    await note(env, me.name, `Order ${id}: moved to ${body.stage}`);
  } else if (action === 'edit') {
    const input = { id: orderId };
    if ('note' in body) input.note = text(body.note, 5000);
    if ('tags' in body) input.tags = (Array.isArray(body.tags) ? body.tags : []).map((t) => text(t, 40)).filter(Boolean).slice(0, 50);
    if (body.email) { if (!isEmail(text(body.email, 254))) throw new Problem(400, 'That email doesn’t look right.'); input.email = text(body.email, 254); }
    if (body.address) {
      const a = body.address; const keep = (k, max = 120) => text(a[k], max);
      if (!keep('address1') || !keep('city')) throw new Problem(400, 'The address needs a street and a city.');
      input.shippingAddress = { firstName: keep('firstName'), lastName: keep('lastName'), address1: keep('address1'), address2: keep('address2'), city: keep('city'), zip: keep('zip', 12), phone: keep('phone', 30), countryCode: 'PH', ...(keep('provinceCode', 10) ? { provinceCode: keep('provinceCode', 10) } : {}) };
    }
    await gql(env, 'mutation Edit($input: OrderInput!) { orderUpdate(input: $input) { userErrors { field message } } }', { input });
    await note(env, me.name, `Order ${id}: changed ${Object.keys(input).filter((k) => k !== 'id').join(', ')}`);
  } else if (action === 'paid') {
    await gql(env, 'mutation Paid($input: OrderMarkAsPaidInput!) { orderMarkAsPaid(input: $input) { userErrors { field message } } }', { input: { id: orderId } });
    await note(env, me.name, `Order ${id}: marked as paid`);
  } else if (action === 'send') {
    const { order } = await gql(env, 'query Parts($id: ID!) { order(id: $id) { fulfillmentOrders(first: 10) { nodes { id status } } } }', { id: orderId });
    const open = (order?.fulfillmentOrders.nodes || []).filter((f) => ['OPEN', 'IN_PROGRESS'].includes(f.status));
    if (!open.length) throw new Problem(409, 'Everything in this order is already marked as sent.');
    const tracking = { company: text(body.company, 60), number: text(body.number, 80), url: link(text(body.url, 500)) };
    await gql(env, 'mutation Send($f: FulfillmentInput!) { fulfillmentCreate(fulfillment: $f) { fulfillment { id } userErrors { field message } } }',
      { f: { lineItemsByFulfillmentOrder: open.map((f) => ({ fulfillmentOrderId: f.id })), notifyCustomer: Boolean(body.notify), ...(tracking.number ? { trackingInfo: tracking } : {}) } });
    await note(env, me.name, `Order ${id}: marked as sent${tracking.number ? ` with ${tracking.company} ${tracking.number}` : ''}`);
  } else if (action === 'tracking') {
    await gql(env, 'mutation Track($id: ID!, $t: FulfillmentTrackingInput!, $n: Boolean) { fulfillmentTrackingInfoUpdate(fulfillmentId: $id, trackingInfoInput: $t, notifyCustomer: $n) { userErrors { field message } } }',
      { id: gid('Fulfillment', text(body.parcel, 30)), t: { company: text(body.company, 60), number: text(body.number, 80), url: link(text(body.url, 500)) }, n: Boolean(body.notify) });
    await note(env, me.name, `Order ${id}: changed the tracking number`);
  } else throw new Problem(404, 'Not found');
  return json(await readOrder(env, id));
}

export async function photos(env, params) {
  const found = await listOrders(env, { after: params.get('after') || null, first: 50 });
  return json({ groups: found.orders.map((o) => ({ id: o.id, name: o.name, who: o.who, at: o.at, photos: o.photos, videos: o.items.flatMap((i) => i.videos) })).filter((g) => g.photos.length || g.videos.length), next: found.next });
}

export async function customers(request, env, me, path, params) {
  const [id] = path.split('/');
  if (!id) {
    const { customers: c } = await gql(env, `query Customers($after: String, $q: String) { customers(first: 30, after: $after, sortKey: CREATED_AT, reverse: true, query: $q) { pageInfo { hasNextPage endCursor }
      nodes { id displayName createdAt numberOfOrders amountSpent { amount } defaultEmailAddress { emailAddress } defaultPhoneNumber { phoneNumber } defaultAddress { city province } } } }`,
    { after: params.get('after') || null, q: plain(params.get('q') || '') || null });
    return json({
      customers: c.nodes.map((x) => ({ id: num(x.id), name: x.displayName, at: x.createdAt, orders: Number(x.numberOfOrders), spent: Number(x.amountSpent.amount), email: x.defaultEmailAddress?.emailAddress || '', phone: x.defaultPhoneNumber?.phoneNumber || '', city: [x.defaultAddress?.city, x.defaultAddress?.province].filter(Boolean).join(', ') })),
      next: c.pageInfo.hasNextPage ? c.pageInfo.endCursor : null,
    });
  }
  const customerId = gid('Customer', id);
  if (request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    await gql(env, 'mutation Customer($input: CustomerInput!) { customerUpdate(input: $input) { userErrors { field message } } }', { input: { id: customerId, note: text(body.note, 5000) } });
    await note(env, me.name, `Customer ${id}: changed the note`);
  }
  const { customer: c } = await gql(env, `query Customer($id: ID!) { customer(id: $id) { id displayName createdAt note tags state numberOfOrders amountSpent { amount } defaultEmailAddress { emailAddress marketingState } defaultPhoneNumber { phoneNumber }
    addressesV2(first: 5) { nodes { formatted } } orders(first: 25, sortKey: CREATED_AT, reverse: true) { nodes { ${ROW} } } } }`, { id: customerId });
  if (!c) throw new Problem(404, 'This customer isn’t in Shopify.');
  const email = c.defaultEmailAddress?.emailAddress || '';
  const talks = (await env.DB.prepare("SELECT id, kind, status, topic, updated FROM threads WHERE (customer_id = ?1) OR (email = ?2 AND ?2 != '') ORDER BY updated DESC LIMIT 25").bind(id, email.toLowerCase()).all()).results;
  return json({
    id, name: c.displayName, at: c.createdAt, note: c.note || '', tags: c.tags, account: c.state, orders: Number(c.numberOfOrders), spent: Number(c.amountSpent.amount), email, news: c.defaultEmailAddress?.marketingState === 'SUBSCRIBED',
    phone: c.defaultPhoneNumber?.phoneNumber || '', addresses: c.addressesV2.nodes.map((a) => a.formatted.join(', ')), list: c.orders.nodes.map(row), talks,
  });
}

/** What waits for an answer. Read from the admin's own records only, so the menu can ask often. */
export async function counts(env) {
  const [unread, open, waiting] = await env.DB.batch([
    env.DB.prepare('SELECT kind, COUNT(*) AS n FROM threads WHERE unread = 1 GROUP BY kind'),
    env.DB.prepare("SELECT COUNT(*) AS n FROM threads WHERE kind = 'complaint' AND status != 'solved'"),
    env.DB.prepare("SELECT COUNT(*) AS n FROM reviews WHERE status = 'waiting'"),
  ]);
  const by = Object.fromEntries(unread.results.map((r) => [r.kind, r.n]));
  return { messages: by.message || 0, complaints: open.results[0].n, reviews: waiting.results[0].n };
}

export async function home(env) {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const [open, month, waiting] = await Promise.all([
    listOrders(env, { filter: 'open', first: 50 }),
    gql(env, 'query Month($q: String) { orders(first: 100, query: $q) { pageInfo { hasNextPage } nodes { cancelledAt totalReceivedSet { shopMoney { amount } } totalRefundedSet { shopMoney { amount } } } } }', { q: `created_at:>='${since}'` }),
    counts(env),
  ]);
  const live = month.orders.nodes.filter((o) => !o.cancelledAt);
  return json({
    open: open.orders, more: Boolean(open.next), ...waiting,
    month: { orders: live.length, money: live.reduce((sum, o) => sum + money(o.totalReceivedSet) - money(o.totalRefundedSet), 0), more: month.orders.pageInfo.hasNextPage },
  });
}
