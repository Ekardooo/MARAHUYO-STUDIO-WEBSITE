/**
 * A pretend Shopify for the tests and for trying the admin at home. Everything in it is made up; it never talks to the real shop.
 * It answers by the name of each query, with the same shapes Shopify sends.
 */
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

export const SECRET = 'test-secret'; export const SHOP = 'marahuyostudioph.myshopify.com';
const products = JSON.parse(readFileSync(new URL('./products.json', import.meta.url)));
const PHOTO = 'https://cdn.shopify.com/s/files/1/0681/1271/1741/files/';
const m = (n) => ({ shopMoney: { amount: Number(n).toFixed(2) } });
const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const variants = products.flatMap((p) => p.variants.map((v) => ({ ...v, product: p })));

const buy = (handle, at, quantity, attributes) => { const p = products.find((x) => x.handle === handle); const v = p.variants[at]; return { p, v, quantity, attributes }; };
const people = [
  { id: 101, first: 'Lia', last: 'Santos', email: 'lia@example.com', phone: '0917 000 0001', city: 'Quezon City', province: 'Metro Manila', code: 'PH-00', street: '12 Sample Street, Barangay Halimbawa', zip: '1100' },
  { id: 102, first: 'Miguel', last: 'Reyes', email: 'miguel@example.com', phone: '0917 000 0002', city: 'Batangas City', province: 'Batangas', code: 'PH-BTG', street: '8 Example Road, Barangay Kunwari', zip: '4200' },
  { id: 103, first: 'Ana Beatriz', last: 'Dela Cruz-Villanueva', email: 'ana@example.com', phone: '0917 000 0003', city: 'Cebu City', province: 'Cebu', code: 'PH-CEB', street: '45 Pretend Avenue, Unit 9', zip: '6000' },
];
const order = (n, who, days, stage, lines, more = {}) => {
  const total = lines.reduce((s, l) => s + l.v.price * l.quantity, 0);
  return { n, who, days, stage, lines, total, paid: 'PAID', note: '', tags: [], cancelled: null, parcels: [], ...more };
};

