/* Renderer: plays the composed events through synths + effects in an OfflineAudioContext,
   then masters the result (loudness, limiter, fades) and encodes WAV. */
(function () {
  'use strict';
  const MG = window.MG;
  const { RNG } = MG;
  const mtof = MG.T.mtof;
  const SR = 44100;

  // [gain, pan, reverb send, delay send]
  const MIX = {
    kick: [0.95, 0, 0.02, 0], snare: [0.5, 0.02, 0.18, 0], clap: [0.45, -0.02, 0.2, 0], snap: [0.42, 0.05, 0.2, 0],
    hat: [0.2, 0.28, 0.05, 0], ohat: [0.14, 0.28, 0.1, 0], shaker: [0.18, -0.32, 0.08, 0], tamb: [0.13, 0.4, 0.1, 0],
    rim: [0.26, -0.2, 0.15, 0], block: [0.26, 0.35, 0.15, 0.1], taiko: [0.72, 0, 0.3, 0], tomHi: [0.45, -0.3, 0.3, 0],
    tomLo: [0.5, 0.3, 0.3, 0], crash: [0.2, -0.2, 0.15, 0], impact: [0.6, 0, 0.35, 0], revcrash: [0.22, 0.1, 0.25, 0],
    vinyl: [0.2, 0, 0, 0],
    piano: [0.94, 0.05, 0.25, 0.04], ep: [0.41, -0.05, 0.2, 0.04], guitar: [0.64, -0.22, 0.15, 0], mguitar: [1.28, 0.3, 0.12, 0.12],
    harp: [0.71, 0.25, 0.35, 0.05], pickbass: [1.21, 0, 0.02, 0], marimba: [0.53, 0.2, 0.2, 0.1], bell: [0.42, 0.15, 0.3, 0.18],
    pad: [0.3, 0, 0.4, 0], strings: [0.34, 0, 0.4, 0], darkpad: [0.31, 0, 0.45, 0], stacc: [1.04, -0.1, 0.25, 0],
    horn: [0.73, 0, 0.38, 0.04], lead: [0.58, 0, 0.2, 0.22], whistle: [0.67, 0.05, 0.25, 0.18], flute: [0.73, 0.05, 0.3, 0.12],
    pluck: [1.46, 0.1, 0.22, 0.22], strlead: [0.36, 0, 0.38, 0.05],
    synthbass: [0.41, 0, 0, 0], sub: [0.4, 0, 0, 0], b808: [0.52, 0, 0, 0], pulse: [0.45, 0, 0.05, 0],
  };
  // Chord-role levels differ from melody-role levels for the same instrument (measured).
  const CHORD_GAIN = { piano: 0.6, ep: 0.24, pluck: 1.9 };
  const PART_GAIN = { drums: 1, bass: 1, chords: 0.9, melody: 1.15, extras: 0.75 };
  const DUCKABLE = new Set(['pad', 'strings', 'synthbass', 'pickbass', 'sub', 'pluck', 'guitar', 'mguitar', 'piano', 'ep', 'marimba']);
  const RELEASE = { piano: 0.25, ep: 0.2, guitar: 0.12, mguitar: 0.05, harp: 0.4, pickbass: 0.06, marimba: 0.1, bell: 0.4 };

  function softCurve(drive) {
    const n = 2048, c = new Float32Array(n), td = Math.tanh(drive);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * drive) / td; }
    return c;
  }
  const CURVE_808 = softCurve(2.2);
  const CURVE_TAPE = softCurve(1.4);

  function makeIR(ctx, decay, rng) {
    const sr = ctx.sampleRate, len = Math.floor(sr * (decay * 0.65 + 0.1)); // ~-45 dB at the end
    const b = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp((-6.9 * t) / decay) * Math.min(1, t / 0.004);
        const a = 0.85 * Math.exp((-t * 2.5) / decay) + 0.07;
        lp += a * (rng.float() * 2 - 1 - lp);
        d[i] = (lp * env) / Math.sqrt(a);
      }
      const fl = Math.floor(len * 0.15);
      for (let i = 0; i < fl; i++) d[len - 1 - i] *= i / fl;
      for (let k = 0; k < 10; k++) {
        const idx = Math.floor(sr * (0.004 + rng.float() * 0.07));
        d[idx] += (rng.float() * 2 - 1) * 0.5;
      }
    }
    return b;
  }

  async function render(song, onProgress, opts) {
    const st = song.style;
    const len = Math.ceil(song.duration * SR);
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) throw new Error('This browser does not support offline audio rendering.');
    const ctx = new OAC(2, len, SR);
    const bank = new MG.SampleBank(ctx, song.seed, song.inst.drums);
    const rr = new RNG(song.seed, 'render');

    // ---------------- master bus
    const master = ctx.createGain();
    master.gain.value = 0.55;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 28; hp.Q.value = 0.7;
    master.connect(hp);
    let node = hp;
    if (st.lofi) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 7200; lp.Q.value = 0.5;
      const sh = ctx.createWaveShaper();
      sh.curve = CURVE_TAPE; sh.oversample = '2x';
      node.connect(lp); lp.connect(sh); node = sh;
    }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 10; comp.ratio.value = 2.5;
    comp.attack.value = 0.02; comp.release.value = 0.25;
    node.connect(comp);
    comp.connect(ctx.destination);

    // ---------------- reverb
    const revIn = ctx.createGain();
    revIn.channelCount = 1; revIn.channelCountMode = 'explicit'; // mono in -> 2 convolutions instead of 4
    const pre = ctx.createDelay(0.2);
    pre.delayTime.value = 0.022;
    const revHp = ctx.createBiquadFilter();
    revHp.type = 'highpass'; revHp.frequency.value = 200;
    const conv = ctx.createConvolver();
    conv.buffer = makeIR(ctx, st.rev.decay, rr);
    const revOut = ctx.createGain();
    revOut.gain.value = 0.55 * st.rev.wet;
    revIn.connect(pre); pre.connect(revHp); revHp.connect(conv); conv.connect(revOut); revOut.connect(master);

    // ---------------- ping-pong delay (dotted eighth)
    const dIn = ctx.createGain();
    dIn.channelCount = 1; dIn.channelCountMode = 'explicit';
    const dL = ctx.createDelay(3), dR = ctx.createDelay(3);
    dL.delayTime.value = dR.delayTime.value = song.beatSec * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.33;
    const dLp = ctx.createBiquadFilter(); dLp.type = 'lowpass'; dLp.frequency.value = 3200;
    const merger = ctx.createChannelMerger(2);
    const dOut = ctx.createGain(); dOut.gain.value = 0.6;
    dIn.connect(dLp); dLp.connect(dL); dL.connect(dR); dR.connect(fb); fb.connect(dLp);
    dL.connect(merger, 0, 0); dR.connect(merger, 0, 1);
    merger.connect(dOut); dOut.connect(master); dOut.connect(revIn);

    // ---------------- lo-fi tape wobble
    let wob = null;
    if (st.lofi) {
      const o1 = ctx.createOscillator(); o1.frequency.value = 0.5;
      const g1 = ctx.createGain(); g1.gain.value = 9;
      const o2 = ctx.createOscillator(); o2.frequency.value = 4.7;
      const g2 = ctx.createGain(); g2.gain.value = 2.5;
      o1.connect(g1); o2.connect(g2); o1.start(0); o2.start(0);
      wob = [g1, g2];
    }
    const wobble = (param) => { if (wob && param) wob.forEach((w) => w.connect(param)); };

    // ---------------- channels
    const chans = new Map();
    const duckParams = [];
    function chan(part, inst) {
      const key = part + ':' + inst;
      if (chans.has(key)) return chans.get(key);
      const m = MIX[inst] || [0.4, 0, 0.2, 0];
      const input = ctx.createGain();
      input.gain.value = (part === 'chords' && CHORD_GAIN[inst] ? CHORD_GAIN[inst] : m[0]) * (PART_GAIN[part] || 1);
      const duck = ctx.createGain();
      input.connect(duck);
      let out = duck;
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = part === 'extras' && !MG.DRUMS.has(inst) ? -m[1] : m[1];
        duck.connect(p);
        out = p;
      }
      out.connect(master);
      if (m[2] > 0) { const s = ctx.createGain(); s.gain.value = m[2]; out.connect(s); s.connect(revIn); }
      if (m[3] > 0) { const s = ctx.createGain(); s.gain.value = m[3]; out.connect(s); s.connect(dIn); }
      if (st.duck && DUCKABLE.has(inst) && part !== 'drums') duckParams.push(duck.gain);
      chans.set(key, input);
      return input;
    }
    const panner = (v) => {
      if (!ctx.createStereoPanner) return ctx.createGain();
      const p = ctx.createStereoPanner(); p.pan.value = v; return p;
    };

    // ---------------- helpers
    function playBuf(buf, t, v, dest, o = {}) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const rate = o.rate || 1;
      if (rate !== 1) src.playbackRate.value = rate;
      if (o.tonal && src.detune) wobble(src.detune);
      if (o.loop) src.loop = true;
      const g = ctx.createGain();
      g.gain.value = v;
      let offset = 0;
      if (t < 0) { offset = -t; t = 0; }
      src.connect(g); g.connect(dest);
      const natural = (buf.duration - offset) / rate;
      if (o.dur != null && (o.loop || o.dur < natural)) {
        const rel = o.rel || 0.1;
        const te = t + o.dur;
        g.gain.setValueAtTime(v, te);
        g.gain.setTargetAtTime(0, te, rel / 3);
        src.start(t, offset);
        src.stop(o.loop ? te + rel * 3 : Math.min(t + natural, te + rel * 3));
      } else src.start(t, offset);
    }

    function env(param, t, atk, peak, end, rel) {
      param.setValueAtTime(0, t);
      param.linearRampToValueAtTime(peak, t + atk);
      param.setValueAtTime(peak, Math.max(t + atk, end));
      param.setTargetAtTime(0, Math.max(t + atk, end), rel / 3);
    }
    function vibrato(oscs, t, rate, cents, delay) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = rate;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(cents, t + delay);
      lfo.connect(g);
      oscs.forEach((o) => g.connect(o.detune));
      lfo.start(t);
      return lfo;
    }
    const osc = (type, f, t) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); wobble(o.detune); return o; };
    const arr = (m) => (Array.isArray(m) ? m : [m]);

    // ---------------- synth voices
    const V = {
      pad(ev, out, o = {}) {
        const notes = arr(ev.m), t = ev.t, end = t + ev.d;
        const atk = Math.min(o.atk || 0.5, ev.d * 0.4), rel = o.rel || 1.2;
        const bright = ev.bright == null ? 0.6 : ev.bright;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.Q.value = o.q || 0.5;
        const cut = (o.cut || 700) + bright * (o.cutRange || 2000);
        f.frequency.setValueAtTime(cut * 0.5, t);
        f.frequency.linearRampToValueAtTime(cut, t + atk + 0.3);
        const g = ctx.createGain();
        const voices = o.detunes || [-7, 7];
        env(g.gain, t, atk, (ev.v * 0.9) / Math.sqrt(notes.length * voices.length), end, rel);
        f.connect(g); g.connect(out);
        const oscs = [];
        // one panner per voice position (not per oscillator) keeps CPU low
        const pans = voices.map((_, i) => {
          const pos = voices.length > 1 ? (i / (voices.length - 1) - 0.5) * 1.1 : 0;
          if (Math.abs(pos) < 0.01) return f;
          const p = panner(pos); p.connect(f); return p;
        });
        notes.forEach((m) => voices.forEach((det, i) => {
          const s = osc(o.wave || 'sawtooth', mtof(m), t);
          s.detune.value = det;
          s.connect(pans[i]);
          s.start(t); s.stop(end + rel * 1.6);
          oscs.push(s);
        }));
        if (o.vib) vibrato(oscs, t, 5.2, o.vib, 0.4).stop(end + rel * 1.6);
      },
      strings(ev, out) { V.pad(ev, out, { atk: 0.45, rel: 0.9, cut: 1400, cutRange: 3000, detunes: [-11, 0, 10], vib: 7 }); },
      darkpad(ev, out) { V.pad(ev, out, { atk: 1.4, rel: 1.8, cut: 380, cutRange: 700, q: 1.2, detunes: [-9, 9] }); },
      strlead(ev, out) { V.pad(ev, out, { atk: Math.min(0.15, ev.d * 0.3), rel: 0.5, cut: 2200, cutRange: 2500, detunes: [-8, 0, 8], vib: 12 }); },
      stacc(ev, out) {
        const t = ev.t, f0 = mtof(ev.m);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400 + ev.v * 2200; f.Q.value = 0.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(ev.v * 0.35, t + 0.008);
        g.gain.setTargetAtTime(0, t + 0.01, Math.max(0.03, ev.d * 0.35));
        f.connect(g); g.connect(out);
        [-8, 8].forEach((det) => { const s = osc('sawtooth', f0, t); s.detune.value = det; s.connect(f); s.start(t); s.stop(t + ev.d * 1.6 + 0.08); });
      },
      horn(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.1;
        const top = 900 + 1800 * ev.v;
        f.frequency.setValueAtTime(280, t);
        f.frequency.linearRampToValueAtTime(top, t + 0.11);
        f.frequency.setTargetAtTime(top * 0.75, t + 0.12, 0.3);
        const g = ctx.createGain();
        env(g.gain, t, 0.06, ev.v * 0.3, end, 0.3);
        f.connect(g); g.connect(out);
        const oscs = [-5, 5].map((det) => { const s = osc('sawtooth', f0, t); s.detune.value = det; s.connect(f); s.start(t); s.stop(end + 0.8); return s; });
        if (ev.d > 0.35) vibrato(oscs, t, 5, 9, 0.45).stop(end + 0.8);
      },
      lead(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
        f.frequency.setValueAtTime(1500 + 3500 * ev.v, t);
        f.frequency.setTargetAtTime(1300 + 900 * ev.v, t + 0.01, 0.15);
        const g = ctx.createGain();
        env(g.gain, t, 0.006, ev.v * 0.25, end, 0.12);
        f.connect(g); g.connect(out);
        const a = osc('square', f0, t), b = osc('sawtooth', f0, t);
        a.detune.value = -6; b.detune.value = 6;
        [a, b].forEach((s) => { s.connect(f); s.start(t); s.stop(end + 0.5); });
        if (ev.d > 0.3) vibrato([a, b], t, 5.5, 10, 0.35).stop(end + 0.5);
      },
      whistle(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const s = osc('sine', ev.glideFrom ? mtof(ev.glideFrom) : f0 * 0.97, t);
        s.frequency.exponentialRampToValueAtTime(f0, t + (ev.glideFrom ? 0.07 : 0.05));
        const tri = osc('triangle', f0 * 2, t);
        const tg = ctx.createGain(); tg.gain.value = 0.04;
        const g = ctx.createGain();
        env(g.gain, t, 0.035, ev.v * 0.32, end, 0.09);
        s.connect(g); tri.connect(tg); tg.connect(g); g.connect(out);
        s.start(t); s.stop(end + 0.4); tri.start(t); tri.stop(end + 0.4);
        if (ev.d > 0.25) vibrato([s, tri], t, 5.6, 18, 0.3).stop(end + 0.4);
      },
      flute(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const wave = ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.22, 0.07, 0.03]));
        const s = ctx.createOscillator(); s.setPeriodicWave(wave); s.frequency.value = f0; wobble(s.detune);
        const g = ctx.createGain();
        env(g.gain, t, 0.07, ev.v * 0.3, end, 0.12);
        s.connect(g); g.connect(out);
        const nz = ctx.createBufferSource(); nz.buffer = bank.noise(); nz.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f0 * 2; bp.Q.value = 1.5;
        const ng = ctx.createGain();
        env(ng.gain, t, 0.05, ev.v * 0.05, end, 0.1);
        nz.connect(bp); bp.connect(ng); ng.connect(out);
        s.start(t); s.stop(end + 0.5);
        nz.start(t, rr.float()); nz.stop(end + 0.5);
        if (ev.d > 0.3) vibrato([s], t, 5, 12, 0.35).stop(end + 0.5);
      },
      pluck(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5;
        f.frequency.setValueAtTime(2500 + 4000 * ev.v, t);
        f.frequency.setTargetAtTime(380, t + 0.002, 0.09);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(ev.v * 0.32, t + 0.003);
        g.gain.setTargetAtTime(0, t + 0.004, 0.2);
        g.gain.setTargetAtTime(0, Math.max(t + 0.005, end), 0.03);
        f.connect(g); g.connect(out);
        const a = osc('sawtooth', f0, t), b = osc('square', f0, t);
        b.detune.value = 7;
        const bg = ctx.createGain(); bg.gain.value = 0.5;
        a.connect(f); b.connect(bg); bg.connect(f);
        [a, b].forEach((s) => { s.start(t); s.stop(end + 0.6); });
      },
      synthbass(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3;
        f.frequency.setValueAtTime(220 + 900 * ev.v, t);
        f.frequency.setTargetAtTime(240 + 250 * ev.v, t + 0.005, 0.12);
        const g = ctx.createGain();
        env(g.gain, t, 0.005, ev.v * 0.5, end, 0.06);
        const sub = osc('sine', f0, t);
        const sg = ctx.createGain(); sg.gain.value = 0.8;
        const s = osc('sawtooth', f0, t);
        s.connect(f); f.connect(g); sub.connect(sg); sg.connect(g); g.connect(out);
        [s, sub].forEach((o) => { o.start(t); o.stop(end + 0.3); });
      },
      sub(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const g = ctx.createGain();
        env(g.gain, t, 0.02, ev.v * 0.6, end, 0.25);
        const s = osc('sine', f0, t), tr = osc('triangle', f0, t);
        const tg = ctx.createGain(); tg.gain.value = 0.3;
        s.connect(g); tr.connect(tg); tg.connect(g); g.connect(out);
        [s, tr].forEach((o) => { o.start(t); o.stop(end + 1); });
      },
      b808(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const s = osc('sine', ev.glideFrom ? mtof(ev.glideFrom) : f0 * 1.5, t);
        s.frequency.exponentialRampToValueAtTime(f0, t + (ev.glideFrom ? 0.08 : 0.035));
        const sh = ctx.createWaveShaper(); sh.curve = CURVE_808;
        const pre = ctx.createGain(); pre.gain.value = 1.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(ev.v * 0.55, t + 0.003);
        g.gain.setTargetAtTime(ev.v * 0.3, t + 0.05, 0.5);
        g.gain.setTargetAtTime(0, Math.max(t + 0.06, end), 0.03);
        s.connect(pre); pre.connect(sh); sh.connect(g); g.connect(out);
        s.start(t); s.stop(end + 0.3);
      },
      pulse(ev, out) {
        const t = ev.t, end = t + ev.d, f0 = mtof(ev.m);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4;
        f.frequency.setValueAtTime(300 + 900 * ev.v, t);
        f.frequency.setTargetAtTime(200 + 300 * ev.v, t + 0.003, 0.06);
        const g = ctx.createGain();
        env(g.gain, t, 0.004, ev.v * 0.5, end, 0.05);
        const s = osc('sawtooth', f0, t), sub = osc('sine', f0, t);
        const sg = ctx.createGain(); sg.gain.value = 0.6;
        s.connect(f); f.connect(g); sub.connect(sg); sg.connect(g); g.connect(out);
        [s, sub].forEach((o) => { o.start(t); o.stop(end + 0.3); });
      },
    };

    // ---------------- scheduling
    // Events are created a few seconds ahead of the render position (using suspend points),
    // so the audio graph only ever holds the notes that are currently sounding. This keeps
    // long tracks fast. Browsers without offline suspend get everything scheduled up front.
    const tonal = MG.SAMPLE_TONES;
    const POLY = new Set(['pad', 'strings', 'darkpad', 'strlead']);
    const startOf = (ev) => (ev.endAt ? ev.t - bank.drum(ev.inst).duration : ev.t);
    const queue = song.events.map((ev) => ({ ev, s: startOf(ev) })).sort((a, b) => a.s - b.s);
    let qi = 0;

    function schedule(ev) {
      const out = chan(ev.part, ev.inst);
      if (MG.DRUMS.has(ev.inst)) {
        const buf = bank.drum(ev.inst);
        if (ev.inst === 'vinyl') playBuf(buf, 0, 1, out, { loop: true, dur: song.duration, rel: 0.6 });
        else playBuf(buf, ev.endAt ? ev.t - buf.duration : ev.t, ev.v, out);
      } else if (tonal.has(ev.inst)) {
        arr(ev.m).forEach((m, i) => {
          const s = bank.tone(ev.inst, m, ev.v > 0.72);
          playBuf(s.buf, ev.t + i * (ev.roll || 0), ev.v * (i === 0 ? 1 : 0.9), out, { rate: s.rate, dur: ev.d, rel: RELEASE[ev.inst], tonal: true });
        });
      } else if (V[ev.inst]) {
        if (Array.isArray(ev.m) && !POLY.has(ev.inst)) {
          const scale = 1 / Math.sqrt(ev.m.length);
          ev.m.forEach((m) => V[ev.inst](Object.assign({}, ev, { m, v: ev.v * scale }), out));
        } else V[ev.inst](ev, out);
      }
    }

    // sidechain-style ducking, also added window by window
    const kicks = st.duck ? song.kickTimes.slice().sort((a, b) => a - b) : [];
    let ki = 0, lastKick = -1;
    function scheduleDuck(until) {
      for (; ki < kicks.length && kicks[ki] < until; ki++) {
        const t = kicks[ki];
        if (t - lastKick < 0.06) continue;
        for (const p of duckParams) {
          p.setTargetAtTime(1 - st.duck, t, 0.004);
          p.setTargetAtTime(1, t + 0.03, 0.07);
        }
        lastKick = t;
      }
    }

    const WINDOW = 2;
    function scheduleUntil(until) {
      for (; qi < queue.length && queue[qi].s < until; qi++) schedule(queue[qi].ev);
      scheduleDuck(until);
    }

    const canSuspend = typeof ctx.suspend === 'function';
    const quant = (t) => (Math.floor((t * SR) / 128) * 128) / SR;
    const total = song.duration;
    if (canSuspend) {
      scheduleUntil(WINDOW + 0.5);
      let ok = true;
      for (let t = WINDOW; t < total - 0.05 && ok; t += WINDOW) {
        const at = quant(t);
        try {
          ctx.suspend(at).then(() => {
            scheduleUntil(at + WINDOW + 0.5);
            if (onProgress) onProgress(at / total);
            ctx.resume();
          }, () => {});
        } catch (e) { ok = false; }
      }
      if (!ok) scheduleUntil(Infinity);
    } else {
      scheduleUntil(Infinity);
    }

    const buffer = await ctx.startRendering();
    if (!(opts && opts.raw)) finalize(buffer, song);
    return buffer;
  }

  // ---------------- mastering: loudness match, limiter, fades
  function finalize(buffer, song) {
    const sr = buffer.sampleRate;
    const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
    const n = L.length;

    const blk = Math.floor(sr * 0.4);
    const rms = [];
    for (let i = 0; i + blk <= n; i += blk) {
      let s = 0;
      for (let j = i; j < i + blk; j++) s += L[j] * L[j] + R[j] * R[j];
      rms.push(Math.sqrt(s / (2 * blk)));
    }
    rms.sort((a, b) => a - b);
    const ref = rms.length ? rms[Math.floor(rms.length * 0.85)] : 0.1;
    const target = Math.pow(10, -15 / 20);
    const gain = Math.min(16, target / Math.max(ref, 1e-5));

    const ceil = Math.pow(10, -1 / 20);
    const look = Math.floor(sr * 0.005);
    const g = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const pk = Math.max(Math.abs(L[i]), Math.abs(R[i])) * gain;
      g[i] = pk > ceil ? ceil / pk : 1;
    }
    const step = 1 / look;
    for (let i = n - 2; i >= 0; i--) g[i] = Math.min(g[i], g[i + 1] + step);
    const relC = 1 - Math.exp(-1 / (sr * 0.12));
    let cur = 1;
    for (let i = 0; i < n; i++) {
      cur = Math.min(g[i], cur + (1 - cur) * relC);
      g[i] = cur;
    }

    const fadeIn = Math.floor(sr * 0.008);
    const fadeLen = Math.floor(sr * Math.min(2.2, song.tail * 0.75));
    const fadeStart = n - fadeLen;
    for (let i = 0; i < n; i++) {
      let k = gain * g[i];
      if (i < fadeIn) k *= i / fadeIn;
      if (i >= fadeStart) { const x = (i - fadeStart) / fadeLen; k *= Math.pow(1 - x, 2); }
      let l = L[i] * k, r = R[i] * k;
      if (l > ceil) l = ceil; else if (l < -ceil) l = -ceil;
      if (r > ceil) r = ceil; else if (r < -ceil) r = -ceil;
      L[i] = l; R[i] = r;
    }
  }

  function encodeWav(buffer) {
    const n = buffer.length, ch = 2, sr = buffer.sampleRate;
    const ab = new ArrayBuffer(44 + n * ch * 2);
    const dv = new DataView(ab);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); ws(8, 'WAVE');
    ws(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true);
    ws(36, 'data'); dv.setUint32(40, n * ch * 2, true);
    const out = new Int16Array(ab, 44, n * ch);
    const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0, j = 0; i < n; i++) {
      let l = Math.round(L[i] * 32767 + (rnd() - rnd()));
      let r = Math.round(R[i] * 32767 + (rnd() - rnd()));
      out[j++] = l < -32768 ? -32768 : l > 32767 ? 32767 : l;
      out[j++] = r < -32768 ? -32768 : r > 32767 ? 32767 : r;
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  function peaks(buffer, cols) {
    const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
    const per = Math.max(1, Math.floor(L.length / cols));
    const out = new Float32Array(cols);
    for (let c = 0; c < cols; c++) {
      let m = 0;
      const s = c * per, e = Math.min(L.length, s + per);
      for (let i = s; i < e; i += 4) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (v > m) m = v; }
      out[c] = m;
    }
    return out;
  }

  MG.render = render;
  MG.encodeWav = encodeWav;
  MG.peaks = peaks;
})();
