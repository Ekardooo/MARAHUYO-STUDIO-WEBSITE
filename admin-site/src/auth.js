/**
 * The login. Only people on the shop's Shopify staff can ever get an account here:
 * the first login always goes through Shopify, and the owner approves everyone after the owner.
 * After that a person can use a password plus a 6-number code, or a passkey (fingerprint, face or screen lock).
 */
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import { note, tidy } from './db.js';
import { loginAddress, validLogin, whoIs } from './shopify.js';
import { DAY, Problem, b64u, cookie, cookies, hex, hmac, json, keyFor, limit, now, pick, same, seal, sha, text, token, unb64u, unlimit, unseal } from './util.js';

const SESSION = '__Host-mh';
const STEP = '__Host-mh-step';
const REMEMBER = 90 * DAY;
const SHORT = 12 * 3600;
/** Everyone but the owner confirms with Shopify again this often, so people who leave the Shopify staff lose access. */
const RECHECK = 30 * DAY;
/** The browser turns the password into a key this many times over, so the password itself is never sent. */
export const ROUNDS = 600000;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/* ---------- Sessions ---------- */
const device = (request) => {
  const ua = request.headers.get('User-Agent') || '';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Unknown device';
  const app = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'browser';
  return `${os}, ${app}`;
};
const place = (request) => [request.cf?.city, request.cf?.country].filter(Boolean).join(', ');
const visitor = (request) => request.headers.get('CF-Connecting-IP') || 'local';

