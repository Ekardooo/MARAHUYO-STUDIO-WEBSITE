/** The admin's own records. Orders, customers and vouchers stay in Shopify and are never copied here. */
const TABLES = [
  `CREATE TABLE IF NOT EXISTS staff (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, owner INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'waiting', confirmed INTEGER NOT NULL, pass TEXT, totp TEXT, totp_step INTEGER NOT NULL DEFAULT 0, backup TEXT NOT NULL DEFAULT '[]', created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, staff_id TEXT NOT NULL, name TEXT NOT NULL, public_key TEXT NOT NULL, counter INTEGER NOT NULL DEFAULT 0,
    transports TEXT NOT NULL DEFAULT '[]', created INTEGER NOT NULL, used INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, staff_id TEXT NOT NULL, device TEXT NOT NULL, place TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS steps (id TEXT PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tries (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS threads (id INTEGER PRIMARY KEY AUTOINCREMENT, link TEXT UNIQUE NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', name TEXT NOT NULL, email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '', customer_id TEXT NOT NULL DEFAULT '', order_name TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', unread INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS threads_updated ON threads (kind, updated)`,
  `CREATE INDEX IF NOT EXISTS threads_customer ON threads (customer_id)`,
  `CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, thread_id INTEGER NOT NULL, side TEXT NOT NULL, who TEXT NOT NULL, body TEXT NOT NULL, photos TEXT NOT NULL DEFAULT '[]', at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS posts_thread ON posts (thread_id)`,
  `CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, thread_id INTEGER NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL, at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT NOT NULL DEFAULT 'waiting', name TEXT NOT NULL, email TEXT NOT NULL, rating INTEGER NOT NULL, keepsake TEXT NOT NULL,
    occasion TEXT NOT NULL, quote TEXT NOT NULL, entry_id TEXT, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS order_codes (code TEXT PRIMARY KEY, name TEXT NOT NULL, source TEXT NOT NULL, amount INTEGER NOT NULL, items TEXT NOT NULL, note TEXT NOT NULL, gift_card_id TEXT, entry_id TEXT, discount_id TEXT, discount_code TEXT,
    status TEXT NOT NULL DEFAULT 'making', who TEXT NOT NULL, created INTEGER NOT NULL)`,
];

let ready = null;
/** Makes the tables the first time the server runs, so nobody has to run a command. */
export function prepare(env) {
  ready ??= env.DB.batch(TABLES.map((sql) => env.DB.prepare(sql))).catch((error) => { ready = null; throw error; });
  return ready;
}

/** Throws away what is no longer needed. Runs now and then, after a login. */
export async function tidy(env, at) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(at),
    env.DB.prepare('DELETE FROM steps WHERE expires < ?').bind(at),
    env.DB.prepare('DELETE FROM tries WHERE until < ?').bind(at),
    env.DB.prepare('DELETE FROM log WHERE at < ?').bind(at - 365 * 86400),
  ]);
}

export const note = (env, who, what) => env.DB.prepare('INSERT INTO log (at, who, what) VALUES (?, ?, ?)').bind(Math.floor(Date.now() / 1000), who, what).run();