export function makeShop() {
  const shop = {
    fail: '', // name of one query that should fail, to test how the admin cleans up
    asked: [],
    orders: [
      order(1006, 0, 0.1, null, [buy('silahis-memory-lamp', 0, 1, [['Name / Title', 'Lola Rosing at 80'], ['Quote', 'Salamat sa lahat ng umaga.'], ['Base Design', 'Natural'], ['Light Color', 'Warm white'], ['Photo', `${PHOTO}marahuyo-silahis-dark-hero.png`], ['_draft', 'x1']]), buy('sampaguita-ylang-ylang-scented-card', 0, 2, [])], { note: 'Pakibalot po nang maayos, regalo po ito.' }),
      order(1005, 1, 1, 'drawing', [buy('gunita-photo-magnets', 1, 1, [['Names', 'Miguel and Tala'], ['Dates', 'June 12, 2026'], ['Photos', `${PHOTO}marahuyo-gunita-living-magnets.png, ${PHOTO}marahuyo-pahina-closed.jpg`], ['Videos', 'https://cdn.shopify.com/videos/example.mp4']])]),
      order(1004, 2, 3, 'making', [buy('pahina-memory-booklet', 0, 1, [['Cover Title', 'Ang Unang Taon'], ['Cover Colour', 'Espresso'], ['Message', 'Para sa ating tatlo.\nMahal ko kayo.']])], { paid: 'PENDING' }),
      order(1003, 0, 5, 'ready', [buy('silahis-memory-lamp', 1, 1, [['Name / Title', 'Bahay ni Lia']])]),
      order(1002, 1, 12, 'ready', [buy('gunita-photo-magnets', 0, 2, [['Names', 'Barkada 2026']])], { parcels: [{ id: 9001, at: ago(8), status: 'IN_TRANSIT', tracking: [{ company: 'J&T Express', number: '780000000001', url: 'https://example.com/track/780000000001' }], events: [{ happenedAt: ago(7), message: 'Picked up by the courier', status: 'CONFIRMED', city: 'Batangas City' }] }] }),
      order(1001, null, 20, null, [buy('marahuyo-keepsake-gift-bag', 0, 1, [])], { cancelled: ago(19), paid: 'REFUNDED' }),
    ],
    discounts: [], cards: [], entries: [], hasReviews: false, reviewEntries: [], next: 5000,
  };
  const id = () => String(++shop.next);
  const personOf = (o) => (o.who === null ? null : people[o.who]);
  const lineNode = (l, i) => ({ id: `gid://shopify/LineItem/${i + 1}`, title: l.p.title, variantTitle: l.v.title, quantity: l.quantity, sku: null, originalUnitPriceSet: m(l.v.price), discountedTotalSet: m(l.v.price * l.quantity), image: { url: l.p.image }, customAttributes: l.attributes.map(([key, value]) => ({ key, value })) });
  const orderNode = (o) => {
    const p = personOf(o); const owed = o.paid === 'PENDING' ? o.total : 0;
    return {
      id: `gid://shopify/Order/${o.n}`, name: `#${o.n}`, createdAt: ago(o.days), cancelledAt: o.cancelled, cancelReason: null, displayFinancialStatus: o.paid, displayFulfillmentStatus: o.parcels.length ? 'FULFILLED' : 'UNFULFILLED', canMarkAsPaid: owed > 0, note: o.note, tags: o.tags,
      email: o.email || p?.email || null, phone: null, statusPageUrl: `https://${SHOP}/orders/x`, customAttributes: [], discountCodes: [], paymentGatewayNames: ['manual'],
      subtotalPriceSet: m(o.total), totalDiscountsSet: m(0), totalShippingPriceSet: m(0), totalTipReceivedSet: m(0), totalPriceSet: m(o.total), totalReceivedSet: m(o.total - owed), totalOutstandingSet: m(owed), totalRefundedSet: m(0),
      stage: o.stage ? { value: o.stage } : null, customer: p && { id: `gid://shopify/Customer/${p.id}`, displayName: `${p.first} ${p.last}`, numberOfOrders: '2', amountSpent: { amount: '2500.00' }, note: '', defaultEmailAddress: { emailAddress: p.email }, defaultPhoneNumber: null },
      shippingAddress: p && { firstName: p.first, lastName: p.last, name: `${p.first} ${p.last}`, address1: p.street, address2: '', city: p.city, province: p.province, provinceCode: p.code, zip: p.zip, country: 'Philippines', phone: p.phone, ...(o.address || {}) },
      shippingLine: { title: 'Standard' }, lineItems: { nodes: o.lines.map(lineNode) }, fulfillmentOrders: { nodes: [{ id: `gid://shopify/FulfillmentOrder/${o.n}`, status: o.parcels.length ? 'CLOSED' : o.cancelled ? 'CANCELLED' : 'OPEN' }] },
      fulfillments: o.parcels.map((f) => ({ id: `gid://shopify/Fulfillment/${f.id}`, status: 'SUCCESS', displayStatus: f.status, createdAt: f.at, deliveredAt: null, estimatedDeliveryAt: null, trackingInfo: f.tracking, events: { nodes: f.events } })),
    };
  };
  const find = (gid) => shop.orders.find((o) => gid.endsWith(`/${o.n}`));
  const page = (nodes) => ({ pageInfo: { hasNextPage: false, endCursor: null }, nodes });
  const customerNode = (p) => ({ id: `gid://shopify/Customer/${p.id}`, displayName: `${p.first} ${p.last}`, createdAt: ago(40), note: p.note || '', tags: [], state: 'ENABLED', numberOfOrders: '2', amountSpent: { amount: '2500.0' }, defaultEmailAddress: { emailAddress: p.email, marketingState: 'SUBSCRIBED' }, defaultPhoneNumber: { phoneNumber: p.phone }, defaultAddress: { city: p.city, province: p.province }, addressesV2: { nodes: [{ formatted: [p.street, `${p.zip} ${p.city}`, 'Philippines'] }] }, orders: { nodes: shop.orders.filter((o) => personOf(o) === p).map(orderNode) } });
  const discountNode = (d) => ({ id: `gid://shopify/DiscountCodeNode/${d.id}`, discount: { __typename: d.shipping ? 'DiscountCodeFreeShipping' : 'DiscountCodeBasic', summary: d.summary, title: d.title, status: d.status, startsAt: d.startsAt, endsAt: d.endsAt, createdAt: ago(0), usageLimit: d.usageLimit, asyncUsageCount: d.used, appliesOncePerCustomer: d.appliesOncePerCustomer, codesCount: { count: d.codes.length }, codes: { nodes: d.codes.map((c) => ({ id: `gid://shopify/DiscountRedeemCode/${c.id}`, code: c.code, asyncUsageCount: 0 })), pageInfo: { hasNextPage: false } } } });
  const addDiscount = (d, shipping) => {
    if (shop.discounts.some((x) => x.codes.some((c) => c.code === d.code))) return { made: { codeDiscountNode: null, userErrors: [{ field: ['code'], message: 'Code must be unique. Please try a different code.' }] } };
    const value = d.customerGets?.value; const made = { ...d, id: id(), shipping, status: 'ACTIVE', used: 0, codes: [{ id: id(), code: d.code }], summary: shipping ? 'Free shipping' : value.percentage ? `${value.percentage * 100}% off` : `₱${value.discountAmount.amount} off` };
    shop.discounts.unshift(made); return { made: { codeDiscountNode: { id: `gid://shopify/DiscountCodeNode/${made.id}` }, userErrors: [] } };
  };
  const byId = (list, gid) => list.find((x) => gid.endsWith(`/${x.id}`));
  const ok = (key, extra = {}) => ({ [key]: { ...extra, userErrors: [] } });

  const answers = {
    Orders: ({ q }) => {
      let list = shop.orders; q ||= '';
      if (q.includes('fulfillment_status:unfulfilled')) list = list.filter((o) => !o.parcels.length && !o.cancelled);
      if (q.includes('fulfillment_status:shipped')) list = list.filter((o) => o.parcels.length);
      if (q.includes('financial_status:pending')) list = list.filter((o) => o.paid === 'PENDING');
      if (q.includes('status:cancelled') && !q.includes('-status:cancelled')) list = list.filter((o) => o.cancelled);
      const words = q.replace(/\(.*?\)/g, '').split(' ').filter((w) => w && !w.includes(':')).join(' ').toLowerCase();
      if (words) list = list.filter((o) => JSON.stringify(orderNode(o)).toLowerCase().includes(words));
      return { orders: page(list.map(orderNode)) };
    },
    Order: (v) => ({ order: find(v.id) ? orderNode(find(v.id)) : null }),
    Parts: (v) => ({ order: orderNode(find(v.id)) }),
    Month: () => ({ orders: page(shop.orders.map(orderNode)) }),
    Stage: ({ m: [f] }) => { find(f.ownerId).stage = f.value; return ok('metafieldsSet'); },
    Edit: ({ input }) => { const o = find(input.id); if ('note' in input) o.note = input.note; if (input.tags) o.tags = input.tags; if (input.shippingAddress) o.address = input.shippingAddress; return ok('orderUpdate'); },
    Paid: ({ input }) => { find(input.id).paid = 'PAID'; return ok('orderMarkAsPaid'); },
    Send: ({ f }) => { const o = find(f.lineItemsByFulfillmentOrder[0].fulfillmentOrderId); o.parcels.push({ id: id(), at: ago(0), status: 'FULFILLED', tracking: f.trackingInfo ? [f.trackingInfo] : [], events: [] }); return ok('fulfillmentCreate', { fulfillment: { id: 'x' } }); },
    Track: ({ id: gid, t }) => { shop.orders.flatMap((o) => o.parcels).find((p) => gid.endsWith(`/${p.id}`)).tracking = [t]; return ok('fulfillmentTrackingInfoUpdate'); },
    Customers: ({ q }) => ({ customers: page(people.map(customerNode).filter((c) => !q || JSON.stringify(c).toLowerCase().includes(q.toLowerCase()))) }),
    Customer: (v) => { const p = people.find((x) => v.id?.endsWith(`/${x.id}`) || v.input?.id.endsWith(`/${x.id}`)); if (v.input) { p.note = v.input.note; return ok('customerUpdate'); } return { customer: p ? customerNode(p) : null }; },
    Catalog: () => ({ products: page(products.map((p) => ({ id: `gid://shopify/Product/${p.id}`, handle: p.handle, title: p.title, featuredMedia: { preview: { image: { url: p.image } } }, variants: { nodes: p.variants.map((v) => ({ id: `gid://shopify/ProductVariant/${v.id}`, title: v.title, price: v.price, availableForSale: true })) } }))) }),
    Prices: ({ ids }) => ({ nodes: ids.map((g) => { const v = variants.find((x) => g.endsWith(`/${x.id}`)); return v ? { id: g, title: v.title, price: v.price, availableForSale: true, product: { handle: v.product.handle, title: v.product.title } } : null; }) }),
    Gift: ({ id: g }) => { const v = variants.find((x) => g.endsWith(`/${x.id}`)); return { productVariant: v ? { id: g, price: v.price, title: v.title, product: { title: v.product.title } } : null }; },
    New: () => ({ segments: { nodes: [{ id: 'gid://shopify/Segment/1', name: "Customers who haven't purchased", query: 'number_of_orders = 0' }] } }),
    Vouchers: () => ({ discountNodes: page(shop.discounts.map(discountNode)) }),
    Voucher: (v) => ({ discountNode: byId(shop.discounts, v.id) ? discountNode(byId(shop.discounts, v.id)) : null }),
    MakeVoucher: ({ d }) => addDiscount(d, false), MakeShipping: ({ d }) => addDiscount(d, true),
    AddCodes: ({ id: g, codes }) => { byId(shop.discounts, g).codes.push(...codes.map((c) => ({ id: id(), code: c.code }))); return ok('discountRedeemCodeBulkAdd', { bulkCreation: { id: 'gid://shopify/DiscountRedeemCodeBulkCreation/1' } }); },
    Adding: () => ({ discountRedeemCodeBulkCreation: { done: true, failedCount: 0 } }),
    Switch: ({ id: g }, query) => { byId(shop.discounts, g).status = /Deactivate/.test(query) ? 'EXPIRED' : 'ACTIVE'; return ok('discountCodeSwitch'); },
    DiscountOff: ({ id: g }) => { byId(shop.discounts, g).status = 'EXPIRED'; return ok('discountCodeDeactivate'); },
    CodeOff: ({ id: g, ids }) => { const d = byId(shop.discounts, g); d.codes = d.codes.filter((c) => !ids[0].endsWith(`/${c.id}`)); return ok('discountCodeRedeemCodeBulkDelete', { job: { id: 'x' } }); },
    Cards: () => ({ giftCards: page(shop.cards.map((c) => ({ id: `gid://shopify/GiftCard/${c.id}`, maskedCode: '', lastCharacters: c.code.slice(-4).toLowerCase(), enabled: c.on, createdAt: ago(0), expiresOn: c.ends || null, note: c.note, balance: { amount: c.left }, initialValue: { amount: c.value }, customer: null }))) }),
    MakeCard: ({ input }) => { const c = { id: id(), code: input.code, value: input.initialAmount.amount, left: input.initialAmount.amount, note: input.note, ends: input.expiresOn, on: true }; shop.cards.unshift(c); return ok('giftCardCreate', { giftCard: { id: `gid://shopify/GiftCard/${c.id}` }, giftCardCode: c.code }); },
    CardOff: ({ id: g }) => { byId(shop.cards, g).on = false; return ok('giftCardDeactivate'); },
    Entry: ({ m: e }) => { const made = { id: id(), type: e.type, handle: e.handle, fields: Object.fromEntries(e.fields.map((f) => [f.key, f.value])) }; (e.type === 'paid_order' ? shop.entries : shop.reviewEntries).push(made); return ok('metaobjectCreate', { metaobject: { id: `gid://shopify/Metaobject/${made.id}` } }); },
    EntryOff: ({ id: g }) => { for (const list of [shop.entries, shop.reviewEntries]) { const i = list.findIndex((e) => g.endsWith(`/${e.id}`)); if (i >= 0) list.splice(i, 1); } return ok('metaobjectDelete', { deletedId: g }); },
    Entries: () => ({ metaobjects: { nodes: [...shop.entries, { id: '1', fields: { code: 'MHERGRTAKWVC', order: '{"name":"Test"}' } }].map((e) => ({ id: `gid://shopify/Metaobject/${e.id}`, updatedAt: ago(1), code: { value: e.fields.code }, order: { jsonValue: JSON.parse(e.fields.order) } })) } }),
    CodeState: ({ ids }) => ({ nodes: ids.map((g) => { if (g.includes('GiftCard')) { const c = byId(shop.cards, g); return c && { id: g, enabled: c.on, balance: { amount: c.left }, initialValue: { amount: c.value } }; } const d = byId(shop.discounts, g); return d && { id: g, codeDiscount: { status: d.status, asyncUsageCount: d.used } }; }) }),
    ReviewKind: () => ({ metaobjectDefinitionByType: shop.hasReviews ? { id: 'x' } : null }),
    MakeReviewKind: () => { shop.hasReviews = true; return ok('metaobjectDefinitionCreate', { metaobjectDefinition: { id: 'x' } }); },
  };
  shop.answer = (query, variables) => {
    const name = /(?:query|mutation)\s+(\w+)/.exec(query)[1]; shop.asked.push(name);
    if (shop.fail === name) return { errors: [{ message: 'Made-up failure' }] };
    if (!answers[name]) return { errors: [{ message: `The pretend Shopify has no answer for ${name}` }] };
    return { data: answers[name](variables, query) };
  };
  return shop;
}