async function begin(env, request, staff, remember, how) {
  const value = token(); const at = now(); const life = remember ? REMEMBER : SHORT;
  await env.DB.prepare('INSERT INTO sessions (id, staff_id, device, place, created, seen, expires) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(await sha(value), staff.id, device(request), place(request), at, at, at + life).run();
  await note(env, staff.name, `Logged in with ${how} on ${device(request)}`);
  await tidy(env, at);
  return [cookie(SESSION, value, remember ? { maxAge: life } : {}), cookie(STEP, '', { maxAge: 0 })];
}
const done = (setCookies, data = { next: 'in' }) => {
  const response = json(data);
  setCookies.forEach((c) => response.headers.append('Set-Cookie', c));
  return response;
};

const allowed = (staff) => staff && staff.status === 'ok' && (staff.owner || staff.confirmed > now() - RECHECK);

/** The person behind a request, or null. */
export async function who(env, request) {
  const value = cookies(request)[SESSION];
  if (!value) return null;
  const id = await sha(value);
  const row = await env.DB.prepare('SELECT staff.*, sessions.id AS session, sessions.seen, sessions.expires FROM sessions JOIN staff ON staff.id = sessions.staff_id WHERE sessions.id = ? AND sessions.expires > ?').bind(id, now()).first();
  if (!allowed(row)) return null;
  if (row.seen < now() - 3600) await env.DB.prepare('UPDATE sessions SET seen = ? WHERE id = ?').bind(now(), id).run();
  return row;
}

/* ---------- Half-finished steps (kept for a few minutes) ---------- */
async function putStep(env, kind, data, seconds = 600) {
  const value = token();
  await env.DB.prepare('INSERT INTO steps (id, kind, data, expires) VALUES (?, ?, ?, ?)').bind(await sha(value), kind, JSON.stringify(data), now() + seconds).run();
  return cookie(STEP, value, { maxAge: seconds });
}
async function getStep(env, request, kind, keep = false) {
  const value = cookies(request)[STEP];
  const id = value && await sha(value);
  const sql = keep ? 'SELECT data FROM steps WHERE id = ? AND kind = ? AND expires > ?' : 'DELETE FROM steps WHERE id = ? AND kind = ? AND expires > ? RETURNING data';
  const row = id && await env.DB.prepare(sql).bind(id, kind, now()).first();
  if (!row) throw new Problem(400, 'This took too long. Please start again.', { restart: true });
  return JSON.parse(row.data);
}

/* ---------- 6-number codes from an authenticator app (RFC 6238) ---------- */
function fromB32(value) {
  let bits = 0; let have = 0; const out = [];
  for (const ch of value) { bits = (bits << 5) | B32.indexOf(ch); have += 5; if (have >= 8) { have -= 8; out.push((bits >> have) & 255); } bits &= (1 << have) - 1; }
  return new Uint8Array(out);
}
export async function codeAt(secret, step) {
  const counter = new Uint8Array(8); new DataView(counter.buffer).setBigUint64(0, BigInt(step));
  const mac = await hmac(fromB32(secret), counter, 'SHA-1');
  const at = mac[19] & 15;
  return String((((mac[at] & 127) << 24) | (mac[at + 1] << 16) | (mac[at + 2] << 8) | mac[at + 3]) % 1000000).padStart(6, '0');
}
/** Returns the time step the code belongs to, or 0. Each code works once. */
async function checkCode(secret, code, after = 0) {
  const step = Math.floor(now() / 30);
  for (const s of [step, step - 1, step + 1]) if (s > after && same(await codeAt(secret, s), code)) return s;
  return 0;
}

const passHash = async (env, key) => hex(await hmac(await keyFor(env, 'password'), key));
const saltFor = async (env, email) => hex(await hmac(await keyFor(env, 'salt'), email)).slice(0, 32);
const cleanEmail = (value) => text(value, 254).toLowerCase();
const findStaff = (env, email) => env.DB.prepare('SELECT * FROM staff WHERE email = ?').bind(email).first();
const byId = (env, id) => env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(id).first();
const site = (request) => { const url = new URL(request.url); return { origin: url.origin, host: url.hostname }; };

/* ---------- Before login ---------- */
export async function login(request, env, path) {
  if (path === 'shopify' && request.method === 'GET') {
    const state = token(24);
    const step = await putStep(env, 'shopify', { state });
    return new Response(null, { status: 302, headers: { Location: loginAddress(env, `${site(request).origin}/auth/shopify/done`, state), 'Set-Cookie': step, 'Cache-Control': 'no-store' } });
  }
  if (path === 'shopify/done' && request.method === 'GET') return shopifyDone(request, env);
  if (request.method !== 'POST') throw new Problem(404, 'Not found');
  const body = await request.json().catch(() => ({}));

  if (path === 'start') {
    // The same answer for every email, so nobody can find out who has an account.
    return json({ salt: await saltFor(env, cleanEmail(body.email)), rounds: ROUNDS });
  }
  if (path === 'password') {
    const email = cleanEmail(body.email);
    await limit(env, `ip:${visitor(request)}`, 30, 900);
    await limit(env, `pass:${email}`, 6, 900);
    const staff = await findStaff(env, email);
    const right = same(staff?.pass || 'none', await passHash(env, text(body.key, 200)));
    if (!right || !allowed(staff) || !staff.totp) throw new Problem(401, 'That email and password don’t match.');
    await unlimit(env, `pass:${email}`);
    return done([await putStep(env, 'code', { id: staff.id, remember: Boolean(body.remember) })], { next: 'code' });
  }
  if (path === 'code') {
    const step = await getStep(env, request, 'code', true);
    await limit(env, `code:${step.id}`, 6, 900);
    const staff = await byId(env, step.id);
    const given = text(body.code, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
    let how = 'password and code';
    if (/^\d{6}$/.test(given)) {
      const used = await checkCode(await unseal(env, staff.totp), given, staff.totp_step);
      const taken = used && await env.DB.prepare('UPDATE staff SET totp_step = ?1 WHERE id = ?2 AND totp_step < ?1').bind(used, staff.id).run();
      if (!taken || !taken.meta.changes) throw new Problem(401, 'That code isn’t right. Codes change every 30 seconds, so use the newest one.');
    } else {
      const list = JSON.parse(staff.backup); const spent = await sha(`backup:${given}`);
      if (!list.includes(spent)) throw new Problem(401, 'That code isn’t right.');
      const taken = await env.DB.prepare('UPDATE staff SET backup = ? WHERE id = ? AND backup = ?').bind(JSON.stringify(list.filter((x) => x !== spent)), staff.id, staff.backup).run();
      if (!taken.meta.changes) throw new Problem(401, 'That code isn’t right.');
      how = 'password and a backup code';
    }
    if (!allowed(staff)) throw new Problem(401, 'This account can’t log in.');
    await getStep(env, request, 'code');
    await unlimit(env, `code:${staff.id}`);
    return done(await begin(env, request, staff, step.remember, how));
  }
  if (path === 'passkey/options') {
    const options = await generateAuthenticationOptions({ rpID: site(request).host, userVerification: 'required', allowCredentials: [] });
    return done([await putStep(env, 'passkey', { challenge: options.challenge })], options);
  }
  if (path === 'passkey') {
    await limit(env, `ip:${visitor(request)}`, 30, 900);
    const { challenge } = await getStep(env, request, 'passkey');
    const key = await env.DB.prepare('SELECT * FROM passkeys WHERE id = ?').bind(text(body.answer?.id, 1500)).first();
    if (!key) throw new Problem(401, 'This passkey isn’t known here. It may have been removed.');
    const check = await verifyAuthenticationResponse({
      response: body.answer, expectedChallenge: challenge, expectedOrigin: site(request).origin, expectedRPID: site(request).host, requireUserVerification: true,
      credential: { id: key.id, publicKey: unb64u(key.public_key), counter: key.counter, transports: JSON.parse(key.transports) },
    }).catch(() => ({ verified: false }));
    const staff = check.verified && await byId(env, key.staff_id);
    if (!allowed(staff)) throw new Problem(401, 'That passkey didn’t work. Please try again.');
    await env.DB.prepare('UPDATE passkeys SET counter = ?, used = ? WHERE id = ?').bind(check.authenticationInfo.newCounter, now(), key.id).run();
    return done(await begin(env, request, staff, Boolean(body.remember), 'a passkey'));
  }
  if (path === 'out') {
    const value = cookies(request)[SESSION];
    if (value) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha(value)).run();
    return done([cookie(SESSION, '', { maxAge: 0 })], { next: 'out' });
  }
  throw new Problem(404, 'Not found');
}

async function shopifyDone(request, env) {
  const back = (why) => new Response(null, { status: 302, headers: { Location: why ? `/?${new URLSearchParams({ why })}` : '/', 'Cache-Control': 'no-store' } });
  const params = new URL(request.url).searchParams;
  try {
    const { state } = await getStep(env, request, 'shopify');
    if (!same(params.get('state') || '', state) || !await validLogin(env, params)) return back('no');
    const user = await whoIs(env, params.get('code') || '');
    if (!user.email_verified || user.collaborator) return back('staff');
    const email = cleanEmail(user.email); const name = text(`${user.first_name || ''} ${user.last_name || ''}`, 80) || email;
    const id = String(user.id); const owner = user.account_owner ? 1 : 0;
    // The owner is in at once. Anyone else on the staff waits for the owner's yes in Settings.
    await env.DB.prepare(
      `INSERT INTO staff (id, email, name, owner, status, confirmed, created) VALUES (?1, ?2, ?3, ?4, CASE WHEN ?4 = 1 THEN 'ok' ELSE 'waiting' END, ?5, ?5)
       ON CONFLICT(id) DO UPDATE SET email = ?2, name = ?3, owner = ?4, confirmed = ?5, status = CASE WHEN ?4 = 1 THEN 'ok' ELSE status END`,
    ).bind(id, email, name, owner, now()).run();
    const staff = await byId(env, id);
    if (!allowed(staff)) { await note(env, name, 'Asked to be let in'); return back('wait'); }
    const response = back('');
    (await begin(env, request, staff, true, 'Shopify')).forEach((c) => response.headers.append('Set-Cookie', c));
    return response;
  } catch (error) {
    if (!(error instanceof Problem)) console.error('Shopify login failed', error);
    return back('no');
  }
}

/* ---------- After login: the Security part of Settings ---------- */
export async function security(request, env, me, path) {
  if (path === '' && request.method === 'GET') {
    const [keys, sessions, team, log] = (await env.DB.batch([
      env.DB.prepare('SELECT id, name, created, used FROM passkeys WHERE staff_id = ? ORDER BY created').bind(me.id),
      env.DB.prepare('SELECT id, device, place, created, seen FROM sessions WHERE staff_id = ? AND expires > ? ORDER BY seen DESC').bind(me.id, now()),
      env.DB.prepare('SELECT id, email, name, owner, status, created FROM staff ORDER BY owner DESC, created'),
      env.DB.prepare('SELECT at, who, what FROM log ORDER BY id DESC LIMIT 60'),
    ])).map((r) => r.results);
    return json({
      hasPassword: Boolean(me.pass && me.totp), backupLeft: JSON.parse(me.backup).length, keys,
      sessions: sessions.map(({ id, ...s }) => ({ ...s, id: id.slice(0, 16), here: id === me.session })),
      team: me.owner ? team : [], log: me.owner ? log : [],
    });
  }
  if (request.method !== 'POST') throw new Problem(404, 'Not found');
  const body = await request.json().catch(() => ({}));

  if (path === 'password/start') {
    const secret = pick(B32, 32);
    const label = encodeURIComponent(`Marahuyo:${me.email}`);
    return done([await putStep(env, 'totp', { secret }, 1800)], {
      salt: await saltFor(env, me.email), rounds: ROUNDS, secret, link: `otpauth://totp/${label}?secret=${secret}&issuer=Marahuyo&algorithm=SHA1&digits=6&period=30`,
    });
  }
  if (path === 'password') {
    const { secret } = await getStep(env, request, 'totp', true);
    if (!/^[0-9a-f]{64}$/.test(body.key || '')) throw new Problem(400, 'Please type a password.');
    await limit(env, `setup:${me.id}`, 10, 900);
    const used = await checkCode(secret, text(body.code, 10).replace(/\D/g, ''));
    if (!used) throw new Problem(400, 'That code isn’t right. Type the newest 6 numbers from the authenticator app.');
    await getStep(env, request, 'totp');
    const backup = Array.from({ length: 8 }, () => pick('ABCDEFGHJKMNPQRSTUVWXYZ', 10));
    await env.DB.batch([
      env.DB.prepare('UPDATE staff SET pass = ?, totp = ?, totp_step = ?, backup = ? WHERE id = ?')
        .bind(await passHash(env, body.key), await seal(env, secret), used, JSON.stringify(await Promise.all(backup.map((c) => sha(`backup:${c}`)))), me.id),
      env.DB.prepare('DELETE FROM sessions WHERE staff_id = ? AND id != ?').bind(me.id, me.session),
    ]);
    await note(env, me.name, 'Set a new password and code app. Other devices were logged out');
    return json({ backup: backup.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`) });
  }
  if (path === 'passkey/options') {
    const keys = (await env.DB.prepare('SELECT id, transports FROM passkeys WHERE staff_id = ?').bind(me.id).all()).results;
    const options = await generateRegistrationOptions({
      rpName: 'Marahuyo', rpID: site(request).host, userName: me.email, userDisplayName: me.name, userID: new TextEncoder().encode(me.id), attestationType: 'none',
      excludeCredentials: keys.map((k) => ({ id: k.id, transports: JSON.parse(k.transports) })), authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    return done([await putStep(env, 'newkey', { challenge: options.challenge })], options);
  }
  if (path === 'passkey') {
    const { challenge } = await getStep(env, request, 'newkey');
    const check = await verifyRegistrationResponse({ response: body.answer, expectedChallenge: challenge, expectedOrigin: site(request).origin, expectedRPID: site(request).host, requireUserVerification: true }).catch(() => ({ verified: false }));
    if (!check.verified) throw new Problem(400, 'The passkey could not be saved. Please try again.');
    const { credential } = check.registrationInfo;
    const name = text(body.name, 40) || device(request);
    await env.DB.prepare('INSERT INTO passkeys (id, staff_id, name, public_key, counter, transports, created) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(credential.id, me.id, name, b64u(credential.publicKey), credential.counter, JSON.stringify(credential.transports || []), now()).run();
    await note(env, me.name, `Added a passkey: ${name}`);
    return json({ ok: true });
  }
  if (path === 'passkey/remove') {
    await env.DB.prepare('DELETE FROM passkeys WHERE id = ? AND staff_id = ?').bind(text(body.id, 1500), me.id).run();
    await note(env, me.name, 'Removed a passkey');
    return json({ ok: true });
  }
  if (path === 'session/remove') {
    if (body.id === 'others') await env.DB.prepare('DELETE FROM sessions WHERE staff_id = ? AND id != ?').bind(me.id, me.session).run();
    else if (/^[0-9a-f]{16}$/.test(body.id || '')) await env.DB.prepare('DELETE FROM sessions WHERE staff_id = ? AND substr(id, 1, 16) = ?').bind(me.id, body.id).run();
    await note(env, me.name, 'Logged out another device');
    return json({ ok: true });
  }
  if (path === 'team') {
    if (!me.owner) throw new Problem(403, 'Only the owner can change this.');
    const them = await byId(env, text(body.id, 40));
    if (!them || them.owner) throw new Problem(400, 'This person can’t be changed.');
    const status = body.allow ? 'ok' : 'off';
    await env.DB.batch([
      env.DB.prepare('UPDATE staff SET status = ? WHERE id = ?').bind(status, them.id),
      ...(body.allow ? [] : [env.DB.prepare('DELETE FROM sessions WHERE staff_id = ?').bind(them.id)]),
    ]);
    await note(env, me.name, `${body.allow ? 'Let in' : 'Blocked'} ${them.name}`);
    return json({ ok: true });
  }
  throw new Problem(404, 'Not found');
}
