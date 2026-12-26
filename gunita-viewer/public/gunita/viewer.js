// The customer's page: the code, the personal page, the album, and the camera.
import { icon, fx, img } from './icons.js';
import { openCamera } from './camera.js';
import { preload } from './scanner.js';

const app = document.getElementById('app'), token = document.body.dataset.token, api = `/api/gunita/${token}`;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $ = (s, r = document) => r.querySelector(s), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let data = null, ticking = 0;
const demo = globalThis.GUNITA_DEMO; // the try-out page answers for the server

document.addEventListener('click', e => { const b = e.target.closest('button, a.btn'); if (b) fx(b); });
export function toast(t) { $('.toast')?.remove(); const n = document.createElement('div'); n.className = 'toast'; n.setAttribute('role', 'status'); n.textContent = t; document.body.append(n); setTimeout(() => n.remove(), 3200); }
const helpBtn = h => h ? `<a class="btn line" href="${esc(h)}" target="_blank" rel="noopener">Message Marahuyo</a>` : '';
const where = h => h ? 'message us with your order number' : 'message us in the shop where you ordered';

async function call(path = '', o) {
  if (demo) return demo.call(path, o);
  const r = await fetch(api + path, { credentials: 'same-origin', ...o });
  const j = await r.json().catch(() => null); if (!j) throw new Error('no answer'); return j;
}
async function begin() {
  try { route(await call(), false); }
  catch { screen(`<img class="sun" src="${img('sun-gold')}" alt=""><h1>No connection yet</h1><p class="s">Check your internet, then try again.</p><div class="acts"><button class="btn" id="retry" data-fx="spin">${icon.again}Try again</button></div>`); $('#retry').onclick = begin; }
}
function screen(html) { clearInterval(ticking); app.className = 'gabi'; app.innerHTML = `<main class="scr center">${html}</main>`; }
function route(j, fresh) {
  if (j.state === 'open') { data = j; return home(fresh); }
  if (j.state === 'off') return screen(`<img class="sun" src="${img('sun-gold')}" alt=""><h1>This page is resting</h1><p class="s">It was switched off for now. Please ${where(j.help)}.</p><div class="acts">${helpBtn(j.help)}</div>`);
  if (j.state === 'locked') return j.wait > 0 ? paused(j) : lock();
  screen(`<img class="sun" src="${img('sun-gold')}" alt=""><h1>We can't find this page</h1><p class="s">Please scan the QR code again, slowly.</p>`);
}

