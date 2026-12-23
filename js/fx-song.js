/* Sound effects on a song. A song keeps a short list of them: which effect, which version, and the moment it lands on, which is
   the peak of a whoosh, the end of a riser, the first instant of a hit. Here they are tuned to the song, moved along when the song
   changes, mixed with it (the music steps back for a blink under a heavy hit), written into links, and suggested. */
(function () {
  'use strict';
  const MG = window.MG, FX = MG.fx, { KINDS, KNOBS } = FX, RATE = 100, MOST = 40, B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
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
    'cboom ciron cdust cbraam cstrings cfreeze cdrop cwhoosh czoom cout cword cember cbuild cback cchoir cclock cstorm cportal csignal cdrone cwater').split(' ');
  // how loud each family sits next to music when its level is at 100% (dB)
  const BASE = { boom: -2.5, bass: -2.5, whoosh: -8, words: -9, zoom: -6.5, riser: -8, steel: -7, grain: -8, combo: -5, fall: -6, hit: -5, glitch: -9, ui: -9, life: -7, fun: -7, game: -9, horror: -7, nature: 1, room: 3 };

  const facts = (k) => { const l = MG.fxLooks[k] || ['', 2, 0, 3]; return { sec: l[1], lead: l[2], long: !!(l[3] & 1), keyed: !!(l[3] & 2), parts: [...(l[4] || '')].map((c) => FX.PART_IDS[parseInt(c, 36)]) }; };
  /** The longest an effect can be on a song: one that repeats lasts as long as you like. */
  const range = (k) => { const x = KINDS[k]; return x.loop ? [1, 300] : [x.sec[0], x.sec[2]]; };
  /** Kinds that lead up to their key moment: their length is the way there. */
  const rises = (k) => KINDS[k].family === 'riser' || ['swell', 'suck', 'drumroll', 'bombfall', 'powerup', 'mriser', 'mscream', 'mbow', 'mchain', 'mgears', 'mswell', 'griser', 'grewind', 'pullback', 'cclock', 'zslow', 'zcreep', 'zvertigo'].includes(k);
  function clean(list) {
    const out = [];
    for (const c of Array.isArray(list) ? list : []) {
      if (!c || !KINDS[c.k] || !Number.isFinite(+c.t) || out.length >= MOST) continue;
      const [lo, hi] = range(c.k), p = FX.tidy(c.p, KINDS[c.k].loop); for (const k of KEYS) { const v = c.p && c.p[k] != null ? Math.round(+c.p[k]) : KNOBS[k]; if (Number.isFinite(v) && v !== KNOBS[k]) p[k] = k === 'pitch' ? clamp(v, -12, 12) : clamp(v, 0, 10); }
      out.push({ k: c.k, s: clamp(Math.round(+c.s) || 1, 1, 46655), t: round(clamp(+c.t, 0, 300), 100), n: c.n > 0 && facts(c.k).long ? round(clamp(+c.n, lo, hi), 10) : null, g: c.g == null || !Number.isFinite(+c.g) ? 100 : Math.round(clamp(+c.g, 0, 120) / 5) * 5, p });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  // ------------------------------------------------------------------ in links: 17 characters each, then what is shaped about some of them
  const two = (v) => B36[Math.floor(v / 36)] + B36[v % 36], three = (v) => B36[Math.floor(v / 1296)] + two(v % 1296), num = (t) => parseInt(t, 36);
  const packLen = (n) => (n == null ? 0 : n <= 90 ? Math.round(n * 10) : Math.min(1295, 900 + Math.round((n - 90) / 0.6))), openLen = (v) => (!v ? null : v <= 900 ? v / 10 : 90 + (v - 900) * 0.6);
  const FORMS = Object.keys(FX.FORM); // each by its letter: its place in that list, then its value. y and x: a part, and how loud it is. z: the volume line
  const formText = (p) => FORMS.map((k, i) => (p[k] == null ? '' : B36[10 + i] + B36[p[k] - FX.FORM[k][1]])).join('') + (p.mix || '').replace(/(.)(.)/g, 'y$1x$2') + (p.line ? 'z' + p.line : '');
  const openForm = (t) => { const p = {}, m = /^((?:[a-y][0-9a-z])*)(?:z([0-9a-z]+))?$/.exec(t); if (!m) return p; let mix = '', part = ''; for (const x of m[1].match(/../g) || []) { if (x[0] === 'y') { part = x[1]; continue; } if (x[0] === 'x') { mix += part + x[1]; continue; } const k = FORMS[num(x[0]) - 10]; if (k) p[k] = num(x[1]) + FX.FORM[k][1]; } if (mix) p.mix = mix; if (m[2]) p.line = m[2]; return p; };
  const code = (list) => list.map((c) => two(ORDER.indexOf(c.k)) + three(c.s) + three(Math.round(c.t * 100)) + B36[c.g / 5] + two(packLen(c.n)) + KEYS.map((k) => B36[(c.p[k] == null ? KNOBS[k] : c.p[k]) + (k === 'pitch' ? 12 : 0)]).join('')).join('') + list.map((c, i) => { const t = formText(c.p); return t && '_' + two(i) + t; }).join('');
  function parse(text) {
    const [all, ...forms] = String(text || '').split('_'), form = {}; for (const f of forms) form[num(f.slice(0, 2))] = openForm(f.slice(2));
    return clean((all.match(/.{17}/g) || []).map((x, j) => ({ k: ORDER[num(x.slice(0, 2))], s: num(x.slice(2, 5)), t: num(x.slice(5, 8)) / 100, g: num(x[8]) * 5, n: openLen(num(x.slice(9, 11))), p: Object.assign(Object.fromEntries(KEYS.map((k, i) => [k, num(x[11 + i]) - (k === 'pitch' ? 12 : 0)])), form[j]) })));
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
  /** The effects of a song with everything the player needs. x: the finished sound, or null as long as it hasn't been made. */
  function clips(list, song) {
    return list.map((c) => {
      const kind = KINDS[c.k], spec = specOf(c, song), loop = !!kind.loop, f = facts(c.k), o = { c, spec, loop, gain: Math.pow(10, BASE[kind.family] / 20) * Math.pow(c.g / 100, 2), x: null };
      o.set = (x) => {
        o.x = x || null;
        const lead = x ? x.lead : c.n && rises(c.k) ? c.n : f.lead;
        o.at = Math.round((loop ? c.t : c.t - lead) * FX.SR) / FX.SR; o.sec = loop ? Math.max(1, c.n || (x ? x.sec : f.sec)) : x ? x.sec : Math.max(f.sec, c.n || 0);
        o.id = [MG.desk ? MG.desk.keyOf(spec) : JSON.stringify(spec), o.at.toFixed(3), o.sec.toFixed(2)].join('@');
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
  async function lay(sound, list, song) {
    const all = clips(list, song); await ready(all);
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
  function move(list, from, to, still) {
    if (!list.length || from === to) return list;
    if (still) return clean(list.filter((c) => c.t < to.duration - 0.05));
    const a = names(from), b = names(to), A = spans(from), B = spans(to), pace = to.beatSec / from.beatSec;
    return clean(list.map((c) => {
      let i = 0; while (A[i + 1] && A[i + 1][0] <= c.t + 0.06) i++;
      const j = b.indexOf(a[i]), d = c.t - A[i][0], long = A[i][1] - A[i][0];
      let t = (c.t / from.duration) * to.duration;
      if (j >= 0) t = d <= long / 2 ? Math.min(B[j][1], B[j][0] + d * pace) : Math.max(B[j][0], B[j][1] - (long - d) * pace);
      return Object.assign({}, c, { t: Math.min(t, to.duration), n: c.n ? c.n * pace : null });
    }));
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
  /** Effects for a song, chosen by how it is built. all: also from part to part, not only at the big moments. seed: another number gives another set. */
  function suggest(song, { all = false, seed = 1 } = {}) {
    const r = new MG.RNG(seed, 'fx for ' + song.settings.style + song.settings.seed), taste = TASTE[GROUP[song.settings.style] || 'light'], out = [], used = {};
    const pick = (what) => { const l = (taste[what] || '').split(' ').filter(Boolean); if (!l.length) return null; if (!used[what]) used[what] = r.pick(l); return r.chance(0.72) ? used[what] : r.pick(l); }; // mostly the same one, so that they belong together
    const seeds = {}, add = (what, t, more) => { const k = typeof what === 'string' && KINDS[what] ? what : pick(what); if (!k || t < 0 || t > song.duration - 0.2) return null; seeds[k] = seeds[k] || r.int(1, 46655); const c = Object.assign({ k, s: seeds[k], t }, more); out.push(c); return c; };
    const secs = spans(song).map(([a, b], i) => { const s = song.sections[i], p = (song.power || []).filter((x) => x.t >= a - 0.06 && x.t < b - 0.06), top = p.length ? p.reduce((q, x) => q + (x.now != null ? x.now : x.own), 0) / p.length : 5; return { a, b, top, z: s.tag === 'Z', big: s.type === 'B' || /[CX]/.test(s.tag || ''), peak: !!s.isPeak && s.type === 'B' }; });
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
    return clean(out);
  }

  MG.fxSong = { ORDER, MOST, RATE, facts, range, rises, clean, code, parse, specOf, clips, ease, duck, ready, lay, move, suggest, rootAt };
})();
