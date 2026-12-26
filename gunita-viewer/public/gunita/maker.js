// The Gunita tab of the admin website: mountMaker(element, { api, headers, prefill })
import { icon, fx } from './icons.js';
import { compile, makeScanner, shrink, preload } from './scanner.js';
import { squareTo } from './warp.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), MB = 1048576;
const SOURCE = { shop: 'Website', chat: 'Messenger or chat', tiktok: 'TikTok Shop', shopee: 'Shopee', other: 'Other' }, PRODUCT = { gunita: 'Gunita', pahina: 'Pahina' };
const STATUS = { draft: 'Being made', ready: 'Ready to scan', off: 'Switched off' }, THEME = { gabi: 'Gabi, night', umaga: 'Umaga, morning', ginto: 'Ginto, gold' }, LAYOUT = { hanay: 'One by one', parisukat: 'Grid', kuwento: 'Story line' };
const day = t => new Date(t).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });
const opts = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('');
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('picture')); i.src = src; });

export function mountMaker(root, { api = '/api/admin/gunita', headers = {}, prefill = null } = {}) {
  if (!document.querySelector('link[data-mhg]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('maker.css', import.meta.url).href; l.dataset.mhg = ''; document.head.append(l); }
  const el = document.createElement('div'); el.className = 'mh-gunita'; root.replaceChildren(el);
  const $ = s => el.querySelector(s); let info = null, b = null, view = 0, gone = false;
  const jobs = new Map(); // item id -> { photo, video }: what is happening to it now
  let prep = null;        // { p } while the photos are being prepared for scanning

  const toast = t => { $('.toast')?.remove(); const n = document.createElement('div'); n.className = 'toast'; n.setAttribute('role', 'status'); n.textContent = t; el.append(n); setTimeout(() => n.remove(), 5200); };
  async function call(path, o = {}) {
    let r; try { r = await fetch(api + path, { method: o.method || 'GET', credentials: 'same-origin', headers: { ...headers, ...(o.json ? { 'Content-Type': 'application/json' } : {}) }, body: o.json ? JSON.stringify(o.json) : o.body }); } catch { throw new Error('The internet dropped. Please try again.'); }
    const j = await r.json().catch(() => null); if (!r.ok || !j) throw Object.assign(new Error(j?.message || (r.status === 401 ? 'Please sign in again.' : 'Something went wrong. Please try again.')), { code: j?.error, data: j }); return j;
  }
  const send = (path, file, type, progress) => new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('PUT', api + path); for (const k in headers) x.setRequestHeader(k, headers[k]); x.setRequestHeader('Content-Type', type); x.upload.onprogress = e => e.lengthComputable && progress(e.loaded / e.total); x.onload = () => { let j; try { j = JSON.parse(x.responseText); } catch {} x.status < 300 && j ? ok(j) : no(new Error(j?.message || 'The upload did not finish. Please try again.')); }; x.onerror = () => no(new Error('The internet dropped during the upload. Please try again.')); x.send(file); });
  const guard = f => async (...a) => { try { return await f(...a); } catch (e) { if (!gone) toast(e.message); } };

  /* a second tap confirms anything serious, so there are no surprise pop-ups */
  const sure = (btn, words) => { if (btn.classList.contains('sure')) return true; const was = btn.innerHTML; btn.classList.add('sure'); if (btn.classList.contains('i')) { btn.title = words; toast(words); } else btn.textContent = words; setTimeout(() => { if (btn.isConnected && btn.classList.contains('sure')) { btn.classList.remove('sure'); btn.innerHTML = was; } }, 4500); return false; };
  el.addEventListener('click', e => { const n = e.target.closest('button, a.b'); if (n) fx(n); });

  /* ---------- the list ---------- */
  async function list(q = '') {
    const me = ++view; b = null; prep = null; jobs.clear();
    el.innerHTML = `<div class="in"><div class="head"><h2>Memory pages</h2><button class="b gold" data-new data-fx="add">${icon.add}New memory page</button></div><div data-warn></div><div class="head"><div class="find"><input type="search" placeholder="Find an order or name" aria-label="Find an order or name"></div></div><div class="rows"><p class="note">Loading</p></div></div>`;
    $('[data-new]').onclick = () => make(); const find = $('.find input'); find.value = q; let t; find.oninput = () => { clearTimeout(t); t = setTimeout(() => fill(find.value), 260); };
    const fill = guard(async s => {
      info ||= await call(''); const { batches } = await call('/batches?q=' + encodeURIComponent(s)); if (me !== view || gone || find.value !== s) return;
      $('[data-warn]').innerHTML = info.storage ? '' : '<p class="say">Video storage is not switched on yet. You can write the pages now and add photos and videos once it is on.</p>';
      $('.rows').innerHTML = batches.length ? batches.map(x => `<button data-id="${x.id}"><b>${esc(x.order_ref)}</b><span>${esc(x.title || x.for_name) || PRODUCT[x.product]}</span><span class="note">${x.photos} ${x.photos === 1 ? 'photo' : 'photos'}${x.status === 'draft' ? x.paid_at ? ', paid' : ', not paid yet' : x.opens ? `, opened ${x.opens} ${x.opens === 1 ? 'time' : 'times'}` : ', not opened yet'}</span><span class="chip ${x.status}">${STATUS[x.status]}</span></button>`).join('') : `<div class="empty"><img src="/gunita/img/sun-gold.svg" alt=""><h3>${s ? 'Nothing found' : 'No memory pages yet'}</h3><p>${s ? 'Try another order number or name.' : 'Each paid order gets its own page, QR code and secret number.'}</p></div>`;
    });
    $('.rows').onclick = guard(async e => { const id = e.target.closest('[data-id]')?.dataset.id; if (id) await openOne(id); }); await fill(q);
  }
  function make(p = {}) {
    view++; el.innerHTML = `<form class="in"><div class="head"><h2>New memory page</h2></div><div class="grid"><label>Order number<input name="order_ref" required maxlength="60" value="${esc(p.order_ref)}" placeholder="#1001 or the chat order code"></label><label>Where they ordered<select name="source">${opts(SOURCE, p.source || 'chat')}</select></label><label>Product<select name="product">${opts(PRODUCT, p.product || 'gunita')}</select></label></div><p class="row" data-row></p></form>`;
    const row = $('[data-row]'); row.innerHTML = `<button class="b gold" type="submit" data-fx="add">${icon.add}Make the page</button><button class="b line" type="button" data-back data-fx="back">${icon.back}Back</button>`; row.style.marginTop = '22px'; $('[data-back]').onclick = () => list(); $('input').focus();
    $('form').onsubmit = guard(async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), go = $('[type=submit]'); go.disabled = true; try { b = await call('/batches', { method: 'POST', json: { ...p, ...d } }); if (p.paid_at && p.paid_by) b = await call(`/batches/${b.id}/paid`, { method: 'POST', json: { paid_at: p.paid_at, paid_by: p.paid_by } }); info ||= await call(''); one(); } catch (x) { if (x.code === 'exists') { toast('This order already has a page, so here it is'); return openOne(x.data.id); } throw x; } finally { go.disabled = false; } });
  }
  async function openOne(id) { const me = ++view; info ||= await call(''); const d = await call('/batches/' + id); if (me !== view || gone) return; b = d; one(); }

  /* ---------- one page ---------- */
  function one() {
    view++; el.innerHTML = `<div class="in"><div class="head"><div class="row"><button class="i" data-do="back" data-fx="back" aria-label="Back to the list">${icon.back}</button><h2></h2><span class="chip"></span></div><span class="saved" role="status"></span></div><div data-warn></div>
      <section data-s="items"></section><section data-s="page"></section><section data-s="pay"></section><section data-s="qr"></section><section data-s="more"></section></div><input type="file" data-pick hidden>`;
    if (!info.storage) $('[data-warn]').innerHTML = '<p class="say">Video storage is not switched on yet, so photos and videos can\'t be added. Everything else works.</p>';
    page(); paint(); preload(); if (needsPrep()) prepare();
  }
  function paint() { head(); items(); pay(); qr(); more(); }
  function take(d) { if (b && d.id === b.id && !gone) { b = mine(d); paint(); } }
  // keep words that were typed but not saved yet
  function mine(d) { delete d.item; for (const [k, w] of wait) Object.assign(k === 'page' ? d : d.items.find(i => i.id === k) || {}, w.json); return d; }
  function head() { $('h2').textContent = b.order_ref; const c = $('.head .chip'); c.className = `chip ${b.status}`; c.textContent = STATUS[b.status]; }
  let savedT; const saved = t => { const s = $('.saved'); if (s) { s.textContent = t; clearTimeout(savedT); if (t === 'Saved') savedT = setTimeout(() => { s.textContent = ''; }, 2200); } };

  function items() {
    const n = b.items.length, s = $('[data-s=items]'), typing = document.activeElement, keep = s.contains(typing) && typing.dataset.f ? [typing.closest('[data-item]').dataset.item, typing.dataset.f, typing.value, typing.selectionStart] : null;
    const score = i => i.score == null ? '' : i.score >= 60 ? 'Phones find this photo easily' : i.score >= 30 ? 'Phones can find this photo in good light' : 'This photo is hard to scan. A sharper picture with more detail works better';
    s.innerHTML = `<div class="row"><h3>Photos and videos</h3><span class="note" data-prep></span></div><div class="items">${b.items.map((i, k) => { const j = jobs.get(i.id) || {};
      const slot = (kind, have, words) => `<div class="slot ${have ? 'full' : 'miss'}" data-kind="${kind}">${have ? kind === 'photo' ? `<img src="${have.url}" alt="">` : `<video src="${have.url}#t=0.1" muted playsinline loop preload="metadata"></video>` : ''}<button class="put" data-do="${kind}" data-fx="add" ${j[kind] || !info.storage ? 'disabled' : ''}>${kind === 'photo' ? icon.photo : icon.film}<span>${j[kind] || (have ? 'Change' : words)}</span></button></div>`;
      return `<div class="item" data-item="${i.id}"><div class="tools"><span>${k + 1}</span><span><button class="i" data-do="up" data-fx="up" aria-label="Move earlier" ${k ? '' : 'disabled'}>${icon.up}</button><button class="i" data-do="down" data-fx="down" aria-label="Move later" ${k < n - 1 ? '' : 'disabled'}>${icon.down}</button><button class="i" data-do="drop" data-fx="bin" aria-label="Remove this photo">${icon.bin}</button></span></div>
        <div class="duo">${slot('photo', i.photo, 'Add the printed photo')}${slot('video', i.video, 'Add its video')}</div>${i.video ? `<p class="note">${Math.round(i.video.dur)} seconds, ${(i.video.size / MB).toFixed(1)} MB</p>` : ''}${i.score != null ? `<div><div class="meter"><i data-w="${Math.max(6, i.score)}"></i></div><p class="note">${score(i)}</p></div>` : ''}
        <label>Name<input data-f="title" maxlength="60" value="${esc(i.title)}" placeholder="Our first Christmas"></label><label>Small text under it<input data-f="caption" maxlength="200" value="${esc(i.caption)}"></label></div>`; }).join('')}</div>
      ${n < info.max_items ? `<div class="drop"><button class="b" data-do="many" data-fx="add" ${info.storage ? '' : 'disabled'}>${icon.add}Add photos</button><p class="note">Drop files here or choose several at once. Use the exact picture that goes to print, already cropped. A photo and a video with the same file name pair up by themselves.</p></div>` : ''}`;
    s.querySelectorAll('[data-w]').forEach(x => { x.style.width = x.dataset.w + '%'; }); prepWords();
    if (keep) { const x = s.querySelector(`[data-item="${keep[0]}"] [data-f="${keep[1]}"]`); if (x) { x.value = keep[2]; x.focus(); try { x.setSelectionRange(keep[3], keep[3]); } catch {} } }
    const d = s.querySelector('.drop'); if (d) { d.ondragover = e => { e.preventDefault(); d.classList.add('on'); }; d.ondragleave = () => d.classList.remove('on'); d.ondrop = e => { e.preventDefault(); d.classList.remove('on'); if (info.storage) many([...e.dataTransfer.files]); }; }
    s.querySelectorAll('.slot video').forEach(v => { v.onmouseenter = () => v.play().catch(() => {}); v.onmouseleave = () => v.pause(); });
  }
  const job = (id, kind, t) => { const j = jobs.get(id) || {}; if (t) j[kind] = t; else delete j[kind]; jobs.set(id, j); const span = el.querySelector(`[data-item="${id}"] [data-kind="${kind}"] .put span`); if (span && t) { span.textContent = t; span.parentNode.disabled = true; } };
  const prepWords = () => { const s = $('[data-prep]'); if (s) s.textContent = prep ? `Getting the photos ready to scan, ${Math.round(prep.p * 100)}%` : b.scannable ? 'Ready to scan' : ''; };

  /* photos */
  async function putPhoto(bid, id, file) {
    job(id, 'photo', 'Reading');
    try {
      const url = URL.createObjectURL(file); let im; try { im = await picture(url); } catch { throw new Error(/hei[cf]$/i.test(file.name) ? 'This is an iPhone HEIC picture. Save it as JPG first, then add it again.' : 'This file is not a picture that can be read. Use JPG or PNG.'); }
      if (Math.min(im.naturalWidth, im.naturalHeight) < 500) toast('This picture is small. It may look soft in print and be harder to scan.');
      const c = shrink(im, 1600), blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); URL.revokeObjectURL(url);
      const d = await send(`/batches/${bid}/items/${id}/photo?w=${c.width}&h=${c.height}`, blob, 'image/jpeg', p => job(id, 'photo', `Uploading ${Math.round(p * 100)}%`)); job(id, 'photo'); take(d);
    } finally { job(id, 'photo'); if (b?.id === bid && !gone) items(); }
  }
  /* videos: everything becomes an MP4 that both iPhone and Android can play */
  async function putVideo(bid, id, file) {
    job(id, 'video', 'Reading');
    try {
      const { inspect, convert } = await import('./vendor/video.js'); let v = await inspect(file), out = file;
      if (!v.ok) throw new Error('This file is not a video that can be read. Use MP4 or MOV.');
      const good = v.video === 'avc' && [null, 'aac', 'mp3'].includes(v.audio) && v.type === 'video/mp4' && v.dur <= 31 && file.size <= 40 * MB && Math.min(v.w, v.h) <= 1088;
      if (!good) {
        if (!v.reads) throw new Error(v.video === 'hevc' ? 'This iPhone video type (HEVC) can\'t be read on this computer. On the iPhone, set Settings, Camera, Formats to Most Compatible, or open this page on an iPhone or Mac and add it there.' : 'This computer can\'t read this kind of video. Please save it as a normal MP4 first.');
        if (v.dur > 31) toast('Only the first 30 seconds are kept. To use another part, trim the video before you add it.');
        try { out = await convert(file, { progress: p => job(id, 'video', `Converting ${Math.round(p * 100)}%`) }); } catch (e) { console.error(e); throw new Error('The video could not be converted here. Please try in Chrome on a computer, or save it as MP4 first.'); }
        v = await inspect(out); if (!v.ok) throw new Error('The converted video could not be read. Please try another file.');
      }
      if (out.size > info.limits.video) throw new Error('The video is still over 50 MB. Please trim it and add it again.');
      const d = await send(`/batches/${bid}/items/${id}/video?w=${v.w}&h=${v.h}&dur=${v.dur.toFixed(2)}`, out, 'video/mp4', p => job(id, 'video', `Uploading ${Math.round(p * 100)}%`)); job(id, 'video'); take(d);
    } finally { job(id, 'video'); if (b?.id === bid && !gone) items(); }
  }
  const isVideo = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name), stem = f => f.name.replace(/\.[^.]+$/, '').toLowerCase().trim();
  const many = guard(async files => {
    const bid = b.id, photos = files.filter(f => !isVideo(f)), videos = files.filter(isVideo), room = info.max_items - b.items.length, pairs = [];
    if (photos.length > room) toast(`One page holds up to ${info.max_items} photos, so the first ${room} were added.`);
    for (const f of photos.slice(0, room)) { const d = await call(`/batches/${bid}/items`, { method: 'POST', json: {} }); pairs.push({ id: d.item, name: stem(f) }); const id = d.item; take(d); await guard(putPhoto)(bid, id, f); if (b?.id !== bid) return; }
    for (const f of videos) { const p = pairs.find(x => x.name === stem(f) && !x.done), t = p?.id || (!photos.length || videos.length === photos.length ? b.items.find(i => !i.video && !jobs.get(i.id)?.video && !pairs.some(x => x.id === i.id && videos.some(y => stem(y) === x.name)))?.id : null); if (p) p.done = 1; if (!t) { toast(`${f.name} has no photo waiting for it. Add it to its photo by hand.`); continue; } await guard(putVideo)(bid, t, f); if (b?.id !== bid) return; }
    if (needsPrep()) prepare();
  });
  function pick(accept, multiple, then) { const p = $('[data-pick]'); p.accept = accept; p.multiple = multiple; p.value = ''; p.onchange = () => { if (p.files.length) then([...p.files]); }; p.click(); }
  const PHOTO = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp', VIDEO = 'video/*,.mp4,.mov,.m4v,.webm';

  /* the scanner file, plus a rehearsal: each photo is shown to the scanner tilted, small and dim, as a phone would see it */
  const needsPrep = () => b && info.storage && !b.scannable && b.items.length > 0 && b.items.every(i => i.photo) && ![...jobs.values()].some(j => j.photo);
  const prepare = guard(async () => {
    if (prep || !needsPrep()) return; const bid = b.id, now = b.items.map(i => ({ id: i.id, v: i.photo.v, url: i.photo.url })), here = () => !gone && b?.id === bid; prep = { p: 0 }; const mine = prep; const step = p => { mine.p = p; if (here()) prepWords(); }; step(.02); qr();
    try {
      const pics = await Promise.all(now.map(i => picture(i.url))); await new Promise(r => setTimeout(r, 60));
      const { buffer } = await compile(pics, p => step(.02 + p * .78)); if (!here()) return;
      const scores = await rehearse(buffer, pics, p => step(.8 + p * .18)); if (!here()) return;
      const d = await call(`/batches/${bid}/targets?photos=${now.map(i => `${i.id}:${i.v}`).join(',')}`, { method: 'PUT', body: new Blob([buffer]) });
      let last = d; for (const [k, i] of now.entries()) last = await call(`/batches/${bid}/items/${i.id}`, { method: 'PATCH', json: { score: scores[k].score } });
      prep = null; if (here()) take(last);
      const mixed = scores.findIndex(x => x.mixed >= 0); if (mixed >= 0 && here()) toast(`Photos ${mixed + 1} and ${scores[mixed].mixed + 1} look too alike, so the wrong video may play. Please change one of them.`);
    } catch (e) { if (e.code !== 'stale') throw e; } finally { if (prep === mine) prep = null; if (here()) { prepWords(); qr(); if (needsPrep() && !gone) setTimeout(prepare, 400); } }
  });

  /* what the customer sees */
  function page() {
    const s = $('[data-s=page]'); s.innerHTML = `<div class="row"><h3>Their personal page</h3></div><div class="grid"><label>Title<input data-b="title" maxlength="80" value="${esc(b.title)}" placeholder="Mga araw na kasama ka"></label><label>For<input data-b="for_name" maxlength="60" value="${esc(b.for_name)}"></label><label>From<input data-b="from_name" maxlength="60" value="${esc(b.from_name)}"></label>
      <label class="wide">Message from the giver<textarea data-b="note" maxlength="900">${esc(b.note)}</textarea></label>
      <div><label>Color</label><div class="looks" data-look="theme">${Object.entries(THEME).map(([k, t]) => `<button type="button" class="look" data-v="${k}" aria-pressed="${b.theme === k}"><canvas width="180" height="130"></canvas>${t}</button>`).join('')}</div></div>
      <div><label>Album</label><div class="looks" data-look="layout">${Object.entries(LAYOUT).map(([k, t]) => `<button type="button" class="look" data-v="${k}" aria-pressed="${b.layout === k}"><canvas width="180" height="130"></canvas>${t}</button>`).join('')}</div></div>
      <label>Order number<input data-b="order_ref" maxlength="60" value="${esc(b.order_ref)}"></label><label>Where they ordered<select data-b="source">${opts(SOURCE, b.source)}</select></label><label>Product<select data-b="product">${opts(PRODUCT, b.product)}</select></label><label>Cover photo<select data-b="cover"></select></label></div>`;
    looks();
  }
  function looks() {
    const G = '#C9963B', E = '#2C1E16', C = '#F5EFE6', c3 = { gabi: [E, C, G], umaga: [C, E, G], ginto: [G, E, C] };
    el.querySelectorAll('[data-look] canvas').forEach(c => { const v = c.parentNode.dataset.v, x = c.getContext('2d'), [bg, ink, a] = c3[v] || c3[b.theme]; x.fillStyle = bg; x.fillRect(0, 0, 180, 130); const r = (f, ...p) => { x.fillStyle = f; x.fillRect(...p); }; if (c3[v]) { r(a, 60, 24, 60, 36); r(ink, 36, 72, 108, 7); r(ink, 54, 86, 72, 4); r(a, 40, 102, 100, 14); } else if (v === 'hanay') { r(a, 50, 14, 80, 44); r(a, 50, 72, 80, 44); } else if (v === 'parisukat') for (const [p, q] of [[36, 12], [94, 12], [36, 70], [94, 70]]) r(a, p, q, 50, 50); else { r(ink, 44, 10, 3, 110); for (const y of [14, 70]) { r(ink, 38, y, 15, 15); r(a, 66, y, 80, 44); } } });
  }
  const covers = () => { const s = $('[data-b=cover]'); if (s && document.activeElement !== s) s.innerHTML = `<option value="">The first photo</option>` + b.items.map((i, k) => `<option value="${i.id}"${i.id === b.cover ? ' selected' : ''}>${k + 1}. ${esc(i.title) || 'Photo'}</option>`).join(''); };

  /* payment and QR */
  function pay() {
    covers(); $('[data-s=pay]').innerHTML = `<div class="row"><h3>Payment</h3></div>${b.paid_at ? `<p>Fully paid on ${day(b.paid_at)}, ${b.paid_by === 'shopify' ? 'confirmed by the shop' : 'marked by hand'}.</p>${b.status === 'draft' && b.paid_by !== 'shopify' ? `<p class="row"><button class="b line" data-do="unpaid">Undo this</button></p>` : ''}` : `<p>The QR code can be made only after full payment.</p><p class="row"><button class="b gold" data-do="paid" data-fx="add">Mark as fully paid</button></p>`}`; $('[data-s=pay] .row:last-child')?.style.setProperty('margin-top', '12px');
  }
  let drawn = '';
  function qr() {
    const s = $('[data-s=qr]'), n = b.items.length;
    if (!b.link) {
      const t = [[n > 0 && b.items.every(i => i.photo), 'Every photo is added'], [n > 0 && b.items.every(i => i.video), 'Every photo has its video'], [b.scannable, prep ? 'The photos are being prepared for scanning' : 'The photos are ready to scan'], [!!b.paid_at, 'The order is fully paid']], ok = t.every(x => x[0]);
      drawn = ''; s.innerHTML = `<div class="row"><h3>QR code and secret number</h3></div><ul class="todo">${t.map(([o, w]) => `<li class="${o ? 'ok' : ''}"><i>${icon.check}</i>${w}</li>`).join('')}</ul><button class="b gold" data-do="publish" data-fx="camera" ${ok ? '' : 'disabled'}>${icon.qr}Make the QR code</button>`; return;
    }
    const key = [b.link, b.code, b.title, b.permanent].join('|');
    if (drawn !== key || !s.querySelector('.made')) {
      drawn = key; s.innerHTML = `<div class="row"><h3>QR code and secret number</h3></div>${b.permanent ? '' : '<p class="say">This is a test QR code. It works for trying things out, but please don\'t print it yet. The permanent web address is not set, and a printed code can\'t be changed later.</p>'}
        <div class="made"><div data-card></div><div><p class="note">Secret number</p><p class="code">${b.code ? b.code.slice(0, 3) + ' ' + b.code.slice(3) : 'Make a new one'}</p><p class="note">Private link</p><p class="url">${esc(b.link)}</p><p class="row"><button class="b line" data-do="copy" data-fx="copy">${icon.copy}Copy both</button><a class="b line" href="${esc(b.open_path)}" target="_blank" rel="noopener" data-fx="next">Open the page${icon.next}</a></p></div></div>
        <p class="row" data-files><button class="b gold" data-do="sheet" data-fx="print" ${b.code ? '' : 'disabled'}>${icon.print}Print sheet, true size</button><button class="b line" data-do="card" data-fx="save" ${b.code ? '' : 'disabled'}>${icon.save}Susi card</button><button class="b line" data-do="tile" data-fx="save">${icon.save}QR only, for the magnet</button></p>`;
      $('[data-files]').style.marginTop = '20px';
      if (b.code) import('./card.js').then(c => c.susiCard(b)).then(c => { if (drawn === key && !gone) $('[data-card]')?.replaceChildren(c); }).catch(e => { console.error(e); toast('The card could not be drawn. Please reload the page.'); });
    }
  }
  function more() {
    const s = $('[data-s=more]'); s.innerHTML = `<div class="row"><h3>Other actions</h3></div><div class="row">${b.link ? `${b.paused_until ? `<button class="b line" data-do="unpause" data-fx="lock">${icon.lock}End the wrong-code pause</button>` : ''}<button class="b line" data-do="newcode" data-fx="spin">${icon.again}New secret number</button><button class="b line" data-do="${b.status === 'off' ? 'on' : 'off'}" data-fx="lock">${icon.lock}${b.status === 'off' ? 'Switch the page on' : 'Switch the page off'}</button>` : ''}<button class="b line" data-do="delete" data-fx="bin">${icon.bin}Delete everything</button></div>`;
  }
  const down = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; el.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); };
  const fileName = t => `${b.permanent ? '' : 'TEST '}${b.order_ref.replace(/[^\w-]+/g, '')} ${t}`;

  el.addEventListener('click', guard(async e => {
    const look = e.target.closest('[data-look] .look'); if (look) { const f = look.parentNode.dataset.look; look.parentNode.querySelectorAll('.look').forEach(x => x.setAttribute('aria-pressed', x === look)); b[f] = look.dataset.v; looks(); return save(f, look.dataset.v); }
    const n = e.target.closest('[data-do]'); if (!n || !b) return; const a = n.dataset.do, id = n.closest('[data-item]')?.dataset.item, bid = b.id, post = p => call(`/batches/${bid}/${p}`, { method: 'POST' });
    if (a === 'back') { await flush(); return list(); }
    if (a === 'many') return pick(PHOTO + ',' + VIDEO, true, many);
    if (a === 'photo') return pick(PHOTO, false, guard(async f => { await putPhoto(bid, id, f[0]); if (needsPrep()) prepare(); }));
    if (a === 'video') return pick(VIDEO, false, f => guard(putVideo)(bid, id, f[0]));
    if (a === 'drop') { if (sure(n, 'Tap again to remove this photo and its video')) { take(await call(`/batches/${bid}/items/${id}`, { method: 'DELETE' })); if (needsPrep()) prepare(); } return; }
    if (a === 'up' || a === 'down') { const o = b.items.map(i => i.id), k = o.indexOf(id), t = k + (a === 'up' ? -1 : 1); [o[k], o[t]] = [o[t], o[k]]; return take(await call(`/batches/${bid}/order`, { method: 'POST', json: { items: o } })); }
    if (a === 'paid') { if (sure(n, 'Tap again if the full payment arrived')) take(await call(`/batches/${bid}/paid`, { method: 'POST', json: {} })); return; }
    if (a === 'publish') { n.disabled = true; await flush(); try { take(await post('publish')); toast('The QR code is ready'); } finally { qr(); } return; }
    if (a === 'unpaid' || a === 'on' || a === 'unpause') return take(await post(a));
    if (a === 'off') { if (sure(n, 'Tap again. Their page will stop opening')) take(await post('off')); return; }
    if (a === 'newcode') { if (sure(n, 'Tap again. The old number stops working')) { take(await post('newcode')); toast('New secret number made. Send them the new Susi card.'); } return; }
    if (a === 'delete') { if (sure(n, 'Tap again to delete it for good')) { await call('/batches/' + bid, { method: 'DELETE' }); toast('Deleted'); await list(); } return; }
    if (a === 'copy') { await navigator.clipboard.writeText(`${b.link}\nSecret number: ${b.code}`).then(() => toast('Copied'), () => toast('Copying is blocked here. Select the link and copy it by hand.')); return; }
    if (['sheet', 'card', 'tile'].includes(a)) { await flush(); const c = await import('./card.js'); if (a === 'sheet') return down(await c.printSheet(b), fileName('print sheet.pdf')); const k = a === 'card' ? await c.susiCard(b) : await c.qrTile(b); k.toBlob(x => down(x, fileName(a === 'card' ? 'Susi card.png' : 'QR.png')), 'image/png'); }
  }));

  /* typing saves itself */
  const wait = new Map();
  function later(key, path, json) { const w = wait.get(key); if (w) { clearTimeout(w.t); json = { ...w.json, ...json }; } saved('Saving'); wait.set(key, { path, json, t: setTimeout(() => guard(run)(key), 650) }); }
  async function run(key) { const w = wait.get(key); if (!w) return; clearTimeout(w.t); wait.delete(key); try { const d = await call(w.path, { method: 'PATCH', json: w.json }); if (!wait.size) { saved('Saved'); if (b && d.id === b.id) { b = mine(d); head(); covers(); qr(); } } } catch (e) { saved('Not saved'); throw e; } }
  const flush = () => Promise.all([...wait.keys()].map(run));
  const save = (f, v) => later('page', '/batches/' + b.id, { [f]: v });
  el.addEventListener('input', e => { const t = e.target; if (!b) return; if (t.dataset.b) { if (t.dataset.b === 'order_ref' && !t.value.trim()) return saved('Order number needed'); save(t.dataset.b, t.value); } if (t.dataset.f) { const id = t.closest('[data-item]').dataset.item, i = b.items.find(x => x.id === id); if (i) i[t.dataset.f] = t.value; later(id, `/batches/${b.id}/items/${id}`, { [t.dataset.f]: t.value }); } });
  const leave = e => { if (wait.size || [...jobs.values()].some(j => j.photo || j.video)) e.preventDefault(); }; addEventListener('beforeunload', leave);

  guard(async () => {
    if (prefill?.order_ref) { info = await call(''); const { batches } = await call('/batches?q=' + encodeURIComponent(prefill.order_ref)), x = batches.find(i => i.order_ref.toLowerCase() === prefill.order_ref.toLowerCase()); if (!x) return make(prefill); await openOne(x.id); if (!b.paid_at && prefill.paid_at) take(await call(`/batches/${b.id}/paid`, { method: 'POST', json: { paid_at: prefill.paid_at, paid_by: prefill.paid_by } })); return; }
    await list();
  })();
  return { destroy() { gone = true; view++; removeEventListener('beforeunload', leave); flush().catch(() => {}); el.remove(); } };
}

