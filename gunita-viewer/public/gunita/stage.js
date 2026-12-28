// Draws the camera picture and the memory video into one canvas. The same canvas is what gets recorded.
import { squareTo } from './warp.js';

const VS = `attribute vec2 p; uniform mat3 h; varying vec2 uv; void main() { uv = p; vec3 q = h * vec3(p, 1.); gl_Position = vec4(q.x * 2. - q.z, q.z - q.y * 2., 0., q.z); }`;
const FS = `precision highp float; varying vec2 uv; uniform sampler2D t; uniform vec4 crop; uniform float a, soft, wait, now; uniform vec3 tint;
void main() {
  vec4 c = texture2D(t, crop.xy + uv * crop.zw);
  vec2 e = min(uv, 1. - uv); float edge = soft > 0. ? smoothstep(0., soft, min(e.x, e.y)) : 1.;
  if (wait > 0.) { float s = fract((uv.x + uv.y) * .5 - now * .6); float line = smoothstep(.012, .0, min(e.x, e.y) - .008); gl_FragColor = vec4(tint, 1.) * max(line, smoothstep(.12, 0., abs(s - .5)) * .4) * wait; return; }
  gl_FragColor = c * (a * edge);
}`;

export function makeStage(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no webgl');
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  const u = {}; for (const n of ['h', 't', 'crop', 'a', 'soft', 'wait', 'now', 'tint']) u[n] = gl.getUniformLocation(pr, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([44, 30, 22, 255])); return t; };
  const T = { camera: tex(), clip: tex(), mark: tex(), dark: tex() }, has = {};
  const quad = (name, corners, { crop = [0, 0, 1, 1], a = 1, soft = 0, wait = 0, now = 0 } = {}) => {
    const m = squareTo(corners); gl.uniformMatrix3fv(u.h, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
    gl.uniform4fv(u.crop, crop); gl.uniform1f(u.a, a); gl.uniform1f(u.soft, soft); gl.uniform1f(u.wait, wait); gl.uniform1f(u.now, now); gl.uniform3f(u.tint, .788, .588, .231);
    gl.bindTexture(gl.TEXTURE_2D, T[name]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  let cam = [1, 1];
  // how the camera picture fills the screen: the part that shows, as [left, top, width, height]
  const cover = (from, to) => from > to ? [(1 - to / from) / 2, 0, to / from, 1] : [0, (1 - from / to) / 2, 1, from / to];
  const S = {
    canvas, ratio: () => canvas.width / canvas.height,
    size(w, h) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } },
    load(name, src) { gl.bindTexture(gl.TEXTURE_2D, T[name]); try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); has[name] = true; if (name === 'camera') cam = [src.videoWidth || src.width, src.videoHeight || src.height]; return true; } catch { return false; } },
    clear(name) { has[name] = false; },
    toScreen(corners) { const [l, t, w, h] = cover(cam[0] / cam[1], S.ratio()); return corners.map(([x, y]) => [(x - l) / w, (y - t) / h]); },
    draw({ shade = 0, clip = null, mark = false, now = 0 }) {
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.173, .118, .086, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      if (has.camera) quad('camera', FULL, { crop: cover(cam[0] / cam[1], S.ratio()) });
      if (shade > 0) quad('dark', FULL, { a: shade });
      if (clip) { if (has.clip && clip.a > 0) quad('clip', clip.corners, { crop: cover(clip.from, clip.to), a: clip.a, soft: .006 }); if (clip.wait > 0) quad('dark', clip.corners, { wait: clip.wait, now }); }
      if (mark && has.mark) { const w = .15, h = w * .53 * S.ratio(); quad('mark', [[.5 - w / 2, .965 - h], [.5 + w / 2, .965 - h], [.5 + w / 2, .965], [.5 - w / 2, .965]], { a: .92 }); }
    },
    lost: () => gl.isContextLost(),
  };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  return S;
}
