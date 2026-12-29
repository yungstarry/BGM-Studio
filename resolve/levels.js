/* The Levels page of the DaVinci Resolve extension: which track is the voice, the music or the effects, how loud every clip
   really is, and one button that sets the right level on the open timeline. Resolve doesn't let an extension move the
   volume of a clip, so the clip gets a copy of its sound that has the new level in it. Nothing else of the edit is touched. */
(function () {
  'use strict';
  if (!window.bgmResolve) return;
  const MG = window.MG, M = MG.model, ui = MG.ui, host = MG.host, { esc, $ } = ui, { icon } = MG, KEEP = 'bgm.levels.v1', SR = 48000;
  const ROLES = { voice: 'Voice', music: 'Music', effects: 'Effects', leave: 'Don’t touch' }, WAYS = { measure: 'Measure it', own: 'I measured it myself' }, HANDS = /Win/.test(navigator.platform), MEANS = { cursor: ['With the cursor', 'It clicks each clip and moves DaVinci Resolve’s own volume, in steps of 1 dB. No copies are made. Don’t touch the mouse or the keyboard until it’s done. Esc stops it.'], copies: ['With copies', 'Each clip gets a copy of its sound at the new level. You can keep working meanwhile.'] };
  const START = { how: 'measure', voice: -14, music: 18, effects: 9, by: HANDS ? 'cursor' : 'copies' }; // how: is the voice measured, or was its level (LUFS) typed in; music and effects: how many dB they stay below it; by: copies of the sounds, or the cursor and Resolve's own volume
  const WHY = { speed: 'its speed was changed', keys: 'its volume moves by itself', effects: 'it has an EQ or effects of its own', cross: 'it blends into the clip next to it', film: 'it belongs to a video clip', file: 'it isn’t a sound file', compound: 'it’s a compound clip', read: 'this kind of file can’t be opened here', long: 'the file is too long', gone: 'its file can’t be found', silent: 'it’s silent' };
  let el, K = Object.assign({ set: START, roles: {}, old: {} }, M.store.get(KEEP, {})), D = null, off = null, round = 0, busy = '', left = 0;
  K.set = Object.assign({}, START, K.set);
  const keep = () => { const ids = Object.keys(K.roles); ids.slice(0, -40).forEach((k) => delete K.roles[k]); Object.keys(K.old).slice(0, -20).forEach((k) => delete K.old[k]); M.soon('levels', () => M.store.set(KEEP, K)); };
  const db = (x) => Math.pow(10, x / 20), toDb = (x) => 20 * Math.log10(Math.max(x, 1e-9)), lk = (p) => -0.691 + 10 * Math.log10(Math.max(p, 1e-12)), say = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1), sec = (f) => f / D.timeline.fps;

  // ------------------------------------------------------------------ what each track is
  /** A first guess from the name of the track and what lies on it. The user has the last word. */
  function guess(t, first) {
    const n = t.name, long = t.clips.reduce((s, c) => s + c.long, 0), film = t.clips.filter((c) => c.why === 'film' || (c.why === 'compound' && c.linked)).length;
    if (!t.clips.length) return 'leave';
    if (/^BGM Effects/i.test(n) || /\b(sfx|fx|effects?|sounds?|whoosh)/i.test(n)) return 'effects';
    if (/^BGM\b|\b(music|song|bgm|score)/i.test(n)) return 'music';
    if (/\b(voice|vo|dialog|dialogue|narrat|speech|talk|mic)/i.test(n) || film * 2 > t.clips.length || first) return 'voice';
    return long / t.clips.length > 20 * D.timeline.fps ? 'music' : 'effects';
  }
  const roles = () => K.roles[D.timeline.id] || {};
  const byHand = () => HANDS && K.set.by === 'cursor';
  const role = (t) => (ROLES[roles()[t.i]] && t.clips.length ? roles()[t.i] : t.guess);

  // ------------------------------------------------------------------ hearing how loud a clip is
  const known = new Map(); // what was measured: the same part of the same file isn't measured twice
  const keyOf = (c) => [c.file, c.from.toFixed(4), c.long / D.timeline.fps, c.fadeIn, c.fadeOut, c.curveIn, c.curveOut, c.fa, c.fb].join('|');
  /** The part of its file that a clip uses, with `more` seconds on either side if there is that much. from: where it starts in the file. */
  async function load(c, more) {
    const a = Math.max(0, c.from - more), b = c.from + sec(c.long), got = await host.ask('sound', { file: c.file, a, b: b + more }), u = got.data, x = await new OfflineAudioContext(2, 1, SR).decodeAudioData(u.buffer.byteLength === u.byteLength ? u.buffer : u.slice().buffer);
    const i0 = Math.max(0, Math.round((a - got.from) * SR)), n = Math.ceil((b - a + 2 / D.timeline.fps) * SR), len = Math.max(n, Math.min(x.length - i0, Math.ceil((b + more - a) * SR))); // where the file ends first, silence fills it up
    const ch = []; for (let k = 0; k < Math.min(2, x.numberOfChannels); k++) { const o = new Float32Array(len); o.set(x.getChannelData(k).subarray(i0, i0 + len)); ch.push(o); }
    return { ch, from: a, wide: x.numberOfChannels > 2 };
  }
  /** The fades that were on the clip in Resolve. Their curve goes through the point it was pulled to. fa, fb: where the clip started and ended when it had them, if it was cut since. */
  function fade(x, c) {
    const bend = (p, back) => { if (!p) return 1; const u = Math.min(0.98, Math.max(0.02, p[0] / 100)), v = Math.min(0.98, Math.max(0.01, (p[1] + 120) / 120)); return Math.log(v) / Math.log(back ? 1 - u : u); };
    const a = ((c.fa == null ? c.from : c.fa) - x.from) * SR, b = ((c.fb == null ? c.from + sec(c.long) : c.fb) - x.from) * SR, fi = sec(c.fadeIn) * SR, fo = sec(c.fadeOut) * SR, pi = bend(c.curveIn), po = bend(c.curveOut, true);
    for (const o of x.ch) {
      if (fi) for (let i = 0, n = Math.min(o.length, Math.ceil(a + fi)); i < n; i++) o[i] *= i <= a ? 0 : Math.pow((i - a) / fi, pi);
      if (fo) for (let i = Math.max(0, Math.floor(b - fo)); i < o.length; i++) o[i] *= i >= b ? 0 : Math.min(1, Math.pow((b - i) / fo, po));
    }
    return x;
  }
  /** all: loudness of the whole clip (LUFS). now: its loudest 0.4 seconds. while: its loudest 3 seconds. peak: its highest point (dB). */
  function measure(x) {
    const pad = SR * 0.4, n = x.ch[0].length, two = x.ch.map((c) => { const o = new Float32Array(n + pad * 2); o.set(c, pad); return o; }), pw = MG.audio.kernel.weigh(two[0], two[1] || two[0], SR);
    const most = (k) => { let top = 0, s = 0; for (let i = 0; i < pw.length; i++) { s += pw[i]; if (i >= k) s -= pw[i - k]; if (s > top) top = s; } return lk(top / k); };
    let peak = 0; for (const c of x.ch) for (let i = 0; i < n; i++) { const v = Math.abs(c[i]); if (v > peak) peak = v; }
    return { all: MG.audio.kernel.loud(pw), now: most(4), while: most(30), peak: toDb(peak) };
  }
  async function hear(c) {
    const k = keyOf(c); if (known.has(k)) return known.get(k);
    let r; try { const x = await load(c, 0); r = x.wide ? { why: 'read' } : measure(fade(x, c)); if (r.peak < -70) r = { why: 'silent' }; } catch (e) { r = { why: /LONG/.test(e.message) ? 'long' : /ENOENT/.test(e.message) ? 'gone' : 'read' }; }
    known.set(k, r); return r;
  }
  const wanted = () => D.tracks.filter((t) => t.on && ['music', 'effects'].includes(role(t))).flatMap((t) => t.clips.filter((c) => c.on && c.file && c.why !== 'film'));

  // the voice: how loud it really is on this timeline
  const spoken = new Map(), ENOUGH = 300; // seconds of it that are listened to
  /** The parts of the voice to listen to: all of it, or, when it is long, five minutes in short pieces from all over it, never at an even step: a pattern in the sound can't hide between them. */
  function parts() {
    const all = D.tracks.filter((t) => t.on && role(t) === 'voice').flatMap((t) => t.clips.filter((c) => c.on && (c.file || c.inner))).map((c) => ({ c, a: c.from, b: Math.max(c.from + 0.5, c.until || c.from + sec(c.long)) })), total = all.reduce((s, p) => s + p.b - p.a, 0);
    if (total <= ENOUGH) return all;
    const cut = all.flatMap(({ c, a, b }) => { const n = Math.ceil((b - a) / 4); return Array.from({ length: n }, (_, i) => ({ c, a: a + (i * (b - a)) / n, b: a + ((i + 1) * (b - a)) / n })); }), n = Math.min(cut.length, Math.round((cut.length * ENOUGH) / total)); return Array.from({ length: n }, (_, i) => cut[Math.floor(((i + ((i * 0.618034) % 1)) * cut.length) / n)]);
  }
  const spot = (p) => [p.c.file || JSON.stringify(p.c.inner), p.a.toFixed(3), p.b.toFixed(3)].join('|');
  const sorry = (e) => (/LONG/.test(e.message) ? 'long' : /ENOENT/.test(e.message) ? 'gone' : 'read');
  /** How loud a part of a file is, for every tenth of a second. */
  async function power(file, a, b) {
    const got = await host.ask('sound', { file, a, b, voice: true }), u = got.data, x = await new OfflineAudioContext(2, 1, SR).decodeAudioData(u.buffer.byteLength === u.byteLength ? u.buffer : u.slice().buffer);
    const i0 = Math.max(0, Math.round((a - got.from) * SR)), i1 = Math.min(x.length, Math.round((b - got.from) * SR)), L = x.getChannelData(0).subarray(i0, i1); return MG.audio.kernel.weigh(L, x.numberOfChannels > 1 ? x.getChannelData(1).subarray(i0, i1) : L, SR);
  }
  /** The same for a compound clip: everything that sounds in it, together. */
  async function within({ c, a, b }) {
    const pw = new Float64Array(Math.max(1, Math.round((b - a) * 10))), l = c.inner.filter((x) => x.at < b && x.at + x.long > a); let why = '', ok = !l.length, fx = false;
    for (const x of l) {
      if (x.why === 'keys') { why = 'keys'; continue; } const i = Math.max(a, x.at), j = Math.min(b, x.at + x.long), v = (x.until - x.from) / x.long, g = Math.pow(10, x.volume / 10);
      try { const q = await power(x.file, x.from + (i - x.at) * v, x.from + (j - x.at) * v), o = Math.round((i - a) * 10); for (let k = 0, n = Math.round((j - i) * 10); k < n && o + k < pw.length; k++) pw[o + k] += (q[Math.floor(k * v)] || 0) * g; ok = true; fx = fx || x.why === 'effects'; } catch (e) { why = sorry(e); }
    }
    return ok ? { pw, fx } : { why };
  }
  async function hark(p) {
    let r; try { r = p.c.file ? { pw: await power(p.c.file, p.a, p.b) } : await within(p); } catch (e) { r = { why: sorry(e) }; }
    spoken.set(spot(p), r); return r;
  }
  /** What was found: at (LUFS), or why it isn't known. low, high: the quietest and the loudest recording. The pieces of one recording count together: a quiet sentence that was cut out is no reason to normalise it. */
  function voice() {
    const all = parts(), pw = [], each = new Map(); const mine = D.tracks.filter((t) => role(t) === 'voice' && t.clips.length), on = mine.filter((t) => t.on).flatMap((t) => t.clips).filter((c) => c.on); let why = all.length ? '' : on.length ? (on.some((c) => !c.known) ? 'blind' : 'shut') : mine.length ? 'off' : 'none', fx = false;
    for (const p of all) { const h = spoken.get(spot(p)); if (!h) return { why: 'wait' }; if (h.why) { why = why || h.why; continue; } if (!p.c.known) { why = 'blind'; continue; } if (p.c.also === 'keys') { why = why || 'keys'; continue; } if (p.c.also === 'effects' || h.fx) fx = true; const g = Math.pow(10, p.c.volume / 10), of = `${p.c.file || p.c.inner.map((x) => `${x.file} ${x.volume}`).join('|')} ${p.c.volume}`; if (!each.has(of)) each.set(of, []); for (const v of h.pw) { pw.push(v * g); each.get(of).push(v * g); } }
    const at = pw.length >= 4 ? Math.round(MG.audio.kernel.loud(pw) * 10) / 10 : -70; if (at < -60) return { why: pw.length ? 'silent' : why || 'silent' };
    const own = [...each.values()].filter((x) => x.length >= 20).map((x) => MG.audio.kernel.loud(x)).filter((v) => v > -60); return { at, fx, low: Math.min(...own), high: Math.max(...own) };
  }
  const NOVOICE = { none: 'No track is marked as your voice', off: 'Your voice track is switched off', shut: 'The clips on your voice track can’t be opened here', blind: 'DaVinci Resolve didn’t say how loud it is set', keys: 'Its volume moves by itself', silent: 'There is nothing to hear on that track', long: 'The file is too long', gone: 'Its file can’t be found', read: 'This kind of file can’t be opened here' };
  let V = { why: 'wait' }; const level = () => (K.set.how === 'own' || V.at == null ? K.set.voice : V.at);

  /** Listens to every clip that isn't known yet, one after the other. */
  async function listen() {
    const mine = ++round, talk = K.set.how === 'own' ? [] : parts().filter((p) => !spoken.has(spot(p))), list = wanted().filter((c) => !known.has(keyOf(c))); left = list.length + talk.length; draw();
    for (const p of talk) { await hark(p); if (mine !== round) return false; left--; if (left % 4 === 0 || !left) draw(); await new Promise((r) => setTimeout(r)); }
    for (const c of list) { await hear(c); if (mine !== round) return false; left--; if (left % 4 === 0 || !left) draw(); await new Promise((r) => setTimeout(r)); }
    if (list.length + talk.length && host.sweep) host.sweep();
    return true;
  }

  // ------------------------------------------------------------------ the level each clip should have
  /** Gives every clip `to`, the volume it should be set to, or `no`, why it keeps its own. */
  function plan() {
    V = K.set.how === 'own' ? { why: 'wait' } : voice(); const { music, effects } = K.set, at = level(), songs = new Map(), r1 = (v) => Math.round(M.clamp(v, -60, 15) * 10) / 10;
    for (const t of D.tracks) for (const c of t.clips) {
      const what = role(t), h = known.get(keyOf(c)); c.to = null; c.no = '';
      if (!t.on || !c.on || (what !== 'music' && what !== 'effects')) continue;
      if (c.why === 'film' || c.why === 'file' || c.why === 'compound') { c.no = c.why; continue; }
      if (!h) continue; if (h.why) { c.no = h.why; continue; }
      c.no = byHand() && ['speed', 'effects', 'cross'].includes(c.why) ? '' : c.why; // (Resolve's own volume works on those too)
      if (what === 'effects') c.to = r1(Math.min(at - effects - h.now, at - effects - 4 - h.while, at - effects + 12 - h.peak)); // its loudest moment, a long one a little lower, and a short click never higher than the voice's own peaks
      else { const k = c.at + '|' + c.long; if (!songs.has(k)) songs.set(k, { a: c.at, b: c.at + c.long, clips: [] }); songs.get(k).clips.push([c, h]); }
    }
    // music that starts and ends together is one song in several files: all of it moves by the same amount. Two songs at once share the level.
    for (const s of songs.values()) {
      const power = s.clips.reduce((p, [c, h]) => p + Math.pow(10, (h.all + c.volume) / 10), 0), others = [...songs.values()].filter((o) => o !== s).reduce((p, o) => p + Math.max(0, Math.min(s.b, o.b) - Math.max(s.a, o.a)) / (s.b - s.a), 0);
      const by = at - music - 10 * Math.log10(1 + others) - 10 * Math.log10(power); for (const [c] of s.clips) c.to = r1(c.volume + by);
    }
    if (byHand()) for (const t of D.tracks) for (const c of t.clips) if (c.to != null && !c.no && c.known) c.to = r1(c.volume + Math.round(c.to - c.volume)); // its shortcuts go by whole dB
  }
  const moves = (c) => c.to != null && !c.no && (!c.known || Math.abs(c.to - c.volume) >= 0.25);

  // ------------------------------------------------------------------ setting them
  function wav24(ch) {
    const n = ch[0].length, k = ch.length, ab = new ArrayBuffer(44 + n * k * 3 + ((n * k) % 2)), dv = new DataView(ab), u = new Uint8Array(ab, 44), ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, ab.byteLength - 8, true); ws(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, k, true); dv.setUint32(24, SR, true); dv.setUint32(28, SR * k * 3, true); dv.setUint16(32, k * 3, true); dv.setUint16(34, 24, true); ws(36, 'data'); dv.setUint32(40, n * k * 3, true);
    for (let i = 0, j = 0; i < n; i++) for (const o of ch) { const v = Math.round(Math.max(-1, Math.min(1, o[i])) * 8388607); u[j++] = v & 255; u[j++] = (v >> 8) & 255; u[j++] = (v >> 16) & 255; }
    return ab;
  }
  /** The sound of a clip at its new level, with its fades, as a file. It has up to half a minute more on both sides, so the clip can still be made longer. */
  async function make(c, project) {
    const x = fade(await load(c, 30), c), g = db(c.to); for (const o of x.ch) for (let i = 0; i < o.length; i++) o[i] *= g;
    const m = /^(.*?)(?: \((-?[\d.]+) dB\))?\.\w+$/.exec(c.file.split(/[\\/]/).pop()) || [0, c.name], total = Math.round((c.to + (+m[2] || 0)) * 10) / 10;
    const r = await host.ask('save', { project, inside: 'Levels', files: [{ name: `${m[1]} (${total} dB).wav`, data: wav24(x.ch) }] }); return { file: r.files[0].file, from: c.from - x.from, start: x.from };
  }
  const fades = (c) => ({ fadeIn: c.fadeIn, fadeOut: c.fadeOut, curveIn: c.curveIn, curveOut: c.curveOut });
  const ends = (c) => (c.fadeIn || c.fadeOut ? { fa: c.from, fb: c.from + sec(c.long) } : {});
  /** The new sound of a clip. It is made from the first sound, not from a copy of ours, so the same level is always the same file.
      was: what was there before it got a level. gain: how much louder or softer than the first sound it is now. */
  async function leveled(c, made) {
    const w = c.was, own = w && w.gain != null && !c.fadeIn && !c.fadeOut, o = own ? Object.assign({ name: c.name, file: w.file, from: w.off + c.from, long: c.long, to: Math.round((w.gain + c.to) * 10) / 10, fa: w.fa, fb: w.fb }, fades(w)) : c, k = keyOf(o) + '|' + o.to;
    if (!made.has(k)) made.set(k, await make(o, D.project)); const x = made.get(k);
    return { file: x.file, from: x.from, was: own ? Object.assign({}, w, { off: x.start, gain: o.to, back: false }) : w ? Object.assign({}, w, { off: w.off + x.start, gain: null, back: false }) : c.known ? Object.assign({ file: c.file, off: x.start, volume: c.volume, gain: c.to }, fades(c), ends(c)) : null };
  }
  const olds = () => (D ? D.tracks.flatMap((t) => t.clips.filter((c) => c.was && !c.was.back && !c.why && c.on).map((c) => ({ t, c }))) : []);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  /** Runs one change of the timeline: pick says which clips, turn makes the new sound of one. */
  async function change(pick, turn, none, done) {
    if (busy) return; busy = 'set'; const m = ui.toast('Reading your timeline', { stay: true }); draw();
    try {
      await read(true); const list = pick(), id = D.timeline.id; if (!list.length) { m.done(none); return; }
      const made = new Map(), changes = []; let n = 0;
      for (const { t, c } of list) { m.set(`Setting ${++n} of ${list.length}`, (n - 1) / list.length * 0.9); changes.push(Object.assign({ track: t.i, at: c.at, long: c.long, volume: c.known ? c.volume : null }, await turn(c, made))); }
      m.set('Putting them on your timeline', 0.93); const r = await host.ask('level', { timeline: id, changes }); if (host.sweep) host.sweep(); await read(true).catch(() => {}); m.off();
      if (r.count) done(r.count);
      if (r.left.length) ui.toast(`DaVinci Resolve didn’t take ${r.left.length === 1 ? 'one sound' : `${r.left.length} sounds`}. ${r.left.slice(0, 4).map((x) => `“${x.name}” on A${x.track} at ${M.fmtTenths(sec(x.at))} ${x.lost ? 'could not be put back: add it again from the media pool' : `is back, but its volume shows 0 now${x.volume == null ? '' : `: set it to ${say(x.volume)}`}`}.`).join(' ')}`, { stay: true, act: { label: 'OK', fn() {} } });
    } catch (e) { if (!e.code) console.error(e); m.done(host.said(e)); } finally { busy = ''; draw(); }
  }
  /** The cursor's way. pick: [{t, c, to}]. Remembers the volumes from before, so they can come back. */
  async function steer(pick, none, done) {
    if (busy) return; busy = 'set'; const m = ui.toast('Reading your timeline', { stay: true }); draw();
    try {
      await read(true); const id = D.timeline.id, list = pick().filter((x) => x.c.known && Math.round(x.to - x.c.volume)); if (!list.length) { m.done(none); return; }
      const old = K.old[id] = K.old[id] || {}; for (const { c } of list) if (old[c.id] == null) old[c.id] = c.volume; keep();
      m.set('The cursor is working. Don’t touch the mouse.', 0.5); let r = null; try { r = await host.ask('turn', { timeline: id, changes: list.map(({ t, c, to }) => ({ id: c.id, name: c.name, track: t.i, at: c.at, long: c.long, now: c.volume, to })), others: D.tracks.flatMap((t) => t.clips.filter((c) => c.known && !list.some((x) => x.c === c)).map((c) => ({ id: c.id, name: c.name, track: t.i, at: c.at, long: c.long, now: c.volume }))) }); } finally {
        await read(true).catch(() => {}); if (D && D.timeline.id === id) { const now = new Map(D.tracks.flatMap((t) => t.clips).map((c) => [c.id, c])); for (const k of Object.keys(old)) if (!now.has(k) || (now.get(k).known && Math.abs(now.get(k).volume - old[k]) < 0.05)) delete old[k]; if (!Object.keys(old).length) delete K.old[id]; keep(); }
      }
      m.off(); if (r.done.length) done(r.done.length, !r.stopped && !r.left.length);
      if (r.stopped || r.left.length) { const l = r.left.filter((x) => x.why); ui.toast([r.stopped, r.stopped ? `${count(r.done.length, 'level is', 'levels are')} set, ${r.left.length} ${r.left.length === 1 ? 'isn’t' : 'aren’t'}.` : `${count(r.left.length, 'clip isn’t', 'clips aren’t')} right yet.`, l.slice(0, 4).map((x) => `“${x.name}” on A${x.track} at ${M.fmtTenths(sec(x.at))}: ${x.why}.`).join(' ')].filter(Boolean).join(' '), { stay: true, act: { label: 'OK', fn() {} } }); }
    } catch (e) { if (!e.code) console.error(e); m.done(host.said(e)); } finally { busy = ''; draw(); }
  }
  /** Clips whose own volume the cursor moved, with the one from before. */
  const turned = () => { const old = (D && HANDS && K.old[D.timeline.id]) || {}; return D ? D.tracks.flatMap((t) => t.clips.filter((c) => old[c.id] != null && c.known && c.on && Math.round(old[c.id] - c.volume)).map((c) => ({ t, c, to: old[c.id] }))) : []; };
  const apply = () => (byHand() ? steer(() => D.tracks.flatMap((t) => t.clips.filter(moves).map((c) => ({ t, c, to: c.to }))), 'Every level is already right. Nothing was changed.', (n) => ui.toast(`${count(n, 'level', 'levels')} set with the cursor.`, { act: { label: 'Put the old ones back', fn: back } })) : copies());
  const back = () => (turned().length ? steer(turned, 'The old levels are there already.', (n) => ui.toast(`${count(n, 'old level is', 'old levels are')} back.`)) : uncopy());
  const copies = () => change(() => D.tracks.flatMap((t) => t.clips.filter(moves).map((c) => ({ t, c }))), leveled, 'Every level is already right. Nothing was changed.', (n) => ui.toast(`${count(n, 'level', 'levels')} set on your timeline.`, { act: { label: 'Put the old ones back', fn: back } }));
  /** The volumes from before: the first sound again, or a copy of it as loud as the clip was set then. */
  const uncopy = () => change(olds, async (c, made) => {
    const w = c.was, o = Object.assign({ name: c.name, file: w.file, from: w.off + c.from, long: c.long, to: Math.round(w.volume * 10) / 10, fa: w.fa, fb: w.fb }, fades(w)); if (!w.volume && !w.fadeIn && !w.fadeOut) return { file: o.file, from: o.from };
    const k = keyOf(o) + '|' + o.to; if (!made.has(k)) made.set(k, await make(o, D.project)); const x = made.get(k); return { file: x.file, from: x.from, was: Object.assign({}, w, { off: x.start, gain: o.to, back: true }) };
  }, 'The old levels are there already.', (n) => ui.toast(`${count(n, 'old level is', 'old levels are')} back.`));

  // ------------------------------------------------------------------ the page
  /** Reads the open timeline again and listens to what is new on it. */
  async function read(quiet) {
    if (!quiet) { busy = busy || 'read'; draw(); }
    try { const x = await host.ask('sounds'); D = x; off = null; let first = true; for (const t of D.tracks) { t.guess = guess(t, first); if (t.clips.length) first = false; } } catch (e) { round++; D = null; off = e; if (!e.code) console.error(e); if (quiet) throw e; } finally { if (busy === 'read') busy = ''; draw(); }
    if (D) await listen(); tidy();
  }
  // copies of sounds from earlier levels, which nothing uses any more
  const BIN = /Mac/.test(navigator.platform) ? 'Trash' : 'Recycle Bin', size = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${b < 1e7 ? (b / 1e6).toFixed(1) : Math.round(b / 1e6)} MB`);
  let spare = null; const tidy = () => host.ask('spare').then((r) => { spare = r; draw(); }, () => { spare = null; });
  async function clear() {
    if (busy) return; busy = 'clear'; draw();
    try { const r = await host.ask('clear'); ui.toast(r.count ? `${size(r.bytes)} cleared. ${r.count === 1 ? 'The file is' : `The ${r.count} files are`} in your ${BIN}.${r.rest ? ` ${count(r.rest, 'file is', 'files are')} still open in DaVinci Resolve: clear again later.` : ''}` : r.rest ? 'DaVinci Resolve still has those files open. Try again in a moment.' : 'There was nothing left to clear.'); } catch (e) { if (!e.code) console.error(e); ui.toast(host.said(e)); } finally { busy = ''; await tidy(); draw(); }
  }
  const SPEAKS = { music: (v) => `${v} dB below your voice`, effects: (v) => `${v} dB below your voice` };
  const reset = (k, what) => `<button class="bal-r" data-reset="${k}" title="Back to ${what}">${icon('reset')}Reset</button>`;
  const slider = (k, label, min, max) => `<div class="bal-k"><span id="bal-${k}">${label}<small data-say="${k}">${SPEAKS[k](K.set[k])}</small></span>${reset(k, SPEAKS[k](START[k]))}<input type="range" aria-labelledby="bal-${k}" min="${-max}" max="${-min}" step="1" value="${-K.set[k]}" data-k="${k}" style="--p:${((max - K.set[k]) / (max - min)) * 100}%"><em>Quieter</em><em>Louder</em></div>`;
  function clipLine(c) {
    const now = c.known ? say(c.volume) : '?', to = c.to == null ? '' : say(c.to), same = c.to != null && c.known && Math.abs(c.to - c.volume) < 0.25;
    return `<li${c.no ? ' class="no"' : ''}><time>${M.fmtTenths(sec(c.at))}</time><span title="${esc(c.file || c.name)}">${esc(c.name)}${c.no ? `<small>Stays as it is, because ${WHY[c.no]}.${to && !same ? ` Set it to ${to} yourself.` : ''}</small>` : ''}</span><b>${!c.on ? 'Off' : !to && !c.no ? '…' : same ? `${now}<em>no change</em>` : c.no ? now : `${now}<u><s>→</s>${to}</u>`}</b></li>`;
  }
  /** What is said about the voice under its track. */
  function spread() {
    const far = V.at != null && V.high - V.low > 4; return `Stays as it is. The others are set against it.${far ? ` Some recordings on it are much louder than others, from ${say(V.low)} to ${say(V.high)}: normalise them to the same level first.` : ''}${V.fx ? ' It has an EQ or effects, which can change its loudness a little.' : ''}`;
  }
  /** The card with the voice. */
  function voiceCard() {
    const own = K.set.how === 'own', ok = V.at != null; el.querySelectorAll('[data-how]').forEach((b) => { const on = b.dataset.how === K.set.how; b.setAttribute('aria-checked', on); b.setAttribute('aria-selected', on); });
    const i = $('.bal-v input', el); i.readOnly = !own; if (document.activeElement !== i || !own) i.value = own ? say(K.set.voice) : ok ? say(V.at) : V.why === 'wait' ? '…' : say(level());
    $('.bal-v', el).classList.toggle('own', own); $('.bal-v p', el).textContent = own ? 'Type the number you normalised it to.' : ok ? 'Measured on this timeline.' : V.why === 'wait' ? 'Listening to your voice…' : `${NOVOICE[V.why]}, so ${say(level())} is used.`;
    for (const k of ['music', 'effects']) $(`[data-reset=${k}]`, el).disabled = K.set[k] === START[k];
  }
  function trackLine(t) {
    const what = role(t), work = what === 'music' || what === 'effects', n = t.clips.length;
    return `<li class="bal-t" data-i="${t.i}"><div class="bal-h"><b>A${t.i}</b><span>${esc(t.name)}<small>${n} ${n === 1 ? 'clip' : 'clips'}${t.on ? '' : ', muted'}</small></span><div class="seg" role="radiogroup" aria-label="What is on A${t.i}?">${Object.entries(ROLES).map(([k, x]) => `<button role="radio" data-role="${k}" aria-checked="${k === what}" aria-selected="${k === what}">${x}</button>`).join('')}</div></div>
      ${!work ? `<p class="hint">${what !== 'voice' ? 'Stays as it is.' : t.on ? spread() : 'This track is muted, so it isn’t measured.'}</p>` : !t.on ? '<p class="hint">This track is muted, so it stays as it is.</p>' : `<ol>${t.clips.map(clipLine).join('')}</ol>`}</li>`;
  }
  function draw() {
    if (!el || el.hidden) return;
    const at = document.activeElement, was = at && el.contains(at) && at.closest('.bal-t') ? [at.closest('.bal-t').dataset.i, at.dataset.role] : null;
    $('.bal-b', el).hidden = !D; $('.bal-off', el).hidden = !!D;
    if (!D) { $('.lib-h p', el).textContent = ''; $('.bal-off', el).innerHTML = off ? `<h2>No timeline yet</h2><p>${esc(host.said(off))}</p><button class="btn main" data-a="read">Try again</button>` : '<p>Reading your timeline…</p>'; $('[data-a=set]', el).disabled = true; return; }
    plan();
    const all = D.tracks.filter((t) => t.clips.length), n = all.flatMap((t) => t.clips).filter(moves).length, blind = all.flatMap((t) => (['music', 'effects'].includes(role(t)) ? t.clips : [])).some((c) => !c.known);
    const mine = olds().length, old = mine + turned().length; $('.lib-h p', el).innerHTML = `${esc(D.timeline.name)}${old && !busy ? ' <button data-a="back">Put the old levels back</button>' : ''}`; $('.bal-z', el).hidden = !mine; const how = $('.bal-m', el); how.hidden = !HANDS; for (const b of how.querySelectorAll('button')) { const on = b.dataset.by === (byHand() ? 'cursor' : 'copies'); b.setAttribute('aria-checked', on); b.setAttribute('aria-selected', on); b.disabled = !!busy; } $('p', how).textContent = MEANS[byHand() ? 'cursor' : 'copies'][1]; const o = $('.bal-o', el); o.hidden = !(spare && spare.count) || !!busy; if (!o.hidden) $('span', o).textContent = `${size(spare.bytes)} of older copies, which no timeline in this project uses any more.`; voiceCard();
    const go = $('[data-a=set]', el); go.disabled = !!busy || left > 0 || !n || (byHand() && blind); go.textContent = left ? `Listening, ${left} to go` : n ? `Set ${n} ${n === 1 ? 'level' : 'levels'}` : 'Nothing to set';
    $('.bal-w', el).hidden = !blind; $('.bal-c', el).hidden = !all.some((t) => t.on && ['music', 'effects'].includes(role(t))); $('.bal-l', el).innerHTML = all.map(trackLine).join('') || '<li class="hint">There is no sound on this timeline yet.</li>';
    if (was) { const b = $(`.bal-t[data-i="${was[0]}"] [data-role="${was[1]}"]`, el); if (b) b.focus({ preventScroll: true }); }
  }
  const page = {
    title: 'Levels',
    init(box) {
      el = box;
      el.innerHTML = `<div class="wrap bal"><div class="lib-h"><div><h1>Levels</h1><p></p></div><div class="lib-a"><button class="btn" data-a="read">${icon('reset')}Read again</button><button class="btn main" data-a="set" disabled></button></div></div>
        <div class="none big bal-off"></div>
        <div class="bal-b" hidden><p class="bal-n">Sets the volume of your music and effects against your voice, on the timeline you have open. Nothing is moved, and your voice stays as it is.</p>
          <div class="bal-s"><div class="bal-k bal-v"><span>Your voice</span><div class="seg" role="radiogroup" aria-label="Your voice">${Object.entries(WAYS).map(([v, x]) => `<button role="radio" data-how="${v}">${x}</button>`).join('')}</div><label><input type="text" inputmode="decimal" autocomplete="off" aria-label="How loud your voice is, in LKFS"><small>LKFS</small></label><p></p></div>${slider('music', 'Music', 8, 30)}${slider('effects', 'Effects', 0, 20)}</div>
          <div class="bal-m" hidden><b id="bal-by">How to set them</b><div class="seg" role="radiogroup" aria-labelledby="bal-by">${Object.entries(MEANS).map(([v, [x]]) => `<button role="radio" data-by="${v}">${x}</button>`).join('')}</div><p class="hint"></p></div>
          <p class="hint bal-w">DaVinci Resolve didn’t say how loud these clips are set now, or which fades they have. Allow it under Preferences, System, General: set “External scripting using” to Local, then press Read again.</p>
          <p class="hint bal-z" hidden>The new level is inside the sound itself, so the volume of these clips shows 0 in DaVinci Resolve. You can still move it there.</p>
          <p class="hint bal-o" hidden><span></span> <button data-a="clear">Move them to the ${BIN}</button></p>
          <p class="hint bal-c">Volume now → new</p><ol class="bal-l"></ol></div></div>`;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
        if (d.role) { const t = D.tracks.find((x) => x.i === +b.closest('.bal-t').dataset.i); K.roles[D.timeline.id] = Object.assign({}, roles(), { [t.i]: d.role }); keep(); listen(); } else if (d.how) { K.set.how = d.how; keep(); if (D) listen(); if (d.how === 'own') { const i = $('.bal-v input', el); i.focus({ preventScroll: true }); i.select(); } } else if (d.by) { K.set.by = d.by; keep(); draw(); } else if (d.reset) { const i = $(`[data-k=${d.reset}]`, el); i.value = -START[d.reset]; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus({ preventScroll: true }); } else if (d.a === 'read') read(); else if (d.a === 'set') apply(); else if (d.a === 'back') back(); else if (d.a === 'clear') clear();
      });
      el.addEventListener('input', (e) => { const i = e.target, k = i.dataset.k; if (!k) return; K.set[k] = -i.value; i.style.setProperty('--p', ((i.value - i.min) / (i.max - i.min)) * 100 + '%'); $(`[data-say=${k}]`, el).textContent = SPEAKS[k](K.set[k]); keep(); draw(); });
      el.addEventListener('change', (e) => { const i = e.target; if (!i.closest('.bal-v') || K.set.how !== 'own') return; const v = parseFloat(i.value.replace(/[−–—]/g, '-').replace(',', '.')); if (Number.isFinite(v) && v) K.set.voice = -Math.round(M.clamp(Math.abs(v), 1, 50) * 10) / 10; i.value = say(K.set.voice); keep(); draw(); });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.bal-v') && e.target.matches('input')) e.target.blur(); });
      el.addEventListener('dblclick', (e) => { const i = e.target; if (i.dataset.k) { i.value = -START[i.dataset.k]; i.dispatchEvent(new Event('input', { bubbles: true })); } });
      addEventListener('focus', () => { if (el.hidden || busy || !D) return; host.ask('state', { quick: true }).then((s) => { if (D && s.timeline.id !== D.timeline.id && !busy) read(); }, () => {}); }); // another timeline was opened in Resolve
    },
    show(to, was) { draw(); if (!busy && (!D || !was || was.page !== 'levels')) read(); },
  };

  // a page of its own, between Effects and Library
  const FADERS = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4v9M6 17v3M12 4v3M12 11v9M18 4v11M18 19v1M3.8 15h4.4M9.8 9h4.4M15.8 17h4.4"/></svg>';
  for (const [sel, inner] of [['.side nav [data-nav=library]', `${FADERS}<span>Levels</span>`], ['#tabs [data-nav=library]', `${FADERS}Levels`]]) { const a = document.createElement('a'); a.dataset.nav = 'levels'; a.href = '#/levels'; a.title = 'Levels'; a.setAttribute('aria-label', 'Levels'); a.innerHTML = inner; $(sel).before(a); }
  const box = document.createElement('section'); box.className = 'page'; box.id = 'p-levels'; box.setAttribute('aria-label', 'Levels'); box.hidden = true; $('#main').append(box);
  const start = MG.start; MG.start = (list) => start(Object.assign({}, list, { levels: page }));
  MG.levels = { get found() { return D; }, get left() { return left; }, get busy() { return busy; }, known, hear, plan, get voice() { return Object.assign({ used: level() }, V); }, parts, roles: () => D.tracks.map((t) => role(t)) };
})();
