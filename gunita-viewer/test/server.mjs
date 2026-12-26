// Starts the viewer locally with an empty, throwaway set of records and files.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export const KEY = 'local-test-key';
export async function start(port, vars = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'gunita-'));
  const args = ['wrangler', 'dev', '--port', port, '--ip', '127.0.0.1', '--persist-to', dir, '--inspector-port', port + 1000, '--show-interactive-dev-session=false', '--var', `ADMIN_KEY:${KEY}`];
  for (const k in vars) args.push('--var', `${k}:${vars[k]}`);
  const p = spawn('npx', args.map(String), { cwd: new URL('..', import.meta.url).pathname, detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' } });
  let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) { try { if ((await fetch(base + '/api/admin/gunita')).status === 401) break; } catch {} if (i > 120) { try { process.kill(-p.pid); } catch {} throw new Error('did not start\n' + log); } await new Promise(r => setTimeout(r, 250)); }
  const admin = async (path, o = {}) => { const r = await fetch(`${base}/api/admin/gunita${path}`, { ...o, headers: { Authorization: `Bearer ${KEY}`, 'X-MH': '1', ...(o.json ? { 'Content-Type': 'application/json' } : {}), ...o.headers }, body: o.json ? JSON.stringify(o.json) : o.body }); return { status: r.status, headers: r.headers, data: /json/.test(r.headers.get('content-type')) ? await r.json() : new Uint8Array(await r.arrayBuffer()) }; };
  return { base, admin, log: () => log, stop() { try { process.kill(-p.pid); } catch {} rmSync(dir, { recursive: true, force: true }); } };
}
