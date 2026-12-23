/* Sound effects, the shape: what can be done to any effect once its layers are there. How it starts, how hard it lands, how it
   ends, how loud it is from moment to moment, and what moves in it. No recipe knows about any of this, and an effect where
   nothing of it is used is exactly what its recipe made. The deep tone stays in the middle and out of every echo here too. */
(function () {
  // like the workshop, a function of its own, so that the background workers can run a copy
  function shaping(MG) {
  'use strict';
  const FX = MG.fx, { SR, TAU, N, clamp, mix, db, smooth, pair, peak, filter, steep, puff, thump, hall, echo } = FX.kit;
  /** Every control: [as it was made, least, most]. In links they go by their place in this list, so new ones go to the end. */
  const FORM = { start: [5, 0, 10], hit: [5, 0, 10], end: [5, 0, 10], tail: [0, 0, 10], swell: [0, 0, 10], bend: [0, -12, 12], open: [0, -5, 5], side: [0, -5, 5], shake: [0, 0, 10], pace: [5, 1, 10], echo: [0, 0, 10], gap: [4, 1, 10], back: [0, 0, 1] };
  /** What makes sense for a sound that repeats without a seam. */
  const LOOPS = ['side', 'shake', 'pace', 'back'];
  const flutter = (pace) => 2 * Math.pow(1.32, pace - 1), pause = (gap) => 0.06 * Math.pow(1.27, gap - 1); // times a second; seconds

  // ------------------------------------------------------------------ the volume line
  // Points from left to right, three characters each: where (0 to 100 is the way to the key moment, 100 to 200 the way from there
  // to the end, so that a point stays with its moment in every version and length) and how loud (0 silent, 10 as made, 20 most).
  const LINE = /^(?:[0-5][0-9a-z][0-9a-k]){2,9}$/;
  const readLine = (s) => (LINE.test(s || '') ? s.match(/.../g).map((x) => [parseInt(x.slice(0, 2), 36), parseInt(x[2], 36)]) : []);
  const writeLine = (l) => l.map(([u, y]) => clamp(Math.round(u), 0, 200).toString(36).padStart(2, '0') + clamp(Math.round(y), 0, 20).toString(36)).join('');
  const gainOf = (y) => (y <= 10 ? Math.pow(y / 10, 1.7) : db((y - 10) * 0.9));
  /** From seconds to a place on the line and back. a, b: where the sound itself starts and ends (without an added tail). */
  const placeOf = (t, a, lead, b) => (t < lead ? (100 * (t - a)) / Math.max(0.001, lead - a) : 100 + (100 * (t - lead)) / Math.max(0.001, b - lead));
  const timeOf = (u, a, lead, b) => (u < 100 ? a + ((lead - a) * u) / 100 : lead + ((b - lead) * (u - 100)) / 100);

  /** The settings that shape an effect, every value in range, and only those that change something. loop: it repeats. */
  function tidy(p, loop) {
    const out = {}; if (!p) return out;
    for (const k in FORM) { const [d, a, b] = FORM[k], v = Math.round(+p[k]); if (p[k] != null && Number.isFinite(v) && v !== d && (!loop || LOOPS.includes(k))) out[k] = clamp(v, a, b); }
    if (!out.shake) delete out.pace; if (!out.echo) delete out.gap;
    if (!loop && LINE.test(p.line || '')) { const l = readLine(p.line); if (l.some((x) => x[1] !== 10) && l.every((x, i) => x[0] <= 200 && (!i || x[0] > l[i - 1][0]))) out.line = p.line; }
    const mix = p.mix && FX.writeMix(FX.readMix(p.mix)); if (mix) out.mix = mix; // how loud each of its parts is
    return out;
  }

  // ------------------------------------------------------------------ the hit
  /** Softens or hardens whatever starts right on a key moment. o.log: the layers of the effect, not yet laid down. */
  function land(o, kind, v) {
    const s = (5 - v) / 5, early = o.lead < 0.06, marks = [o.lead].concat(o.beats.map((b) => b[0]).filter((t) => t >= 0.02 || early)), log = o.log; o.log = null;
    for (const [to, c, d, at, g] of log) {
      let q = 1;
      if (marks.some((m) => at > m - 0.025 && at < m + 0.05)) {
        if (s > 0) { // like a mallet with more and more felt around it
          const n = Math.min(d.length, N(0.055 * s)); for (let i = 0; i < n; i++) d[i] *= Math.pow(Math.sin((i / n) * (Math.PI / 2)), 2);
          if (to !== o.low) filter(d, 'lp', 16000 * Math.pow(2, -3.2 * s)); q = db((early ? -5 : -28) * s);
        } else { for (let i = 0; i < Math.min(d.length, 4000); i++) d[i] *= 1 - 1.3 * s * Math.exp(-i / (0.014 * SR)); if (!early) q = db(-4 * s); }
      }
      to.add(c, d, at, g * q);
    }
    if (s < 0) { // and where there was nothing to harden, something lands
      const all = Math.max(o.top.n ? peak(o.top.ch) : 0, o.low.n ? peak(o.low.ch) : 0, o.held.n ? peak(o.held.ch) : 0) * -s;
      o.put(puff(o.r, 900, 9000, 0.006), o.lead, 0.5 * all, { wet: 0.3 });
      if (!early && kind.knobs.includes('bass')) thump(o, o.lead, o.k.low(46, 58), { hold: 0.05, fade: 0.11, drive: 2, from: 3, g: 0.7 * all });
    }
  }

  // ------------------------------------------------------------------ tools
  /** Multiplies by a function of the time in seconds. */
  function ride(list, fn) {
    const n = list[0].length; let a = fn(0);
    for (let at = 0; at < n; at += 32) { const b = fn((at + 32) / SR), m = Math.min(32, n - at); if (a !== 1 || b !== 1) for (let i = 0; i < m; i++) { const g = a + ((b - a) * i) / 32; for (const d of list) d[at + i] *= g; } a = b; }
  }
  /** How loud its loudest twentieth of a second is. */
  function force(x) { const w = 2205; let m = 1e-9; for (let at = 0; at < x[0].length; at += w) { let s = 0; for (let i = at, e = Math.min(x[0].length, at + w); i < e; i++) s += x[0][i] * x[0][i] + x[1][i] * x[1][i]; m = Math.max(m, s); } return Math.sqrt(m / (2 * w)); }
  /** What an echo may hear of a sound: everything but its deep end. */
  const airy = (low, top) => steep(pair((c) => { const d = Float32Array.from(top[c]); for (let i = 0; i < d.length; i++) d[i] += low[i]; return d; }), 'hp', 170);
  /** What a big room gives back, `level` dB against the sound itself. */
  function wash(src, sec, dark, level, hi) { const w = echo(src, hall(sec, dark)); steep(w, 'hp', 200); filter(w, 'lp', hi); const g = (force(src) / force(w)) * db(level); w.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= g; }); return w; }
  /** Moves the pitch away by `semis` within `ref` seconds. Returns the new sounds and where each moment went. */
  function warp(list, semis, ref) {
    const len = list[0].length, rate = (t) => Math.pow(2, (semis * smooth(t / ref)) / 12), pos = []; let p = 0;
    if (semis > 0) for (const d of list) filter(d, 'lp', (t) => 19000 / rate(t));
    while (p < len - 3 && pos.length < 400000) { pos.push(p); p += 8 * rate(p / SR); }
    pos.push(p); const n = (pos.length - 1) * 8;
    const out = list.map((x) => { const d = new Float32Array(n); for (let i = 0; i < n; i++) { const k = i >> 3, q = pos[k] + ((pos[k + 1] - pos[k]) * (i & 7)) / 8, j = Math.floor(q), f = q - j; if (j < len - 2) { const a = j ? x[j - 1] : 0, b = x[j], c = x[j + 1], e = x[j + 2]; d[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a))); } } return d; });
    return { out, map: (t) => { const s = t * SR; let a = 0, b = pos.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (pos[m] <= s) a = m; else b = m; } return ((a + clamp((s - pos[a]) / (pos[b] - pos[a] || 1), 0, 1)) * 8) / SR; } };
  }

  // ------------------------------------------------------------------ all of it together
  /** s: {low, top (two sides), lead, beats, sec, end, cut, loop}, all as made. Returns the same, shaped, with `own`: where the sound itself starts and ends. */
  function shape(s, p) {
    const v = (k) => (p[k] == null ? FORM[k][0] : p[k]); let { low, top, lead, beats, sec, cut } = s, len, a = 0;
    const shake = (whole) => { if (!p.shake) return; const d = p.shake / 10, hz = whole ? Math.max(1, Math.round(flutter(v('pace')) * whole)) / whole : flutter(v('pace')), k = 0.6 + 4 * d * d; ride([low, ...top], (t) => 1 - d * (0.5 - (0.5 * Math.tanh(k * Math.cos(TAU * hz * (t - (whole ? 0 : lead))))) / Math.tanh(k))); };
    const sway = (way) => { const [L, R] = top; for (let i = 0; i < L.length; i++) { const x = way(i / SR), l = L[i], r = R[i]; if (x > 0) { L[i] = l * (1 - x); R[i] = r + l * x * 0.7; } else { R[i] = r * (1 + x); L[i] = l - r * x * 0.7; } } };
    if (s.loop) { const n = low.length / SR, c = Math.max(1, Math.round(n / 6)); if (p.back) { for (const d of [low, ...top]) d.reverse(); beats = beats.map(([t, x]) => [n - t, x]).reverse(); } shake(n); if (p.side) sway((t) => (p.side / 5) * Math.sin((TAU * c * t) / n)); return { low, top, lead, beats, sec, cut }; }

    // where it would have ended by itself
    { const all = Math.max(low.length, top[0].length), full = (d) => { const x = new Float32Array(all); x.set(d); return x; }; low = full(low); top = top.map(full);
      let m = 0, e = all - 1; const loud = (i) => Math.max(Math.abs(low[i] + top[0][i]), Math.abs(low[i] + top[1][i])); for (let i = 0; i < all; i++) m = Math.max(m, loud(i)); while (e > 0 && loud(e) < m * 0.0009) e--;
      let n = Math.min(all, Math.max(e + N(0.02), s.end ? N(s.end) : 0, 256)); if (s.end) n = Math.min(n, Math.max(N(s.end), 256));
      low = low.slice(0, n); top = top.map((d) => d.slice(0, n)); const f = cut ? 90 : Math.min(N(0.2), Math.floor(n * 0.15)); for (const d of [low, ...top]) for (let i = 0; i < f; i++) d[n - 1 - i] *= cut ? i / 90 : Math.sin(((i / f) * Math.PI) / 2);
      len = n / SR; }
    const move = (fn) => { lead = Math.max(0, fn(lead)); beats = beats.map(([t, x]) => [Math.max(0, fn(t)), x]); }, slice = (from, to) => { low = low.slice(from, to); top = top.map((d) => d.slice(from, to)); len = low.length / SR; };

    if (p.back) { // the end comes first; what was hardly there any more is left out
      for (const d of [low, ...top]) d.reverse(); move((t) => len - t); beats.reverse(); cut = true;
      let m = 0, i = 0; const loud = (j) => Math.max(Math.abs(low[j] + top[0][j]), Math.abs(low[j] + top[1][j])); for (let j = 0; j < low.length; j++) m = Math.max(m, loud(j)); while (i < low.length && loud(i) < m * 0.008) i++;
      const c = Math.max(0, i - N(0.01)); slice(c); move((t) => t - c / SR); sec = len; const all = [low, ...top], n = low.length, f = Math.min(N(0.15), n >> 2); for (const d of all) { for (let j = 0; j < f; j++) d[j] *= smooth(j / f); for (let j = 0; j < Math.min(90, n); j++) d[n - 1 - j] *= j / 90; }
    }
    if (p.bend) { const w = warp([low, ...top], p.bend, lead > 0.3 * len ? lead : 0.7 * len); low = w.out[0]; top = w.out.slice(1); move(w.map); sec = w.map(Math.min(sec, len)); len = low.length / SR; }

    const early = lead < 0.06, rises = lead > 0.72 * Math.min(sec, len); // it begins with its hit; it only leads up to one
    if (v('start') < 5) { const q = (5 - p.start) / 5, w = early ? q * Math.min(0.5 * len, 0.45) : q * lead; ride([low, ...top], (t) => (t >= w ? 1 : mix(1, Math.pow(Math.sin(((t / w) * Math.PI) / 2), 2), Math.min(1, q * 2)))); if (early) { lead = w * 0.7; if (beats[0] && beats[0][0] < lead) beats[0] = [lead, beats[0][1]]; } }
    if (v('start') > 5) { const q = (p.start - 5) / 5; if (early) ride([low, ...top], (t) => 1 + 1.5 * q * Math.exp(-t / 0.014)); else { const c = N(lead * q * 0.93); slice(c); move((t) => t - c / SR); sec = Math.max(0.05, sec - c / SR); for (const d of [low, ...top]) for (let i = 0; i < 100 && i < d.length; i++) d[i] *= i / 100; } }
    if (v('hit') < 5 && !early) { const q = (5 - p.hit) / 5, u = 0.35 * lead + 0.01, w = 0.3 * (len - lead) + 0.02; ride([low, ...top], (t) => 1 - 0.65 * q * Math.exp(-Math.pow((t - lead) / (t < lead ? u : w), 2))); }
    const soft = Math.max(0, (5 - v('end')) / 5), hard = Math.max(0, (v('end') - 5) / 5);
    if (soft) { const from = rises ? 0.5 * lead : Math.max(lead + 0.02, 0.45 * len), to = rises ? Math.min(len, lead + 0.03) : len; ride([low, ...top], (t) => (t <= from ? 1 : mix(1, Math.pow(Math.cos((Math.min(1, (t - from) / (to - from)) * Math.PI) / 2), rises ? 1 : 2), Math.min(1, soft * 1.25)))); cut = false; }
    if (hard) { const last = Math.max(rises ? 0.004 : 0.07, (rises ? 0 : 0.16) * (len - lead)), at = lead + last * Math.pow(Math.max(1, (len - lead) / last), 1 - Math.pow(hard, 0.55)); if (at < len) { slice(0, N(at)); ride([low, ...top], (t) => clamp((at - t) / 0.007, 0, 1)); } cut = true; }
    if (p.line) { const l = readLine(p.line).map(([u, y]) => [timeOf(u, 0, lead, len), y]); let i = 0; ride([low, ...top], (t) => { while (i < l.length - 1 && t > l[i + 1][0]) i++; const [t0, y0] = l[i], [t1, y1] = l[Math.min(l.length - 1, i + 1)]; return gainOf(t <= t0 || t1 <= t0 ? (t > t1 ? y1 : y0) : mix(y0, y1, Math.min(1, (t - t0) / (t1 - t0)))); }); }
    if (p.open) { const q = Math.abs(p.open) / 5, up = p.open > 0, there = lead > 0.3 * len, from = up || !there ? 0 : lead, to = up ? (there ? lead : 0.7 * len) : 0.85 * len; filter(top, 'lp', (t) => 19000 * Math.pow(2, -6.2 * q * Math.pow(up ? 1 - clamp(t / to, 0, 1) : clamp((t - from) / Math.max(0.02, to - from), 0, 1), 0.8))); }
    shake();
    if (p.side) { const mid = !early && lead < 0.9 * len, end = 0.75 * len; sway((t) => (p.side / 5) * (mid ? Math.tanh((1.7 * (t - lead)) / (t < lead ? 0.45 * lead : 0.3 * (len - lead))) : clamp((2 * t) / (rises ? len : end) - 1, -1, 1))); } // it is in the middle on its key moment, and that is where most of it is heard

    // what is added around it
    const src = p.swell || p.echo || p.tail || soft ? airy(low, top) : null, grow = (n) => { if (n > top[0].length) { const g = (d) => { const x = new Float32Array(n); x.set(d); return x; }; low = g(low); top = top.map(g); } }, lay = (x, at, g = 1) => { grow(at + x[0].length); x.forEach((d, c) => { const t = top[c]; for (let i = 0; i < d.length; i++) t[at + i] += d[i] * g; }); };
    if (p.echo) { const e = p.echo / 10, step = N(pause(v('gap'))), x = src.map((d) => d.slice()); let g = 0.3 + 0.5 * e; for (let i = 1; i <= 16 && g > 0.012; i++) { filter(x, 'lp', 9000 * Math.pow(0.86, i)); lay(i % 2 ? [x[1], x[0]] : x, i * step, g); g *= 0.28 + 0.5 * e; } cut = false; }
    if (soft || p.tail) { const t = (p.tail || 0) / 10, size = clamp(Math.sqrt(len / 1.4), 0.55, 1.6), long = Math.max(t ? 1 + 6 * Math.pow(t, 1.4) : 0, soft ? (0.5 + 1.7 * soft) * size : 0); lay(wash(src, long, 0.5, Math.max(t ? mix(-15, -1, t) : -99, soft ? mix(-15, -2, soft) : -99), t ? 8000 : 5200), 0); cut = false; }
    if (p.swell) { // its own echo, played backwards, leads up to it
      const w = p.swell / 10, room = hall(0.5 + 2.9 * w, 0.45), m = Math.min(src[0].length, N(lead + 0.5)), x = echo(src.map((d) => d.slice(0, m).reverse()), room).map((d) => d.reverse()), pre = Math.floor(room.n * 0.86), from = room.n - pre, stop = pre + N(lead); steep(x, 'hp', 200); filter(x, 'lp', 7500);
      const y = x.map((d) => d.slice(from, from + stop + N(0.05))), g = (force(src) / force(y)) * db(mix(-8, 2, w)), k = N(0.05), f = Math.floor(pre * 0.4); y.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= g * (i < f ? smooth(i / f) : i > stop ? Math.max(0, 1 - (i - stop) / k) : 1); });
      const later = (d) => { const z = new Float32Array(d.length + pre); z.set(d, pre); return z; }; low = later(low); top = top.map(later); lay(y, 0); a = pre / SR; move((t) => t + a); sec += a;
    }
    return { low, top, lead, beats: beats.map(([t, x]) => [Math.round(t * 1000) / 1000, x]), sec, cut, own: [a, a + len] };
  }
  Object.assign(FX, { FORM, LOOPS, tidy, land, shape, line: { read: readLine, write: writeLine, gain: gainOf, place: placeOf, time: timeOf }, flutter, pause });
  }
  window.MG.fxCode.push(shaping);
  shaping(window.MG);
})();
