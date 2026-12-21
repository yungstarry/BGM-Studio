/* Sample synthesis: every drum and acoustic-style instrument is computed from scratch (no recordings). */
(function () {
  'use strict';
  const MG = window.MG;
  const { RNG } = MG;
  const mtof = MG.T.mtof;
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  class Biquad {
    constructor(type, f, q, sr) {
      const w = (TAU * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), sn = Math.sin(w), a = sn / (2 * q);
      let b0, b1, b2;
      if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; }
      else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; }
      else { b0 = a; b1 = 0; b2 = -a; }
      const a0 = 1 + a;
      this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * cs) / a0; this.a2 = (1 - a) / a0;
      this.x1 = this.x2 = this.y1 = this.y2 = 0;
    }
    p(x) {
      const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
      return y;
    }
  }
  const filt = (a, type, f, q, sr) => { const b = new Biquad(type, f, q, sr); for (let i = 0; i < a.length; i++) a[i] = b.p(a[i]); return a; };

  function norm(a, peak = 0.9) {
    let m = 0;
    for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) m = v; }
    if (m > 0) { const g = peak / m; for (let i = 0; i < a.length; i++) a[i] *= g; }
    return a;
  }
  function fadeOut(a, sr, sec) {
    const n = Math.min(a.length, Math.floor(sr * sec));
    for (let i = 0; i < n; i++) a[a.length - 1 - i] *= i / n;
    return a;
  }
  function attack(a, sr, sec) {
    const n = Math.min(a.length, Math.floor(sr * sec));
    for (let i = 0; i < n; i++) a[i] *= i / n;
    return a;
  }

  /** Sum of decaying sine partials using a cheap recursive oscillator. */
  function additive(sr, len, parts) {
    const out = new Float32Array(len);
    for (const p of parts) {
      if (p.f >= sr * 0.45 || p.a <= 0) continue;
      const w = (TAU * p.f) / sr, c = Math.cos(w), s = Math.sin(w);
      let re = 1, im = 0;
      const mix2 = p.mix2 || 0;
      let e1 = p.a * (1 - mix2), e2 = p.a * mix2;
      const d1 = Math.exp(-1 / (sr * p.tau1)), d2 = p.tau2 ? Math.exp(-1 / (sr * p.tau2)) : 0;
      for (let i = 0; i < len; i++) {
        const nre = re * c - im * s;
        im = re * s + im * c;
        re = nre;
        out[i] += (e1 + e2) * im;
        e1 *= d1; e2 *= d2;
        if (e1 + e2 < 1e-5) break;
      }
    }
    return out;
  }

  // ------------------------------------------------------------- drums
  const D = {
    kick(sr, rnd, p) {
      const len = Math.floor(sr * p.decay * 1.3);
      const out = new Float32Array(len);
      const hp = new Biquad('hp', 1800, 0.7, sr);
      const tau = p.decay / 4.5;
      let ph = 0;
      const td = Math.tanh(p.drive);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const f = p.f1 + (p.f0 - p.f1) * Math.exp(-t / p.pd);
        ph += (TAU * f) / sr;
        const env = Math.exp(-t / tau) * Math.min(1, t / 0.0012);
        let s = Math.tanh(Math.sin(ph) * env * p.drive) / td;
        s += hp.p(rnd.float() * 2 - 1) * Math.exp(-t / 0.004) * p.click;
        out[i] = s;
      }
      if (p.lp) filt(out, 'lp', p.lp, 0.7, sr);
      return norm(fadeOut(out, sr, 0.03), 1);
    },
    snare(sr, rnd, p) {
      const len = Math.floor(sr * p.decay * 1.5);
      const out = new Float32Array(len);
      const hp = new Biquad('hp', p.hp, 0.7, sr), lp = new Biquad('lp', p.lp, 0.7, sr);
      let ph1 = 0, ph2 = 0;
      const tau = p.decay / 4.5;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const f = p.tone * (1 + 0.6 * Math.exp(-t / 0.008));
        ph1 += (TAU * f) / sr; ph2 += (TAU * f * 1.62) / sr;
        const tone = (Math.sin(ph1) + 0.5 * Math.sin(ph2)) * Math.exp(-t / 0.045) * p.mix;
        const nz = lp.p(hp.p(rnd.float() * 2 - 1)) * Math.exp(-t / tau) * (1 - p.mix * 0.5);
        out[i] = (tone + nz * 1.6) * Math.min(1, t / 0.0008);
      }
      return norm(fadeOut(out, sr, 0.02), 1);
    },
    clap(sr, rnd, p) {
      const len = Math.floor(sr * 0.4);
      const out = new Float32Array(len);
      const bp = new Biquad('bp', p.f, 1.2, sr), hp = new Biquad('hp', 600, 0.7, sr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        let env = 0;
        for (let k = 0; k < 3; k++) { const tk = t - k * 0.0105; if (tk >= 0) env += Math.exp(-tk / 0.0035); }
        if (t > 0.021) env += 0.9 * Math.exp(-(t - 0.021) / (p.decay / 4));
        out[i] = hp.p(bp.p(rnd.float() * 2 - 1)) * env;
      }
      return norm(fadeOut(out, sr, 0.05), 1);
    },
    snap(sr, rnd) {
      const len = Math.floor(sr * 0.15);
      const out = new Float32Array(len);
      const bp = new Biquad('bp', 2300, 2, sr);
      let ph = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        ph += (TAU * 1800) / sr;
        out[i] = bp.p(rnd.float() * 2 - 1) * Math.exp(-t / 0.014) * 1.4 + Math.sin(ph) * Math.exp(-t / 0.004) * 0.3;
      }
      return norm(out, 1);
    },
    metal(sr, rnd, len, tune, decayFn, noiseAmt, hpF, lpF) {
      const out = new Float32Array(len);
      const fr = [205.3, 304.4, 369.6, 522.7, 540, 800].map((f) => f * tune);
      const ph = new Float64Array(6);
      const hp = new Biquad('hp', hpF, 0.7, sr), hp2 = new Biquad('hp', hpF, 0.7, sr);
      const lp = lpF ? new Biquad('lp', lpF, 0.7, sr) : null;
      for (let i = 0; i < len; i++) {
        let m = 0;
        for (let k = 0; k < 6; k++) { ph[k] += fr[k] / sr; m += ph[k] % 1 < 0.5 ? 1 : -1; }
        let s = m * 0.12 + (rnd.float() * 2 - 1) * noiseAmt;
        s = hp2.p(hp.p(s));
        if (lp) s = lp.p(s);
        out[i] = s * decayFn(i / sr);
      }
      return out;
    },
    hat(sr, rnd, p, open) {
      const dec = open ? p.open : p.closed;
      const len = Math.floor(sr * dec * 1.3);
      const tau = dec / 4.5;
      const out = D.metal(sr, rnd, len, 1.65, (t) => Math.exp(-t / tau) * Math.min(1, t / 0.0005), 0.7, 7000, p.lp);
      return norm(fadeOut(out, sr, 0.01), 1);
    },
    shaker(sr, rnd) {
      const len = Math.floor(sr * 0.12);
      const out = new Float32Array(len);
      const bp = new Biquad('bp', 6500, 1.1, sr), hp = new Biquad('hp', 3000, 0.7, sr);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = t < 0.014 ? t / 0.014 : Math.exp(-(t - 0.014) / 0.025);
        out[i] = hp.p(bp.p(rnd.float() * 2 - 1)) * env;
      }
      return norm(out, 1);
    },
    tamb(sr, rnd) {
      const len = Math.floor(sr * 0.25);
      const out = D.metal(sr, rnd, len, 4.1, (t) => (t < 0.004 ? t / 0.004 : Math.exp(-(t - 0.004) / 0.05)), 0.9, 6000, 0);
      return norm(fadeOut(out, sr, 0.02), 1);
    },
    rim(sr, rnd) {
      const len = Math.floor(sr * 0.08);
      const out = new Float32Array(len);
      const bp = new Biquad('bp', 3200, 2.5, sr);
      let ph = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        ph += (TAU * 520) / sr;
        out[i] = bp.p(rnd.float() * 2 - 1) * Math.exp(-t / 0.005) + Math.sin(ph) * Math.exp(-t / 0.012) * 0.6;
      }
      return norm(out, 1);
    },
    block(sr, rnd) {
      const len = Math.floor(sr * 0.12);
      const out = new Float32Array(len);
      let p1 = 0, p2 = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        p1 += (TAU * 1150 * (1 + 0.1 * Math.exp(-t / 0.004))) / sr;
        p2 += (TAU * 1690) / sr;
        out[i] = (Math.sin(p1) * Math.exp(-t / 0.018) + 0.5 * Math.sin(p2) * Math.exp(-t / 0.008)) * Math.min(1, t / 0.0005) + (rnd.float() - 0.5) * Math.exp(-t / 0.002) * 0.4;
      }
      return norm(out, 1);
    },
    drumTom(sr, rnd, f0, decay, drive, noise) {
      const len = Math.floor(sr * decay * 1.4);
      const out = new Float32Array(len);
      const lp = new Biquad('lp', f0 * 5, 0.7, sr);
      let ph = 0;
      const tau = decay / 4.5;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const f = f0 * (1 + 0.45 * Math.exp(-t / 0.05));
        ph += (TAU * f) / sr;
        let s = Math.tanh(Math.sin(ph) * Math.exp(-t / tau) * drive) / Math.tanh(drive);
        s += lp.p(rnd.float() * 2 - 1) * Math.exp(-t / 0.03) * noise;
        out[i] = s * Math.min(1, t / 0.001);
      }
      return norm(fadeOut(out, sr, 0.05), 1);
    },
    crash(sr, rnd) {
      const len = Math.floor(sr * 2.6);
      const out = D.metal(sr, rnd, len, 3.3, (t) => Math.min(1, t / 0.002) * (0.55 * Math.exp(-t / 0.12) + 0.45 * Math.exp(-t / 0.75)), 1.1, 4200, 0);
      filt(out, 'lp', 12000, 0.7, sr);
      return norm(fadeOut(out, sr, 0.3), 1);
    },
    impact(sr, rnd) {
      const len = Math.floor(sr * 3);
      const out = new Float32Array(len);
      const lp = new Biquad('lp', 180, 0.7, sr), bp = new Biquad('bp', 900, 0.8, sr);
      let ph = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const f = 30 + 34 * Math.exp(-t / 0.25);
        ph += (TAU * f) / sr;
        let s = Math.tanh(Math.sin(ph) * Math.exp(-t / 0.7) * 1.8);
        s += lp.p(rnd.float() * 2 - 1) * Math.exp(-t / 0.35) * 1.2;
        s += bp.p(rnd.float() * 2 - 1) * Math.exp(-t / 0.08) * 0.5;
        out[i] = s * Math.min(1, t / 0.002);
      }
      return norm(fadeOut(out, sr, 0.5), 1);
    },
    vinyl(sr, rnd) {
      const len = Math.floor(sr * 4);
      const out = new Float32Array(len);
      const lp = new Biquad('lp', 3000, 0.7, sr), hp = new Biquad('hp', 700, 0.7, sr);
      for (let i = 0; i < len; i++) out[i] = lp.p(rnd.float() * 2 - 1) * 0.06;
      const clicks = Math.floor(4 * 18);
      for (let k = 0; k < clicks; k++) {
        const pos = Math.floor(rnd.float() * (len - 40));
        const a = (rnd.float() < 0.15 ? 0.8 : 0.3) * (rnd.float() + 0.2) * (rnd.float() < 0.5 ? -1 : 1);
        for (let j = 0; j < 30; j++) out[pos + j] += a * Math.exp(-j / 3) * (j % 2 ? -0.6 : 1);
      }
      for (let i = 0; i < len; i++) out[i] = hp.p(out[i]) + out[i] * 0.15;
      // crossfade ends so the loop is seamless
      const xf = Math.floor(sr * 0.05);
      for (let i = 0; i < xf; i++) { const g = i / xf; out[i] = out[i] * g + out[len - xf + i] * (1 - g); }
      return norm(out.subarray(0, len - xf), 0.9);
    },
  };

  const KIT_SOUND = {
    pop: { kick: { f0: 170, f1: 52, pd: 0.035, decay: 0.45, click: 0.35, drive: 1.8 }, snare: { tone: 195, decay: 0.2, hp: 1500, lp: 9500, mix: 0.4 }, clap: { f: 1300, decay: 0.22 }, hat: { closed: 0.05, open: 0.32 } },
    corporate: { kick: { f0: 160, f1: 50, pd: 0.035, decay: 0.42, click: 0.25, drive: 1.4 }, snare: { tone: 200, decay: 0.18, hp: 1500, lp: 9000, mix: 0.35 }, clap: { f: 1250, decay: 0.2 }, hat: { closed: 0.045, open: 0.28 } },
    tropical: { kick: { f0: 150, f1: 50, pd: 0.04, decay: 0.42, click: 0.2, drive: 1.3 }, snare: { tone: 210, decay: 0.16, hp: 1800, lp: 9000, mix: 0.35 }, clap: { f: 1400, decay: 0.2 }, hat: { closed: 0.04, open: 0.22 } },
    boombap: { kick: { f0: 125, f1: 47, pd: 0.05, decay: 0.5, click: 0.3, drive: 2.4, lp: 3500 }, snare: { tone: 175, decay: 0.24, hp: 900, lp: 6000, mix: 0.5 }, clap: { f: 1100, decay: 0.22 }, hat: { closed: 0.045, open: 0.3, lp: 8500 } },
    trap: { kick: { f0: 185, f1: 50, pd: 0.03, decay: 0.38, click: 0.5, drive: 2.6 }, snare: { tone: 190, decay: 0.2, hp: 1200, lp: 9000, mix: 0.4 }, clap: { f: 1200, decay: 0.3 }, hat: { closed: 0.035, open: 0.35 } },
    epic: { kick: { f0: 115, f1: 40, pd: 0.06, decay: 0.7, click: 0.2, drive: 2.2 }, snare: { tone: 165, decay: 0.38, hp: 700, lp: 7500, mix: 0.55 }, clap: { f: 1100, decay: 0.3 }, hat: { closed: 0.05, open: 0.3 } },
    cine: { kick: { f0: 110, f1: 42, pd: 0.06, decay: 0.65, click: 0.12, drive: 1.6 }, snare: { tone: 170, decay: 0.32, hp: 800, lp: 7000, mix: 0.5 }, clap: { f: 1100, decay: 0.3 }, hat: { closed: 0.05, open: 0.3 } },
    launch: { kick: { f0: 210, f1: 48, pd: 0.028, decay: 0.5, click: 0.5, drive: 2.8 }, snare: { tone: 200, decay: 0.22, hp: 1300, lp: 10000, mix: 0.4 }, clap: { f: 1300, decay: 0.28 }, hat: { closed: 0.04, open: 0.3 } },
    suspense: { kick: { f0: 92, f1: 38, pd: 0.07, decay: 0.6, click: 0.06, drive: 1.6 }, snare: { tone: 160, decay: 0.35, hp: 700, lp: 6500, mix: 0.55 }, clap: { f: 1000, decay: 0.3 }, hat: { closed: 0.04, open: 0.3 } },
  };

  // ------------------------------------------------------------- tonal instruments
  const TONE = {
    piano(sr, rnd, midi, hard) {
      const f = mtof(midi);
      const dur = clamp(4.4 - (midi - 40) * 0.05, 1.4, 4.4);
      const len = Math.floor(sr * dur);
      const B = 0.00012;
      const tauBase = clamp(1.9 - (midi - 48) * 0.028, 0.35, 2.4);
      const parts = [];
      const maxF = hard ? 10000 : 6000;
      for (let n = 1; n <= (hard ? 18 : 12); n++) {
        const fn = n * f * Math.sqrt(1 + B * n * n);
        if (fn > maxF) break;
        const a = (1 / Math.pow(n, hard ? 0.95 : 1.35)) * (0.3 + 0.7 * Math.abs(Math.sin(Math.PI * n * 0.13)));
        const tau2 = tauBase / (1 + (n - 1) * 0.28);
        parts.push({ f: fn, a, tau1: tau2 * 0.16, tau2, mix2: 0.38 });
        if (n <= 6) parts.push({ f: fn * 1.0009, a: a * 0.6, tau1: tau2 * 0.16, tau2: tau2 * 1.1, mix2: 0.38 });
      }
      const out = additive(sr, len, parts);
      const lp = new Biquad('lp', hard ? 3000 : 1800, 0.7, sr);
      for (let i = 0; i < Math.min(len, sr * 0.03); i++) out[i] += lp.p(rnd.float() * 2 - 1) * Math.exp(-i / sr / 0.005) * (hard ? 0.12 : 0.06);
      attack(out, sr, 0.0015);
      return norm(fadeOut(out, sr, 0.2), 0.9);
    },
    ep(sr, rnd, midi, hard) {
      const f = mtof(midi);
      const dur = clamp(3.2 - (midi - 48) * 0.035, 1.2, 3.4);
      const len = Math.floor(sr * dur);
      const out = new Float32Array(len);
      const tau = clamp(1.5 - (midi - 55) * 0.02, 0.5, 2);
      const I0 = hard ? 2.0 : 1.1;
      let pc = 0, pm = 0, pt = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        pc += (TAU * f) / sr; pm += (TAU * f) / sr; pt += (TAU * f * 14) / sr;
        const idx = I0 * Math.exp(-t / 0.22) + 0.25;
        const car = Math.sin(pc + idx * Math.sin(pm));
        const tine = Math.sin(pt) * Math.exp(-t / 0.015) * (hard ? 0.22 : 0.1);
        out[i] = (car * 0.85 * Math.exp(-t / tau) + tine) * Math.min(1, t / 0.002);
      }
      return norm(fadeOut(out, sr, 0.2), 0.9);
    },
    ks(sr, rnd, midi, p) {
      // Karplus-Strong plucked string, then pitch-corrected with playbackRate
      const f = mtof(midi);
      const P = sr / f;
      const N = Math.max(4, Math.floor(P - 0.5));
      const rate = f / (sr / (N + 0.5));
      const len = Math.floor(sr * p.len);
      const out = new Float32Array(len);
      const exc = new Float32Array(N);
      let lp = 0;
      const a = 0.12 + 0.88 * p.bright;
      for (let i = 0; i < N; i++) { lp += a * (rnd.float() * 2 - 1 - lp); exc[i] = lp; }
      const d = Math.max(1, Math.round(N * p.pos));
      for (let i = N - 1; i >= d; i--) exc[i] -= exc[i - d];
      let mean = 0;
      for (let i = 0; i < N; i++) mean += exc[i];
      mean /= N;
      for (let i = 0; i < N; i++) exc[i] -= mean;
      const g = Math.pow(10, -3 / (p.t60 * (sr / (N + 0.5))));
      for (let n = 0; n < len; n++) {
        const x = n < N ? exc[n] : 0;
        const y1 = n - N >= 0 ? out[n - N] : 0;
        const y2 = n - N - 1 >= 0 ? out[n - N - 1] : 0;
        out[n] = x + g * 0.5 * (y1 + y2);
      }
      if (p.body) {
        const b1 = new Biquad('bp', 110, 2.5, sr), b2 = new Biquad('bp', 230, 2.5, sr);
        for (let i = 0; i < len; i++) out[i] += b1.p(out[i]) * 0.35 + b2.p(out[i]) * 0.25;
      }
      if (p.lp) filt(out, 'lp', p.lp, 0.7, sr);
      attack(out, sr, 0.0008);
      return { data: norm(fadeOut(out, sr, 0.15), 0.9), rate };
    },
    marimba(sr, rnd, midi) {
      const f = mtof(midi);
      const tau = clamp(0.5 - (midi - 60) * 0.008, 0.18, 0.9);
      const len = Math.floor(sr * tau * 6);
      const out = additive(sr, len, [
        { f, a: 1, tau1: tau },
        { f: f * 3.93, a: 0.3, tau1: tau * 0.22 },
        { f: f * 9.2, a: 0.1, tau1: tau * 0.08 },
      ]);
      const bp = new Biquad('bp', 2500, 1, sr);
      for (let i = 0; i < Math.min(len, 400); i++) out[i] += bp.p(rnd.float() * 2 - 1) * Math.exp(-i / sr / 0.002) * 0.3;
      attack(out, sr, 0.001);
      return norm(fadeOut(out, sr, 0.05), 0.9);
    },
    bell(sr, rnd, midi) {
      const f = mtof(midi);
      const k = clamp(1.2 - (midi - 72) * 0.02, 0.5, 1.5);
      const len = Math.floor(sr * 3 * k);
      const out = additive(sr, len, [
        { f, a: 1, tau1: 1.3 * k },
        { f: f * 2, a: 0.35, tau1: 0.6 * k },
        { f: f * 2.76, a: 0.3, tau1: 0.45 * k },
        { f: f * 5.4, a: 0.14, tau1: 0.22 * k },
        { f: f * 8.93, a: 0.06, tau1: 0.1 * k },
      ]);
      attack(out, sr, 0.001);
      return norm(fadeOut(out, sr, 0.1), 0.9);
    },
  };

  const KS_PRESET = {
    guitar: { bright: 0.55, t60: 2.6, pos: 0.17, len: 3, body: true, lp: 6000 },
    mguitar: { bright: 0.45, t60: 0.4, pos: 0.2, len: 0.6, body: true, lp: 3500 },
    harp: { bright: 0.65, t60: 4, pos: 0.3, len: 3.5, body: false, lp: 7000 },
    pickbass: { bright: 0.3, t60: 3.5, pos: 0.25, len: 2.5, body: false, lp: 1500 },
  };

  class SampleBank {
    constructor(ctx, seed, kitName) {
      this.ctx = ctx;
      this.sr = ctx.sampleRate;
      this.seed = seed;
      this.kit = KIT_SOUND[kitName] || KIT_SOUND[MG.KIT_BASE[kitName]] || KIT_SOUND.pop;
      this.kitName = kitName;
      this.cache = new Map();
    }
    rnd(key) { return new RNG(this.seed, 'smp:' + key); }
    buf(data) {
      const b = this.ctx.createBuffer(1, data.length, this.sr);
      b.getChannelData(0).set(data);
      return b;
    }
    drum(name) {
      const key = 'd:' + name;
      if (this.cache.has(key)) return this.cache.get(key);
      const sr = this.sr, r = this.rnd(key), k = this.kit;
      let data;
      switch (name) {
        case 'kick': data = D.kick(sr, r, k.kick); break;
        case 'snare': data = D.snare(sr, r, k.snare); break;
        case 'clap': data = D.clap(sr, r, k.clap); break;
        case 'snap': data = D.snap(sr, r); break;
        case 'hat': data = D.hat(sr, r, k.hat, false); break;
        case 'ohat': data = D.hat(sr, r, k.hat, true); break;
        case 'shaker': data = D.shaker(sr, r); break;
        case 'tamb': data = D.tamb(sr, r); break;
        case 'rim': data = D.rim(sr, r); break;
        case 'block': data = D.block(sr, r); break;
        case 'taiko': data = D.drumTom(sr, r, 62, 0.9, 2.2, 0.5); break;
        case 'tomHi': data = D.drumTom(sr, r, 150, 0.45, 1.6, 0.3); break;
        case 'tomLo': data = D.drumTom(sr, r, 100, 0.55, 1.6, 0.3); break;
        case 'crash': data = D.crash(sr, r); break;
        case 'revcrash': data = D.crash(sr, this.rnd('d:crash')).slice().reverse(); break;
        case 'impact': data = D.impact(sr, r); break;
        case 'vinyl': data = D.vinyl(sr, r); break;
        default: data = new Float32Array(10);
      }
      const b = this.buf(data);
      this.cache.set(key, b);
      return b;
    }
    tone(inst, midi, hard) {
      const key = 't:' + inst + ':' + midi + ':' + (hard ? 1 : 0);
      if (this.cache.has(key)) return this.cache.get(key);
      const sr = this.sr, r = this.rnd(key);
      let res;
      if (KS_PRESET[inst]) {
        const p = Object.assign({}, KS_PRESET[inst]);
        if (hard) p.bright = Math.min(1, p.bright + 0.15);
        const ks = TONE.ks(sr, r, midi, p);
        res = { buf: this.buf(ks.data), rate: ks.rate };
      } else {
        const fn = TONE[inst] || TONE.piano;
        res = { buf: this.buf(fn(sr, r, midi, hard)), rate: 1 };
      }
      this.cache.set(key, res);
      return res;
    }
    noise() {
      if (this.cache.has('noise')) return this.cache.get('noise');
      const r = this.rnd('noise');
      const d = new Float32Array(this.sr * 2);
      for (let i = 0; i < d.length; i++) d[i] = r.float() * 2 - 1;
      const b = this.buf(d);
      this.cache.set('noise', b);
      return b;
    }
  }

  MG.SampleBank = SampleBank;
  MG.SAMPLE_TONES = new Set(['piano', 'ep', 'guitar', 'mguitar', 'harp', 'pickbass', 'marimba', 'bell']);
  MG.DRUMS = new Set(['kick', 'snare', 'clap', 'snap', 'hat', 'ohat', 'shaker', 'tamb', 'rim', 'block', 'taiko', 'tomHi', 'tomLo', 'crash', 'revcrash', 'impact', 'vinyl']);
})();
