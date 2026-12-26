/** Everything that talks to Shopify. The key never leaves this server. */
import { Problem, hmac, hex, now, same, seal, unseal } from './util.js';

export const API = '2026-10';
export const SCOPES = [
  'read_orders', 'write_orders', 'read_customers', 'write_customers', 'read_products', 'read_discounts', 'write_discounts',
  'read_gift_cards', 'write_gift_cards', 'read_metaobjects', 'write_metaobjects', 'read_metaobject_definitions', 'write_metaobject_definitions',
  'read_merchant_managed_fulfillment_orders', 'write_merchant_managed_fulfillment_orders', 'read_fulfillments', 'write_fulfillments', 'write_app_proxy',
];

const origin = (env) => env.SHOPIFY_ORIGIN || `https://${env.SHOP}`; // SHOPIFY_ORIGIN is only set by the tests
let cached = null;

async function accessToken(env, fresh) {
  if (!fresh && cached && cached.until > now()) return cached.value;
  if (!fresh) {
    const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'shopify_token'").first();
    const saved = row && await unseal(env, row.value).then(JSON.parse).catch(() => null);
    if (saved?.until > now()) { cached = saved; return saved.value; }
  }
  const response = await fetch(`${origin(env)}/admin/oauth/access_token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credentials', client_id: env.SHOPIFY_CLIENT_ID, client_secret: env.SHOPIFY_CLIENT_SECRET }),
  });
  const body = await response.json().catch(() => ({}));
  if (!body.access_token) {
    console.error('Shopify token refused', response.status, body.error);
    throw new Problem(502, 'Shopify did not accept the app. Check that the app is installed in the shop and that both keys in Cloudflare are right.');
  }
  cached = { value: body.access_token, until: now() + Math.max(60, (body.expires_in || 3600) - 600) };
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('shopify_token', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(await seal(env, JSON.stringify(cached))).run();
  return cached.value;
}

/** Runs one GraphQL operation. Shopify's own refusals (userErrors) become a Problem the person can read. */
export async function gql(env, query, variables = {}, retry = true) {
  const value = await accessToken(env);
  const response = await fetch(`${origin(env)}/admin/api/${API}/graphql.json`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': value }, body: JSON.stringify({ query, variables }),
  });
  if (response.status === 401 && retry) { await accessToken(env, true); return gql(env, query, variables, false); }
  const body = await response.json().catch(() => null);
  const errors = Array.isArray(body?.errors) ? body.errors : body?.errors ? [{ message: String(body.errors) }] : [];
  if (errors.some((e) => e.extensions?.code === 'THROTTLED') && retry) {
    await new Promise((done) => { setTimeout(done, 1500); });
    return gql(env, query, variables, false);
  }
  if (!response.ok || !body?.data) {
    console.error('Shopify error', response.status, JSON.stringify(errors).slice(0, 500));
    throw new Problem(502, errors[0]?.message ? `Shopify said: ${errors[0].message}` : 'Shopify did not answer. Please try again.');
  }
  if (errors.length) console.warn('Shopify left something out', JSON.stringify(errors).slice(0, 500));
  const refused = Object.values(body.data).flatMap((part) => part?.userErrors || []);
  if (refused.length) throw new Problem(422, refused.map((e) => e.message).join(' '));
  return body.data;
}

/** Checks the signature Shopify puts on a login answer (separator "&", field "hmac"). */
export async function validLogin(env, params) {
  const given = params.get('hmac') || '';
  const message = [...params].filter(([key]) => key !== 'hmac').map(([k, v]) => `${k}=${v}`).sort().join('&');
  return params.get('shop') === env.SHOP && Math.abs(now() - Number(params.get('timestamp'))) < 300 && same(given, hex(await hmac(env.SHOPIFY_CLIENT_SECRET, message)));
}

/** Checks that a request really came through the shop's own address (no separator, field "signature"). */
export async function validProxy(env, params) {
  const groups = new Map();
  for (const [key, value] of params) if (key !== 'signature') groups.set(key, [...(groups.get(key) || []), value]);
  if (params.getAll('signature').length !== 1 || ['shop', 'timestamp', 'logged_in_customer_id', 'path_prefix'].some((k) => (groups.get(k) || []).length > 1)) return false;
  const message = [...groups].map(([k, v]) => `${k}=${v.join(',')}`).sort().join('');
  return params.get('shop') === env.SHOP && Math.abs(now() - Number(params.get('timestamp'))) < 90 && same(params.get('signature'), hex(await hmac(env.SHOPIFY_CLIENT_SECRET, message)));
}

export const loginAddress = (env, redirect, state) => {
  const url = new URL(`${origin(env)}/admin/oauth/authorize`);
  url.search = new URLSearchParams({ client_id: env.SHOPIFY_CLIENT_ID, scope: SCOPES.join(','), redirect_uri: redirect, state, 'grant_options[]': 'per-user' });
  return url.href;
};

/** Trades a login answer for the person Shopify says it is. */
export async function whoIs(env, code) {
  const response = await fetch(`${origin(env)}/admin/oauth/access_token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ client_id: env.SHOPIFY_CLIENT_ID, client_secret: env.SHOPIFY_CLIENT_SECRET, code }),
  });
  const user = (await response.json().catch(() => ({}))).associated_user;
  if (!user) throw new Problem(502, 'Shopify did not confirm who you are. Please try again.');
  return user;
}
