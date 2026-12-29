/* Sound effects, the workshop: noise, filters, ringing bodies, rooms, and the way an effect is put together and finished.
   What each effect is made of stands in fx-kinds.js. Everything is computed from a number, so the same number always gives
   the same sound, and a new number gives one that nobody has heard before.

   The low end has its own track. It is always one clean, steady tone in the middle: it reaches its pitch within a blink and
   stays there. Deep noise gurgles, two deep tones close together throb, a deep tone in an echo turns to mud, and one that
   keeps sliding sounds like a drop of water, so none of that is allowed down there. */
(function () {
  // written as a function of its own, so that a background worker (fx-desk.js) can run a copy of it
  function workshop(MG) {
  'use strict';
  const { RNG } = MG, SR = 44100, TAU = Math.PI * 2, CEIL = 0.891, HOT = -8.5; // peaks stay under -1 dB, and nothing is louder than -8.5 LUFS over 0.4 s
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, p) => a + (b - a) * p, db = (x) => Math.pow(10, x / 20), N = (sec) => Math.max(1, Math.round(sec * SR));
  const smooth = (p) => { p = clamp(p, 0, 1); return p * p * (3 - 2 * p); }, mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ------------------------------------------------------------------ signals. One channel is a Float32Array, a stereo sound is a list of two.
  const make = (sec, fn) => { const d = new Float32Array(N(sec)); for (let i = 0; i < d.length; i++) d[i] = fn(i / SR); return d; };
  const pair = (fn) => [fn(0), fn(1)];
  const each = (x, fn) => (Array.isArray(x) ? x.map(fn) : fn(x));
  /** Multiplies by an envelope: a function of the time in seconds. */
  function by(x, env) {
    const all = Array.isArray(x) ? x : [x], n = Math.max(...all.map((d) => d.length));
    for (let i = 0; i < n; i++) { const e = env(i / SR); for (const d of all) d[i] *= e; }
    return x;
  }
  /** Adds up sounds of one channel: [sound, level]... */
  function sum(...list) { const d = new Float32Array(Math.max(...list.map(([x]) => x.length))); for (const [x, g] of list) for (let i = 0; i < x.length; i++) d[i] += x[i] * g; return like(d, list[0][0]); }
  /** White noise, a value at a time. */
  const hiss = (r) => { let s = (r.float() * 4294967295) >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 2147483648 - 1; }; };
  /** Noise with as much weight in every octave, like wind or surf. */
  function pink(sec, r) {
    const h = hiss(r); let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;
    return as('noise', make(sec, () => { const w = h(); a = 0.99886 * a + w * 0.0555179; b = 0.99332 * b + w * 0.0750759; c = 0.969 * c + w * 0.153852; d = 0.8665 * d + w * 0.3104856; e = 0.55 * e + w * 0.5329522; const x = a + b + c + d + e + f + w * 0.5362; f = w * 0.115926; return x * 0.16; }));
  }
  const white = (sec, r) => { const h = hiss(r); return as('noise', make(sec, h)); };
  /** A slow random wave between -1 and 1 that changes its mind `hz` times a second. */
  function wander(r, hz, sec) {
    const v = Array.from({ length: Math.ceil(sec * hz) + 4 }, () => r.float() * 2 - 1);
    return (t) => { const x = Math.max(0, t) * hz, i = Math.floor(x), p = x - i, a = v[i % v.length], b = v[(i + 1) % v.length]; return a + (b - a) * p * p * (3 - 2 * p); }; // (read past its end, it goes round)
  }

  // ------------------------------------------------------------------ filters
  /** Low-pass, band-pass or high-pass, in place. fc: Hz, or a function of time. q: how sharply it rings. */
  function filter(x, type, fc, q = 0.707) {
    const moving = typeof fc === 'function', m = type === 'lp' ? 0 : type === 'bp' ? 1 : 2, k = 1 / q;
    return each(x, (d) => {
      let a = 0, b = 0, a1 = 0, a2 = 0, a3 = 0;
      const set = (f) => { const g = Math.tan((Math.PI * clamp(f, 12, 19500)) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; };
      if (!moving) set(fc);
      for (let i = 0; i < d.length; i++) {
        if (moving && (i & 15) === 0) set(fc(i / SR));
        const v0 = d[i], v3 = v0 - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3;
        a = 2 * v1 - a; b = 2 * v2 - b;
        d[i] = m === 0 ? v2 : m === 1 ? k * v1 : v0 - k * v1 - v2;
      }
      return d;
    });
  }
  /** Twice as steep (24 dB an octave). */
  const steep = (x, type, fc) => filter(filter(x, type, fc, 0.541), type, fc, 1.307);
  /** Tilts the sound: up to `amount` dB more above 2 kHz and as much less below 400 Hz, or the other way round. */
  function tilt(x, amount) {
    if (Math.abs(amount) < 0.1) return x;
    const hi = db(amount) - 1, lo = db(-amount * 0.6) - 1, a = 1 - Math.exp((-TAU * 2000) / SR), b = 1 - Math.exp((-TAU * 400) / SR);
    return each(x, (d) => { let p = 0, q = 0; for (let i = 0; i < d.length; i++) { p += a * (d[i] - p); q += b * (d[i] - q); d[i] += hi * (d[i] - p) + lo * q; } return d; });
  }
  // ------------------------------------------------------------------ parts: what a listener would call the layers of an effect
  /** Every name a layer can have. In links a part goes by its place in this list, so new ones go to the end. */
  const PARTS = { bass: 'Deep bass', drum: 'Drum', snap: 'Attack', metal: 'Metal', cym: 'Cymbals', crack: 'Crack', wood: 'Wood', bell: 'Bells', glass: 'Glass', air: 'Air', rumble: 'Rumble', noise: 'Noise', bits: 'Debris', grain: 'Grains', synth: 'Synth', tone: 'Tone', voice: 'Voices', strings: 'Strings', brass: 'Brass', water: 'Water', ring: 'Ringing', main: 'Main sound', tick: 'Clicks', land: 'Landing', hit: 'Hit', splint: 'Splinters', hum: 'Hum', breath: 'Breath', crackle: 'Crackle', kick: 'Kick', snare: 'Snare', clap: 'Claps', tom: 'Toms', shake: 'Shaker', log: 'Log drum', buzz: 'Buzz' };
  const PART_IDS = Object.keys(PARTS), TAKES = {}, tags = new WeakMap(); // TAKES: which part a recording is, by its name
  for (const [part, ids] of [['drum', 'giant gran tom toml tomh timp kick frame snr snare'], ['cym', 'gong cym crash bowcym'], ['metal', 'anvil brake'], ['crack', 'whip clap'], ['wood', 'wood claves'], ['strings', 'spic trem'], ['brass', 'low stac'], ['bell', 'tree belltree vibra sleigh sleighhit church handbell']]) for (const id of ids.split(' ')) TAKES[id] = part;
  /** Says which part a sound (or the list of what rings in it) belongs to. */
  const as = (part, x) => { tags.set(x, part); if (Array.isArray(x)) for (const d of x) if (d instanceof Float32Array) tags.set(d, part); return x; };
  const partOf = (x) => tags.get(x) || (Array.isArray(x) ? tags.get(x[0]) : undefined);
  /** A new sound made from others is still the same part. */
  const like = (x, from) => { const p = partOf(from); if (p) tags.set(x, p); return x; };
  const PART_MIX = /^(?:[0-9a-z][0-9a-k]){1,36}$/;
  /** How loud each part was set, from two characters each: which one, and 0 (off) to 20, where 10 is as it was made. */
  const readMix = (s) => { const out = {}; if (PART_MIX.test(s || '')) for (const x of s.match(/../g)) { const id = PART_IDS[parseInt(x[0], 36)], v = parseInt(x[1], 36); if (id && v !== 10) out[id] = v; } return out; };
  const writeMix = (m) => PART_IDS.map((id, i) => (m[id] == null || m[id] === 10 ? '' : i.toString(36) + Math.max(0, Math.min(20, Math.round(m[id]))).toString(36))).join('');

  const peak = (x) => { let m = 0; each(x, (d) => { for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > m) m = v; } return d; }); return m; };
  /** Overdrive: the louder, the flatter. The result peaks at 1. */
  function push(x, amount) {
    const m = peak(x); if (!m) return x;
    const g = Math.max(0.01, amount) / m, top = 1 / Math.tanh(Math.max(0.01, amount));
    return each(x, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * g) * top; return d; });
  }
  /** Old digital sound: fewer values a second (each held for `hold` samples) and fewer steps of loudness. */
  function crush(x, hold, bits) {
    const q = Math.pow(2, bits - 1), moving = typeof hold === 'function';
    return each(x, (d) => { let v = 0, left = 0; for (let i = 0; i < d.length; i++) { if (--left <= 0) { v = Math.round(d[i] * q) / q; left = moving ? hold(i / SR) : hold; } d[i] = v; } return d; });
  }

  // ------------------------------------------------------------------ tones
  /** The one deep tone. hz and drive may change over time. Driving it adds overtones, so that phones and laptops, which can't play
      the tone itself, still let you hear it; they fade along with it, as in a real hit. */
  function tone(sec, hz, env, drive = 1.6, open = false) {
    const d = new Float32Array(N(sec)), moving = typeof hz === 'function', live = typeof drive === 'function', end = open ? Infinity : d.length - 200; let p = 0; // open: it goes on where the sound repeats
    for (let i = 0; i < d.length; i++) {
      const t = i / SR, e = Math.sqrt(Math.max(0, env(t))), a = live ? drive(t) : drive;
      p += Math.max(27, moving ? hz(t) : hz) / SR;
      d[i] = (Math.tanh(a * e * (Math.sin(TAU * p) + 0.14 * Math.sin(2 * TAU * p))) / Math.tanh(a)) * e * (i > end ? (d.length - i) / 200 : 1);
    }
    return as('tone', d);
  }
  /** A deep hit: it falls from `from` to its pitch f within `drop` seconds (too fast to be heard as a slide), stays, then fades. */
  const sub = ({ f, from = f * 3.6, drop = 0.018, hold = 0.1, fade = 0.4, drive = 1.7, rise = 0.002 }) => tone(rise + hold + fade * 7, (t) => f + (from - f) * Math.exp(-t / drop), (t) => Math.min(1, t / rise) * Math.exp(-Math.max(0, t - hold) / fade), drive);

  const blep = (t, dt) => (t < dt ? ((t /= dt), t + t - t * t - 1) : t > 1 - dt ? ((t = (t - 1) / dt), t * t + t + t + 1) : 0);
  /** Sawtooths, or squares, that are a few cents apart. hz: number or function of time. width: of the square, 0.5 is hollow, less is nasal. */
  function saws(sec, hz, cents, r, width = 0) {
    const d = new Float32Array(N(sec)), moving = typeof hz === 'function', g = 1 / Math.sqrt(cents.length);
    for (const c of cents) {
      const k = Math.pow(2, c / 1200) / SR; let p = r ? r.float() : 0, dt = moving ? 0 : hz * k;
      for (let i = 0; i < d.length; i++) {
        if (moving && (i & 7) === 0) dt = Math.max(1, hz(i / SR)) * k;
        p += dt; if (p >= 1) p -= 1;
        let v = 2 * p - 1 - blep(p, dt);
        if (width) { const q = p + width >= 1 ? p + width - 1 : p + width; v -= 2 * q - 1 - blep(q, dt); }
        d[i] += v * g;
      }
    }
    return as('synth', d);
  }
  /** A pure tone. bend: a second tone that shakes it, [ratio, strength (number or function of time)]. */
  function sine(sec, hz, env, bend) {
    const moving = typeof hz === 'function', live = bend && typeof bend[1] === 'function'; let p = 0, q = 0;
    return as('tone', make(sec, (t) => { const f = (moving ? hz(t) : hz) / SR; p += f; let a = 0; if (bend) { q += f * bend[0]; a = (live ? bend[1](t) : bend[1]) * Math.sin(TAU * q); } return Math.sin(TAU * p + a) * env(t); }));
  }
  /** Something solid that was struck: each part of it rings at its own pitch. modes: [Hz, level, seconds until it has died away]. */
  function ring(modes, r, sec = 0) {
    const d = new Float32Array(N(sec || Math.max(...modes.map((m) => m[2])) * 1.05));
    for (const [f, g, long] of modes) {
      if (f > 18500 || f < 20 || !g) continue;
      const w = (TAU * f) / SR, q = Math.pow(0.001, 1 / (long * SR)), c = 2 * q * Math.cos(w), qq = q * q, ph = r ? r.float() * TAU : 0, n = Math.min(d.length, N(long * 1.05));
      let y2 = g * Math.sin(ph), y1 = g * q * Math.sin(w + ph);
      d[0] += y2; if (n > 1) d[1] += y1;
      for (let i = 2; i < n; i++) { const y = c * y1 - qq * y2; y2 = y1; y1 = y; d[i] += y; }
    }
    for (let i = 0; i < 14 && i < d.length; i++) d[i] *= i / 14; // no digital click at the very start
    return as(partOf(modes) || (d.length < 0.065 * SR ? 'tick' : 'ring'), d);
  }
  // how the overtones of different bodies lie
  const BODY = {
    bar: [[1, 1, 1], [2.756, 0.55, 0.42], [5.404, 0.3, 0.2], [8.933, 0.14, 0.1]], // metal bars: chimes, dings
    bell: [[0.5, 0.35, 1.3], [1, 1, 1], [1.183, 0.7, 0.8], [1.506, 0.35, 0.6], [2, 0.75, 0.55], [2.514, 0.25, 0.4], [2.662, 0.3, 0.36], [3.011, 0.3, 0.3], [4.166, 0.22, 0.2], [5.433, 0.15, 0.14], [6.796, 0.1, 0.1]],
    glass: [[1, 1, 1], [2.32, 0.6, 0.6], [4.25, 0.4, 0.4], [6.63, 0.25, 0.25], [9.38, 0.12, 0.16]],
    wood: [[1, 1, 1], [2.57, 0.5, 0.6], [4.02, 0.35, 0.45], [6.9, 0.22, 0.3], [10.3, 0.1, 0.2]],
    marimba: [[1, 1, 1], [3.93, 0.28, 0.3], [9.4, 0.12, 0.12]],
    tine: [[1, 1, 1], [2.0, 0.12, 0.6], [6.27, 0.22, 0.25], [11.1, 0.06, 0.1]], // a music box
    disc: [[1, 1, 1], [1.72, 0.8, 0.8], [2.36, 0.6, 0.7], [3.1, 0.5, 0.5], [4.02, 0.35, 0.4]], // coins
  };
  /** A body of that kind at a pitch. long: seconds the lowest part rings. off: how far the parts may stray (0.02 = 2%). */
  const body = (name, f, long, r, off = 0) => as(OF[name], BODY[name].map(([k, g, t]) => [f * k * (off ? 1 + (r.float() * 2 - 1) * off : 1), g, long * t]));
  const OF = { bar: 'bell', bell: 'bell', glass: 'glass', wood: 'wood', marimba: 'wood', tine: 'bell', disc: 'metal' };
  /** A metal plate: dozens of parts, closer together the higher they are. */
  function plate(r, f, long, n = 26) {
    const a = r.range(0.35, 0.9), out = [];
    for (let i = 1; i < 9; i++) for (let j = 1; j < 9; j++) out.push((f * (i * i + a * j * j)) / (1 + a));
    return as('metal', out.sort((x, y) => x - y).slice(0, n).map((x) => [x * (1 + (r.float() - 0.5) * 0.03), Math.pow(x / f, -0.45) * r.range(0.35, 1), long * Math.pow(f / x, 0.62) * r.range(0.6, 1.2)]));
  }

  // ------------------------------------------------------------------ noise with a shape
  /** A burst of noise between two pitches. fade: seconds until it is down to a third. close: seconds in which it loses its highs.
      shared: how much of it is the same on both sides. drive: flattens it, which makes it dense and steady. */
  function puff(r, lo, hi, fade, { rise = 0.0005, shared = 0.5, close = 0, drive = 0, sec = 0, env } = {}) {
    const n = sec || rise + fade * 7, both = shared ? white(n, r) : null, own = Math.sqrt(1 - shared * shared);
    const x = pair(() => { const h = hiss(r); let i = 0; return make(n, () => (both ? shared * both[i++] : 0) + own * h()); });
    if (lo > 25) filter(x, 'hp', lo);
    filter(x, 'lp', close ? (t) => lo * 1.6 + (hi - lo * 1.6) * Math.exp(-t / close) : hi);
    push(x, drive || 0.4); as(!env && !sec && fade < 0.03 ? 'snap' : hi < 3200 ? 'rumble' : 'noise', x); // so short that it is heard as an edge
    return by(x, env || ((t) => Math.min(1, t / rise) * Math.exp(-Math.max(0, t - rise) / fade)));
  }
  /** Air rushing past: it gets louder and brighter up to its nearest point `at` (0 to 1), then falls off again.
      lo and hi: its pitch far away and near by. shake: how much it flutters, hz times a second. pan: from where to where. */
  function rush(r, sec, { lo, hi, at = 0.55, up = 2.2, down = 1.7, q = 0.8, shake = 0.2, hz = 14, pan = [-0.6, 0.6], drive = 0, shared = 0.35 }) {
    const w = wander(r, hz, sec), near = (p) => (p < at ? Math.pow(Math.max(0, p) / at, up) : Math.pow(Math.max(0, 1 - p) / (1 - at), down)), both = pink(sec, r), own = Math.sqrt(1 - shared * shared);
    const x = pair(() => { const y = pink(sec, r); for (let i = 0; i < y.length; i++) y[i] = shared * both[i] + own * y[i]; return y; }), fc = (t) => lo * Math.pow(hi / lo, Math.pow(near(t / sec), 0.6));
    filter(x, 'bp', fc, q); filter(x, 'bp', fc, q * 0.7);
    push(x, drive || 0.5);
    for (let i = 0; i < x[0].length; i++) {
      const t = i / SR, p = t / sec, e = near(p) * (1 - shake * (0.5 + 0.5 * w(t))), a = ((mix(pan[0], pan[1], smooth(p)) + 1) * Math.PI) / 4;
      x[0][i] *= e * Math.cos(a) * Math.SQRT2; x[1][i] *= e * Math.sin(a) * Math.SQRT2;
    }
    return as('air', x);
  }
  /** A bubble: a short tone that rises while it dies. */
  const bubble = (f, fade, up = 0.35) => { let p = 0; return as('water', make(0.001 + fade * 7, (t) => { p += (f * (1 + up * Math.min(3, t / (fade * 2)))) / SR; return Math.sin(TAU * p) * Math.min(1, t / 0.0008) * Math.exp(-t / fade); })); };

  // ------------------------------------------------------------------ recordings
  /** Reads a sound at another speed. rate: number or function of time; from: seconds to skip; back: reads it backwards from there. */
  function play(x, rate = 1, { from = 0, sec = 0, back = false } = {}) {
    const moving = typeof rate === 'function', n = sec ? N(sec) : Math.max(1, Math.floor((back ? from * SR || x.length : x.length - from * SR) / (moving ? 1 : rate)));
    const d = new Float32Array(n); let p = back ? (from ? from * SR : x.length - 3) : from * SR, k = moving ? 0 : rate;
    for (let i = 0; i < n; i++) {
      if (moving && (i & 7) === 0) k = rate(i / SR);
      const j = Math.floor(p), f = p - j;
      if (j >= 1 && j < x.length - 2) { const a = x[j - 1], b = x[j], c = x[j + 1], e = x[j + 2]; d[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a))); }
      p += back ? -k : k;
    }
    return like(d, x);
  }
  /** Makes a held note longer: its middle (ls to le, in seconds) is repeated, each time blending into the next. */
  function stretch(x, ls, le, sec) {
    const n = N(sec), a = N(ls), b = Math.min(x.length - 10, N(le)), xf = Math.floor((b - a) * 0.3), step = b - a - xf;
    if (x.length >= n || step < 1000) return x.slice(0, n);
    const d = new Float32Array(n); d.set(x.subarray(0, Math.min(n, b)));
    for (let at = b - xf; at < n; at += step) for (let i = 0; i < b - a && at + i < n; i++) { const v = x[a + i], p = i / xf; d[at + i] = i < xf ? d[at + i] * Math.cos((p * Math.PI) / 2) + v * Math.sin((p * Math.PI) / 2) : v; }
    return d;
  }

  // ------------------------------------------------------------------ rooms
  // The echo of a room is noise that dies away, its highs first. Laying a sound into it takes two Fourier transforms.
  const plans = new Map();
  function plan(n) {
    let p = plans.get(n);
    if (!p) { p = { c: new Float64Array(n / 2), s: new Float64Array(n / 2), rev: new Uint32Array(n) }; for (let i = 0; i < n / 2; i++) { p.c[i] = Math.cos((TAU * i) / n); p.s[i] = -Math.sin((TAU * i) / n); } for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; p.rev[i] = j; } plans.set(n, p); }
    return p;
  }
  function fft(a, b) {
    const n = a.length, { c, s, rev } = plan(n);
    for (let i = 1; i < n; i++) { const j = rev[i]; if (i < j) { let t = a[i]; a[i] = a[j]; a[j] = t; t = b[i]; b[i] = b[j]; b[j] = t; } }
    for (let i = 0; i < n; i += 2) { const x = a[i + 1], y = b[i + 1]; a[i + 1] = a[i] - x; b[i + 1] = b[i] - y; a[i] += x; b[i] += y; }
    for (let h = 2, st = n >> 2; h < n; h <<= 1, st >>= 1) for (let i = 0; i < n; i += h << 1) for (let j = 0, k = 0; j < h; j++, k += st) {
      const p = i + j, q = p + h, wr = c[k], wi = s[k], x = a[q] * wr - b[q] * wi, y = a[q] * wi + b[q] * wr;
      a[q] = a[p] - x; b[q] = b[p] - y; a[p] += x; b[p] += y;
    }
  }
  const halls = new Map();
  /** The echo of a room, ready to use. sec: how long it rings. dark: 0 (bright, tiled) to 1 (huge and dull). */
  function hall(sec, dark) {
    const q = Math.round(Math.log2(clamp(sec, 0.15, 8)) * 4) / 4, key = q + '/' + Math.round(dark * 4), had = halls.get(key);
    if (had) { halls.delete(key); halls.set(key, had); return had; }
    const long = Math.pow(2, q), n = N(long), r = new RNG(key, 'hall'), big = clamp(long / 3, 0.1, 1), size = Math.pow(2, Math.ceil(Math.log2(n * 1.6))), a = new Float64Array(size), b = new Float64Array(size), lo = 1 - Math.exp((-TAU * 500) / SR), hi = 1 - Math.exp((-TAU * 3200) / SR), up = 0.004 + 0.012 * big;
    [a, b].forEach((d) => {
      const h = hiss(r), k = -6.9 / long, eh = Math.exp((k / mix(0.62, 0.2, dark)) / SR), em = Math.exp((k / mix(1, 0.75, dark)) / SR), el = Math.exp((k / 1.1) / SR); let p = 0, s = 0, gl = 1, gm = 1, gh = 1, e = 0;
      for (let i = 0; i < n; i++) { const w = h(); p += lo * (w - p); s += hi * (w - s); const t = i / SR; d[i] = (p * gl + (s - p) * gm + (w - s) * gh * 0.8) * (t < up ? t / up : 1); gl *= el; gm *= em; gh *= eh; }
      for (let i = 0; i < 9; i++) { const t = (0.004 + 0.075 * big * r.float()) * SR; d[Math.floor(t)] += (r.chance(0.5) ? 1 : -1) * r.range(1, 3) * Math.exp(-t / SR / (0.05 * big)); } // the first walls
      for (let i = 0; i < n; i++) e += d[i] * d[i];
      const g = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= g;
    });
    fft(a, b);
    const x = { n, size, a, b };
    halls.set(key, x); if (halls.size > 5) halls.delete(halls.keys().next().value);
    return x;
  }
  /** Lays a stereo sound into a room, in place; the list grows by the echo. */
  function echo(x, room) {
    const { size, a: ha, b: hb } = room, step = size - room.n, n = x[0].length, out = pair(() => new Float32Array(n + room.n));
    for (let at = 0; at < n; at += step) {
      const a = new Float64Array(size), b = new Float64Array(size), m = Math.min(step, n - at); let any = false;
      for (let i = 0; i < m; i++) { a[i] = x[0][at + i]; b[i] = x[1][at + i]; if (a[i] || b[i]) any = true; }
      if (!any) continue;
      fft(a, b);
      // both sides travel in one transform (left real, right imaginary): take them apart, apply each side's echo, put them back
      for (let k = 0; k <= size / 2; k++) {
        const j = (size - k) & (size - 1), lr = (a[k] + a[j]) / 2, li = (b[k] - b[j]) / 2, rr = (b[k] + b[j]) / 2, ri = (a[j] - a[k]) / 2, pr = (ha[k] + ha[j]) / 2, pi = (hb[k] - hb[j]) / 2, qr = (hb[k] + hb[j]) / 2, qi = (ha[j] - ha[k]) / 2;
        const yr = lr * pr - li * pi, yi = lr * pi + li * pr, zr = rr * qr - ri * qi, zi = rr * qi + ri * qr;
        a[k] = yr - zi; b[k] = yi + zr; a[j] = yr + zi; b[j] = zr - yi;
      }
      fft(b, a); // backwards: the same with the two parts swapped
      const g = 1 / size, end = Math.min(size, out[0].length - at);
      for (let i = 0; i < end; i++) { out[0][at + i] += a[i] * g; out[1][at + i] += b[i] * g; }
    }
    return out;
  }

  // ------------------------------------------------------------------ putting an effect together
  /** A tape that grows as needed. */
  class Reel {
    constructor(ch) { this.ch = Array.from({ length: ch }, () => new Float32Array(SR)); this.n = 0; }
    grow(n) { if (n > this.ch[0].length) this.ch = this.ch.map((d) => { const x = new Float32Array(Math.max(n, d.length * 2)); x.set(d); return x; }); if (n > this.n) this.n = n; }
    add(c, x, at, g) { let s = Math.round(at * SR), i = 0; if (s < 0) { i = -s; s = 0; } if (i >= x.length || !g) return; this.grow(s + x.length - i); const d = this.ch[c]; for (; i < x.length; i++, s++) d[s] += x[i] * g; }
  }
  /** Where a recipe puts its layers. low: the deep tone; top: everything above it; wet: what the room hears; held: in a sound that
      repeats, whatever has to go round exactly (single events, steady tones), while the noise in `top` blends into itself. */
  class Stage {
    constructor(k, r, S) { Object.assign(this, { k, r, S, log: null, mix: null, only: null, parts: {}, part: null, low: new Reel(1), top: new Reel(2), wet: new Reel(2), held: new Reel(2), heldWet: new Reel(2), at: 0, lead: 0, floor: 0, hall: null, end: 0, cut: false, beats: [] }); }
    /** Something happens on the screen here (a letter lands, a step of a zoom). For the preview on the Effects page. */
    beat(at, pan = 0) { this.beats.push([Math.round((this.at + at) * 1000) / 1000, Math.round(pan * 100) / 100]); }
    /** Lays a layer down, or, while there is a log, only notes it, so that each can still be changed (fx-shape.js). What a part was set to, it is here. */
    lay(to, c, x, at, g) {
      const p = this.part; if (p) { if (g && to !== this.wet && to !== this.heldWet) { let e = 0; for (let i = 0; i < x.length; i += 8) e += x[i] * x[i]; this.parts[p] = (this.parts[p] || 0) + e * g * g; } if (this.only) { if (p !== this.only) { if (to === this.low) this.deep = true; return; } } else if (this.mix && this.mix[p] != null) { g *= this.mix[p]; if (!g) { if (to === this.low) this.deep = true; return; } } }
      if (this.log) this.log.push([to, c, Float32Array.from(x), at, g]); else to.add(c, x, at, g);
    }
    /** The deep tone. Obeys the Bass control. */
    bass(x, at = 0, g = 1) { this.part = 'bass'; this.lay(this.low, 0, x, this.at + at, g * this.k.bass); }
    put(x, at = 0, g = 1, { pan = 0, wet = 0, held = false, as: part } = {}) {
      this.part = part || partOf(x) || 'main';
      const two = Array.isArray(x), a = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4, to = held ? this.held : this.top;
      [Math.cos(a) * Math.SQRT2, Math.sin(a) * Math.SQRT2].forEach((p, c) => { const d = two ? x[c] : x; this.lay(to, c, d, this.at + at, g * p); if (wet && this.k.space) this.lay(held ? this.heldWet : this.wet, c, d, this.at + at, g * p * wet); });
    }
    /** What makes a hit sharp. Obeys the Punch control. */
    snap(x, at = 0, g = 1, o) { if (this.k.punch) this.put(x, at, g * this.k.punch, o); }
    /** The room everything sent to `wet` is heard in. hi, lo: what is left of its highs and lows. */
    room(sec, { dark = 0.6, lo = 190, hi = 7000, g = 0.5 } = {}) { this.hall = { sec, dark, lo, hi, g }; }
    /** A recording: its nearest note or one of its takes, at another speed or pitch, without its own low end. */
    rec(id, { take, note, rate = 1, hp = 0, lp = 0, from = 0, sec = 0, back = false, long = 0 } = {}) {
      const z = this.S(id, take == null ? this.r.int(0, 99) : take, note), k = note != null ? Math.pow(2, (note - z.n) / 12) : 1, q = typeof rate === 'function' ? (t) => rate(t) * k : rate * k;
      const x = z.ch.map((d) => play(long && z.ls ? stretch(d, z.ls, z.le, long) : d, q, { from, sec, back }));
      if (hp) steep(x, 'hp', hp); if (lp) filter(x, 'lp', lp);
      return as(TAKES[id] || 'main', x);
    }
  }
  /** The hit under a hit: the deep tone, and an octave above it a short knock that lands exactly on its overtone. */
  function thump(o, at, f, { hold = 0.1, fade = 0.4, drive = 1.8, from = 3.6, drop = 0.018, g = 1, knock = 0.7, short = 0.055, rise } = {}) {
    o.bass(sub({ f, from: f * from, drop, hold, fade, drive: o.k.hot(drive), rise }), at, g);
    if (knock && o.k.punch) o.bass(sub({ f: f * 2, from: 440, drop: 0.01, hold: 0.012, fade: short, drive: o.k.hot(2.6), rise: 0.0008 }), at, g * knock * o.k.punch);
  }
  /** Bits that fly off: many tiny knocks, first dense, then fewer and softer. */
  function debris(o, { from = 0.04, to = 0.8, n = 40, lo = 500, hi = 5000, g = 0.2, wet = 0.5, even = false, q = 3, fade = [0.002, 0.01] }) {
    const { r } = o;
    for (let i = 0; i < n; i++) {
      const p = even ? r.float() : Math.pow(r.float(), 2.2), f = lo * Math.pow(hi / lo, r.float()), long = r.range(...fade), h = hiss(r), x = make(long * 8 + 0.002, (t) => h() * Math.min(1, t / 0.0003) * Math.exp(-t / long));
      filter(x, 'bp', f, q); push(x, 0.5); as('bits', x);
      o.put(x, from + (to - from) * p, g * (even ? 1 : Math.pow(1 - p, 1.2)) * Math.pow(r.float(), 1.6), { pan: r.range(-0.9, 0.9), wet });
    }
  }

  // ------------------------------------------------------------------ the controls
  // Every control goes from 0 to 10, and 5 is the effect as it was designed. Pitch is in semitones.
  const KNOBS = { bass: 5, punch: 5, tone: 5, pitch: 0, grit: 5, space: 5 };
  /** The controls of an effect as numbers a recipe can use. root: the note (0 = C) a song is in; everything with a pitch then fits it.
      deep: the pitch, in Hz, that another effect has down there. Then this one is tuned to it and stays the same version otherwise:
      two deep tones next to each other would throb. */
  function controls(kind, spec, r) {
    const p = Object.assign({}, KNOBS, spec.p), step = (v, per) => (v <= 0 ? 0 : db((v - 5) * per)), size = r.range(0.84, 1.2), sec = clamp(+spec.n || kind.sec[1] * (kind.loop ? 1 : size), kind.sec[0], kind.sec[2]), exact = Math.pow(2, p.pitch / 12), tune = exact * Math.pow(2, r.range(-3, 3) / 12), given = spec.root != null, base = given ? 0 : +spec.deep || 0, at = base ? 69 + 12 * Math.log2(base / 440) : 0, own = given ? spec.root : r.int(0, 11), pc = base ? ((Math.round(at) % 12) + 12) % 12 : own, off = base ? at - Math.round(at) : 0; // every version has its own size, pitch and colour
    return {
      used: { low: 0, note: false }, tuned: base > 0,
      bass: kind.family === 'bass' ? db((p.bass - 5) * 1.8) : step(p.bass, 1.8), // where bass is all there is, 0 means quiet, not silent
      punch: step(p.punch, 1.8), space: step(p.space, 2.4), far: Math.pow(2, (p.space - 5) / 7), grit: p.grit / 5, tone: (p.tone - 5) / 5 + r.range(-0.22, 0.22), tune, sec, len: sec / kind.sec[1], pc, minor: spec.minor == null ? null : !!spec.minor,
      /** More drive with more grit, for the deep tone. */
      hot: (a) => a * (0.6 + 0.08 * p.grit),
      /** The nearest pitch that fits a repeating sound a whole number of times. */
      fit: (hz) => Math.max(1, Math.round(hz * sec)) / sec,
      /** The pitch of the deep tone, in Hz: anywhere in this range, or the song's own note (or its fifth) where a song is given. */
      low(lo, hi) {
        if (!given) { let f = r.range(lo, hi); if (base) { let b = base; while (b < f / Math.SQRT2) b *= 2; while (b >= f * Math.SQRT2) b /= 2; f = b; } if (!this.used.low) this.used.low = f * exact; return f * exact; }
        const mid = Math.sqrt(lo * hi), near = (m) => { let f = mtof(m); while (f < mid / Math.SQRT2) f *= 2; while (f >= mid * Math.SQRT2) f /= 2; return f; }, a = near(pc), b = near(pc + 7);
        return (Math.abs(Math.log2(a / mid)) <= Math.abs(Math.log2(b / mid)) + 0.2 ? a : b) * exact;
      },
      /** The note nearest to `m` that is `step` semitones above the keynote. */
      note(m, step = 0) { const d = (((pc + step - m) % 12) + 18) % 12 - 6; this.used.note = true; return m + d + p.pitch + off; },
    };
  }

  // ------------------------------------------------------------------ finishing
  /** Sets the level and rounds off the peaks. */
  function cap(out, n, g) {
    const knee = 0.62;
    out.forEach((d) => { for (let i = 0; i < n; i++) { const x = (d[i] * g) / CEIL, a = Math.abs(x); d[i] = CEIL * (a <= knee ? x : Math.sign(x) * (knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee)))); } });
  }
  /** Sums everything, sets its level and rounds off the peaks. form: how it is shaped (fx-shape.js), or null. */
  function finish(o, kind, form) {
    const { k } = o, loop = !!kind.loop, sec = k.sec, room = o.hall;
    if (room && k.space) for (const [from, to] of [[o.wet, o.top], [o.heldWet, o.held]]) {
      if (!from.n) continue;
      const th = peak(from.ch) * 0.002; let last = from.n - 1; while (last > 0 && Math.abs(from.ch[0][last]) < th && Math.abs(from.ch[1][last]) < th) last -= 32; // the last whisper of a sound needs no echo
      const w = echo(from.ch.map((d) => d.slice(0, Math.max(1, last + 32))), hall(room.sec * k.far, room.dark));
      steep(w, 'hp', room.lo); filter(w, 'lp', room.hi);
      w.forEach((d, c) => to.add(c, d, 0, room.g * k.space));
    }
    const top = o.top.ch.map((d) => d.subarray(0, o.top.n));
    if (o.top.n) {
      if ((o.low.n || o.deep) && o.floor !== null) steep(top, 'hp', o.floor || 85); // the deep tone has this range to itself
      const c = Math.exp((-TAU * 18) / SR), steady = (d) => { let x = 0, y = 0; for (let i = 0; i < d.length; i++) { y = c * (y + d[i] - x); x = d[i]; d[i] = y; } }; top.forEach(steady); // nothing below hearing
      if (k.grit > 1.05) { const m = peak(top); push(top, (k.grit - 1) * 3.2); top.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= m; }); }
      if (kind.top) { const g = db(kind.top); top.forEach((d) => { for (let i = 0; i < d.length; i++) d[i] *= g; }); }
      tilt(top, k.tone * 8); if (o.held.n) tilt(o.held.ch, k.tone * 8);
    }
    let n = Math.max(o.low.n, o.top.n, o.held.n, 1), z = null, out = pair((c) => { const d = new Float32Array(n), l = o.low.ch[0], t = top[c]; for (let i = 0; i < o.low.n; i++) d[i] = l[i]; if (!loop) { for (let i = 0; i < o.top.n; i++) d[i] += t[i]; for (let i = 0; i < o.held.n; i++) d[i] += o.held.ch[c][i]; } return d; });
    if (loop) { // noise: the end blends into the start; single events and steady tones: what runs over the end goes on at the start
      const m = N(sec), xf = Math.max(0, Math.min(o.top.n - m, Math.floor(m / 2)));
      out = pair((c) => {
        const d = new Float32Array(m), t = top[c], h = o.held.ch[c], l = o.low.ch[0];
        for (let i = 0; i < Math.min(m, o.top.n); i++) d[i] = i < xf ? t[i] * Math.sin((i / xf) * (Math.PI / 2)) + t[m + i] * Math.cos((i / xf) * (Math.PI / 2)) : t[i];
        for (let i = 0; i < o.held.n; i++) d[i % m] += h[i];
        if (!form) for (let i = 0; i < o.low.n; i++) d[i % m] += l[i];
        return d;
      });
      n = m;
    }
    if (form) {
      const low = loop ? new Float32Array(n) : o.low.ch[0].subarray(0, o.low.n); if (loop) for (let i = 0; i < o.low.n; i++) low[i % n] += o.low.ch[0][i];
      z = MG.fx.shape({ low, top: loop ? out : pair((c) => { const d = new Float32Array(Math.max(o.top.n, o.held.n)); for (let i = 0; i < o.top.n; i++) d[i] = top[c][i]; for (let i = 0; i < o.held.n; i++) d[i] += o.held.ch[c][i]; return d; }), lead: o.lead, beats: o.beats, sec, end: o.end, cut: o.cut, loop }, form);
      n = z.low.length; out = z.top; out.forEach((d) => { for (let i = 0; i < n; i++) d[i] += z.low[i]; });
    }
    // level: hits go as loud as they can, the rest to a loudness that sits well next to them
    const pk = peak(out) || 1, K = MG.audio.kernel;
    const pw = K.weigh(out[0], out[1], SR), want = kind.lufs != null ? kind.lufs : HOT; let most = 1e-9;
    if (loop && kind.lufs != null) most = Math.pow(10, (K.loud(pw) + 0.691) / 10); else for (let i = 0; i < pw.length; i++) { let s = 0; for (let j = 0; j < 4; j++) s += pw[i + j] || 0; most = Math.max(most, s / 4); }
    const own = Math.min(db(want + 0.691 - 10 * Math.log10(most)), (CEIL / pk) * db(kind.push != null ? kind.push : kind.lufs != null ? 0 : 2.2));
    cap(out, n, o.fixed || own);
    let lows = 0; { const l = o.low.ch[0]; for (let i = 0; i < o.low.n; i += 8) lows += l[i] * l[i]; }
    if (!loop) { // ends where nothing is left to hear
      const th = peak(out) * 0.0009; let e = n - 1; while (e > 0 && Math.abs(out[0][e]) < th && Math.abs(out[1][e]) < th) e--;
      const end = z ? 0 : o.end; n = Math.min(n, Math.max(e + N(0.02), end ? N(end) : 0, 256)); if (end) n = Math.min(n, Math.max(N(end), 256));
      out = out.map((d) => d.slice(0, n)); const f = Math.min(N(0.2), Math.floor(n * 0.15)); if (!(z || o).cut) out.forEach((d) => { for (let i = 0; i < f; i++) d[n - 1 - i] *= Math.sin(((i / f) * Math.PI) / 2); }); else out.forEach((d) => { for (let i = 0; i < 90; i++) d[n - 1 - i] *= i / 90; });
    }
    const x = { L: out[0], R: out[1], n, sec: n / SR, lead: Math.min((z || o).lead, n / SR), loop, beats: (z || o).beats, long: z ? z.sec : k.sec, parts: PART_IDS.filter((p) => o.parts[p]), gain: own, deep: k.used.low, note: k.used.note ? k.pc : null, lows: lows * 8 * own * own };
    if (z && z.own) x.own = z.own.map((t) => Math.min(t, x.sec));
    return x;
  }

  // ------------------------------------------------------------------ the recordings that some effects are layered with
  const zones = new Map(), loading = new Map(), kept = new Set();
  /** The recordings of one pack, unpacked. */
  function pack(name) {
    if (name[0] === '@') return MG.fx.own(name); // a sound of the user's own: whoever keeps those hands it over
    if (!loading.has(name)) loading.set(name, MG.rawPack(name).then((p) => Promise.all(p.zones.map(async (z) => { const b = await MG.decodeB64(z.d), at = Math.floor(MG.onsetOf(b) * b.sampleRate); return { id: z.id, n: z.n, ls: z.ls, le: z.le, ch: [0, Math.min(1, b.numberOfChannels - 1)].map((c) => b.getChannelData(c).slice(at)) }; })))); // (all at once: each is short)
    return loading.get(name).catch((e) => { loading.delete(name); throw e; });
  }
  /** Gets everything ready to make this kind right here. */
  const ready = (kind) => Promise.all((kind.uses || []).map((name) => pack(name).then((list) => { if (name[0] === '@') keep(list); else if (!kept.has(name)) { kept.add(name); keep(list); } })));
  const keep = (list) => { for (const z of list) { if (z.own) { for (const id of zones.keys()) if (id[0] === '@') zones.delete(id); zones.set(z.id, [z]); KINDS[z.id] = recorded(z.id, z.own); continue; } if (!zones.has(z.id)) zones.set(z.id, []); zones.get(z.id).push(z); } }; // (of the user's own only the one that is being made)
  /** One recording: the nearest to a note, or one of its takes. */
  const S = (id, take, note) => { const l = zones.get(id); return note != null ? l.reduce((a, b) => (Math.abs(b.n - note) < Math.abs(a.n - note) ? b : a)) : l[take % l.length]; };

  // ------------------------------------------------------------------ what the pages use
  const KINDS = {}, FAMILIES = [];
  /** A sound of the user's own as a kind of effect: the recording as it is, unless a control says otherwise.
      f: {name, say, family, at (second of the file it starts at), sec, lead, lufs}. */
  function recorded(id, f) {
    return { id, name: f.name, say: f.say || '', words: '', family: f.family, sec: [f.sec, f.sec, f.sec], knobs: ['bass', 'tone', 'pitch', 'space'], uses: [id], own: true, lufs: f.lufs, make(o, k) {
      const z = o.S(id, 0), a = N(f.at), x = z.ch.map((d) => { const y = d.slice(a, a + N(f.sec)); return k.tune === 1 ? y : play(y, k.tune); }), far = Math.max(0, (k.space - 1) / 3);
      if (k.bass !== 1) { const low = x.map((d) => d.slice()); filter(low, 'lp', 140); x.forEach((d, c) => { for (let i = 0; i < d.length; i++) d[i] += (k.bass - 1) * low[c][i]; }); }
      if (far) o.room(0.5 + 1.8 * far, { g: (0.7 * far) / k.space });
      o.put(x, 0, 1, { wet: far ? 1 : 0 }); o.lead = f.lead / k.tune; o.cut = !far;
    } };
  }
  const STILL = { range: (a, b) => (a < 0 && b > 0 ? 0 : 1), int: () => 0, float: () => 0.5, chance: () => false, pick: (l) => l[0] }; // a recording has only one version
  /** spec: {k: kind, s: seed, n: seconds (or null), p: {controls that are not in the middle}, root, minor, deep}. Returns {L, R, n, sec, lead, loop}.
      only: a part to hear by itself, and gain: how loud everything together was, so that it is as loud as it is in there. */
  function render(spec) {
    const kind = KINDS[spec.k], r = kind.own ? STILL : new RNG(spec.s, 'fx/' + spec.k), k = controls(kind, spec, r), o = new Stage(k, r, S), form = MG.fx.tidy(spec.p, kind.loop), set = readMix(form.mix); delete form.mix; const any = Object.keys(form).length > 0;
    if (Object.keys(set).length) { o.mix = {}; for (const id in set) o.mix[id] = MG.fx.line.gain(set[id]); } if (spec.only) { o.only = spec.only; o.fixed = +spec.gain || 0; }
    if (form.hit != null) o.log = [];
    kind.make(o, k, r);
    if (o.log) MG.fx.land(o, kind, form.hit);
    return finish(o, kind, any ? form : null);
  }
  /** Several finished effects as one sound. list: {x, at (second it starts), g (how loud), sec (how long, if it repeats)}. The seconds may be
      negative: 0 is the moment they are put together around, and `lead` says where that is in the finished sound. */
  function blend(list) {
    const long = (o) => (o.x.loop ? o.sec : o.x.sec), from = Math.min(0, ...list.map((o) => o.at)), n = N(Math.max(0.05, ...list.map((o) => o.at + long(o))) - from), out = pair(() => new Float32Array(n));
    for (const o of list) {
      const a = Math.round((o.at - from) * SR), m = o.x.loop ? N(o.sec) : o.x.n, x = [o.x.L, o.x.R], fin = o.x.loop ? N(Math.min(0.5, o.sec / 4)) : 0, fout = o.x.loop ? N(Math.min(1, o.sec / 3)) : 0;
      for (let c = 0; c < 2; c++) { const d = out[c], y = x[c]; for (let i = 0; i < m && a + i < n; i++) { let g = o.g; if (i < fin) g *= i / fin; if (m - i < fout) g *= (m - i) / fout; d[a + i] += y[i % o.x.n] * g; } }
    }
    const pk = peak(out) || 1, pw = MG.audio.kernel.weigh(out[0], out[1], SR); let most = 1e-9; for (let i = 0; i < pw.length; i++) { let s = 0; for (let j = 0; j < 4; j++) s += pw[i + j] || 0; most = Math.max(most, s / 4); }
    const gain = Math.min(1, db(HOT + 0.691 - 10 * Math.log10(most)), (CEIL / pk) * db(2.2)); cap(out, n, gain); // one that is loud on its own stays that loud; together they never get louder than one can be
    return { L: out[0], R: out[1], n, sec: n / SR, lead: -from, loop: false, beats: [], gain };
  }
  /** How high the peaks of a sound are, in `cols` columns, from 0 to 1. For drawing. */
  function look(x, cols) {
    const n = x.n, out = new Float32Array(cols); let most = 1e-6;
    for (let c = 0; c < cols; c++) { const z = Math.max(Math.floor((c / cols) * n) + 1, Math.floor(((c + 1) / cols) * n)); let p = 0; for (let i = Math.floor((c / cols) * n); i < z && i < n; i++) p = Math.max(p, Math.abs(x.L[i]), Math.abs(x.R[i])); out[c] = p; if (p > most) most = p; }
    for (let c = 0; c < cols; c++) out[c] /= most;
    return out;
  }
  /** The same as text, one letter a column, and back again. */
  const B64 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_', PICTURE = 160;
  const sketch = (d) => { const w = d.length / PICTURE; let t = ''; for (let j = 0; j < PICTURE; j++) { let p = 0; for (let i = Math.floor(j * w); i < Math.max(Math.floor(j * w) + 1, Math.floor((j + 1) * w)); i++) p = Math.max(p, d[i] || 0); t += B64[Math.round(clamp(p, 0, 1) * 63)]; } return t; };
  const unsketch = (t) => Array.from(t, (c) => Math.max(0, B64.indexOf(c)) / 63);
  MG.fx = {
    SR, KINDS, FAMILIES, KNOBS, PARTS, PART_IDS, readMix, writeMix, pack, ready, render, blend, look, sketch, unsketch, PICTURE, keep, recorded,
    /** for the recipes */
    kit: { as, like, partOf, SR, TAU, clamp, mix, db, N, smooth, mtof, make, pair, each, by, sum, hiss, pink, white, wander, filter, steep, tilt, peak, push, crush, tone, sub, saws, sine, ring, body, plate, puff, rush, bubble, play, stretch, hall, echo, thump, debris },
  };
  }
  window.MG.fxCode = [workshop];
  workshop(window.MG);
})();
