// The QR code, the Susi card (90 x 50 mm) and the QR tile (50 x 50 mm), drawn at print size.
import qrcode from './vendor/qrcode.mjs';
const G = '#C9963B', E = '#2C1E16', C = '#F5EFE6', picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export const DPI = 600, mm = v => v / 25.4 * DPI;

export function drawQR(x, text, left, top, size) { // dark squares on cream, with the empty border that phones need
  const q = qrcode(0, 'Q'); q.addData(text); q.make(); const n = q.getModuleCount(), all = n + 8, s = size / all;
  x.fillStyle = C; x.fillRect(left, top, size, size); x.fillStyle = E;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) { const a = Math.round(left + (c + 4) * s), b = Math.round(top + (r + 4) * s); x.fillRect(a, b, Math.round(left + (c + 5) * s) - a, Math.round(top + (r + 5) * s) - b); }
}
const test = (x, w, h) => { // so a try-out never reaches a customer
  x.save(); x.translate(w / 2, h / 2); x.rotate(-Math.atan2(h, w)); x.fillStyle = G; x.fillRect(-w, -h * .1, w * 2, h * .2); x.fillStyle = E; x.font = `700 ${h * .11}px "Plus Jakarta Sans", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TEST ONLY, DON\'T PRINT', 0, 0); x.restore();
};
const fonts = () => Promise.all(['600 40px "Cormorant Garamond"', '600 40px "Plus Jakarta Sans"'].map(f => document.fonts.load(f))).catch(() => {});
export async function susiCard({ link, code, title, permanent }) {
  await fonts(); const [logo] = await Promise.all([picture('/gunita/img/gunita-dark.svg')]);
  const c = document.createElement('canvas'), W = c.width = Math.round(mm(90)), H = c.height = Math.round(mm(50)), x = c.getContext('2d');
  x.fillStyle = E; x.fillRect(0, 0, W, H); drawQR(x, link, mm(5), mm(7), mm(36));
  const L = mm(46), R = mm(85), mid = (L + R) / 2; x.drawImage(logo, mid - mm(12), mm(3.5), mm(24), mm(24 * 1300 / 2000)); x.textAlign = 'center';
  x.fillStyle = C; x.font = `500 ${mm(2.35)}px "Plus Jakarta Sans", sans-serif`; x.fillText('Scan, then type your secret numbers', mid, mm(24.6));
  x.fillStyle = G; x.font = `600 ${mm(9.4)}px "Cormorant Garamond", serif`; x.fillText(code.slice(0, 3) + ' ' + code.slice(3), mid, mm(34.4));
  x.fillStyle = C; let size = 3.6; const t = title || 'Alaalang kay ganda, muling makakasama.'; do { x.font = `600 ${mm(size)}px "Cormorant Garamond", serif`; size -= .1; } while (size > 2 && x.measureText(t).width > R - L); x.fillText(t, mid, mm(40.4), R - L);
  x.font = `500 ${mm(1.95)}px "Plus Jakarta Sans", sans-serif`; x.fillText('Keep this card. Anyone with it can open your memories.', W / 2, mm(47)); if (!permanent) test(x, W, H); return c;
}
export async function qrTile({ link, permanent }) {
  await fonts(); const sun = await picture('/gunita/img/sun-espresso.svg'), c = document.createElement('canvas'), W = c.width = c.height = Math.round(mm(50)), x = c.getContext('2d');
  x.fillStyle = C; x.fillRect(0, 0, W, W); drawQR(x, link, mm(5), mm(1), mm(40)); x.drawImage(sun, mm(8), mm(41.2), mm(12), mm(6.4)); x.fillStyle = E; x.textAlign = 'left'; x.font = `600 ${mm(4)}px "Cormorant Garamond", serif`; x.fillText('Scan to see it move', mm(21.5), mm(45.8)); if (!permanent) test(x, W, W); return c;
}
// One A4 page at true size: the card, the tile and cut marks.
export async function printSheet(info) {
  const parts = [[await susiCard(info), 90, 50, 20, 25], [await qrTile(info), 50, 50, 20, 95]], pt = v => (v * 72 / 25.4).toFixed(3), enc = new TextEncoder(), out = [], at = []; let size = 0;
  const put = d => { const b = typeof d === 'string' ? enc.encode(d) : d; out.push(b); size += b.length; }, obj = (n, head, body) => { at[n] = size; put(`${n} 0 obj\n${head}\n`); if (body) { put('stream\n'); put(body); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n'); let draw = '0.17 0.12 0.09 RG 0.4 w\n';
  for (const [i, [, w, h, l, t]] of parts.entries()) { const y = 297 - t - h; draw += `q ${pt(w)} 0 0 ${pt(h)} ${pt(l)} ${pt(y)} cm /I${i} Do Q\n`; for (const [a, b] of [[l, y], [l + w, y], [l, y + h], [l + w, y + h]]) { const sx = a === l ? -1 : 1, sy = b === y ? -1 : 1; draw += `${pt(a + sx * 2)} ${pt(b)} m ${pt(a + sx * 6)} ${pt(b)} l S ${pt(a)} ${pt(b + sy * 2)} m ${pt(a)} ${pt(b + sy * 6)} l S\n`; } }
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(210)} ${pt(297)}] /Contents 4 0 R /Resources << /XObject << /I0 5 0 R /I1 6 0 R >> >> >>`);
  const d = enc.encode(draw); obj(4, `<< /Length ${d.length} >>`, d);
  for (const [i, [c]] of parts.entries()) { const b = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', .96))).arrayBuffer()); obj(5 + i, `<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${b.length} >>`, b); }
  const x = size; put(`xref\n0 7\n0000000000 65535 f \n${[1, 2, 3, 4, 5, 6].map(n => String(at[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`); return new Blob(out, { type: 'application/pdf' });
}
