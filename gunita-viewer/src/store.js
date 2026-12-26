// Records. The tables make themselves the first time the site runs.
import { unseal } from './keys.js';

export const THEMES = ['gabi', 'umaga', 'ginto'];          // espresso night, cream morning, gold sunrise
export const LAYOUTS = ['hanay', 'parisukat', 'kuwento'];  // one by one, grid, story line
export const PRODUCTS = ['gunita', 'pahina'];
export const SOURCES = ['shop', 'chat', 'tiktok', 'shopee', 'other'];

const TABLES = [
  `CREATE TABLE IF NOT EXISTS gunita_batch (
    id TEXT PRIMARY KEY, token TEXT UNIQUE, order_ref TEXT NOT NULL, source TEXT NOT NULL, product TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '', for_name TEXT NOT NULL DEFAULT '', from_name TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
    theme TEXT NOT NULL, layout TEXT NOT NULL, cover TEXT NOT NULL DEFAULT '', status TEXT NOT NULL,
    paid_at INTEGER, paid_by TEXT, code TEXT, code_ver INTEGER NOT NULL DEFAULT 0,
    tries INTEGER NOT NULL DEFAULT 0, locks INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0,
    targets_key TEXT, targets_items TEXT, opens INTEGER NOT NULL DEFAULT 0, last_open INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS gunita_item (
    id TEXT PRIMARY KEY, batch_id TEXT NOT NULL, pos INTEGER NOT NULL, title TEXT NOT NULL DEFAULT '', caption TEXT NOT NULL DEFAULT '',
    photo_key TEXT, photo_w INTEGER, photo_h INTEGER, score INTEGER,
    video_key TEXT, video_w INTEGER, video_h INTEGER, dur REAL, video_size INTEGER)`,
  'CREATE TABLE IF NOT EXISTS gunita_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS gunita_item_batch ON gunita_item (batch_id, pos)',
  'CREATE INDEX IF NOT EXISTS gunita_batch_order ON gunita_batch (order_ref)',
];
let ready = null;
export function ensure(env) { return ready ||= env.DB.batch(TABLES.map(t => env.DB.prepare(t))).catch(e => { ready = null; throw e; }); }

export const itemsOf = async (env, id) => (await env.DB.prepare('SELECT * FROM gunita_item WHERE batch_id = ? ORDER BY pos, id').bind(id).all()).results;

export async function batchOut(env, url, b, items) {
  const { token, code, tries, locks, locked_until, targets_key, targets_items, ...rest } = b, base = `/api/admin/gunita/batches/${b.id}/items`;
  const v = k => k.split('/').pop().slice(0, 8);
  return {
    ...rest,
    paused_until: locked_until > Date.now() ? locked_until : 0,
    link: token ? (env.GUNITA_LINK || `${url.origin}/g/{token}`).replace('{token}', token) : null,
    open_path: token ? `/g/${token}` : null,
    permanent: !!env.GUNITA_LINK, storage: !!env.MEDIA,
    code: code ? await unseal(env, code) : null,
    scannable: !!targets_key,
    items: items.map(i => ({
      id: i.id, title: i.title, caption: i.caption, score: i.score,
      photo: i.photo_key ? { url: `${base}/${i.id}/photo?v=${v(i.photo_key)}`, v: v(i.photo_key), w: i.photo_w, h: i.photo_h } : null,
      video: i.video_key ? { url: `${base}/${i.id}/video?v=${v(i.video_key)}`, w: i.video_w, h: i.video_h, dur: i.dur, size: i.video_size } : null,
    })),
  };
}
