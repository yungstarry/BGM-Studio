/* Core helpers: seeded randomness + music theory.  */
(function () {
  'use strict';
  const MG = (window.MG = window.MG || {});

  // ---------- Seeded random numbers (same seed => same music) ----------
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    const next = function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.where = () => a; next.go = (x) => { a = x; };
    return next;
  }
  class RNG {
    constructor(seed, label) {
      this._r = mulberry32(hashStr(String(seed) + '|' + (label || '')));
    }
    float() { return this._r(); }
    range(a, b) { return a + (b - a) * this._r(); }
    int(a, b) { return a + Math.floor((b - a + 1) * this._r()); }
    chance(p) { return this._r() < p; }
    pick(a) { return a[Math.floor(this._r() * a.length)]; }
    gauss() {
      let u = 0;
      while (u === 0) u = this._r();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this._r());
    }
  }
  MG.RNG = RNG;
  MG.luck = { hashStr, mulberry32, RNG }; // for the background worker that makes sound effects
  /** A song that is changed in one place stays the same everywhere else: it is written twice. The first time notes how far every
      random stream was at each bar, the second time picks each bar up from there. */
  MG.Marks = class {
    constructor() { this.seen = new Map(); this.again = false; }
    at(r, key) { if (!this.again) this.seen.set(key, r._r.where()); else if (this.seen.has(key)) r._r.go(this.seen.get(key)); }
    /** One draw that belongs to a certain note. */
    luck(r, key) { return this.keep(key, r.float()); }
    /** A value that belongs to one place: as it was the first time. */
    keep(key, x) { if (!this.again) this.seen.set(key, x); return this.seen.has(key) ? this.seen.get(key) : x; }
    /** Something drawn once for the whole song, in the bar that needs it first: the same bar draws again, so what follows stays. */
    once(key, b, draw) { const had = this.seen.get(key); if (!had) { const x = draw(); this.seen.set(key, { b, x }); return x; } if (this.again && had.b === b) draw(); return had.x; }
  };

  // ---------- Music theory ----------
  const MODES = {
    ionian: [0, 2, 4, 5, 7, 9, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    aeolian: [0, 2, 3, 5, 7, 8, 10],
    harmonic: [0, 2, 3, 5, 7, 8, 11],
  };
  const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const mod12 = (n) => ((n % 12) + 12) % 12;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  const NUM = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };
  const chordCache = new Map();
  /** Parse roman-numeral chord symbols relative to the key tonic, e.g. "bVImaj7", "ii9", "Vsus4". */
  function parseChord(sym) {
    if (chordCache.has(sym)) return chordCache.get(sym);
    const m = /^([b#]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(sym);
    if (!m) throw new Error('Bad chord symbol: ' + sym);
    const root = mod12(NUM[m[2].toUpperCase()] + (m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0));
    const upper = m[2] === m[2].toUpperCase();
    const s = m[3];
    let tones = upper ? [0, 4, 7] : [0, 3, 7];
    if (s.includes('dim')) tones = [0, 3, 6];
    if (s.includes('sus2')) tones = [0, 2, 7];
    if (s.includes('sus4')) tones = [0, 5, 7];
    if (s.includes('m7b5')) tones = [0, 3, 6, 10];
    else if (s.includes('maj')) tones.push(11);
    else if (/(^|[^d])(7|9)/.test(s)) tones.push(10);
    if (s.includes('9')) tones.push(14);
    if (/(^|[^7b])6/.test(s)) tones.push(9);
    const c = { sym, root, tones };
    chordCache.set(sym, c);
    return c;
  }

  const unique = (a) => a.filter((x, i) => a.indexOf(x) === i);

  /** Scale for one chord: replace scale notes that clash a semitone with a chord tone. */
  function chordScale(scalePcs, cPcs, keyPc) {
    const out = scalePcs.slice();
    for (const c of cPcs) {
      if (out.includes(c)) continue;
      const protectedPcs = [keyPc, mod12(keyPc + 7)];
      const ok = (s) => !cPcs.includes(s) && !protectedPcs.includes(s);
      let idx = out.findIndex((s) => s === mod12(c + 1) && ok(s));
      if (idx < 0) idx = out.findIndex((s) => s === mod12(c - 1) && ok(s));
      if (idx >= 0) out[idx] = c;
      else out.push(c);
    }
    return out;
  }

  function voiceDist(a, b) {
    let sum = 0;
    for (const n of b) {
      let best = 99;
      for (const p of a) best = Math.min(best, Math.abs(n - p));
      sum += best;
    }
    return sum / b.length;
  }

  /** Pick the inversion/octave of a chord near `center` with smooth voice leading from `prev`. */
  function voiceChord(pcs, center, prev, maxNotes) {
    const tones = unique(pcs).slice(0, maxNotes || 5);
    let best = null;
    let bestScore = Infinity;
    for (let inv = 0; inv < tones.length; inv++) {
      const order = tones.slice(inv).concat(tones.slice(0, inv));
      for (let base = center - 10; base <= center + 3; base++) {
        if (mod12(base) !== order[0]) continue;
        const v = [base];
        for (let k = 1; k < order.length; k++) {
          let m = v[k - 1] + 1;
          while (mod12(m) !== order[k]) m++;
          v.push(m);
        }
        const mean = v.reduce((x, y) => x + y, 0) / v.length;
        let score = Math.abs(mean - center) * 0.6;
        if (v[v.length - 1] - v[0] > 14) score += 3;
        if (prev && prev.length) score += voiceDist(prev, v) * 0.7;
        if (score < bestScore) {
          bestScore = score;
          best = v;
        }
      }
    }
    return best;
  }

  /** Guitar-like open voicing: low root then chord tones stacked at least a minor third apart. */
  function guitarVoicing(pcs, rootPc, maxNotes) {
    let m = 40 + mod12(rootPc - 40);
    const notes = [m];
    while (notes.length < (maxNotes || 6)) {
      let n = m + 3;
      while (!pcs.includes(mod12(n))) n++;
      if (n > 76) break;
      notes.push(n);
      m = n;
    }
    return notes;
  }

  MG.T = { MODES, NOTE_NAMES, mod12, mtof, parseChord, chordScale, voiceChord, guitarVoicing, unique };
})();
