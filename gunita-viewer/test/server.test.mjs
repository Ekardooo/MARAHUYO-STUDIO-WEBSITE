import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start, KEY } from './server.mjs';
let S; before(async () => { S = await start(8791); }); after(() => S?.stop());
const J = 'application/json', bytes = n => Uint8Array.from({ length: n }, (_, i) => i % 251);
const open = (token, code, h = {}) => fetch(`${S.base}/api/gunita/${token}/open`, { method: 'POST', headers: { 'Content-Type': J, ...h }, body: JSON.stringify({ code }) });
const cookieOf = r => r.headers.get('set-cookie')?.split(';')[0];
async function draft(ref, files = 1) {
  const { data: b, status } = await S.admin('/batches', { method: 'POST', json: { order_ref: ref, title: 'Para kay Ana', note: 'Hi <b>', source: 'tiktok' } }); assert.equal(status, 201);
  let d = b;
  for (let i = 0; i < files; i++) {
    const r = await S.admin(`/batches/${b.id}/items`, { method: 'POST', json: { title: `Photo ${i}` } }), it = r.data.item;
    await S.admin(`/batches/${b.id}/items/${it}/photo?w=900&h=1200`, { method: 'PUT', body: bytes(500 + i), headers: { 'Content-Type': 'image/jpeg' } });
    d = (await S.admin(`/batches/${b.id}/items/${it}/video?w=720&h=960&dur=9.5`, { method: 'PUT', body: bytes(5000 + i), headers: { 'Content-Type': 'video/mp4' } })).data;
  }
  return d;
}
const prepare = d => S.admin(`/batches/${d.id}/targets?photos=${d.items.map(i => `${i.id}:${i.photo.v}`).join(',')}`, { method: 'PUT', body: bytes(300) });
async function ready(ref, files = 1) { const d = await draft(ref, files); await prepare(d); await S.admin(`/batches/${d.id}/paid`, { method: 'POST', json: {} }); const r = await S.admin(`/batches/${d.id}/publish`, { method: 'POST' }); assert.equal(r.status, 200, JSON.stringify(r.data)); return { ...r.data, token: r.data.open_path.slice(3) }; }

