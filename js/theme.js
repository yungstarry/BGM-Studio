/* The theme of a song: its tune, its chords, its key and its speed, as a short text (settings.theme) that any style can play.
   This is how a song is turned into another style and stays the same song. Both composers can say which theme they wrote
   (song.theme()), MG.THEME.turn() fits it to another style, and a composer that is given a theme arranges that one instead of
   inventing a tune and chords of its own.

   The text starts with how the tune is played: 1 in its own bars, 2 spread over twice as many, 5 over half as many; then the
   beats of a bar. The rest says what was taken over: style (2 characters), flavor, beats of a bar, scale, key, speed x 4 (3),
   the chords that occur (how many, then root and kind of each), eight bars of chords for verse, chorus and bridge ("_" and two
   characters if the chord changes in mid-bar), and eight bars of tune for verse and chorus (its lowest note, then for each bar
   how many notes, and of each its place, length and height; "_" and a number is a bar like an earlier one). All in base 36. */
(function () {
  'use strict';
  const MG = window.MG, { T, RNG } = MG, { mod12, MODES } = T;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, p) => a + (b - a) * p;
  const MODE_IDS = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'harmonic']; // positions are part of the text
  const MAJOR = new Set(['ionian', 'lydian', 'mixolydian']), SHEETS = ['A', 'B', 'C'], HOOKS = ['A', 'B'];
  const barOf = (meter) => (meter === 4 ? 16 : 12), HALF = { 4: 8, 3: 8, 6: 6 }; // 16ths in a bar, and where a second chord starts
  const secondsOf = (meter, bpm) => ((meter === 4 ? 4 : 3) * 60) / bpm;

  // ------------------------------------------------------------------ chords as [root, kind]
  // Kinds: tones, small letters for minor, what is written behind, and the colour that makes it more than a triad. Positions are part of the text.
  const KINDS = [['0,4,7', 0, '', ''], ['0,3,7', 1, '', ''], ['0,5,7', 0, 'sus4', 'sus4'], ['0,2,7', 0, 'sus2', 'sus2'], ['0,4,7,14', 0, 'add9', 'add9'], ['0,3,7,14', 1, 'add9', 'add9'], ['0,4,7,10', 0, '7', '7'], ['0,3,7,10', 1, '7', '7'],
    ['0,4,7,11', 0, 'maj7', '7'], ['0,3,7,11', 1, 'maj7', '7'], ['0,4,7,10,14', 0, '9', '9'], ['0,3,7,10,14', 1, '9', '9'], ['0,4,7,11,14', 0, 'maj9', '9'], ['0,5,7,10', 0, '7sus4', '7sus4'], ['0,4,7,9', 0, '6', '6'], ['0,3,7,9', 1, '6', '6'],
    ['0,3,6', 1, 'dim', 'dim'], ['0,3,6,10', 1, 'm7b5', 'dim']];
  const KIND_AT = Object.fromEntries(KINDS.map((k, i) => [k[0], i])), ROMAN = ['I', 'bII', 'II', 'bIII', 'III', 'IV', 'bV', 'V', 'bVI', 'VI', 'bVII', 'VII'];
  const symOf = ([root, kind]) => (KINDS[kind][1] ? ROMAN[root].toLowerCase() : ROMAN[root]) + KINDS[kind][2];
  const kindOf = (tones) => { const k = KIND_AT[tones.join(',')]; return k != null ? k : tones[1] === 3 ? 1 : 0; };
  const chordOf = (sym) => { const c = T.parseChord(sym); return [c.root, kindOf(c.tones)]; };
  // Which step of a scale a pitch belongs to, whatever the scale, and what stands in for the shaky chord of each scale.
  const DEGREE = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6], INSTEAD = { ionian: { 6: 4 }, dorian: { 5: 3 }, phrygian: { 4: 6 }, lydian: { 3: 1 }, mixolydian: { 2: 4 }, aeolian: { 1: 3 }, harmonic: { 1: 3, 6: 4 } };
  /** The kind of chord that stands on step i of a scale, with this colour where the scale has the notes for it. */
  function kindOn(mode, i, colour) {
    const s = MODES[mode], up = (k) => mod12(s[(i + k) % 7] - s[i]), min = up(2) === 3 ? 1 : 0, seven = up(6), nine = up(1) === 2, plain = min ? 1 : 0;
    if (colour === 'sus4') return up(3) === 5 ? 2 : plain;
    if (colour === 'sus2') return nine ? 3 : plain;
    if (colour === '7sus4') return up(3) === 5 && seven === 10 ? 13 : plain;
    if (colour === 'add9') return nine ? 4 + min : plain;
    if (colour === '6') return !min && up(5) === 9 ? 14 : plain;
    if (colour === '7' || (colour === '9' && !nine)) return seven === 10 ? 6 + min : min ? 1 : 8;
    if (colour === '9') return seven === 10 ? 10 + min : min ? 5 : 12;
    return plain;
  }

  // ------------------------------------------------------------------ the text
  const c36 = (x) => clamp(Math.round(x), 0, 35).toString(36);
  function pack(h) {
    const list = [], at = (c) => { const k = c[0].toString(36) + c[1].toString(36); let i = list.indexOf(k); if (i < 0) i = list.length < 35 ? list.push(k) - 1 : 0; return i.toString(36); };
    const sheets = SHEETS.map((id) => h.sheet[id].map((bar) => (bar.length > 1 ? '_' + at(bar[0]) + at(bar[1]) : at(bar[0]))).join('')).join('');
    const tune = (notes) => {
      if (!notes || !notes.length) return '0';
      const lo = Math.min(...notes.map((n) => n.m)), seen = []; let t = '1' + lo.toString(36).padStart(2, '0');
      for (let k = 0; k < 8; k++) {
        const l = notes.filter((n) => n.k === k).slice(0, 16), s = c36(l.length) + l.map((n) => c36(n.st) + c36(n.d) + c36(n.m - lo)).join(''), j = l.length ? seen.indexOf(s) : -1;
        t += j >= 0 ? '_' + j : s; seen.push(s);
      }
      return t;
    };
    return MG.STYLE_ORDER.indexOf(h.style).toString(36).padStart(2, '0') + c36(h.flavor) + h.meter + MODE_IDS.indexOf(h.mode) + c36(h.key) + Math.round(h.bpm * 4).toString(36).padStart(3, '0') + c36(list.length) + list.join('') + sheets + HOOKS.map((id) => tune(h.hook[id])).join('');
  }
  function unpack(text) {
    let i = 0;
    const take = (n) => { if (i + n > text.length) throw new Error('short'); return text.slice(i, (i += n)); }, num = (n, max) => { const v = parseInt(take(n), 36); if (!(v <= max)) throw new Error('range'); return v; };
    const h = { style: MG.STYLE_ORDER[num(2, MG.STYLE_ORDER.length - 1)], flavor: num(1, 35), meter: num(1, 6), mode: MODE_IDS[num(1, 6)], key: num(1, 11), bpm: num(3, 1200) / 4, sheet: {}, hook: {} };
    if (![3, 4, 6].includes(h.meter) || h.bpm < 30) throw new Error('head');
    const list = [...Array(num(1, 35))].map(() => [num(1, 11), num(1, KINDS.length - 1)]), chord = () => { const c = list[num(1, 35)]; if (!c) throw new Error('chord'); return c; };
    for (const id of SHEETS) h.sheet[id] = [...Array(8)].map(() => (text[i] === '_' ? (i++, [chord(), chord()]) : [chord()]));
    for (const id of HOOKS) {
      if (take(1) === '0') { h.hook[id] = null; continue; }
      const lo = num(2, 120), notes = [], S = barOf(h.meter);
      for (let k = 0; k < 8; k++) {
        if (text[i] === '_') { i++; const j = num(1, k - 1); notes.filter((n) => n.k === j).forEach((n) => notes.push(Object.assign({}, n, { k }))); continue; }
        for (let n = num(1, 16); n > 0; n--) notes.push({ k, st: num(1, S - 1), d: Math.max(1, num(1, 35)), m: lo + num(1, 35) });
      }
      h.hook[id] = notes.length ? notes : null;
    }
    if (i !== text.length) throw new Error('long');
    return h;
  }
  const known = new Map();
  /** What a theme text says: {x (bars of the new song for each bar of the tune), to (beats of its bars), src}, or null if it isn't one. */
  function read(text) {
    if (typeof text !== 'string' || !/^[125][346][0-9a-z_]{36,900}$/.test(text)) return null;
    if (!known.has(text)) { let v = null; try { v = { x: text[0] === '5' ? 0.5 : +text[0], to: +text[1], src: unpack(text.slice(2)) }; } catch (e) { /* not a theme */ } if (known.size > 80) known.clear(); known.set(text, v); }
    return known.get(text);
  }

  // ------------------------------------------------------------------ into another scale
  /** The same tune and chords in another scale: every note keeps its step, every chord its place. */
  function recast(h, mode) {
    if (mode === h.mode) return h;
    const to = MODES[mode], pitch = (m) => { const rel = mod12(m - h.key); return m - rel + to[DEGREE[rel]]; };
    const chord = ([root, kind]) => {
      const k = KINDS[kind], was = k[0].split(',').slice(0, 3).map((t) => to[DEGREE[mod12(root + +t)]]);
      let i = DEGREE[root]; if (mod12(to[(i + 4) % 7] - to[i]) === 6 && INSTEAD[mode][i] != null) i = INSTEAD[mode][i];
      const c = [to[i], kindOn(mode, i, k[3] === 'dim' ? '' : k[3])], now = KINDS[c[1]][0].split(',').map((t) => mod12(c[0] + +t));
      return [c[0], c[1], was.some((t) => !now.includes(t))]; // the third entry: these are not the notes the tune was written over
    };
    const sheet = {}, hook = {};
    for (const id of SHEETS) sheet[id] = h.sheet[id].map((bar) => bar.map(chord));
    for (const id of HOOKS) hook[id] = h.hook[id] && h.hook[id].map((n) => {
      const bar = sheet[id][n.k], c = bar[bar.length > 1 && n.st >= HALF[h.meter] ? 1 : 0]; let m = pitch(n.m);
      if (c[2] && (n.d >= 4 || n.st % 8 === 0)) { const pcs = KINDS[c[1]][0].split(',').map((t) => mod12(h.key + c[0] + +t)); for (const d of [0, -1, 1, -2, 2]) if (pcs.includes(mod12(m + d))) { m += d; break; } }
      return Object.assign({}, n, { m });
    });
    return Object.assign({}, h, { mode, sheet, hook });
  }
  /** The scale a style plays a tune in: the tune's own if the style knows one of the same mood, else the style's most typical one. */
  const modeFor = (h, modes, want) => (want ? (want === 'aeolian' && h.mode === 'harmonic' ? 'harmonic' : want) : modes.some((m) => MAJOR.has(m) === MAJOR.has(h.mode)) ? h.mode : modes[0]);

  // ------------------------------------------------------------------ into another bar
  // Where the 16ths of a bar go when a waltz gets four beats, and the other way round.
  const BENDS = { '3>4': [[0, 0], [4, 8], [8, 12], [12, 16]], '6>4': [[0, 0], [2, 3], [4, 6], [6, 8], [8, 11], [10, 14], [12, 16]], '4>3': [[0, 0], [8, 4], [12, 8], [16, 12]], '4>6': [[0, 0], [3, 2], [6, 4], [8, 6], [11, 8], [14, 10], [16, 12]] };
  function placing(from, to, x) {
    const S = barOf(from), W = barOf(to), c = BENDS[from + '>' + to];
    const inside = !c ? (p) => p : (p) => { let i = 1; while (p > c[i][0]) i++; return lerp(c[i - 1][1], c[i][1], (p - c[i - 1][0]) / (c[i][0] - c[i - 1][0])); };
    return (abs) => { const k = Math.floor(abs / S); return (k * W + inside(abs - k * S)) * x; };
  }

  /** Chords in the colours of a style: 'tri' plain, 'add' a little colour, '7' rich. */
  function dye(c, how, r, mode) {
    const k = KINDS[c[1]], i = DEGREE[c[0]], own = MODES[mode][i] === c[0] && !!k[1] === (mod12(MODES[mode][(i + 2) % 7] - c[0]) === 3), colour = k[3], on = (x) => [c[0], kindOn(mode, i, x)];
    const x = r.float(), y = r.float(); // always two draws, so that one chord never changes the next
    if (colour === 'dim') return how === 'tri' ? [c[0], 16] : c;
    if (how === 'tri') return colour === 'sus4' || colour === '7sus4' ? [c[0], 2] : colour === '' || (colour === 'add9' && x < 0.3) ? c : [c[0], k[1] ? 1 : 0];
    if (!own) return how === '7' || colour !== '9' ? c : [c[0], k[1] ? 7 : 6]; // a borrowed chord stays what it is
    if (how === '7') {
      if (colour === '7' || colour === '9' || colour === '6' || colour === '7sus4') return c;
      const strong = !k[1] && mod12(MODES[mode][(i + 6) % 7] - c[0]) === 10;
      return strong ? on(x < 0.5 ? '6' : '9') : on(x < 0.5 ? '7' : '9');
    }
    if (colour === '9') return on(x < 0.5 ? 'add9' : '7');
    if (colour === '' && x < 0.25) return on(k[1] ? '7' : y < 0.7 ? 'add9' : 'sus2');
    return c;
  }

  /** A theme the way a style plays it.
      o: {modes (the scales of the style, the most typical one first), want (a scale somebody chose), meters, colour, r (a random stream)}
      -> {src, mode, minor, key, meter, bars (how long tune and chords are), slow (chords last two bars), rich,
          sheet: {A, B, C: [bar: [{st, sym}]]}, hook: {A, B: [{k, st, d, m, strong}] or null}} */
  function view(text, o) {
    const got = read(text); if (!got) return null;
    const { x, src } = got, mode = modeFor(src, o.modes, o.want), h = recast(src, mode), meter = o.meters.includes(got.to) ? got.to : o.meters.includes(4) ? 4 : o.meters[0];
    const S = barOf(h.meter), W = barOf(meter), N = 8 * x, at = placing(h.meter, meter, x), tint = {}, sheet = {}, hook = {};
    const sym = (c) => { const k = c[0] + '.' + c[1]; return tint[k] || (tint[k] = symOf(dye(c, o.colour, o.r, mode))); };
    for (const id of SHEETS) {
      const bars = [...Array(N)].map(() => []);
      h.sheet[id].forEach((bar, k) => bar.forEach((c, i) => {
        const p = Math.round(at(k * S + (i ? HALF[h.meter] : 0))), b = Math.floor(p / W); let st = p - b * W;
        if (meter === 4 && st) { if (x < 1 && st !== 8) return; st = 8; } // four beats change chords in the middle or not at all
        if (bars[b] && !(bars[b].length && bars[b][bars[b].length - 1].st >= st) && bars[b].length < 2) bars[b].push({ st, sym: sym(c) });
      }));
      bars.forEach((bar, b) => { const p = bars[b - 1]; if (!bar.length || bar[0].st) bar.unshift({ st: 0, sym: p ? p[p.length - 1].sym : sym(h.sheet[id][0][0]) }); if (bar.length > 1 && bar[1].sym === bar[0].sym) bar.pop(); });
      sheet[id] = bars;
    }
    for (const id of HOOKS) {
      const list = (h.hook[id] || []).map((n) => { const a = n.k * S + n.st, s = Math.round(at(a)); return { s, e: Math.max(s + 1, Math.round(at(a + n.d))), m: n.m, w: n.d * (n.st % 4 ? 1 : 1.6) }; }), out = [];
      for (const n of list) { const l = out[out.length - 1]; if (l && l.s >= n.s) { if (n.w > l.w) out[out.length - 1] = Object.assign({}, n, { s: l.s }); } else out.push(n); } // two notes on one step: the longer one stays
      hook[id] = out.length ? out.map((n, i) => { const nx = out[i + 1], k = Math.floor(n.s / W), st = n.s - k * W, d = Math.max(1, Math.min(n.e, nx ? nx.s : N * W) - n.s); return { k, st, d, m: n.m, strong: st % (W / 2) === 0 || d >= 4 || !nx || Math.floor(nx.s / W) > k }; }) : null;
    }
    // a chorus without a tune of its own gets the one the song has
    if (!hook.B && hook.A) { hook.B = hook.A; sheet.B = sheet.A; }
    const changes = (id) => sheet[id].some((bar, b) => bar.length > 1 || (b % 2 && bar[0].sym !== sheet[id][b - 1][0].sym));
    return { src, mode, minor: !MAJOR.has(mode), key: src.key, meter, bars: N, slow: !changes('A') && !changes('B'), rich: o.colour === '7', sheet, hook };
  }

  // ------------------------------------------------------------------ playing it
  /** Where in the theme each section starts (section.from): neighbours of one kind carry it on, a short second verse takes its other
      half, and whatever leads into another section ends with the end of the theme. sings(section): is the tune played there? */
  function follow(sections, sings, bars) {
    sections.forEach((s, i) => {
      const p = sections[i - 1], leads = s.tag === 'P' || (s.type === 'intro' && s.way !== 'hook');
      s.from = leads ? -s.bars : s.run && p && (sings(p) || !sings(s)) ? p.from + p.bars : s.type === 'A' && s.occ > 0 && s.bars <= bars / 2 && sings(s) ? bars / 2 : 0;
    });
  }
  const bar = (k, n) => ((k % n) + n) % n;
  /** The tune in whole octaves where an instrument can play it. reg: 0 low to 1 high. */
  function place(notes, [lo, hi], reg = 0.5) {
    const all = notes.reduce((a, n) => a + n.d, 0) || 1, mean = notes.reduce((a, n) => a + n.m * n.d, 0) / all, want = lerp(lo, hi, reg); let up = 0, best = Infinity;
    for (let o = -60; o <= 60; o += 12) { const c = notes.reduce((a, n) => a + n.d * Math.max(0, lo - n.m - o, n.m + o - hi), 0) / all * 4 + Math.abs(mean + o - want) * 0.4; if (c < best) { best = c; up = o; } }
    return notes.map((n) => { let m = n.m + up; while (m < lo - 1) m += 12; while (m > hi + 1) m -= 12; return Object.assign({}, n, { m }); });
  }
  // How many notes a second a tune has at most, by kind of music: a hurried tune calms down when it is turned into a quiet style.
  const BUSY = { dread: 1.4, soft: 1.5, tease: 1.8, bed: 2, score: 2.2, epic: 2.4, groove: 2.8, pop: 2.8, dance: 3, rush: 4.5 };
  /** The tune without its smallest notes, until it is calm enough for this kind of music. seconds: how long the whole tune lasts. */
  function ease(notes, kind, seconds) {
    if (!notes) return null;
    const most = Math.max(4, Math.round((BUSY[kind] || 3) * seconds)); if (notes.length <= most) return notes;
    // what counts: long notes, the beats, the first note of a bar, and the highest and lowest points of the line
    const weight = (n, i) => Math.min(n.d, 8) + (n.st === 0 ? 5 : n.st % 8 === 0 ? 3 : n.st % 4 === 0 ? 2 : n.st % 2 === 0 ? 0.6 : 0) + (i && notes[i + 1] && Math.sign(n.m - notes[i - 1].m) === Math.sign(n.m - notes[i + 1].m) && n.m !== notes[i - 1].m ? 1.5 : 0);
    const keep = new Set(notes.map((n, i) => [weight(n, i) - i * 1e-4, i]).sort((a, b) => b[0] - a[0]).slice(0, most).map((x) => x[1])), out = [];
    notes.forEach((n, i) => { const l = out[out.length - 1]; if (keep.has(i)) out.push(Object.assign({}, n)); else if (l && l.k === n.k && l.st + l.d >= n.st - 1) l.d = Math.max(l.d, n.st + n.d - l.st); }); // the note before it takes its place
    return out;
  }
  /** Those of the instruments that can play a tune as it is written. range(name): [lowest, highest note]. */
  function singers(notes, list, range) {
    const span = notes.map((n) => n.m), size = Math.max(...span) - Math.min(...span);
    const cost = list.map((w) => { const [lo, hi] = range(w), p = place(notes, [lo, hi]), up = p.map((n, i) => n.m - notes[i].m), off = up.filter((u) => u !== up[0]).length / notes.length; return off * 10 + Math.max(0, size - (hi - lo)) * 0.1; }), best = Math.min(...cost);
    return list.filter((w, i) => cost[i] <= best + 0.3);
  }

  // ------------------------------------------------------------------ which theme a song has, and which song it becomes
  /** A theme from what a composer wrote. sheet: eight bars of [chord name] or [name, name] for A, B and C; hook: notes for A and B. */
  function from(o) {
    const S = barOf(o.meter), sheet = {}, hook = {};
    for (const id of SHEETS) sheet[id] = o.sheet[id].map((b) => { const c = b.filter(Boolean).map((x) => (typeof x === 'string' ? chordOf(x) : x)); return c.length > 1 && (c[0][0] !== c[1][0] || c[0][1] !== c[1][1]) ? c.slice(0, 2) : c.slice(0, 1); });
    for (const id of HOOKS) {
      const l = (o.hook[id] || []).map((n) => ({ k: n.k, st: Math.round(n.st), d: clamp(Math.round(n.d), 1, 35), m: Math.round(n.m) })).filter((n) => n.k >= 0 && n.k < 8 && n.st >= 0 && n.st < S).sort((a, b) => a.k - b.k || a.st - b.st).filter((n, i, all) => !i || all[i - 1].k !== n.k || all[i - 1].st !== n.st);
      const lo = Math.min(...l.map((n) => n.m)); hook[id] = l.length > 1 ? l.map((n) => (n.m - lo > 35 ? Object.assign(n, { m: n.m - 12 * Math.ceil((n.m - lo - 35) / 12) }) : n)) : null;
    }
    return { style: o.style, flavor: o.flavor, meter: o.meter, mode: o.mode, key: o.key, bpm: o.bpm, sheet, hook };
  }
  /** Tones above a root, from the notes of a chord in the order they were built. */
  const chordFrom = (pcs, root, key) => [mod12(root - key), kindOf(pcs.map((p, i) => { const t = mod12(p - root); return i > 2 && t < 4 ? t + 12 : t; }))];
  const rulesOf = (style, flavor) => { const st = MG.flavored(style, flavor), cx = st.band || MG.CINE.conceptOf(st); return { st, cx, meters: [...new Set(cx.meters || [4])], modes: st.band ? cx.prog.map((p) => MG.BAND.PROGS[p].mode) : cx.modes }; };
  /** How well a style can play this theme at which speed: {x, to, bpm, cost (0 is perfect)}. */
  function speed(h, style, flavor) {
    const { st, cx, meters } = rulesOf(style, flavor), [lo, hi] = st.bpm, S = secondsOf(h.meter, h.bpm), notes = (h.hook.B || []).concat(h.hook.A || []), quick = notes.length ? notes.filter((n) => n.d < 2).length / notes.length : 0;
    const goal = cx.kind === 'rush' || cx.kind === 'dance' ? 0.94 : ['soft', 'bed', 'dread'].includes(cx.kind) ? 1.07 : 1; let best = null; // fast styles hurry the tune a little, calm ones let it breathe
    for (const to of meters) for (const x of [1, 2, 0.5]) {
      const own = (to === h.meter && !(to === 3 && x < 1)) || (h.meter === 3 && to === 6 && x === 0.5) || (h.meter === 6 && to === 3 && x === 2);
      if (!own && to !== 4) continue;
      const even = ((to === 4 ? 4 : 3) * 60 * x) / S, bpm = clamp(Math.round(even / goal), lo, hi), cost = Math.abs(Math.log2(even / bpm / goal)) + (own ? 0 : 0.25) + (x < 1 ? 0.06 + quick : x > 1 ? 0.04 : 0);
      if (!best || cost < best.cost) best = { x, to, bpm, cost };
    }
    return best;
  }
  /** The styles of a category in the order in which they suit a theme; shuffled a little, so that not every song goes the same way. */
  function order(h, style, seed) {
    const r = new RNG(seed, 'turn/' + style);
    return MG.STYLES[style].flavors.map((f, i) => { const { modes } = rulesOf(style, i); return [i, speed(h, style, i).cost + (modes.some((m) => MAJOR.has(m) === MAJOR.has(h.mode)) ? 0 : 0.3) + r.float() * 0.3]; }).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  }
  /** The settings that make a style play this theme. */
  function turn(h, style, flavor) { const v = speed(h, style, flavor); return { theme: (v.x === 0.5 ? '5' : v.x) + String(v.to) + pack(h), bpm: v.bpm }; }

  /** The name of the song with this number in this style. */
  MG.nameOf = (style, flavor, seed) => {
    const st = MG.flavored(style, flavor), i = st.flavorIndex, [a, b] = st.engine === 4 ? MG.NAME_WORDS[style] : MG.CINE.WORDS[MG.CINE.conceptOf(st).words], r = new RNG(seed, st.engine === 4 ? `band/${style}${i}/name` : `cine3/${style === 'cinematic' ? i : style + i}/name`);
    return r.pick(a) + ' ' + r.pick(b);
  };
  MG.THEME = { read, pack, unpack, view, recast, follow, bar, place, ease, singers, from, chordFrom, chordOf, symOf, speed, order, turn, MODE_IDS, bright: (mode) => MAJOR.has(mode) };
})();
