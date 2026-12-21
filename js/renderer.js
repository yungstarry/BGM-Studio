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
  Object.assign(MIX, {
    rhodes: [0.36, -0.05, 0.2, 0.04], glock: [1.17, 0.15, 0.3, 0.16], vibes: [0.3, 0.1, 0.3, 0.1], kalimba: [1.48, 0.15, 0.25, 0.12],
    upright: [0.8, 0, 0.05, 0], bass: [1.8, 0, 0.02, 0], brass: [0.5, 0, 0.35, 0], supersaw: [0.3, 0, 0.3, 0.08],
    riser: [1.2, 0, 0.3, 0.1], timpani: [0.6, -0.1, 0.3, 0], ride: [0.16, 0.3, 0.1, 0], congaHi: [0.3, 0.35, 0.12, 0],
    congaLo: [0.32, 0.25, 0.12, 0], cowbell: [0.15, -0.3, 0.12, 0], triangle: [0.12, 0.35, 0.25, 0], bigdrum: [0.7, 0, 0.3, 0],
  });
  // Levels re-measured with the recorded instruments (melody role -21 dB, chords -24, bass -18.5, arps -27).
  Object.assign(MIX, {
    piano: [1.85, 0.05, 0.25, 0.04], ep: [0.36, -0.05, 0.2, 0.04], bell: [1.17, 0.15, 0.3, 0.18], marimba: [0.65, 0.2, 0.2, 0.1],
    flute: [0.44, 0.05, 0.3, 0.12], horn: [0.7, 0, 0.38, 0.04], strlead: [0.88, 0, 0.38, 0.05], strings: [0.6, 0, 0.4, 0],
    guitar: [0.93, -0.22, 0.15, 0], pickbass: [1.8, 0, 0.02, 0], stacc: [0.72, -0.1, 0.25, 0], harp: [0.53, 0.25, 0.35, 0.05],
    mguitar: [0.92, 0.3, 0.12, 0.12],
  });

  // Instruments played from real recorded samples (see samples/CREDITS.md).
  // split: velocity where the louder recording layer takes over. curve: velocity -> gain response.
  const SAMPLED = {
    piano: { pack: 'piano', rel: 0.35, split: 0.66 },
    rhodes: { pack: 'rhodes', rel: 0.3, split: 0.7 },
    ep: { pack: 'rhodes', rel: 0.3, split: 0.7 },
    strings: { pack: 'strings', rel: 0.7, sustain: true, atk: 0.25 },
    strlead: { pack: 'strings', rel: 0.45, sustain: true, atk: 0.08 },
    stacc: { pack: 'spiccato', rel: 0.08, curve: 1.2 },
    upright: { pack: 'upright', rel: 0.12, curve: 1.1 },
    pickbass: { pack: 'bass', rel: 0.08, curve: 1.1 },
    bass: { pack: 'bass', rel: 0.08, curve: 1.1 },
    horn: { pack: 'horn', rel: 0.35, sustain: true, atk: 0.04 },
    brass: { pack: 'trombone', rel: 0.4, sustain: true, atk: 0.06 },
    flute: { pack: 'flute', rel: 0.2, sustain: true, atk: 0.03 },
    harp: { pack: 'harp', rel: 0.6 },
    marimba: { pack: 'marimba', rel: 0.2 },
    bell: { pack: 'glock', rel: 0.5 },
    glock: { pack: 'glock', rel: 0.5 },
    vibes: { pack: 'vibes', rel: 0.5 },
    kalimba: { pack: 'kalimba', rel: 0.4 },
    guitar: { pack: 'guitar', rel: 0.18 },
    mguitar: { pack: 'guitar', rel: 0.04, maxDur: 0.16, curve: 1.1 },
  };

  /** Which recorded (or synthesized 'syn') drum sounds make up each drum hit, per kit. */
  function drumSources(inst, kit) {
    kit = MG.KIT_BASE[kit] || kit;
    const electronic = kit === 'trap' || kit === 'launch';
    switch (inst) {
      case 'kick':
        if (electronic) return [['syn', 'kick', 1]];
        if (kit === 'pop' || kit === 'tropical' || kit === 'corporate') return [['drums', 'kick', 1.15], ['syn', 'kick', 0.68]];
        return [['drums', 'kick', 2.75]];
      case 'snare': return electronic ? [['drums', 'snare', 0.8], ['syn', 'snare', 0.45]] : [['drums', 'snare', 1]];
      case 'clap': return electronic ? [['perc', 'clap', 1], ['syn', 'clap', 0.35]] : [['perc', 'clap', 1]];
      case 'hat': return [['drums', 'hat', 1]];
      case 'ohat': return [['drums', 'ohat', 1]];
      case 'ride': return [['drums', 'ride', 1]];
      case 'crash': return [['drums', 'crash', 1]];
      case 'tomHi': return [['drums', 'tomHi', 1]];
      case 'tomLo': return [['drums', 'tomLo', 1]];
      case 'rim': return [['drums', 'xstick', 1]];
      case 'shaker': return [['perc', 'shaker', 1]];
      case 'tamb': return [['perc', 'tamb', 1]];
      case 'block': return [['perc', 'block', 1]];
      case 'congaHi': return [['perc', 'congaHi', 1]];
      case 'congaLo': return [['perc', 'congaLo', 1]];
      case 'cowbell': return [['perc', 'cowbell', 1]];
      case 'triangle': return [['perc', 'triangle', 1]];
      case 'taiko': return [['orch', 'bigdrum', 0.9], ['syn', 'taiko', 0.55]];
      case 'bigdrum': return [['orch', 'bigdrum', 1]];
      case 'timpani': return [['orch', 'timpani', 1]];
      case 'revcrash': return [['orch', 'swell', 1]];
      case 'impact': return [['syn', 'impact', 1], ['orch', 'bigdrum', 0.7]];
      default: return [['syn', inst, 1]];
    }
  }

  /** The sample packs a song needs (loaded before rendering). */
  MG.packsFor = function (song) {
    const need = new Set();
    for (const ev of song.events) {
      if (SAMPLED[ev.inst]) need.add(SAMPLED[ev.inst].pack);
      else for (const [p] of drumSources(ev.inst, song.inst.drums)) if (p !== 'syn') need.add(p);
    }
    return [...need];
  };

  // Chord-role level multipliers: the same instrument measures differently as chords vs. melody.
  const CHORD_GAIN = { pluck: 1.3, supersaw: 0.8, piano: 0.61, guitar: 0.64, rhodes: 0.95, ep: 0.95 };
  // Recorded drum hits vs. the synthesized ones the kit levels were tuned with (measured).
  const HIT_GAIN = { snare: 1.33, clap: 1.5, hat: 1.36, ohat: 2, ride: 1.7, crash: 0.8, tomHi: 2.2, tomLo: 1.7, shaker: 0.57, block: 2 };
  const PART_GAIN = { drums: 1, bass: 1, chords: 0.9, melody: 1.15, extras: 0.75 };
  const DUCKABLE = new Set(['pad', 'strings', 'synthbass', 'pickbass', 'bass', 'upright', 'sub', 'pluck', 'guitar', 'mguitar', 'piano', 'ep', 'rhodes', 'marimba', 'kalimba', 'supersaw']);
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

  const STEMS = ['drums', 'bass', 'chords', 'melody', 'extras'];
  MG.STEMS = STEMS;

  /**
   * Render a song to a stereo AudioBuffer (mastered unless opts.raw).
   * opts.only: render just one part (used for stems).
   * opts.gains: {part: level} applied while rendering.
   */
  async function render(song, onProgress, opts) {
    opts = opts || {};
    const buffer = await renderRaw(song, onProgress, opts);
    if (!opts.raw) finalize([buffer], song);
    return buffer;
  }

  /**
   * Render each part as its own stereo stem. The stems render in parallel (each offline context
   * gets its own audio thread) and are mastered together, so they always add up to the full mix.
   * Returns [drums, bass, chords, melody, extras]; a part with no notes is null.
   */
  async function renderStems(song, onProgress) {
    const prog = STEMS.map(() => 0);
    const report = () => onProgress && onProgress(prog.reduce((a, b) => a + b, 0) / STEMS.length);
    const stems = await Promise.all(STEMS.map((p, i) => {
      if (!song.events.some((e) => e.part === p)) { prog[i] = 1; return null; }
      return renderRaw(song, (x) => { prog[i] = x; report(); }, { only: p });
    }));
    finalize(stems.filter(Boolean), song);
    return stems;
  }

  async function renderRaw(song, onProgress, opts) {
    const st = song.style;
    const len = Math.ceil(song.duration * SR);
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) throw new Error('This browser does not support offline audio rendering.');
    const ctx = new OAC(2, len, SR);
    const bank = new MG.SampleBank(ctx, song.seed, song.inst.drums);
    const rr = new RNG(song.seed, 'render');
    const ir = makeIR(ctx, st.rev.decay, rr);
    const events = opts.only ? song.events.filter((e) => e.part === opts.only) : song.events;

    // ---------------- master bus with reverb + delay
    function makeBus(effects) {
      const input = ctx.createGain();
      input.gain.value = 0.55;
      input.channelCount = 2; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers';
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 28; hp.Q.value = 0.7;
      input.connect(hp);
      let node = hp;
      if (st.lofi) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 7200; lp.Q.value = 0.5;
        const sh = ctx.createWaveShaper();
        sh.curve = CURVE_TAPE; sh.oversample = '2x';
        node.connect(lp); lp.connect(sh); node = sh;
      }
      node.connect(ctx.destination);
      const bus = { input, revIn: null, dIn: null };
      if (!effects) return bus;

      // reverb
      const revIn = ctx.createGain();
      revIn.channelCount = 1; revIn.channelCountMode = 'explicit'; // mono in -> 2 convolutions instead of 4
      const pre = ctx.createDelay(0.2);
      pre.delayTime.value = 0.022;
      const revHp = ctx.createBiquadFilter();
      revHp.type = 'highpass'; revHp.frequency.value = 200;
      const conv = ctx.createConvolver();
      conv.buffer = ir;
      const revOut = ctx.createGain();
      revOut.gain.value = 0.55 * st.rev.wet;
      revIn.connect(pre); pre.connect(revHp); revHp.connect(conv); conv.connect(revOut); revOut.connect(input);

      // ping-pong delay (dotted eighth)
      const dIn = ctx.createGain();
      dIn.channelCount = 1; dIn.channelCountMode = 'explicit';
      const dL = ctx.createDelay(3), dR = ctx.createDelay(3);
      dL.delayTime.value = dR.delayTime.value = song.beatSec * 0.75;
      const fb = ctx.createGain(); fb.gain.value = 0.33;
      const dLp = ctx.createBiquadFilter(); dLp.type = 'lowpass'; dLp.frequency.value = 3200;
      const dm = ctx.createChannelMerger(2);
      const dOut = ctx.createGain(); dOut.gain.value = 0.6;
      dIn.connect(dLp); dLp.connect(dL); dL.connect(dR); dR.connect(fb); fb.connect(dLp);
      dL.connect(dm, 0, 0); dR.connect(dm, 0, 1);
      dm.connect(dOut); dOut.connect(input); dOut.connect(revIn);
      bus.revIn = revIn; bus.dIn = dIn;
      return bus;
    }
    const bus = makeBus(true);

    // ---------------- lo-fi tape wobble
    let wob = null;
    if (st.lofi) {
      const o1 = ctx.createOscillator(); o1.frequency.value = 0.5;
      const g1 = ctx.createGain(); g1.gain.value = 9;
      const o2 = ctx.createOscillator(); o2.frequency.value = 4.7;
      const g2 = ctx.createGain(); g2.gain.value = 2.5;
      o1.connect(g1); o2.connect(g2); o1.start(0); o2.start(0);
      // keep the LFOs running from time 0 (browsers only advance nodes that feed the output),
      // so the wobble is identical whether a part is rendered alone (stem) or in the full mix
      const keep = ctx.createGain(); keep.gain.value = 0;
      g1.connect(keep); g2.connect(keep); keep.connect(ctx.destination);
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
      const userGain = opts.gains && opts.gains[part] != null ? opts.gains[part] : 1;
      const styleGain = st.partGain && st.partGain[part] != null ? st.partGain[part] : 1;
      input.gain.value = m[0] * (part === 'chords' && CHORD_GAIN[inst] ? CHORD_GAIN[inst] : 1) * (PART_GAIN[part] || 1) * styleGain * userGain;
      const duck = ctx.createGain();
      input.connect(duck);
      let out = duck;
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = part === 'extras' && !MG.DRUMS.has(inst) ? -m[1] : m[1];
        duck.connect(p);
        out = p;
      }
      out.connect(bus.input);
      if (m[2] > 0 && bus.revIn) { const s = ctx.createGain(); s.gain.value = m[2]; out.connect(s); s.connect(bus.revIn); }
      if (m[3] > 0 && bus.dIn) { const s = ctx.createGain(); s.gain.value = m[3]; out.connect(s); s.connect(bus.dIn); }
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

    // ---------------- real-instrument samples
    // round-robin counters are per part, so a part sounds identical rendered alone (stems) or in the mix
    const rrCount = {};
    const evRand = (ev) => { const x = Math.sin(ev.t * 12.9898 + (ev.m || 0) * 78.233) * 43758.5453; return x - Math.floor(x); };
    const nextRR = (key) => (rrCount[key] = (rrCount[key] || 0) + 1);

    /** Play one sample from its onset; sustained instruments are extended with crossfaded copies. */
    function playZone(z, t, v, dest, o) {
      const rate = o.rate || 1;
      const startOff = z.off;
      const avail = (z.buf.duration - startOff) / rate; // seconds of sound available
      const rel = o.rel || 0.15;
      const end = o.dur != null ? t + o.dur : null;
      const one = (when, off, len, fadeIn, last) => {
        const src = ctx.createBufferSource();
        src.buffer = z.buf;
        if (rate !== 1) src.playbackRate.value = rate;
        if (o.detune && src.detune) src.detune.value = o.detune;
        if (o.tonal && src.detune) wobble(src.detune);
        const g = ctx.createGain();
        src.connect(g); g.connect(dest);
        if (fadeIn > 0) { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(v, when + fadeIn); }
        else g.gain.setValueAtTime(v, when);
        const segEnd = when + len;
        if (end !== null && end < segEnd) {
          g.gain.setValueAtTime(v, Math.max(when + fadeIn, end));
          g.gain.setTargetAtTime(0, Math.max(when + fadeIn, end), rel / 3);
          src.start(when, off);
          src.stop(Math.min(segEnd, end + rel * 3) + 0.01);
        } else {
          if (!last) {
            const xfStart = segEnd - XF;
            g.gain.setValueAtTime(v, Math.max(when + fadeIn, xfStart));
            g.gain.linearRampToValueAtTime(0, segEnd);
          }
          src.start(when, off);
          src.stop(segEnd + 0.01);
        }
      };
      const XF = 0.45;
      if (o.sustain && end !== null && end - t > avail - 0.2 && avail > 1.6) {
        // stitch: first copy from the start, then copies looping the steady middle part
        const loopOff = startOff + (z.buf.duration - startOff) * 0.35;
        const loopLen = (z.buf.duration - loopOff) / rate - 0.35;
        let when = t, first = true;
        let guard = 0;
        while (guard++ < 40) {
          const len = first ? avail - 0.35 : loopLen;
          const isLast = when + len >= end + rel;
          one(when, first ? startOff : loopOff, len, first ? (o.atk || 0) : XF, isLast);
          if (isLast) break;
          when = when + len - XF;
          first = false;
        }
      } else {
        one(t, startOff, avail, o.atk || 0, true);
      }
    }

    function playSampled(ev, out, spec) {
      const notes = arr(ev.m);
      const scale = notes.length > 1 ? 1 / Math.pow(notes.length, 0.35) : 1;
      notes.forEach((m, i) => {
        const z = MG.pickZone(spec.pack, m, ev.v, nextRR(ev.part + spec.pack + m), spec.split);
        if (!z) return;
        const v = Math.pow(ev.v, spec.curve || 1.4) * scale * (i === 0 ? 1 : 0.92);
        let dur = ev.d;
        if (spec.maxDur) dur = Math.min(dur, spec.maxDur);
        playZone(z, ev.t + i * (ev.roll || 0), v, out, {
          rate: Math.pow(2, (m - z.n) / 12), dur, rel: spec.rel, sustain: spec.sustain,
          atk: spec.atk ? Math.min(spec.atk, ev.d * 0.3) : 0, tonal: true,
        });
      });
    }

    function playDrum(ev, out) {
      const layers = drumSources(ev.inst, song.inst.drums);
      let played = false;
      for (const [pack, id, gain] of layers) {
        if (pack === 'syn') {
          playBuf(bank.drum(id), ev.endAt ? ev.t - bank.drum(id).duration : ev.t, ev.v * gain, out);
          played = true;
          continue;
        }
        const z = MG.pickHit(pack, id, ev.v, nextRR(ev.part + pack + id));
        if (!z) continue;
        const dur = (z.buf.duration - z.off);
        const t0 = ev.endAt ? ev.t - dur : ev.t;
        const v = Math.pow(ev.v, 1.3) * gain * (HIT_GAIN[id] || 1);
        if (t0 < 0) playZone(z, 0, v, out, { rate: 1, dur: null });
        else playZone(z, t0, v, out, { rate: 1, dur: ev.choke || null, rel: 0.05 });
        played = true;
      }
      if (!played) playBuf(bank.drum(ev.inst), ev.endAt ? ev.t - bank.drum(ev.inst).duration : ev.t, ev.v, out);
    }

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
        nz.start(t, evRand(ev)); nz.stop(end + 0.5);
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
      supersaw(ev, out) {
        // wide detuned saw stack: the classic big chord of modern hype / EDM tracks
        const notes = arr(ev.m), t = ev.t, end = t + ev.d;
        const bright = ev.bright == null ? 0.7 : ev.bright;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
        const cut = 1800 + bright * 6000;
        f.frequency.setValueAtTime(cut, t);
        f.frequency.setTargetAtTime(cut * 0.7, t + 0.02, 0.4);
        const g = ctx.createGain();
        const dets = [-22, -11, 0, 11, 22];
        env(g.gain, t, ev.atk || 0.012, (ev.v * 0.9) / Math.sqrt(notes.length * dets.length), end, ev.rel || 0.3);
        f.connect(g); g.connect(out);
        const pans = dets.map((_, i) => { const pos = (i / (dets.length - 1) - 0.5) * 1.4; if (Math.abs(pos) < 0.01) return f; const p = panner(pos); p.connect(f); return p; });
        notes.forEach((m) => dets.forEach((det, i) => {
          const s = osc('sawtooth', mtof(m), t);
          s.detune.value = det;
          s.connect(pans[i]);
          s.start(t); s.stop(end + (ev.rel || 0.3) * 2);
        }));
      },
      riser(ev, out) {
        // filtered noise sweeping up into the next section
        const t = ev.t, end = t + ev.d;
        const nz = ctx.createBufferSource(); nz.buffer = bank.noise(); nz.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
        bp.frequency.setValueAtTime(300, t);
        bp.frequency.exponentialRampToValueAtTime(9000, end);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(ev.v * 0.6, end - 0.02);
        g.gain.linearRampToValueAtTime(0, end + 0.01);
        nz.connect(bp); bp.connect(g); g.connect(out);
        nz.start(t, evRand(ev)); nz.stop(end + 0.05);
        // a rising tone underneath
        const s = osc('sawtooth', mtof(ev.m || 48), t);
        s.frequency.exponentialRampToValueAtTime(mtof((ev.m || 48) + 24), end);
        const sf = ctx.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.setValueAtTime(400, t); sf.frequency.exponentialRampToValueAtTime(5000, end);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.0001, t);
        sg.gain.exponentialRampToValueAtTime(ev.v * 0.12, end - 0.02);
        sg.gain.linearRampToValueAtTime(0, end + 0.01);
        s.connect(sf); sf.connect(sg); sg.connect(out);
        s.start(t); s.stop(end + 0.05);
      },
    };

    // ---------------- scheduling
    // Events are created a few seconds ahead of the render position (using suspend points),
    // so the audio graph only ever holds the notes that are currently sounding. This keeps
    // long tracks fast. Browsers without offline suspend get everything scheduled up front.
    const tonal = MG.SAMPLE_TONES;
    const POLY = new Set(['pad', 'strings', 'darkpad', 'strlead', 'supersaw']);
    // when a sample pack isn't available, fall back to the built-in synthesized version
    const FALLBACK = { rhodes: 'ep', glock: 'bell', vibes: 'bell', kalimba: 'marimba', upright: 'pickbass', bass: 'pickbass', brass: 'horn' };
    const DRUM_EXTRA = new Set(['ride', 'congaHi', 'congaLo', 'cowbell', 'triangle', 'bigdrum', 'timpani']);
    const startOf = (ev) => {
      if (!ev.endAt) return ev.t;
      const z = ev.inst === 'revcrash' && MG.pickHit('orch', 'swell', ev.v, 0);
      return ev.t - (z ? z.buf.duration - z.off : bank.drum(ev.inst).duration);
    };
    const queue = events.map((ev) => ({ ev, s: startOf(ev) })).sort((a, b) => a.s - b.s);
    let qi = 0;

    function schedule(ev) {
      const out = chan(ev.part, ev.inst);
      const spec = SAMPLED[ev.inst];
      if (spec && MG.PACKS[spec.pack]) {
        playSampled(ev, out, spec);
      } else if (MG.DRUMS.has(ev.inst) || DRUM_EXTRA.has(ev.inst)) {
        if (ev.inst === 'vinyl') playBuf(bank.drum('vinyl'), 0, 1, out, { loop: true, dur: song.duration, rel: 0.6 });
        else playDrum(ev, out);
      } else if (tonal.has(FALLBACK[ev.inst] || ev.inst)) {
        const inst = FALLBACK[ev.inst] || ev.inst;
        arr(ev.m).forEach((m, i) => {
          const s = bank.tone(inst, m, ev.v > 0.72);
          playBuf(s.buf, ev.t + i * (ev.roll || 0), ev.v * (i === 0 ? 1 : 0.9), out, { rate: s.rate, dur: ev.d, rel: RELEASE[inst], tonal: true });
        });
      } else if (V[FALLBACK[ev.inst] || ev.inst]) {
        const fn = V[FALLBACK[ev.inst] || ev.inst];
        if (Array.isArray(ev.m) && !POLY.has(ev.inst)) {
          const scale = 1 / Math.sqrt(ev.m.length);
          ev.m.forEach((m) => fn(Object.assign({}, ev, { m, v: ev.v * scale }), out));
        } else fn(ev, out);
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

    return ctx.startRendering();
  }

  // ---------------- mastering
  // All gain changes (compressor, loudness, limiter, fades) are computed from the full mix and applied
  // identically to every channel, so stems stay in sync and always add up to the mastered mix.
  const CEIL = Math.pow(10, -1 / 20);

  function sumStereo(bufs, gains) {
    const first = bufs.find(Boolean);
    const n = first.length;
    const L = new Float32Array(n), R = new Float32Array(n);
    bufs.forEach((b, k) => {
      const g = gains ? gains[k] : 1;
      if (!b || !g) return;
      const a = b.getChannelData(0), c = b.getChannelData(1);
      for (let i = 0; i < n; i++) { L[i] += a[i] * g; R[i] += c[i] * g; }
    });
    return [L, R];
  }

  /** Bus compressor (threshold -18 dB, ratio 2.5, soft knee) -> per-sample gain. */
  function compGain(L, R, sr, g) {
    const n = L.length;
    const aA = 1 - Math.exp(-1 / (sr * 0.02)), aR = 1 - Math.exp(-1 / (sr * 0.25));
    const T = -18, knee = 10, slope = 1 / 2.5 - 1;
    const kneeLo = Math.pow(10, (T - knee / 2) / 20);
    let e = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      e += (x - e) * (x > e ? aA : aR);
      if (e <= kneeLo) { g[i] = 1; continue; }
      const over = 20 * Math.log10(e) - T;
      const gr = over < knee / 2 ? (slope * (over + knee / 2) * (over + knee / 2)) / (2 * knee) : slope * over;
      g[i] = Math.pow(10, gr / 20);
    }
  }

  function loudnessGain(L, R, sr, g, target) {
    const n = L.length, blk = Math.floor(sr * 0.4);
    const rms = [];
    for (let i = 0; i + blk <= n; i += blk) {
      let s = 0;
      for (let j = i; j < i + blk; j++) { const k = g ? g[j] : 1; s += (L[j] * L[j] + R[j] * R[j]) * k * k; }
      rms.push(Math.sqrt(s / (2 * blk)));
    }
    rms.sort((a, b) => a - b);
    const ref = rms.length ? rms[Math.floor(rms.length * 0.85)] : 0.1;
    return Math.min(16, Math.pow(10, target / 20) / Math.max(ref, 1e-5));
  }

  /** Look-ahead limiter: multiplies g in place so (L,R)*g stays under the ceiling. */
  function limitGain(L, R, sr, g) {
    const n = L.length, look = Math.floor(sr * 0.005);
    const lim = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const pk = Math.max(Math.abs(L[i]), Math.abs(R[i])) * g[i];
      lim[i] = pk > CEIL ? CEIL / pk : 1;
    }
    const step = 1 / look;
    for (let i = n - 2; i >= 0; i--) lim[i] = Math.min(lim[i], lim[i + 1] + step);
    const relC = 1 - Math.exp(-1 / (sr * 0.12));
    let cur = 1;
    for (let i = 0; i < n; i++) { cur = Math.min(lim[i], cur + (1 - cur) * relC); g[i] *= cur; }
  }

  function finalize(bufs, song) {
    if (!bufs.length) return;
    const sr = bufs[0].sampleRate, n = bufs[0].length;
    const [L, R] = sumStereo(bufs);
    const g = new Float32Array(n);
    compGain(L, R, sr, g);
    const gain = loudnessGain(L, R, sr, g, -15);
    for (let i = 0; i < n; i++) g[i] *= gain;
    limitGain(L, R, sr, g);
    const fadeIn = Math.floor(sr * 0.008);
    const fadeSec = song.fadeOut || Math.min(2.2, song.tail * 0.75);
    const fadeLen = Math.floor(sr * fadeSec);
    const fadeStart = n - fadeLen;
    for (let i = 0; i < fadeIn; i++) g[i] *= i / fadeIn;
    for (let i = Math.max(0, fadeStart); i < n; i++) { const x = (i - fadeStart) / fadeLen; g[i] *= Math.pow(1 - x, 2); }
    for (const b of bufs) for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] *= g[i];
    }
  }

  const stereo = (L, R, sr) => ({ length: L.length, sampleRate: sr, numberOfChannels: 2, duration: L.length / sr, getChannelData: (c) => (c ? R : L) });

  /**
   * Mix stems down to stereo with per-stem levels (0 = muted). With level changes the result is
   * re-mastered (loudness + limiter) so downloads stay at a consistent volume.
   */
  function mixdown(stems, gains) {
    const sr = stems.find(Boolean).sampleRate;
    const [L, R] = sumStereo(stems, gains);
    const changed = gains && gains.some((x) => x !== 1);
    const n = L.length;
    const g = new Float32Array(n).fill(1);
    if (changed) {
      const gain = Math.min(4, loudnessGain(L, R, sr, null, -15));
      g.fill(gain);
    }
    limitGain(L, R, sr, g);
    for (let i = 0; i < n; i++) {
      let l = L[i] * g[i], r = R[i] * g[i];
      L[i] = l > CEIL ? CEIL : l < -CEIL ? -CEIL : l;
      R[i] = r > CEIL ? CEIL : r < -CEIL ? -CEIL : r;
    }
    return stereo(L, R, sr);
  }

  /** Loudness outline per stem (RMS per column) for drawing a waveform that reacts to the mixer. */
  function envelopes(stems, cols) {
    const n = stems.find(Boolean).length;
    const per = Math.max(1, Math.floor(n / cols));
    const out = [];
    for (const buf of stems) {
      const env = new Float32Array(cols);
      out.push(env);
      if (!buf) continue;
      const a = buf.getChannelData(0), b = buf.getChannelData(1);
      for (let c = 0; c < cols; c++) {
        let s = 0, m = 0;
        const st = c * per, en = Math.min(n, st + per);
        for (let i = st; i < en; i += 3) { s += a[i] * a[i] + b[i] * b[i]; m++; }
        env[c] = m ? Math.sqrt(s / (2 * m)) : 0;
      }
    }
    return out;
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
  MG.renderStems = renderStems;
  MG.mixdown = mixdown;
  MG.envelopes = envelopes;
  MG.encodeWav = encodeWav;
  MG.peaks = peaks;
})();
