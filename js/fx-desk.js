/* Sound effects, the desk: hands out finished effects. They are made in background workers, so that the page never stutters,
   and the last few minutes of them are kept, so that hearing one again is instant. Also plays a single effect to try it out. */
(function () {
  'use strict';
  const MG = window.MG, FX = MG.fx, { SR } = FX, { RNG, hashStr, mulberry32 } = MG.luck;
  const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, ROOM = TOUCH ? 60 : 150; // seconds of sound kept
  const COLS = 480, RATE = 100; // columns of a picture; loudness values a second

  // ------------------------------------------------------------------ one finished effect
  /** What a page or a song needs to know about it: how it looks and how loud it is every hundredth of a second. */
  function facts(x, look) {
    const step = SR / RATE, power = new Float32Array(Math.ceil(x.n / step));
    for (let k = 0; k < power.length; k++) { let s = 0; const a = Math.floor(k * step), b = Math.min(x.n, Math.floor((k + 1) * step)); for (let i = a; i < b; i++) s += x.L[i] * x.L[i] + x.R[i] * x.R[i]; power[k] = s / (2 * Math.max(1, b - a)); }
    return { look: look(x, COLS), power };
  }
  /** Turns what was computed into something the browser can play. */
  function wrap(x) {
    const buf = new AudioBuffer({ numberOfChannels: 2, length: x.n, sampleRate: SR });
    buf.copyToChannel(x.L, 0); buf.copyToChannel(x.R, 1);
    return { buf, n: x.n, sec: x.sec, lead: x.lead, loop: x.loop, look: x.look, power: x.power, beats: x.beats || [], long: x.long, own: x.own || null, parts: x.parts || [], gain: x.gain || 1, deep: x.deep || 0, note: x.note == null ? null : x.note, lows: x.lows || 0, get L() { return buf.getChannelData(0); }, get R() { return buf.getChannelData(1); } };
  }

  // ------------------------------------------------------------------ the workers
  const CREW = (navigator.hardwareConcurrency || 4) >= 8 && !TOUCH ? 2 : 1, crew = [];
  let url = '', none = false, idle = 0;
  /** The program of a worker: the same functions as on the page, written out as text. */
  const program = () => `${hashStr}\n${mulberry32}\n${RNG}\nconst MG={RNG,audio:{kernel:(${MG.audio.kernelCode})()}};\n${MG.fxCode.map((f) => `(${f})(MG);`).join('\n')}\nconst SR=${SR},RATE=${RATE},COLS=${COLS};${facts}
    onmessage=(e)=>{const d=e.data;if(d.keep){MG.fx.keep(d.keep);return}try{const x=MG.fx.render(d.spec);Object.assign(x,facts(x,MG.fx.look));postMessage({id:d.id,x},[x.L.buffer,x.R.buffer])}catch(err){postMessage({id:d.id,error:String(err&&err.stack||err)})}}`;
  function hire() {
    try {
      if (!url) url = URL.createObjectURL(new Blob([program()], { type: 'text/javascript' }));
      const w = { worker: new Worker(url), job: null, packs: new Set() };
      w.worker.onmessage = (e) => { const j = w.job; w.job = null; if (e.data.error) j.fail(new Error(e.data.error)); else j.done(e.data.x); deal(); };
      w.worker.onerror = (e) => { if (e.preventDefault) e.preventDefault(); const j = w.job; w.worker.terminate(); crew.splice(crew.indexOf(w), 1); none = true; if (j) here(j); deal(); }; // this browser doesn't let us: from now on on the page itself
      crew.push(w);
      return w;
    } catch (e) { none = true; return null; }
  }
  async function here(j) {
    try { await FX.ready(FX.KINDS[j.spec.k]); await new Promise((r) => setTimeout(r, 0)); const x = FX.render(j.spec); Object.assign(x, facts(x, FX.look)); j.done(x); } catch (e) { j.fail(e); }
  }
  const line = []; // jobs whose recordings are there, waiting for a free worker
  function deal() {
    clearTimeout(idle);
    while (line.length) {
      if (none) { here(line.shift()); continue; }
      const w = crew.find((x) => !x.job) || (crew.length < CREW ? hire() : null);
      if (!w) { if (none) continue; return; }
      const j = line.shift();
      for (const p of j.packs) if (p.name[0] === '@' || !w.packs.has(p.name)) { w.packs.add(p.name); w.worker.postMessage({ keep: p.list }); }
      w.job = j; w.worker.postMessage({ id: j.key, spec: j.spec });
    }
    if (crew.length && crew.every((x) => !x.job)) idle = setTimeout(() => { for (const w of crew.splice(0)) w.worker.terminate(); }, 20000); // gives its memory back
  }

  // ------------------------------------------------------------------ asking for an effect
  const shelf = new Map(), asked = new Map(); // finished ones, the latest last; and the ones on their way
  /** The same effect always has the same name, whatever order its settings are in. */
  function keyOf(spec) { const p = spec.p || {}, f = FX.tidy(p, FX.KINDS[spec.k].loop); return [spec.k, spec.s, spec.n || '', Object.keys(FX.KNOBS).map((k) => (p[k] == null || p[k] === FX.KNOBS[k] ? '' : p[k])).join(), spec.root == null ? '' : spec.root + (spec.minor ? 'm' : '')].concat(Object.keys(f).length ? [...Object.keys(FX.FORM).map((k) => (f[k] == null ? '' : f[k])), f.line || '', f.mix || ''].join() : []).concat(spec.deep ? 'd' + spec.deep.toFixed(2) : [], spec.only ? `${spec.only}@${(+spec.gain || 0).toFixed(5)}` : []).join('/'); }
  function file(key, x) {
    shelf.set(key, x); let sum = 0;
    for (const [k, y] of [...shelf].reverse()) { sum += y.sec; if (sum > ROOM && k !== key) shelf.delete(k); }
  }
  const peek = (spec) => { const k = keyOf(spec), x = shelf.get(k); if (x) { shelf.delete(k); shelf.set(k, x); } return x; };
  /** Makes an effect, or takes it from the shelf. soon: it isn't needed yet, so everything else goes first, and it may be left out (null). */
  function get(spec, { soon = false } = {}) {
    const key = keyOf(spec), had = peek(spec);
    if (had) return Promise.resolve(had);
    let j = asked.get(key);
    if (j) { if (!soon && j.soon) { j.soon = false; const i = line.indexOf(j); if (i > 0) { line.splice(i, 1); push(j); } } return j.promise; }
    j = { key, spec, soon };
    j.promise = new Promise((res, rej) => {
      j.done = (x) => { asked.delete(key); const y = x && wrap(x); if (y) file(key, y); res(y); };
      j.fail = (e) => { asked.delete(key); rej(e); };
    });
    asked.set(key, j);
    Promise.all((FX.KINDS[spec.k].uses || []).map((name) => FX.pack(name).then((list) => ({ name, list })))).then((packs) => { j.packs = packs; push(j); deal(); }, j.fail);
    return j.promise;
  }
  function push(j) {
    if (j.soon) { line.push(j); const l = line.filter((x) => x.soon); if (l.length > 6) { line.splice(line.indexOf(l[0]), 1); l[0].done(null); } return; }
    let i = line.findIndex((x) => x.soon); if (i < 0) i = line.length; line.splice(i, 0, j);
  }

  /** This kind of effect is another one now: what was made of it is thrown away. */
  const forget = (k) => { for (const key of [...shelf.keys()]) if (key.startsWith(k + '/')) shelf.delete(key); };

  // ------------------------------------------------------------------ trying one out
  let run = null; // what is sounding: {src, gain, x, at, key}
  const ears = new Set(), tell = () => ears.forEach((fn) => fn());
  function stop(quick) {
    if (!run) return;
    const r = run, t = r.ctx.currentTime; run = null;
    r.gain.gain.cancelScheduledValues(t); r.gain.gain.setTargetAtTime(0, t, quick ? 0.004 : 0.012);
    try { r.src.stop(t + 0.1); } catch (e) { /* over already */ }
    tell();
  }
  /** Plays a finished effect through the player's volume. o: gain; phone: as a phone's little speaker would play it; key: a name for it; from: second to start at; loop: over and over, from there to its end (one that is made to repeat does so anyway, unless this is false). */
  function play(x, o = {}) {
    const player = MG.now.player, ctx = player.unlock();
    stop(true);
    const src = ctx.createBufferSource(), gain = ctx.createGain(); let end = src;
    const round = o.loop == null ? !!x.loop : !!o.loop;
    src.buffer = x.buf; src.loop = round; gain.gain.value = o.gain == null ? 1 : o.gain;
    if (o.phone) for (const [type, f] of [['highpass', 330], ['highpass', 330], ['lowpass', 9000]]) { const q = ctx.createBiquadFilter(); q.type = type; q.frequency.value = f; end.connect(q); end = q; }
    end.connect(gain); gain.connect(player.out);
    const from = Math.min(o.from || 0, Math.max(0, x.sec - 0.05)), at = ctx.currentTime + 0.02 - from, lo = x.loop ? 0 : from; src.loopStart = lo; src.loopEnd = x.sec; src.start(at + from, from);
    const mine = (run = { ctx, src, gain, x, at, key: o.key, lo, round });
    src.onended = () => { if (run === mine) { run = null; tell(); } setTimeout(() => gain.disconnect(), 50); };
    tell();
  }
  /** What is being tried out: {key, x, p (0 to 1)}, or null. */
  const secondOf = (r) => { const t = Math.max(0, r.ctx.currentTime - r.at), end = r.x.sec; return r.round && t >= end ? r.lo + ((t - r.lo) % (end - r.lo)) : Math.min(end, t); };
  const now = () => (run ? { key: run.key, x: run.x, p: secondOf(run) / run.x.sec, round: run.round } : null);
  /** Whether what is sounding starts over at its end. Can be changed while it plays. */
  function loop(on) { if (!run || run.round === !!on) return; const t = secondOf(run); run.round = run.src.loop = !!on; run.at = run.ctx.currentTime - t; tell(); }

  MG.desk = { get, peek, forget, wrap, facts, keyOf, play, stop, loop, now, on: (fn) => ears.add(fn), get workers() { return none ? 0 : crew.length; } };
})();
