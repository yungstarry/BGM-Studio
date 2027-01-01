/* Reading sounds for the Levels page: what Resolve wrote about the clips of a timeline, and the part of a sound file
   that a clip uses. Runs in the extension's main process. */
'use strict';
const fs = require('fs'), path = require('path'), { fileURLToPath } = require('url');

const VOLUME = 'Fairlight Clip Volume and Fades', EQ = 'Fairlight Clip Equaliser', QUIET = [VOLUME, 'Fairlight Equaliser Band'];
const moved = (p) => JSON.stringify(p['Parameter Value']) !== JSON.stringify(p['Default Parameter Value']);

/** One clip: its volume (dB), its fades (frames, and where the middle of their curve was pulled to), and why its level can't be set for it. */
function clip(c) {
  const out = { volume: 0, fadeIn: 0, fadeOut: 0, curveIn: null, curveOut: null, why: '' };
  for (const e of c.effects || []) {
    if (/^(LinearTimeWarp|FreezeFrame|TimeEffect)/.test(e.OTIO_SCHEMA)) { if (Math.abs((e.time_scalar == null ? 0 : e.time_scalar) - 1) > 0.001) out.why = out.why || 'speed'; continue; }
    const m = (e.metadata || {}).Resolve_OTIO; if (!m) continue;
    const name = m['Effect Name'], all = m.Parameters || [];
    if (name === VOLUME) {
      for (const p of all) {
        const v = p['Parameter Value'], keys = Object.keys(p['Key Frames'] || {}).length;
        if (p['Parameter ID'] === 'volume') { out.volume = +v || 0; if (keys) out.why = out.why || 'keys'; } else if (p['Parameter ID'] === 'faderIn') out.fadeIn = +v || 0; else if (p['Parameter ID'] === 'faderOut') out.fadeOut = +v || 0;
        else if (p['Parameter ID'] === 'fadeInCurvePoint') out.curveIn = v; else if (p['Parameter ID'] === 'fadeOutCurvePoint') out.curveOut = v;
      }
    } else if (!QUIET.includes(name) && m.Enabled && (name === EQ || !/^Fairlight Clip (Pan|Pitch)$/.test(name) || all.some(moved))) out.why = out.why || 'effects';
  }
  return out;
}
const kids = (x) => (x && x.children) || [], secs = (t) => (t && t.value ? t.value / (t.rate || 1) : 0);
/** Everything that sounds in a compound clip: which part of which file (from, until), from which second of it (at) and for how long, how loud it is set, and why that isn't certain (if so). */
function inner(stack, deep = 0) {
  const out = [], rows = kids(stack).filter((t) => t.kind === 'Audio' && t.enabled !== false), solo = (t) => ((t.metadata || {}).Resolve_OTIO || {}).SoloOn, some = rows.some(solo);
  for (const t of rows) {
    if (some && !solo(t)) continue; let at = 0;
    for (const c of kids(t)) {
      if (/^Transition/.test(c.OTIO_SCHEMA)) continue; const r = c.source_range || {}, long = secs(r.duration), start = secs(r.start_time), n = /^Gap/.test(c.OTIO_SCHEMA) || c.enabled === false ? null : clip(c);
      if (n && c.children && deep < 5) { // one compound clip in another: the part of it that is used
        const all = inner(c, deep + 1), end = Math.max(0, ...all.map((x) => x.at + x.long)), a = start >= end ? start % 3600 : start; // (it may count its time from an hour on)
        for (const x of all) { const i = Math.max(a, x.at), j = Math.min(a + long, x.at + x.long), v = (x.until - x.from) / x.long; if (j > i) out.push({ file: x.file, at: at + i - a, long: j - i, from: x.from + (i - x.at) * v, until: x.from + (j - x.at) * v, volume: x.volume + n.volume, why: n.why || x.why }); }
      } else if (n && long) {
        const m = (c.media_references || {})[c.active_media_reference_key || 'DEFAULT_MEDIA'] || c.media_reference || {}; let file = String(m.target_url || ''); if (/^file:/i.test(file)) try { file = fileURLToPath(file); } catch (e) { file = ''; }
        const from = Math.max(0, start - secs((m.available_range || {}).start_time)), warp = (c.effects || []).find((e) => /^LinearTimeWarp/.test(e.OTIO_SCHEMA)), v = Math.abs((warp && warp.time_scalar) || 1); if (file) out.push({ file, at, long, from, until: from + long * v, volume: n.volume, why: n.why });
      }
      at += long;
    }
  }
  return out;
}
/** Every clip of every audio track, by the frame it starts on (counted from the start of the timeline). */
function read(text) {
  const d = JSON.parse(text);
  return kids(d.tracks).filter((t) => t.kind === 'Audio').map((t) => {
    const out = new Map(), row = kids(t); let at = 0, last = null, cross = false;
    for (const c of row) {
      if (/^Transition/.test(c.OTIO_SCHEMA)) { cross = true; if (last) last.why = last.why || 'cross'; continue; }
      const long = c.source_range ? c.source_range.duration.value : 0;
      if (/^Gap/.test(c.OTIO_SCHEMA)) last = null; else { last = clip(c); if (c.children) last.inner = inner(c); if (cross) last.why = last.why || 'cross'; out.set(Math.round(at), last); }
      at += long; cross = false;
    }
    return out;
  });
}

