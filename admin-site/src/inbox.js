/** Messages, complaints and reviews: what buyers send from the shop, and what the studio answers. */
import { note } from './db.js';
import { gql } from './shopify.js';
import { Problem, isEmail, json, limit, now, text, token, unb64u } from './util.js';

const KINDS = ['message', 'complaint'];
const STATUS = ['new', 'working', 'solved'];
const MAX_PHOTO = 900 * 1024;
const LINK = /^[\w-]{32}$/;

/** Photos arrive already made smaller by the shop page. They are kept private in the admin's own database. */
function readPhotos(list) {
  return (Array.isArray(list) ? list : []).slice(0, 3).map((data) => {
    const [, type, body] = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(data || '') || [];
    if (!type) throw new Problem(400, 'One of the photos could not be read. Please choose a JPG or PNG.');
    const bytes = unb64u(body.replace(/=+$/, ''));
    const real = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : bytes[0] === 0x89 && bytes[1] === 0x50 ? 'image/png' : bytes[0] === 0x52 && bytes[8] === 0x57 ? 'image/webp' : '';
    if (real !== type) throw new Problem(400, 'One of the photos could not be read. Please choose a JPG or PNG.');
    if (bytes.length > MAX_PHOTO) throw new Problem(413, 'One of the photos is too big.');
    return { id: token(16), type, bytes };
  });
}

