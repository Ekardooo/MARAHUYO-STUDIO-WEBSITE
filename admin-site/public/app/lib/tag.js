/* Draws the QR tags once and turns them into an SVG (screen), a PNG (chat) or a PDF (print). All sizes are in millimeters.
   A tag is { kind, code, link }. Kinds: voucher, keepsake (order code), card (gift card). No amount is ever printed on it.
   The look is the approved voucher tag, 50 x 90 mm. */
import { ART, INKS, LETTERS } from './art.js';
import qrcode from './qrcode.js';

export const TAG = { w: 50, h: 90, bleed: 3 };
const PANEL = { w: 30, h: 34.5 };

/* A drawing is a list of: {rect:[x,y,w,h]} {line:[x1,y1,x2,y2],lw} {ring:[x,y,r],lw} {path,scale,x,y,eo}, each with an ink. */
const art = (name, ink) => ({ path: ART[name].d, scale: 0.001, x: 0, y: 0, eo: ART[name].eo, ink });

export function qrPath(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      const from = c;
      while (c + 1 < n && qr.isDark(r, c + 1)) c++;
      d += `M${from} ${r}L${c + 1} ${r}L${c + 1} ${r + 1}L${from} ${r + 1}Z`;
    }
  }
  return { d, n };
}

/* The cream square with the QR and its code. It is also the sticker, so a sticker covers the same spot on a printed tag. */
function panel(x, y, { code, link }) {
  const { d, n } = qrPath(link);
  const unit = PANEL.w / (n + 8); // four empty squares on each side, which scanners need
  const out = [{ rect: [x, y, PANEL.w, PANEL.h], ink: 'cream' }, { path: d, scale: unit, x: x + 4 * unit, y: y + 4 * unit, ink: 'ink' }];
  const letters = [...code.toUpperCase()].filter((ch) => LETTERS[ch]);
  const gap = 0.06;
  const wide = letters.reduce((sum, ch) => sum + LETTERS[ch][1] / 1000 + gap, -gap);
  const size = Math.min(2.8, (PANEL.w - 3) / wide); // long codes get smaller letters
  let at = x + (PANEL.w - wide * size) / 2;
  for (const ch of letters) {
    out.push({ path: LETTERS[ch][0], scale: size / 1000, x: at, y: y + PANEL.h - 1.9, ink: 'ink' });
    at += (LETTERS[ch][1] / 1000 + gap) * size;
  }
  return out;
}
const bleedOf = (ink) => ({ rect: [-TAG.bleed, -TAG.bleed, TAG.w + 2 * TAG.bleed, TAG.h + 2 * TAG.bleed], ink });
const hole = { ring: [25, 8, 2], lw: 0.3, ink: 'gold' };
const face = (word) => [bleedOf('espresso'), hole, art('marahuyo', 'cream'), art(word, 'gold'), art('scan', 'cream')];
const FRONT = { voucher: face('voucher'), keepsake: face('keepsake'), card: face('card') };
const BACK = [bleedOf('cream'), hole, art('sun', 'gold'), art('name', 'espresso')];
const front = (tag) => [...FRONT[tag.kind], ...panel(10, 35.5, tag)];

