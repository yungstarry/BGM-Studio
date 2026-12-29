/* Everything the pages share that isn't on screen: track settings and codes, songs, the library, what is remembered
   between visits, and files. No page elements are touched here. */
(function () {
  'use strict';
  const MG = window.MG, C = MG.CINE, PARTS = MG.STEMS;
  const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const NOW = 8, FORMS = 5; // this version's way of composing, and the first one with today's forms; tracks made with an earlier one keep their old form and sound
  const SHAPE_IDS = Object.keys(C.SHAPES), LEAD_IDS = Object.keys(C.LEADS), START_IDS = Object.keys(MG.FORM.STARTS); // positions are part of the track codes: new entries go at the end
  const FRAME_RATES = [24, 25, 30, 50, 60], MIN = 10, MAX = 300; // seconds
  const LANES = { drums: 'Drums', bass: 'Bass', chords: 'Chords', melody: 'Melody', extras: 'Extras' };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const int = (v, a, b, d) => { v = parseInt(v, 10); return Number.isFinite(v) ? clamp(v, a, b) : d; };
  const any = (a) => a[Math.floor(Math.random() * a.length)];
  const randSeed = () => 100000 + Math.floor(Math.random() * 900000);

  // ------------------------------------------------------------------ remembered between visits
  const box = (where) => ({
    get(k, d) { try { const v = JSON.parse(window[where].getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { window[where].setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    drop(k) { try { window[where].removeItem(k); } catch (e) { /* storage unavailable */ } },
  });
  // store: stays on this device. visit: survives a refresh, and is gone when the site is closed
  const store = box('localStorage'), visit = box('sessionStorage');
  /** What earlier versions stored for good now lasts for a visit only: it is moved over once. */
  const lend = (k) => { const v = store.get(k, null); if (v == null) return; if (visit.get(k, null) == null) visit.set(k, v); store.drop(k); };
  /** Runs a save soon, once, however often it is asked for; anything waiting is written before the page closes. */
  const waiting = new Map();
  function soon(key, fn, ms = 250) { clearTimeout((waiting.get(key) || {}).t); waiting.set(key, { fn, t: setTimeout(() => { waiting.delete(key); fn(); }, ms) }); }
  const flush = () => { for (const [k, w] of [...waiting]) { clearTimeout(w.t); waiting.delete(k); w.fn(); } };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  // ------------------------------------------------------------------ time
  const fmt = (s) => { s = Math.max(0, Math.floor(s + 1e-4)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtFrames = (s, fps) => { const f = Math.max(0, Math.round(s * fps)), w = Math.floor(f / fps); return `${Math.floor(w / 60)}:${String(w % 60).padStart(2, '0')}:${String(f % fps).padStart(2, '0')}`; };
  const whole = (s) => Math.abs(s - Math.round(s)) < 1e-4;
  /** A track's length: whole seconds, or with frames if it was set that precisely. */
  const fmtLen = (s, fps) => (whole(s) ? fmt(s) : fmtFrames(s, fps || 30));
  const fmtTenths = (s) => { const t = Math.max(0, Math.round(s * 10)); return Math.floor(t / 600) + ':' + String(Math.floor(t / 10) % 60).padStart(2, '0') + '.' + (t % 10); };
  /** "1:30", "90", "1:30.5" or "1:30:12" (with frames) -> seconds, or NaN. */
  function parseTime(txt, fps) {
    txt = String(txt).trim();
    let m;
    if ((m = /^(\d+):(\d{1,2}):(\d{1,2})$/.exec(txt))) return +m[2] < 60 && +m[3] < fps ? +m[1] * 60 + +m[2] + +m[3] / fps : NaN;
    if ((m = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(txt))) return +m[2] < 60 ? +m[1] * 60 + +m[2] : NaN;
    if (/^\d+(\.\d+)?$/.test(txt)) return +txt;
    return NaN;
  }
  function ago(ts) {
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' d ago';
    return new Date(ts).toLocaleDateString();
  }

  // ------------------------------------------------------------------ the mixer: every track has its own
  // cut: the sections in which a group is turned off, {part: [numbers of the sections]}; off: single instruments that are, {part: [their keys in
  // instruments.js]}; vol: how loud single instruments are, {part: {key: percent}},
  // where it isn't 100; lone: the only instrument to be heard, {p: part, k: key}; fx: the sound effects laid over it (fx-song.js)
  const newMix = (off) => ({ levels: Object.fromEntries(PARTS.map((p) => [p, 100])), muted: Object.fromEntries(PARTS.map((p) => [p, !!off && off.includes(p)])), solo: null, cut: {}, off: {}, vol: {}, lone: null, fx: [], fxv: 100 });
  const LOUDEST = 150, taper = (v) => Math.pow(v / 100, 2); // audio taper: 50% = -12 dB, 120% = +3 dB, 150% = +7 dB
  /** How loud one instrument is, in percent. */
  const volOf = (mix, p, k) => { const v = mix.vol[p] && mix.vol[p][k]; return v == null ? 100 : v; };
  function cleanMix(m) {
    const d = newMix();
    if (!m) return d;
    PARTS.forEach((p) => { if (m.levels && Number.isFinite(+m.levels[p])) d.levels[p] = clamp(+m.levels[p], 0, 120); if (m.muted) d.muted[p] = !!m.muted[p]; });
    d.solo = PARTS.includes(m.solo) ? m.solo : null;
    if (m.cut) PARTS.forEach((p) => { const l = Array.isArray(m.cut[p]) ? [...new Set(m.cut[p])].filter((i) => Number.isInteger(i) && i >= 0 && i < 100).sort((a, b) => a - b) : []; if (l.length) d.cut[p] = l; });
    if (m.off) PARTS.forEach((p) => { const l = Array.isArray(m.off[p]) ? [...new Set(m.off[p])].filter((k) => MG.instruments.KEY.test(k)).sort() : []; if (l.length) d.off[p] = l; });
    if (m.vol) PARTS.forEach((p) => { const o = {}, v = m.vol[p]; if (v && typeof v === 'object') for (const k of Object.keys(v).sort()) { const x = Math.round(clamp(+v[k], 0, LOUDEST)); if (MG.instruments.KEY.test(k) && Number.isFinite(x) && x !== 100) o[k] = x; } if (Object.keys(o).length) d.vol[p] = o; });
    if (m.lone && PARTS.includes(m.lone.p) && MG.instruments.KEY.test(m.lone.k)) d.lone = { p: m.lone.p, k: m.lone.k };
    d.fx = MG.fxSong.clean(m.fx); d.fxv = m.fxv == null ? 100 : Math.round(int(m.fxv, 0, MG.fxSong.TOP, 100) / 5) * 5; // how loud all of them are together
    return d;
  }
  const audible = (mix, p) => (mix.lone ? mix.lone.p === p : mix.solo ? mix.solo === p : !mix.muted[p]);
  /** Is this instrument heard at all? */
  const sounds = (mix, p, k) => (mix.lone ? mix.lone.p === p && mix.lone.k === k : audible(mix, p) && !(mix.off[p] && mix.off[p].includes(k))) && volOf(mix, p, k) > 0;
  const gain = (mix, p) => (audible(mix, p) ? taper(mix.levels[p]) : 0);
  const gains = (mix) => PARTS.map((p) => gain(mix, p));
  const plainMix = (mix) => !mix.solo && !mix.lone && !Object.keys(mix.off).length && !Object.keys(mix.vol).length && !(mix.fx && mix.fx.length) && PARTS.every((p) => mix.levels[p] === 100 && !mix.muted[p] && !mix.cut[p]);
  /** When each group is silent because some of its boxes are turned off: a list of [from, to] in seconds for every group. */
  const holes = (mix, x) => PARTS.map((p) => {
    const out = [];
    for (const i of mix.cut[p] || []) {
      if (!x.sections[i]) continue;
      const a = i ? x.sections[i].time : 0, b = x.sections[i + 1] ? x.sections[i + 1].time : x.duration + 1, l = out[out.length - 1];
      if (l && l[1] > a - 0.01) l[1] = b; else out.push([a, b]);
    }
    return out;
  });
  /** Forgets the instruments that a song doesn't have. */
  function only(m, x) {
    const has = MG.instruments.list(x), there = (p, k) => has[p].some((i) => i.key === k);
    for (const p of Object.keys(m.off)) { const l = m.off[p].filter((k) => there(p, k)); if (l.length) m.off[p] = l; else delete m.off[p]; }
    for (const p of Object.keys(m.vol)) { for (const k of Object.keys(m.vol[p])) if (!there(p, k)) delete m.vol[p][k]; if (!Object.keys(m.vol[p]).length) delete m.vol[p]; }
    if (m.lone && !there(m.lone.p, m.lone.k)) m.lone = null;
    return m;
  }
  const sifted = new WeakMap();
  /** The song without the instruments that are turned off, and with the others as loud as they were set. What it is made of is the same in every other way; with nothing changed it is the song itself. */
  function sift(x, mix) {
    if (!mix || (!mix.lone && !Object.keys(mix.off).length && !Object.keys(mix.vol).length)) return x;
    const { lone, off, vol } = mix, m = only(cleanMix({ off, lone, vol }), x), drop = m.lone ? { [m.lone.p]: null } : m.off, heard = (p, k) => (m.lone ? m.lone.p === p && m.lone.k === k : !(m.off[p] && m.off[p].includes(k))), key = (m.lone ? `~${PARTS.indexOf(m.lone.p)}${m.lone.k}` : offText(m.off)) + volText(m.vol, heard);
    if (!key) return x;
    let all = sifted.get(x); if (!all) sifted.set(x, (all = new Map()));
    if (!all.has(key)) {
      const gone = Object.fromEntries(Object.entries(drop).map(([p, l]) => [p, (k) => (l ? l.includes(k) : k !== m.lone.k)]));
      if (all.size > 11) all.delete(all.keys().next().value);
      all.set(key, Object.assign({}, x, { events: x.events.filter((e) => !gone[e.part] || !gone[e.part](MG.instruments.keyOf(e.inst))).map((e) => { const v = m.vol[e.part] ? volOf(m, e.part, MG.instruments.keyOf(e.inst)) : 100; return v === 100 ? e : v ? Object.assign({}, e, { vol: taper(v) }) : null; }).filter(Boolean), whole: x, sift: key, made: null, zones: null }));
    }
    return all.get(key);
  }
  /** Instruments that are off, as text: the number of the lane and the key, for each. */
  const offText = (off) => { const l = PARTS.flatMap((p, i) => (off[p] || []).map((k) => i + k)); return l.length ? '~u' + l.join('.') : ''; };
  /** And how loud the others are: the same, then the percent. heard: only of those. */
  const volText = (vol, heard) => { const l = PARTS.flatMap((p, i) => Object.keys(vol[p] || {}).filter((k) => !heard || heard(p, k)).map((k) => `${i}${k}_${vol[p][k]}`)); return l.length ? '~g' + l.join('.') : ''; };
  const volFrom = (text) => { const out = {}; (text ? text.split('.') : []).forEach((x) => { const p = PARTS[x[0]], [k, v] = x.slice(1).split('_'); (out[p] = out[p] || {})[k] = +v; }); return out; };
  const offFrom = (text) => { const out = {}; (text ? text.split('.') : []).forEach((x) => { const p = PARTS[x[0]]; (out[p] = out[p] || []).push(x.slice(1)); }); return out; };
  /** The boxes that were turned off and the sound effects, found again in another version of the song: its second verse stays its second
      verse. still: the effects stay at the same second instead, because they belong to a video. */
  function moveCut(mix, from, to, still, map) {
    const m = only(cleanMix(mix), to), names = (x) => { const n = {}; return x.sections.map((s) => { const k = MG.FORM.NAMES[s.tag] || s.type; n[k] = (n[k] || 0) + 1; return k + n[k]; }); };
    m.fx = MG.fxSong.move(m.fx, from, to, still, map);
    if (from === to || !Object.keys(m.cut).length) return m;
    const a = names(from), b = names(to);
    for (const p of Object.keys(m.cut)) { const l = map ? map.map((x, j) => (m.cut[p].includes(x) ? j : -1)).filter((j) => j >= 0) : m.cut[p].map((i) => b.indexOf(a[i])).filter((i) => i >= 0); if (l.length) m.cut[p] = l.sort((x, y) => x - y); else delete m.cut[p]; }
    return m;
  }
  const maskOf = (mix) => PARTS.reduce((a, p, i) => a | (audible(Object.assign({}, mix, { lone: null }), p) ? 1 << i : 0), 0); // hearing only one instrument is for a moment: links leave it out
  const mixFromMask = (mask) => newMix(PARTS.filter((p, i) => !(mask & (1 << i))));

  // ------------------------------------------------------------------ settings and track codes
  const SCALE_CH = { major: 'M', minor: 'm', dorian: 'd', mixolydian: 'y', lydian: 'l', phrygian: 'p' }, CH_SCALE = Object.fromEntries(Object.entries(SCALE_CH).map(([k, v]) => [v, k]));
  const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  const fpsOf = (v) => (FRAME_RATES.includes(+v) ? +v : 30);
  /** A length the composer can write, on a whole frame. */
  const fitLength = (v, fps, d = 30) => Math.round((Number.isFinite(+v) ? clamp(+v, MIN, MAX) : d) * fps) / fps;
  /** The latest a big moment can start: it needs four seconds to play out. */
  const lastHit = (duration) => Math.floor((duration - 4) * 10 + 1e-6) / 10;
  function cleanChain(chain, below) {
    const out = [];
    for (const x of Array.isArray(chain) ? chain : []) {
      if (!x || !Number.isFinite(+x.duration)) continue;
      const frameRate = fpsOf(x.frameRate), duration = fitLength(x.duration, frameRate);
      if (duration > (out.length ? out[out.length - 1].duration : 0) && !(duration >= below)) out.push({ duration, frameRate });
    }
    return out;
  }
  /** Every field a track needs, whatever it was made from: a library entry, a code, or the controls. */
  function norm(h) {
    const style = MG.STYLES[h.style] ? h.style : 'upbeat', n = MG.STYLES[style].flavors.length, frameRate = fpsOf(h.frameRate), duration = fitLength(h.duration, frameRate), reseed = {};
    if (h.reseed) PARTS.forEach((p) => { const v = +h.reseed[p]; if (v > 0 && v < 36) reseed[p] = v; });
    const flavor = Number.isInteger(h.flavor) && h.flavor > 0 && h.flavor < n ? h.flavor : 0, last = lastHit(duration), seed = +h.seed || 1, hit = h.hit >= 3 && h.hit < last + 0.1 ? Math.min(last, Math.round(h.hit * 10) / 10) : null;
    const order = !MG.FORM.readOrder(h.order) ? null : hit != null ? MG.FORM.loose(h.order) : h.order, form = !order && MG.FORM.unpack(h.form) ? h.form : null, old = h.engine > 0 && h.engine < FORMS && !h.start && !form && !order && (!h.shape || MG.FORM.ARCS[h.shape]);
    return {
      engine: old ? MG.engineFor(style, flavor) : h.engine > 0 && h.engine < NOW ? Math.max(FORMS, Math.floor(h.engine)) : NOW, style, flavor, seed, bpm: int(h.bpm, 50, 180, 110), energy: int(h.energy, 1, 10, 6), duration, frameRate,
      extensionChain: order ? [] : cleanChain(h.extensionChain, duration),
      key: Number.isInteger(h.key) && h.key >= 0 && h.key < 12 ? h.key : null, scale: SCALE_CH[h.scale] ? h.scale : null,
      ending: ['natural', 'fade', 'stinger'].includes(h.ending) ? h.ending : 'auto',
      intro: h.intro != null && Number.isFinite(+h.intro) && h.intro >= 0 ? Math.min(20, Math.round(h.intro)) : null, lift: !!h.lift,
      form, shape: form ? null : SHAPE_IDS.includes(h.shape) ? h.shape : old ? MG.FORM.first({ style, flavor, seed }) : null, start: START_IDS.includes(h.start) ? h.start : null, lead: LEAD_IDS.includes(h.lead) ? h.lead : null,
      hit,
      theme: !old && MG.THEME.read(h.theme) ? h.theme : null, // the tune and chords of the song this one was turned from
      order, // the sections as somebody arranged them (forms.js)
      curve: MG.FORM.writeCurve(MG.FORM.readCurve(h.curve) || []), // where somebody made it stronger or weaker (forms.js)
      reseed: Object.keys(reseed).length ? reseed : null,
    };
  }
  /** Which sections are turned off, as text: one group after the other, four sections to a character. */
  const cutText = (cut) => PARTS.map((p) => { let t = ''; const l = (cut && cut[p]) || []; for (let k = 0; k * 4 <= Math.max(-1, ...l); k++) t += l.reduce((a, i) => (i >> 2 === k ? a | (1 << (i & 3)) : a), 0).toString(16); return t || '0'; }).join('.');
  const cutFrom = (text) => { const out = {}; (text || '').split('.').forEach((t, k) => { const l = []; [...t].forEach((c, j) => { for (let b = 0; b < 4; b++) if (parseInt(c, 16) & (1 << b)) l.push(j * 4 + b); }); if (l.length) out[PARTS[k]] = l; }); return out; };
  /** Short text that recreates a track. Whole-second lengths stay compact; -t holds a frame-exact length, -x the lengths it was extended from.
      mix: add which groups are on, and in which sections. */
  function codeOf(s, mix) {
    const step = (x) => `${fpsOf(x.frameRate)}_${Math.round(x.duration * fpsOf(x.frameRate))}`;
    let c = `v${s.engine}-${s.style}-${s.seed}-${s.bpm}-${s.energy}-${Math.floor(s.duration + 1e-6)}-${mix ? maskOf(mix) : 31}`;
    if (s.key != null || s.scale) c += `-k${s.key != null ? s.key : 'x'}${SCALE_CH[s.scale] || 'x'}`;
    if (s.ending !== 'auto') c += '-e' + s.ending[0];
    if (s.flavor) c += '-f' + s.flavor;
    if (s.intro != null) c += '-i' + s.intro;
    if (s.lift) c += '-l';
    if (s.reseed) c += '-r' + PARTS.map((p) => B36[s.reseed[p] || 0]).join('');
    if (s.shape) c += '-h' + SHAPE_IDS.indexOf(s.shape);
    if (s.lead) c += '-m' + LEAD_IDS.indexOf(s.lead);
    if (!whole(s.duration)) c += '-t' + step(s);
    if (s.extensionChain.length) c += '-x' + s.extensionChain.map(step).join('.');
    if (s.hit != null) c += '-d' + Math.round(s.hit * 10);
    if (s.start) c += '-s' + START_IDS.indexOf(s.start);
    if (s.form) c += '-p' + s.form;
    if (s.theme) c += '-w' + s.theme;
    if (s.curve) c += '-c' + s.curve;
    if (s.order) c += '-o' + s.order;
    if (mix && Object.keys(mix.cut).length) c += '-q' + cutText(mix.cut);
    const fx = mix && mix.fx && mix.fx.length ? MG.fxSong.code(mix.fx, mix.fxv) : ''; if (fx) c += '-j' + fx;
    if (mix && Object.keys(mix.off).length) c += '-u' + offText(mix.off).slice(2);
    if (mix && Object.keys(mix.vol).length) c += '-g' + volText(mix.vol).slice(2);
    return c;
  }
  function parseCode(code) {
    const m = /^v(\d+)-([a-z]+)-(\d{1,9})-(\d{2,3})-(\d{1,2})-(\d{2,3})-(\d{1,2})(?:-k(x|\d{1,2})([Mmxdylp]))?(?:-e([nfs]))?(?:-f(\d{1,2}))?(?:-i(\d{1,2}))?(-l)?(?:-r([0-9a-z]{5}))?(?:-h(\d{1,2}))?(?:-m(\d{1,2}))?(?:-t(24|25|30|50|60)_(\d{1,6}))?(?:-x((?:24|25|30|50|60)_\d{1,6}(?:\.(?:24|25|30|50|60)_\d{1,6})*))?(?:-d(\d{2,4}))?(?:-s(\d))?(?:-p([0-9a-z]{2}(?:[nJVvPIiCXBbOZ][0-9a-z]{4}[0-9a-v]){1,40}))?(?:-w([0-9a-z_]{38,902}))?(?:-c((?:[0-9a-z]{3}){1,90}))?(?:-o((?:[nJVvPIiCXBbOZ][0-9a-z]{2}[0-9a-y][0-9a-z]{3}){1,40}(?:T[0-9a-z]{6})?))?(?:-q([0-9a-f]{1,25}(?:\.[0-9a-f]{1,25}){4}))?(?:-j((?:[0-9a-z]{17}){1,40}(?:_[0-9a-z]{4,90}){0,41}))?(?:-u([0-4][a-z0-9]{2,12}(?:\.[0-4][a-z0-9]{2,12}){0,80}))?(?:-g([0-4][a-z0-9]{2,12}_\d{1,3}(?:\.[0-4][a-z0-9]{2,12}_\d{1,3}){0,80}))?$/.exec(String(code).trim().replace(/^.*#/, ''));
    if (!m || !MG.STYLES[m[2]]) return null;
    const reseed = {};
    if (m[14]) PARTS.forEach((p, i) => { reseed[p] = B36.indexOf(m[14][i]); });
    return {
      settings: norm({
        engine: +m[1], style: m[2], seed: +m[3], bpm: +m[4], energy: +m[5], duration: m[17] ? +m[18] / +m[17] : +m[6], frameRate: m[17] ? +m[17] : 30, reseed,
        extensionChain: m[19] ? m[19].split('.').map((x) => { const [f, n] = x.split('_').map(Number); return { duration: n / f, frameRate: f }; }) : [],
        key: m[8] && m[8] !== 'x' ? +m[8] : null, scale: CH_SCALE[m[9]], ending: { n: 'natural', f: 'fade', s: 'stinger' }[m[10]], flavor: m[11] ? +m[11] : 0,
        intro: m[12] != null ? +m[12] : null, lift: !!m[13], shape: SHAPE_IDS[m[15]], lead: LEAD_IDS[m[16]], hit: m[20] ? +m[20] / 10 : null, start: START_IDS[m[21]], form: m[22], theme: m[23], curve: m[24], order: m[25],
      }),
      mix: cleanMix(Object.assign(mixFromMask(+m[7]), { cut: cutFrom(m[26]), fx: MG.fxSong.parse(m[27]), fxv: MG.fxSong.volIn(m[27]), off: offFrom(m[28]), vol: volFrom(m[29]) })),
    };
  }

  // ------------------------------------------------------------------ songs
  const write = (s, over) => MG.compose(Object.assign({
    engine: s.engine, style: s.style, flavor: s.flavor, seed: s.seed, bpm: s.bpm, energy: s.energy, duration: s.duration, key: s.key, scale: s.scale, ending: s.ending === 'auto' ? undefined : s.ending,
    intro: s.intro == null ? undefined : s.intro, lift: s.lift, reseed: s.reseed, shape: s.shape || undefined, form: s.form || undefined, start: s.start || undefined, lead: s.lead || undefined, hit: s.hit == null ? undefined : s.hit, theme: s.theme || undefined, curve: s.curve || undefined, order: s.order || undefined, parts: {},
  }, over));
  /** Carries a song on past its ending: all of it but the closing bars stays as it is, then the same tune goes on in new
      sections, taken from a longer version of the piece at the point where exactly the missing time is left. */
  function carryOn(A, s, total) {
    const last = A.sections[A.sections.length - 1], keep = last.type === 'outro' && A.sections.length > 1 ? A.sections.slice(0, -1) : A.sections, cut = keep === A.sections ? A.endT : last.time, want = total - cut;
    const after = keep[keep.length - 1].type, taste = { B: { C: 0, A: 0.4, outro: 1.2, B: 2 }, A: { B: 0, C: 0.5, A: 1, outro: 1.5 }, C: { B: 0, A: 0.2, C: 2, outro: 2 }, intro: { A: 0, B: 0.5, C: 1, outro: 3 } }[after] || {};
    let best = null;
    const attempt = (d) => {
      const B = write(s, { duration: clamp(d, MIN, MAX), key: A.keyPc, intro: undefined, hit: undefined, curve: undefined });
      B.sections.forEach((x, j) => {
        if (!j) return;
        const f = want / (B.duration - x.time), cost = Math.abs(Math.log(f)) * 30 + (taste[x.type] != null ? taste[x.type] : 1);
        if (!best || cost < best.cost) best = { B, j, f, cost };
      });
    };
    for (let k = -3; k <= 3; k++) attempt(total + k * 2 * A.barSec);
    for (let k = 0; k < 3 && best && Math.abs(best.f - 1) > 0.002; k++) attempt(best.B.duration + want - (best.B.duration - best.B.sections[best.j].time));
    if (!best) return write(s, { duration: total });
    const { j, f } = best, from = best.B.sections[j].time, curve = MG.FORM.moveCurve(s.curve, s.duration, best.B.duration, (t) => from + (t - cut) / f);
    const B = curve ? write(s, { duration: best.B.duration, key: A.keyPc, intro: undefined, hit: undefined, curve }) : best.B, at = (t) => cut + (t - from) * f, moved = (o) => Object.assign({}, o, { t: at(o.t) }, o.d ? { d: o.d * f } : null);
    const sections = keep.concat(B.sections.slice(j).map((x) => Object.assign({}, x, { time: at(x.time) }))).map((x, i) => Object.assign({}, x, { index: i, isPeak: x.isPeak && (i >= keep.length || s.hit != null) }));
    return Object.assign({}, A, {
      settings: Object.assign({}, A.settings, { duration: total }), duration: total, endT: at(B.endT), tail: B.tail * f, fadeOut: B.fadeOut, sections, made: null, zones: null,
      events: A.events.filter((e) => e.t < cut - 0.012 && !(e.land && e.t + (e.d || 0) > cut + 0.1)).concat(B.events.filter((e) => e.t >= from - 0.012).map(moved)).sort((x, y) => x.t - y.t),
      power: A.power.filter((p) => p.t < cut - 0.012).concat(B.power.filter((p) => p.t >= from - 0.012).map((p) => Object.assign({}, p, { t: at(p.t) }))),
      kickTimes: (A.kickTimes || []).filter((t) => t < cut - 0.012).concat((B.kickTimes || []).filter((t) => t >= from - 0.012).map(at)),
      lift: B.lift ? Object.assign({}, B.lift, { t: at(B.lift.t) }) : null,
    });
  }
  const songs = new Map();
  /** The written score of a track (15-25 ms the first time, then from memory). */
  function song(s) {
    const id = codeOf(s);
    let x = songs.get(id);
    if (!x) {
      const chain = s.extensionChain;
      if (!chain.length) x = write(s);
      else { x = write(s, { duration: chain[0].duration, lift: false, curve: MG.FORM.moveCurve(s.curve, s.duration, chain[0].duration, (t) => t) || undefined }); chain.slice(1).concat([s]).forEach((step, i) => { x = carryOn(x, i === chain.length - 1 ? s : Object.assign({}, s, { lift: false }), step.duration); }); }
    }
    songs.delete(id); songs.set(id, x);
    if (songs.size > 30) songs.delete(songs.keys().next().value);
    return x;
  }
  /** Its recording. mix: without the instruments that are turned off in it. */
  const tapeId = (s, mix) => codeOf(s) + (sift(song(s), mix).sift || '');
  const tape = (s, mix) => MG.tape.get(tapeId(s, mix), () => sift(song(s), mix));
  /** A score that is only being tried out, while a control is still moving. */
  const draft = (s) => (s.extensionChain.length ? null : write(s));

  // ------------------------------------------------------------------ tracks: what a list, the player bar or the studio shows
  const tagsOf = (style, flavor, minor) => { const f = MG.STYLES[style].flavors[flavor]; return f.genres ? [f.genres, f.moods] : [C.TAGS[f.concept][0], C.TAGS[f.concept][1].concat(minor ? C.TAGS[f.concept][2] : C.TAGS[f.concept][3])]; };
  /** Adds the facts that follow from the settings. */
  function dress(t) {
    const s = t.settings, [genres, moods] = tagsOf(s.style, s.flavor, t.minor);
    return Object.assign(t, { id: codeOf(s), styleName: MG.flavored(s.style, s.flavor).fname, use: MG.STYLES[s.style].name, genres, moods, peak: t.peak > 1.5 ? t.peak : null, key: t.keyName.split(' ')[0], art: { style: s.style, flavor: s.flavor, seed: s.seed, motif: t.motif } });
  }
  /** Where the sections of a song meet, as text: two characters each, in 1/1000 of its length. Songs from one long curve have none. */
  const cutsOf = (x) => (x.sections[0] && x.sections.some((s) => s.flat) ? x.sections.slice(1).map((s) => Math.min(999, Math.round((s.time / x.duration) * 1000)).toString(36).padStart(2, '0')).join('') : '');
  /** Which of n waveform bars to leave out, so that the sections of a track stand apart. */
  const gaps = (cuts, n) => { const out = new Set(); for (let i = 0; cuts && i < cuts.length; i += 2) out.add(Math.min(n - 1, Math.floor((parseInt(cuts.slice(i, i + 2), 36) / 1000) * n))); return out; };
  const peakOf = (x) => { const p = x.sections.find((q) => q.isPeak && q.type === 'B') || x.sections.find((q) => q.type === 'B'); return p ? Math.round(p.time * 10) / 10 : null; };
  /** A track from its settings alone: it is composed to find out its name, key and shape. */
  function track(settings, more) {
    const s = norm(settings), x = song(s);
    return dress(Object.assign({ settings: s, name: x.name, keyName: x.keyName, minor: !!x.minor, bpm: Math.round(x.bpm), shape: x.shape, start: x.start, cuts: cutsOf(x), inst: C.describe(x).inst, wf: C.scoreWave(x, 80), motif: MG.cover.motifOf(s.curve ? song(norm(Object.assign({}, s, { curve: null }))) : x), // (a song keeps its cover when its energy is changed)
       peak: peakOf(x) }, more));
  }
  /** Would the track play this very tune (the text of a theme) without borrowing it? */
  const own = (s, change, tune) => MG.THEME.pack(song(norm(Object.assign({}, s, change, { theme: null }))).theme()) === tune;
  /** A new length for a song, so that it is still that song: its tune and chords come along where the composer would write others. */
  function kept(s, change) {
    if (s.theme) return change;
    const x = song(s), tune = MG.THEME.pack(x.theme());
    return own(s, change, tune) ? change : Object.assign({}, change, { theme: '1' + x.meter + tune });
  }
  /** The same song with its sections in another order (change.order). from: which section each new one was (-1: none). By itself or with its
      tune written down: whichever plays the sections more like they were. */
  function arranged(s, change, from) {
    const held = kept(s, change); if (held === change) return change;
    const spots = (x) => x.sections.map((q, i, all) => { const a = i ? q.time : 0, b = all[i + 1] ? all[i + 1].time : x.duration, out = new Set(); for (const e of x.events) if (e.m && !e.land && (e.part === 'melody' || e.part === 'chords') && e.t >= a - 0.05 && e.t < b - 0.05) out.add(e.part + Math.round(((e.t - a) / x.barSec) * 8) + ':' + (e.part === 'melody' ? e.m : e.m % 12)); return out; });
    const was = spots(song(s)), like = (c) => { let n = 0; spots(song(norm(Object.assign({}, s, c)))).forEach((x, j) => { const y = was[from[j]]; if (y) x.forEach((k) => { if (y.has(k)) n++; }); }); return n; };
    return like(held) > like(change) * 1.1 ? held : change;
  }
  /** What has to change so that a song gets the sections it has by itself again. */
  function unordered(s) { const o = { order: null, form: null, start: null, intro: null }; return s.theme && own(s, o, s.theme.slice(2)) ? Object.assign(o, { theme: null }) : o; }
  /** What has to change to turn a track into another style: its tune, its chords, its key, its name and its length stay. */
  function turned(s, style, flavor) {
    const h = song(s).theme(), v = MG.THEME.turn(h, style, flavor), o = { engine: NOW, style, flavor, theme: v.theme, bpm: v.bpm, energy: energyOf(style, flavor), lead: null, scale: null, reseed: null, extensionChain: [] };
    if (s.engine < FORMS) o.shape = null;
    if (h.style === style && h.flavor === flavor) { const home = Object.assign({}, o, { theme: null, bpm: Math.round(h.bpm) }); if (own(s, home, v.theme.slice(2))) return redrawn(s, home); } // back where it came from
    if (s.form) { // a speed near it at which the given sections fall on whole bars
      const [lo, hi] = MG.flavored(style, flavor).bpm; let best = Infinity;
      for (let b = Math.max(lo, Math.ceil(v.bpm * 0.93)); b <= Math.min(hi, v.bpm * 1.07); b++) { const c = MG.FORM.fit(s.form, s.duration, b) + Math.abs(Math.log2(b / v.bpm)) * 6; if (c < best) { best = c; o.bpm = b; } }
    }
    return redrawn(s, o);
  }
  /** An energy curve is kept as steps away from what a song does by itself. Another style does something else by itself: where the curve was drawn, the music gets as strong there as it was. */
  function redrawn(s, change) {
    if (!s.curve) return change;
    const was = song(s).power, x = song(norm(Object.assign({}, s, change, { curve: null }))), total = x.duration;
    const list = x.power.map((p, i, all) => { const mid = (p.t + (all[i + 1] ? all[i + 1].t : x.endT)) / 2, q = was.reduce((a, b) => (b.t <= mid + 0.01 ? b : a), was[0]); return { a: p.t / total, d: p.fixed || q.fixed || Math.abs(q.now - q.own) < 0.25 ? 0 : q.now - p.own }; });
    return Object.assign(change, { curve: MG.FORM.writeCurve(list) });
  }
  /** The styles of a category, best match first, for turning this track into one of them. */
  const turnsTo = (s, style) => MG.THEME.order(song(s).theme(), style, s.seed);
  /** What has to change so that a track moves to another scale and stays the same song. Without a scale it goes back to its own. */
  function scaled(s, scale) {
    const r = s.reseed || {}, x = song(s);
    if (!scale) return s.theme && own(s, { scale: null }, s.theme.slice(2)) ? { scale: null, theme: null } : { scale: null };
    return s.theme && !r.melody && !r.chords ? { scale } : { scale, theme: '1' + x.meter + MG.THEME.pack(x.theme()), reseed: Object.assign({}, r, { melody: 0, chords: 0 }) };
  }
  /** The same track at another length (null: its own). same: with the very same tune, which takes a little longer to write. */
  const fits = new Map();
  function fitted(t, seconds, frameRate = t.settings.frameRate, same = false) {
    if (!seconds || seconds === t.settings.duration) return t;
    const k = t.id + '>' + seconds + '/' + frameRate + same;
    if (!fits.has(k)) { if (fits.size > 400) fits.clear(); const change = { duration: seconds, frameRate, extensionChain: [], hit: null, intro: t.settings.intro == null ? null : Math.min(t.settings.intro, Math.round(seconds / 4)) }; fits.set(k, track(Object.assign({}, t.settings, same ? kept(t.settings, change) : change), { name: t.name, fitted: true })); }
    return fits.get(k);
  }
  const fromRow = ([mood, flavor, seed, bpm, energy, duration, name, keyName, realBpm, shape, minor, inst, wf, motif, peak, start, cuts]) => dress({
    settings: norm({ style: MG.STYLE_ORDER[mood], flavor, seed, bpm, energy, duration }), name, keyName, minor: !!minor, bpm: realBpm, shape: SHAPE_IDS[shape], start: START_IDS[start], cuts, inst: inst.map((i) => C.INSTRUMENTS[i]), wf, motif, peak });
  /** How a track is kept in storage: its settings and the few facts that are slow to work out. */
  const slim = (t) => ({ settings: t.settings, name: t.name, keyName: t.keyName, minor: t.minor, bpm: t.bpm, shape: t.shape, start: t.start, cuts: t.cuts || undefined, inst: t.inst, wf: t.wf, motif: t.motif, peak: t.peak, label: t.label || undefined, family: t.family || undefined });
  const revive = (o) => { try { return o && o.settings && MG.STYLES[o.settings.style] ? (o.wf && o.motif != null && o.inst ? dress(Object.assign({}, o, { settings: norm(o.settings) })) : track(o.settings, o.name ? { name: o.name, label: o.label, family: o.family } : null)) : null; } catch (e) { return null; } };
  let catalog = null;
  const catalogue = () => catalog || (catalog = MG.CATALOG.map(fromRow));

  // ------------------------------------------------------------------ the library: saved, downloaded and recently played tracks
  // Only a track that is saved or downloaded is stored on this device. The others are listed under Recent until the site is closed.
  const ears = {};
  const on = (ev, fn) => { (ears[ev] = ears[ev] || []).push(fn); };
  const emit = (ev) => (ears[ev] || []).forEach((fn) => fn());
  const LIB = 'bgm.library.v3', COLS = 'bgm.collections.v1', PLAYED = 'bgm.played.v1', OLD = 'bgm.history.v2', RECENT = 100;
  let shelf = new Map(), cols = store.get(COLS, []); // shelf: id -> {t: track, saved, dl, at, plays, cols, mix}
  const stays = (e) => !!(e.saved || e.dl);
  const rows = (some) => [...shelf.values()].filter(some).map((e) => ({ t: slim(e.t), saved: e.saved, dl: e.dl, at: e.at, plays: e.plays, cols: e.cols, mix: plainMix(e.mix) ? undefined : e.mix }));
  function loadLibrary() {
    const kept = store.get(LIB, null), put = (o, more) => { const t = revive(o); if (t && !shelf.has(t.id)) shelf.set(t.id, Object.assign({ saved: 0, dl: 0, at: 0, plays: 0, cols: [], mix: newMix() }, more, { t, mix: cleanMix(more.mix) })); };
    if (kept) {
      kept.forEach((r) => put(r.t, r)); visit.get(PLAYED, []).forEach((r) => put(r.t, r)); store.drop(OLD);
      if (kept.some((r) => !stays(r))) saveLibrary(); // earlier versions stored the recent ones too: they stay for this visit
      return;
    }
    // the library of earlier versions: favourites and the old single collection become collections
    const old = store.get(OLD, []), liked = old.some((h) => h.fav) && old.some((h) => !h.fav);
    old.slice().reverse().forEach((h) => put({ settings: h, name: h.name, label: h.label, family: h.family }, { saved: h.created || Date.now(), at: h.created || 0, dl: h.dl || 0, plays: h.plays || 0, mix: h.mix, cols: [h.col, liked && h.fav ? 'Favorites' : null].filter(Boolean) }));
    if (liked && !cols.includes('Favorites')) { cols = cols.concat('Favorites'); store.set(COLS, cols); }
    if (old.length) saveLibrary(); else visit.get(PLAYED, []).forEach((r) => put(r.t, r));
  }
  function saveLibrary() {
    [...shelf.entries()].filter(([, e]) => !stays(e)).sort((a, b) => b[1].at - a[1].at).slice(RECENT).forEach(([id]) => shelf.delete(id));
    store.set(LIB, rows(stays)); visit.set(PLAYED, rows((e) => !stays(e)));
  }
  const touch = () => { soon('library', saveLibrary); emit('library'); };
  // another tab changed the library: take that over, so the two never overwrite each other
  addEventListener('storage', (e) => { if (e.key !== LIB && e.key !== COLS) return; const mine = [...shelf.values()].filter((x) => !stays(x)); cols = store.get(COLS, []); shelf = new Map(); loadLibrary(); mine.forEach((x) => { if (!shelf.has(x.t.id)) shelf.set(x.t.id, x); }); emit('library'); });
  /** Asks the browser not to clear this site's storage when space runs low. (Firefox would show a question, so not there.) */
  let asked = false;
  const settle = () => { if (asked || 'mozInnerScreenX' in window || !navigator.storage || !navigator.storage.persist) return; asked = true; navigator.storage.persist().catch(() => {}); };
  function entry(t, make) {
    let e = shelf.get(t.id);
    if (!e && make) shelf.set(t.id, (e = { t, saved: 0, dl: 0, at: 0, plays: 0, cols: [], mix: cleanMix(MG.now && MG.now.mixOf(t.id)) })); // as it sounds right now, if it is open
    return e;
  }
  const lib = {
    get: (id) => shelf.get(id),
    isSaved: (id) => !!(shelf.get(id) || {}).saved,
    saved: () => [...shelf.values()].filter((e) => e.saved).sort((a, b) => b.saved - a.saved),
    downloaded: () => [...shelf.values()].filter((e) => e.dl).sort((a, b) => b.dl - a.dl),
    recent: () => [...shelf.values()].filter((e) => e.at).sort((a, b) => b.at - a.at),
    inCollection: (name) => [...shelf.values()].filter((e) => e.cols.includes(name)).sort((a, b) => b.saved - a.saved),
    save(t, mix) { settle(); const e = entry(t, true); e.saved = Date.now(); if (mix) e.mix = cleanMix(mix); touch(); },
    /** Takes a track out of Saved. Nothing of it stays, unless it was downloaded: then it is still under Downloaded. Returns what putBack needs. */
    unsave(id) { const e = shelf.get(id); if (!e) return null; const was = Object.assign({}, e); if (e.dl) { e.saved = 0; e.cols = []; } else shelf.delete(id); touch(); return was; },
    putBack(e) { if (e) { shelf.set(e.t.id, Object.assign(e, { cols: e.cols.filter((c) => cols.includes(c)) })); touch(); } },
    played(t, mix) { const e = entry(t, true); e.at = Date.now(); e.plays++; if (mix) e.mix = cleanMix(mix); touch(); },
    /** A track in the studio became another version: the list of recent tracks shows the latest one only. */
    moved(oldId, t, mix) { const e = shelf.get(oldId), n = entry(t, true); if (e && e !== n && !e.saved && !e.dl) { n.plays += e.plays; shelf.delete(oldId); } n.at = Date.now(); if (mix) n.mix = cleanMix(mix); touch(); },
    downloadedNow(t) { entry(t, true).dl = Date.now(); touch(); },
    mixOf: (id) => cleanMix((shelf.get(id) || {}).mix),
    setMix(t, mix) { const e = shelf.get(t.id); if (e) { e.mix = cleanMix(mix); soon('library', saveLibrary); } },
    rename(t, name) { t.name = name; const e = entry(t, true); e.t.name = name; if (!e.saved) e.saved = Date.now(); touch(); },
    nameOf: (id) => ((shelf.get(id) || {}).t || {}).name,
    remove(id) { const e = shelf.get(id); shelf.delete(id); touch(); return e; },
    /** Forgets what was played but neither saved nor downloaded. */
    clearRecent() { for (const [id, e] of [...shelf]) { if (e.saved || e.dl) e.at = 0; else shelf.delete(id); } touch(); },
    collections: () => cols.slice().sort((a, b) => a.localeCompare(b)),
    addCollection(name) { if (!cols.includes(name)) { cols = cols.concat(name); store.set(COLS, cols); } emit('library'); },
    renameCollection(a, b) { cols = [...new Set(cols.map((c) => (c === a ? b : c)))]; store.set(COLS, cols); shelf.forEach((e) => { e.cols = [...new Set(e.cols.map((c) => (c === a ? b : c)))]; }); touch(); },
    dropCollection(name) { cols = cols.filter((c) => c !== name); store.set(COLS, cols); shelf.forEach((e) => { e.cols = e.cols.filter((c) => c !== name); }); touch(); },
    /** Everything saved, downloaded or in a collection, as the text of a backup file. */
    backup: () => JSON.stringify({ app: 'bgm-studio', library: 1, made: new Date().toISOString(), collections: cols, tracks: rows(stays), effects: MG.effects ? MG.effects.backup() : null }),
    /** Adds a backup to this library; nothing here is lost. Returns how many tracks are new, or -1 if it isn't a backup. Its effects are for effects.js. */
    restore(text) {
      let b = null;
      try { b = JSON.parse(text); } catch (e) { /* not even JSON */ }
      if (!b || b.app !== 'bgm-studio' || !Array.isArray(b.tracks)) return -1;
      const names = (x) => (Array.isArray(x) ? x : []).filter((c) => typeof c === 'string' && c.trim()).map((c) => c.trim().slice(0, 40));
      let n = 0;
      for (const r of b.tracks) {
        const t = r && revive(r.t); if (!t) continue;
        const had = shelf.has(t.id), e = entry(t, true), num = (v) => (Number.isFinite(+v) ? +v : 0);
        if (!had) { n++; e.mix = cleanMix(r.mix); e.at = num(r.at); e.plays = num(r.plays); }
        e.saved = e.saved || num(r.saved); e.dl = e.dl || num(r.dl); e.cols = [...new Set(e.cols.concat(names(r.cols)))];
        if (e.cols.length && !e.saved) e.saved = Date.now();
      }
      cols = [...new Set(cols.concat(names(b.collections), ...[...shelf.values()].map((e) => e.cols)))]; store.set(COLS, cols); touch();
      return n;
    },
    toggleIn(t, name) { const e = entry(t, true), had = e.cols.includes(name); e.cols = had ? e.cols.filter((c) => c !== name) : e.cols.concat(name); if (!had && !e.saved) e.saved = Date.now(); touch(); return !had; },
  };

  // ------------------------------------------------------------------ files
  let folder = null;
  const folderName = () => (folder ? folder.name : '');
  function openDb(name, box) {
    return new Promise((res, rej) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => q.result.createObjectStore(box); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  }
  async function dbGet(name, box, key) { const db = await openDb(name, box); return new Promise((res, rej) => { const q = db.transaction(box).objectStore(box).get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }).finally(() => db.close()); }
  async function dbPut(name, box, key, value) { const db = await openDb(name, box); return new Promise((res, rej) => { const tx = db.transaction(box, 'readwrite'); if (value == null) tx.objectStore(box).delete(key); else tx.objectStore(box).put(value, key); tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); }).finally(() => db.close()); }
  const canPickFolder = 'showDirectoryPicker' in window;
  if (canPickFolder) dbGet('bgm-download-directory', 'handles', 'directory').then((h) => { if (h) { folder = h; emit('folder'); } }).catch(() => {});
  const allowed = async (h) => (await h.queryPermission({ mode: 'readwrite' })) === 'granted' || (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
  async function chooseFolder() {
    const h = await window.showDirectoryPicker({ id: 'bgm-downloads', mode: 'readwrite' });
    if (!(await allowed(h))) throw new Error('permission was not granted');
    await dbPut('bgm-download-directory', 'handles', 'directory', h);
    folder = h; emit('folder');
    return h.name;
  }
  /** Saves files to the chosen folder, or as normal downloads. Returns where they went. */
  async function saveFiles(files) {
    if (MG.host) return MG.host.save(files); // inside another program, like DaVinci Resolve
    if (folder) {
      try {
        if (!(await allowed(folder))) throw new Error('no permission');
        for (const f of files) { const w = await (await folder.getFileHandle(f.name, { create: true })).createWritable(); await w.write(f.blob); await w.close(); }
        return folder.name;
      } catch (e) { if (e.name === 'AbortError') throw e; }
    }
    for (const f of files) {
      const a = document.createElement('a'), url = URL.createObjectURL(f.blob);
      a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (files.length > 1) await new Promise((r) => setTimeout(r, 400));
    }
    return folder ? 'Downloads (your folder could not be used)' : 'Downloads';
  }
  const safeName = (s) => s.replace(/[\\/:*?"<>|]+/g, '').trim();
  const minutes = (s) => fmt(s).replace(':', 'm') + 's';
  const fileBase = (t) => `${t.name} - ${t.use.split(' /')[0]} ${t.bpm}bpm ${minutes(t.settings.duration)} #${t.settings.seed}`;
  /** Finished audio files of a track. kind: 'wav', 'studio', 'stems', 'cuts', or 'tracks': the instruments as they are mixed, for a video editor's timeline. say(0..1) reports progress. */
  async function filesOf(t, kind, mix, say = () => {}) {
    const level = gains(mix), fx = (mix.fx && mix.fx.length && MG.fxSong) || null;
    if (kind === 'cuts') {
      const out = [], lens = [15, 30, 60];
      for (const [i, len] of lens.entries()) {
        const c = fitted(t, len, undefined, true);
        const x = song(c.settings), m = moveCut(mix, song(t.settings), x), tp = MG.tape.make(sift(x, m));
        await tp.complete((p) => say((i + p) / lens.length));
        const sound = await tp.print(level, null, holes(m, x));
        out.push({ name: safeName(`${t.name} - ${minutes(len)} cut #${t.settings.seed}`) + '.wav', blob: MG.encodeWav(fx && m.fx.length ? await fx.lay(sound, m.fx, x, m.fxv) : sound) });
      }
      return out;
    }
    const tp = tape(t.settings, mix), gone = holes(mix, tp.song);
    await tp.complete((p) => say(p * 0.95));
    if (kind === 'tracks') {
      const out = [], louder = (b, g) => { if (g !== 1) for (const c of [0, 1]) { const d = b.getChannelData(c); for (let k = 0; k < d.length; k++) d[k] *= g; } return b; };
      for (const [i, lane] of tp.lanes.entries()) if (!lane.silent && level[i] > 0) { out.push({ part: LANES[PARTS[i]], name: safeName(`${fileBase(t)} - ${LANES[PARTS[i]]} 24-bit 48k`) + '.wav', blob: await MG.encodeStudioWav(louder(await tp.print(null, i, gone), level[i])) }); say(0.95 + 0.01 * i); }
      if (fx) out.push({ part: 'Effects', name: safeName(`${fileBase(t)} - Effects 24-bit 48k`) + '.wav', blob: await MG.encodeStudioWav(await fx.lay(null, mix.fx, tp.song, mix.fxv)) });
      return out;
    }
    if (kind === 'stems') {
      const out = [];
      for (const [i, lane] of tp.lanes.entries()) if (!lane.silent) { out.push({ name: safeName(`${fileBase(t)} - ${LANES[PARTS[i]]}`) + '.wav', blob: MG.encodeWav(await tp.print(null, i, gone)) }); say(0.95 + 0.01 * i); }
      if (fx) out.push({ name: safeName(`${fileBase(t)} - Effects`) + '.wav', blob: MG.encodeWav(await fx.lay(null, mix.fx, tp.song, mix.fxv)) });
      return out;
    }
    const off = PARTS.filter((p, i) => !audible(mix, p) && !tp.lanes[i].silent), edited = !!tp.song.whole || PARTS.some((p, i) => audible(mix, p) && !tp.lanes[i].silent && gone[i].length), plain = await tp.print(level, null, gone), sound = fx ? await fx.lay(plain, mix.fx, tp.song, mix.fxv) : plain;
    return [{ name: safeName(fileBase(t) + (off.length ? ' (no ' + off.join(', ') + ')' : '') + (edited ? ' (edited)' : '') + (fx ? ' (with effects)' : '') + (kind === 'studio' ? ' 24-bit 48k' : '')) + '.wav', blob: await (kind === 'studio' ? MG.encodeStudioWav(sound) : MG.encodeWav(sound)) }];
  }

  // ------------------------------------------------------------------ new tracks
  // Styles come from a shuffled deck, so two new tracks in a row never share one.
  const decks = {};
  function nextFlavor(style, avoid) {
    const n = MG.STYLES[style].flavors.length;
    if (n < 2) return 0;
    if (!decks[style] || !decks[style].length) { decks[style] = [...Array(n).keys()].sort(() => Math.random() - 0.5); if (decks[style][n - 1] === avoid) decks[style].unshift(decks[style].pop()); }
    let f = decks[style].pop();
    if (f === avoid) { const g = decks[style].pop(); decks[style].unshift(f); f = g == null ? (avoid + 1) % n : g; }
    return f;
  }
  function pickBpm(style, flavor, avoid) {
    const [lo, hi] = MG.flavored(style, flavor).bpm, r = () => lo + Math.floor(Math.random() * (hi - lo + 1));
    let b = r();
    for (let i = 0; i < 4 && avoid != null && Math.abs(b - avoid) < 4 && hi - lo > 8; i++) b = r();
    return b;
  }
  /** A speed of this style at which the sections of a given form fall on whole bars; one of the best few, so that takes differ. */
  function fitBpm(style, flavor, form, duration) {
    const [lo, hi] = MG.flavored(style, flavor).bpm, list = []; for (let b = Math.round(lo); b <= Math.round(hi); b++) list.push([b, MG.FORM.fit(form, duration, b)]);
    const best = Math.min(...list.map((x) => x[1])); return any(list.filter((x) => x[1] <= best + 0.35))[0];
  }
  const energyOf = (style, flavor) => MG.flavored(style, flavor || 0).energy || MG.STYLES[style].energy || 6;

  loadLibrary();
  MG.model = {
    PARTS, LANES, TOUCH, MIN, MAX, FRAME_RATES, SHAPE_IDS, LEAD_IDS, START_IDS, NOW, FORMS, gaps, clamp, int, any, randSeed, store, visit, lend, soon, flush, on, emit,
    fmt, fmtFrames, fmtLen, fmtTenths, parseTime, ago, whole, fitLength, fpsOf, lastHit, cleanChain,
    newMix, cleanMix, audible, sounds, volOf, LOUDEST, sift, gain, gains, plainMix, holes, moveCut,
    norm, codeOf, parseCode, song, draft, tape, tapeId, track, turned, turnsTo, scaled, kept, arranged, unordered, fitted, slim, revive, tagsOf, peakOf, catalogue, lib,
    dbGet, dbPut, canPickFolder, chooseFolder, folderName, saveFiles, filesOf, safeName,
    nextFlavor, pickBpm, fitBpm, energyOf,
  };
})();
