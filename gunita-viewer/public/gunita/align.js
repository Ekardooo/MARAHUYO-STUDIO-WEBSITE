// Holds on to a photo once it is found: compares about sixty small patches of the print with the camera picture,
// from rough to fine, and works out the exact position of the paper to a fraction of a pixel.
import { squareTo } from './warp.js';

const HALF = 4, SIDE = HALF * 2 + 1, AREA = SIDE * SIDE;

function half({ d, w, h }) { const W = w >> 1, H = h >> 1, o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0, a = y * 2 * w, k = y * W; x < W; x++, a += 2) o[k + x] = (d[a] + d[a + 1] + d[a + w] + d[a + w + 1]) / 4; return { d: o, w: W, h: H }; }
export function grey(canvas) { const { data, width: w, height: h } = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height), d = new Float32Array(w * h); for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = .299 * data[j] + .587 * data[j + 1] + .114 * data[j + 2]; return { d, w, h }; }

// The print, at several sizes, each with its clearest spots chosen evenly over the paper.
export function makePrint(canvas) {
  const levels = []; let g = grey(canvas);
  while (Math.min(g.w, g.h) >= 40) { levels.push({ ...g, spots: spots(g) }); g = half(g); }
  return levels;
}
function spots({ d, w, h }) {
  const nx = w < h ? 7 : 9, ny = w < h ? 9 : 7, best = Array(nx * ny).fill(null), m = HALF + 1;
  for (let y = m; y < h - m; y += 1) for (let x = m; x < w - m; x += 1) {
    if ((w > 200) && ((x | y) & 1)) continue;
    let a = 0, b = 0, c = 0;
    for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) { const k = (y + j) * w + x + i, gx = d[k + 1] - d[k - 1], gy = d[k + w] - d[k - w]; a += gx * gx; b += gx * gy; c += gy * gy; }
    const s = (a + c) / 2 - Math.sqrt(((a - c) / 2) ** 2 + b * b), cell = Math.min(ny - 1, y * ny / h | 0) * nx + Math.min(nx - 1, x * nx / w | 0);
    if (s > 250 && (!best[cell] || s > best[cell].s)) best[cell] = { x, y, s };
  }
  return best.filter(Boolean).map(({ x, y }) => {
    const t = new Float32Array(AREA); let mean = 0, k = 0;
    for (let j = -HALF; j <= HALF; j++) for (let i = -HALF; i <= HALF; i++) mean += t[k++] = d[(y + j) * w + x + i];
    mean /= AREA; let n = 0; for (k = 0; k < AREA; k++) { t[k] -= mean; n += t[k] * t[k]; } n = Math.sqrt(n) || 1; for (k = 0; k < AREA; k++) t[k] /= n;
    return { x: (x + .5) / w, y: (y + .5) / h, t };
  });
}
export function makeView(canvas) { const v = [grey(canvas)]; while (v.length < 4) v.push(half(v.at(-1))); return v; }

const buf = new Float32Array(41 * 41), score = new Float32Array(33 * 33);
// One pass at one size: where did each spot move to? Everything is in units of the print (0 to 1) and of the camera picture (0 to 1).
function pass(H, level, view, R) {
  const { w, h } = level, V = view.d, vw = view.w, vh = view.h, out = [], n = SIDE + 2 * R, r = HALF + R, S = 2 * R + 1;
  for (const s of level.spots) {
    let inside = true, k = 0;
    for (let j = -r; j <= r && inside; j++) for (let i = -r; i <= r; i++) {
      const u = s.x + i / w, v = s.y + j / h, q = H[6] * u + H[7] * v + H[8], X = (H[0] * u + H[1] * v + H[2]) / q * vw - .5, Y = (H[3] * u + H[4] * v + H[5]) / q * vh - .5, x = X | 0, y = Y | 0;
      if (X < 0 || Y < 0 || x >= vw - 1 || y >= vh - 1) { inside = false; break; }
      const fx = X - x, fy = Y - y, o = y * vw + x; buf[k++] = (V[o] * (1 - fx) + V[o + 1] * fx) * (1 - fy) + (V[o + vw] * (1 - fx) + V[o + vw + 1] * fx) * fy;
    }
    if (!inside) continue;
    let top = -1, bx = 0, by = 0;
    for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) {
      let sum = 0, sq = 0, dot = 0, t = 0;
      for (let j = 0; j < SIDE; j++) { let o = (dy + j) * n + dx; for (let i = 0; i < SIDE; i++, o++) { const p = buf[o]; sum += p; sq += p * p; dot += p * s.t[t++]; } }
      const c = dot / Math.sqrt(Math.max(60, sq - sum * sum / AREA)); score[dy * S + dx] = c; if (c > top) { top = c; bx = dx; by = dy; }
    }
    let ox = 0, oy = 0; // the peak between pixels
    const fine = (a, b, c) => { const e = a - 2 * b + c; return e < -1e-6 ? Math.max(-.5, Math.min(.5, (a - c) / (2 * e))) : 0; };
    if (bx > 0 && bx < S - 1) ox = fine(score[by * S + bx - 1], top, score[by * S + bx + 1]);
    if (by > 0 && by < S - 1) oy = fine(score[(by - 1) * S + bx], top, score[(by + 1) * S + bx]);
    const u = s.x + (bx - R + ox) / w, v = s.y + (by - R + oy) / h, q = H[6] * u + H[7] * v + H[8];
    out.push({ u: s.x, v: s.y, x: (H[0] * u + H[1] * v + H[2]) / q, y: (H[3] * u + H[4] * v + H[5]) / q, c: top });
  }
  return out;
}

