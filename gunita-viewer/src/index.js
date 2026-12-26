// Gunita memory pages: one private page, one QR and one set of scannable photos per order.
//   handleGunita(request, env, ctx, { admin, staff }) answers /g/*, /media/*, /api/gunita/* and
//   /api/admin/gunita/*, and returns null for every other path.
// Needs env.DB (D1). env.MEDIA (R2) can be missing: everything but uploads and playback still works.
// Optional settings: GUNITA_SECRET, GUNITA_LINK ("https://.../g/{token}"), GUNITA_HELP_URL.
import { ensure, batchOut, itemsOf, THEMES, LAYOUTS, PRODUCTS, SOURCES } from './store.js';
import { newId, newToken, newCode, seal, unseal, sameText, makePass, checkPass } from './keys.js';
import { page, missingPage } from './page.js';

const MAX_ITEMS = 12, MB = 1024 * 1024;
export const LIMITS = { photo: 15 * MB, video: 50 * MB, targets: 20 * MB };
const TYPES = {
  photo: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' },
  video: { 'video/mp4': 'mp4', 'video/webm': 'webm' },
};
const TRIES = 5, PAUSES = [15, 60, 360, 1440]; // minutes, longer each time the code keeps being wrong

class Problem extends Error { constructor(status, code, message, extra) { super(message); Object.assign(this, { status, code, extra }); } }
const fail = (status, code, message, extra) => { throw new Problem(status, code, message, extra); };
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const now = () => Date.now();

export async function handleGunita(request, env, ctx, { admin = false, staff = null } = {}) {
  const url = new URL(request.url), path = url.pathname.split('/').filter(Boolean).map(safeDecode);
  const isAdmin = path[0] === 'api' && path[1] === 'admin' && path[2] === 'gunita';
  const isPublic = path[0] === 'api' && path[1] === 'gunita', isPage = path[0] === 'g', isMedia = path[0] === 'media';
  if (!isAdmin && !isPublic && !isPage && !isMedia) return null;
  try {
    if (!env.DB) fail(503, 'no_database', 'The records are not switched on yet.');
    await ensure(env);
    if (isAdmin) return await adminApi(request, env, url, path.slice(3), admin, staff);
    if (isPage) return await showPage(request, env, path);
    if (isMedia) return await showMedia(request, env, url, path);
    return await publicApi(request, env, url, path.slice(2));
  } catch (e) {
    if (!(e instanceof Problem)) console.error('gunita', e);
    if (isPage) return missingPage(e.status || 500);
    return e instanceof Problem ? json({ error: e.code, message: e.message, ...e.extra }, e.status) : json({ error: 'server', message: 'Something went wrong on our side. Please try again.' }, 500);
  }
}
const safeDecode = s => { try { return decodeURIComponent(s); } catch { return s; } };

/* ---------- the customer's side ---------- */

const byToken = (env, token) => /^[0-9a-z]{20}$/.test(token || '') ? env.DB.prepare('SELECT * FROM gunita_batch WHERE token = ?').bind(token).first() : null;
const helpUrl = (env, b) => ['tiktok', 'shopee'].includes(b.source) ? null : env.GUNITA_HELP_URL || null;

async function showPage(request, env, path) {
  if (request.method !== 'GET' && request.method !== 'HEAD') fail(405, 'method', 'Not allowed.');
  const b = path.length === 2 && await byToken(env, path[1]);
  if (!b || b.status === 'draft') fail(404, 'missing', 'This page does not exist.');
  return page(b.token);
}

