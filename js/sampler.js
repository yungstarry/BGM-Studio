/* Real-instrument sample packs: loading (works from file:// too), decoding and note -> sample lookup. */
(function () {
  'use strict';
  const MG = window.MG;
  const raw = {};      // pack name -> pack data as registered by samples/<name>.js
  const waiting = {};  // pack name -> {promise, resolve, reject}
  const ready = {};    // pack name -> Promise of decoded pack
  MG.PACKS = {};       // pack name -> decoded pack (sync access while rendering)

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

  async function decodePack(name) {
    await loadScript(name);
    const p = raw[name];
    const zones = await Promise.all(p.zones.map(async (z) => {
      const buf = await decodeAudio(b64ToBuffer(z.d));
      return { n: z.n, l: z.l || 0, r: z.r || 1, id: z.id, buf, off: onsetOf(buf) };
    }));
    p.zones = null; // free the base64 text
    const pack = { name, kind: p.kind, zones, byId: {}, layers: [] };
    if (p.kind === 'drums') {
      for (const z of zones) {
        const k = z.id;
        (pack.byId[k] = pack.byId[k] || []).push(z);
      }
    } else {
      const ls = [...new Set(zones.map((z) => z.l))].sort();
      pack.layers = ls.map((l) => {
        const zs = zones.filter((z) => z.l === l);
        const notes = [...new Set(zs.map((z) => z.n))].sort((a, b) => a - b);
        const byNote = {};
        zs.forEach((z) => (byNote[z.n] = byNote[z.n] || []).push(z));
        return { notes, byNote };
      });
    }
    MG.PACKS[name] = pack;
    return pack;
  }

  /** Load (once) and decode the named packs. */
  MG.loadPacks = function (names) {
    // wait for every pack, even if one fails, so the rest are ready before rendering
    let failed = null;
    return Promise.all(names.map((n) => {
      if (!ready[n]) ready[n] = decodePack(n).catch((e) => { delete ready[n]; throw e; });
      return ready[n].catch((e) => { failed = failed || e; });
    })).then(() => { if (failed) throw failed; });
  };

  /** Pick the best sample for a note: nearest recorded pitch in the right velocity layer. */
  MG.pickZone = function (packName, midi, vel, rr, layerSplit) {
    const pack = MG.PACKS[packName];
    if (!pack || !pack.layers.length) return null;
    const L = pack.layers.length;
    const li = L === 1 ? 0 : Math.min(L - 1, Math.floor(vel / (layerSplit || 0.68) * (L - 1) + 0.0001));
    const layer = pack.layers[Math.max(0, li)];
    const ns = layer.notes;
    let best = ns[0], bd = Infinity;
    for (const n of ns) {
      const d = Math.abs(n - midi) + (n > midi ? 0.01 : 0); // tie: prefer shifting up from below
      if (d < bd) { bd = d; best = n; }
    }
    const list = layer.byNote[best];
    return list[(rr || 0) % list.length];
  };

  MG.pickHit = function (packName, id, vel, rr) {
    const pack = MG.PACKS[packName];
    if (!pack) return null;
    const list = pack.byId[id];
    if (!list || !list.length) return null;
    const layers = [...new Set(list.map((z) => z.l))].sort();
    const l = layers.length > 1 && vel > 0.72 ? layers[layers.length - 1] : layers[0];
    const zs = list.filter((z) => z.l === l);
    return zs[(rr || 0) % zs.length];
  };
})();