async function addPost(env, threadId, side, who, body, photos) {
  const at = now();
  await env.DB.batch([
    ...photos.map((p) => env.DB.prepare('INSERT INTO photos (id, thread_id, type, data, at) VALUES (?, ?, ?, ?, ?)').bind(p.id, threadId, p.type, p.bytes, at)),
    env.DB.prepare('INSERT INTO posts (thread_id, side, who, body, photos, at) VALUES (?, ?, ?, ?, ?, ?)').bind(threadId, side, who, body, JSON.stringify(photos.map((p) => p.id)), at),
    // A buyer's new message opens the talk again. An answer from the studio marks it as read.
    env.DB.prepare(`UPDATE threads SET updated = ?1, unread = ?2, status = CASE WHEN ?2 = 1 AND status = 'solved' THEN 'working' WHEN ?2 = 0 AND status = 'new' THEN 'working' ELSE status END WHERE id = ?3`).bind(at, side === 'buyer' ? 1 : 0, threadId),
  ]);
}
const posts = async (env, id) => (await env.DB.prepare('SELECT side, who, body, photos, at FROM posts WHERE thread_id = ? ORDER BY id').bind(id).all()).results.map((p) => ({ ...p, photos: JSON.parse(p.photos) }));
async function photo(env, id, threadId) {
  const row = await env.DB.prepare('SELECT type, data, thread_id FROM photos WHERE id = ?').bind(text(id, 40)).first();
  if (!row || (threadId && row.thread_id !== threadId)) throw new Problem(404, 'Not found');
  return new Response(new Uint8Array(row.data), { headers: { 'Content-Type': row.type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' } });
}

/* ---------- From the shop (checked by Shopify's signature before it gets here) ---------- */
export async function fromShop(request, env, path, params) {
  const customer = /^\d+$/.test(params.get('logged_in_customer_id') || '') ? params.get('logged_in_customer_id') : '';
  const ip = (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim() || 'unknown';
  const byLink = async (link) => {
    const thread = LINK.test(link || '') && await env.DB.prepare('SELECT * FROM threads WHERE link = ?').bind(link).first();
    if (!thread) { await limit(env, `nolink:${ip}`, 20, 3600); throw new Problem(404, 'We couldn’t find this conversation.'); }
    return thread;
  };
  if (request.method === 'GET' && path === 'photo') return photo(env, params.get('id'), (await byLink(params.get('link'))).id);
  if (request.method !== 'POST') throw new Problem(404, 'Not found');
  const body = await request.json().catch(() => ({}));

  if (path === 'thread') {
    const thread = await byLink(body.link);
    if (body.body || body.photos?.length) {
      await limit(env, `reply:${thread.id}`, 20, 3600, 'That’s a lot of messages at once. Please wait a little.');
      await addPost(env, thread.id, 'buyer', thread.name, text(body.body, 4000), readPhotos(body.photos));
    }
    return json({ kind: thread.kind, topic: thread.topic, order: thread.order_name, status: thread.status, name: thread.name, posts: (await posts(env, thread.id)).map((p) => ({ ...p, who: p.side === 'studio' ? 'Marahuyo' : p.who })) });
  }
  if (path === 'mine') {
    if (!customer) return json({ threads: [] });
    return json({ threads: (await env.DB.prepare('SELECT link, kind, topic, status, updated FROM threads WHERE customer_id = ? ORDER BY updated DESC LIMIT 30').bind(customer).all()).results });
  }

  const name = text(body.name, 80); const email = text(body.email, 254).toLowerCase(); const words = text(body.body, 4000);
  if (body.website) return json({ ok: true, link: '' }); // a field people never see: only robots fill it in
  if (!name || !isEmail(email) || !words) throw new Problem(400, 'Please fill in your name, email and message.');
  await limit(env, `send:${ip}`, 8, 3600, 'That’s a lot of messages at once. Please wait a little.');
  await limit(env, 'send:all', 300, 86400, 'We’re getting a lot of messages right now. Please email us instead.');

  if (path === 'message') {
    const kind = KINDS.includes(body.kind) ? body.kind : 'message';
    const photos = readPhotos(body.photos); const link = token(24); const at = now();
    const row = await env.DB.prepare('INSERT INTO threads (link, kind, name, email, phone, customer_id, order_name, topic, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(link, kind, name, email, text(body.phone, 30), customer, text(body.order, 30), text(body.topic, 80), at, at).first();
    await addPost(env, row.id, 'buyer', name, words, photos);
    return json({ ok: true, link });
  }
  if (path === 'review') {
    const rating = Math.min(5, Math.max(1, parseInt(body.rating, 10) || 5));
    await env.DB.prepare('INSERT INTO reviews (name, email, rating, keepsake, occasion, quote, created) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(name, email, rating, text(body.keepsake, 80), text(body.occasion, 80), words.slice(0, 2000), now()).run();
    return json({ ok: true });
  }
  throw new Problem(404, 'Not found');
}

/* ---------- In the admin ---------- */
export async function threads(request, env, me, path, params) {
  const [id, action] = path.split('/');
  if (id === 'photo') return photo(env, action);
  if (!id) {
    const kind = KINDS.includes(params.get('kind')) ? params.get('kind') : 'message';
    const status = STATUS.includes(params.get('status')) ? params.get('status') : '';
    const before = Number(params.get('after')) || 9999999999;
    const rows = (await env.DB.prepare(`SELECT threads.id, status, name, email, order_name AS "order", topic, unread, updated, (SELECT body FROM posts WHERE thread_id = threads.id ORDER BY id DESC LIMIT 1) AS last,
      (SELECT side FROM posts WHERE thread_id = threads.id ORDER BY id DESC LIMIT 1) AS side FROM threads WHERE kind = ?1 AND (?2 = '' OR status = ?2) AND updated < ?3 ORDER BY updated DESC LIMIT 31`).bind(kind, status, before).all()).results;
    return json({ threads: rows.slice(0, 30).map((r) => ({ ...r, last: (r.last || '').slice(0, 140) })), next: rows.length > 30 ? String(rows[29].updated) : null });
  }
  const thread = await env.DB.prepare('SELECT * FROM threads WHERE id = ?').bind(Number(id) || 0).first();
  if (!thread) throw new Problem(404, 'This conversation isn’t here.');
  if (request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    if (action === 'reply') {
      const words = text(body.body, 4000); const photos = readPhotos(body.photos);
      if (!words && !photos.length) throw new Problem(400, 'Type your answer first.');
      await addPost(env, thread.id, 'studio', me.name, words, photos);
      await note(env, me.name, `Answered ${thread.kind} ${thread.id}`);
    } else if (action === 'edit') {
      const status = STATUS.includes(body.status) ? body.status : thread.status;
      const kind = KINDS.includes(body.kind) ? body.kind : thread.kind;
      await env.DB.prepare('UPDATE threads SET status = ?, kind = ?, note = ?, order_name = ? WHERE id = ?').bind(status, kind, 'note' in body ? text(body.note, 2000) : thread.note, 'order' in body ? text(body.order, 30) : thread.order_name, thread.id).run();
    } else if (action === 'remove') {
      await env.DB.batch(['DELETE FROM photos WHERE thread_id = ?', 'DELETE FROM posts WHERE thread_id = ?', 'DELETE FROM threads WHERE id = ?'].map((sql) => env.DB.prepare(sql).bind(thread.id)));
      await note(env, me.name, `Deleted ${thread.kind} ${thread.id}`);
      return json({ ok: true });
    } else throw new Problem(404, 'Not found');
  } else if (thread.unread) await env.DB.prepare('UPDATE threads SET unread = 0 WHERE id = ?').bind(thread.id).run();
  const t = await env.DB.prepare('SELECT * FROM threads WHERE id = ?').bind(thread.id).first();
  return json({ id: t.id, link: t.link, kind: t.kind, status: t.status, name: t.name, email: t.email, phone: t.phone, customer: t.customer_id, order: t.order_name, topic: t.topic, note: t.note, at: t.created, posts: await posts(env, t.id) });
}

const REVIEW = { name: 'Marahuyo review', type: 'marahuyo_review', displayNameKey: 'name', access: { storefront: 'PUBLIC_READ' }, fieldDefinitions: [
  ['name', 'Name', 'single_line_text_field'], ['quote', 'Review', 'multi_line_text_field'], ['rating', 'Stars', 'number_integer'], ['keepsake', 'Keepsake', 'single_line_text_field'],
  ['occasion', 'Occasion', 'single_line_text_field'], ['photo', 'Photo', 'file_reference'], ['featured', 'Show in the big slider', 'boolean'],
].map(([key, name, type]) => ({ key, name, type })) };

/** Reviews wait here until the owner says yes. A yes puts them on the shop as they were written; nothing in them can be changed. */
export async function reviews(request, env, me, path, params) {
  const [id, action] = path.split('/');
  if (!id) {
    const status = ['waiting', 'shown', 'hidden'].includes(params.get('status')) ? params.get('status') : 'waiting';
    return json({ reviews: (await env.DB.prepare('SELECT id, status, name, email, rating, keepsake, occasion, quote, created FROM reviews WHERE status = ? ORDER BY id DESC LIMIT 100').bind(status).all()).results, next: null });
  }
  const review = await env.DB.prepare('SELECT * FROM reviews WHERE id = ?').bind(Number(id) || 0).first();
  if (!review || request.method !== 'POST') throw new Problem(404, 'This review isn’t here.');
  const body = await request.json().catch(() => ({}));
  if (action === 'show') {
    if (review.entry_id) throw new Problem(409, 'This review is already on the shop.');
    const { metaobjectDefinitionByType: ready } = await gql(env, 'query ReviewKind { metaobjectDefinitionByType(type: "marahuyo_review") { id } }');
    if (!ready) await gql(env, 'mutation MakeReviewKind($d: MetaobjectDefinitionCreateInput!) { metaobjectDefinitionCreate(definition: $d) { metaobjectDefinition { id } userErrors { field message } } }', { d: REVIEW });
    const fields = { name: review.name, quote: review.quote, rating: String(review.rating), keepsake: review.keepsake, occasion: review.occasion, featured: String(Boolean(body.featured)) };
    const { metaobjectCreate: made } = await gql(env, 'mutation Entry($m: MetaobjectCreateInput!) { metaobjectCreate(metaobject: $m) { metaobject { id } userErrors { field message } } }',
      { m: { type: 'marahuyo_review', fields: Object.entries(fields).filter(([, v]) => v).map(([key, value]) => ({ key, value })) } });
    await env.DB.prepare("UPDATE reviews SET status = 'shown', entry_id = ? WHERE id = ?").bind(made.metaobject.id, review.id).run();
  } else if (action === 'hide') {
    if (review.entry_id) await gql(env, 'mutation EntryOff($id: ID!) { metaobjectDelete(id: $id) { deletedId userErrors { field message } } }', { id: review.entry_id });
    await env.DB.prepare("UPDATE reviews SET status = 'hidden', entry_id = NULL WHERE id = ?").bind(review.id).run();
  } else throw new Problem(404, 'Not found');
  await note(env, me.name, `${action === 'show' ? 'Put on the shop' : 'Hid'} the review of ${review.name}`);
  return json({ ok: true });
}

/* ---------- Things the owner can change in Settings ---------- */
const DEFAULTS = {
  couriers: [{ name: 'J&T Express', url: '' }, { name: 'LBC', url: '' }],
  replies: [
    { title: 'Got your message', text: 'Hi {name}! Thank you for your message. We’re checking it now and will answer you here within the day.' },
    { title: 'Sorry, we’ll fix it', text: 'Hi {name}, we’re so sorry this happened. Please send us a clear photo of the item and the box so we can fix it for you.' },
    { title: 'On the way', text: 'Hi {name}! Your order is on its way. You can follow it on our Track my order page.' },
  ],
  links: [{ name: 'Shopify Inbox', url: 'https://admin.shopify.com/store/marahuyostudioph/apps/inbox' }, { name: 'Facebook and Instagram', url: 'https://business.facebook.com/latest/inbox' }, { name: 'TikTok', url: 'https://www.tiktok.com/messages' }],
  prefix: 'MV',
};
const isWeb = (value) => /^https:\/\/[^\s"'<>]+$/.test(value);

export async function settings(request, env, me) {
  if (request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const rows = (list, make) => (Array.isArray(list) ? list : []).slice(0, 30).map(make).filter(Boolean);
    const clean = {
      couriers: rows(body.couriers, (c) => { const name = text(c.name, 60); const url = text(c.url, 300); if (url && !isWeb(url)) throw new Problem(400, `The tracking page of ${name} must start with https://`); return name && { name, url }; }),
      replies: rows(body.replies, (r) => { const title = text(r.title, 60); const words = text(r.text, 2000); return title && words && { title, text: words }; }),
      links: rows(body.links, (l) => { const name = text(l.name, 60); const url = text(l.url, 300); if (url && !isWeb(url)) throw new Problem(400, `The link of ${name} must start with https://`); return name && url && { name, url }; }),
      prefix: text(body.prefix, 12).toUpperCase().replace(/[^A-Z0-9]/g, ''),
    };
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('studio', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(JSON.stringify(clean)).run();
    await note(env, me.name, 'Changed the settings');
  }
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'studio'").first();
  return json({ ...DEFAULTS, ...(row ? JSON.parse(row.value) : {}) });
}
