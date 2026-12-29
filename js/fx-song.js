/* Sound effects on a song. A song keeps a short list of them: which effect, which version, and the moment it lands on, which is
   the peak of a whoosh, the end of a riser, the first instant of a hit. Here they are tuned to the song, moved along when the song
   changes, mixed with it (the music steps back for a blink under a heavy hit), written into links, and suggested. */
(function () {
  'use strict';
  const MG = window.MG, FX = MG.fx, { KINDS, KNOBS } = FX, RATE = 100, MOST = 40, TOP = 150, B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), round = (x, per) => Math.round(x * per) / per, KEYS = Object.keys(KNOBS);
  // the order in links: new kinds go to the end, none may ever be taken out
  const ORDER = ('impact boom slam taiko metal blast quake punchline drop808 subhit subdrop growl pulses swell stab rumble swish whoosh heavy airy firewhoosh slice flyby whooshhit riser tension revcym drumbuild siren shepard subrise faster ' +
    'downer fallhit tapestop scratch powerdown lightsout suck braam darkbraam brass orch strings timpani gong crash glitch stutter static radio data holo signal zap pop bubble click switch ding notify sent success wrong beeps ' +
    'shutter typing typewriter cash coins clock alarm phone buzz doorbell knock doorslam heart glass whistle applause church shopbell train boing slideup slidedown bombfall rimshot sadbone tada drumroll squeak airhorn magic wobble rattle windup handsiren sleigh ' +
    'laser cannon collect jump levelup gameover blast8 powerup teleport shield scan warp robot scare drone scrape breathing whispers creak musicbox monster rain storm wind waves thunder campfire crickets birds stream drips ' +
    'quiet fan cabin city machine vinyl projector under ship ' +
    'wleft wright wbelow wabove wrandom wacross wout wsplit wjoin wpop wbounce wspin wshake wstretch wstamp wletters wtyped wwords wwave wfall wflip wscramble wglitch wcount wunder whigh wcircle wcross wwipe wtear wfade wglow wneon wdust ' +
    'zpunch zsnap zsteps zbass zwhip zout zcrash zglitch zlens zthrough zmap zslow zslowout zcreep zdream zvertigo zendless mriser mscream mbow mchain mgears mswell mcable mspring msheet mping mblade mpipe manvil mtank munfold mvault mhull mgrind griser gcloud gfreeze gburst gshards gstretch ggun gswarm gdust grewind gmelt gvoices gapart gfocus gcuts gliquid ' +
    'gshred short arpup gated choirup heartup glassup whippan tonal thereback pullback page dive triple suckboom distant reese pressure hover toggle swipe scroll open close unlock locked loading refresh ' +
    'cboom ciron cdust cbraam cstrings cfreeze cdrop cwhoosh czoom cout cword cember cbuild cback cchoir cclock cstorm cportal csignal cdrone cwater ' +
    'dchop dfest dkick dpulse dgear d808 drnb dafro dlog ddem dbreak dwar dorch dchoir dtimp dtrailer dgiant dback dslow dmarch dtribe dhands dstomp dclimb droll drain dgallop ddoor dstop dfake dsides dgrain dheart dendless ddrop ' +
    'bhouse kend kfull kwall kheavy klong kdeep kbig kbare kdry kshort ksoft kair ktwo kfour kquick kclap kecho').split(' ');
  // how loud each family sits next to music when its level is at 100% (dB)
  const BASE = { boom: -2.5, bass: -2.5, whoosh: -8, words: -9, zoom: -6.5, riser: -8, build: -8, drop: -2.5, steel: -7, grain: -8, combo: -5, fall: -6, hit: -5, glitch: -9, ui: -9, life: -7, fun: -7, game: -9, horror: -7, nature: 1, room: 3 };

  const facts = (k) => { const l = MG.fxLooks[k] || ['', 2, 0, 3]; return { sec: l[1], lead: l[2], long: !!(l[3] & 1), keyed: !!(l[3] & 2), parts: [...(l[4] || '')].map((c) => FX.PART_IDS[parseInt(c, 36)]) }; };
  /** The longest an effect can be on a song: one that repeats lasts as long as you like. */
  const range = (k) => { const x = KINDS[k]; return x.loop ? [1, 300] : [x.sec[0], x.sec[2]]; };
  /** Kinds that lead up to their key moment: their length is the way there. */
  const rises = (k) => KINDS[k].family === 'riser' || KINDS[k].family === 'build' || ['swell', 'suck', 'drumroll', 'bombfall', 'powerup', 'mriser', 'mscream', 'mbow', 'mchain', 'mgears', 'mswell', 'griser', 'grewind', 'pullback', 'cclock', 'zslow', 'zcreep', 'zvertigo'].includes(k);
  // ------------------------------------------------------------------ cropped on a timeline: a and z are the seconds left out at its start and at its end. The effect itself stays whole
  const LEAST = 0.05, FINE = 500, LAYERS = 20; // what always stays, in seconds; steps in a second
  /** How long an effect is and where in it its key moment lies, before it was made. */
  const guess = (c) => { const f = facts(c.k), lead = c.n && rises(c.k) ? c.n : f.lead; return { lead, sec: !c.n ? f.sec : rises(c.k) ? lead + Math.max(0, f.sec - f.lead) : c.n }; };
  /** What is heard of it: how long, where in that its key moment lies (it can lie outside), what is left out, and how long all of it is. x: the finished sound, whole or cropped. */
  function heard(c, x) {
    const w = (x && (x.whole || x)) || guess(c), all = w.sec, a = KINDS[c.k].loop ? 0 : clamp(c.a || 0, 0, Math.max(0, all - LEAST)), z = KINDS[c.k].loop ? 0 : clamp(c.z || 0, 0, Math.max(0, all - a - LEAST));
    return { a, z, all, lead: w.lead - a, sec: all - a - z };
  }
  const pieces = new WeakMap();
  /** The finished sound without what is left out, as a sound of its own. Its ends are softened for a blink, so that they don't click. */
  function cut(x, c) {
    const w = x && (x.whole || x); if (!w || w.loop || !(c.a || c.z)) return w || null;
    const { a, z } = heard(c, w), i = Math.round(a * FX.SR), j = Math.max(i + 2, w.n - Math.round(z * FX.SR)), key = i + '/' + j; let had = pieces.get(w); if (!had) pieces.set(w, (had = new Map())); if (had.has(key)) return had.get(key);
    const n = j - i, L = w.L.slice(i, j), R = w.R.slice(i, j), up = i ? Math.min(n / 2, 0.003 * FX.SR) | 0 : 0, down = z ? Math.min(n / 2, 0.01 * FX.SR) | 0 : 0;
    for (const d of [L, R]) { for (let q = 0; q < up; q++) d[q] *= q / up; for (let q = 0; q < down; q++) d[n - 1 - q] *= q / down; }
    const y = Object.assign(MG.desk.wrap(Object.assign({}, w, { L, R, n, sec: n / FX.SR, lead: w.lead - i / FX.SR, power: w.power && w.power.slice(Math.floor((i / FX.SR) * RATE), Math.ceil((j / FX.SR) * RATE)) })), { whole: w, a: i / FX.SR, z: (w.n - j) / FX.SR });
    had.set(key, y); if (had.size > 4) had.delete(had.keys().next().value); return y;
  }
  /** One end of it pulled to a second of the timeline: what changes. One that repeats starts or stops there; of any other, more or less is left out. */
  function pull(c, x, end, t) {
    const h = heard(c, x);
    if (KINDS[c.k].loop) { const [lo, hi] = range(c.k), to = c.t + (c.n || h.all), n = round(clamp(end === 'l' ? to - t : t - c.t, lo, hi), 10); return end === 'l' ? { t: round(to - n, 100), n } : { n }; }
    const from = c.t - h.lead - h.a, v = end === 'l' ? clamp(t - from, 0, h.all - h.z - LEAST) : clamp(from + h.all - t, 0, h.all - h.a - LEAST); return { [end === 'l' ? 'a' : 'z']: round(v, FINE) };
  }
  /** A drum build keeps time with the song, so its length is kept to 3 thousandths of a second: tenths, and what is left over. */
  const finer = (n) => { const a = round(n, 10); return round(a + clamp(Math.round((n - a) / 0.003), -16, 16) * 0.003, 1000); };
  function clean(list) {
    const out = [];
    for (const c of Array.isArray(list) ? list : []) {
      if (!c || !(KINDS[c.k] || (MG.own && MG.own.stranger(c.k))) || !Number.isFinite(+c.t) || out.length >= MOST) continue; // (MG.own: sounds from a folder of the user's, which only the extension for DaVinci Resolve has)
      const [lo, hi] = range(c.k), p = FX.tidy(c.p, KINDS[c.k].loop); for (const k of KEYS) { const v = c.p && c.p[k] != null ? Math.round(+c.p[k]) : KNOBS[k]; if (Number.isFinite(v) && v !== KNOBS[k]) p[k] = k === 'pitch' ? clamp(v, -12, 12) : clamp(v, 0, 10); }
      const less = {}; if (!KINDS[c.k].loop) for (const e of ['a', 'z']) if (c[e] > 0.001) less[e] = round(clamp(+c[e], 0, 90), FINE);
      if (c.l != null && Number.isFinite(+c.l)) less.l = clamp(Math.round(+c.l), 0, LAYERS - 1);
      out.push(Object.assign({ k: c.k, s: KINDS[c.k].own ? 1 : clamp(Math.round(+c.s) || 1, 1, 46655), t: round(clamp(+c.t, 0, 300), 100), n: c.n > 0 && facts(c.k).long ? (KINDS[c.k].family === 'build' ? finer : (n) => round(n, 10))(clamp(+c.n, lo, hi)) : null, g: c.g == null || !Number.isFinite(+c.g) ? 100 : Math.round(clamp(+c.g, 0, TOP) / 5) * 5, p }, less));
    }
    return out.sort((a, b) => a.t - b.t);
  }

  // ------------------------------------------------------------------ in links: 17 characters each, then what is shaped about some of them
  const two = (v) => B36[Math.floor(v / 36)] + B36[v % 36], three = (v) => B36[Math.floor(v / 1296)] + two(v % 1296), num = (t) => parseInt(t, 36);
  const packLen = (n) => (n == null ? 0 : n <= 90 ? Math.round(n * 10) : Math.min(1295, 900 + Math.round((n - 90) / 0.6))), openLen = (v) => (!v ? null : v <= 900 ? v / 10 : 90 + (v - 900) * 0.6);
  const FORMS = Object.keys(FX.FORM); // each by its letter: its place in that list, then its value. y and x: a part, and how loud it is. z: the volume line
  const four = (v) => two(Math.floor(v / 1296)) + two(v % 1296), cutText = (c) => [['v', c.a], ['w', c.z]].map(([l, v]) => (v ? [...four(Math.round(v * FINE))].map((d) => l + d).join('') : '')).join(''); // v and w: what is cropped off its start and its end, in four digits
  const fineText = (n) => { const d = n ? Math.round((n - round(n, 10)) / 0.003) : 0; return d ? 'u' + B36[d + 17] : ''; }; // u: how much longer or shorter than those tenths a drum build is
  const layerText = (l) => (l == null ? '' : 't' + B36[l]); // t: the layer it was put on
  const formText = (p, more = '') => FORMS.map((k, i) => (p[k] == null ? '' : B36[10 + i] + B36[p[k] - FX.FORM[k][1]])).join('') + (p.mix || '').replace(/(.)(.)/g, 'y$1x$2') + more + (p.line ? 'z' + p.line : '');
  const openForm = (t) => { const p = {}, m = /^((?:[a-y][0-9a-z])*)(?:z([0-9a-z]+))?$/.exec(t); if (!m) return p; let mix = '', part = ''; const off = { v: '', w: '' }; for (const x of m[1].match(/../g) || []) { if (x[0] in off) { off[x[0]] += x[1]; continue; } if (x[0] === 't') { p.layer = num(x[1]); continue; } if (x[0] === 'u') { p.fine = (num(x[1]) - 17) * 0.003; continue; } if (x[0] === 'y') { part = x[1]; continue; } if (x[0] === 'x') { mix += part + x[1]; continue; } const k = FORMS[num(x[0]) - 10]; if (k) p[k] = num(x[1]) + FX.FORM[k][1]; } if (mix) p.mix = mix; if (m[2]) p.line = m[2]; if (off.v) p.a = num(off.v) / FINE; if (off.w) p.z = num(off.w) / FINE; return p; };
  const code = (all, vol = 100) => { const list = all.filter((c) => !KINDS[c.k].own); return list.map((c) => two(ORDER.indexOf(c.k)) + three(c.s) + three(Math.round(c.t * 100)) + B36[c.g / 5] + two(packLen(c.n)) + KEYS.map((k) => B36[(c.p[k] == null ? KNOBS[k] : c.p[k]) + (k === 'pitch' ? 12 : 0)]).join('')).join('') + list.map((c, i) => { const t = formText(c.p, cutText(c) + fineText(c.n) + layerText(c.l)); return t && '_' + two(i) + t; }).join('') + (list.length && vol !== 100 ? '_zz' + two(vol / 5) : ''); }; // zz: how loud all of them are together. Sounds of the user's own can't travel in a link
  /** How loud all of them are together, from the same text. */
  const volIn = (text) => { const m = /_zz(0[0-9a-u])(?:_|$)/.exec(text || ''); return m ? num(m[1]) * 5 : 100; };
  function parse(text) {
    const [all, ...forms] = String(text || '').split('_'), form = {}; for (const f of forms) form[num(f.slice(0, 2))] = openForm(f.slice(2));
    return clean((all.match(/.{17}/g) || []).map((x, j) => ({ l: (form[j] || {}).layer, a: (form[j] || {}).a, z: (form[j] || {}).z, k: ORDER[num(x.slice(0, 2))], s: num(x.slice(2, 5)), t: num(x.slice(5, 8)) / 100, g: num(x[8]) * 5, n: openLen(num(x.slice(9, 11))) + ((form[j] || {}).fine || 0) || null, p: Object.assign(Object.fromEntries(KEYS.map((k, i) => [k, num(x[11 + i]) - (k === 'pitch' ? 12 : 0)])), form[j]) })));
  }

  // ------------------------------------------------------------------ layers: they are only for whoever arranges the effects, and change nothing about the sound
  const laid = (list) => list.some((c) => c.l != null);
  /** The layer of every one of these (as from clips), 0 is the top. Those with a layer of their own (c.l) keep it, the others go to the first one with room.
      hand: the one being moved, from: the layer it comes from. What lies in its way changes places with it, or else goes to the nearest layer with room. */
  function layers(runs, hand = -1, from = -1) {
    // a riser or a build ends at its key moment: what it lands on may stand right there, over its last echo
    const span = runs.map((o) => [o.at, o.at + Math.max(LEAST, !o.loop && rises(o.c.k) ? Math.min(o.sec, o.c.t - o.at) : o.sec)]), on = runs.map(() => -1);
    const free = (i, l) => l >= 0 && l < LAYERS && runs.every((_, j) => j === i || on[j] !== l || Math.min(span[i][1], span[j][1]) - Math.max(span[i][0], span[j][0]) <= 0.06);
    const own = runs.map((o, i) => i).filter((i) => runs[i].c.l != null).sort((a, b) => (b === hand) - (a === hand));
    for (const i of own) if (i === hand || free(i, runs[i].c.l)) on[i] = runs[i].c.l;
    for (const i of own) if (on[i] < 0) { const l = runs[i].c.l, near = [from]; for (let d = 1; d < LAYERS; d++) near.push(l + d, l - d); const to = near.find((x) => free(i, x)); on[i] = to == null ? l : to; }
    runs.forEach((o, i) => { if (on[i] < 0) { let l = 0; while (l < LAYERS - 1 && !free(i, l)) l++; on[i] = l; } });
    return on;
  }

  // ------------------------------------------------------------------ on the song
  /** The keynote of a song at a moment (0 = C): a lifted last chorus is higher. */
  const rootAt = (song, t) => (song.keyPc + (song.lift && t >= song.lift.t - 0.1 ? song.lift.shift : 0)) % 12;
  /** What has to be made for one effect of a song. */
  function specOf(c, song) {
    const s = { k: c.k, s: c.s, n: KINDS[c.k].loop ? null : c.n, p: c.p };
    if (facts(c.k).keyed && song.keyPc != null) { s.root = rootAt(song, c.t); s.minor = !!song.minor; }
    return s;
  }
  /** The effects of a song with everything the player needs. x: the finished sound, or null as long as it hasn't been made. vol: how loud all of them are together, in percent. */
  function clips(list, song, vol = 100) {
    const twins = {};
    return list.map((c) => {
      const kind = KINDS[c.k], spec = specOf(c, song), loop = !!kind.loop, f = facts(c.k), o = { c, spec, loop, gain: Math.pow(10, BASE[kind.family] / 20) * Math.pow(c.g / 100, 2) * Math.pow(vol / 100, 2), x: null };
      const same = JSON.stringify([spec, c.t, c.a, c.z]), twin = (twins[same] = (twins[same] || 0) + 1); // the very same one twice is heard twice
      o.set = (x) => {
        o.x = x ? cut(x, c) : null; const h = o.x || heard(c, null);
        o.at = Math.round((loop ? c.t : c.t - h.lead) * FX.SR) / FX.SR; o.sec = loop ? Math.max(1, c.n || (x ? x.sec : f.sec)) : h.sec;
        o.id = [MG.desk ? MG.desk.keyOf(spec) : JSON.stringify(spec), o.at.toFixed(3), o.sec.toFixed(2)].concat(twin > 1 ? twin : []).join('@');
      };
      o.set(MG.desk ? MG.desk.peek(spec) : null);
      return o;
    });
  }
  /** Fades: beds come and go softly, a sound that is cut off by the end of the song or that starts before it doesn't click. */
  const ease = (o, total) => ({ in: o.loop ? Math.min(0.5, o.sec / 4) : o.at < 0 ? 0.03 : 0, out: o.loop ? Math.min(1, o.sec / 3) : o.at + o.sec > total ? 0.35 : 0, end: Math.min(total, o.at + o.sec) });
  /** How far the music steps back, a hundred values a second, or null if nothing needs room. Never more than 6 dB. */
  function duck(list, total) {
    const n = Math.ceil(total * RATE) + 2, e = new Float32Array(n); let any = false;
    for (const o of list) if (o.x && !o.loop && o.gain) { const g = (o.gain * o.gain) / 0.03, at = Math.round(o.at * RATE); for (let i = Math.max(0, -at); i < o.x.power.length && at + i < n; i++) e[at + i] += o.x.power[i] * g; }
    const out = new Float32Array(n), off = Math.exp(-1 / (0.12 * RATE)); let y = 1;
    for (let i = 0; i < n; i++) { const p = Math.max(e[i], e[i + 1] || 0, e[i + 2] || 0), v = p < 0.12 ? 1 : Math.max(0.5, 1 / Math.sqrt(1 + p - 0.12)); y = v < y ? v : 1 - (1 - y) * off > v ? v : 1 - (1 - y) * off; out[i] = y; if (y < 0.97) any = true; }
    return any ? out : null;
  }
  /** Makes whatever is still missing. */
  const ready = (list, soon) => Promise.all(list.map((o) => (o.x ? o : MG.desk.get(o.spec, { soon }).then((x) => { o.set(x); return o; }))));
  /** Lays the effects over finished audio ({length, getChannelData}), or, without any, puts them on a track of their own. */
  async function lay(sound, list, song, vol) {
    const all = clips(list, song, vol); await ready(all);
    const SR = FX.SR, total = song.duration, n = sound ? sound.length : Math.round(total * SR), L = sound ? sound.getChannelData(0) : new Float32Array(n), R = sound ? sound.getChannelData(1) : new Float32Array(n), room = sound && duck(all, total);
    if (room) for (let i = 0; i < n; i++) { const p = (i / SR) * RATE, k = p | 0, g = room[k] + ((room[k + 1] || 1) - room[k]) * (p - k); L[i] *= g; R[i] *= g; }
    for (const o of all) {
      const e = ease(o, total), a = Math.round(o.at * SR), m = o.loop ? Math.round(o.sec * SR) : o.x.n, x = [o.x.L, o.x.R], fin = e.in * SR, fout = e.out * SR, end = Math.min(n, Math.round(e.end * SR)), start = Math.max(0, a);
      for (let i = start; i < Math.min(end, a + m); i++) { let g = o.gain; if (fin && i - start < fin) g *= (i - start) / fin; if (fout && end - i < fout) g *= (end - i) / fout; const j = (i - a) % o.x.n; L[i] += x[0][j] * g; R[i] += x[1][j] * g; }
    }
    const y = await MG.audio.finish(L, R, song, new Float32Array(Math.ceil(n / MG.audio.kernel.HOP) + 2).fill(1), {}); // only catches peaks: the levels stay
    return { length: n, sampleRate: SR, numberOfChannels: 2, duration: n / SR, getChannelData: (c) => (c ? y.R : y.L) };
  }

  // ------------------------------------------------------------------ when the song changes
  const names = (x) => { const n = {}; return x.sections.map((s) => { const k = MG.FORM.NAMES[s.tag] || s.type; n[k] = (n[k] || 0) + 1; return k + n[k]; }); };
  const spans = (x) => x.sections.map((s, i, all) => [i ? s.time : 0, all[i + 1] ? all[i + 1].time : x.duration]);
  /** The effects of a song, in another version of it: what landed on its second chorus still does. still: they stay at the same second, because they belong to a video. */
  function move(list, from, to, still, map) {
    if (!list.length || from === to) return list;
    if (still) return clean(list.filter((c) => c.t < to.duration - 0.05));
    const a = names(from), b = names(to), A = spans(from), B = spans(to), pace = to.beatSec / from.beatSec;
    return clean(list.map((c) => {
      let i = 0; while (A[i + 1] && A[i + 1][0] <= c.t + 0.06) i++;
      const j = map ? map.indexOf(i) : b.indexOf(a[i]), d = c.t - A[i][0], long = A[i][1] - A[i][0];
      if (map && j < 0) return null; // the section it was on is gone
      let t = (c.t / from.duration) * to.duration;
      if (j >= 0) t = d <= long / 2 ? Math.min(B[j][1], B[j][0] + d * pace) : Math.max(B[j][0], B[j][1] - (long - d) * pace);
      return Object.assign({}, c, { t: Math.min(t, to.duration), n: c.n ? c.n * pace : null }, c.n && c.a ? { a: c.a * pace } : {}, c.n && c.z ? { z: c.z * pace } : {});
    }).filter(Boolean));
  }

  // ------------------------------------------------------------------ suggestions
  // what suits which music. rise: before a big part; hit: on its first beat; deep: under that hit; pass: from part to part; fall: where it gets quieter
  const TASTE = {
    big: { rise: 'riser riser tension drumbuild revcym subrise mriser choirup', hit: 'impact boom taiko slam blast triple suckboom', deep: 'subdrop subhit', pass: 'heavy whoosh whooshhit', fall: 'downer fallhit subdrop', stop: 'lightsout slam', back: 'boom impact', end: 'boom braam' },
    dark: { rise: 'tension shepard subrise suck mbow mscream griser', hit: 'boom darkbraam quake suckboom mtank', deep: 'subhit swell', pass: 'airy suck', fall: 'downer lightsout', stop: 'lightsout', back: 'darkbraam boom', end: 'lightsout boom' },
    light: { rise: 'revcym revcym faster riser glassup arpup', hit: 'crash punchline', deep: 'subhit', pass: 'swish airy whoosh', fall: 'suck downer', stop: 'suck', back: 'crash impact', end: 'crash' },
    beat: { rise: 'revcym riser drumbuild siren gated', hit: 'drop808 punchline crash', deep: 'drop808 subhit', pass: 'whoosh slice', fall: 'scratch subdrop tapestop', stop: 'tapestop', back: 'drop808 impact', end: 'tapestop drop808' },
    tech: { rise: 'riser powerup siren gated griser mriser', hit: 'impact slam zap', deep: 'subhit subdrop', pass: 'slice glitch whoosh gburst', fall: 'powerdown glitch', stop: 'glitch powerdown grewind', back: 'impact warp', end: 'powerdown impact' },
    calm: { rise: 'revcym', hit: 'subhit', deep: '', pass: 'airy', fall: '', stop: 'suck', back: 'subhit', end: '', bed: 'vinyl rain waves campfire' },
    soft: { rise: 'revcym', hit: 'crash', deep: '', pass: 'airy', fall: '', stop: 'suck', back: 'crash', end: 'crash' },
    fun: { rise: 'slideup drumroll revcym', hit: 'tada punchline crash', deep: '', pass: 'swish boing pop', fall: 'slidedown', stop: 'squeak', back: 'boing punchline', end: 'rimshot tada' },
  };
  const GROUP = { cinematic: 'big', epic: 'big', launch: 'big', podcast: 'big', action: 'big', fitness: 'big', docu: 'dark', suspense: 'dark', hiphop: 'beat', afro: 'beat', fashion: 'beat', tech: 'tech', gaming: 'tech', chill: 'calm', wedding: 'soft', kids: 'fun' };
  /** The parts of a song: from, until, how strong it is, whether the music stops, whether it is a big one, and whether it is the biggest. */
  const parts = (song) => spans(song).map(([a, b], i) => { const s = song.sections[i], p = (song.power || []).filter((x) => x.t >= a - 0.06 && x.t < b - 0.06), top = p.length ? p.reduce((q, x) => q + (x.now != null ? x.now : x.own), 0) / p.length : 5; return { a, b, top, tag: s.tag || s.type, z: s.tag === 'Z', big: s.type === 'B' || /[CX]/.test(s.tag || ''), peak: !!s.isPeak && s.type === 'B' }; });
  /** Effects for a song, chosen by how it is built. all: also from part to part, not only at the big moments. seed: another number gives another set. */
  function suggest(song, { all = false, seed = 1, mine = null } = {}) {
    const r = new MG.RNG(seed, 'fx for ' + song.settings.style + song.settings.seed), taste = TASTE[GROUP[song.settings.style] || 'light'], out = [], used = {};
    const pick = (what) => { const l = (taste[what] || '').split(' ').filter(Boolean); if (!l.length) return null; if (!used[what]) used[what] = r.pick(l); return r.chance(0.72) ? used[what] : r.pick(l); }; // mostly the same one, so that they belong together
    const seeds = {}, add = (what, t, more) => { const k = typeof what === 'string' && KINDS[what] ? what : pick(what); if (!k || t < 0 || t > song.duration - 0.2) return null; seeds[k] = seeds[k] || r.int(1, 46655); const c = Object.assign({ k, s: seeds[k], t }, more, { as: what }); if (c.n) c.n = round(c.n, 10); out.push(c); return c; };
    const secs = parts(song);
    let free = 0, last = -99; // until when the last effect sounds, and when the last big one came
    secs.forEach((s, i) => {
      const was = secs[i - 1], jump = was ? s.top - was.top : 0;
      if (s.z) { // the music stops: something ends it, silence, then the return
        add('stop', s.a, { g: 90 }); if (s.b - s.a > 1.8 && r.chance(0.5) && /big|dark/.test(GROUP[song.settings.style] || '')) add('heart', s.a + 0.3, { n: s.b - s.a - 0.4, g: 85 });
        free = s.b; return;
      }
      if (!was) { if (song.start === 'hit' || (song.start === 'cold' && s.top > 6)) add('hit', 0, { g: 90 }); return; }
      const strong = was.z || s.peak || (((s.big && !was.big) || jump >= 1.6) && s.a - last > (all ? 6 : 10)); // too many big moments, and none of them is
      if (strong) {
        last = s.a;
        if (!was.z) { const room = Math.min(s.a - free, was.b - was.a), bars = [4, 2, 1].find((n) => n * song.barSec <= Math.min(room, 8.5)) || 0; if (bars) add('rise', s.a, { n: bars * song.barSec, g: s.peak ? 100 : 85 }); }
        const h = add(was.z ? 'back' : 'hit', s.a, { g: s.peak || was.z ? 100 : 85 }); if (h && (s.peak || all) && KINDS[h.k].family !== 'bass' && !/boom|darkbraam|quake/.test(h.k)) add('deep', s.a, { g: 80 });
        free = s.a + 1.5;
      } else if (jump <= -1.6) { if (all || r.chance(0.5)) add('fall', s.a, { g: 80 }); free = s.a + 1; } else if (all && s.a - free > 3) { add('pass', s.a, { g: 85 }); free = s.a + 0.6; }
    });
    if (song.ending === 'stinger') { const l = song.events.filter((e) => e.part === 'drums' && e.v > 0.4 && !e.land); if (l.length) add('end', l[l.length - 1].t, { g: 95 }); }
    if (taste.bed && all) add('bed', 0, { n: song.duration, g: 70 });
    return clean(mine ? swapped(out, mine, GROUP[song.settings.style] || 'light') : out);
  }

  // ------------------------------------------------------------------ the user's own sounds in a suggestion
  // mine: {only: nothing of ours, r: luck of its own, so that a set without them never changes, of(sort, {room, soft}): one of them that suits, {k, lead}, or null}
  const ROLE = { rise: 'riser', hit: 'boom', back: 'boom', end: 'boom', pass: 'whoosh', fall: 'fall', stop: 'fall' };
  /** One that leads somewhere, in the time there is: the start of a longer one is left out. */
  const led = (x, room) => (x.lead > room + 0.02 ? { a: x.lead - room } : {});
  /** A set with sounds of theirs in the place of ours: all of them, or those between the parts and every other one at the big moments. */
  function swapped(list, mine, group, stay = false) { // stay: what they have nothing for isn't left out
    const soft = /calm|soft|fun/.test(group), turn = {}, out = [], gone = []; let first = mine.r.int(0, 1);
    for (const c of list) {
      const sort = ROLE[c.as], n = (turn[sort] = (turn[sort] == null ? first++ : turn[sort]) + 1), want = sort && (mine.only || sort === 'whoosh' || (group !== 'fun' && n % 2 === 0)), x = want && mine.of(sort, { room: c.n || 0, soft });
      if (x) { out.push(Object.assign({ k: x.k, s: 1, t: c.t, g: c.g }, c.l == null ? {} : { l: c.l }, sort === 'riser' && c.n ? led(x, c.n) : {})); if (sort === 'boom') gone.push(c.t); } else if (!mine.only || stay) out.push(c);
    }
    return out.filter((c) => c.as !== 'deep' || !gone.includes(c.t)); // two deep tones at once turn to mud
  }

  // ------------------------------------------------------------------ suggestions, with drum builds only
  // Which builds suit which music. top: into the biggest moments; mid: into the others; small: a bar or two, from part to part. Then the boom each one ends with: drop for the big ones, soft for the rest.
  const DRUMMERS = {
    epic: { top: 'dorch dwar dchoir dgiant dtimp', mid: 'dwar dmarch dtribe dorch dclimb', small: 'droll dclimb drumbuild dkick', drop: 'kbig kwall kfull punchline subdrop', soft: 'subhit kend kshort' },
    dark: { top: 'dgiant dback dchoir dwar', mid: 'dback ddoor dgrain dgiant', small: 'droll dsides dkick', drop: 'kdeep kbig klong subdrop drop808', soft: 'ksoft subhit' },
    tender: { top: 'dchoir dorch dtimp', mid: 'dtimp dchoir droll dclimb', small: 'droll dclimb', drop: 'kend subdrop kair', soft: 'ksoft subhit', calm: true },
    smooth: { top: 'drnb ddoor', mid: 'drnb ddoor dkick', small: 'dkick dclimb', drop: 'kend drop808 subdrop kair', soft: 'subhit ksoft', calm: true },
    afro: { top: 'dafro dtribe dlog', mid: 'dlog ddem dafro', small: 'dsides dkick dclimb', drop: 'drop808 kfull kheavy subdrop', soft: 'subhit kshort' },
    beat: { top: 'd808 dbreak drnb', mid: 'd808 dchop dbreak', small: 'dkick dchop drumbuild', drop: 'drop808 kfull kheavy subdrop', soft: 'subhit kshort kbare' },
    club: { top: 'dfest dpulse dgear dchop', mid: 'dkick dchop dpulse dbreak', small: 'dkick drumbuild dstop', drop: 'kfull kwall punchline drop808 kend', soft: 'kbare subhit kshort' },
    rock: { top: 'dmarch dstomp dwar dgear', mid: 'dmarch dclimb dstomp drumbuild', small: 'drumbuild dclimb dsides', drop: 'kwall kfull punchline kheavy', soft: 'kshort kbare subhit' },
    pop: { top: 'dstomp dgear dfest drumbuild', mid: 'dclimb drumbuild dstomp dmarch', small: 'drumbuild dclimb dsides', drop: 'punchline kfull kend subdrop', soft: 'subhit kbare kshort' },
    fun: { top: 'dstomp dclimb dmarch', mid: 'dclimb dsides drumbuild', small: 'dclimb dsides dstop', drop: 'punchline kend', soft: 'kbare kshort subhit' },
  };
  const ODD = { top: 'dtimp dgiant dgallop drain', mid: 'dgallop dtimp droll', small: 'droll' }, SLOW = { top: 'dtimp droll', mid: 'droll dtimp', small: 'droll' }; // for music in threes and sixes: builds that don't count to four. SLOW: when it is calm as well
  const MANNER = [['smooth', /lo-fi|r&b|chill|bossa|jazzy|lounge|\bbed\b|golden hour|deep house|paris|light corporate|ambient pad|reggae sun/i], ['beat', /trap|drill|phonk|modern beat|boom bap|jazz rap|west coast|money/i], ['afro', /afro|amapiano|highlife|dancehall|soukous|tropical$|caribbean|reggaeton|merengue|latin|hang drum|desert/i],
    ['club', /house|edm|electro|techno|hardstyle|festival|future|drum & bass|breakbeat|disco|garage|jersey|rave|synth|cyber|8-bit|arcade|speedrun|tech|runway|after dark|product/i], ['rock', /rock|punk|metal|surf|drumline|stadium/i], ['epic', /battle|chase|race against/i], ['dark', /dark|suspense|mystery|noir|horror|heist|investig|case file|red flags|shocking/i],
    ['tender', /piano|sad |chamber|tragedy|minimalist|romantic|ceremony|first dance|love song|strings|confession|marimba/i], ['fun', /quirky/i]];
  const manner = (song) => { const s = song.settings.style, hit = MANNER.find(([, x]) => x.test(song.flavorName || '')); return s === 'kids' ? 'fun' : hit ? hit[0] : { action: 'epic', epic: 'epic', cinematic: 'epic', launch: 'epic', podcast: 'epic', suspense: 'dark', docu: 'epic', wedding: 'tender', talking: 'smooth', hiphop: 'beat', afro: 'afro' }[s] || 'pop'; };
  const EVEN = { dgiant: 4.5, dafro: 3, dmarch: 2.5, dgrain: 2, dchop: 1.5, dpulse: 1.5, dstomp: 1.5, dsides: 1.5, dbreak: 1, dstop: 1, drain: 1, d808: -2, dlog: -1 }; // builds that are softer or louder than the others, in dB: here they all stand equally far from the music
  const level = (dB) => Math.min(120, 100 * Math.pow(10, dB / 40)); // (louder than that only by hand)
  /** Every sound this can put on a song. */
  const DRUMMED = new Set(Object.values(DRUMMERS).concat(ODD, { away: 'subdrop ksoft' }).flatMap((x) => Object.values(x).filter((v) => typeof v === 'string').join(' ').split(' ')));
  /** Is this a set that was made here? */
  const drummed = (list) => list.length > 0 && list.some((c) => KINDS[c.k].family === 'build') && list.every((c) => DRUMMED.has(c.k) || KINDS[c.k].own);
  /** Drum builds for a song: one leads into every change and ends with a boom. The biggest moments get their room first, the small ones what is left. Where the music gets quieter there is nothing to build up to: only something deep and soft.
      A build lasts 4, 8 or 16 beats of the song, so its drums keep time with it. */
  function drums(song, { seed = 1, mine = null } = {}) {
    const r = new MG.RNG(seed, 'drum builds for ' + song.settings.style + song.settings.seed), way = DRUMMERS[manner(song)], odd = song.meter % 4 !== 0, set = Object.assign({}, way, odd ? (way.calm ? SLOW : ODD) : {}), out = [], bar = song.barSec;
    const mixed = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j], l[i]]; } return l; }, deck = {}; for (const w of ['top', 'mid', 'small', 'drop', 'soft']) deck[w] = mixed(set[w].split(' ')); deck.top = deck.top.slice(0, 3); deck.mid = deck.mid.slice(0, 3); deck.small = deck.small.slice(0, 3); // few kinds, so that they belong together
    const seeds = {}, add = (k, t, more) => { seeds[k] = seeds[k] || r.int(1, 46655); out.push(Object.assign({ k, s: seeds[k], t }, more)); };
    const lines = (song.power || []).map((x) => x.t), whole = song.meter === 3 ? 8 / 3 : 2; // eight beats, in bars
    /** The second that lies so many bars before a bar line: songs can breathe, so the lines themselves say it. */
    const before = (t, bars) => { const i = lines.findIndex((x) => Math.abs(x - t) < 0.08); if (i - bars < 0.5) return t - bars * bar; const a = Math.floor(i - bars), f = i - bars - a; return lines[a] + (lines[a + 1] - lines[a]) * f; };
    const secs = parts(song), all = [];
    secs.forEach((s, i) => { // what kind of moment every change is: 3 the biggest, 2 a big one, 1 from part to part, 0 it gets quieter
      const was = secs[i - 1]; if (!was || s.z) return; const from = was.z ? secs[i - 2] : was, jump = from ? s.top - from.top : 0;
      if (!from) return; if (from.tag === s.tag && !s.peak && !was.z && Math.abs(jump) < 0.6) return; // the same part once more is no change
      const size = was.z || s.peak ? 3 : jump >= 1.6 || (s.big && !from.big && jump > -0.5) ? 2 : jump > -1.2 ? 1 : 0;
      all.push({ t: s.a, into: s.top, end: was.z ? was.a : s.a, from, prior: secs[was.z ? i - 3 : i - 2], size, jump, peak: s.peak, i });
    });
    const taken = [], free = (a, b) => taken.every(([x, y]) => b <= x + 0.02 || a >= y - 0.02);
    let last = null; const used = {}, quick = bar < 1.8 ? 2 : 1; // bars of a fast song are short, so a build takes twice as many
    for (const size of [3, 2, 1]) for (const c of all) if (c.size === size) {
      const far = size === 3 && c.prior && !c.prior.z && !c.prior.big && c.prior.top <= c.from.top + 1 ? c.prior.a : c.from.a; // a long way up may begin one part earlier
      const loud = c.from.top > 7.5 && c.from.big, sizes = (size === 3 ? [4, 2, 1] : size === 2 ? (loud ? [2, 1] : r.chance(0.35) ? [4, 2, 1] : [2, 1]) : way.calm ? [2] : [1, 2]).map((n) => (n * quick * whole) / 2).concat(quick > 1 && !(size === 1 && way.calm) ? whole / 2 : []);
      const deckOf = size === 3 ? ['top', 'mid', 'small'] : size === 2 ? ['mid', 'top', 'small'] : ['small', 'mid']; let found = null;
      for (const bars of sizes) {
        const a = before(c.end, bars), n = c.end - a; if (a < far - 0.06 || a < 0 || n > 13 || !free(a + (size === 1 ? 0 : 0.01), c.end) || (size === 1 && !free(a - bar, a))) continue;
        let best = 99; deckOf.forEach((w, j) => { for (const k of deck[w]) if (KINDS[k].sec[0] <= n + 0.001 && n <= KINDS[k].sec[2]) { const v = (used[k] || 0) + 1.5 * j + (k === last ? 3 : 0); if (v < best) { best = v; found = { k, n, a }; } } }); // the one heard least so far, from the group that suits the moment
        if (found) break;
      }
      if (found) { last = found.k; used[last] = (used[last] || 0) + 1; add(found.k, c.end, { n: found.n, g: level((size === 3 ? 2 : size === 2 ? 0 : -4) - (way.calm ? 2.5 : 0) - (c.from.top < 4 ? 2 : 0) + (EVEN[found.k] || 0)) }); taken.push([found.a, c.end]); }
      c.built = !!found; if (size > 1 || found) taken.push([c.t, c.t + 0.5]);
    }
    let main = 0, n = 0; const rare = Math.max(1, deck.drop.length - 1), away = way.calm || deck.drop.slice(0, 3).includes('subdrop') ? 'ksoft' : 'subdrop';
    for (const c of all) { // the booms. None in the middle of a longer way up
      if (taken.some(([a, b]) => b - a > 1 && c.t > a + 0.3 && c.t < b - 0.3)) continue;
      const less = (way.calm ? 10 : 0) + (c.into < 4.5 ? 15 : c.into < 7 ? 5 : 0); // softer music, softer boom
      if (c.size === 3) add(deck.drop[0], c.t, { g: 100 - (way.calm ? 10 : 0) }); else if (c.size === 2) add(deck.drop[1 + (main++ % Math.min(2, rare))] || deck.drop[0], c.t, { g: 90 - less });
      else if (c.size === 1) { if (c.built) add(deck.soft[n++ % Math.min(2, deck.soft.length)], c.t, { g: 80 - less }); } else add(away, c.t, { g: 75 - less });
    }
    if (song.ending === 'stinger') { const l = song.events.filter((e) => e.part === 'drums' && e.v > 0.4 && !e.land), t = l.length ? l[l.length - 1].t : 0; if (t && out.every((x) => Math.abs(x.t - t) > bar)) add(deck.drop[0], t, { g: 85 }); }
    if (out.length > MOST) { const small = all.filter((c) => c.size < 2); for (let i = 0; i < small.length && out.length > MOST; i += 2) for (let j = out.length - 1; j >= 0; j--) if (out[j].t === small[i].t) out.splice(j, 1); } // a long song: every second small one goes
    if (mine) { // their own sounds as well: a boom on the drop, a riser under a longer build, a whoosh where nothing leads in, a fall where it gets quieter. The builds stay ours
      let turn = mine.r.int(0, 1); const room = () => out.length < MOST;
      for (const c of all) {
        const i = out.findIndex((x) => KINDS[x.k].family !== 'build' && !KINDS[x.k].own && Math.abs(x.t - c.t) < 0.02), soft = !!way.calm || c.into < 4.5, under = taken.some(([a, b]) => b - a > 1 && c.t > a + 0.3 && c.t < b - 0.3), b = out.find((x) => KINDS[x.k].family === 'build' && Math.abs(x.t - c.end) < 0.02);
        if (i >= 0 && (mine.only || turn++ % 2)) { const x = mine.of(c.size ? 'boom' : 'fall', { soft }); if (x) out[i] = { k: x.k, s: 1, t: out[i].t, g: out[i].g }; }
        if (c.size > 1 && b && b.n > 1.4 && room() && (c.size === 3 || mine.r.chance(0.6))) { const x = mine.of('riser', { room: b.n, soft }); if (x) out.push(Object.assign({ k: x.k, s: 1, t: b.t, g: level(-6 - (soft ? 3 : 0)) }, led(x, b.n))); }
        if (c.size === 1 && !b && !under && room()) { const x = mine.of('whoosh', { room: 1.5, soft }); if (x) out.push({ k: x.k, s: 1, t: c.t, g: soft ? 70 : 85 }); }
      }
    }
    return clean(out);
  }

  // ------------------------------------------------------------------ new ones in the place of all that are there, and more of them
  // What suits which music, with more to choose from than a first set has. up: leads somewhere; low: deep, to land with; hit: brighter; pass: from part to part; fall: where it gets quieter
  const WIDE = {
    big: { up: 'riser tension subrise revcym choirup gated shepard griser faster', low: 'boom slam blast triple suckboom distant kfull kwall kbig kheavy', hit: 'taiko impact orch timpani punchline crash slam', pass: 'heavy whoosh whooshhit airy flyby thereback', fall: 'downer fallhit subdrop lightsout powerdown' },
    dark: { up: 'tension shepard subrise suck griser choirup heartup cclock', low: 'boom darkbraam quake suckboom distant kdeep klong kbig', hit: 'timpani strings orch taiko', pass: 'airy suck heavy thereback flyby pullback', fall: 'downer lightsout subdrop fallhit powerdown' },
    light: { up: 'revcym faster riser arpup gated choirup subrise', low: 'kend kfull kair drop808 subdrop ktwo', hit: 'punchline crash impact kclap', pass: 'swish airy whoosh whippan thereback', fall: 'downer suck subdrop tapestop' },
    beat: { up: 'revcym riser gated subrise faster arpup griser siren', low: 'drop808 kfull kheavy kend subdrop kwall', hit: 'punchline impact kclap crash', pass: 'whoosh slice whippan heavy swish cwhoosh', fall: 'scratch subdrop tapestop downer powerdown' },
    tech: { up: 'riser powerup gated griser arpup faster subrise siren', low: 'slam kfull kwall drop808 blast kheavy', hit: 'impact punchline slam crash cdrop', pass: 'whoosh slice whippan cwhoosh flyby zwhip', fall: 'powerdown glitch downer tapestop lightsout' },
    calm: { up: 'revcym choirup zslow subrise pullback griser', low: 'kend ksoft kair subdrop', hit: 'ksoft subhit kair kshort', pass: 'airy swish thereback pullback whoosh', fall: 'suck ksoft subdrop' },
    soft: { up: 'revcym choirup zslow pullback arpup', low: 'ksoft kair kend', hit: 'crash timpani ksoft kair', pass: 'airy swish thereback pullback', fall: 'suck ksoft downer' },
    fun: { up: 'slideup drumroll revcym faster arpup powerup gated', low: 'punchline kend ktwo kquick', hit: 'tada punchline crash rimshot kquick kclap', pass: 'swish whippan whoosh boing pop zwhip', fall: 'slidedown squeak suck downer' },
  };
  const UNDER = 'subhit subdrop ksoft kshort kbare kdry', BEDS = 'vinyl rain waves campfire stream birds crickets wind', GLITCHY = 'glitch stutter static signal ggun gcuts', SPARE = 'drumbuild dclimb dkick dsides dstop droll', BOOMS = { low: ['kend', 'kfull', 'kheavy', 'kbig', 'kdeep', 'subdrop', 'drop808'], under: ['subhit', 'ksoft', 'kshort', 'kbare'] }, AS = { up: 'rise', low: 'hit', hit: 'hit', pass: 'pass', fall: 'fall', under: 'deep' };
  const split = (x) => x.split(' ').filter(Boolean), DEEP = new Set(split('boom slam blast quake triple suckboom distant darkbraam drop808 subdrop')), FEW = new Set(split(UNDER + ' kair'));
  /** What an effect does on a song: a key of WIDE, build, under (short and deep, below something else), bed, glitch, kin (any other one like it would do) or nothing, because it means something of its own, like a doorbell. */
  function role(k) {
    const x = KINDS[k], f = x.family; if (x.own) return { riser: 'up', boom: 'low', whoosh: 'pass', fall: 'fall', glitch: 'glitch' }[f] || '';
    if (f === 'build') return 'build'; if (x.loop) return f === 'nature' || f === 'room' ? 'bed' : ''; if (k === 'slidedown' || k === 'squeak' || f === 'fall') return 'fall'; if (k === 'boing' || k === 'pop' || f === 'whoosh') return k === 'pullback' ? 'up' : 'pass'; if (k === 'tada' || k === 'rimshot') return 'hit';
    if (f === 'drop' || f === 'bass') return DEEP.has(k) || (f === 'drop' && !FEW.has(k)) ? 'low' : 'under'; if (rises(k) || k === 'slideup') return 'up'; if (f === 'boom' || f === 'hit') return DEEP.has(k) ? 'low' : 'hit'; return f === 'glitch' || k === 'gburst' ? 'glitch' : /words|zoom|steel|grain|combo/.test(f) ? 'kin' : '';
  }
  /** How long it takes to its key moment, without what was cropped off. */
  const way = (c) => Math.max(0.1, guess(c).lead - (c.a || 0)), fits = (k, n) => KINDS[k].sec[0] <= n + 0.001 && n <= KINDS[k].sec[2] + 0.001, near = (a, b) => Math.abs(a - b) < 0.05;
  /** What a drum set may use: its builds, its booms, its small ones. */
  function kit(song) { const w = DRUMMERS[manner(song)], odd = song.meter % 4 !== 0, set = Object.assign({}, w, odd ? (w.calm ? SLOW : ODD) : {}), builds = [...new Set(split([set.top, set.mid, set.small].join(' ')))]; return { calm: !!w.calm, builds, spare: odd ? split('droll dtimp drain') : split(SPARE), low: split(w.drop), under: split(w.soft) }; }
  /** Their own sounds, but none of those that are there already. */
  const unheard = (mine, was) => mine && { only: mine.only, r: mine.r, of(sort, o) { for (let i = 0; i < 80; i++) { const x = mine.of(sort, o); if (!x || !was.has(x.k)) return x; } return null; },
    /** One in the place of k: new to the song, or if a small folder has no more of those, any other one. */
    instead(k, sort, o) { const x = this.of(sort, o) || this.of(sort, { soft: o.soft }); if (x) return x; for (let i = 0; i < 80; i++) { const y = mine.of(sort, { soft: o.soft }); if (!y || y.k !== k) return y; } return null; } };
  const ear = (song) => GROUP[song.settings.style] || 'light', SORT = { up: 'riser', low: 'boom', hit: 'boom', under: 'boom', pass: 'whoosh', fall: 'fall', glitch: 'glitch' };
  /** Another effect in the place of every one: it lands at the same moment, does the same there and is as loud, but it is another sound. What was the same sound in two places is the same new one in both.
      What means something of its own stays what it is, made anew. */
  function fresh(song, list, { seed = 1, mine = null } = {}) {
    const r = new MG.RNG(seed, 'other effects for ' + song.settings.style + song.settings.seed), was = new Set(list.map((c) => c.k)), group = ear(song), deck = WIDE[group], drum = drummed(list), box = kit(song), hand = unheard(mine, was), turn = {}, given = new Set(), out = [], soft = drum ? box.calm : /calm|soft|fun/.test(group);
    const other = (c, w, n, over) => {
      const kin = w === 'kin' && Object.keys(KINDS).filter((k) => KINDS[k].family === KINDS[c.k].family && !KINDS[k].loop && !rises(k) && Math.abs(Math.log(KINDS[k].sec[1] / KINDS[c.k].sec[1])) < 0.8);
      const from = (kin || (w === 'build' ? box.builds.concat(box.spare) : w === 'bed' ? split(BEDS) : w === 'glitch' ? split(GLITCHY) : drum && (w === 'low' || w === 'under') ? box[w].concat(BOOMS[w]) : w === 'under' ? split(UNDER) : split(deck[w]))).filter((k) => k !== c.k && (w === 'build' ? fits(k, n) : w === 'up' ? fits(k, Math.max(1, n)) : !over || !/drop|bass/.test(KINDS[k].family)));
      const l = turn[c.k + w]; if (l && from.includes(l)) return l; const luck = new Map(from.map((k) => [k, r.float() + (was.has(k) ? 4 : 0) + (given.has(k) ? 2 : 0) + (drum && !(box[w === 'build' ? 'builds' : w] || []).includes(k) ? 0.5 : 0)])), k = from.sort((a, b) => luck.get(a) - luck.get(b))[0]; if (!k) return c.k; given.add(k); return (turn[c.k + w] = k);
    };
    const seeds = {}, seedOf = (k) => (seeds[k] = seeds[k] || r.int(1, 46655));
    for (const c of list) {
      let w = role(c.k); if (drum && w === 'hit') w = 'low'; const over = !drum && /low|hit/.test(w) && list.some((x) => x !== c && near(x.t, c.t) && role(x.k) === 'under'); if (over) w = 'hit'; // two deep ones at once turn to mud
      const n = way(c), keep = Object.assign({ t: c.t, g: c.g }, c.l == null ? {} : { l: c.l }), own = KINDS[c.k].own;
      if (own && (drum ? w !== 'low' : w === 'glitch')) { const x = hand && hand.instead(c.k, SORT[w], { room: w === 'up' ? n : w === 'pass' ? 1.5 : 0, soft }); if (x) out.push(Object.assign({ k: x.k, s: 1 }, keep, w === 'up' ? led(x, n) : {})); else if (w === 'fall' && !drum) out.push(Object.assign({ k: other(c, w, n), s: 1 }, keep)); else out.push(c); continue; } // what they have beside a drum set is only ever theirs
      if (!w) { out.push(Object.assign({}, c, { s: r.int(1, 46655) })); continue; }
      const k = other(c, w, n, over), x = Object.assign({ k, s: seedOf(k) }, keep, KINDS[k].loop ? { n: c.n } : w === 'build' || w === 'up' ? { n: clamp(n, KINDS[k].sec[0], KINDS[k].sec[2]) } : {}, w in AS && { as: drum && w === 'under' ? 'hit' : AS[w] });
      if (w === 'build') x.g = Math.min(Math.max(120, c.g), c.g * Math.pow(10, ((EVEN[k] || 0) - (EVEN[c.k] || 0)) / 40)); out.push(x);
    }
    return clean(hand ? swapped(out, hand, group, true) : out);
  }
  /** More of them, beside those that are there: at changes where nothing lands yet, up to the ones that come without a warning, then in the middle of long parts. Never in the way of another one. Gives only the new ones, or none if there is no room left. */
  function more(song, list, { seed = 1, mine = null } = {}) {
    const r = new MG.RNG(seed, 'more effects for ' + song.settings.style + song.settings.seed), group = ear(song), deck = WIDE[group], drum = drummed(list), box = kit(song), want = Math.min(MOST - list.length, clamp(Math.round(list.length / 2), 3, 8)), adds = [], bar = song.barSec, soft = /calm|soft/.test(group); if (want < 1) return [];
    const heardAt = () => list.concat(adds).filter((c) => !KINDS[c.k].loop), far = (t) => Math.min(99, ...heardAt().map((c) => Math.abs(c.t - t))), leads = (c) => rises(c.k) || KINDS[c.k].family === 'riser', open = (a, b) => heardAt().every((c) => !leads(c) || c.t <= a + 0.05 || c.t - way(c) >= b - 0.05);
    const count = {}; for (const c of list) count[c.k] = (count[c.k] || 0) + 1; const pick = (from, n) => { const l = from.filter((k) => n == null || fits(k, n)).map((k) => [k, (count[k] || 0) + r.float()]).sort((a, b) => a[1] - b[1])[0]; if (l) count[l[0]] = (count[l[0]] || 0) + 1; return l && l[0]; };
    const add = (k, w, t, g, n) => { if (!k || adds.length >= want || t < 0.3 || t > song.duration - 0.5) return false; adds.push(Object.assign({ k, s: r.int(1, 46655), t, g }, n ? { n } : {}, w in AS && { as: drum && w === 'under' ? 'hit' : AS[w] })); return true; };
    const lines = (song.power || []).map((x) => x.t), before = (t, bars) => { const i = lines.findIndex((x) => near(x, t)); return i >= bars ? lines[i - bars] : t - bars * bar; }, quick = bar < 1.8 ? 2 : 1, secs = parts(song), calm = box.calm ? 2.5 : 0;
    /** Something that leads up to a moment, as many bars as there is room for. */
    const rise = (t, from, sizes, g) => { for (const bars of sizes) { const a = before(t, bars * quick), n = t - a; if (a < from - 0.06 || a < 0 || !open(a, t)) continue; const k = pick(drum ? box.builds.concat(box.spare) : split(deck.up), n); if (k) return add(k, drum ? 'build' : 'up', t, drum ? level(40 * Math.log10(g / 100) - calm + (EVEN[k] || 0)) : g, n); } return false; };
    const spots = secs.map((s, i) => { const from = secs[i - 1]; if (!from || s.z || from.z) return null; const jump = s.top - from.top; return { t: s.a, from: from.a, big: s.peak || (s.big && !from.big) || jump >= 1.6, less: jump <= -1.6 }; }).filter(Boolean);
    for (const p of spots) if (far(p.t) > 0.35) { // nothing lands there yet
      if (p.big) { add(pick(drum ? box.low : split(deck.low)), 'low', p.t, soft || box.calm ? 75 : 85); rise(p.t, p.from, [2, 1], 85); } else if (p.less) add(pick(drum ? box.under : split(deck.fall)), drum ? 'under' : 'fall', p.t, 75);
      else if (drum) { if (rise(p.t, p.from, [1, 2], 80)) add(pick(box.under), 'under', p.t, 70); } else add(pick(split(deck.pass)), 'pass', p.t, 80);
    }
    const bare = (p) => !heardAt().some((c) => leads(c) && Math.abs(c.t - p.t) < 0.3); for (const p of spots) if (p.big && bare(p)) rise(p.t, p.from, [4, 2, 1], 85);
    /** The bar lines inside the parts, so many bars apart, those that are farthest from everything first. */
    const inside = (step, gap, g) => {
      const l = secs.filter((s) => !s.z).flatMap((s) => lines.filter((t, i) => { const at = lines.findIndex((x) => near(x, s.a)); return at >= 0 && t > s.a + 0.1 && t < s.b - bar * quick * 0.9 && (i - at) % (step * quick) === 0; }).map((t) => ({ t, from: s.a, top: s.top })));
      while (adds.length < want) { const p = l.map((x) => [x, far(x.t) + 0.3 * x.top]).filter(([x]) => far(x.t) > gap && !x.no).sort((a, b) => b[1] - a[1])[0]; if (!p) return; const { t, from } = p[0]; if (drum ? !rise(t, from, [1], g - 5) : !add(pick(split(deck.pass)), 'pass', t, g)) p[0].no = true; }
    };
    inside(4, Math.max(2.5, 1.8 * bar * quick), 75);
    for (const p of spots) if (!p.big && !p.less && bare(p)) rise(p.t, p.from, [1, 2], 75);
    if (!soft && !drum && !(mine && mine.only)) for (const c of list) if (role(c.k) === 'hit' && !heardAt().some((x) => x !== c && near(x.t, c.t) && /low|under/.test(role(x.k)))) add(pick(split(UNDER)), 'under', c.t, 75);
    inside(2, Math.max(2.5, 1.4 * bar * quick), 70);
    const hand = unheard(mine, new Set(list.map((c) => c.k))); return clean(hand ? swapped(adds, hand, group, drum) : adds);
  }

  MG.fxSong = { ORDER, MOST, TOP, RATE, facts, range, rises, heard, cut, pull, clean, code, parse, volIn, specOf, clips, ease, duck, ready, lay, move, suggest, drums, drummed, fresh, more, laid, layers, LAYERS, rootAt };
})();
