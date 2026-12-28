/** The admin's frame: the menu, the pages and moving between them. Each page is one file in /pages. */
import { api, ask, h, hasUnsaved, icon, nothing, saved, sun, toast } from './lib/ui.js';
import { send } from '/in/keys.js';
import * as customers from './pages/customers.js';
import * as gunita from './pages/gunita.js';
import * as home from './pages/home.js';
import * as inbox from './pages/inbox.js';
import * as orders from './pages/orders.js';
import * as codes from './pages/codes.js';
import * as settings from './pages/settings.js';
import * as vouchers from './pages/vouchers.js';

export const state = { me: null };

/** Address after the #, the page that draws it, and the menu item it belongs to. */
const ROUTES = [
  [/^\/$/, home.page, 'home'],
  [/^\/orders$/, orders.list, 'orders'], [/^\/orders\/(\d+)$/, orders.one, 'orders'],
  [/^\/photos$/, orders.photos, 'photos'],
  [/^\/customers$/, customers.list, 'customers'], [/^\/customers\/(\d+)$/, customers.one, 'customers'],
  [/^\/vouchers$/, vouchers.list, 'vouchers'], [/^\/vouchers\/new$/, vouchers.make, 'vouchers'], [/^\/vouchers\/cards$/, vouchers.cards, 'vouchers'], [/^\/vouchers\/(\d+)$/, vouchers.one, 'vouchers'],
  [/^\/codes$/, codes.list, 'codes'], [/^\/codes\/new$/, codes.make, 'codes'], [/^\/codes\/([A-Z]{12})$/, codes.one, 'codes'],
  [/^\/gunita$/, gunita.page, 'gunita'],
  [/^\/(messages|complaints)$/, inbox.list, null], [/^\/(messages|complaints)\/(\d+)$/, inbox.one, null],
  [/^\/reviews$/, inbox.reviews, 'reviews'],
  [/^\/settings$/, settings.page, 'settings'], [/^\/settings\/security$/, settings.security, 'settings'],
];
const MENU = [
  [['home', 'Home', '/']],
  [['orders', 'Orders', '/orders'], ['photos', 'Photos', '/photos'], ['customers', 'Customers', '/customers']],
  [['codes', 'Order codes', '/codes'], ['vouchers', 'Vouchers', '/vouchers'], ['gunita', 'Gunita QR', '/gunita']],
  [['messages', 'Messages', '/messages'], ['complaints', 'Complaints', '/complaints'], ['reviews', 'Reviews', '/reviews']],
  [['settings', 'Settings', '/settings']],
];
const QUICK = ['home', 'orders', 'codes', 'messages']; // stay in reach of the thumb on phones

const main = document.getElementById('main'); const nav = document.getElementById('nav');

function drawMenu() {
  const item = ([key, label, to]) => h('a.nav-item', { href: `#${to}`, 'data-key': key, class: QUICK.includes(key) ? 'quick' : '' }, icon(key), h('span', label), h('b.dot', { hidden: true }));
  const toggle = h('button.nav-item.quick.more', { type: 'button', 'aria-expanded': 'false', onclick: () => open(!nav.classList.contains('open')) }, icon('menu'), h('span', 'More'), h('b.dot', { hidden: true }));
  const open = (on) => { nav.classList.toggle('open', on); toggle.setAttribute('aria-expanded', on); };
  nav.replaceChildren(
    h('a.brand', { href: '#/', 'aria-label': 'Home' }, sun(7)),
    ...MENU.map((group) => h('div.group', group.map(item))),
    h('div.group.end', h('button.nav-item', { type: 'button', onclick: logOut }, icon('out'), h('span', 'Log out')), h('small.who', state.me.email)),
    toggle,
  );
  nav.addEventListener('click', (event) => { if (event.target.closest('a')) open(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') open(false); });
  main.addEventListener('pointerdown', () => open(false));
}
async function logOut() {
  if (!await ask('Log out on this device?', 'You will need your password and code, a passkey, or Shopify to come back.', 'Log out', false)) return;
  await send('/auth/out').catch(() => {});
  location.replace('/');
}
/** Little numbers in the menu for things that wait for an answer. */
export function badges(counts) {
  let total = 0;
  Object.entries(counts).forEach(([key, n]) => {
    const dot = nav.querySelector(`[data-key="${key}"] .dot`); if (!dot) return;
    dot.hidden = !n; dot.textContent = n > 99 ? '99+' : n; if (!QUICK.includes(key)) total += n;
  });
  const more = nav.querySelector('.more .dot'); more.hidden = !total; more.textContent = total > 99 ? '99+' : total;
}

let leave = null; // what the page on screen wants done when the person goes to another page
let turn = 0; let here = location.hash; let skip = false;
async function show() {
  if (skip) { skip = false; return; }
  if (hasUnsaved() && !await ask('Leave without saving?', 'What you typed on this page isn’t saved yet.', 'Leave', true)) { skip = true; location.hash = here || '#/'; return; }
  saved(); here = location.hash;
  const [path, search] = (location.hash.slice(1) || '/').split('?'); const mine = ++turn;
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  const [match, draw, key] = ROUTES.map(([re, fn, k]) => [re.exec(path), fn, k]).find(([m]) => m) || [];
  const menuKey = key || match?.[1];
  nav.querySelectorAll('[data-key]').forEach((a) => (a.dataset.key === menuKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (!match) { leave?.(); leave = null; main.replaceChildren(h('div.view', { 'data-at': location.hash.slice(1) }, nothing('This page isn’t here', 'The link may be old.', h('a.btn.line', { href: '#/' }, 'Go to Home')))); return; }
  const slow = setTimeout(() => { if (mine === turn) main.replaceChildren(h('div.wait', { role: 'status', 'aria-label': 'Loading' }, sun(7))); }, 180);
  const view = h('div.view', { 'data-at': location.hash.slice(1) || '/' }); let after = null;
  try {
    after = await draw(view, { args: match.slice(1), params: new URLSearchParams(search), me: state.me });
  } catch (error) {
    view.replaceChildren(h('div.nothing', sun(0), h('h2', 'This didn’t load'), h('p', error.message), h('button.btn.line', { type: 'button', onclick: show }, 'Try again')));
  }
  clearTimeout(slow);
  if (mine !== turn) { after?.(); return; } // the person already moved on
  leave?.(); leave = after;
  main.replaceChildren(view); document.title = `${view.querySelector('h1')?.textContent || 'Marahuyo'}`;
  scrollTo(0, 0);
}
/** Draws the same page again, for after a change. */
export const refresh = () => { saved(); return show(); };
export const go = (to) => { saved(); if (location.hash === `#${to}`) show(); else location.hash = to; };

addEventListener('hashchange', show);
addEventListener('beforeunload', (event) => { if (hasUnsaved()) event.preventDefault(); });
addEventListener('unhandledrejection', (event) => { if (event.reason?.message) toast(event.reason.message, true); });

try {
  state.me = await api('me');
  drawMenu();
  show();
  api('home/counts').then(badges).catch(() => {});
  setInterval(() => { if (!document.hidden) api('home/counts').then(badges).catch(() => {}); }, 120000);
} catch (error) {
  main.replaceChildren(nothing('This didn’t load', error.message, h('button.btn.line', { type: 'button', onclick: () => location.reload() }, 'Try again')));
}