async function publicApi(request, env, url, [token, action]) {
  const b = await byToken(env, token);
  if (!b || b.status === 'draft') fail(404, 'missing', 'This page does not exist.');
  if (b.status === 'off') return json({ state: 'off', help: helpUrl(env, b) });
  if (!action && request.method === 'GET') {
    if (await checkPass(env, request, b)) return json(await openData(env, b));
    return json({ state: 'locked', wait: waitOf(b), help: helpUrl(env, b) });
  }
  if (request.method !== 'POST') fail(405, 'method', 'Not allowed.');
  const from = request.headers.get('Origin');
  if (from && from !== url.origin) fail(403, 'origin', 'Not allowed.');
  if (action === 'close') return json({ state: 'locked', wait: 0 }, 200, { 'Set-Cookie': await makePass(env, b, url, 0) });
  if (action !== 'open') fail(404, 'missing', 'Not found.');

  const code = String((await body(request)).code ?? '').replace(/\D/g, '');
  if (code.length !== 6) fail(400, 'code', 'The code has six numbers.');
  // Count the try before looking at the code, in one statement, so guesses sent at the same moment can't slip past.
  const t = now(), pause = PAUSES[Math.min(b.locks, PAUSES.length - 1)] * 60000;
  const row = await env.DB.prepare(`UPDATE gunita_batch SET
      tries = CASE WHEN tries + 1 >= ?1 THEN 0 ELSE tries + 1 END,
      locks = CASE WHEN tries + 1 >= ?1 THEN locks + 1 ELSE locks END,
      locked_until = CASE WHEN tries + 1 >= ?1 THEN ?2 ELSE 0 END
    WHERE id = ?3 AND locked_until <= ?4 RETURNING tries, locked_until`).bind(TRIES, t + pause, b.id, t).first();
  if (!row) { const w = await env.DB.prepare('SELECT locked_until FROM gunita_batch WHERE id = ?').bind(b.id).first(); return json({ state: 'locked', error: 'paused', wait: Math.max(1, waitOf(w)), help: helpUrl(env, b) }, 429); }
  const right = await unseal(env, b.code);
  if (!right || !sameText(code, right)) {
    return json({ state: 'locked', error: row.locked_until ? 'paused' : 'wrong', left: row.locked_until ? 0 : TRIES - row.tries, wait: waitOf(row), help: helpUrl(env, b) }, row.locked_until ? 429 : 401);
  }
  await env.DB.prepare('UPDATE gunita_batch SET tries = 0, locks = 0, locked_until = 0, opens = opens + 1, last_open = ? WHERE id = ?').bind(t, b.id).run();
  return json(await openData(env, b), 200, { 'Set-Cookie': await makePass(env, b, url) });
}
const waitOf = b => Math.max(0, Math.ceil(((b?.locked_until || 0) - now()) / 1000));

async function openData(env, b) {
  const all = (await itemsOf(env, b.id)).filter(i => i.photo_key), m = `/media/${b.token}`;
  const order = b.targets_key ? JSON.parse(b.targets_items) : [];
  return {
    state: 'open', title: b.title, for_name: b.for_name, from_name: b.from_name, note: b.note, theme: b.theme, layout: b.layout, product: b.product,
    help: helpUrl(env, b), cover: b.cover, storage: !!env.MEDIA,
    targets: b.targets_key ? `${m}/targets?v=${tail(b.targets_key)}` : null, order,
    items: all.map(i => ({
      id: i.id, title: i.title, caption: i.caption, w: i.photo_w, h: i.photo_h, photo: `${m}/${i.id}/photo?v=${tail(i.photo_key)}`,
      video: i.video_key ? `${m}/${i.id}/video?v=${tail(i.video_key)}` : null, vw: i.video_w, vh: i.video_h, dur: i.dur, size: i.video_size,
    })),
  };
}
const tail = key => key.split('/').pop().split('.')[0].slice(0, 8);

async function showMedia(request, env, url, [, token, a, kind]) {
  if (request.method !== 'GET' && request.method !== 'HEAD') fail(405, 'method', 'Not allowed.');
  const b = await byToken(env, token);
  if (!b || b.status !== 'ready') fail(404, 'missing', 'Not found.');
  if (!await checkPass(env, request, b)) fail(403, 'locked', 'Unlock this page first.');
  if (a === 'targets') return sendFile(request, env, b.targets_key);
  const i = await env.DB.prepare('SELECT * FROM gunita_item WHERE id = ? AND batch_id = ?').bind(a || '', b.id).first();
  if (!i || !['photo', 'video'].includes(kind)) fail(404, 'missing', 'Not found.');
  return sendFile(request, env, i[kind + '_key'], url.searchParams.has('save') ? fileName(i, kind) : null);
}
const fileName = (i, kind) => `${(i.title || 'Gunita').normalize('NFKD').replace(/[^\w ]+/g, '').trim() || 'Gunita'}.${i[kind + '_key'].split('.').pop()}`;

