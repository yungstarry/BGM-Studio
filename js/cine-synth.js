/* Synthesizers for both engines: pads, choir, drones, leads, pulses, basses, trailer blasts and electronic drums.
   Each track draws its own settings, and every note is computed once into a buffer before the song is recorded. */
(function () {
  'use strict';
  const MG = window.MG;
  const { RNG } = MG;
  const SR = 44100, TAU = Math.PI * 2;
  const mtof = MG.T.mtof;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ------------------------------------------------------------------ endless sounds
  // The sound is painted as a spectrum (every harmonic a soft band with random phases) and turned into audio with
  // one inverse FFT, so it loops without a seam and shimmers like many voices playing together.
  const LOOP = 1 << 18;
  let cosT = null, sinT = null;
  function ifft(a, b) {
    const N = LOOP;
    if (!cosT) { cosT = new Float64Array(N / 2); sinT = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) { cosT[i] = Math.cos((TAU * i) / N); sinT[i] = Math.sin((TAU * i) / N); } }
    for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = a[i]; a[i] = a[j]; a[j] = t; t = b[i]; b[i] = b[j]; b[j] = t; } }
    for (let h = 1, st = N >> 1; h < N; h <<= 1, st >>= 1) for (let i = 0; i < N; i += h << 1) for (let j = 0, k = 0; j < h; j++, k += st) {
      const p = i + j, q = p + h, x = a[q] * cosT[k] - b[q] * sinT[k], y = a[q] * sinT[k] + b[q] * cosT[k];
      a[q] = a[p] - x; b[q] = b[p] - y; a[p] += x; b[p] += y;
    }
  }
  /** bands: [Hz, level, width in cents] */
  function paint(bands, r) {
    const N = LOOP, a = new Float64Array(N), b = new Float64Array(N);
    for (const [f, amp, cents] of bands) {
      if (f > 16000 || amp < 1e-5) continue;
      const c = (f * N) / SR, w = Math.max(0.6, c * (Math.pow(2, cents / 1200) - 1)), k0 = Math.max(1, Math.floor(c - 3 * w)), k1 = Math.min(N / 2 - 1, Math.ceil(c + 3 * w));
      for (let k = k0; k <= k1; k++) {
        const m = (amp * Math.exp(-0.5 * Math.pow((k - c) / w, 2))) / Math.sqrt(w), p = r.float() * TAU, q = p + (r.float() - 0.5) * 3.6;
        const lr = m * Math.cos(p), li = m * Math.sin(p), rr = m * Math.cos(q), ri = m * Math.sin(q); // left and right share the notes but not the phases: wide
        a[k] += lr - ri; b[k] += li + rr; a[N - k] += lr + ri; b[N - k] += rr - li;
      }
    }
    ifft(a, b);
    return finish([a, b], 0.1, true);
  }
  function finish(chs, level, rms) {
    const n = chs[0].length, buf = new AudioBuffer({ numberOfChannels: chs.length, length: n, sampleRate: SR });
    let x = 0;
    for (const d of chs) for (let i = 0; i < n; i++) x = rms ? x + d[i] * d[i] : Math.max(x, Math.abs(d[i]));
    const g = level / Math.max(1e-9, rms ? Math.sqrt(x / (n * chs.length)) : x);
    chs.forEach((d, c) => { const o = buf.getChannelData(c); for (let i = 0; i < n; i++) o[i] = d[i] * g; });
    return buf;
  }
  /** Record crackle and hiss. */
  function dust(r) {
    const mk = () => { const d = new Float64Array(LOOP); let a = 0, b = 0; for (let i = 0; i < LOOP; i++) { const w = r.float() * 2 - 1; a += 0.35 * (w - a); b += 0.02 * (a - b); d[i] = (a - b) * 0.05; } for (let c = 0; c < 70; c++) { const at = r.int(0, LOOP - 400), v = Math.pow(r.float(), 4) * 0.9 + 0.05, w = r.range(3, 16); for (let i = 0; i < 120; i++) d[at + i] += v * Math.exp(-i / w) * Math.cos(i * r.range(0.5, 0.9)); } return d; };
    return finish([mk(), mk()], 0.1, true);
  }
  const formant = (f, list) => list.reduce((s, [c, w, a]) => s + a * Math.exp(-0.5 * Math.pow((f - c) / w, 2)), 0.012);

  const LOOPS = {
    pad(m, q, r) {
      const f0 = mtof(m), out = [];
      for (let k = 1; k <= 40; k++) { const f = f0 * k; out.push([f, Math.pow(k, -q.slope) * (q.hollow && k % 2 === 0 ? 0.2 : 1) / (1 + Math.pow(f / q.cut, 3)), q.wide * (0.6 + 0.02 * k)]); }
      return paint(out.concat([[f0 / 2, 0.35, 10], [f0 * 2.003, 0.22, 26]]), r);
    },
    choir(m, q, r) {
      const f0 = mtof(m), v = q.ooh ? [[330, 90, 1], [760, 110, 0.35], [2500, 260, 0.05]] : [[660, 130, 1], [1080, 140, 0.6], [2700, 260, 0.16], [3400, 300, 0.1]], out = [];
      for (let k = 1; k <= 48; k++) { const f = f0 * k; out.push([f, Math.pow(k, -0.55) * (formant(f, v) + (k === 1 ? 0.35 : 0)), 19 + k * 0.25]); }
      for (let f = 2000; f < 9000; f *= 1.12) out.push([f, 0.008, 160]); // breath
      return paint(out, r);
    },
    drone(m, q, r) {
      const f0 = mtof(m), out = [[f0 / 2, 0.5, 6], [f0 * 1.5, 0.22, 20]];
      for (let k = 1; k <= 30; k++) out.push([f0 * k * (1 + (k > 3 ? (r.float() - 0.5) * 0.012 : 0)), (Math.pow(k, -1.25) * r.range(0.3, 1.2)) / (1 + Math.pow((f0 * k) / 1100, 3)), 12 + 14 * r.float()]);
      for (let f = 180; f < 2600; f *= 1.35) out.push([f, 0.05 * r.float(), 260]); // air
      return paint(out, r);
    },
    slead(m, q, r) {
      const f0 = mtof(m), out = [];
      for (let k = 1; k <= 24; k++) out.push([f0 * k, (Math.pow(k, -q.lead) * (q.square && k % 2 === 0 ? 0.12 : 1)) / (1 + Math.pow((f0 * k) / 4200, 2)), 6]);
      return paint(out, r);
    },
    /** Seven detuned saws, as one wide sound. */
    ssaw(m, q, r) {
      const f0 = mtof(m), out = [];
      for (let k = 1; k <= 60; k++) out.push([f0 * k, Math.pow(k, -0.92) / (1 + Math.pow((f0 * k) / 7500, 2)), 15]);
      return paint(out, r);
    },
    reese(m, q, r) {
      const f0 = mtof(m), out = [[f0, 0.9, 1]];
      for (let k = 1; k <= 40; k++) { const g = Math.pow(k, -0.9) / (1 + Math.pow((f0 * k) / 900, 2)); out.push([f0 * k * 1.006, g, 3], [f0 * k * 0.994, g, 3]); }
      return paint(out, r);
    },
    org(m, q) {
      const f0 = mtof(m), out = [[0.5, 0.5], [1, 1], [1.498, 0.35], [2, 0.6], [3, 0.34], [4, 0.22], [6, 0.1], [8, 0.12]].map(([k, a]) => [f0 * k, a, 2.5]);
      return paint(out, new RNG('org', 'o' + m));
    },
    vinyl(m, q, r) { return dust(r); },
  };

  // ------------------------------------------------------------------ one-shot sounds
  /** Sawtooth or square without harsh digital overtones. */
  function osc(f, square, ph) {
    let p = ph;
    const blep = (t, dt) => (t < dt ? ((t /= dt), t + t - t * t - 1) : t > 1 - dt ? ((t = (t - 1) / dt), t * t + t + t + 1) : 0);
    return (mul) => {
      const dt = (f * mul) / SR;
      p += dt; if (p >= 1) p -= 1;
      let v = 2 * p - 1 - blep(p, dt);
      if (square) { const q = (p + 0.5) % 1; v -= 2 * q - 1 - blep(q, dt); }
      return v;
    };
  }
  /** Resonant low-pass filter whose cutoff can move at audio rate. */
  function lowpass(res) {
    let a = 0, b = 0;
    return (x, fc) => {
      const g = Math.tan((Math.PI * clamp(fc, 20, 18000)) / SR), k = 2 - 2 * res, a1 = 1 / (1 + g * (g + k)), v3 = x - b, v1 = a1 * a + g * a1 * v3, v2 = b + g * v1;
      a = 2 * v1 - a; b = 2 * v2 - b;
      return v2;
    };
  }
  function shot(sec, ch, fn) {
    const n = Math.floor(sec * SR), out = [];
    for (let c = 0; c < ch; c++) { const d = new Float32Array(n), f = fn(c); for (let i = 0; i < n; i++) d[i] = f(i / SR, i); const e = Math.min(n >> 1, 800); for (let i = 0; i < e; i++) d[n - 1 - i] *= i / e; for (let i = 0; i < 24; i++) d[i] *= i / 24; out.push(d); }
    return finish(out, 0.8);
  }
  const SHOTS = {
    seq(m, br, q, r) {
      const f = mtof(m), top = [700, 1700, 3800][br] * q.open;
      return shot(0.75, 2, (c) => { const a = osc(f, q.square, r.float()), b = osc(f * Math.pow(2, ((c ? 1 : -1) * q.detune) / 1200), false, r.float()), lp = lowpass(q.res); return (t) => lp(a(1) * 0.6 + b(1) * 0.5, 120 + f * 0.5 + top * Math.exp(-t / q.pluck)) * Math.exp(-t / (q.pluck * 1.9)); });
    },
    sbass(m, br, q, r) {
      const f = mtof(m), top = br ? 1500 : 620;
      return shot(5, 1, () => { const a = osc(f, false, 0), b = osc(f * 1.0045, q.square, 0.3), lp = lowpass(0.3); return (t) => Math.tanh(1.5 * (lp(a(1) * 0.55 + b(1) * 0.45, 110 + top * q.open * (0.35 + 0.65 * Math.exp(-t / 0.22))) + 0.62 * Math.sin(TAU * f * t))) * (0.72 + 0.28 * Math.exp(-t / 0.3)); });
    },
    braam(m, br, q, r) {
      const f = mtof(m), dt = [-14, -5, 0, 6, 13];
      return shot(4.6, 2, (c) => {
        const v = dt.map((d) => osc(f * Math.pow(2, (d * (c ? 1.15 : 1)) / 1200), false, r.float())), w = dt.slice(0, 3).map((d) => osc(f * 2 * Math.pow(2, (d * 1.3) / 1200), false, r.float())), lp = lowpass(0.25);
        return (t) => {
          const bend = 1 - 0.02 * Math.exp(-t / 0.07), e = Math.min(1, t / 0.05) * Math.exp(-Math.max(0, t - 0.5) / 1.1);
          let x = 0; for (const o of v) x += o(bend); for (const o of w) x += 0.45 * o(bend);
          return Math.tanh(0.9 * lp(x * 0.5, 160 + 2300 * q.open * Math.min(1, t / 0.16) * Math.exp(-t / 0.95)) + 0.7 * Math.sin(TAU * (f / (f > 60 ? 2 : 1)) * t)) * e;
        };
      });
    },
    skick(m, br, q) { return shot(0.7, 1, () => { let p = 0; return (t) => { p += (q.kick + 120 * Math.exp(-t / 0.028)) / SR; return Math.tanh(1.7 * Math.sin(TAU * p)) * Math.exp(-t / 0.17); }; }); },
    ssnr(m, br, q, r) { return shot(0.5, 2, () => { const lp = lowpass(0.1); let last = 0; return (t) => { const x = r.float() * 2 - 1, h = x - last; last = x; return (lp(h, 6800) * 0.8 * Math.exp(-t / 0.11) + 0.5 * Math.sin(TAU * (178 + 60 * Math.exp(-t / 0.02)) * t) * Math.exp(-t / 0.06)); }; }); },
    shat(m, br, q, r) { return shot(0.12, 2, () => { let l1 = 0, l2 = 0; return (t) => { const x = r.float() * 2 - 1, h = x - 1.7 * l1 + 0.75 * l2; l2 = l1; l1 = x; return h * Math.exp(-t / (0.016 + 0.012 * q.open)); }; }); },
    tick(m, br, q, r) { const f = (m ? 0.8 : 1) * q.tick; return shot(0.09, 1, () => (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.41 * t) + 0.35 * (r.float() * 2 - 1) * Math.exp(-t / 0.002)) * Math.exp(-t / 0.011)); },
    // ---- basses
    // (full: with more of its second and third harmonic, so that it is still there on a laptop or a phone)
    rbass(m, br, q) { const f = mtof(m), [low, own, more, base] = q.full ? [0.8, 0.7, 1.45, 200] : [0.85, 0.5, 1.25, 160]; return shot(3.2, 1, () => { const lp = lowpass(0.1), o = osc(f, false, 0); return (t) => Math.tanh(more * (low * Math.sin(TAU * f * t) + own * lp(o(1), base + (br ? 700 : 380) * Math.exp(-t / 0.12)))) * Math.exp(-t / 1.6); }); },
    fmb(m, br) { const f = mtof(m); return shot(2.2, 1, () => (t) => Math.tanh(1.2 * Math.sin(TAU * f * t + (br ? 3 : 2) * Math.exp(-t / 0.13) * Math.sin(TAU * f * 2 * t) + 0.7 * Math.exp(-t / 0.05) * Math.sin(TAU * f * 5 * t))) * Math.exp(-t / 0.8)); },
    b808(m, br, q) { const f = mtof(m), away = q.heavy ? 0.36 : 1.25; return shot(3.4, 1, () => { let p = 0; return (t) => { p += (f * (1 + 1.6 * Math.exp(-t / 0.018))) / SR; const s = Math.sin(TAU * p); return Math.tanh((br ? 2.5 : 1.8) * (s + 0.12 * Math.sin(2 * TAU * p))) * Math.exp(-Math.max(0, t - 0.15) / away); }; }); },
    logd(m, br) { const f = mtof(m); return shot(1.5, 1, () => { let p = 0; return (t) => { p += (f * (1 + 0.55 * Math.exp(-t / 0.03))) / SR; return Math.tanh(1.9 * Math.sin(TAU * p + 1.1 * Math.exp(-t / 0.05) * Math.sin(TAU * p * 2)) + 0.25 * Math.sin(TAU * p * 3) * Math.exp(-t / 0.06)) * Math.exp(-t / 0.42); }; }); },
    /** A squelching acid line: one saw or square, a filter that nearly whistles, then distortion. */
    acid(m, br, q, r) {
      const f = mtof(m), top = (br ? 3400 : 1500) * q.open, tau = br ? 0.13 : 0.2;
      return shot(1.4, 1, () => { const a = osc(f, q.square, 0), l1 = lowpass(0.86), l2 = lowpass(0.2); return (t) => { const fc = 160 + f * 1.1 + top * Math.exp(-t / tau); return Math.tanh(2.6 * l2(l1(a(1) * 0.7, fc), fc * 1.6)) * (0.35 + 0.65 * Math.exp(-t / 0.28)); }; });
    },
    /** Overdriven bass: a growl on top, with the lowest octave kept clean so that it still carries. */
    dbass(m, br, q, r) {
      const f = mtof(m), top = br ? 2600 : 1500;
      return shot(4, 1, () => { const a = osc(f, false, 0), b = osc(f * 1.006, true, 0.4), pre = lowpass(0.25), post = lowpass(0.15); let l = 0; return (t) => { const x = Math.tanh((br ? 5 : 3.4) * pre(a(1) * 0.6 + b(1) * 0.4, 300 + top * q.open * (0.5 + 0.5 * Math.exp(-t / 0.18)))), y = post(x, 2300 + (br ? 1500 : 0)); l += 0.012 * (y - l); return ((y - l) * 0.62 + 0.75 * Math.sin(TAU * f * t)) * (0.78 + 0.22 * Math.exp(-t / 0.25)); }; });
    },
    // ---- keys and leads
    /** Overdriven synth lead: detuned saws pushed until they sing. */
    dlead(m, br, q, r) {
      const f = mtof(m);
      return shot(2.6, 2, (c) => { const v = [-9, 0, 8].map((d) => osc(f * Math.pow(2, (d * (c ? 1.25 : -1)) / 1200), false, r.float())), sub = osc(f / 2, true, 0.1), lp = lowpass(0.2); return (t) => { const vib = 1 + 0.006 * Math.min(1, Math.max(0, t - 0.25) / 0.3) * Math.sin(TAU * 5.6 * t) - 0.05 * Math.exp(-t / 0.02); let x = 0; for (const o of v) x += o(vib); return lp(Math.tanh(2.2 * (x * 0.36 + 0.22 * sub(vib))), 1800 + 4600 * q.open * (0.55 + 0.45 * Math.exp(-t / 0.3))) * (0.7 + 0.3 * Math.exp(-t / 0.3)); }; });
    },
    /** Rave stab: a hard, short synth note that drops in pitch as it starts. */
    rave(m, br, q, r) {
      const f = mtof(m), top = [1800, 3200, 5200][br] || 3200;
      return shot(0.9, 2, (c) => { const v = [-12, 0, 11].map((d) => osc(f * Math.pow(2, (d * (c ? 1.3 : -1)) / 1200), false, r.float())), p = osc(f, true, r.float()), lp = lowpass(0.42); return (t) => { const b = 1 + 0.06 * Math.exp(-t / 0.025); let x = 0; for (const o of v) x += o(b); return Math.tanh(1.5 * lp(x * 0.3 + p(b) * 0.25, 260 + f * 0.6 + top * Math.exp(-t / 0.14))) * Math.exp(-t / 0.26); }; });
    },
    splk(m, br, q, r) { const f = mtof(m), dt = [-13, -7, 0, 6, 12], top = [1500, 3400, 7000][br]; return shot(1.1, 2, (c) => { const v = dt.map((d) => osc(f * Math.pow(2, (d * (c ? 1.2 : -1)) / 1200), false, r.float())), lp = lowpass(0.25); return (t) => { let x = 0; for (const o of v) x += o(1); return lp(x * 0.3, 200 + f * 0.4 + top * Math.exp(-t / (0.1 + q.pluck * 0.5))) * Math.exp(-t / 0.34); }; }); },
    pluck(m, br, q, r) { const f = mtof(m); return shot(1.2, 2, (c) => { const a = osc(f * (c ? 1.003 : 0.997), q.square, r.float()), lp = lowpass(0.45); return (t) => (lp(a(1), 300 + f + 4200 * q.open * Math.exp(-t / 0.08)) * 0.8 + 0.4 * Math.sin(TAU * f * t)) * Math.exp(-t / 0.3); }); },
    fme(m, br, q) { const f = mtof(m), hi = Math.min(1, 330 / f), ix = [0.7, 1.2, 1.9][br] * hi; return shot(3, 2, (c) => { const d = c ? 1.0011 : 0.9989; return (t) => (Math.sin(TAU * f * d * t + ix * Math.exp(-t / 0.7) * Math.sin(TAU * f * t)) + 0.32 * hi * Math.exp(-t / 0.09) * Math.sin(TAU * f * 14 * t) + 0.35 * Math.sin(TAU * f * d * t + 0.4 * Math.sin(TAU * f * 2 * t))) * Math.exp(-t / (1.1 * Math.pow(hi, 0.4))) * (1 + 0.08 * Math.sin(TAU * 4.6 * t + (c ? Math.PI : 0))); }); },
    chip(m, br, q) { const f = mtof(m), w = q.square ? 0.25 : 0.5; return shot(1.6, 1, () => { const a = osc(f, false, 0), b = osc(f, false, w); return (t) => { const v = 1 + (t > 0.18 ? 0.006 * Math.sin(TAU * 6 * t) : 0); return (a(v) - b(v)) * (0.45 + 0.55 * Math.exp(-t / 0.12)) * Math.exp(-t / 1.1); }; }); },
    vox(m, br, q, r) { // a sung syllable: a buzzing voice through three moving formants
      const f = mtof(m), up = f > 330 ? 1.14 : 1, A = q.ooh ? [[420, 90], [900, 110], [2500, 200]] : [[760, 100], [1250, 120], [2700, 220]], Z = q.ooh ? [[640, 100], [1150, 120], [2600, 220]] : [[480, 90], [900, 110], [2550, 200]];
      return shot(1.7, 2, (c) => {
        const o = osc(f, false, r.float()), o2 = osc(f * 1.004, false, r.float()), st = [[0, 0], [0, 0], [0, 0]], lv = [1, 0.6, 0.22]; let air = 0;
        return (t) => {
          const vib = 1 + 0.007 * Math.min(1, Math.max(0, t - 0.22) / 0.25) * Math.sin(TAU * 5.4 * t) - 0.035 * Math.exp(-t / 0.035);
          const n = r.float() * 2 - 1; air += 0.4 * (n - air);
          const x = (c ? o2(vib) : o(vib)) * 0.7 + (n - air) * 0.12, k = Math.min(1, t / 0.28); let y = 0;
          for (let i = 0; i < 3; i++) { const fc = (A[i][0] + (Z[i][0] - A[i][0]) * k) * up, g = Math.tan((Math.PI * fc) / SR), d = A[i][1] / fc, s = st[i], a1 = 1 / (1 + g * (g + d)), v3 = x - s[1], v1 = a1 * s[0] + g * a1 * v3, v2 = s[1] + g * v1; s[0] = 2 * v1 - s[0]; s[1] = 2 * v2 - s[1]; y += v1 * d * lv[i] * 5; }
          return y * Math.min(1, t / 0.03) * Math.exp(-Math.max(0, t - 0.35) / 0.4);
        };
      });
    },
    cow(m) { const f = mtof(m); return shot(0.7, 1, () => { const a = osc(f, true, 0), b = osc(f * 1.48, true, 0.2), lp = lowpass(0.5); let l = 0; return (t) => { const x = Math.tanh(1.6 * (a(1) + 0.8 * b(1))), y = lp(x, 3400); l += 0.05 * (y - l); return (y - l) * (0.6 * Math.exp(-t / 0.03) + 0.5 * Math.exp(-t / 0.19)); }; }); },
    rise(m, br, q, r) { const len = m / 10; return shot(len, 2, () => { const lp = lowpass(0.55); let l = 0; return (t) => { const p = t / len, x = r.float() * 2 - 1, y = lp(x, 300 * Math.pow(26, p)); l += 0.03 * (y - l); return (y - l) * Math.pow(p, 2.2); }; }); },
    // ---- drum machines
    k8(m, br, q) { return shot(0.9, 1, () => { let p = 0; return (t) => { p += (q.kick + 95 * Math.exp(-t / 0.022)) / SR; return Math.tanh(1.5 * Math.sin(TAU * p)) * Math.exp(-t / 0.22) + 0.1 * Math.exp(-t / 0.002); }; }); },
    k8s(m, br, q) { return shot(0.34, 1, () => { let p = 0; return (t) => { p += (q.kick + 6 + 230 * Math.exp(-t / 0.016)) / SR; return Math.tanh(2.2 * Math.sin(TAU * p)) * Math.exp(-t / 0.075) + 0.16 * Math.exp(-t / 0.002); }; }); },
    k9(m, br, q, r) { return shot(0.5, 1, () => { let p = 0; return (t) => { p += (q.kick + 2 + 210 * Math.exp(-t / 0.02) + 700 * Math.exp(-t / 0.003)) / SR; return Math.tanh(2 * Math.sin(TAU * p)) * Math.exp(-t / 0.13) + 0.22 * (r.float() * 2 - 1) * Math.exp(-t / 0.0025); }; }); },
    /** Hard kick: the click and the punch are driven into the wall. */
    khd(m, br, q, r) { const away = q.tight ? 0.07 * q.tight : 0.1; return shot(0.5, 1, () => { let p = 0; return (t) => { p += (q.kick + 3 + 250 * Math.exp(-t / 0.021) + 900 * Math.exp(-t / 0.0028)) / SR; return Math.tanh(5 * Math.sin(TAU * p)) * Math.exp(-Math.max(0, t - 0.045) / away) + 0.25 * (r.float() * 2 - 1) * Math.exp(-t / 0.002); }; }); },
    /** Hardstyle kick: the same, with a long distorted tail. */
    khs(m, br, q, r) { return shot(0.62, 1, () => { let p = 0; const lp = lowpass(0.3); return (t) => { p += (q.kick + 6 + 330 * Math.exp(-t / 0.03) + 1000 * Math.exp(-t / 0.003)) / SR; const x = Math.tanh(9 * (Math.sin(TAU * p) + 0.18 * Math.sin(2 * TAU * p))); return (0.72 * lp(x, 420 + 5200 * Math.exp(-t / 0.05)) + 0.45 * Math.sin(TAU * p)) * (t < 0.24 ? 1 : Math.exp(-(t - 0.24) / 0.045)) + 0.2 * (r.float() * 2 - 1) * Math.exp(-t / 0.002); }; }); },
    /** Tight, cracking snare for fast drums. */
    sdn(m, br, q, r) { return shot(0.34, 2, () => { let l = 0; return (t) => { const x = r.float() * 2 - 1, h = x - l; l += 0.3 * (x - l); return Math.tanh(1.7 * (0.75 * Math.sin(TAU * (196 * t + 1.3 * (1 - Math.exp(-t / 0.014)))) * Math.exp(-t / 0.055) + 0.3 * Math.sin(TAU * 342 * t) * Math.exp(-t / 0.03) + 0.55 * h * (0.75 * Math.exp(-t / 0.05) + 0.25 * Math.exp(-t / 0.14)))); }; }); },
    s8(m, br, q, r) { return shot(0.36, 2, () => { let l = 0; return (t) => { const x = r.float() * 2 - 1, h = x - l; l += 0.35 * (x - l); return 0.42 * h * Math.exp(-t / 0.075) + 0.55 * (Math.sin(TAU * 182 * t) + 0.6 * Math.sin(TAU * 331 * t)) * Math.exp(-t / 0.05); }; }); },
    s9(m, br, q, r) { return shot(0.42, 2, () => { const lp = lowpass(0.1); let l = 0; return (t) => { const x = r.float() * 2 - 1, h = x - l; l += 0.22 * (x - l); return lp(h, 9000) * 0.62 * Math.exp(-t / 0.095) + 0.62 * Math.sin(TAU * (188 * t + 1.1 * (1 - Math.exp(-t / 0.018)))) * Math.exp(-t / 0.07); }; }); },
    str(m, br, q, r) { return shot(0.3, 2, () => { let l = 0; return (t) => { const x = r.float() * 2 - 1, h = x - l; l += 0.45 * (x - l); return Math.tanh(1.5 * (0.6 * h * Math.exp(-t / 0.06) + 0.7 * Math.sin(TAU * (225 * t + 0.8 * (1 - Math.exp(-t / 0.012)))) * Math.exp(-t / 0.045))); }; }); },
    clp(m, br, q, r) { return shot(0.4, 2, () => { let a = 0, b = 0; return (t) => { const x = r.float() * 2 - 1; a += 0.42 * (x - a); b += 0.11 * (a - b); const e = t < 0.03 ? Math.exp(-((t % 0.0105) / 0.0035)) : Math.exp(-(t - 0.03) / 0.075); return (a - b) * e; }; }); },
    snp(m, br, q, r) { return shot(0.2, 2, () => { let a = 0, b = 0; return (t) => { const x = r.float() * 2 - 1; a += 0.32 * (x - a); b += 0.18 * (a - b); return (a - b) * (0.5 * Math.exp(-Math.pow((t - 0.004) / 0.002, 2)) + Math.exp(-Math.max(0, t - 0.011) / 0.02) * (t > 0.011 ? 1 : 0)) + 0.12 * Math.sin(TAU * 1700 * t) * Math.exp(-t / 0.012); }; }); },
    h8(m, br, q, r) { return metal(0.09, 0.02, 1.12, r); },
    h9(m, br, q, r) { return metal(0.12, 0.027, 1, r); },
    o9(m, br, q, r) { return metal(0.55, 0.15, 1, r); },
    rm() { return shot(0.08, 1, () => (t) => (Math.sin(TAU * 1720 * t) + 0.7 * Math.sin(TAU * 455 * t)) * Math.exp(-t / 0.011)); },
    tm9(m, br, q) { return shot(0.6, 1, () => { let p = 0; return (t) => { p += (98 + 70 * Math.exp(-t / 0.04)) / SR; return Math.tanh(1.4 * Math.sin(TAU * p)) * Math.exp(-t / 0.16); }; }); },
    // ---- drums with weight, for songs since version 7
    kbm(m, br, q, r) { return kick('kbm', m, br, q, r); },
    kpn(m, br, q, r) { return kick('kpn', m, br, q, r); },
    kun(m, br, q, r) { return kick('kun', m, br, q, r); },
    snb(m, br, q, r) { return snare(q.body, 0.07, 3900, 0.12, 1.25, r); },
    snc(m, br, q, r) { return snare(q.body * 1.1, 0.054, 5400, 0.1, 1.7, r); },
    /** Claps with hands behind them: the middle of the sound, a little palm, and a room that closes quickly. */
    cpb(m, br, q, r) {
      const at = [0, 0.0095, 0.021, 0.031].map((x) => x * q.loose), hiss = crowd(r, 0.42, 0.45);
      return shot(0.42, 2, (c) => { const lo = lowpass(0.1), hi = lowpass(0.1), last = at[3]; return (t, i) => { const x = hiss(c, i), y = lo(x, 3300), z = y - hi(y, 620); let e = 0; for (const a of at) if (t >= a) e = Math.exp(-(t - a) / (a === last ? 0.03 : 0.0042)); if (t > last) e = 0.66 * e + 0.34 * Math.exp(-(t - last) / 0.095); return z * e + 0.1 * Math.sin(TAU * 215 * t) * Math.exp(-t / 0.03); }; });
    },
    /** Rim: the stick on wood, not a beep. */
    rmb(m, br, q, r) { const k = q.rim * (br ? 1.02 : 1); return shot(0.16, 1, () => { const lp = lowpass(0.1); return (t) => lp(Math.tanh(1.3 * (0.42 * Math.sin(TAU * 208 * k * t) * Math.exp(-t / 0.026) + Math.sin(TAU * 437 * k * t) * Math.exp(-t / 0.017) + 0.6 * Math.sin(TAU * 829 * k * t + 0.6) * Math.exp(-t / 0.011) + 0.22 * Math.sin(TAU * 1640 * k * t) * Math.exp(-t / 0.0055) + 0.25 * (r.float() * 2 - 1) * Math.exp(-t / 0.002))), 4800); }); },
    h7(m, br, q, r) { return metal(br ? 0.075 : 0.12, br ? 0.017 : 0.025, q.tight ? q.hat : 0.95, r, 0.35); },
    o7(m, br, q, r) { return metal(0.5, 0.13, q.tight ? q.hat : 0.95, r, 0.4); },
    /** Shekere: beads that swing out and land on a gourd. */
    skr(m, br, q, r) {
      const hiss = crowd(r, 0.2, 0.4), land = [0.017, 0.024, 0.012][br] || 0.017, ring = [0.03, 0.02, 0.014][br] || 0.03;
      return shot(0.2, 2, (c) => { const lo = lowpass(0.2), hi = lowpass(0.1); return (t, i) => { const y = lo(hiss(c, i), 6200), z = y - hi(y, 1900); return z * (t < land ? 0.3 * Math.pow(t / land, 2) : Math.exp(-(t - land) / ring)) + (t < land ? 0 : 0.12 * Math.sin(TAU * 410 * (t - land)) * Math.exp(-(t - land) / 0.012)); }; });
    },
    /** Talking drum: the strings are squeezed while the skin still sounds, so the note bends. br: 0 up, 1 down, 2 stays. */
    tkd(m, br, q, r) {
      const f = mtof(m), way = [[0.78, 1.16, 0.05], [1.2, 0.8, 0.07], [1.03, 1, 0.03]][br] || [1, 1, 0.05];
      return shot(0.6, 1, () => { let p = 0; const lp = lowpass(0.1); return (t) => { const b = way[1] + (way[0] - way[1]) * Math.exp(-t / way[2]); p += (f * b) / SR; return lp(Math.tanh(1.4 * (Math.sin(TAU * p) + 0.42 * Math.sin(TAU * p * 1.94) * Math.exp(-t / 0.06) + 0.2 * Math.sin(TAU * p * 2.9) * Math.exp(-t / 0.03))) * Math.exp(-t / 0.15) + 0.3 * (r.float() * 2 - 1) * Math.exp(-t / 0.004), 3600); }; });
    },
  };
  /* A kick you feel. Measured on finished Afrobeats and hip-hop records: it arrives a little later than a click would, falls from about
     95 to 50 Hz, is 20 dB down after a sixth of a second so that there is room for the next one, and the click is 26 dB below the boom.
     ring, hold: how long the boom lasts and stays up (s); thump: the part felt in the chest; knock: the beater; fall, tau: how far the pitch falls (Hz) and how fast. */
  const KICKS = {
    kbm: { ring: 0.082, hold: 0.05, thump: 0.62, knock: 0.15, fall: 58, tau: 0.036, drive: 1.9 }, // deep and round
    kpn: { ring: 0.058, hold: 0.036, thump: 0.8, knock: 0.24, fall: 88, tau: 0.026, drive: 2.1 }, // tighter, for four on the floor
    kun: { ring: 0.07, hold: 0.034, thump: 0.12, knock: 0, fall: 34, tau: 0.03, drive: 1.2 }, // goes underneath a recorded kick drum
  };
  /** br: 0 an accent, 1 and 2 the lighter strokes in between, which are never quite the same. */
  function kick(id, m, br, q, r) {
    const o = KICKS[id], f = mtof(m), k = [1, 0.95, 1.05][br] || 1, ring = o.ring * q.boom * (br ? 0.9 : 1) * (q.tight || 1), hold = o.hold * (q.tight || 1), knock = o.knock * (br ? 0.6 : 1);
    return shot(hold + ring * 6.5, 1, () => {
      let p = 0, p2 = 0; const lp = lowpass(0.1), tick = lowpass(0.1);
      return (t) => {
        p += (f + o.fall * k * Math.exp(-t / o.tau)) / SR; p2 += (f * 2.05 + 70 * Math.exp(-t / 0.014)) / SR;
        const up = t < 0.007 ? Math.sin((Math.PI / 2) * (t / 0.007)) : 1, x = Math.sin(TAU * p) * up * Math.exp(-Math.max(0, t - hold) / ring) + o.thump * k * Math.sin(TAU * p2) * Math.exp(-t / 0.042);
        return lp(Math.tanh(o.drive * x), 2600) + knock * tick(r.float() * 2 - 1, 2400) * Math.exp(-t / 0.0045) * 2.2;
      };
    });
  }
  /** Noise for two ears: mostly the same in both, so that it sits in the middle. apart: how much each ear has of its own. */
  function crowd(r, sec, apart) {
    const n = Math.floor(sec * SR), all = [0, 1, 2].map(() => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r.float() * 2 - 1; return d; });
    return (c, i) => all[2][i] + apart * all[c][i];
  }
  /** Snare with a body: the drum itself for as long as the wires, and wires that are not all hiss. open: how bright they are (Hz), much: how loud. */
  function snare(f, body, open, ring, much, r) {
    const hiss = crowd(r, 0.46, 0.45);
    return shot(0.46, 2, (c) => {
      const lo = lowpass(0.1), hi = lowpass(0.1), chest = lowpass(0.2);
      return (t, i) => {
        const x = hiss(c, i), y = lo(x, open * (0.75 + 0.5 * Math.exp(-t / 0.03))), wires = y - hi(y, 850), low = chest(x, 520);
        return Math.tanh(1.35 * (0.95 * Math.sin(TAU * (f * t + 1.0 * (1 - Math.exp(-t / 0.017)))) * Math.exp(-t / body) + 0.36 * Math.sin(TAU * f * 1.62 * t) * Math.exp(-t / (body * 0.55)) + 0.5 * low * Math.exp(-t / 0.05) + much * wires * (0.55 * Math.exp(-t / 0.045) + 0.45 * Math.exp(-t / ring))));
      };
    });
  }
  /** Hi-hat: six clashing squares plus noise, high-passed. apart: how different the two ears are (as different as can be, if not said). */
  function metal(len, tau, k, r, apart) {
    if (apart != null) { // the same metal in both ears, the noise a little apart: in the middle, and without the sting above 9 kHz
      const ph = [0, 1, 2, 3, 4, 5].map(() => r.float()), hiss = crowd(r, len, apart);
      return shot(len, 2, (c) => { const o = [2050, 3040, 3695, 5220, 5400, 8000].map((f, i) => osc(f * k, true, (ph[i] + (c ? apart * 0.3 : 0)) % 1)), top = lowpass(0.1); let a = 0, b = 0; return (t, i) => { let x = 0; for (const z of o) x += z(1); x = top(x * 0.09 + hiss(c, i) * 0.5, 10500); a += 0.55 * (x - a); const h = x - a; b += 0.55 * (h - b); return (h - b) * Math.exp(-t / tau); }; });
    }
    return shot(len, 2, () => { const o = [2050, 3040, 3695, 5220, 5400, 8000].map((f) => osc(f * k, true, r.float())); let a = 0, b = 0; return (t) => { let x = 0; for (const z of o) x += z(1); x = x * 0.09 + (r.float() * 2 - 1) * 0.6; a += 0.62 * (x - a); const h = x - a; b += 0.62 * (h - b); return (h - b) * Math.exp(-t / tau); }; });
  }

  /** This track's own synth settings. */
  function recipe(song) {
    if (song.made.recipe) return song.made.recipe;
    const r = new RNG(song.sig.seed, 'synths');
    return (song.made.recipe = {
      full: !!song.fine, heavy: !!song.heavy, tight: song.clear ? song.tight || 1 : 0, slope: r.range(0.9, 1.5), hollow: r.chance(0.35), cut: r.range(900, 2600), wide: r.range(16, 34), ooh: r.chance(0.5), lead: r.range(1.1, 1.9), square: r.chance(0.4),
      open: r.range(0.7, 1.35), res: r.range(0.3, 0.78), detune: r.range(5, 14), pluck: r.range(0.09, 0.24), kick: r.range(44, 54), tick: r.range(2100, 3900),
      body: r.range(172, 204), loose: r.range(0.85, 1.25), rim: r.range(0.92, 1.12), boom: r.range(0.85, 1.25), hat: r.range(0.86, 1.03),
    });
  }
  const isLoop = (inst) => !!LOOPS[inst];
  const ONE = new Set(['k8', 'k8s', 'k9', 'khd', 'khs', 'sdn', 's8', 's9', 'str', 'clp', 'snp', 'h8', 'h9', 'o9', 'rm', 'tm9', 'snb', 'snc', 'cpb', 'o7']);
  const keyOf = (ev) => (ONE.has(ev.inst) ? ev.inst : isLoop(ev.inst) ? ev.inst + Math.round(ev.m / 3) * 3 : ev.inst + (ev.m || 0) + '/' + (ev.br || 0));
  function make(song, ev) {
    const q = recipe(song), key = keyOf(ev), r = new RNG(song.sig.seed, 'syn' + key);
    if (isLoop(ev.inst)) { const n = Math.round(ev.m / 3) * 3; return { n, l: 0, ls: 0, le: LOOP / SR, syn: { buf: LOOPS[ev.inst](n, q, r), off: 0 } }; }
    return { n: ev.m || 0, syn: { buf: SHOTS[ev.inst](ev.m || 0, ev.br || 0, q, r), off: 0 } };
  }
  MG.cineSynth = { has: (inst) => !!(LOOPS[inst] || SHOTS[inst]), isLoop, keyOf, make };
})();
