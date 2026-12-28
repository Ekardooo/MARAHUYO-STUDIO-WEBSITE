/** Puts the Gunita pages' files into this website's own files. Runs by itself before every `wrangler dev` and `wrangler deploy`. */
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../../gunita-viewer/public/gunita', import.meta.url)); const to = fileURLToPath(new URL('../public/gunita', import.meta.url));
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