test('the owner side is closed to everyone else', async () => {
  assert.equal((await fetch(S.base + '/api/admin/gunita/batches')).status, 401);
  assert.equal((await fetch(S.base + '/api/admin/gunita/batches', { method: 'POST', headers: { Authorization: `Bearer ${KEY}` }, body: '{}' })).status, 403);
});
test('no QR before full payment, and none with a missing part', async () => {
  const d = await draft('A-1');
  const pub = () => S.admin(`/batches/${d.id}/publish`, { method: 'POST' });
  let r = await pub(); assert.equal(r.status, 402); assert.equal(r.data.error, 'unpaid');
  await S.admin(`/batches/${d.id}/paid`, { method: 'POST', json: { paid_by: 'shopify', paid_at: '2026-12-26T01:00:00Z' } });
  r = await pub(); assert.equal(r.data.error, 'targets');
  await prepare(d); r = await pub(); assert.equal(r.status, 200);
  assert.match(r.data.link, /\/g\/[0-9a-z]{20}$/); assert.match(r.data.code, /^\d{6}$/); assert.equal(r.data.paid_by, 'shopify'); assert.equal(r.data.permanent, false);
  const again = await pub(); assert.equal(again.data.link, r.data.link); assert.equal(again.data.code, r.data.code);
  assert.equal((await S.admin(`/batches/${d.id}/unpaid`, { method: 'POST' })).status, 409);
});
test('one page per order', async () => {
  const d = await draft('Dup-1', 0), r = await S.admin('/batches', { method: 'POST', json: { order_ref: 'dup-1' } });
  assert.equal(r.status, 409); assert.equal(r.data.id, d.id);
  const l = await S.admin('/batches?q=dup'); assert.equal(l.data.batches.length, 1);
});
test('the page tells a stranger nothing', async () => {
  const b = await ready('L-1');
  const p = await fetch(`${S.base}/g/${b.token}`), html = await p.text(); assert.equal(p.status, 200); assert.ok(!html.includes('Ana')); assert.match(p.headers.get('x-robots-tag'), /noindex/);
  const j = await (await fetch(`${S.base}/api/gunita/${b.token}`)).json(); assert.deepEqual(Object.keys(j).sort(), ['help', 'state', 'wait']);
  assert.equal((await fetch(`${S.base}/media/${b.token}/${b.items[0].id}/video`)).status, 403);
  assert.equal((await fetch(`${S.base}/media/${b.token}/targets`)).status, 403);
  assert.equal((await fetch(`${S.base}/g/00000000000000000000`)).status, 404);
});
test('the right code opens it, and only that order', async () => {
  const a = await ready('C-1', 2), z = await ready('C-2');
  const r = await open(a.token, a.code), c = cookieOf(r), d = await r.json();
  assert.equal(r.status, 200); assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/); assert.equal(d.title, 'Para kay Ana'); assert.equal(d.items.length, 2); assert.equal(d.order.length, 2); assert.equal(d.help, null);
  const h = { Cookie: c };
  assert.equal((await (await fetch(`${S.base}/api/gunita/${a.token}`, { headers: h })).json()).state, 'open');
  const v = await fetch(S.base + d.items[0].video, { headers: h }); assert.equal(v.status, 200); assert.equal((await v.arrayBuffer()).byteLength, 5000); assert.match(v.headers.get('cache-control'), /private/);
  for (const [range, status, len, cr] of [['bytes=0-1', 206, 2, 'bytes 0-1/5000'], ['bytes=4990-', 206, 10, 'bytes 4990-4999/5000'], ['bytes=-7', 206, 7, 'bytes 4993-4999/5000'], ['bytes=100-99999', 206, 4900, 'bytes 100-4999/5000'], ['bytes=5000-', 416, 0, 'bytes */5000']]) {
    const x = await fetch(S.base + d.items[0].video, { headers: { ...h, Range: range } }), buf = new Uint8Array(await x.arrayBuffer());
    assert.equal(x.status, status, range); assert.equal(buf.length, len, range); assert.equal(x.headers.get('content-range'), cr);
    if (status === 206) assert.equal(buf[0], +cr.match(/\d+/)[0] % 251);
  }
  const bv = z.items[0].id;
  assert.equal((await fetch(`${S.base}/media/${z.token}/${bv}/video`, { headers: h })).status, 403);
  assert.equal((await fetch(`${S.base}/media/${a.token}/${bv}/video`, { headers: h })).status, 404);
  assert.equal((await fetch(`${S.base}/api/gunita/${a.token}`, { headers: { Cookie: c.slice(0, -3) + 'abc' } }).then(x => x.json())).state, 'locked');
  const n = await S.admin(`/batches/${a.id}/newcode`, { method: 'POST' }); assert.notEqual(n.data.code, a.code); assert.equal(n.data.link, a.link);
  assert.equal((await fetch(S.base + d.items[0].video, { headers: h })).status, 403, 'a new code signs old phones out');
  const c2 = cookieOf(await open(a.token, n.data.code));
  await S.admin(`/batches/${a.id}/off`, { method: 'POST' });
  assert.equal((await fetch(S.base + d.items[0].video, { headers: { Cookie: c2 } })).status, 404);
  assert.equal((await (await fetch(`${S.base}/api/gunita/${a.token}`, { headers: { Cookie: c2 } })).json()).state, 'off');
});
test('five wrong codes pause it, even when sent all at once', async () => {
  const b = await ready('P-1'), bad = b.code === '111112' ? '111113' : '111112';
  const pass = cookieOf(await open(b.token, b.code));
  const rs = await Promise.all(Array.from({ length: 12 }, () => open(b.token, bad))); const n = rs.map(r => r.status);
  assert.equal(n.filter(s => s === 401).length, 4, n.join()); assert.equal(n.filter(s => s === 429).length, 8);
  const r = await open(b.token, b.code), j = await r.json(); assert.equal(r.status, 429); assert.ok(j.wait > 800 && j.wait <= 900);
  assert.equal((await fetch(`${S.base}/api/gunita/${b.token}`, { headers: { Cookie: pass } }).then(x => x.json())).state, 'open', 'a phone that is already in stays in');
  await S.admin(`/batches/${b.id}/unpause`, { method: 'POST' }); assert.equal((await open(b.token, b.code)).status, 200);
  assert.equal((await open(b.token, b.code, { Origin: 'https://other.example' })).status, 403);
});
test('changing photos keeps the scanner file honest', async () => {
  const d = await draft('T-1', 2);
  assert.equal((await S.admin(`/batches/${d.id}/targets?photos=${d.items[0].id}:${d.items[0].photo.v}`, { method: 'PUT', body: bytes(9) })).status, 409);
  let r = await prepare(d); assert.equal(r.data.scannable, true);
  r = await S.admin(`/batches/${d.id}/items/${d.items[0].id}/photo?w=5&h=5`, { method: 'PUT', body: bytes(50), headers: { 'Content-Type': 'image/png' } }); assert.equal(r.data.scannable, false);
  assert.equal((await prepare(d)).status, 409, 'old photos are refused');
  assert.equal((await prepare(r.data)).status, 200);
  const o = await S.admin(`/batches/${d.id}/order`, { method: 'POST', json: { items: [d.items[1].id, d.items[0].id] } }); assert.equal(o.data.items[0].id, d.items[1].id); assert.equal(o.data.scannable, true);
  r = await S.admin(`/batches/${d.id}/items/${d.items[0].id}`, { method: 'DELETE' }); assert.equal(r.data.items.length, 1); assert.equal(r.data.scannable, false);
  assert.equal((await S.admin(`/batches/${d.id}`, { method: 'DELETE' })).data.deleted, true); assert.equal((await S.admin(`/batches/${d.id}`)).status, 404);
});
test('files of the wrong kind or size are refused in plain words', async () => {
  const d = await draft('F-1'), u = `/batches/${d.id}/items/${d.items[0].id}`;
  assert.equal((await S.admin(u + '/video', { method: 'PUT', body: bytes(9), headers: { 'Content-Type': 'video/quicktime' } })).status, 415);
  assert.equal((await S.admin(u + '/photo', { method: 'PUT', body: new Uint8Array(15 * 1048576 + 1), headers: { 'Content-Type': 'image/jpeg' } })).status, 413);
  assert.equal((await S.admin(`/batches/${d.id}`, { method: 'PATCH', json: { theme: 'pink' } })).status, 400);
  const e = await S.admin(`/batches/${d.id}`, { method: 'PATCH', json: { theme: 'ginto', layout: 'kuwento', note: 'x'.repeat(2000) } }); assert.equal(e.data.theme, 'ginto'); assert.equal(e.data.note.length, 900);
});