/** What levels.lua printed about the clips: [{i, name, on, locked, clips: [{id, name, start, end, on, pooled: it has a file in the media pool, file, fps, first, last, left, linked}]}], or null if it isn't all there. */
function rows(text) {
  const tracks = [], files = new Map(); let n = 0, all = -1;
  try {
    for (const l of String(text).split(/\r?\n/)) {
      if (!/^(TRACK|FILE|CLIP|ALL)\t/.test(l)) continue; const [kind, ...a] = l.split('\t').map(decodeURIComponent);
      if (kind === 'TRACK') tracks.push({ i: +a[0], name: a[1], on: a[2] !== 'false', locked: a[3] === 'true', clips: [] }); else if (kind === 'FILE') files.set(a[0], { fps: a[1], file: a[2] || '' }); else if (kind === 'ALL') all = +a[0];
      else { const f = files.get(a[4]); tracks[tracks.length - 1].clips.push({ id: a[0], start: +a[1], end: +a[2], on: a[3] !== 'false', pooled: !!f, file: f ? f.file : '', fps: f ? f.fps : '', first: +a[5] || 0, last: +a[6] || 0, left: +a[7] || 0, linked: +a[8] > 0, name: a[9] || '' }); n++; }
    }
  } catch (e) { return null; }
  return n === all && tracks.every((t) => t.clips.every((c) => c.id && Number.isFinite(c.start) && Number.isFinite(c.end))) ? tracks : null;
}

