/* Live stem player: plays the 5 stems in sync through Web Audio, so instruments can be muted,
   soloed or turned up/down instantly while the track plays. */
(function () {
  'use strict';
  const MG = window.MG;

  class Player {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.stems = [];      // AudioBuffer or null per stem
      this.gains = [];      // GainNode per stem
      this.levels = [];     // current target level per stem
      this.sources = [];
      this.duration = 0;
      this.playing = false;
      this.offset = 0;      // position when paused / where the last start began
      this.startedAt = 0;   // ctx time corresponding to position 0 of the current run
      this.loop = null;     // {start, end} or null
      this.volume = 0.8;
      this.listeners = {};
      this.clip = null;
    }

    on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
    emit(ev, arg) { (this.listeners[ev] || []).forEach((fn) => fn(arg)); }

    /** Create/resume the audio context. Call from a click/tap so browsers allow sound. */
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        try { this.ctx = new AC({ latencyHint: 'playback', sampleRate: 44100 }); } catch (e) { this.ctx = new AC(); }
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
        // let audio play even when an iPhone's silent switch is on
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    /** Load stems (array of AudioBuffer|null). levels: initial level per stem. */
    load(stems, levels) {
      this.unlock();
      this.stopSources();
      this.gains.forEach((g) => g.disconnect());
      this.stems = stems;
      this.duration = stems.find(Boolean).duration;
      this.levels = levels.slice();
      this.gains = stems.map((_, i) => {
        const g = this.ctx.createGain();
        g.gain.value = this.levels[i];
        g.connect(this.master);
        return g;
      });
      this.offset = 0;
      this.playing = false;
      this.loop = null;
      this.emit('state');
    }

    get loaded() { return this.stems.length > 0; }

    position() {
      if (!this.playing) return this.offset;
      let p = this.ctx.currentTime - this.startedAt;
      if (this.loop && p >= this.loop.end) {
        const len = this.loop.end - this.loop.start;
        p = this.loop.start + ((p - this.loop.end) % len);
      }
      return Math.min(p, this.duration);
    }

    stopSources() {
      for (const s of this.sources) { s.onended = null; try { s.stop(); } catch (e) { /* already stopped */ } s.disconnect(); }
      this.sources = [];
    }

    /** Play a one-off clip (e.g. a 10-second preview) instead of the loaded track. */
    playClip(buffer) {
      this.unlock();
      this.pause();
      this.stopClip();
      const s = this.ctx.createBufferSource();
      s.buffer = buffer;
      s.connect(this.master);
      s.onended = () => { if (this.clip === s) { this.clip = null; s.disconnect(); this.emit('clip'); } };
      s.start(this.ctx.currentTime + 0.03);
      this.clip = s;
      this.emit('clip');
    }

    stopClip() {
      const c = this.clip;
      if (!c) return;
      this.clip = null;
      c.onended = null;
      try { c.stop(); } catch (e) { /* already stopped */ }
      c.disconnect();
      this.emit('clip');
    }

    play() {
      if (!this.loaded) return;
      this.unlock();
      this.stopClip();
      if (this.offset >= this.duration - 0.05) this.offset = 0;
      if (this.loop && (this.offset < this.loop.start || this.offset >= this.loop.end)) this.offset = this.loop.start;
      this.stopSources();
      const when = this.ctx.currentTime + 0.03; // same start time for every stem = sample-accurate sync
      this.sources = this.stems.map((buf, i) => {
        if (!buf) return null;
        const s = this.ctx.createBufferSource();
        s.buffer = buf;
        if (this.loop) { s.loop = true; s.loopStart = this.loop.start; s.loopEnd = this.loop.end; }
        s.connect(this.gains[i]);
        s.start(when, this.offset);
        return s;
      }).filter(Boolean);
      this.startedAt = when - this.offset;
      this.playing = true;
      const first = this.sources[0];
      if (first) first.onended = () => {
        if (!this.playing || this.loop) return;
        this.playing = false;
        this.offset = 0;
        this.stopSources();
        this.emit('ended');
        this.emit('state');
      };
      this.emit('play');
      this.emit('state');
    }

    pause() {
      if (!this.playing) return;
      this.offset = this.position();
      this.playing = false;
      this.stopSources();
      this.emit('state');
    }

    toggle() { if (this.playing) this.pause(); else this.play(); }

    seek(t) {
      t = Math.max(0, Math.min(this.duration - 0.01, t));
      if (this.playing) { this.offset = t; this.play(); } else { this.offset = t; this.emit('state'); }
    }

    /** Loop a region ({start, end} in seconds) or null to stop looping. Keeps playing. */
    setLoop(region) {
      const pos = this.position();
      this.loop = region && region.end - region.start > 0.2 ? region : null;
      if (this.playing) { this.offset = pos; this.play(); }
    }

    setLevel(i, v) {
      this.levels[i] = v;
      const g = this.gains[i];
      if (g && this.ctx) g.gain.setTargetAtTime(v, this.ctx.currentTime, 0.015);
    }

    setVolume(v) {
      this.volume = v;
      if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
    }

    unload() {
      this.stopSources();
      this.gains.forEach((g) => g.disconnect());
      this.stems = []; this.gains = []; this.playing = false; this.offset = 0;
      this.emit('state');
    }
  }

  MG.Player = Player;
})();