/* ---------- the code ---------- */
function lock(message = '') {
  clearInterval(ticking); app.className = 'gabi'; let v = '', busy = false;
  app.innerHTML = `<main class="scr" id="lock"><div class="top"><img class="logo" src="${img('gunita-dark')}" alt="Gunita by Marahuyo"><h1>May alaalang naghihintay sa iyo</h1><p class="s" id="say" aria-live="polite">${esc(message) || 'Type the six numbers on the Susi card in your box.'}</p><div class="dots" role="img" aria-label="0 of 6 numbers entered">${'<i></i>'.repeat(6)}</div></div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button data-k="${k}">${k}</button>`).join('')}<span></span><button data-k="0">0</button><button data-k="x" aria-label="Delete the last number">⌫</button></div></main>`;
  const box = $('#lock'), dots = [...box.querySelectorAll('.dots i')], say = $('#say');
  const show = () => { dots.forEach((d, i) => { const c = v[i] || ''; if (d.textContent !== c) { d.textContent = c; d.className = c ? 'in' : ''; } }); $('.dots').setAttribute('aria-label', `${v.length} of 6 numbers entered`); };
  const press = k => { if (busy) return; box.classList.remove('no'); if (k === 'x') v = v.slice(0, -1); else if (v.length < 6) v += k; show(); if (v.length === 6) send(); };
  async function send() {
    busy = true; say.textContent = 'Opening';
    try {
      const j = await call('/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: v }) });
      if (j.state === 'open' || j.state === 'off' || j.wait > 0) { removeEventListener('keydown', key); removeEventListener('paste', paste); return route(j, true); }
      say.textContent = `That isn't the code. ${j.left === 1 ? 'You have one more try' : `You have ${j.left} more tries`} before a short pause.`; box.classList.add('no'); navigator.vibrate?.(60);
    } catch { say.textContent = 'The internet dropped. Please type the code again.'; }
    v = ''; busy = false; show();
  }
  const key = e => { if (!$('#lock') || e.ctrlKey || e.metaKey || e.altKey) return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('x'); };
  const paste = e => { const t = (e.clipboardData?.getData('text') || '').replace(/\D/g, ''); if (t.length === 6 && !busy) { v = ''; [...t].forEach(press); } };
  addEventListener('keydown', key); addEventListener('paste', paste);
  box.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
}
function paused(j) {
  screen(`<img class="sun" src="${img('sun-gold')}" alt=""><h1>Let's pause for a little while</h1><p class="s">The code was wrong five times, so this memory is resting to keep it safe.</p><h2 id="left" role="timer"></h2><p class="s">Lost your Susi card? Please ${where(j.help)}.</p><div class="acts">${helpBtn(j.help)}</div>`);
  const end = Date.now() + j.wait * 1000, tick = () => { const s = Math.ceil((end - Date.now()) / 1000); if (s <= 0) { clearInterval(ticking); return begin(); } const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); $('#left').textContent = (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  tick(); ticking = setInterval(tick, 1000);
}

/* ---------- the personal page ---------- */
function home(fresh) {
  clearInterval(ticking);
  const d = data, n = d.items.length, cover = d.items.find(i => i.id === d.cover) || d.items[0], pahina = d.product === 'pahina';
  app.className = `${d.theme} ${d.layout}`; document.title = d.title || 'Gunita by Marahuyo';
  $('meta[name=theme-color]').content = d.theme === 'umaga' ? '#F5EFE6' : d.theme === 'ginto' ? '#C9963B' : '#2C1E16';
  const ready = d.targets && d.storage, dark = d.theme === 'gabi';
  app.innerHTML = `<main id="home">
    <section class="hero">${cover ? `<img class="cover" src="${cover.photo}" alt="">` : ''}<img class="logo" src="${img('gunita-dark')}" alt="Gunita by Marahuyo"><div class="in">
      ${d.for_name ? `<p class="for">Para kay ${esc(d.for_name)}</p>` : ''}<h1>${esc(d.title) || 'May alaalang naghihintay sa iyo'}</h1>
      <p>${pahina ? 'Point your phone at the photo in your Pahina, and it starts to move.' : `Point your phone at ${n === 1 ? 'your printed photo, and it starts' : 'any of your printed photos, and it starts'} to move.`}</p>
      <div class="acts"><button class="btn main" id="cam" data-fx="camera" ${ready ? '' : 'disabled'}>${icon.camera}${ready ? 'Open the camera' : 'The camera view is being prepared'}</button><a class="btn line" id="watch" href="#album" data-fx="play">${icon.play}Watch without the camera</a></div></div></section>
    ${d.note ? `<section class="note show"><img class="sun" src="${img('sun-' + (d.theme === 'gabi' ? 'gold' : d.theme === 'ginto' ? 'espresso' : 'gold'))}" alt=""><blockquote>${esc(d.note)}</blockquote>${d.from_name ? `<cite>${esc(d.from_name)}</cite>` : ''}</section>` : d.from_name ? `<section class="note show"><cite>Mula kay ${esc(d.from_name)}</cite></section>` : ''}
    <section class="album" id="album"><h2>${n === 1 ? 'Your memory' : 'Your memories'}</h2><p>Tap ${n === 1 ? 'it' : 'one'} to watch it here.</p><div class="list">${d.items.map((i, k) => `<button class="pic show" data-play="${k}" data-fx="play"><span class="fr"><img src="${i.photo}" alt="${esc(i.title) || `Photo ${k + 1}`}" width="${i.w || 3}" height="${i.h || 4}" loading="${k < 2 ? 'eager' : 'lazy'}">${i.video ? `<span class="go">${icon.play}</span>` : ''}</span>${i.title ? `<h3>${esc(i.title)}</h3>` : ''}${i.caption ? `<p>${esc(i.caption)}</p>` : ''}</button>`).join('')}</div></section>
    <footer class="foot"><img class="logo" src="${img('gunita-' + (dark ? 'dark' : 'light'))}" alt="Gunita by Marahuyo"><p class="t">Alaalang kay ganda, muling makakasama.</p>
      ${d.help ? `<a class="link" href="${esc(d.help)}" target="_blank" rel="noopener">Message Marahuyo</a>` : ''}<button class="link" id="relock" data-fx="lock">${icon.lock}Lock this page on this phone</button></footer></main>`;
  if (fresh && !calm) { const r = document.createElement('div'); r.className = 'rise'; r.innerHTML = `<b></b><img src="${img('sun-espresso')}" alt="">`; document.body.append(r); setTimeout(() => r.remove(), 2600); }
  scrollTo(0, 0);
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' });
  app.querySelectorAll('.show').forEach(x => io.observe(x));
  $('#watch').onclick = e => { e.preventDefault(); $('#album').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); };
  $('#cam').onclick = () => startCamera();
  $('#relock').onclick = async () => { try { await call('/close', { method: 'POST' }); data = null; lock('This phone is locked again. Type your six numbers to open it.'); scrollTo(0, 0); } catch { toast('The internet dropped. Please try again.'); } };
  $('#album').onclick = e => { const b = e.target.closest('[data-play]'); if (b) player(+b.dataset.play); };
  if (ready) (window.requestIdleCallback || setTimeout)(preload);
}

