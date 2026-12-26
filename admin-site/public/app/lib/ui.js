/** Small building blocks every page of the admin uses. Text always goes in as text, never as markup. */

/** h('button.main', { onclick }, 'Save') makes an element. false and null children are skipped. */
export function h(spec, props, ...kids) {
  const [, tag, id, cls] = /^([\w-]*)(?:#([\w-]+))?((?:\.[\w-]+)*)$/.exec(spec);
  const el = document.createElement(tag || 'div');
  if (id) el.id = id;
  if (cls) el.className = cls.slice(1).replace(/\./g, ' ');
  if (props !== null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = [el.className, v].filter(Boolean).join(' ');
    else if (k === 'svg') el.innerHTML = v; // only for drawings made by our own code
    else if (k in el && !['list', 'form', 'width', 'height', 'role'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  return put(el, ...kids);
}
/** Adds things to an element, leaving out the ones that are switched off (false, null or ''). */
export function put(el, ...kids) {
  el.append(...kids.flat(5).filter((x) => x !== null && x !== undefined && x !== false && x !== '').map((x) => (x instanceof Node ? x : String(x))));
  return el;
}

const NS = 'http://www.w3.org/2000/svg';
/** The Marahuyo sun with `lit` of its 7 rays on. Each ray is one step of an order. */
export function sun(lit = 7, cls = '') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '35 30 1931 1031'); svg.setAttribute('class', `sun ${cls}`); svg.setAttribute('aria-hidden', 'true');
  ['base', 1, 2, 3, 4, 5, 6, 7].forEach((part) => {
    const use = document.createElementNS(NS, 'use');
    use.setAttribute('href', `#sun-${part}`); Object.entries({ x: 35, y: 30, width: 1931, height: 1031 }).forEach(([k, v]) => use.setAttribute(k, v));
    if (part !== 'base') use.setAttribute('class', part <= lit ? 'ray on' : 'ray');
    svg.append(use);
  });
  return svg;
}
export function icon(name) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path'); path.setAttribute('d', ICONS[name]); svg.append(path);
  return svg;
}
const ICONS = {
  home: 'M4 11 12 4l8 7M6 10v10h12V10M10 20v-6h4v6',
  orders: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  photos: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5v.01',
  customers: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c.6-4 3.3-6 7-6s6.400 2 7 6',
  vouchers: 'M4 7h16v3.500a1.500 1.500 0 0 0 0 3V17H4v-3.500a1.500 1.500 0 0 0 0-3zM10 9v6M13.500 12h3',
  codes: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v2M14 20h2M18 18h2v2',
  gunita: 'M4 6h16v12H4zM10 9.500v5l4.500-2.500zM8 21h8',
  messages: 'M4 5h16v11H10l-4 4v-4H4zM8 9.500h8M8 12.500h5',
  complaints: 'M12 4 21 19H3zM12 10v4M12 16.500v.01',
  reviews: 'M12 4l2.400 5.200 5.600.600-4.200 3.800 1.200 5.600L12 16.400l-5 2.800 1.200-5.600L4 9.800l5.600-.600z',
  settings: 'M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4',
  menu: 'M4 7h16M4 12h16M4 17h16',
  out: 'M10 5H5v14h5M9 12h11M16 8l4 4-4 4',
};

/* ---------- Words and numbers ---------- */
export const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: Number.isInteger(Number(n || 0)) ? 0 : 2, maximumFractionDigits: 2 })}`;
const asDate = (v) => new Date(typeof v === 'number' ? v * 1000 : v);
const zone = { timeZone: 'Asia/Manila' };
export const day = (v) => (v ? asDate(v).toLocaleDateString('en-PH', { ...zone, month: 'short', day: 'numeric', year: 'numeric' }) : '');
export const moment = (v) => (v ? asDate(v).toLocaleString('en-PH', { ...zone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
export function ago(v) {
  const s = Math.max(0, (Date.now() - asDate(v)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  if (s < 604800) return `${Math.floor(s / 86400)} day${s < 172800 ? '' : 's'} ago`;
  return day(v);
}
export const count = (n, one, many = `${one}s`) => `${Number(n).toLocaleString('en-PH')} ${n === 1 ? one : many}`;
/** Today as a Manila date, plus some days, for date boxes. */
export const today = (plus = 0) => new Date(Date.now() + 8 * 3600000 + plus * 86400000).toISOString().slice(0, 10);
export const pretty = (code) => (/^[A-Z]{12}$/.test(code) ? code.replace(/(.{4})(?=.)/g, '$1-') : code);
export const mailto = (to, subject, body) => `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/* ---------- Talking to the server ---------- */
export async function api(path, body) {
  let response;
  try {
    response = await fetch(`/api/admin/${path}`, body === undefined ? { cache: 'no-store' } : { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-MH': '1' }, body: JSON.stringify(body) });
  } catch { throw new Error('No internet right now. Nothing was changed. Check your connection and try again.'); }
  const data = await response.json().catch(() => ({}));
  if (data.login) { location.reload(); return new Promise(() => {}); }
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status });
  return data;
}

/* ---------- Feedback ---------- */
export function toast(words, bad = false) {
  const el = h(`p.toast${bad ? '.bad' : ''}`, bad ? null : sun(7), h('span', words));
  document.getElementById('toasts').append(el);
  setTimeout(() => { el.classList.add('bye'); setTimeout(() => el.remove(), 300); }, bad ? 7000 : 3200);
}

