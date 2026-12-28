/**
 * The front door. Three kinds of visitors:
 *   /            the login, or the admin after a login
 *   /auth/...    logging in and out
 *   /api/admin/  everything the admin page asks for (needs a login)
 *   /g/ /media/  Gunita pages for buyers, from ../gunita-viewer (they have their own code lock)
 *   /shop/...    what buyers send from the shop, passed on and signed by Shopify (app proxy, /apps/marahuyo/...)
 */
import { handleGunita } from '../../gunita-viewer/src/index.js';
import { login, security, who } from './auth.js';
import { catalog, codes } from './codes.js';
import { prepare } from './db.js';
import { fromShop, reviews, settings, threads } from './inbox.js';
import { counts, customers, home, orders, photos } from './orders.js';
import { validProxy } from './shopify.js';
import { Problem, json } from './util.js';
import { giftCards, vouchers } from './vouchers.js';

const PAGE = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data: blob: https://cdn.shopify.com https://*.myshopify.com; media-src 'self' blob: https://cdn.shopify.com https://*.myshopify.com; worker-src 'self' blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow',
  'Strict-Transport-Security': 'max-age=31536000', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Cross-Origin-Opener-Policy': 'same-origin',
};

async function file(request, env, path, cache) {
  const found = await env.ASSETS.fetch(new Request(new URL(path, request.url), { headers: { 'If-None-Match': request.headers.get('If-None-Match') || '' } }));
  const response = new Response(found.body, found);
  Object.entries(PAGE).forEach(([k, v]) => response.headers.set(k, v));
  response.headers.set('Cache-Control', cache);
  return response;
}

/** A change is only accepted from the admin's own page. */
function ownPage(request, url) {
  if (request.method === 'GET') return;
  const from = request.headers.get('Origin');
  if ((from && from !== url.origin) || request.headers.get('X-MH') !== '1') throw new Problem(403, 'Please reload the page and try again.');
}

async function admin(request, env, ctx, url, path) {
  const me = await who(env, request);
  if (!me) throw new Problem(401, 'Please log in again.', { login: true });
  const [part, ...rest] = path.split('/'); const sub = rest.join('/'); const params = url.searchParams;
  switch (part) {
    case 'me': return json({ name: me.name, email: me.email, owner: Boolean(me.owner), hasPassword: Boolean(me.pass && me.totp), shop: env.SHOP_SITE || env.SHOP, handle: env.SHOP.split('.')[0] });
    case 'home': return sub === 'counts' ? json(await counts(env)) : home(env);
    case 'orders': return orders(request, env, me, sub, params);
    case 'photos': return photos(env, params);
    case 'customers': return customers(request, env, me, sub, params);
    case 'vouchers': return vouchers(request, env, me, sub, params);
    case 'cards': return giftCards(request, env, me, sub, params);
    case 'codes': return codes(request, env, me, sub);
    case 'catalog': return catalog(env);
    case 'threads': return threads(request, env, me, sub, params);
    case 'reviews': return reviews(request, env, me, sub, params);
    case 'gunita': return handleGunita(request, env, ctx, { admin: true, staff: { id: me.id, name: me.name } });
    case 'settings': return settings(request, env, me);
    case 'security': return security(request, env, me, sub);
    default: throw new Problem(404, 'Not found');
  }
}

async function route(request, env, ctx) {
  const url = new URL(request.url); const path = url.pathname;
  // An address with a hidden slash or ".." could reach a file from outside its own folder.
  if (/%2f|%5c|%2e|\.\./i.test(path)) throw new Problem(404, 'Not found');
  // The Client ID is sent to the browser at login. If the secret was pasted there by mistake, stay closed so it never leaves this server.
  const swapped = /^shp[a-z]{2}_/.test(env.SHOPIFY_CLIENT_ID || '') || env.SHOPIFY_CLIENT_ID === env.SHOPIFY_CLIENT_SECRET;
  if (!env.SHOPIFY_CLIENT_ID || !env.SHOPIFY_CLIENT_SECRET || swapped) {
    if (path === '/' || path.startsWith('/in/')) return file(request, env, path === '/' ? '/in/almost' : path, 'no-store');
    throw new Problem(503, 'The two Shopify keys are not in Cloudflare yet.');
  }
  await prepare(env);
  if (path.startsWith('/shop/')) {
    if (!await validProxy(env, url.searchParams)) throw new Problem(401, 'Not allowed');
    return fromShop(request, env, path.slice(6).replace(/\/$/, ''), url.searchParams);
  }
  if (/^\/(g|media|api\/gunita)\//.test(path)) return handleGunita(request, env, ctx, { admin: false });
  if (path.startsWith('/gunita/')) return env.ASSETS.fetch(request);
  if (path.startsWith('/auth/')) { ownPage(request, url); return login(request, env, path.slice(6)); }
  if (path.startsWith('/api/admin/')) { ownPage(request, url); return admin(request, env, ctx, url, path.slice(11).replace(/\/$/, '')); }
  if (request.method !== 'GET' && request.method !== 'HEAD') throw new Problem(404, 'Not found');
  if (path === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n');
  if (path === '/favicon.ico') return file(request, env, '/in/sun.svg', 'public, max-age=86400');
  if (path === '/') return file(request, env, await who(env, request) ? '/app/' : '/in/', 'no-store');
  if (path.startsWith('/in/') && path !== '/in/') return file(request, env, path, 'public, max-age=300');
  if (path.startsWith('/app/') && path !== '/app/' && await who(env, request)) return file(request, env, path, 'private, no-cache');
  return new Response(null, { status: 302, headers: { Location: '/' } });
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await route(request, env, ctx);
    } catch (error) {
      if (error instanceof Problem) return json({ error: error.message, ...error.extra }, error.status, { 'X-Robots-Tag': 'noindex' });
      console.error(error);
      return json({ error: 'Something went wrong here. Please try again.' }, 500, { 'X-Robots-Tag': 'noindex' });
    }
  },
};
