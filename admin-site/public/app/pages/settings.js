/** Settings: things the owner can change, and Security: how to log in and who can. */
import { qrSvg } from '../lib/tag.js';
import { ago, api, ask, button, copyButton, count, day, field, h, linkTo, moment, put, run, save, saved, sheet, tag, toast, watch } from '../lib/ui.js';
import { refresh, state } from '../main.js';
import { hasPasskeys, makePasskey, passwordKey } from '/in/keys.js';

const tabs = (on) => h('div.tabs', [['Studio', '#/settings'], ['Login and security', '#/settings/security']].map(([name, href]) => h('a', { href, 'aria-current': name === on ? 'page' : undefined }, name)));

/** A list the owner can add to and take from. `fields` says what each row holds. */
function editor(rows, fields, add) {
  const box = h('div.editor'); const all = [];
  const put = (row = {}) => {
    const inputs = Object.fromEntries(fields.map(([key, label, long]) => [key, h(long ? 'textarea' : 'input', { value: row[key] || '', 'aria-label': label, placeholder: label, ...(long ? { rows: 3 } : {}) })])); const item = { inputs };
    const el = h('div.edit', h('div.grow', Object.values(inputs)), button('Remove', { kind: 'quiet' }, () => { all.splice(all.indexOf(item), 1); el.remove(); box.dispatchEvent(new Event('input', { bubbles: true })); }));
    all.push(item); box.append(el); return inputs;
  };
  rows.forEach(put);
  return { el: h('div', box, button(add, {}, () => { Object.values(put())[0].focus(); })), read: () => all.map((i) => Object.fromEntries(Object.entries(i.inputs).map(([k, el]) => [k, el.value]))) };
}

export async function page(view) {
  const s = await api('settings'); const prefix = h('input', { value: s.prefix, maxLength: 12 });
  const couriers = editor(s.couriers, [['name', 'Name of the courier'], ['url', 'Tracking page, with {number} where the number goes']], 'Add a courier');
  const replies = editor(s.replies, [['title', 'Short name'], ['text', 'The answer. {name} becomes the buyer’s first name', true]], 'Add a ready answer');
  const links = editor(s.links, [['name', 'Name'], ['url', 'Link, starting with https://']], 'Add a link');
  put(view, h('header.top', h('h1', 'Settings')), tabs('Studio'), watch(h('div.make',
    h('fieldset', h('legend', 'Couriers'), h('p.soft', 'Shown when you mark an order as sent. With a tracking page, buyers get a link that opens their parcel.'), couriers.el),
    h('fieldset', h('legend', 'Ready answers'), h('p.soft', 'Pick these while you answer a message.'), replies.el),
    h('fieldset', h('legend', 'Chats in other apps'), h('p.soft', 'Buttons under Messages.'), links.el),
    h('fieldset', h('legend', 'Vouchers'), field('New voucher codes start with', prefix)),
    h('div.acts.stick', button('Save settings', { kind: 'main', done: 'Settings saved' }, async () => { await api('settings', { couriers: couriers.read(), replies: replies.read(), links: links.read(), prefix: prefix.value }); saved(); })))));
}

function passwordSheet(again) {
  const pass = h('input', { type: 'password', autocomplete: 'new-password', minLength: 10 }); const twice = h('input', { type: 'password', autocomplete: 'new-password' }); const code = h('input', { inputMode: 'numeric', maxLength: 6, autocomplete: 'one-time-code' });
  let setup = null; const second = h('div'); const next = h('button.btn.main', h('span', 'Next')); const one = h('div', h('p', 'Use at least 10 characters. A few words in a row are easy to remember and hard to guess.'), h('input', { type: 'email', value: state.me.email, autocomplete: 'username', hidden: true }), field('New password', pass), field('Type it again', twice));
  const form = h('form.keep', { novalidate: true }, one, second, h('div.acts', next)); const { close } = sheet(again ? 'Change your password' : 'Set a password', form);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(next, async () => {
      if (!setup) {
        if (pass.value.length < 10) throw new Error('Use at least 10 characters.');
        if (pass.value !== twice.value) throw new Error('The two passwords are not the same.');
        setup = await api('security/password/start', {}); one.hidden = true;
        second.append(h('p', 'Now add a code app, so a stolen password alone can’t get in. Open an authenticator app on your phone, such as Google Authenticator, and scan this.'), h('div.qr', { svg: qrSvg(setup.link) }),
          h('div.acts', linkTo('I’m on that phone, open the app', setup.link, { kind: 'quiet' }), copyButton('Copy the key instead', setup.secret, { kind: 'quiet' })), field('Type the 6 numbers it shows', code)); next.querySelector('span').textContent = 'Finish'; code.focus(); return;
      }
      const { backup } = await api('security/password', { key: await passwordKey(pass.value, setup), code: code.value });
      close(); await refresh();
      const text = `Marahuyo backup codes\nEach one works once if you lose your code app.\n\n${backup.join('\n')}\n`;
      sheet('Save your backup codes', h('p', 'If you lose your phone, one of these gets you in instead of the 6 numbers. Each works once. They are shown only now.'), h('ul.codes', backup.map((b) => h('li', h('b.code', b)))), h('div.acts', button('Save as a file', { kind: 'main' }, () => save('marahuyo-backup-codes.txt', text, 'text/plain')), copyButton('Copy them', text)));
    });
  });
}