// ------------------------------------------------------------------ the sound itself
const BIG = 80e6; // bytes of a file that isn't a WAV: those can only be opened whole
/** A WAV file with this format chunk and this sound in it. */
function wav(fmt, data) {
  const top = Buffer.alloc(28 + fmt.length); top.write('RIFF', 0, 'latin1'); top.writeUInt32LE(20 + fmt.length + data.length, 4); top.write('WAVEfmt ', 8, 'latin1'); top.writeUInt32LE(fmt.length, 16); fmt.copy(top, 20); top.write('data', 20 + fmt.length, 'latin1'); top.writeUInt32LE(data.length, 24 + fmt.length);
  return Buffer.concat([top, data]);
}
/** The boxes inside a piece of a QuickTime or MP4 file: [kind, where its content starts, where it ends]. */
function* boxes(m, at, end) {
  while (at + 8 <= end) {
    let n = m.readUInt32BE(at), top = 8; if (n === 1 && at + 16 <= end) { n = Number(m.readBigUInt64BE(at + 8)); top = 16; } else if (!n) n = end - at;
    if (n < top || at + n > end) return; yield [m.toString('latin1', at + 4, at + 8), at + top, at + n]; at += n;
  }
}
const inside = (m, box, ...way) => way.reduce((b, k) => { if (!b) return null; for (const x of boxes(m, b[1], b[2])) if (x[0] === k) return x; return null; }, box);
const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
/** The sound of a film (MOV, MP4, M4A) from one second to another, without its picture: only the pieces of the file that hold it are read. */
async function film(get, size, a, b) {
  const no = () => new Error('This film’s sound can’t be read.'); let m = null;
  for (let at = 0, i = 0; at + 8 <= size && i < 1000 && !m; i++) { const x = await get(at, 16); let n = x.readUInt32BE(0); if (n === 1) n = Number(x.readBigUInt64BE(8)); else if (!n) n = size - at; if (n < 8) break; if (x.toString('latin1', 4, 8) === 'moov') { if (n > BIG) throw no(); m = await get(at, n); } at += n; }
  if (!m) throw no();
  const track = [...boxes(m, 8, m.length)].filter((x) => x[0] === 'trak').find((t) => { const h = inside(m, t, 'mdia', 'hdlr'); return h && m.toString('latin1', h[1] + 8, h[1] + 12) === 'soun'; }), time = inside(m, track, 'mdia', 'mdhd'), table = inside(m, track, 'mdia', 'minf', 'stbl'); if (!time || !table) throw no();
  const list = (k) => { const x = inside(m, table, k); return x ? x[1] + 4 : 0; }, u = (at) => m.readUInt32BE(at), scale = u(time[1] + (m[time[1]] === 1 ? 20 : 12)), stsd = list('stsd'), stts = list('stts'), stsc = list('stsc'), stsz = list('stsz'), stco = list('stco'), co64 = list('co64'); if (!stsd || !stts || !stsc || !stsz || !(stco || co64) || !scale) throw no();
  // what kind of sound it is
  const e = stsd + 4, end = e + u(e), kind = m.toString('latin1', e + 4, e + 8), form = m.readUInt16BE(e + 16); let ch = m.readUInt16BE(e + 24), bits = m.readUInt16BE(e + 26), rate = m.readUInt32BE(e + 32) / 65536, little = false, float = false, aac = null, more = e + 36 + (form === 1 ? 16 : form === 2 ? 36 : 0);
  if (form === 2) { rate = m.readDoubleBE(e + 40); ch = u(e + 48); bits = u(e + 56); }
  const find = (at, stop, k) => { for (const x of boxes(m, at, stop)) { if (x[0] === k) return x; if (x[0] === 'wave') { const y = find(x[1], x[2], k); if (y) return y; } } return null; };
  if (kind === 'mp4a') {
    const x = find(more, end, 'esds'); if (!x) throw no(); let at = x[1] + 4;
    const tag = () => { const k = m[at++]; let n = 0, c; do { c = m[at++]; n = (n << 7) | (c & 127); } while (c & 128); return [k, n]; };
    while (at < x[2]) { const [k, n] = tag(); if (k === 3) { const f = m[at + 2]; at += 3 + (f & 128 ? 2 : 0) + (f & 64 ? m[at + 3] + 1 : 0) + (f & 32 ? 2 : 0); } else if (k === 4) at += 13; else if (k === 5) { aac = { type: m[at] >> 3, rate: ((m[at] & 7) << 1) | (m[at + 1] >> 7), ch: (m[at + 1] >> 3) & 15 }; break; } else at += n; }
    if (!aac || aac.rate >= RATES.length || !aac.ch || aac.ch > 7) throw no(); if (aac.type === 5 || aac.type === 29) aac.type = 2; if (aac.type < 1 || aac.type > 4) throw no();
  } else {
    const flags = form === 2 ? u(e + 60) : 0, enda = find(more, end, 'enda'), pcm = find(more, end, 'pcmC');
    if (kind === 'sowt') { little = true; bits = bits || 16; } else if (kind === 'twos') bits = bits || 16; else if (kind === 'in24') bits = 24; else if (kind === 'in32') bits = 32; else if (kind === 'fl32') { bits = 32; float = true; } else if (kind === 'fl64') { bits = 64; float = true; } else if (kind === 'lpcm') { float = !!(flags & 1); little = !(flags & 2); } else if ((kind === 'ipcm' || kind === 'fpcm') && pcm) { little = !!(m[pcm[1] + 4] & 1); bits = m[pcm[1] + 5]; float = kind === 'fpcm'; } else throw no();
    if (enda) little = !!m.readUInt16BE(enda[1]); if (![16, 24, 32, 64].includes(bits) || !ch || !rate) throw no();
  }
  // which pieces hold the time we want
  const same = u(stsz), all = u(stsz + 4), step = u(stts + 8) || 1, block = aac ? 0 : ch * (bits / 8), when = (t) => { let i = 0, left = Math.max(0, t) * scale; for (let k = 0, n = u(stts); k < n; k++) { const many = u(stts + 4 + k * 8), long = u(stts + 8 + k * 8); if (left < many * long) return i + Math.floor(left / long); left -= many * long; i += many; } return i; };
  const s0 = Math.min(all, when(a)), s1 = Math.min(all, when(b) + 1), sizeOf = (i) => (block || same || u(stsz + 8 + i * 4)); if (s1 <= s0) throw no();
  const chunks = u(stco || co64), rows = u(stsc), out = []; let i = 0, total = 0;
  for (let c = 0, r = 0; c < chunks && i < s1; c++) {
    if (r + 1 < rows && c + 1 >= u(stsc + 4 + (r + 1) * 12)) r++;
    const many = u(stsc + 4 + r * 12 + 4), last = i + many; if (last <= s0) { i = last; continue; }
    let at = co64 ? Number(m.readBigUInt64BE(co64 + 4 + c * 8)) : u(stco + 4 + c * 4), from = Math.max(i, s0), to = Math.min(last, s1); if (block) at += (from - i) * block; else for (let k = i; k < from; k++) at += sizeOf(k);
    let n = 0; const sizes = []; if (block) n = (to - from) * block; else for (let k = from; k < to; k++) { const z = sizeOf(k); sizes.push(z); n += z; }
    total += n; if (total > 4 * BIG) throw new Error('LONG'); const x = await get(at, n); if (x.length < n) throw no();
    if (block) out.push(x); else { let p = 0; for (const z of sizes) { const len = z + 7; out.push(Buffer.from([0xff, 0xf1, ((aac.type - 1) << 6) | (aac.rate << 2) | (aac.ch >> 2), ((aac.ch & 3) << 6) | (len >> 11), (len >> 3) & 255, ((len & 7) << 5) | 31, 0xfc]), x.subarray(p, p + z)); p += z; } } // every piece of AAC gets the short head it has in a file of its own
    i = last;
  }
  const from = (s0 * step) / scale, data = Buffer.concat(out); if (aac) return { data, from };
  if (!little) { const B = bits / 8; for (let k = 0; k + B <= data.length; k += B) for (let x = 0; x < B >> 1; x++) { const y = data[k + x]; data[k + x] = data[k + B - 1 - x]; data[k + B - 1 - x] = y; } }
  const fmt = Buffer.alloc(16); fmt.writeUInt16LE(float ? 3 : 1, 0); fmt.writeUInt16LE(ch, 2); fmt.writeUInt32LE(Math.round(rate), 4); fmt.writeUInt32LE(Math.round(rate) * block, 8); fmt.writeUInt16LE(block, 12); fmt.writeUInt16LE(bits, 14); return { data: wav(fmt, data), from };
}
/** The part of a file from one second to another. A WAV is cut, anything else comes whole. from: the second it starts with.
    voice: it is only measured, so the sound is taken out of a film too. */
