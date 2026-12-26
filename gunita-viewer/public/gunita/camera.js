// The camera view: finds this order's photos, plays each video on its print, records and takes pictures.
import { makeScanner, makeCalm } from './scanner.js';
import { makeStage } from './stage.js';
import { mix } from './warp.js';
import { icon, img } from './icons.js';

const SHORT = 480, HOLD = 500, LONGEST = 30000;
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const store = new Map(); // videos already fetched, so the next look at a photo starts at once

export async function openCamera({ data, layer, leave, toast, esc, clip, fail }) {
  let dead = false, stream = null, scanner = null, stage, raf = 0, wake = null;
  const n = document.createElement('div'); n.id = 'live';
  n.innerHTML = `<canvas></canvas><video class="tiny" data-v="cam" playsinline muted autoplay></video><video class="tiny" data-v="clip" playsinline loop preload="auto"></video>
    <div class="seek"><i></i><i></i><i></i><i></i></div>
    <div class="bar t"><button class="ic" data-a="back" data-fx="back" aria-label="Back to the page">${icon.back}</button><div class="name" aria-live="polite"></div><div><button class="ic" data-a="light" aria-label="Phone light" hidden>${icon.light}</button><button class="ic" data-a="sound" data-fx="sound" aria-label="Turn the sound off">${icon.sound}</button></div></div>
    <p class="hint" role="status">Starting the camera</p><div class="track" hidden><i></i></div>
    <div class="bar b"><div><button class="ic" data-a="photo" data-fx="camera" aria-label="Take a picture">${icon.camera}</button><button class="ic" data-a="mic" aria-label="Record my voice too" aria-pressed="false">${icon.mic}</button></div><button class="rec" data-a="rec" aria-label="Record a clip"><b></b><svg viewBox="0 0 86 86" aria-hidden="true"><circle cx="43" cy="43" r="41"/></svg></button><button class="ic" data-a="full" data-fx="play" aria-label="Fill the screen" disabled>${icon.full}</button></div>`;
  const $ = s => n.querySelector(s), cam = $('[data-v=cam]'), vid = $('[data-v=clip]'), canvas = $('canvas'), hintEl = $('.hint'), nameEl = $('.name'), seek = $('.seek'), bar = $('.track'), fill = $('.track i');
  const hint = t => { if (hintEl.textContent !== t) hintEl.textContent = t; };

  function close() {
    if (dead) return; dead = true; cancelAnimationFrame(raf); if (rec) { rec.quiet = true; try { rec.stop(); } catch {} }
    stream?.getTracks().forEach(t => t.stop()); voice?.getTracks().forEach(t => t.stop()); vid.pause(); vid.removeAttribute('src'); vid.load(); cam.srcObject = null;
    scanner?.stop(); audio?.ctx.close().catch(() => {}); wake?.release?.().catch?.(() => {}); removeEventListener('resize', fit); document.removeEventListener('visibilitychange', seen); n.remove(); document.body.style.overflow = '';
  }
  layer(close); document.body.append(n); document.body.style.overflow = 'hidden';
  const stop = why => { if (!dead) { close(); fail(why); } };

  let audio = null, voice = null, rec = null, muted = false;
  // This tap is what lets the phone play sound later, so the video element is started once right now.
  const first = data.items.find(i => i.video); vid.muted = true; if (first) { vid.src = first.video; vid.play().then(() => { if (!act) vid.pause(); }).catch(() => {}); }

  try { stage = makeStage(canvas); } catch { return stop('graphics'); }
  picture(img('sun-gold')).then(i => { const c = document.createElement('canvas'); c.width = 400; c.height = 212; c.getContext('2d').drawImage(i, 0, 0, 400, 212); if (!dead) stage.load('mark', c); }).catch(() => {});

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { why: 'none' });
    const want = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...want } }); }
    catch (e) { throw Object.assign(new Error(), { why: { NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'missing', OverconstrainedError: 'missing' }[e.name] || 'busy' }); }
    if (dead) return stream.getTracks().forEach(t => t.stop());
    cam.srcObject = stream; await cam.play().catch(() => {});
    const track = stream.getVideoTracks()[0], able = track.getCapabilities?.() || {};
    $('[data-a=light]').hidden = !able.torch;
    if (able.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    track.onended = () => { if (!dead && !document.hidden) stop('busy'); };
  }
  const files = Promise.all([data.scanner || fetch(data.targets, { credentials: 'same-origin' }).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }), ...data.order.map(id => picture(data.items.find(i => i.id === id).photo))]);
  files.catch(() => {});
  navigator.wakeLock?.request('screen').then(w => { wake = w; if (dead) w.release(); }).catch(() => {});
  try { await start(); } catch (e) { return stop(e.why || 'busy'); }
  if (dead) return;

  /* the size of things */
  const small = document.createElement('canvas'), sx = small.getContext('2d', { willReadFrequently: true }); let made = '';
  function fit() { const s = Math.min(2, devicePixelRatio || 1), w = n.clientWidth, h = n.clientHeight, k = Math.min(s, 1080 / Math.min(w, h)); if (!rec && w && h) stage.size(Math.round(w * k / 2) * 2, Math.round(h * k / 2) * 2); }
  addEventListener('resize', fit); fit();
  let building = false;
  async function prepare() { // again whenever the phone is turned, because the camera picture changes shape
    const vw = cam.videoWidth, vh = cam.videoHeight, key = vw + 'x' + vh; if (!vw || building || made === key) return; building = true;
    const k = SHORT / Math.min(vw, vh), w = Math.round(vw * k), h = Math.round(vh * k);
    try {
      const [targets, ...prints] = await files; if (dead) return;
      const old = scanner; scanner = null; old?.stop(); small.width = w; small.height = h;
      const next = await makeScanner(targets, prints, w, h); await next.warm(); if (dead) return next.stop();
      scanner = next; made = key; since = performance.now();
    } catch (e) { console.error(e); stop('net'); } finally { building = false; }
  }

  /* one video at a time */
  const item = i => data.items.find(x => x.id === data.order[i]);
  let act = null, busy = false, since = performance.now(), full = false;
  // act: { i, m, a (how visible), corners, float (0 on the print, 1 on the screen), lost, ratio, ready }
  const calm = makeCalm();
  function play(i) {
    const m = item(i); full = false; calm.reset(); stage.clear('clip');
    act = { i, m, a: 0, wait: 0, float: 0, lost: 0, from: performance.now(), ready: false, ratio: (m.w || 3) / (m.h || 4), corners: null };
    nameEl.textContent = m.title || ''; $('[data-a=full]').disabled = false; navigator.vibrate?.(18);
    const src = store.get(m.video) || m.video; if (vid.getAttribute('src') !== src) vid.src = src; try { vid.currentTime = 0; } catch {}
    vid.muted = muted; vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); if (!muted) { muted = true; sound(); toast('Tap the speaker for sound'); } });
  }
  function quit() { act = null; full = false; vid.pause(); nameEl.textContent = ''; bar.hidden = true; $('[data-a=full]').disabled = true; since = performance.now(); scanner?.forget(); }
  vid.onerror = () => { if (act && vid.getAttribute('src') && !dead) { toast('This video could not load. Please check your internet.'); quit(); } };
  (async () => { // fetch the videos one by one while the person looks around
    if (navigator.connection?.saveData || data.scanner) return; let room = 90e6;
    for (const m of data.items) { if (dead) return; if (!m.video || store.has(m.video) || !m.size || m.size > 20e6 || (room -= m.size) < 0) continue; try { const r = await fetch(m.video, { credentials: 'same-origin' }); if (r.ok) store.set(m.video, URL.createObjectURL(await r.blob())); } catch { return; } }
  })();

  const onScreen = () => { const s = stage.ratio(), r = act.ratio; let w = .92, h = w * s / r; if (h > .74) { w *= .74 / h; h = .74; } const y = .47; return [[.5 - w / 2, y - h / 2], [.5 + w / 2, y - h / 2], [.5 + w / 2, y + h / 2], [.5 - w / 2, y + h / 2]]; };
  const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  let last = performance.now(), camTime = -1, vidTime = -1, dark = 0, tick = 0;
  function frame(now) {
    if (dead) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    const fresh = cam.readyState >= 2 && cam.currentTime !== camTime;
    if (fresh) {
      camTime = cam.currentTime; stage.load('camera', cam); prepare();
      if (scanner && !busy && made) {
        sx.drawImage(cam, 0, 0, small.width, small.height); // the very same moment that is on the screen
        if (++tick % 20 === 0) { const p = sx.getImageData(small.width * .3 | 0, small.height * .3 | 0, 40, 40).data; let s = 0; for (let i = 0; i < p.length; i += 16) s += p[i] + p[i + 1] + p[i + 2]; dark = s / (p.length / 16) / 3; }
        let hit = null;
        if (scanner.held) hit = scanner.follow(small);
        if (hit) found(hit, now);
        else { const mine = scanner; busy = true; mine.search(small).then(h => { if (!dead && mine === scanner && h) found(h, performance.now(), true); }).catch(e => console.error(e)).finally(() => { busy = false; }); }
      }
    }
    if (act) {
      const gone = now - act.seen > HOLD;
      act.float = Math.max(0, Math.min(1, act.float + (full || gone ? dt : -dt) * 2.2));
      if (vid.readyState >= 2 && !vid.seeking && vid.currentTime !== vidTime) { vidTime = vid.currentTime; if (stage.load('clip', vid)) act.ready = true; }
      act.a = Math.max(0, Math.min(1, act.a + (act.ready ? dt * 3 : 0))); act.wait = act.ready ? Math.max(0, act.wait - dt * 3) : Math.min(1, act.wait + dt * 4);
      if (vid.duration) fill.style.width = vid.currentTime / vid.duration * 100 + '%';
    }
    draw(now);
    seek.style.opacity = act ? 0 : 1; bar.hidden = !act;
    if (rec) hint(`Recording ${clock((now - rec.t0) / 1000)}. Tap to stop`);
    else if (!made) hint('Getting your photos ready');
    else if (act) hint(!act.ready && now - act.from > 700 ? 'Loading the video' : full ? 'Tap the arrows to go back to the print' : act.float > .9 ? 'Point at a photo again, or tap the screen to stop' : '');
    else { const w = now - since; hint(dark < 38 ? 'It is a little dark. Try a brighter spot' : w < 7000 ? 'Hold your phone over a photo' : w < 14000 ? 'Move closer, until the photo fills the frame' : 'Lay the photo flat and keep shine off it'); }
    if (rec) { $('.rec circle').style.strokeDashoffset = 257 * (1 - Math.min(1, (now - rec.t0) / LONGEST)); if (now - rec.t0 > LONGEST) rec.stop(); }
  }
  function draw(now) {
    let c = null;
    if (act?.corners) { const print = stage.toScreen(act.corners), t = ease(act.float); c = { corners: t ? mix(print, onScreen(), t) : print, from: (vid.videoWidth || act.m.vw || 3) / (vid.videoHeight || act.m.vh || 4), to: act.ratio, a: act.a, wait: act.wait }; }
    stage.draw({ shade: act ? ease(act.float) * .82 : 0, clip: c, mark: !!rec, now: now / 1000 });
  }
  function found(hit, now) {
    if (full && act) return; // a photo passing by doesn't interrupt full screen
    if (!act || act.i !== hit.index) play(hit.index);
    act.corners = calm.step(hit.corners, now); act.seen = now;
  }
  raf = requestAnimationFrame(frame);

  /* recording */
  function sound() { vid.muted = muted; const b = $('[data-a=sound]'); b.innerHTML = muted ? icon.mute : icon.sound; b.setAttribute('aria-label', muted ? 'Turn the sound on' : 'Turn the sound off'); }
  function mixer() { // made at the first recording, because it changes how the phone plays sound
    if (audio) return audio; const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    try { const ctx = new C(), out = ctx.createMediaStreamDestination(), src = ctx.createMediaElementSource(vid); src.connect(ctx.destination); src.connect(out); audio = { ctx, out }; } catch { return null; } return audio;
  }
  async function record() {
    if (rec) return rec.stop();
    if (!canvas.captureStream || !window.MediaRecorder) return toast('This browser can\'t record. Use your phone\'s own screen recorder.');
    const mix = mixer(); mix?.ctx.resume?.();
    if ($('[data-a=mic]').classList.contains('on') && !voice) { try { voice = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { mic(false); toast('The microphone is off, so only the video\'s sound is recorded'); } }
    if (dead || rec) return; if (voice && mix && !mix.voice) { mix.voice = mix.ctx.createMediaStreamSource(voice); mix.voice.connect(mix.out); }
    const s = canvas.captureStream(30), parts = []; mix?.out.stream.getAudioTracks().forEach(t => s.addTrack(t));
    const type = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1.42E033,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported?.(t));
    let r; try { r = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 9e6 }); } catch { try { r = new MediaRecorder(s); } catch { return toast('This browser can\'t record. Use your phone\'s own screen recorder.'); } }
    r.ondataavailable = e => e.data.size && parts.push(e.data);
    r.onerror = () => { r.quiet = true; rec = null; mark(); toast('The recording stopped. Please try again.'); };
    r.onstop = () => { rec = null; mark(); s.getVideoTracks().forEach(t => t.stop()); if (r.quiet) return; const b = new Blob(parts, { type: r.mimeType || type || 'video/mp4' }); if (b.size < 2000) return toast('That was too short. Hold on a little longer.'); clip(b, 'clip'); };
    r.t0 = performance.now(); rec = r; r.start(1000); mark();
  }
  function mark() { const b = $('.rec'); b.classList.toggle('on', !!rec); b.setAttribute('aria-label', rec ? 'Stop recording' : 'Record a clip'); $('.rec circle').style.strokeDashoffset = 257; if (!rec) fit(); }
  function mic(on) { const b = $('[data-a=mic]'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (!on && voice) { voice.getTracks().forEach(t => t.stop()); audio?.voice?.disconnect(); if (audio) audio.voice = null; voice = null; } }
  function snap() {
    const f = document.createElement('div'); f.className = 'flash'; n.append(f); setTimeout(() => f.remove(), 400);
    const r = rec; if (!r) { rec = { t0: performance.now() }; draw(performance.now()); rec = null; } // with the small sun mark
    canvas.toBlob(b => b ? r ? toast('Stop recording first, then take a picture') : clip(b, 'photo') : toast('That did not work. Please try again.'), 'image/jpeg', .93);
  }
  n.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'), a = b?.dataset.a;
    if (!b) { if (act && act.float > .9 && !rec) quit(); return; }
    if (a === 'back') leave();
    if (a === 'sound') { muted = !muted; sound(); }
    if (a === 'rec') record();
    if (a === 'photo') { if (rec) toast('Stop recording first, then take a picture'); else snap(); }
    if (a === 'mic') { if (rec) return toast('Change this before you record'); const on = !b.classList.contains('on'); mic(on); toast(on ? 'Your voice will be in the clip too' : 'Only the video\'s sound will be in the clip'); }
    if (a === 'full' && act) { full = !full; if (!full) act.seen = Math.max(act.seen, performance.now() - HOLD); }
    if (a === 'light') { const t = stream.getVideoTracks()[0], on = !b.classList.contains('on'); try { await t.applyConstraints({ advanced: [{ torch: on }] }); b.classList.toggle('on', on); } catch { toast('The light did not turn on'); } }
  });
  function seen() {
    if (dead) return;
    if (document.hidden) { rec?.stop?.(); vid.pause(); return; }
    if (act) vid.play().catch(() => {}); audio?.ctx.resume?.();
    if (stream.getVideoTracks()[0]?.readyState === 'ended') start().catch(e => stop(e.why || 'busy')); else cam.play().catch(() => {});
    navigator.wakeLock?.request('screen').then(w => { wake = w; }).catch(() => {});
  }
  document.addEventListener('visibilitychange', seen);
  if (new URLSearchParams(location.search).has('check')) window.__gunita = { state: () => ({ made, act: act && { i: act.i, id: act.m.id, a: act.a, float: act.float, corners: act.corners, ready: act.ready }, rec: !!rec, dead }) };
}