// The best single flat-paper position for all spots together; spots that disagree (a thumb, a shine) lose their vote.
function fit(H, pts, vw, vh, loose) {
  const good = pts.filter(p => p.c > .55); if (good.length < 9) return null;
  let m = H, tight = 0;
  for (let it = 0; it < 5; it++) {
    const A = Array.from({ length: 8 }, () => new Float64Array(9)), cut = Math.max(1.6, loose * [6, 3, 1.6, 1, 1][it]); tight = 0;
    const add = (r, b, w) => { for (let i = 0; i < 8; i++) if (r[i]) { for (let j = 0; j < 8; j++) A[i][j] += w * r[i] * r[j]; A[i][8] += w * r[i] * b; } };
    for (const p of good) {
      const u = p.u - .5, v = p.v - .5, X = p.x * vw, Y = p.y * vh, q = m[6] * p.u + m[7] * p.v + m[8], ex = (m[0] * p.u + m[1] * p.v + m[2]) / q * vw - X, ey = (m[3] * p.u + m[4] * p.v + m[5]) / q * vh - Y, e = Math.hypot(ex, ey);
      p.e = e; const w = it === 0 ? p.c : e > cut ? 0 : (1 - (e / cut) ** 2) ** 2 * p.c; if (!w) continue; tight++;
      add([u, v, 1, 0, 0, 0, -u * X / 1000, -v * X / 1000], X / 1000, w); add([0, 0, 0, u, v, 1, -u * Y / 1000, -v * Y / 1000], Y / 1000, w);
    }
    if (tight < 8) return null;
    for (let i = 6; i < 8; i++) A[i][i] += 1e-6;
    const s = solve(A); if (!s) return null; // s is for a print centred on 0
    const n = [s[0] * 1000 / vw, s[1] * 1000 / vw, s[2] * 1000 / vw, s[3] * 1000 / vh, s[4] * 1000 / vh, s[5] * 1000 / vh, s[6], s[7], 1];
    m = [n[0], n[1], n[2] - (n[0] + n[1]) / 2, n[3], n[4], n[5] - (n[3] + n[4]) / 2, n[6], n[7], 1 - (n[6] + n[7]) / 2];
  }
  return { H: m, votes: tight, seen: pts.length };
}
function solve(A) {
  const n = 8;
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (Math.abs(A[p][i]) < 1e-12) return null; [A[i], A[p]] = [A[p], A[i]];
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (f) for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; }
  }
  const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; } return x;
}

// corners in, better corners out, or null when the photo is not really there
export function align(print, view, corners, { wide = false } = {}) {
  let H = squareTo(corners); const vw = view[0].w, vh = view[0].h;
  const long = Math.max(Math.hypot((corners[1][0] - corners[0][0]) * vw, (corners[1][1] - corners[0][1]) * vh), Math.hypot((corners[2][0] - corners[3][0]) * vw, (corners[2][1] - corners[3][1]) * vh)); // width of the photo on screen
  let last = null;
  for (const [step, R] of wide ? [[3, 7], [2, 5], [1, 3], [0, 2]] : [[2, 6], [1, 3], [0, 2]]) {
    const v = view[Math.min(step, view.length - 1)], want = long / vw * v.w; // the print size closest to what the camera sees at this size
    let L = 0; while (L < print.length - 1 && print[L].w > want * 1.45) L++;
    if (print[L].spots.length < 9) continue;
    const r = fit(H, pass(H, print[L], v, R), v.w, v.h, R / 2 + .8);
    if (!r) { if (step >= 2 && !last) continue; return null; }
    H = r.H; last = r;
  }
  if (!last || last.votes < 10 || last.votes < last.seen * .38) return null;
  const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => { const w = H[6] * x + H[7] * y + H[8]; return w > .05 ? [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w] : [NaN, NaN]; });
  return { corners: q, sure: last.votes / last.seen, seen: last.seen };
}
