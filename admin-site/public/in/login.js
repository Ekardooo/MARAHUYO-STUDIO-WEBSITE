import { hasPasskeys, passwordKey, send, usePasskey } from './keys.js';

const $ = (id) => document.getElementById(id);
const sun = $('sun');
const rays = [...sun.querySelectorAll('.ray')];
rays.forEach((ray, i) => ray.style.setProperty('--i', i));
const light = (n) => rays.forEach((ray, i) => ray.classList.toggle('on', i < n));
const memory = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };

function say(words, where = 'say') {
  $(where).hidden = !words; $(where).textContent = words || '';
  if (!words) return;
  sun.classList.remove('no'); void sun.getBoundingClientRect(); sun.classList.add('no');
}

/** Runs one step: locks the buttons, makes the sun think, shows what went wrong. */
async function step(button, words, where, work) {
  const label = button.textContent; const all = document.querySelectorAll('button');
  say('', where); button.textContent = words; all.forEach((b) => { b.disabled = true; }); sun.classList.add('think');
  try { await work(); } catch (error) {
    say(error.message, where);
    if (error.data?.restart) { $('second').hidden = true; $('first').hidden = false; say(error.message); }
  } finally { button.textContent = label; all.forEach((b) => { b.disabled = false; }); sun.classList.remove('think'); progress(); }
}

function open() {
  light(7);
  const box = sun.getBoundingClientRect(); const dot = document.createElement('div');
  dot.id = 'rise'; dot.style.setProperty('--x', `${box.left + box.width / 2}px`); dot.style.setProperty('--y', `${box.top + box.height * 0.7}px`);
  document.body.append(dot);
  const go = () => location.replace(`/${location.hash}`);
  dot.addEventListener('animationend', go, { once: true }); setTimeout(go, 1200);
}

/* Rays light as the form fills in: 3 for the first page, all 7 with the code. */
function progress() {
  if ($('rise')) return;
  if (!$('second').hidden) { const code = $('code').value.replace(/\W/g, ''); light(3 + Math.floor((code.length / (backup ? 10 : 6)) * 4)); return; }
  light(($('email').validity.valid && $('email').value ? 1 : 0) + Math.min(2, Math.ceil($('password').value.length / 6)));
}
let backup = false;
document.addEventListener('input', progress);

$('peek').addEventListener('click', () => {
  const show = $('password').type === 'password';
  $('password').type = show ? 'text' : 'password'; $('peek').textContent = show ? 'Hide' : 'Show'; $('peek').setAttribute('aria-pressed', show);
});

$('first').addEventListener('submit', (event) => {
  event.preventDefault();
  const email = $('email').value.trim(); const password = $('password').value;
  if (!email || !password) { say('Type your email and password.'); (email ? $('password') : $('email')).focus(); return; }
  step($('enter'), 'Checking…', 'say', async () => {
    const key = await passwordKey(password, await send('/auth/start', { email }));
    await send('/auth/password', { email, key, remember: $('remember').checked });
    memory.set('mh-email', $('remember').checked ? email : '');
    $('password').value = ''; $('first').hidden = true; $('second').hidden = false; $('code').value = ''; $('code').focus();
  });
});

const check = () => step($('check'), 'Checking…', 'say2', async () => {
  const code = $('code').value;
  try { await send('/auth/code', { code }); } catch (error) { $('code').value = ''; $('code').focus(); throw error; }
  open();
});
$('second').addEventListener('submit', (event) => { event.preventDefault(); if ($('code').value.trim()) check(); else say('Type the code first.', 'say2'); });
$('code').addEventListener('input', () => {
  if (backup) return;
  $('code').value = $('code').value.replace(/\D/g, '').slice(0, 6);
  if ($('code').value.length === 6 && !$('check').disabled) check();
});
$('swap').addEventListener('click', () => {
  backup = !backup; const code = $('code');
  code.value = ''; code.classList.toggle('long', backup); code.maxLength = backup ? 14 : 6; code.inputMode = backup ? 'text' : 'numeric'; code.autocomplete = backup ? 'off' : 'one-time-code';
  $('how').textContent = backup ? 'Type one of the backup codes you saved. Each one works once.' : 'Type the 6 numbers from your authenticator app.';
  $('swap').textContent = backup ? 'Use the authenticator app' : 'Use a backup code';
  say('', 'say2'); progress(); code.focus();
});
$('back').addEventListener('click', () => { $('second').hidden = true; $('first').hidden = false; say('', 'say2'); progress(); $('password').focus(); });

$('passkey').addEventListener('click', () => step($('passkey'), 'Waiting for your device…', 'say', async () => {
  const answer = await usePasskey(await send('/auth/passkey/options'));
  await send('/auth/passkey', { answer, remember: $('remember').checked });
  memory.set('mh-passkey', '1');
  open();
}));

const why = new URLSearchParams(location.search).get('why');
if (why) {
  say({ staff: 'This account can’t log in here.', wait: 'Your request was sent. You can log in once it’s approved.' }[why] || 'That login didn’t go through. Please try again.');
  history.replaceState(null, '', '/' + location.hash);
}
$('email').value = memory.get('mh-email') || '';
$('passkey').hidden = !hasPasskeys;
// On a device that already used a passkey, that button comes first.
if (hasPasskeys && memory.get('mh-passkey')) { $('first').querySelector('h1').after($('say'), $('passkey')); $('passkey').className = 'go lead'; $('enter').className = 'other'; }
progress();
