/* Recorded instruments: loads a pack only when a track needs it (works from file:// too) and decodes single notes. */
(function () {
  'use strict';
  const MG = window.MG;
  const raw = {};      // pack name -> pack data as registered by samples/<name>.js
  const waiting = {};  // pack name -> {promise, resolve, reject}

  MG.registerPack = function (p) {
    raw[p.name] = p;
    if (waiting[p.name]) waiting[p.name].resolve();
  };

  function loadScript(name) {
    if (raw[name]) return Promise.resolve();
    if (!waiting[name]) {
      const w = {};
      w.promise = new Promise((res, rej) => { w.resolve = res; w.reject = rej; });
      const s = document.createElement('script');
      s.src = 'samples/' + name + '.js';
      s.async = true;
      s.onerror = () => { delete waiting[name]; s.remove(); w.reject(new Error('Could not load the "' + name + '" sounds. Check your connection and try again.')); };
      document.head.appendChild(s);
      waiting[name] = w;
    }
    return waiting[name].promise;
  }

  let decodeCtx = null;
  function decoder() {
    if (!decodeCtx) {
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      decodeCtx = new OAC(1, 1, 44100);
    }
    return decodeCtx;
  }
  function b64ToBuffer(b64) {
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function decodeAudio(ab) {
    return new Promise((res, rej) => {
      const p = decoder().decodeAudioData(ab, res, rej); // callback form for older Safari
      if (p && p.then) p.then(res, rej);
    });
  }
  /** Seconds of encoder padding / silence before the sound starts (MP3 adds some). */
  function onsetOf(buf) {
    const d = buf.getChannelData(0);
    let pk = 0;
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; }
    const th = pk * 0.003;
    let i = 0;
    while (i < d.length && Math.abs(d[i]) < th) i++;
    return Math.max(0, i - 24) / buf.sampleRate;
  }

  MG.rawPack = (name) => loadScript(name).then(() => raw[name]);
  MG.decodeB64 = (d) => decodeAudio(b64ToBuffer(d));
  MG.onsetOf = onsetOf;
})();
