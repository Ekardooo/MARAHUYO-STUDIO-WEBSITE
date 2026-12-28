// Reads and converts videos inside the maker's browser (Mediabunny, MPL-2.0). Nothing is uploaded for this.
import { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, MP4, QTFF, WEBM, MATROSKA, canEncodeAudio } from 'mediabunny';
const open = file => new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] });
export async function inspect(file) {
  const input = open(file);
  try {
    const v = await input.getPrimaryVideoTrack(); if (!v) return { ok: false };
    const a = await input.getPrimaryAudioTrack();
    return { ok: true, w: v.displayWidth, h: v.displayHeight, dur: await input.computeDuration(), video: v.codec, audio: a?.codec ?? null, reads: await v.canDecode(), type: (await input.getMimeType()).split(';')[0] };
  } catch { return { ok: false }; } finally { input.dispose?.(); }
}
export async function convert(file, { start = 0, length = 30, short = 1080, progress = () => {} } = {}) {
  const input = open(file), info = await inspect(file), s = Math.min(1, short / Math.min(info.w, info.h)), even = n => Math.round(n * s / 2) * 2;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() }), aac = await canEncodeAudio('aac').catch(() => false);
  const w = even(info.w), h = even(info.h), c = await Conversion.init({ input, output, tracks: 'primary', trim: { start, end: Math.min(info.dur, start + length) },
    video: { width: w, height: h, fit: 'fill', codec: 'avc', frameRate: 30, bitrate: Math.round(Math.max(2.5e6, Math.min(9e6, w * h * 4.2))), forceTranscode: true, keyFrameInterval: 1, allowRotationMetadata: false },
    audio: info.audio === 'aac' && !start ? { codec: 'aac' } : { codec: aac ? 'aac' : 'opus' } });
  if (!c.utilizedTracks.some(t => t.type === 'video')) throw new Error('unreadable');
  c.onProgress = p => progress(p); await c.execute();
  return new Blob([output.target.buffer], { type: 'video/mp4' });
}
