/* A tape is one song being recorded while it can already be played.
   The five instrument groups are recorded side by side, each in pieces, starting at the playhead: the first notes are
   ready after a second or two, and the rest of the song follows while you listen. */
(function () {
  'use strict';
  const MG = window.MG, { SR, JOIN, kernel: K } = MG.audio, STEMS = MG.STEMS;
  const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const FIRST = 4; // seconds in the first piece
  const FINE = 50; // slices per second in the picture of the waveform
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---- boxes that are turned off
  // A lane closes a moment before such a section starts and opens a moment before the next one, because notes may come a little
  // early. What was sounding before rings out: that is recorded separately, without the notes of the silent section.
  const LEAD = 0.03, EASE = 0.006; // seconds; the gate moves as fast as a click-free switch can
  /** Is a lane closed at this moment? holes: [[from, to]...] in seconds. */
  const shut = (holes, t) => holes.some(([a, b]) => t >= a - LEAD && t < b - LEAD);
  /** The notes of a lane up to a moment. Those still held then are let go; hits ring out by themselves. */
  function upTo(events, part, at) {
    const out = [];
    for (const e of events) {
      if (e.part !== part) continue;
      if (e.land || e.inst === 'revpiano') { if (e.t <= at + 0.02) out.push(e); continue; } // swells end on their moment
      if (e.t >= at - LEAD) continue;
      const long = (e.d || 0) + (e.over || 0), d = at - e.t;
      if (part === 'drums' || !e.d || long <= d) { out.push(e); continue; }
      const f = d / long, x = e.x && e.x.filter((p) => p[0] < f), n = x && x.length;
      if (x) { const p = x[n - 1] || e.x[0], q = e.x[n] || p; x.push([f, q[0] > p[0] ? p[1] + ((q[1] - p[1]) * (f - p[0])) / (q[0] - p[0]) : p[1]]); }
      out.push(Object.assign({}, e, { d, over: 0.02 }, x ? { x: x.map((p) => [p[0] / f, p[1]]) } : null));
    }
    return out;
  }

  /** Expected loudness of every tenth of a second, read from the score. How loud a note of each group comes out (dB) was measured
      on 44 finished recordings, for scores and for band music; the result is within about 1 dB of the real thing. */
  const HEARD = { 3: [-21.6, -23.4, -28.5, -24.5, -26.6], 4: [-23.1, -24.6, -27.9, -21.5, -29.1], '3h': [-21.5, -22.6, -28.6, -24.9, -27.4], '4h': [-21.9, -23.5, -26.6, -21.2, -27.6], '3r': [-21.2, -22.8, -27.6, -25.6, -27.4], '4r': [-19.7, -24.7, -27.0, -21.5, -27.7] }, TRUST = 80, BIAS = { 3: 0.1, 4: 0.1, '3h': -0.2, '4h': -0.5, '3r': -0.4, '4r': -0.1 };
  const bandOf = (song) => (song.heavy ? song.engine + (song.clear ? 'r' : 'h') : song.engine); // h: songs with weight, since version 7. r: with room between the booms, since version 8
  /** What one dB of each correction of a style (WEIGHTS in tone.js) does to the loudness of drums, bass, and the rest: read from the finished sound of all styles. */
  const TILT = { 3: [[0.1, 0.62, 0.22, 0.1], [0.25, 0.73, 0.15, 0.0], [0.01, 0.17, 0.59, 0.17]], 4: [[0.24, 0.66, 0.16, 0.04], [0.24, 0.63, 0.17, 0.01], [0.0, 0.11, 0.63, 0.16]] };
  /** HEARD as power, for this song. */
  const heard = (song) => { const own = song.heavy && song.tone && song.tone[2], lv = HEARD[bandOf(song)]; return lv.map((x, i) => Math.pow(10, (x + (own ? TILT[song.engine][Math.min(i, 2)].reduce((a, c, k) => a + c * own[k], i || song.engine === 3 ? 0 : own[5]) : 0)) / 10)); };
  function outline(song) {
    const n = Math.max(4, Math.floor(song.duration * 10)), p = new Float64Array(n).fill(1e-9), lv = heard(song);
    for (const e of song.events) {
      const drum = e.part === 'drums', w = lv[STEMS.indexOf(e.part)] * Math.pow(e.v, 2.6) * (e.lv ? e.lv * e.lv : 1) * (e.vol != null ? e.vol * e.vol : 1), a = Math.max(0, Math.floor(e.t * 10)), long = drum ? 2 : Math.max(1, Math.round(Math.min(e.d || 0.3, 8) * 10)), fade = drum ? 1.2 : Math.max(6, long);
      for (let i = 0; i < long && a + i < n; i++) p[a + i] += w * Math.exp(-i / fade);
    }
    return p;
  }
  const read = new WeakMap(), peak = (list, share) => Float64Array.from(list).sort()[Math.floor(list.length * share)] || 1;
  /** The waveform as the score suggests it: [loudest point, average] of every slice. Drums are short and spiky, held notes fill the space between. */
  function foresee(song) {
    let x = read.get(song);
    if (x) return x;
    const n = Math.ceil(song.duration * FINE), held = new Float64Array(n), hits = new Float64Array(n), lv = heard(song), of = STEMS.map(() => new Float32Array(n));
    for (const e of song.events) {
      if (e.land) continue;
      const drum = e.part === 'drums', to = drum ? hits : held, i0 = STEMS.indexOf(e.part), own = of[i0], w = lv[i0] * Math.pow(e.v, 2.6) * (e.lv ? e.lv * e.lv : 1) * (e.vol != null ? e.vol * e.vol : 1) * (drum ? 1.7 : 1), a = Math.max(0, Math.floor(e.t * FINE)), long = drum ? 16 : Math.max(4, Math.round(Math.min(e.d || 0.3, 8) * FINE)), fade = drum ? 4 : Math.max(22, long);
      for (let i = 0; i < long && a + i < n; i++) { const v = w * Math.exp(-i / fade); to[a + i] += v; own[a + i] += v; }
    }
    // the last chord rings on in the room: a hall loses 20 dB in about 2.6 seconds, a studio in 1.2
    let last = 0; for (const e of song.events) if (!e.land && e.part !== 'extras') last = Math.max(last, e.t);
    const ring = Math.pow(10, -2 / ((song.engine === 3 ? 2.6 : 1.2) * FINE));
    for (let i = Math.floor((last + 0.12) * FINE); i < n; i++) if (i > 0) held[i] = Math.max(held[i], (held[i - 1] + hits[i - 1]) * ring);
    const r = new MG.RNG(song.seed, 'picture'); // real sound is never this even
    x = [new Float32Array(n), new Float32Array(n), of];
    for (let i = 0; i < n; i++) { x[1][i] = Math.sqrt(held[i] + hits[i]) * r.range(0.8, 1.15); x[0][i] = (2.7 * Math.sqrt(held[i]) + 2.2 * Math.sqrt(hits[i])) * r.range(0.66, 1.05); }
    read.set(song, x);
    return x;
  }
  /** The waveform of a song in n columns: [loudest point, average, recorded or not], from 0 to 1. A tape tells how it really
      sounds where it is recorded; the rest is read from the score. mix: {levels, holes} takes away what the mixer turned down. */
  function picture(song, tape, n, mix) {
    const [T, B, of] = foresee(song), m = T.length, live = tape && tape.tips.length === m, plan = MG.audio.plan(song), out = [new Float32Array(n), new Float32Array(n), new Uint8Array(n)];
    const rough = live ? tape.rough : K.level(outline(song), 0.1, plan.level), up = (i) => (live && tape.curve ? tape.curve[Math.min(tape.curve.length - 1, Math.floor((i / FINE) * (SR / K.HOP)))] : rough[Math.min(rough.length - 1, Math.floor((i / FINE) * 10))]);
    let a = 1e-9, b = 1e-9;
    if (live) for (let i = 0; i < m; i++) if (tape.tips[i] >= 0) { a += tape.tips[i]; b += T[i]; }
    const same = live && b > 1e-6 ? a / b : 1; // brings the two into proportion
    for (let c = 0; c < n; c++) {
      const from = Math.floor((c / n) * m), to = Math.max(from + 1, Math.floor(((c + 1) / n) * m));
      let top = 0, sum = 0, known = 1;
      for (let i = from; i < to && i < m; i++) { const g = up(i), real = live && tape.tips[i] >= 0; if (!real) known = 0; top = Math.max(top, (real ? tape.tips[i] : T[i] * same) * g); sum += (real ? tape.body[i] : B[i] * same) * g; }
      out[0][c] = top; out[1][c] = sum / (to - from); out[2][c] = known;
    }
    const full = peak(out[0], 0.985);
    const less = mix && (mix.holes.some((h) => h.length) || mix.levels.some((g) => g !== 1)), room = Math.ceil(FINE / 8);
    for (let c = 0; c < n; c++) {
      out[0][c] = Math.min(1, out[0][c] / full); out[1][c] = Math.min(out[0][c], out[1][c] / full);
      if (!less) continue;
      const mid = Math.floor(((c + 0.5) / n) * m), a = Math.max(0, Math.min(mid - room, Math.floor((c / n) * m))), b = Math.min(m, mid + 2);
      let all = 0, left = 0;
      of.forEach((p, k) => { let s = 0; for (let i = a; i < b; i++) s += p[i]; const g = shut(mix.holes[k], mid / FINE) ? 0 : mix.levels[k]; all += s; left += s * g * g; });
      const f = all > 0 ? Math.sqrt(left / all) : mix.levels.some((g, k) => g && !shut(mix.holes[k], mid / FINE)) ? 1 : 0;
      out[0][c] = Math.min(1, out[0][c] * f); out[1][c] = Math.min(out[0][c], out[1][c] * f);
    }
    return out;
  }
  /** Two songs share a lane when nothing about it differs: then the recording can be reused as it is. */
  const laneKey = (song, part) => JSON.stringify([song.events.filter((e) => e.part === part), song.duration, song.beatSec, song.hall, part === 'drums' ? song.seed : 0, song.events.some((e) => e.part === part && (e.inst === 'tex' || e.inst === 'sigp')) ? song.sig : 0, song.pal && song.pal.felt, song.fine, song.mix, song.tone, song.sweep, song.wet, song.lofi, song.drive, song.style.concept, song.heavy, song.clear ? [song.tight, song.thin] : 0, part === 'drums' || !song.pump ? 0 : [song.pump, song.kickTimes], part === 'bass' && song.dip ? [song.dip, song.kickTimes] : 0]);

  /** Stretches [from, to] that touch become one. */
  const join = (list) => { const out = []; for (const [a, b] of list.sort((p, q) => p[0] - q[0])) { const l = out[out.length - 1]; if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, b]); } return out; };

  class Tape {
    constructor(song) {
      this.song = song;
      this.whole = song.whole || song; // a song with some of its instruments turned off knows the one it was made from
      this.louder = !!song.whole && song.events.some((e) => e.vol > 1); // an instrument raised by hand can go over the top
      this.base = null; // then it is played with the mastering of the whole song, so that nothing else gets louder
      this.duration = song.duration;
      this.length = Math.ceil(song.duration * SR);
      this.lanes = STEMS.map((part) => { const silent = !song.events.some((e) => e.part === part); return { part, silent, todo: silent ? [] : [[0, this.length]], pieces: [], busy: false }; });
      this.sum = [new Float32Array(this.length), new Float32Array(this.length)]; // everything recorded so far, for mastering
      this.at = 0;
      this.running = false;
      this.curve = null; // the mastering curve, once the whole song is recorded
      this.error = null;
      this.holds = 0; // files waiting for this recording
      this.speed = 0; // seconds of music recorded per second
      this.ears = new Set();
      this.shape = outline(song);
      this.less = song.whole ? K.loud(this.shape) - K.loud(outline(song.whole)) : 0; // how much softer it is meant to be, in dB
      this.power = new Float64Array(this.shape.length).fill(-1); // measured loudness, where it is known
      this.rough = this.sketch();
      this.tips = new Float32Array(Math.ceil(song.duration * FINE)).fill(-1); // the waveform, where it is known: the loudest point
      this.body = new Float32Array(this.tips.length); // and the average of every slice
      this.traced = 0; // how many slices are known
    }
    on(fn) { this.ears.add(fn); return () => this.ears.delete(fn); }
    emit(what) { [...this.ears].forEach((fn) => fn(what, this)); }
    get done() { return !!this.curve; }

    /** Take over the lanes that are the same in another version of this song, as far as they are recorded. */
    adopt(other) {
      if (!other || other === this || !other.lanes || other.duration !== this.duration) return this;
      if (this.song.whole && !this.base && other.whole === this.whole) this.base = other.song.whole ? other.base : other.curve;
      this.lanes.forEach((lane, i) => {
        const old = other.lanes[i];
        if (lane.silent || lane.busy || lane.pieces.length || !old.pieces.length || laneKey(this.song, lane.part) !== laneKey(other.song, lane.part)) return;
        lane.todo = join(old.todo.concat(old.busy ? [old.now] : []).map((x) => x.slice())); lane.pieces = old.pieces.slice(); lane.echoes = old.echoes = old.echoes || new Map();
        for (const p of old.pieces) { const b = this.sound(p); for (let c = 0; c < 2; c++) { const x = b.getChannelData(c), s = this.sum[c]; for (let i = 0; i < x.length; i++) s[p.a + i] += x[i]; } }
      });
      return this;
    }

    /** Record from this moment on first. */
    aim(t) {
      this.at = clamp(t || 0, 0, this.duration);
      if (this.done) return;
      if (!this.running) { this.running = true; this.since = 0; this.got = 0; }
      this.error = null;
      if (this.lanes.every((l) => !l.todo.length && !l.busy)) this.finish(); else this.lanes.forEach((l) => this.work(l));
    }
    /** Stop recording for now; what is there stays. Not while a file is waiting for it. */
    rest() { if (!this.done && !this.holds) { this.running = false; MG.audio.release(this.song); } }

    /** Takes the next piece of a lane: at the playhead if that isn't recorded yet, otherwise the first gap after it. */
    next(lane) {
      const at = Math.floor(this.at * SR);
      let i = lane.todo.findIndex(([, b]) => b > at + SR / 5);
      if (i < 0) i = 0;
      const [a, b] = lane.todo[i], from = at > a + SR / 3 && at < b ? at - Math.floor(SR / 20) : a, ahead = (from - at) / SR;
      let to = Math.min(b, from + Math.floor(SR * (ahead < 1 && from >= at - SR ? FIRST : clamp(ahead * 1.3, 6, 24))));
      if (b - to < 2 * SR) to = b;
      lane.todo.splice(i, 1, ...[[a, from], [to, b]].filter(([x, y]) => y > x));
      return [from, to];
    }
    async work(lane) {
      if (lane.busy || !this.running || !lane.todo.length) return;
      const [a, b] = this.next(lane), alive = () => this.running;
      lane.busy = true; lane.now = [a, b]; lane.began = 0; lane.size = (b - a) / SR + Math.min(a / SR, 3.5); // later pieces are recorded with a run-in
      let x = null, broke = false;
      try {
        await MG.audio.prepare(this.song, a / SR, b / SR);
        lane.began = performance.now(); // fetching the instruments doesn't count as slow recording
        this.since = this.since || lane.began;
        if (alive()) x = await MG.audio.recordPiece(this.song, lane.part, a, b, alive);
      } catch (err) { broke = !this.error; this.running = false; if (broke) { this.error = err; console.warn(err); } }
      lane.busy = false;
      if (x) { lane.rate = lane.size / Math.max(0.001, (performance.now() - lane.began) / 1000); this.keep(lane, a, b, x); }
      else { // interrupted: put the piece back
        lane.todo = join(lane.todo.concat([[a, b]]));
      }
      if (broke) this.emit('error'); else if (!this.error) this.emit('piece'); // five lanes can fail at once: one message
      if (!this.running) return;
      if (this.lanes.every((l) => !l.todo.length && !l.busy)) this.finish(); else this.work(lane);
    }
    keep(lane, a, b, x) {
      const n = x[0].length, tail = n - (b - a), buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR });
      for (let c = 0; c < 2; c++) {
        const d = x[c], s = this.sum[c];
        if (a > 0) for (let i = 0; i < JOIN && i < n; i++) d[i] *= i / JOIN; // neighbouring pieces fade into each other
        for (let i = 0; i < tail; i++) d[b - a + i] *= 1 - i / JOIN;
        for (let i = 0; i < n; i++) s[a + i] += d[i];
        buf.copyToChannel(d, c);
      }
      lane.pieces.push(TOUCH ? Object.assign({ a, b }, pack(buf)) : { a, b, buf });
      lane.pieces.sort((p, q) => p.a - q.a);
      this.got += (b - a) / SR / Math.max(1, this.lanes.filter((l) => !l.silent).length);
      this.speed = this.got / ((performance.now() - this.since) / 1000);
      this.listen();
    }
    /** How a lane rings out when it has to stop at a moment: a piece like the others, or null while it is still being recorded. */
    echo(i, at) { return this.rung(i, at).piece; }
    rung(i, at) {
      const lane = this.lanes[i], all = (lane.echoes = lane.echoes || new Map()), key = Math.round(at * 1000);
      if (!all.has(key)) {
        const e = { piece: null, job: null };
        all.set(key, e);
        if (!lane.silent && at > LEAD) e.job = this.line = (this.line || Promise.resolve()).then(() => this.ring(lane, at)).then((p) => { e.piece = p; this.emit('echo'); }).catch((err) => { console.warn(err); all.delete(key); });
      }
      return all.get(key);
    }
    async ring(lane, at) {
      const a = Math.floor((at - LEAD) * SR), b = Math.min(this.length, a + Math.ceil(MG.audio.echo(this.song) * SR)), notes = upTo(this.song.events, lane.part, at);
      const song = Object.assign({}, this.song, { events: notes, zones: null, made: this.song.made || this.made || null });
      let x = null;
      try {
        await MG.audio.prepare(song, a / SR, b / SR);
        if (!this.song.made) { this.made = song.made; clearTimeout(this.tidy); this.tidy = setTimeout(() => { this.made = null; }, 8000); } // the next echo needs the same sounds
        x = await MG.audio.recordPiece(song, lane.part, a, b);
      } finally { MG.audio.release(song); }
      const n = x[0].length, soft = Math.min(n, Math.floor(SR * 0.3)), buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR });
      for (let c = 0; c < 2; c++) {
        const d = x[c];
        for (let k = 0; k < SR * EASE * 10 && k < n; k++) d[k] *= 1 - Math.exp(-k / (SR * EASE)); // comes in exactly as the lane goes out
        for (let k = 0; k < soft; k++) d[n - 1 - k] *= k / soft;
        buf.copyToChannel(d, c);
      }
      return TOUCH ? Object.assign({ a, b: a + n }, pack(buf)) : { a, b: a + n, buf };
    }
    /** The playable sound of a piece (phones keep all of them packed, computers those of songs that aren't playing). */
    sound(p) {
      if (p.buf) return p.buf;
      const b = new AudioBuffer({ numberOfChannels: 2, length: p.pcm[0].length, sampleRate: SR });
      for (let c = 0; c < 2; c++) { const s = p.pcm[c], d = b.getChannelData(c); if (p.low) { const l = p.low[c]; for (let i = 0; i < d.length; i++) d[i] = ((s[i] << 8) | l[i]) * p.k; } else for (let i = 0; i < d.length; i++) d[i] = s[i] * p.k; }
      return b;
    }

    /** Stretches of a lane that are recorded, in samples. */
    spans(lane) {
      if (lane.silent) return [[0, this.length]];
      const out = [];
      for (const p of lane.pieces) { const l = out[out.length - 1]; if (l && p.a <= l[1]) l[1] = Math.max(l[1], p.b); else out.push([p.a, p.b]); }
      return out;
    }
    /** How far the recording runs without a gap from this moment on, in seconds. */
    ready(t) {
      const s = Math.min(this.length - 1, Math.floor(t * SR) + 1);
      let r = this.length;
      for (const lane of this.lanes) { const x = this.spans(lane).find(([a, b]) => a <= s && b > s); if (!x) return t; r = Math.min(r, x[1]); }
      return Math.max(t, r / SR);
    }

    /** Seconds until every lane should have its next piece, going by how long its last one took. */
    due(t) {
      let w = 0;
      for (const l of this.lanes) {
        if (!l.busy || !l.rate || this.spans(l).some(([a, b]) => a <= t * SR + 1 && b >= this.length)) continue;
        w = Math.max(w, l.size / l.rate - (l.began ? (performance.now() - l.began) / 1000 : 0));
      }
      return w;
    }

    // ---------------------------------------------------------------- loudness while the recording is still running
    /** Measures the seconds that are now complete in every lane. */
    listen() {
      const all = this.lanes.map((l) => this.spans(l)), full = (s) => all.every((x) => x.some(([a, b]) => a <= s * SR && b >= (s + 1) * SR)), n = Math.floor(this.power.length / 10);
      for (let s = 0; s < n; s++) {
        if (this.power[s * 10] >= 0 || !full(s)) continue;
        let e = s + 1;
        while (e < n && this.power[e * 10] < 0 && full(e)) e++;
        const pw = K.weigh(this.sum[0].subarray(s * SR, e * SR), this.sum[1].subarray(s * SR, e * SR), SR);
        for (let i = 0; i < pw.length; i++) this.power[s * 10 + i] = pw[i];
        this.trace(s * FINE, e * FINE);
        s = e;
      }
      this.rough = this.sketch();
    }
    /** Reads the waveform between two slices. */
    trace(from, to) {
      const [L, R] = this.sum, k = SR / FINE;
      for (let i = from; i < to && i < this.tips.length; i++) {
        const a = Math.floor(i * k), b = Math.min(this.length, Math.floor((i + 1) * k));
        let top = 0, e = 0;
        for (let j = a; j < b; j++) { const l = Math.abs(L[j]), r = Math.abs(R[j]), v = l > r ? l : r; if (v > top) top = v; e += l * l + r * r; }
        this.tips[i] = top; this.body[i] = Math.sqrt(e / (2 * Math.max(1, b - a))); this.traced++;
      }
    }
    /** Best guess of the mastering curve so far, ten values a second: measured where recorded, read from the score elsewhere. */
    sketch() {
      const n = this.shape.length, p = MG.audio.plan(this.song), est = new Float64Array(n), prior = (TRUST * this.shape.reduce((x, y) => x + y, 0)) / n;
      let a = prior, b = prior;
      for (let i = 0; i < n; i++) if (this.power[i] >= 0) { a += this.power[i]; b += this.shape[i]; }
      for (let i = 0; i < n; i++) est[i] = this.power[i] >= 0 ? this.power[i] : (this.shape[i] * a) / b;
      const g = K.level(est, 0.1, p.level), up = K.db(clamp(p.target + this.less + BIAS[bandOf(this.song)] - K.loud(est.map((x, i) => x * g[i] * g[i])), -30, 24)), out = new Float32Array(n + 2);
      for (let i = 0; i < out.length; i++) { const left = this.duration - i / 10; out[i] = g[Math.min(n - 1, i)] * up * (left < p.fade ? Math.pow(Math.sin((clamp(left / p.fade, 0, 1) * Math.PI) / 2), 1.5) : 1); }
      return out;
    }
    /** Mastering gain between two moments, as a curve to play. */
    gains(from, to) {
      const fine = this.curve || this.base, [c, rate] = fine ? [fine, SR / K.HOP] : [this.rough, 10], n = Math.max(2, Math.ceil((to - from) * rate) + 1), out = new Float32Array(n);
      for (let i = 0; i < n; i++) { const p = Math.min(c.length - 1.001, (from + ((to - from) * i) / (n - 1)) * rate), k = Math.floor(p); out[i] = c[k] + (c[k + 1] - c[k]) * (p - k); }
      return out;
    }

    async finish() {
      if (this.done || this.ending) return;
      this.ending = true;
      const [L, R] = this.sum;
      this.curve = !this.base ? await MG.audio.curve(L, R, this.song, this.less) : this.louder ? await MG.audio.tame(L, R, this.base) : this.base;
      for (let i = 0; i < this.tips.length; i++) if (this.tips[i] < 0) this.trace(i, i + 1);
      this.sum = null; this.running = false; this.ending = false;
      this.song.made = this.song.zones = null; // no longer needed: frees their memory
      MG.audio.release(this.song);
      this.emit('done');
      if (this.duration > LONG) setTimeout(() => slim(this), 1500);
    }
    /** Resolves when the whole song is recorded. */
    complete(onProgress) {
      if (this.done) return Promise.resolve(this);
      this.holds++;
      return new Promise((res, rej) => {
        const off = this.on((what) => {
          if (what === 'error') { off(); rej(this.error); return; }
          if (onProgress) onProgress(this.progress);
          if (what === 'done') { off(); res(this); }
        });
        this.aim(this.at);
      }).finally(() => { this.holds--; });
    }
    get progress() { const l = this.lanes.filter((x) => !x.silent); return this.done ? 1 : l.reduce((a, x) => a + x.pieces.reduce((s, p) => s + p.b - p.a, 0), 0) / (this.length * Math.max(1, l.length)); }

    /** One lane, or the whole mix, as finished audio (what goes into a WAV file). levels: gain of each lane; holes: where its boxes are turned off. */
    async print(levels, only, holes) {
      await this.complete();
      const L = new Float32Array(this.length), R = new Float32Array(this.length), end = this.length, gain = (i) => (only != null ? +(only === i) : levels ? levels[i] : 1), off = (i) => (holes && !this.lanes[i].silent && gain(i) ? holes[i] : []);
      const echoes = await Promise.all(this.lanes.map((l, i) => Promise.all(off(i).map(async ([a]) => { const e = this.rung(i, a); await e.job; return e.piece; }))));
      this.lanes.forEach((lane, i) => {
        const g = gain(i); if (!g) return;
        const add = (p, more) => { const b = this.sound(p); for (const [c, d] of [[0, L], [1, R]]) more(b.getChannelData(c), d, p.a); };
        for (const p of lane.pieces) add(p, (x, d, at) => { for (let k = 0; k < x.length; k++) d[at + k] += x[k] * g; });
        off(i).forEach(([a, b], h) => { // take out what the gate holds back, then put in what rings on
          const from = Math.floor((a - LEAD) * SR), to = Math.floor((b - LEAD) * SR), rate = SR * EASE, kept = (k) => (k < to ? 1 - Math.exp(-(k - from) / rate) : Math.exp(-(k - to) / rate));
          for (const p of lane.pieces) add(p, (x, d, at) => { for (let k = Math.max(at, from, 0), z = Math.min(at + x.length, to + rate * 12, end); k < z; k++) d[k] -= x[k - at] * g * (from < 0 && k < to ? 1 : kept(k)); });
          if (echoes[i][h]) add(echoes[i][h], (x, d, at) => { for (let k = at, z = Math.min(at + x.length, to + rate * 12, end); k < z; k++) d[k] += x[k - at] * g * (k < to ? 1 : kept(k)); });
        });
      });
      const x = await MG.audio.finish(L, R, this.song, this.curve, { stem: only != null, louder: this.louder, changed: only == null && (!!this.song.whole || this.lanes.some((l, i) => !l.silent && ((levels && levels[i] !== 1) || off(i).length))) });
      return { length: this.length, sampleRate: SR, numberOfChannels: 2, duration: this.length / SR, getChannelData: (c) => (c ? x.R : x.L) };
    }
  }
  /** 16-bit storage, scaled to the loudest sample of the piece. fine: 24 bits, which loses nothing a studio file could hold. */
  function pack(buf, fine) {
    let pk = 1e-6;
    const ch = [0, 1].map((c) => buf.getChannelData(c));
    for (const d of ch) for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pk) pk = v; }
    if (fine) {
      const n = buf.length, pcm = [new Int16Array(n), new Int16Array(n)], low = [new Uint8Array(n), new Uint8Array(n)], g = 8388607 / pk;
      ch.forEach((d, c) => { const h = pcm[c], l = low[c]; for (let i = 0; i < n; i++) { const v = Math.round(d[i] * g); h[i] = v >> 8; l[i] = v & 255; } });
      return { k: pk / 8388607, pcm, low };
    }
    return { k: pk / 32767, pcm: ch.map((d) => { const o = new Int16Array(d.length), g = 32767 / pk; for (let i = 0; i < d.length; i++) o[i] = Math.round(d[i] * g); return o; }) };
  }

  /** Packs the finished pieces of a song nobody is listening to right now. It plays and saves the same as before. */
  async function slim(tape, wait = 3000) { // (not in the seconds when another song is about to start)
    if (tape.slimming) return; tape.slimming = true;
    await new Promise((r) => setTimeout(r, wait));
    for (const [i, lane] of tape.lanes.entries()) for (const p of [...lane.pieces, ...[...(lane.echoes || new Map()).values()].map((e) => e.piece).filter(Boolean)]) if (p.buf && (tape === current || !current || !current.lanes[i].pieces.includes(p))) { // (versions of a song share the lanes that are the same)
      Object.assign(p, pack(p.buf, !TOUCH)); p.buf = null; await new Promise((r) => setTimeout(r, 15)); }
    tape.slimming = false;
  }

  // Recently recorded tracks stay in memory, so going back to one, or switching between versions, is instant.
  const shelf = new Map(), ROOM = TOUCH ? 100 : 200, LONG = 150; // seconds; a song longer than LONG is packed even while it plays
  let current = null; // the one being listened to
  let spare = null; // {id, tape}: the start of a track that someone may be about to play
  MG.tape = {
    get(id, song) {
      let t = shelf.get(id);
      if (!t && spare && spare.id === id) { t = spare.tape; spare = null; }
      if (!t) { // the same song with other instruments on may be there already: most of it can be used again
        t = new Tape(song());
        const own = (k) => k.split('~')[0] === id.split('~')[0], kin = [...shelf].filter(([k]) => own(k)).map((x) => x[1]).reverse();
        for (const x of kin.filter((x) => x === current).concat(kin.filter((x) => x !== current))) t.adopt(x);
      }
      t.id = id;
      shelf.delete(id); shelf.set(id, t);
      let total = 0;
      for (const [k, x] of [...shelf].reverse()) { total += x.duration; if (k === id) continue; if (total > ROOM && !x.holds && x !== current) { x.rest(); shelf.delete(k); } else if (x !== current) slim(x); }
      return t;
    },
    done: (id) => shelf.has(id) && shelf.get(id).done,
    has: (id) => shelf.has(id) || (!!spare && spare.id === id),
    /** Record the first seconds of a track in the background. One at a time, and it doesn't push others off the shelf. */
    lead(id, song) {
      if (this.has(id)) return;
      if (spare) spare.tape.rest();
      const tape = new Tape(song()), mine = (spare = { id, tape });
      const off = tape.on(() => { if (spare !== mine) off(); else if (tape.ready(0) > 3.9 || tape.done || tape.error) { off(); tape.rest(); } });
      tape.aim(0);
    },
    /** Only the track being listened to keeps recording. */
    only(tape) { current = tape; for (const t of shelf.values()) if (t !== tape) { t.rest(); slim(t); } if (spare) spare.tape.rest(); },
    /** Nobody has listened for a while: keeps songs packed, and few of the notes they were made of. deep: only the song that is open stays. */
    rest(deep) {
      const all = [];
      for (const [k, t] of [...shelf]) if (deep && t !== current && !t.holds) { t.rest(); shelf.delete(k); } else if (!t.running) all.push(slim(t, 0));
      if (deep && spare) { spare.tape.rest(); spare = null; }
      Promise.all(all).then(() => MG.audio.rest(deep));
    },
    make: (song) => new Tape(song),
    picture, shut, LEAD, EASE,
  };
})();