async function sendFile(request, env, key, saveAs) {
  if (!env.MEDIA) fail(503, 'no_storage', 'Video storage is not switched on yet.');
  if (!key) fail(404, 'missing', 'Not found.');
  const head = await env.MEDIA.head(key);
  if (!head) fail(404, 'missing', 'Not found.');
  const size = head.size, h = new Headers({
    'Content-Type': head.httpMetadata?.contentType || 'application/octet-stream', 'Accept-Ranges': 'bytes', ETag: head.httpEtag,
    'Cache-Control': 'private, max-age=604800', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  if (saveAs) h.set('Content-Disposition', `attachment; filename="${saveAs}"`);
  if (request.headers.get('If-None-Match') === head.httpEtag) return new Response(null, { status: 304, headers: h });
  let from = 0, to = size - 1, status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
  if (m && (m[1] || m[2])) {
    if (m[1]) { from = +m[1]; if (m[2]) to = Math.min(to, +m[2]); } else from = Math.max(0, size - +m[2]);
    if (from > to || from >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    status = 206; h.set('Content-Range', `bytes ${from}-${to}/${size}`);
  }
  h.set('Content-Length', String(to - from + 1));
  if (request.method === 'HEAD') return new Response(null, { status, headers: h });
  const obj = await env.MEDIA.get(key, status === 206 ? { range: { offset: from, length: to - from + 1 } } : undefined);
  if (!obj) fail(404, 'missing', 'Not found.');
  return new Response(obj.body, { status, headers: h });
}

/* ---------- the owner's side ---------- */

async function body(request) { try { const b = await request.json(); return b && typeof b === 'object' ? b : {}; } catch { fail(400, 'json', 'That request could not be read.'); } }
const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const pick = (v, list, name) => list.includes(v) ? v : fail(400, name, `Unknown ${name}.`);
const FIELDS = {
  order_ref: v => text(v, 60), title: v => text(v, 80), for_name: v => text(v, 60), from_name: v => text(v, 60), note: v => text(v, 900),
  source: v => pick(v, SOURCES, 'source'), product: v => pick(v, PRODUCTS, 'product'), theme: v => pick(v, THEMES, 'theme'), layout: v => pick(v, LAYOUTS, 'layout'), cover: v => text(v, 40),
};

async function adminApi(request, env, url, path, admin, staff) {
  if (!admin) fail(401, 'signin', 'Please sign in first.');
  const M = request.method, write = M !== 'GET' && M !== 'HEAD', db = env.DB, who = text(staff?.name || staff?.id || '', 60);
  if (write && request.headers.get('X-MH') !== '1') fail(403, 'header', 'Not allowed.');
  const [root, id, sub, itemId, kind] = path;
  if (!root && M === 'GET') return json({ storage: !!env.MEDIA, permanent: !!env.GUNITA_LINK, limits: LIMITS, max_items: MAX_ITEMS, themes: THEMES, layouts: LAYOUTS, products: PRODUCTS, sources: SOURCES });
  if (root !== 'batches') fail(404, 'missing', 'Not found.');
  const out = async bid => { const b = await db.prepare('SELECT * FROM gunita_batch WHERE id = ?').bind(bid).first(); return batchOut(env, url, b, await itemsOf(env, bid)); };

  if (!id) {
    if (M === 'GET') {
      const q = text(url.searchParams.get('q'), 60).replace(/[\\%_]/g, c => '\\' + c), like = `%${q}%`;
      const { results } = await db.prepare(`SELECT b.id, b.order_ref, b.source, b.product, b.title, b.for_name, b.status, b.paid_at, b.paid_by, b.opens, b.last_open, b.created_at, b.updated_at,
          (SELECT COUNT(*) FROM gunita_item i WHERE i.batch_id = b.id) AS photos, (SELECT COUNT(*) FROM gunita_item i WHERE i.batch_id = b.id AND i.video_key IS NOT NULL) AS videos
        FROM gunita_batch b WHERE ?1 = '%%' OR b.order_ref LIKE ?1 ESCAPE '\\' OR b.title LIKE ?1 ESCAPE '\\' OR b.for_name LIKE ?1 ESCAPE '\\' ORDER BY b.created_at DESC LIMIT 200`).bind(like).all();
      return json({ batches: results });
    }
    if (M === 'POST') {
      const d = await body(request), v = { order_ref: '', source: 'chat', product: 'gunita', title: '', for_name: '', from_name: '', note: '', theme: 'gabi', layout: 'hanay' };
      for (const k in v) if (d[k] != null) v[k] = FIELDS[k](d[k]);
      if (!v.order_ref) fail(400, 'order_ref', 'Type the order number first.');
      const bid = newId();
      const done = await db.prepare(`INSERT INTO gunita_batch (id, order_ref, source, product, title, for_name, from_name, note, theme, layout, status, code_ver, created_at, updated_at, updated_by)
        SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,'draft',0,?11,?11,?12 WHERE NOT EXISTS (SELECT 1 FROM gunita_batch WHERE order_ref = ?2 COLLATE NOCASE AND product = ?4)`)
        .bind(bid, v.order_ref, v.source, v.product, v.title, v.for_name, v.from_name, v.note, v.theme, v.layout, now(), who).run();
      if (!done.meta.changes) { const old = await db.prepare('SELECT id FROM gunita_batch WHERE order_ref = ? COLLATE NOCASE AND product = ?').bind(v.order_ref, v.product).first(); fail(409, 'exists', 'This order already has a memory page.', { id: old?.id }); }
      return json(await out(bid), 201);
    }
    fail(405, 'method', 'Not allowed.');
  }

  const b = await db.prepare('SELECT * FROM gunita_batch WHERE id = ?').bind(id).first();
  if (!b) fail(404, 'missing', 'This page was not found. It may have been deleted.');
  const set = (cols) => { const all = { ...cols, updated_at: now(), updated_by: who }, k = Object.keys(all); return db.prepare(`UPDATE gunita_batch SET ${k.map(c => c + ' = ?').join(', ')} WHERE id = ?`).bind(...k.map(c => all[c]), id).run(); };

  if (!sub) {
    if (M === 'GET') return json(await out(id));
    if (M === 'PATCH') {
      const d = await body(request), c = {};
      for (const k in FIELDS) if (k in d) c[k] = FIELDS[k](d[k]);
      if ('order_ref' in c && !c.order_ref) fail(400, 'order_ref', 'The order number can\'t be empty.');
      if ('order_ref' in c || 'product' in c) {
        const o = await db.prepare('SELECT id FROM gunita_batch WHERE order_ref = ? COLLATE NOCASE AND product = ? AND id <> ?').bind(c.order_ref ?? b.order_ref, c.product ?? b.product, id).first();
        if (o) fail(409, 'exists', 'Another memory page already uses this order number.', { id: o.id });
      }
      if (Object.keys(c).length) await set(c);
      return json(await out(id));
    }
    if (M === 'DELETE') {
      const keys = (await itemsOf(env, id)).flatMap(i => [i.photo_key, i.video_key]).concat(b.targets_key).filter(Boolean);
      if (keys.length && !env.MEDIA) fail(503, 'no_storage', 'Video storage is not switched on, so its files can\'t be removed yet.');
      if (keys.length) await env.MEDIA.delete(keys);
      await db.batch([db.prepare('DELETE FROM gunita_item WHERE batch_id = ?').bind(id), db.prepare('DELETE FROM gunita_batch WHERE id = ?').bind(id)]);
      return json({ deleted: true });
    }
    fail(405, 'method', 'Not allowed.');
  }

  if (M === 'POST' && !itemId) {
    if (sub === 'paid') {
      const d = await body(request), at = d.paid_at ? +new Date(d.paid_at) : now();
      if (!Number.isFinite(at)) fail(400, 'paid_at', 'That payment date could not be read.');
      if (!b.paid_at) await set({ paid_at: at, paid_by: d.paid_by === 'shopify' ? 'shopify' : 'hand' });
      return json(await out(id));
    }
    if (sub === 'unpaid') {
      if (b.token) fail(409, 'has_qr', 'The QR code already exists. Switch the page off instead.');
      await set({ paid_at: null, paid_by: null }); return json(await out(id));
    }
    if (sub === 'publish') {
      if (b.status !== 'draft') return json(await out(id));
      if (!b.paid_at) fail(402, 'unpaid', 'The QR code is made only after full payment. Mark this order as paid first.');
      const items = await itemsOf(env, id);
      if (!items.length) fail(409, 'empty', 'Add at least one photo with its video.');
      const gap = items.findIndex(i => !i.photo_key || !i.video_key);
      if (gap >= 0) fail(409, 'gap', `Photo ${gap + 1} still needs its ${items[gap].photo_key ? 'video' : 'picture'}.`);
      if (!b.targets_key) fail(409, 'targets', 'The photos are not prepared for scanning yet.');
      const code = await seal(env, newCode());
      await db.prepare("UPDATE gunita_batch SET token = ?, code = ?, code_ver = code_ver + 1, status = 'ready', updated_at = ?, updated_by = ? WHERE id = ? AND token IS NULL AND paid_at IS NOT NULL").bind(newToken(), code, now(), who, id).run();
      return json(await out(id));
    }
    if (sub === 'newcode') {
      if (!b.token) fail(409, 'draft', 'Make the QR code first.');
      await db.prepare('UPDATE gunita_batch SET code = ?, code_ver = code_ver + 1, tries = 0, locks = 0, locked_until = 0, updated_at = ?, updated_by = ? WHERE id = ?').bind(await seal(env, newCode()), now(), who, id).run();
      return json(await out(id));
    }
    if (sub === 'unpause') { await set({ tries: 0, locks: 0, locked_until: 0 }); return json(await out(id)); }
    if (sub === 'off' || sub === 'on') {
      if (!b.token) fail(409, 'draft', 'Make the QR code first.');
      await set({ status: sub === 'on' ? 'ready' : 'off' }); return json(await out(id));
    }
    if (sub === 'order') {
      const ids = (await body(request)).items, have = (await itemsOf(env, id)).map(i => i.id);
      if (!Array.isArray(ids) || ids.length !== have.length || new Set(ids).size !== have.length || !have.every(x => ids.includes(x))) fail(400, 'order', 'The photo list has changed. Please try again.');
      await db.batch(ids.map((x, n) => db.prepare('UPDATE gunita_item SET pos = ? WHERE id = ? AND batch_id = ?').bind(n, x, id)));
      return json(await out(id));
    }
    if (sub === 'items') {
      const d = await body(request), iid = newId();
      const r = await db.prepare(`INSERT INTO gunita_item (id, batch_id, pos, title, caption) SELECT ?1, ?2, (SELECT COALESCE(MAX(pos), -1) + 1 FROM gunita_item WHERE batch_id = ?2), ?3, ?4
        WHERE (SELECT COUNT(*) FROM gunita_item WHERE batch_id = ?2) < ?5`).bind(iid, id, text(d.title, 60), text(d.caption, 200), MAX_ITEMS).run();
      if (!r.meta.changes) fail(409, 'full', `One page holds up to ${MAX_ITEMS} photos.`);
      return json({ item: iid, ...await out(id) }, 201);
    }
  }

  if (sub === 'targets') {
    if (M === 'GET') return sendFile(request, env, b.targets_key);
    if (M !== 'PUT') fail(405, 'method', 'Not allowed.');
    // The scanner file must match the photos that are saved now, or the wrong video could play.
    const say = url.searchParams.get('photos') || '', live = (await itemsOf(env, id)).filter(i => i.photo_key).map(i => `${i.id}:${tail(i.photo_key)}`);
    const given = say.split(',').filter(Boolean);
    if (!given.length || given.length !== live.length || !live.every(x => given.includes(x))) fail(409, 'stale', 'The photos changed while they were being prepared. Please prepare them again.');
    const key = await save(request, env, id, 'targets', 'mind', 'application/octet-stream');
    await set({ targets_key: key, targets_items: JSON.stringify(given.map(x => x.split(':')[0])) });
    if (b.targets_key) await env.MEDIA.delete(b.targets_key);
    return json(await out(id));
  }

  if (sub === 'items' && itemId) {
    const i = await db.prepare('SELECT * FROM gunita_item WHERE id = ? AND batch_id = ?').bind(itemId, id).first();
    if (!i) fail(404, 'missing', 'That photo was not found.');
    const dropTargets = async () => { if (b.targets_key) { await set({ targets_key: null, targets_items: null }); if (env.MEDIA) await env.MEDIA.delete(b.targets_key); } };
    if (!kind) {
      if (M === 'PATCH') {
        const d = await body(request), c = {};
        if ('title' in d) c.title = text(d.title, 60);
        if ('caption' in d) c.caption = text(d.caption, 200);
        if ('score' in d) c.score = Math.max(0, Math.min(100, Math.round(+d.score) || 0));
        const k = Object.keys(c);
        if (k.length) await db.prepare(`UPDATE gunita_item SET ${k.map(x => x + ' = ?').join(', ')} WHERE id = ?`).bind(...k.map(x => c[x]), itemId).run();
        return json(await out(id));
      }
      if (M === 'DELETE') {
        if (b.token && (await itemsOf(env, id)).length === 1) fail(409, 'last', 'A page with a QR code needs at least one photo.');
        const keys = [i.photo_key, i.video_key].filter(Boolean);
        if (keys.length && !env.MEDIA) fail(503, 'no_storage', 'Video storage is not switched on yet.');
        await db.prepare('DELETE FROM gunita_item WHERE id = ?').bind(itemId).run();
        if (i.photo_key) await dropTargets();
        if (keys.length) await env.MEDIA.delete(keys);
        return json(await out(id));
      }
    }
    if (kind === 'photo' || kind === 'video') {
      if (M === 'GET') return sendFile(request, env, i[kind + '_key']);
      if (M === 'PUT') {
        const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase(), ext = TYPES[kind][type];
        if (!ext) fail(415, 'type', kind === 'photo' ? 'Use a JPG, PNG or WebP picture.' : 'Use an MP4 video.');
        const n = (k, max) => Math.max(0, Math.min(max, +url.searchParams.get(k) || 0));
        const key = await save(request, env, id, kind, ext, type);
        if (kind === 'photo') { await db.prepare('UPDATE gunita_item SET photo_key = ?, photo_w = ?, photo_h = ?, score = NULL WHERE id = ?').bind(key, Math.round(n('w', 20000)), Math.round(n('h', 20000)), itemId).run(); await dropTargets(); }
        else await db.prepare('UPDATE gunita_item SET video_key = ?, video_w = ?, video_h = ?, dur = ?, video_size = ? WHERE id = ?').bind(key, Math.round(n('w', 20000)), Math.round(n('h', 20000)), n('dur', 3600), +request.headers.get('Content-Length'), itemId).run();
        if (i[kind + '_key']) await env.MEDIA.delete(i[kind + '_key']);
        await set({});
        return json(await out(id));
      }
    }
  }
  fail(404, 'missing', 'Not found.');
}

async function save(request, env, batchId, kind, ext, type) {
  if (!env.MEDIA) fail(503, 'no_storage', 'Video storage is not switched on yet.');
  const size = +request.headers.get('Content-Length');
  if (!size || !request.body) fail(411, 'size', 'The file came through empty. Please choose it again.');
  if (size > LIMITS[kind]) fail(413, 'big', `That file is too big. The limit is ${LIMITS[kind] / MB} MB.`);
  const key = `gunita/${batchId}/${newToken()}.${ext}`;
  await env.MEDIA.put(key, request.body, { httpMetadata: { contentType: type } });
  return key;
}