/* ---------- screens on top, closed by the phone's own back button too ---------- */
let top = null;
addEventListener('popstate', () => { const t = top; top = null; t?.(); });
function layer(close) { const had = !!top; top?.(); top = close; if (!had) history.pushState({ layer: 1 }, ''); else history.replaceState({ layer: 1 }, ''); }
const leave = () => { if (top) history.back(); };
addEventListener('keydown', e => { if (e.key === 'Escape') leave(); });

function sheet(html, onclose) {
  const n = document.createElement('div'); n.className = 'over'; n.setAttribute('role', 'dialog'); n.setAttribute('aria-modal', 'true'); n.innerHTML = `<div class="scr">${html}</div>`;
  layer(() => { n.remove(); document.body.style.overflow = ''; onclose?.(); }); document.body.append(n); document.body.style.overflow = 'hidden'; n.querySelector('button')?.focus({ preventScroll: true });
  return n;
}
function player(k) {
  const it = data.items, n = sheet(`<div class="hd"><button class="ic" data-a="close" data-fx="back" aria-label="Back to the page">${icon.back}</button><h3></h3><span></span></div><div class="box" style="margin:auto 0"></div><p class="s" style="margin:0 auto;text-align:center"></p><div class="two"><button class="btn line" data-a="prev" data-fx="back">${icon.back}Previous</button><button class="btn line" data-a="next" data-fx="next">Next${icon.next}</button></div><a class="btn" data-a="save" data-fx="save">${icon.save}Save this video</a>`, () => { v.pause(); v.removeAttribute('src'); v.load(); });
  const v = document.createElement('video'); v.controls = true; v.playsInline = true; v.preload = 'auto';
  const show = i => {
    k = (i + it.length) % it.length; const m = it[k]; n.querySelector('h3').textContent = m.title || `Memory ${k + 1}`; n.querySelector('p').textContent = m.caption || '';
    const box = n.querySelector('.box'), save = n.querySelector('[data-a=save]');
    if (m.video) { v.poster = m.photo; v.src = m.video; box.replaceChildren(v); v.play().catch(() => {}); save.hidden = !!demo; save.href = m.video + '&save=1'; save.setAttribute('download', ''); }
    else { v.pause(); const im = new Image(); im.src = m.photo; im.className = 'still'; im.alt = m.title; box.replaceChildren(im); save.hidden = true; }
  };
  v.onerror = () => { if (v.getAttribute('src')) toast('This video could not load. Please check your internet.'); };
  if (it.length < 2) n.querySelector('.two').hidden = true;
  n.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'close') leave(); if (a === 'prev') show(k - 1); if (a === 'next') show(k + 1); });
  show(k);
}