function toSvg(ops, w, h, label) {
  const body = ops.map((o) => {
    const c = INKS[o.ink].hex;
    if (o.rect) return `<rect x="${o.rect[0]}" y="${o.rect[1]}" width="${o.rect[2]}" height="${o.rect[3]}" fill="${c}"/>`;
    if (o.ring) return `<circle cx="${o.ring[0]}" cy="${o.ring[1]}" r="${o.ring[2]}" fill="none" stroke="${c}" stroke-width="${o.lw}"/>`;
    return `<path transform="translate(${o.x} ${o.y}) scale(${o.scale})"${o.eo ? ' fill-rule="evenodd"' : ''} fill="${c}" d="${o.path}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" shape-rendering="geometricPrecision">${body}</svg>`;
}
/** The front of a tag as SVG text. The words in it are ours; a code only ever becomes shapes, never markup. */
export const tagSvg = (tag) => toSvg(front(tag), TAG.w, TAG.h, 'Tag with a QR code');
export const backSvg = () => toSvg(BACK, TAG.w, TAG.h, 'Back of the tag');
/** Only the QR code, for a small preview. */
export function qrSvg(link) {
  const { d, n } = qrPath(link);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${n + 8} ${n + 8}" role="img" aria-label="QR code" shape-rendering="crispEdges"><rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="${INKS.cream.hex}"/><path fill="${INKS.ink.hex}" d="${d}"/></svg>`;
}
/** The front of a tag as a picture to send in chat. */
export async function tagPng(tag) {
  const k = 24; const img = new Image(TAG.w * k, TAG.h * k);
  const url = URL.createObjectURL(new Blob([tagSvg(tag).replace('<svg ', `<svg width="${TAG.w * k}" height="${TAG.h * k}" `)], { type: 'image/svg+xml' }));
  try {
    img.src = url; await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: TAG.w * k, height: TAG.h * k });
    canvas.getContext('2d').drawImage(img, 0, 0);
    return await new Promise((done) => { canvas.toBlob(done, 'image/png'); });
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- PDF ---------- */
const num = (v) => String(+v.toFixed(4));
class Pdf {
  constructor(cmyk) { this.cmyk = cmyk; this.objects = [null, null]; this.pages = []; this.forms = {}; }
  add(body) { this.objects.push(body); return this.objects.length; }
  stream(dict, text) { return this.add(`<< ${dict} /Length ${text.length} >>\nstream\n${text}\nendstream`); }
  ink(name, line) {
    const c = INKS[name];
    if (this.cmyk) return `${c.cmyk.join(' ')} ${line ? 'K' : 'k'}`;
    return `${[1, 3, 5].map((i) => num(parseInt(c.hex.slice(i, i + 2), 16) / 255)).join(' ')} ${line ? 'RG' : 'rg'}`;
  }
  draw(ops) {
    return ops.map((o) => {
      if (o.form) return `q 1 0 0 1 ${num(o.x)} ${num(o.y)} cm /${o.form} Do Q`;
      if (o.rect) return `${this.ink(o.ink)} ${o.rect.map(num).join(' ')} re f`;
      if (o.line) return `${this.ink(o.ink, 1)} ${o.lw} w ${num(o.line[0])} ${num(o.line[1])} m ${num(o.line[2])} ${num(o.line[3])} l S`;
      if (o.ring) {
        const [x, y, r] = o.ring; const k = r * 0.5523;
        return `${this.ink(o.ink, 1)} ${o.lw} w ${[x + r, y].map(num).join(' ')} m `
          + [[x + r, y + k, x + k, y + r, x, y + r], [x - k, y + r, x - r, y + k, x - r, y], [x - r, y - k, x - k, y - r, x, y - r], [x + k, y - r, x + r, y - k, x + r, y]]
            .map((p) => `${p.map(num).join(' ')} c`).join(' ') + ' s';
      }
      const path = o.path.replace(/([MLCZ])([^MLCZ]*)/g, (_, op, args) => (op === 'Z' ? 'h ' : `${args.trim()} ${{ M: 'm', L: 'l', C: 'c' }[op]} `));
      return `q ${num(o.scale)} 0 0 ${num(o.scale)} ${num(o.x)} ${num(o.y)} cm ${this.ink(o.ink)} ${path}${o.eo ? 'f*' : 'f'} Q`;
    }).join('\n');
  }
  /* Art that repeats on every tag is stored once. */
  form(name, ops) {
    const b = TAG.bleed;
    this.forms[name] = this.stream(`/Type /XObject /Subtype /Form /BBox [${-b} ${-b} ${TAG.w + b} ${TAG.h + b}]`, this.draw(ops));
  }
  page(w, h, ops, bleed = 0) {
    const k = 72 / 25.4;
    const W = num((w + 2 * bleed) * k); const H = num((h + 2 * bleed) * k);
    const content = this.stream('', `q ${num(k)} 0 0 ${num(-k)} ${num(bleed * k)} ${num((h + bleed) * k)} cm\n${this.draw(ops)}\nQ`);
    const boxes = bleed ? ` /BleedBox [0 0 ${W} ${H}] /TrimBox [${num(bleed * k)} ${num(bleed * k)} ${num((w + bleed) * k)} ${num((h + bleed) * k)}]` : '';
    this.pages.push(this.add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}]${boxes} /Contents ${content} 0 R /Resources << /XObject << ${Object.entries(this.forms).map(([n, id]) => `/${n} ${id} 0 R`).join(' ')} >> >> >>`));
  }
  save() {
    this.objects[0] = '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>';
    this.objects[1] = `<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((p) => `${p} 0 R`).join(' ')}] >>`;
    let out = '%PDF-1.5\n'; const at = [];
    this.objects.forEach((body, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
    const start = out.length;
    out += `xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
    return `${out}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  }
}
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

/** Each one takes a list of tags and returns the text of a PDF file. */
export const PRINTS = {
  /* A4 sideways, ten tags that touch each other, then the backs. All backs are the same, so any two-sided setting lines up. */
  tags(tags) {
    const pdf = new Pdf(false); const cols = 5; const rows = 2; const W = 297; const H = 210;
    const x0 = (W - cols * TAG.w) / 2; const y0 = (H - rows * TAG.h) / 2;
    const spot = (i) => [x0 + (i % cols) * TAG.w, y0 + Math.floor(i / cols) * TAG.h];
    const marks = [];
    for (let c = 0; c <= cols; c++) for (const [a, b] of [[y0 - 9, y0 - 4], [y0 + rows * TAG.h + 4, y0 + rows * TAG.h + 9]]) marks.push({ line: [x0 + c * TAG.w, a, x0 + c * TAG.w, b], lw: 0.15, ink: 'cut' });
    for (let r = 0; r <= rows; r++) for (const [a, b] of [[x0 - 9, x0 - 4], [x0 + cols * TAG.w + 4, x0 + cols * TAG.w + 9]]) marks.push({ line: [a, y0 + r * TAG.h, b, y0 + r * TAG.h], lw: 0.15, ink: 'cut' });
    pdf.form('Front', FRONT[tags[0].kind]); pdf.form('Back', BACK);
    for (const group of chunks(tags, cols * rows)) {
      const place = (form) => (_, i) => { const [x, y] = spot(i); return { form, x, y }; };
      pdf.page(W, H, [...group.map(place('Front')), ...group.flatMap((tag, i) => { const [x, y] = spot(i); return panel(x + 10, y + 35.5, tag); }), ...marks]);
      pdf.page(W, H, [...Array.from({ length: cols * rows }, place('Back')), ...marks]);
    }
    return pdf.save();
  },
  /* A4 upright, 42 stickers with a thin line to cut on. */
  stickers(tags) {
    const pdf = new Pdf(false); const cols = 6; const rows = 7; const gap = 2;
    const x0 = (210 - cols * PANEL.w - (cols - 1) * gap) / 2; const y0 = (297 - rows * PANEL.h - (rows - 1) * gap) / 2;
    for (const group of chunks(tags, cols * rows)) {
      pdf.page(210, 297, group.flatMap((tag, i) => {
        const x = x0 + (i % cols) * (PANEL.w + gap); const y = y0 + Math.floor(i / cols) * (PANEL.h + gap);
        const [a, b, c, d] = [x, y, x + PANEL.w, y + PANEL.h];
        return [...panel(x, y, tag), ...[[a, b, c, b], [c, b, c, d], [c, d, a, d], [a, d, a, b]].map((line) => ({ line, lw: 0.1, ink: 'cut' }))];
      }));
    }
    return pdf.save();
  },
  /* For a print shop: one tag a page at true size with 3 mm extra on each side, print colors, and the back as the last page. */
  shop(tags) {
    const pdf = new Pdf(true);
    pdf.form('Front', FRONT[tags[0].kind]); pdf.form('Back', BACK);
    tags.forEach((tag) => pdf.page(TAG.w, TAG.h, [{ form: 'Front', x: 0, y: 0 }, ...panel(10, 35.5, tag)], TAG.bleed));
    pdf.page(TAG.w, TAG.h, [{ form: 'Back', x: 0, y: 0 }], TAG.bleed);
    return pdf.save();
  },
};