/** Signs a login answer the way Shopify does. */
export const signLogin = (params) => { const all = { shop: SHOP, timestamp: Math.floor(Date.now() / 1000), ...params }; const text = Object.entries(all).map(([k, v]) => `${k}=${v}`).sort().join('&'); return new URLSearchParams({ ...all, hmac: createHmac('sha256', SECRET).update(text).digest('hex') }); };
/** Signs a request from the shop (app proxy) the way Shopify does. */
export const signProxy = (params = {}) => { const all = { shop: SHOP, path_prefix: '/apps/marahuyo', logged_in_customer_id: '', timestamp: Math.floor(Date.now() / 1000), ...params }; const text = Object.entries(all).map(([k, v]) => `${k}=${v}`).sort().join(''); return new URLSearchParams({ ...all, signature: createHmac('sha256', SECRET).update(text).digest('hex') }); };

/** The people who can press "Continue with Shopify" in the tests. */
export const STAFF = {
  owner: { id: 1, first_name: 'Test', last_name: 'Owner', email: 'owner@example.com', email_verified: true, account_owner: true, collaborator: false },
  helper: { id: 2, first_name: 'Test', last_name: 'Helper', email: 'helper@example.com', email_verified: true, account_owner: false, collaborator: false },
  stranger: { id: 3, first_name: 'Not', last_name: 'Staff', email: 'x@example.com', email_verified: true, account_owner: false, collaborator: true },
};

export function serve(shop, port = 0) {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://x'); let text = ''; for await (const part of request) text += part;
    const send = (status, body) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(body)); };
    if (url.pathname === '/admin/oauth/authorize') {
      // Logs in at once as the owner, or as ?as= when the test asks for someone else.
      const back = `${url.searchParams.get('redirect_uri')}?${signLogin({ code: shop.as || 'owner', state: url.searchParams.get('state') })}`;
      response.writeHead(302, { Location: back }); response.end(); return;
    }
    const body = JSON.parse(text || '{}');
    if (url.pathname === '/admin/oauth/access_token') {
      if (body.client_secret !== SECRET) return send(401, { error: 'invalid_client' });
      return send(200, body.grant_type === 'client_credentials' ? { access_token: 'fake-token', expires_in: 86399 } : { access_token: 'x', associated_user: STAFF[body.code] });
    }
    if (request.headers['x-shopify-access-token'] !== 'fake-token') return send(401, { errors: 'bad token' });
    return send(200, shop.answer(body.query, body.variables || {}));
  });
  return new Promise((done) => { server.listen(port, '127.0.0.1', () => done({ server, origin: `http://127.0.0.1:${server.address().port}` })); });
}
