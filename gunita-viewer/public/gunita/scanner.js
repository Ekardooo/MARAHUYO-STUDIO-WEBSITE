// Finds a printed photo in a camera picture and says exactly where its four corners are.
import { makePrint, makeView, align } from './align.js';

let lib; const load = () => lib ||= import('./vendor/tracker.js');
export const preload = () => { load().catch(() => { lib = null; }); };

// Phone cameras see wider than the tracker's own guess (45 degrees). A closer guess keeps a tilted photo's corners in place.
const VIEW = 62 * Math.PI / 180;

// prints: one picture per photo, in the same order as the scanner file. width x height: the size of the camera pictures it will get.
export async function makeScanner(targets, prints, width, height) {
  const { Controller } = await load();
  const c = new Controller({ inputWidth: width, inputHeight: height, maxTrack: 1 });
  const f = Math.max(width, height) / 2 / Math.tan(VIEW / 2);
  c.projectionTransform = [[f, 0, width / 2], [0, f, height / 2], [0, 0, 1]];
  const { dimensions } = c.addImageTargetsFromBuffer(targets);
  if (!dimensions.length || dimensions.length !== prints.length) throw new Error('the scanner file does not match the photos');
  const all = dimensions.map((_, i) => i), print = prints.map(p => makePrint(shrink(p, 320)));
  let now = null, before = null, index = -1, turn = 0, dead = false;

  const cornersOf = (m, [w, h]) => [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => {
    const X = m[0][0] * x + m[0][1] * y + m[0][3], Y = m[1][0] * x + m[1][1] * y + m[1][3], Z = m[2][0] * x + m[2][1] * y + m[2][3];
    return Z > 0 ? [(f * X / Z + width / 2) / width, (f * Y / Z + height / 2) / height] : [NaN, NaN];
  });
  const sane = q => { // a real photo is a four-sided shape that isn't folded, tiny or inside out
    if (q.some(p => !isFinite(p[0]) || !isFinite(p[1]) || Math.abs(p[0]) > 4 || Math.abs(p[1]) > 4)) return false;
    let area = 0; const s = q.map((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; area += p[0] * a[1] - a[0] * p[1]; return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]); });
    return s.every(v => v > 0) && area / 2 > .008;
  };
  async function find(canvas) {
    const t = c.inputLoader.loadInput(canvas); let spots;
    try { spots = (turn++ % 2 === 0 ? c.cropDetector.detect(t) : c.cropDetector.detectMoving(t)).featurePoints; } finally { t.dispose(); }
    const r = await c._workerMatch(spots, all);
    return r.targetIndex < 0 || !r.modelViewTransform ? null : { index: r.targetIndex, corners: cornersOf(r.modelViewTransform, dimensions[r.targetIndex]) };
  }
  const drop = () => { now = before = null; index = -1; };
  return {
    forget: drop,
    get held() { return !!now; },
    // Both take a canvas of width x height and give back { index, corners } or null. Corners run 0 to 1, clockwise from the top left.
    // follow: a few milliseconds, for a photo already found. search: slower, runs beside the camera picture without holding it up.
    follow(canvas) {
      if (dead || !now) return null;
      const view = makeView(canvas);
      // keep going in the direction the hand was moving; if that misses, start from the last place
      const guess = before ? now.map((p, i) => [p[0] + (p[0] - before[i][0]) * .8, p[1] + (p[1] - before[i][1]) * .8]) : null;
      const r = (guess && sane(guess) && align(print[index], view, guess)) || align(print[index], view, now, { wide: true });
      if (!r || !sane(r.corners)) { drop(); return null; }
      before = now; now = r.corners; return { index, corners: now, sure: r.sure };
    },
    async search(canvas) {
      if (dead) return null;
      const view = makeView(canvas), hit = await find(canvas); if (dead || !hit || !sane(hit.corners)) return null;
      const r = align(print[hit.index], view, hit.corners, { wide: true }); if (!r || !sane(r.corners)) return null; // a look-alike fails here
      index = hit.index; now = r.corners; before = null; return { index, corners: now, sure: r.sure };
    },
    warm() { const k = document.createElement('canvas'); k.width = width; k.height = height; k.getContext('2d', { willReadFrequently: true }).fillRect(0, 0, width, height); return this.search(k); },
    stop() { dead = true; try { c.dispose(); } catch {} },
  };
}

// Calms small shakes without lagging behind real movement (One Euro filter, on the corners themselves).
export function makeCalm({ still = 1.1, quick = 22 } = {}) {
  let p = null, v = null, at = 0; const k = (hz, dt) => { const r = 2 * Math.PI * hz * dt; return r / (r + 1); };
  return { reset() { p = null; }, step(corners, now) {
    const x = corners.flat(); if (!p) { p = x; v = x.map(() => 0); at = now; return corners; }
    const dt = Math.max(.001, (now - at) / 1000); at = now; if (dt > .4) { p = x; v = x.map(() => 0); return corners; }
    const a = k(2, dt); v = v.map((o, i) => o + a * ((x[i] - p[i]) / dt - o));
    const speed = Math.hypot(...v) / 2, b = k(still + quick * speed, dt); // one speed for all corners, so the shape never bends
    p = p.map((o, i) => o + b * (x[i] - o));
    return [0, 1, 2, 3].map(i => [p[i * 2], p[i * 2 + 1]]);
  } };
}

// The maker's side: turns printed photos into the scanner file, and tests each one the way a phone would see it.
export async function compile(images, progress = () => {}) {
  const { Compiler } = await load(), c = new Compiler();
  const small = images.map(i => shrink(i, 512));
  await c.compileImageTargets(small, p => progress(Math.min(1, p / 100)));
  const points = c.data.map(d => d.trackingData[1].points.length);
  return { buffer: c.exportData(), points };
}
export function shrink(img, max) {
  const w = img.naturalWidth || img.videoWidth || img.width, h = img.naturalHeight || img.videoHeight || img.height, s = Math.min(1, max / Math.min(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return c;
}
