/** Starts the real server (the same code Cloudflare runs) next to a pretend Shopify. Used by the tests, and by `npm run try`. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECRET, makeShop, serve } from './fake-shopify.js';

export async function start(port = 8790) {
  const shop = makeShop(); const fake = await serve(shop); const data = mkdtempSync(join(tmpdir(), 'mh-admin-'));
  const child = spawn('npx', ['wrangler', 'dev', '--port', port, '--ip', '127.0.0.1', '--persist-to', data, '--var', 'SHOPIFY_CLIENT_ID:test-id', `SHOPIFY_CLIENT_SECRET:${SECRET}`, `SHOPIFY_ORIGIN:${fake.origin}`],
    { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, detached: true });
  let out = ''; child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
  const origin = `http://localhost:${port}`;
  const stop = () => { try { process.kill(-child.pid); } catch { /* already gone */ } fake.server.close(); fake.server.closeAllConnections(); rmSync(data, { recursive: true, force: true }); };
  for (let i = 0; ; i++) {
    if (await fetch(`http://127.0.0.1:${port}/robots.txt`).then((r) => r.ok, () => false)) break;
    if (i > 120) { stop(); throw new Error(`The server did not start.\n${out}`); }
    await new Promise((r) => { setTimeout(r, 500); });
  }
  return { shop, origin, stop, log: () => out };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { origin, stop } = await start(Number(process.argv[2]) || 8790);
  ['SIGINT', 'SIGTERM'].forEach((signal) => process.on(signal, () => { stop(); process.exit(); }));
  console.log(`Open ${origin} and press “Continue with Shopify”. Everything in it is made up. Ctrl+C stops it.`);
}
