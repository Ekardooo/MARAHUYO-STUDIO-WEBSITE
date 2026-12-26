// Packs the photo tracker (MindAR 1.2.5, MIT) into one file. Only needed when MindAR is updated.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const at = p => new URL('../' + p, import.meta.url).pathname;
const entry = readFileSync(at('node_modules/mind-ar/dist/mindar-image.prod.js'), 'utf8');
const [, c, k, file] = entry.match(/import \{ (\w+) as \w+, (\w+) as \w+ \} from "\.\/(controller-[\w-]+\.js)"/);
await build({ stdin: { contents: `export { ${c} as Controller, ${k} as Compiler } from './node_modules/mind-ar/dist/${file}';`, resolveDir: at('.') }, bundle: true, external: ['util', 'buffer', 'string_decoder', 'safe-buffer'], minify: true, format: 'esm', target: ['safari15', 'chrome100'], legalComments: 'inline', outfile: at('public/gunita/vendor/tracker.js') });
writeFileSync(at('public/gunita/vendor/LICENSES.txt'), 'tracker.js: MindAR 1.2.5, MIT License\n' + readFileSync(at('node_modules/mind-ar/LICENSE'), 'utf8') + '\nTensorFlow.js (inside tracker.js): Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0\n\nqrcode.mjs: qrcode-generator 2.0.4, MIT License, (c) Kazuhiko Arase\nQR Code is a registered trademark of DENSO WAVE INCORPORATED.\n\nFonts: Cormorant Garamond and Plus Jakarta Sans, SIL Open Font License 1.1\n');
copyFileSync(at('node_modules/qrcode-generator/dist/qrcode.mjs'), at('public/gunita/vendor/qrcode.mjs'));
await build({ entryPoints: [at('tools/video.src.js')], bundle: true, minify: true, format: 'esm', target: ['safari17', 'chrome110'], legalComments: 'inline', outfile: at('public/gunita/vendor/video.js') });
writeFileSync(at('public/gunita/vendor/LICENSES.txt'), readFileSync(at('public/gunita/vendor/LICENSES.txt'), 'utf8') + '\nvideo.js: Mediabunny, Mozilla Public License 2.0, unmodified, source at https://github.com/Vanilagy/mediabunny\n');