export async function security(view, { me }) {
  const s = await api('security');
  const confirmBox = (title, text, yes, path, body, done) => async () => { if (await ask(title, text, yes)) { await api(`security/${path}`, body); toast(done); await refresh(); } };
  put(view, h('header.top', h('h1', 'Login and security')), tabs('Login and security'),
    h('div.split', h('div',
      h('section.card', h('h2', 'Passkeys'), h('p', 'Log in with your fingerprint, face or screen lock. This is the fastest and the safest way.'),
        s.keys.length > 0 && h('div.rows', s.keys.map((k) => h('div.row', h('span.grow', h('b', k.name), h('small', `Added ${day(k.created)}${k.used ? `, last used ${ago(k.used)}` : ''}`)), button('Remove', { kind: 'quiet' }, confirmBox('Remove this passkey?', `${k.name} can’t log in with it anymore.`, 'Remove', 'passkey/remove', { id: k.id }, 'Passkey removed'))))),
        hasPasskeys ? button('Add a passkey on this device', { kind: 'main', done: 'Passkey added' }, async () => { const answer = await makePasskey(await api('security/passkey/options', {})); await api('security/passkey', { answer }); try { localStorage.setItem('mh-passkey', '1'); } catch { /* private window */ } await refresh(); }) : h('p.soft', 'This browser can’t use passkeys.')),
      h('section.card', h('h2', 'Password and code'), h('p', s.hasPassword ? `Your password is set, together with a code app. ${count(s.backupLeft, 'backup code')} left.` : 'Set a password so you can log in on any device. It comes with a code from your phone.'), button(s.hasPassword ? 'Change password and code app' : 'Set a password', { kind: s.hasPassword ? 'line' : 'main' }, () => passwordSheet(s.hasPassword))),
      h('section.card', h('h2', 'Devices logged in'), h('div.rows', s.sessions.map((d) => h('div.row', h('span.grow', h('b', d.device), h('small', [d.place, d.here ? 'this device' : `last seen ${ago(d.seen)}`].filter(Boolean).join(', '))), !d.here && button('Log out', { kind: 'quiet' }, async () => { await api('security/session/remove', { id: d.id }); await refresh(); })))),
        s.sessions.length > 1 && button('Log out all other devices', { kind: 'risky' }, confirmBox('Log out all other devices?', 'Only this device stays logged in.', 'Log them out', 'session/remove', { id: 'others' }, 'Other devices are logged out')))),
    h('aside', me.owner && h('section.card', h('h2', 'Who can log in'), h('p.soft', 'Only people on your Shopify staff can ask to come in. They press “Continue with Shopify” on the login page, then you say yes here.'),
      h('div.rows', s.team.map((p) => h('div.row', h('span.grow', h('b', p.name), h('small', p.email)), p.owner ? tag('Owner', 'good') : p.status === 'ok' ? button('Block', { kind: 'quiet' }, confirmBox(`Block ${p.name}?`, 'They are logged out everywhere and can’t come back until you let them in.', 'Block', 'team', { id: p.id, allow: false }, 'Blocked')) : button('Let in', { kind: 'main' }, async () => { await api('security/team', { id: p.id, allow: true }); await refresh(); }))))),
    me.owner && h('section.card', h('h2', 'What happened here'), h('ol.trail', s.log.map((l) => h('li', h('b', l.what), h('small', `${l.who}, ${moment(l.at)}`))))))));
}