async function rehearse(buffer, pics, progress) {
  const W = 480, H = 854, s = await makeScanner(buffer.slice().buffer, pics, W, H), out = [], c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true });
  const small = pics.map(p => shrink(p, 420)), looks = [[1.5, 0, 0, 0, 1], [1.5, .35, .2, .1, .8], [1.9, -.3, .35, -.2, .9], [2.4, .2, -.3, .3, .6], [1.25, -.2, -.25, 0, .75], [2.1, .55, 0, .15, .5]];
  try {
    for (const [i, p] of small.entries()) {
      let found = 0, mixed = -1;
      for (const [d, ax, ay, az, light] of looks) {
        s.forget(); const w = p.width / p.height, f = H / 2 / Math.tan(.55), k = w > .78 ? .78 / w : 1, q = [[-w / 2, -.5], [w / 2, -.5], [w / 2, .5], [-w / 2, .5]].map(([a, b]) => { a *= k; b *= k; let X = a * Math.cos(az) - b * Math.sin(az), Y = a * Math.sin(az) + b * Math.cos(az), Z = Y * Math.sin(ax); Y *= Math.cos(ax); [X, Z] = [X * Math.cos(ay) + Z * Math.sin(ay), Z * Math.cos(ay) - X * Math.sin(ay)]; return [f * X / (Z + d) + W / 2, f * Y / (Z + d) + H / 2]; });
        paper(x, p, q, light); let r = null; for (let n = 0; n < 4 && !r; n++) r = await s.search(c); if (r?.index === i) found++; else if (r) mixed = r.index;
      }
      out.push({ score: Math.round(found / looks.length * 100), mixed }); progress((i + 1) / small.length); await new Promise(r => setTimeout(r));
    }
  } finally { s.stop(); } return out;
}
function paper(x, p, q, light) { // a tilted photo on a table, drawn in thin strips
  const m = squareTo(q), at = (u, v) => { const w = m[6] * u + m[7] * v + m[8]; return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w]; }, N = 14;
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#9c8068'; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const t of [0, 1]) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], k = t ? [c[0], c[2], c[3]] : [c[0], c[1], c[2]], [A, B, C] = k.map(([a, b]) => at(a / N, b / N)), [a, b, d] = k.map(([a, b]) => [a / N * p.width, b / N * p.height]), D = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
    const T = n => [((B[n] - A[n]) * (d[1] - a[1]) - (C[n] - A[n]) * (b[1] - a[1])) / D, ((C[n] - A[n]) * (b[0] - a[0]) - (B[n] - A[n]) * (d[0] - a[0])) / D], [ux, uy] = T(0), [vx, vy] = T(1), mx = (A[0] + B[0] + C[0]) / 3, my = (A[1] + B[1] + C[1]) / 3, g = ([X, Y]) => { const l = Math.hypot(X - mx, Y - my) || 1; return [X + (X - mx) / l * .8, Y + (Y - my) / l * .8]; };
    x.save(); x.beginPath(); [A, B, C].map(g).forEach(z => x.lineTo(...z)); x.closePath(); x.clip(); x.transform(ux, vx, uy, vy, A[0] - ux * a[0] - uy * a[1], A[1] - vx * a[0] - vy * a[1]); x.drawImage(p, 0, 0); x.restore();
  }
  x.fillStyle = `rgba(20,14,10,${1 - light})`; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
}
