/**
 * Referral program.
 * 1. A visitor who opens a shared link (?ref=CODE) has that code remembered for the number of days in the theme settings.
 * 2. The code is saved on the cart as "Referral code", so it arrives with the order in Shopify.
 * 3. On the referral page: makes a member's code at sign-up, then shows their link with Copy and Share.
 * Nothing here approves a commission. The shop checks every order by hand before paying.
 */
const ATTRIBUTE = 'Referral code';
const FRIEND_KEY = 'mh-ref-friend';
const MINE_KEY = 'mh-ref-mine';
const PENDING_KEY = 'mh-ref-pending';
const CODE = /^[A-Z0-9]{5,14}$/;
// No 0, O, 1, I or L, so a code read aloud or copied from paper stays right.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const data = JSON.parse(document.getElementById('mh-referral-data').textContent);

const store = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing: the code still goes on this cart */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch { /* nothing stored */ }
  }
};

const clean = (value) => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function friendCode() {
  const saved = store.get(FRIEND_KEY);
  if (!saved || !CODE.test(saved.code)) return '';
  if (Date.now() - saved.at > data.days * 864e5) {
    store.remove(FRIEND_KEY);
    return '';
  }
  return saved.code;
}

function showInCart(code, message) {
  for (const input of document.querySelectorAll('[data-mh-ref-input]')) {
    input.value = code;
    const box = input.closest('details');
    if (code) box.open = true;
    box.querySelector('[data-mh-ref-note]').textContent = message;
  }
}

async function saveToCart(code) {
  const response = await fetch(data.cartUrl + '.js', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attributes: { [ATTRIBUTE]: code } })
  });
  if (!response.ok) throw new Error(`Cart update failed: ${response.status}`);
  data.cartCode = code;
}

async function applyCode(code) {
  try {
    await saveToCart(code);
    showInCart(code, code ? data.saved : data.hint);
  } catch {
    showInCart(code, data.failed);
  }
}

/* A shared link, or a code remembered from one. A code already on the cart stays unless a new link was opened. */
const fromLink = clean(new URLSearchParams(location.search).get('ref'));
if (CODE.test(fromLink)) store.set(FRIEND_KEY, { code: fromLink, at: Date.now() });
const wanted = CODE.test(fromLink) ? fromLink : data.cartCode || friendCode();
if (wanted && wanted !== data.cartCode) applyCode(wanted);

/* A code typed in the cart. Delegated, because the cart is re-rendered after every change. */
function readInput(input) {
  const code = clean(input.value);
  if (code && !CODE.test(code)) {
    input.closest('details').querySelector('[data-mh-ref-note]').textContent = data.bad;
    return;
  }
  if (code) store.set(FRIEND_KEY, { code, at: Date.now() });
  else store.remove(FRIEND_KEY);
  if (code !== data.cartCode) applyCode(code);
}
document.addEventListener('change', (event) => {
  if (event.target.matches?.('[data-mh-ref-input]')) readInput(event.target);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !event.target.matches?.('[data-mh-ref-input]')) return;
  event.preventDefault(); // Enter in a cart form would go straight to checkout.
  readInput(event.target);
});

/* Referral page */
const page = document.querySelector('[data-mh-ref-page]');
if (page) {
  const amount = Number(page.dataset.amount);
  const lamps = [...page.querySelectorAll('[data-lamp]')];
  const total = page.querySelector('[data-lamp-total]');
  const light = (count) => {
    lamps.forEach((lamp, i) => lamp.setAttribute('aria-pressed', String(i < count)));
    total.textContent = (count === 1 ? page.dataset.one : page.dataset.many)
      .replace('__N__', count)
      .replace('__P__', (count * amount).toLocaleString('en-PH'));
  };
  lamps.forEach((lamp, i) => lamp.addEventListener('click', () => {
    const lit = lamps.filter((l) => l.getAttribute('aria-pressed') === 'true').length;
    light(lit === i + 1 ? i : i + 1);
  }));

  const makeCode = (name) => {
    const first = clean(name.trim().split(/\s+/)[0].normalize('NFD')).slice(0, 8);
    const random = [...crypto.getRandomValues(new Uint8Array(4))].map((n) => LETTERS[n % LETTERS.length]).join('');
    return (first.length > 1 ? first : 'SUKI') + random;
  };

  const form = page.querySelector('[data-mh-ref-form] form');
  form?.addEventListener('submit', () => {
    const code = makeCode(form.querySelector('[name="contact[name]"]').value);
    form.querySelector('[data-mh-ref-new]').value = code;
    store.set(PENDING_KEY, code);
  });

  if (page.hasAttribute('data-posted')) {
    const pending = store.get(PENDING_KEY);
    if (pending) {
      store.set(MINE_KEY, pending);
      store.remove(PENDING_KEY);
    }
  }

  const mine = store.get(MINE_KEY);
  if (mine && CODE.test(mine)) {
    const card = page.querySelector('[data-mh-ref-card]');
    const link = `${page.dataset.shop}/?ref=${mine}`;
    const message = page.dataset.message;
    const note = card.querySelector('[data-mh-ref-status]');
    card.querySelector('[data-mh-ref-link]').value = link;
    card.querySelector('[data-mh-ref-code]').textContent = mine;
    card.hidden = false;
    page.querySelector('[data-mh-ref-form]').hidden = true;
    page.querySelector('[data-mh-ref-emailed]')?.setAttribute('hidden', '');

    card.querySelector('[data-mh-ref-copy]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(link);
        note.textContent = page.dataset.copied;
      } catch {
        card.querySelector('[data-mh-ref-link]').select();
        note.textContent = page.dataset.copyFailed;
      }
    });
    const share = card.querySelector('[data-mh-ref-share]');
    if (navigator.share) {
      share.addEventListener('click', () => navigator.share({ text: message, url: link }).catch(() => {}));
    } else {
      share.hidden = true;
    }
  }
}