/**
 * Runs the work behind a button: the button waits, then shows a short check mark, or shakes when it fails.
 * Pressing twice does nothing while it works. Returns what the work returned, or undefined after a problem.
 */
export async function run(button, work, done) {
  if (button.dataset.busy) return undefined;
  button.dataset.busy = '1'; button.setAttribute('aria-busy', 'true'); button.classList.remove('ok', 'no');
  try {
    const result = await work();
    button.classList.add('ok'); if (done) toast(done);
    return result === undefined ? true : result;
  } catch (error) {
    button.classList.add('no'); toast(error.message, true);
    return undefined;
  } finally {
    delete button.dataset.busy; button.removeAttribute('aria-busy');
    setTimeout(() => button.classList.remove('ok', 'no'), 900);
  }
}
/** button('Save', { done: 'Saved' }, async () => …). `kind` is main, line, quiet or risky. */
export function button(label, { kind = 'line', done, ...props } = {}, work) {
  const el = h(`button.btn.${kind}`, { type: 'button', ...props }, h('span', label));
  if (work) el.addEventListener('click', () => run(el, () => work(el), done));
  return el;
}
export const linkTo = (label, href, props = {}) => h(`a.btn.${props.kind || 'line'}`, { href, ...(/^https?:/.test(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, h('span', label));

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); } catch {
    const area = h('textarea.offscreen', { value: text }); (document.querySelector('dialog[open]') || document.body).append(area); area.select();
    const ok = document.execCommand('copy'); area.remove();
    if (!ok) throw new Error('Your browser did not allow copying. Press and hold the text to copy it.');
  }
}
export const copyButton = (label, text, props = {}) => button(label, { done: 'Copied', 'data-press': 'copy', ...props }, () => copy(typeof text === 'function' ? text() : text));

export function save(name, data, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** A window on top of the page. Returns { close }. Esc and the Close button both close it. */
export function sheet(title, ...body) {
  const box = h('dialog.sheet', { 'aria-label': title }, h('header', h('h2', title), h('button.x', { type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×')), h('div.inside', body));
  box.addEventListener('close', () => box.remove());
  box.addEventListener('click', (event) => { if (event.target === box && !box.querySelector('form.keep')) box.close(); });
  document.body.append(box); box.showModal();
  return { close: () => box.close(), box };
}
export function ask(title, text, yes, risky = true) {
  return new Promise((answer) => {
    let said = false;
    const { box, close } = sheet(title, h('p', text), h('div.acts', button(yes, { kind: risky ? 'risky' : 'main' }, () => { said = true; close(); }), button('Cancel', { kind: 'quiet', autofocus: true }, () => close())));
    box.classList.add('small');
    box.addEventListener('close', () => answer(said));
  });
}
export function lookAt(url, name) {
  sheet(name || 'Photo', h('img.big', { src: url, alt: name || '' }), h('div.acts', linkTo('Open full size', url)));
}

/* ---------- Forms ---------- */
let ids = 0;
/** field('Name', h('input'), 'A hint under it') */
export function field(label, input, hint) {
  const control = input.matches('input, select, textarea') ? input : input.querySelector('input, select, textarea');
  control.id ||= `f${++ids}`;
  const tip = hint && h('small', { id: `${control.id}-tip` }, hint);
  if (tip) control.setAttribute('aria-describedby', tip.id);
  return h('div.field', h('label', { htmlFor: control.id }, label), input, tip);
}
export const tick = (label, props) => h('label.tick', h('input', { type: 'checkbox', ...props }), h('span', label));
export const options = (list, chosen) => list.map(([value, label]) => h('option', { value, selected: value === chosen }, label));
/** A row of choices where one is on. Calls change(value). */
export function choose(name, list, chosen, change) {
  return h('div.choose', { role: 'radiogroup', 'aria-label': name }, list.map(([value, label]) => h('label', h('input', { type: 'radio', name: `r-${name}`, value, checked: value === chosen, onchange: () => change(value) }), h('span', label))));
}
/** Unsaved words: the page asks before leaving while something typed here isn't saved. */
let unsaved = null;
export const watch = (el) => { el.addEventListener('input', () => { unsaved = el; }); return el; };
export const saved = () => { unsaved = null; };
export const hasUnsaved = () => Boolean(unsaved?.isConnected);

/* ---------- Lists ---------- */
/** A list that loads page by page. get(after) returns { rows, next }. */
export async function pages(into, get, draw, empty) {
  const list = h('div.rows'); const more = button('Show more', {}, async () => { await load(); });
  let after = null; let any = false;
  async function load() {
    const { rows, next } = await get(after);
    rows.forEach((r) => { const el = draw(r); if (el) { list.append(el); any = true; } });
    after = next; more.hidden = !next;
  }
  await load();
  into.replaceChildren(list, more);
  if (!any && !after) into.replaceChildren(empty);
}
export const nothing = (title, text, act) => h('div.nothing', sun(0), h('h2', title), h('p', text), act);
export const facts = (rows) => h('dl.facts', rows.filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => h('div', h('dt', k), h('dd', v))));
export const tag = (words, kind = '') => h(`span.tag${kind ? `.${kind}` : ''}`, words);