const embedded = () => /FBAN|FBAV|FB_IAB|Instagram|Messenger|musical_ly|BytedanceWebview|TikTok|\bLine\//i.test(navigator.userAgent);
function startCamera() {
  openCamera({ data, layer, leave, toast, esc, clip: clipReady, fail(why) {
    if (embedded() || why === 'none') return openOutside();
    const words = { denied: ['The camera is off', "Allow the camera for this page in your browser's settings, then try again. You can still watch every video now."], busy: ['The camera is busy', 'Another app may be using it. Close that app, then try again.'], missing: ['No camera was found', 'You can still watch every video here.'], graphics: ['This phone can\'t show the camera view', 'Your videos still play here, without the camera.'], net: ['The internet is slow right now', 'We could not get your photos ready. Please try again in a moment.'] }[why];
    const n = sheet(`<div class="center scr" style="min-height:0;margin:auto;padding:0"><img class="sun" src="${img('sun-gold')}" alt=""><h2>${words[0]}</h2><p class="s">${words[1]}</p></div><div class="acts">${['denied', 'busy', 'net'].includes(why) ? `<button class="btn" data-a="again" data-fx="camera">${icon.camera}Try the camera again</button>` : ''}<button class="btn line" data-a="album" data-fx="play">${icon.play}Watch without the camera</button></div>`);
    n.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'again') startCamera(); if (a === 'album') toAlbum(); };
  } });
}
function toAlbum() { leave(); setTimeout(() => $('#album')?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }), 60); }
function openOutside() {
  const android = /Android/i.test(navigator.userAgent), href = location.href.split('#')[0];
  const n = sheet(`<div class="center scr" style="min-height:0;margin:auto;padding:0"><img class="sun" src="${img('sun-gold')}" alt=""><h2>Open this in your browser</h2><p class="s">${embedded() ? 'This app keeps the camera closed. Tap the three dots at the top and choose the option to open in your browser, or copy your link and paste it there.' : 'This browser keeps the camera closed. Copy your link, then open it in Chrome or Safari.'}</p></div><div class="acts">${android ? `<a class="btn" href="intent://${esc(href.replace(/^https?:\/\//, ''))}#Intent;scheme=https;package=com.android.chrome;end">Open in Chrome</a>` : ''}<button class="btn ${android ? 'line' : ''}" data-a="copy" data-fx="copy">${icon.copy}Copy my link</button><button class="btn line" data-a="album" data-fx="play">${icon.play}Watch without the camera</button></div>`);
  n.onclick = async e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'album') toAlbum(); if (a === 'copy') { try { await navigator.clipboard.writeText(href); toast('Your link is copied'); } catch { toast('Press and hold the address at the top of the screen to copy it'); } } };
}

/* ---------- a clip or picture made with the camera ---------- */
function clipReady(blob, kind) {
  const url = URL.createObjectURL(blob), ext = kind === 'photo' ? 'jpg' : blob.type.includes('mp4') ? 'mp4' : 'webm', file = new File([blob], `Marahuyo Gunita.${ext}`, { type: blob.type.split(';')[0] });
  const can = !!navigator.canShare?.({ files: [file] });
  const n = sheet(`<div class="hd"><button class="ic" data-a="close" data-fx="back" aria-label="Back to the page">${icon.back}</button><h3>Your ${kind === 'photo' ? 'picture' : 'clip'} is ready</h3><span></span></div><div style="margin:auto 0">${kind === 'photo' ? `<img class="still" src="${url}" alt="The picture you took">` : `<video src="${url}" controls playsinline loop autoplay muted></video>`}</div><div class="acts">${can ? `<button class="btn main" data-a="share" data-fx="share">${icon.share}Share</button>` : ''}<a class="btn ${can ? 'line' : ''}" href="${url}" download="${esc(file.name)}" data-fx="save">${icon.save}Save to this phone</a><button class="btn line" data-a="more" data-fx="camera">${icon.camera}Back to the camera</button></div>${ext === 'webm' ? '<p class="s" style="margin:0 auto;text-align:center">This phone saves clips as WebM. Some apps may ask for another format.</p>' : ''}`, () => setTimeout(() => URL.revokeObjectURL(url), 60000));
  if (demo) n.querySelector('a[download]').onclick = e => { e.preventDefault(); demo.save(blob, file.name).then(toast, () => toast('Saving is closed in this try-out. It works on the real page.')); };
  n.addEventListener('click', async e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'close') leave(); if (a === 'more') startCamera(); if (a === 'share') { try { await navigator.share({ files: [file] }); } catch (x) { if (x.name !== 'AbortError') toast('Sharing did not open. Save it first, then share it.'); } } });
}

begin();
