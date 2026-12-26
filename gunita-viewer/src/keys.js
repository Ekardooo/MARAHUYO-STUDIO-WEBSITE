// Random links, six-number codes, and the pass that a phone keeps after the right code.
const ABC = '0123456789abcdefghjkmnpqrstvwxyz', enc = new TextEncoder(), dec = new TextDecoder();
const rand = n => crypto.getRandomValues(new Uint8Array(n));
export const newId = () => [...rand(12)].map(b => ABC[b & 31]).join('');
export const newToken = () => [...rand(20)].map(b => ABC[b & 31]).join(''); // 100 random bits, can't be guessed
export function newCode() { // even odds for every number, and none of the ones people try first
  for (;;) {
    const v = crypto.getRandomValues(new Uint32Array(1))[0];
    if (v >= 4294000000) continue;
    const c = String(v % 1000000).padStart(6, '0'), d = [...c].map(Number);
    const run = s => d.every((x, i) => !i || x - d[i - 1] === s);
    if (new Set(d).size > 2 && !run(1) && !run(-1)) return c;
  }
}

const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// The site secret: the GUNITA_SECRET setting, or one made on first use and kept in the records.
const cache = new WeakMap();
async function keys(env) {
  const holder = env.DB; let k = cache.get(holder);
  if (k && k.from === (env.GUNITA_SECRET || '')) return k;
  let s = env.GUNITA_SECRET;
  if (!s) {
    await env.DB.prepare("INSERT OR IGNORE INTO gunita_meta (k, v) VALUES ('secret', ?)").bind(b64(rand(32))).run();
    s = (await env.DB.prepare("SELECT v FROM gunita_meta WHERE k = 'secret'").first()).v;
  }
  const part = async name => crypto.subtle.digest('SHA-256', enc.encode(`${name}|${s}`));
  k = {
    from: env.GUNITA_SECRET || '',
    seal: await crypto.subtle.importKey('raw', await part('code'), 'AES-GCM', false, ['encrypt', 'decrypt']),
    sign: await crypto.subtle.importKey('raw', await part('pass'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']),
  };
  cache.set(holder, k); return k;
}
export async function seal(env, t) { const iv = rand(12); return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, (await keys(env)).seal, enc.encode(t))); }
export async function unseal(env, s) { try { const [iv, d] = s.split('.').map(un64); return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, (await keys(env)).seal, d)); } catch { return null; } }
export function sameText(a, b) { const x = enc.encode(a), y = enc.encode(b); if (x.length !== y.length) return false; let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return !d; }

const YEAR = 365 * 86400;
const name = b => `gunita_${b.token.slice(0, 10)}`;
export async function makePass(env, b, url, life = YEAR) {
  const exp = Math.floor(Date.now() / 1000) + life, t = `${b.id}.${b.code_ver}.${exp}`;
  const sig = b64(await crypto.subtle.sign('HMAC', (await keys(env)).sign, enc.encode(t)));
  return `${name(b)}=${life ? `${t}.${sig}` : ''}; Path=/; Max-Age=${life}; HttpOnly; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`;
}
export async function checkPass(env, request, b) {
  const c = (request.headers.get('Cookie') || '').split(/;\s*/).find(x => x.startsWith(name(b) + '='));
  if (!c) return false;
  const [id, ver, exp, sig] = c.slice(name(b).length + 1).split('.');
  if (id !== b.id || +ver !== b.code_ver || !(+exp > Date.now() / 1000) || !sig) return false;
  try { return await crypto.subtle.verify('HMAC', (await keys(env)).sign, un64(sig), enc.encode(`${id}.${ver}.${exp}`)); } catch { return false; }
}
