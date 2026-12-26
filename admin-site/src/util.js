/** Small helpers shared by the whole server. */
const enc = new TextEncoder();

export class Problem extends Error {
  /** An error the person may see. `status` is the HTTP status. */
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
});

export const now = () => Math.floor(Date.now() / 1000);
export const DAY = 86400;

export const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const token = (size = 32) => b64u(crypto.getRandomValues(new Uint8Array(size)));
export const sha = async (text) => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));

async function hmacKey(secret, hash = 'SHA-256') {
  return crypto.subtle.importKey('raw', typeof secret === 'string' ? enc.encode(secret) : secret, { name: 'HMAC', hash }, false, ['sign']);
}
export const hmac = async (secret, data, hash) => new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret, hash), typeof data === 'string' ? enc.encode(data) : data));

/** Compares two strings without leaking where they differ. */
export function same(a, b) {
  const x = enc.encode(String(a)); const y = enc.encode(String(b));
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/** Random text from an alphabet, with every letter equally likely. */
export function pick(alphabet, length) {
  const limit = 256 - (256 % alphabet.length);
  let out = '';
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) if (byte < limit && out.length < length) out += alphabet[byte % alphabet.length];
  }
  return out;
}

/** Keys for different jobs, all made from the one Shopify secret, so there is nothing else to set up. */
export const keyFor = (env, job) => hmac(env.SHOPIFY_CLIENT_SECRET, `marahuyo:${job}`);

export async function seal(env, text) {
  const key = await crypto.subtle.importKey('raw', await keyFor(env, 'seal'), 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64u(iv)}.${b64u(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)))}`;
}
export async function unseal(env, sealed) {
  const [iv, body] = sealed.split('.').map(unb64u);
  const key = await crypto.subtle.importKey('raw', await keyFor(env, 'seal'), 'AES-GCM', false, ['decrypt']);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, body));
}

export function cookies(request) {
  return Object.fromEntries((request.headers.get('Cookie') || '').split(';').map((part) => part.trim().split(/=(.*)/s).slice(0, 2)).filter(([name]) => name));
}
export const cookie = (name, value, { maxAge, path = '/' } = {}) => `${name}=${value}; Path=${path}; HttpOnly; Secure; SameSite=Lax${maxAge === undefined ? '' : `; Max-Age=${maxAge}`}`;

/** Trims text and cuts it at a limit. Anything that is not text becomes ''. */
export const text = (value, max = 200) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, max) : '');
export const isEmail = (value) => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(value) && value.length <= 254;

/** Counts tries in a time window and refuses when there are too many. */
export async function limit(env, key, max, seconds, message = 'Too many tries. Please wait a few minutes.') {
  const at = now();
  const row = await env.DB.prepare(
    `INSERT INTO tries (key, count, until) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET count = CASE WHEN until < ?3 THEN 1 ELSE count + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END
     RETURNING count`,
  ).bind(key, at + seconds, at).first();
  if (row.count > max) throw new Problem(429, message);
}
export const unlimit = (env, key) => env.DB.prepare('DELETE FROM tries WHERE key = ?').bind(key).run();