async function part(file, a, b, voice) {
  const h = await fs.promises.open(file, 'r');
  try {
    const { size } = await h.stat(), get = async (at, n) => { const x = Buffer.alloc(Math.max(0, Math.min(n, size - at))); let done = 0; while (done < x.length) { const { bytesRead } = await h.read(x, done, x.length - done, at + done); if (!bytesRead) break; done += bytesRead; } return x.subarray(0, done); };
    const head = await get(0, 12);
    if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WAVE') {
      let at = 12, fmt = null;
      for (let i = 0; i < 200 && at + 8 <= size; i++) {
        const x = await get(at, 8), kind = x.toString('latin1', 0, 4), n = x.readUInt32LE(4);
        if (kind === 'fmt ') fmt = await get(at + 8, n);
        else if (kind === 'data' && fmt) {
          const rate = fmt.readUInt32LE(4), block = fmt.readUInt16LE(12), frames = Math.floor(Math.min(n || size, size - at - 8) / block), x0 = Math.max(0, Math.min(frames, Math.floor(a * rate))), x1 = Math.max(x0, Math.min(frames, Math.ceil(b * rate)));
          if ((x1 - x0) * block > 4 * BIG) throw new Error('LONG');
          return { data: wav(fmt, await get(at + 8 + x0 * block, (x1 - x0) * block)), from: x0 / rate };
        }
        at += 8 + n + (n % 2);
      }
    }
    if (voice && ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(head.toString('latin1', 4, 8))) return await film(get, size, a, b);
    if (size > (voice ? 25e6 : BIG)) throw new Error(voice && filmed(file) ? 'This film’s sound can’t be read.' : 'LONG');
    return { data: await get(0, size), from: 0 };
  } finally { await h.close(); }
}
/** Files whose sound comes with a picture. */
const filmed = (file) => /^\.(mov|mp4|m4v|mkv|avi|mxf|mts|m2ts|webm|braw|r3d|crm|mpg|mpeg|wmv)$/.test(path.extname(file || '').toLowerCase());
module.exports = { read, rows, part, filmed, wav };
