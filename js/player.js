/* The player: plays a tape through Web Audio while it is still being recorded, with a live volume for each instrument group.
   If playback catches up with the recording it waits, then carries on. A new version of a track takes over at the same
   spot without a gap: the old one keeps playing until the new one is ready.
   Where a box is turned off, a gate closes its lane for that section, and what was sounding before it rings out.
   Sound effects run beside the song: they aren't mastered with it, but the music steps back for a moment under a heavy one. */
(function () {
  'use strict';
  const MG = window.MG, { SR, JOIN } = MG.audio, { shut, LEAD, EASE } = MG.tape, PARTS = MG.STEMS.length;
  const AHEAD = 6; // seconds of sound handed to the browser in advance (background tabs only wake up once a second)
  const grid = (t) => Math.round(t * SR) / SR; // a sound that starts between two samples is smoothed by the browser and loses some brightness
  const LAG = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 0.08 : 0.04; // time to set everything up before it sounds

  class Player {
    constructor() {
      this.ctx = null;
      this.tape = null;     // what is loaded
      this.run = null;      // what is sounding right now
      this.want = false;    // the listener pressed play
      this.offset = 0;      // where playback starts or continues
      this.loop = null;     // {start, end} in seconds
      this.levels = [1, 1, 1, 1, 1];
      this.holes = MG.STEMS.map(() => []); // where the boxes of each lane are turned off, in seconds
      this.fx = [];         // sound effects: {id, at, sec, gain, loop, x (the finished sound, or null while it is being made)}
      this.room = null;     // how far the music steps back for them (fx-song.js)
      this.only = false;    // nothing but the effects is heard, until playback is paused
      this.skip = false;    // and long silences between them are left out
      this.volume = 0.8;
      this.hot = new Map(); // pieces unpacked for the moment about to be played
      this.ears = {};
    }
    on(ev, fn) { (this.ears[ev] = this.ears[ev] || []).push(fn); }
    emit(ev) { (this.ears[ev] || []).forEach((fn) => fn()); }

    /** Create or wake the audio output. Call from a click or tap, so that browsers allow sound. */
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        try { this.ctx = new AC({ latencyHint: 'playback', sampleRate: SR }); } catch (e) { this.ctx = new AC(); }
        // straight through at normal levels; only peaks beyond the ceiling are rounded off
        const clip = this.ctx.createWaveShaper(), curve = new Float32Array(8193), knee = 0.88;
        for (let i = 0; i < curve.length; i++) { const x = (i / 4096 - 1) * 2, a = Math.abs(x); curve[i] = a <= knee ? x : Math.sign(x) * (knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee))); }
        clip.curve = curve;
        this.input = this.ctx.createGain(); this.input.gain.value = 0.5; // the shaper's table spans -2..2
        this.out = this.ctx.createGain(); this.out.gain.value = this.volume;
        this.input.connect(clip); clip.connect(this.out); this.out.connect(this.ctx.destination);
        this.taps = Array.from({ length: PARTS }, () => { const a = this.ctx.createAnalyser(); a.fftSize = 1024; return a; });
        // let audio play even when an iPhone's silent switch is on
        this.ctx.onerror = () => this.renew();
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    /** The sound device went away or was changed: connect again, and carry on from the same spot. */
    renew() {
      const old = this.ctx, at = this.position(); if (!old || this.mending) return;
      this.mending = true; this.offset = at; this.run = null; this.ctx = null;
      this.tries = Math.abs(at - (this.failed == null ? -9 : this.failed)) > 2 ? 1 : this.tries + 1; this.failed = at;
      if (MG.desk) MG.desk.stop(true);
      old.onerror = null; try { old.close().catch(() => {}); } catch (e) { /* it is gone already */ }
      setTimeout(() => {
        this.mending = false; if (!this.want) return;
        if (this.tries > 6) { this.want = false; this.emit('state'); return; } // there is nothing to play on: wait for the next press
        this.unlock(); this.tick();
      }, 350 * this.tries);
    }

    get loaded() { return !!this.tape; }
    get duration() { return this.tape ? this.tape.duration : 0; }
    get playing() { return this.want; }
    /** Pressed play, but the recording isn't far enough yet. */
    get waiting() { return this.want && (!this.run || this.run.tape !== this.tape); }

    /** Load a tape. keep: carry on from the same spot; what plays now goes on until the new recording is ready.
        idle: don't start recording before play is pressed. holes: where boxes are turned off. fx, room: as for setFx. */
    load(tape, levels, opts = {}) {
      const at = opts.at != null ? opts.at : opts.keep ? this.position() : 0;
      if (this.tape && this.off) this.off();
      this.tape = tape;
      this.levels = levels.slice();
      this.holes = opts.holes || MG.STEMS.map(() => []);
      this.fx = opts.fx || []; this.room = opts.room || null; this.since = performance.now();
      this.off = tape.on((what) => { if (what === 'error' && !this.only) { this.want = false; this.halt(); this.emit('error'); this.emit('state'); } else this.tick(); this.emit('tape'); });
      if (!opts.keep || !this.run) { this.halt(); this.offset = Math.min(at, tape.duration - 0.1); }
      if (!opts.keep) this.only = false;
      if (!opts.keep) this.loop = null; else if (this.loop && this.loop.end > tape.duration) this.loop = null;
      MG.tape.only(tape);
      const soon = tape.lanes.filter((l) => l.todo.length).length > 1 ? 1.6 : 0.7; // by the time it is ready, the old version has moved on
      if (!opts.idle && !this.only) tape.aim(Math.min(tape.duration - 0.1, this.run ? at + soon : at));
      this.emit('load'); this.emit('state');
      if (this.want) this.tick();
    }
    unload() { this.want = this.only = false; this.halt(); if (this.off) this.off(); this.tape = null; this.offset = 0; this.loop = null; this.emit('load'); this.emit('state'); }

    position() {
      const r = this.run;
      if (!r) return Math.min(this.offset, this.duration);
      const now = this.ctx.currentTime;
      for (let i = r.segs.length - 1; i >= 0; i--) { const s = r.segs[i]; if (now >= s.at || i === 0) return Math.min(s.to, s.from + Math.max(0, now - s.at)); }
      return this.offset;
    }

    play() {
      if (!this.tape) return;
      this.unlock();
      if (this.want) return;
      this.want = true; this.since = performance.now();
      if (this.offset >= this.duration - 0.05) this.offset = 0;
      if (this.loop && (this.offset < this.loop.start || this.offset >= this.loop.end)) this.offset = this.loop.start;
      if (!this.only) this.tape.aim(this.offset);
      this.emit('play'); this.emit('state');
      this.tick();
    }
    pause() {
      if (!this.want) return;
      this.offset = this.position();
      this.want = this.only = false;
      this.halt();
      this.emit('state');
    }
    /** Plays the sound effects without the music, from where it stands. skip: goes on to the next one instead of playing a long silence. on = false: the music comes back. */
    alone(on, skip = false) {
      if (!this.tape || this.only === on) return;
      this.unlock(); this.skip = skip; if (!this.want) { this.only = on; if (on) this.play(); return; }
      this.offset = this.position(); this.halt(); this.only = on; this.since = performance.now(); if (!on) this.tape.aim(this.offset); this.emit('state'); this.tick();
    }
    /** With only the effects playing: where to go on if there is nothing to hear for a while, null to stay, Infinity when the last one is over. */
    gap() {
      const p = this.position(), [a, b] = this.loop ? [this.loop.start, this.loop.end] : [0, this.duration], on = this.fx.filter((f) => f.gain && f.at < b && f.at + f.sec > a); if (!on.length || on.some((f) => f.at <= p + 0.3 && f.at + f.sec > p)) return null;
      const next = Math.min(...on.map((f) => f.at).filter((t) => t > p)), first = Math.max(a, Math.min(...on.map((f) => f.at)) - 1); if (next < Infinity) return next - p > 2.5 ? Math.max(a, next - 1) : null;
      return !this.run || this.loop ? first : p > Math.max(...on.map((f) => f.at + f.sec)) + 0.4 ? Infinity : null;
    }
    toggle() { if (this.want) this.pause(); else this.play(); }
    seek(t) {
      if (!this.tape) return;
      this.offset = Math.max(0, Math.min(this.duration - 0.05, t));
      if (this.loop && (this.offset < this.loop.start || this.offset >= this.loop.end)) this.loop = null;
      this.halt(); this.since = performance.now();
      if (!this.only) this.tape.aim(this.offset);
      this.emit('state');
      this.tick();
    }
    /** Repeat a stretch ({start, end} in seconds), or null to play on. */
    setLoop(region) {
      this.loop = region && region.end - region.start > 0.2 ? { start: grid(region.start), end: grid(Math.min(region.end, this.duration)) } : null;
      if (this.want && this.run && this.run.tape === this.tape) { // pick up at the same spot with the new plan
        const l = this.loop, to = () => { const p = this.position() + LAG; return l && (p < l.start || p >= l.end) ? l.start : p; };
        this.prime(to()); this.begin(to());
      } else if (this.loop && (this.offset < this.loop.start || this.offset >= this.loop.end)) this.offset = this.loop.start;
      this.emit('state');
    }
    setLevel(i, v) { this.levels[i] = v; if (this.run) this.run.lanes[i].gain.setTargetAtTime(v, this.ctx.currentTime, 0.015); }
    /** Boxes were turned on or off: a list of [from, to] in seconds for every lane. */
    setHoles(holes) {
      this.holes = holes;
      const r = this.run;
      if (!r || r.tape !== this.tape) return;
      const now = this.ctx.currentTime;
      holes.forEach((H, i) => {
        const was = r.holes[i];
        if (JSON.stringify(H) === JSON.stringify(was)) return;
        r.holes[i] = H;
        r.gates[i].gain.cancelScheduledValues(now);
        for (const s of r.segs) if (s.at + s.to - s.from > now) this.gate(s, i, now);
        for (const [k, e] of [...r.echoes]) { // echoes that no longer belong here
          if (e.lane !== i) continue;
          const same = H.find(([a]) => a === e.from);
          if (same && e.src) { e.g.gain.cancelScheduledValues(now); e.g.gain.setTargetAtTime(1, now, EASE); this.fadeEcho(e, same[1]); continue; }
          if (e.src) { e.g.gain.cancelScheduledValues(now); e.g.gain.setTargetAtTime(0, now, 0.012); try { e.src.stop(now + 0.1); } catch (x) { /* over already */ } }
          r.echoes.delete(k);
        }
      });
      this.fill();
    }
    /** The sound effects of the song, or another list of them. What goes on unchanged isn't interrupted. */
    setFx(list, room) {
      this.fx = list; this.room = room;
      const r = this.run;
      if (!r || r.tape !== this.tape) return;
      const now = this.ctx.currentTime, still = new Map(list.map((f) => [f.id, f]));
      for (const [k, e] of [...r.fxs]) {
        const f = still.get(e.f.id);
        if (f) { if (f.gain !== e.f.gain) e.level.gain.setTargetAtTime(f.gain, now, 0.02); e.f = f; continue; }
        e.level.gain.setTargetAtTime(0, now, 0.012); try { e.src.stop(now + 0.1); } catch (x) { /* over already */ }
        r.fxs.delete(k);
      }
      r.fx = list; r.room = room;
      r.duck.gain.cancelScheduledValues(now); r.duckTo = now + 0.06;
      r.duck.gain.setTargetAtTime(this.roomAt(r, now + 0.06), now, 0.012);
      this.fill();
    }
    /** How far the music steps back at a moment of the clock. */
    roomAt(r, when) { const s = [...r.segs].reverse().find((q) => when >= q.at) || r.segs[0], p = r.room && s ? (s.from + when - s.at) * 100 : 0, k = Math.floor(p); return r.room && k < r.room.length - 1 ? r.room[k] + (r.room[k + 1] - r.room[k]) * (p - k) : 1; }
    /** Hands the effects that are due to the browser, each once for every time the song passes it. */
    effects(r, now) {
      for (const s of r.segs) for (const f of r.fx) {
        if (!f.x || !f.gain) continue;
        const key = s.n + '/' + f.id, e = MG.fxSong.ease(f, r.tape.duration), from = Math.max(s.from, f.at), to = Math.min(s.to, e.end), start = s.at + from - s.from;
        if (to - from < 0.02 || start > now + AHEAD || start + to - from < now || r.fxs.has(key)) continue;
        const ctx = this.ctx, late = Math.max(0, Math.ceil((ctx.currentTime + 0.004 - start) * SR) / SR), a = start + late, z = start + to - from; // made too late: join in where it would be by now
        if (z - a < 0.03) continue;
        const src = ctx.createBufferSource(), env = ctx.createGain(), level = ctx.createGain(), into = from + late - f.at, soft = Math.max(e.in - into, into > 0.005 ? 0.008 : 0);
        src.buffer = f.x.buf; src.loop = f.loop; level.gain.value = f.gain;
        if (soft > 0) { env.gain.setValueAtTime(0, a); env.gain.linearRampToValueAtTime(1, a + Math.min(soft, (z - a) / 3)); }
        const out = s.to < e.end - 0.01 ? 0.01 : e.out; if (out) { const o = Math.max(a + soft, z - out); env.gain.setValueAtTime(1, Math.min(o, z - 0.005)); env.gain.linearRampToValueAtTime(0, z); }
        src.connect(env); env.connect(level); level.connect(r.fade);
        src.start(a, f.loop ? into % f.x.sec : into); src.stop(z + 0.02);
        src.onended = () => { r.sources.delete(src); level.disconnect(); };
        r.sources.add(src); r.fxs.set(key, { f, src, level });
      }
      if (!r.room) return;
      while (r.duckTo < now + 2.5) { // the same way as the mastering curve below
        const s = r.segs.find((q) => r.duckTo < q.at + q.to - q.from - 1e-4); if (!s) break;
        const over = s.at + s.to - s.from, a = Math.min(over, Math.max(r.duckTo, s.at, this.ctx.currentTime + 0.004)), b = Math.min(a + 1, over);
        r.duckTo = b; if (b - a < 0.02) continue;
        const long = b - a - 0.004, n = Math.max(2, Math.ceil(long * 400)), c = new Float32Array(n); for (let i = 0; i < n; i++) { const p = (s.from + a - s.at + (long * i) / (n - 1)) * 100, k = Math.floor(p); c[i] = k < r.room.length - 1 ? r.room[k] + (r.room[k + 1] - r.room[k]) * (p - k) : 1; }
        try { r.duck.gain.setValueCurveAtTime(c, a, long); } catch (x) { /* the music stays as it is for a second */ }
      }
    }
    /** The first effect is finished, or it takes so long that the song shouldn't wait for it. */
    fxReady(t) { return performance.now() - this.since > (this.only ? 8000 : 2500) || !this.fx.some((f) => !f.x && f.gain && f.at < t + 0.5 && f.at + f.sec > t); }
    /** The gate of a lane during one stretch of playback, from a moment on. */
    gate(s, i, since = 0) {
      const r = this.run, H = r.holes[i], g = r.gates[i].gain, at = Math.max(s.at, since), x = s.from + at - s.at;
      g.setTargetAtTime(shut(H, x) ? 0 : 1, at, since > s.at ? 0.012 : 0.002);
      for (const [a, b] of H) for (const [y, v] of [[a - LEAD, 0], [b - LEAD, 1]]) if (y > x && y < s.to - 0.05) g.setTargetAtTime(v, s.at + y - s.from, EASE);
    }
    /** An echo gives way when its lane opens again. */
    fadeEcho(e, to) { const t = e.s.at + to - LEAD - e.s.from; if (t < e.over) e.g.gain.setTargetAtTime(0, Math.max(t, this.ctx.currentTime), EASE); }
    setVolume(v) { this.volume = v; if (this.out) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
    /** How loud an instrument group is right now, 0 to 1. */
    meter(i) {
      if (!this.run || !this.taps) return 0;
      const a = this.taps[i], d = (this.buf = this.buf || new Float32Array(1024));
      a.getFloatTimeDomainData(d);
      let s = 0; for (let k = 0; k < d.length; k += 2) s += d[k] * d[k];
      return Math.min(1, Math.sqrt(s / 512) * 3.4);
    }

    // ---------------------------------------------------------------- one uninterrupted stretch of playback
    /** Unpack what sounds at a moment before the clock is read, so that all instruments start together. */
    prime(t) {
      if (this.only) return;
      const x = Math.floor(t * SR);
      for (const l of this.tape.lanes) { const p = l.pieces.find((q) => q.a <= x + SR / 5 && q.b > x + SR / 5); if (p && !p.buf && !this.hot.has(p)) this.hot.set(p, this.tape.sound(p)); }
    }
    /** Start sounding from song time `t`, in a moment; anything already playing ends right then. */
    begin(t) {
      t = grid(t);
      this.prime(t);
      const ctx = this.ctx, tape = this.tape, when = Math.ceil((ctx.currentTime + LAG) * SR) / SR;
      this.halt(when);
      const auto = ctx.createGain(), duck = ctx.createGain(), fade = ctx.createGain();
      auto.gain.value = 0; fade.gain.setValueAtTime(0, when); fade.gain.linearRampToValueAtTime(1, when + 0.006);
      auto.connect(duck); duck.connect(fade); fade.connect(this.input);
      const lanes = this.levels.map((v, i) => { const g = ctx.createGain(); g.gain.value = v; g.connect(auto); g.connect(this.taps[i]); return g; }), holes = this.holes.slice();
      const gates = lanes.map((l, i) => { const g = ctx.createGain(); g.gain.value = shut(holes[i], t) ? 0 : 1; g.connect(l); return g; });
      this.run = { tape, only: this.only, auto, duck, fade, lanes, gates, holes, echoes: new Map(), fx: this.fx, fxs: new Map(), room: this.room, duckTo: when, sources: new Set(), segs: [], count: 0, gainTo: when, gain: null };
      this.offset = t;
      this.extend(t, when);
      this.fill();
      this.hot.clear();
      this.watch();
      this.emit('state');
    }
    extend(from, at) {
      const l = this.loop, to = l && from < l.end ? l.end : grid(this.run.tape.duration);
      const s = { from, to, at, n: this.run.count++, next: Array(PARTS).fill(Math.floor(from * SR)) };
      this.run.segs.push(s);
      this.run.holes.forEach((H, i) => { if (H.length) this.gate(s, i); });
    }
    /** Hand recorded pieces and the mastering gain to the browser, a few seconds ahead. */
    fill() {
      const r = this.run, ctx = this.ctx, now = ctx.currentTime, last = () => r.segs[r.segs.length - 1];
      if (r.only) for (const s of r.segs) s.next.fill(Math.floor(s.to * SR)); // no music, so nothing has to be recorded for it
      else for (const s of r.segs) r.tape.lanes.forEach((lane, i) => {
        const end = Math.floor(s.to * SR);
        if (lane.silent) { s.next[i] = end; return; }
        while (s.next[i] < end) {
          const x = s.next[i], p = lane.pieces.find((q) => q.a <= x && q.b > x), start = s.at + x / SR - s.from;
          if (!p || start > now + AHEAD) break;
          const src = ctx.createBufferSource(), stop = Math.min(end, p.b + JOIN);
          src.buffer = this.hot.get(p) || r.tape.sound(p);
          src.connect(r.gates[i]);
          const late = Math.max(0, ctx.currentTime - start); // the clock moves on while this runs: skip what is already past
          src.start(start + late, (x - p.a) / SR + late, (stop - x) / SR);
          src.onended = () => { r.sources.delete(src); src.disconnect(); };
          r.sources.add(src);
          s.next[i] = Math.min(end, p.b);
        }
      });
      if (!r.only) this.echoes(r, now);
      this.effects(r, now);
      // the mastering curve, a second at a time; a better estimate is eased in, never jumped to
      while (!r.only) {
        const s = r.segs.find((q) => r.gainTo < q.at + q.to - q.from - 1e-4);
        if (!s || r.gainTo > now + 2.5) break;
        const over = s.at + s.to - s.from, a = Math.min(over, Math.max(r.gainTo, s.at, ctx.currentTime + 0.004)), b = Math.min(a + 1, over);
        r.gainTo = b;
        if (b - a < 0.01) continue;
        // each curve ends a little before the next begins: two that touch are an error, and the clock doesn't wait
        const stop = a + (b - a) * 0.97, c = r.tape.gains(s.from + a - s.at, s.from + stop - s.at), n = c.length;
        if (r.gain != null && a > s.at + 1e-6) { const d = r.gain - c[0]; for (let i = 0; i < n; i++) c[i] = Math.max(0, c[i] + d * (1 - i / (n - 1))); }
        try { r.auto.gain.setValueCurveAtTime(c, a, stop - a); r.gain = c[n - 1]; } catch (e) { /* the level stays as it is for a second */ }
      }
      if (this.loop && r.tape === this.tape) { const s = last(), ends = s.at + s.to - s.from; if (ends < now + AHEAD) this.extend(this.loop.start, ends); }
      if (r.segs.length > 3) { r.segs = r.segs.filter((s) => s.at + s.to - s.from > now - 1); for (const [k, e] of [...r.echoes]) if (e.s && e.over < now - 1) r.echoes.delete(k); }
    }
    /** Where a lane goes quiet, what was sounding before rings out. Recorded when playback comes near. */
    echoes(r, now) {
      for (const s of r.segs) r.holes.forEach((H, i) => {
        for (const [a, b] of H) {
          const x = a - LEAD, key = s.n + '/' + i + '/' + a, start = Math.max(s.at, s.at + x - s.from), into = Math.max(0, s.from - x);
          if (x <= 0 || x >= s.to - 0.05 || b - LEAD <= s.from || start > now + AHEAD * 2 || r.echoes.has(key)) continue;
          const p = r.tape.echo(i, a), n = p && (p.b - p.a) / SR;
          if (start < now - 0.02 || (p && into >= n)) { r.echoes.set(key, { lane: i, from: a, s, over: s.at + s.to - s.from }); continue; } // too late, or long gone
          if (!p || start > now + AHEAD) continue;
          const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), late = Math.max(0, this.ctx.currentTime - start), long = Math.min(n, s.to - x) - into - late;
          const e = { lane: i, from: a, s, src, g, over: start + late + long };
          r.echoes.set(key, e);
          if (long < 0.02) continue;
          src.buffer = r.tape.sound(p); src.connect(g); g.connect(r.lanes[i]);
          src.start(start + late, into + late, long);
          src.onended = () => { r.sources.delete(src); src.disconnect(); g.disconnect(); };
          r.sources.add(src);
          this.fadeEcho(e, b);
        }
      });
    }
    /** Seconds of recording needed before it is safe to start here. */
    need(tape, t) {
      const left = tape.duration - t;
      if (tape.done || this.only) return 0;
      return Math.min(left, Math.max(tape.speed && tape.speed < 1.25 ? Math.max(3, left * (1 - tape.speed / 1.25)) : 1.5, tape.due(t) * 1.2 + 0.1)); // the next piece must be there in time
    }
    tick() {
      if (!this.want || !this.tape || !this.ctx) return;
      if (this.only && this.skip && (!this.run || this.run.tape === this.tape)) { const to = this.gap(); if (to === Infinity) { this.finish(); return; } if (to != null) { this.offset = to; this.since = performance.now(); if (this.run) { this.halt(); this.emit('state'); } } }
      const r = this.run, tape = this.tape;
      if (!r) { // waiting for the recording
        if (tape.ready(this.offset) - this.offset >= this.need(tape, this.offset) - 0.02 && this.fxReady(this.offset)) this.begin(this.offset); else { if (!this.only) tape.aim(this.offset); this.watch(); }
        return;
      }
      if (r.tape !== tape) { // a new version is taking over
        const t = this.position() + LAG;
        if (t >= tape.duration - 0.2) { this.offset = 0; this.halt(); tape.aim(0); return; }
        if (tape.ready(t) - t >= Math.min(this.need(tape, t), tape.duration - t) - 0.02) { this.prime(t); this.begin(this.position() + LAG); return; }
        if (t > tape.at + 1 && tape.ready(tape.at) > tape.at) tape.aim(t + 1);
      }
      this.fill();
      const s = r.segs[r.segs.length - 1], now = this.ctx.currentTime, end = Math.floor(s.to * SR), got = Math.min(...s.next);
      if (now >= s.at + s.to - s.from - 0.01) { // the end
        this.finish();
      } else if (got < end && now >= s.at + got / SR - s.from - 0.03) { // caught up with the recording
        this.offset = got / SR; this.halt(); r.tape.aim(this.offset); this.emit('state');
      }
    }
    /** The end. After the whole song the next one may follow, after nothing but its effects it stops. */
    finish() { const song = !this.only; this.halt(); this.offset = 0; this.want = this.only = false; if (song) this.emit('ended'); this.emit('state'); }
    watch() { if (!this.timer) this.timer = setInterval(() => { if (this.want) this.tick(); else { clearInterval(this.timer); this.timer = 0; } }, 100); }
    /** Stop sounding, now or at a given moment, without a click. */
    halt(when) {
      const r = this.run;
      if (!r) return;
      this.run = null;
      const t = Math.max(when || 0, this.ctx.currentTime);
      r.fade.gain.cancelScheduledValues(t); r.fade.gain.setValueAtTime(1, t); r.fade.gain.linearRampToValueAtTime(0, t + 0.012);
      for (const s of r.sources) { try { s.stop(t + 0.02); } catch (e) { /* already over */ } }
      setTimeout(() => r.fade.disconnect(), (t - this.ctx.currentTime) * 1000 + 200);
    }
  }

  MG.Player = Player;
})();
