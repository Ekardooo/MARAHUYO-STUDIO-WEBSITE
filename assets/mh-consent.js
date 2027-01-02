// Promotional-use consent: buyers must answer Yes or No before any checkout.
// Answer lives on the cart attribute "Promotional use consent" (shows on the order).
// Inline choices: [data-mh-consent] (cart drawer, cart page). Elsewhere (studio "Checkout now", links) a dialog asks first.
const KEY = 'Promotional use consent';
// Only Yes or No counts. The page itself also carries data-mh-consent, so the choices are always looked up as fieldset[data-mh-consent].
let answer = ['Yes', 'No'].includes(window.mhConsent) ? window.mhConsent : '';
let pending = null;

const root = document.documentElement;
const dialog = () => document.getElementById('mh-consent-dialog');

function sync() {
  root.dataset.mhConsent = answer ? 'done' : 'open';
  if (!answer) return;
  document.querySelectorAll('fieldset[data-mh-consent] input[type="radio"]').forEach((r) => {
    if (r.checked !== (r.value === answer)) r.checked = r.value === answer;
  });
  document.querySelectorAll('[data-mh-consent-error]').forEach((e) => { e.hidden = true; });
}

async function save(value) {
  answer = value;
  window.mhConsent = value;
  sync();
  try {
    await fetch('/cart/update.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ attributes: { [KEY]: value } }),
    });
  } catch (err) {
    // The inline radios still post with the cart form, so the answer reaches the order either way.
  }
}

function isCheckoutButton(el) {
  if (!el) return false;
  if (el.name === 'checkout') return true;
  return el.name === 'return_to' && /\/checkout/.test(el.value || '');
}

// Ask inline when the form has the choice, otherwise open the dialog. Returns true when checkout must wait.
function block(form, resume) {
  const inline = form && form.querySelector('[data-mh-consent]');
  const drawerInline = !inline && form && form.id === 'cart-drawer-form' ? document.querySelector('#cart-drawer [data-mh-consent]') : null;
  const box = inline || drawerInline;
  if (box) {
    const err = box.querySelector('[data-mh-consent-error]');
    if (err) err.hidden = false;
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    box.querySelector('input[type="radio"]')?.focus({ preventScroll: true });
    return;
  }
  const d = dialog();
  if (!d) return;
  pending = resume;
  d.showModal();
}

document.addEventListener('change', (event) => {
  const radio = event.target.closest?.('fieldset[data-mh-consent] input[type="radio"]');
  if (radio && radio.checked) save(radio.value);
});

// Clicks on checkout buttons and checkout links (capture phase, before the studio and cart scripts).
document.addEventListener('click', (event) => {
  if (answer) return;
  const answerBtn = event.target.closest?.('[data-mh-consent-answer]');
  if (answerBtn) return;
  const btn = event.target.closest?.('button[type="submit"], input[type="submit"]');
  if (btn && isCheckoutButton(btn)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    block(btn.form, () => btn.click());
    return;
  }
  const link = event.target.closest?.('a[href^="/checkout"], a[href^="/cart/c/"], a[href*="/checkouts/"]');
  if (link) {
    event.preventDefault();
    event.stopImmediatePropagation();
    block(null, () => { window.location.href = link.href; });
  }
}, true);

// Enter key or scripted submits.
document.addEventListener('submit', (event) => {
  if (answer) return;
  const form = event.target;
  const submitter = event.submitter;
  const viaHidden = form.querySelector?.('input[type="hidden"][name="return_to"][value*="/checkout"]');
  if (!isCheckoutButton(submitter) && !viaHidden) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  block(form, () => (submitter ? submitter.click() : form.requestSubmit()));
}, true);

document.addEventListener('click', async (event) => {
  const choice = event.target.closest?.('[data-mh-consent-answer]');
  if (!choice) return;
  const d = dialog();
  const value = choice.dataset.mhConsentAnswer;
  if (value === 'back') { pending = null; d?.close(); return; }
  await save(value);
  d?.close();
  const resume = pending;
  pending = null;
  if (resume) resume();
});

// Cart partials re-render after every cart change; keep the picked answer shown.
new MutationObserver(() => { if (answer) sync(); }).observe(document.body, { childList: true, subtree: true });
sync();
