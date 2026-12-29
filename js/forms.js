/* Song forms: which sections a track has, how strong each one is, and how the track opens.
   Both composers ask MG.FORM.plan() for their sections. There are two families of shapes:
   - SONGS are built like released music: short sections (intro, verse, chorus, instrumental, bridge) of 4 to 16 seconds,
     level inside, with clear steps from one to the next;
   - ARCS are one long curve, as in film music.
   A song can also be built like another one (settings.form, see GIVEN): that says where its sections meet, how strong they are and who plays.
   Or somebody puts its sections in an order of their own and says how long they are (settings.order, see ORDER).
   Every choice is drawn in a fixed order, so picking another shape keeps the opening, and the other way round. */
(function () {
  'use strict';
  const MG = (window.MG = window.MG || {});
  const OFFSET = 0.03;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ------------------------------------------------------------------ names (their order is part of the track codes: new ones go at the end)
  const SHAPES = {
    build: 'Steady build', slow: 'Long climb', stairs: 'Step up', late: 'Late bloom', drop: 'Hush, then hit', twopeaks: 'Two peaks',
    wave: 'Waves', arch: 'Rise & fall', bookend: 'Big start & end', pulse: 'Drive & breakdown', flat: 'Steady bed', falling: 'Fade away',
    verse: 'Verse & chorus', front: 'Chorus first', strike: 'Drop & rebuild', speed: 'Full speed', drops: 'Drop after drop', even: 'Even groove', stops: 'Stop & drop',
  };
  const STARTS = { cold: 'Straight in', beat: 'Drums first', riff: 'Riff first', hook: 'Tune first', hit: 'Big hit first', tease: 'Muffled, then open', short: 'Short intro', slow: 'Slow build' };

  // ------------------------------------------------------------------ arcs: [type, intensity, size in 4-bar units, priority (1 = kept even in the shortest cut)]
  const ARCS = {
    build: [['intro', 0.14, 1, 4], ['A', 0.32, 2, 2], ['A', 0.52, 2, 3], ['B', 0.82, 2, 1], ['B', 1, 2, 5], ['outro', 0.24, 1, 6]],
    twopeaks: [['intro', 0.14, 1, 4], ['A', 0.34, 2, 2], ['B', 0.72, 2, 1], ['C', 0.22, 1, 5], ['A', 0.5, 1, 7], ['B', 1, 2, 3], ['outro', 0.22, 1, 6]],
    arch: [['intro', 0.12, 1, 5], ['A', 0.3, 2, 2], ['A', 0.5, 1, 4], ['B', 0.86, 2, 1], ['C', 0.42, 1, 6], ['outro', 0.18, 1, 3]],
    slow: [['intro', 0.1, 1, 4], ['A', 0.26, 2, 2], ['A', 0.42, 2, 3], ['A', 0.6, 1, 6], ['B', 0.84, 2, 1], ['B', 1, 2, 5]],
    flat: [['intro', 0.2, 1, 5], ['A', 0.42, 2, 1], ['A', 0.5, 2, 2], ['C', 0.36, 1, 6], ['A', 0.52, 2, 3], ['outro', 0.2, 1, 4]],
    wave: [['A', 0.3, 1, 3], ['B', 0.66, 2, 1], ['A', 0.36, 1, 4], ['B', 0.82, 2, 2], ['C', 0.3, 1, 6], ['B', 0.96, 2, 5], ['outro', 0.2, 1, 7]],
    drop: [['intro', 0.18, 1, 6], ['A', 0.36, 2, 3], ['A', 0.6, 2, 4], ['C', 0.1, 1, 2], ['B', 1, 2, 1], ['B', 0.94, 2, 5], ['outro', 0.2, 1, 7]],
    falling: [['B', 0.94, 2, 1], ['A', 0.64, 2, 2], ['A', 0.44, 2, 4], ['C', 0.24, 1, 5], ['outro', 0.12, 1, 3]],
    stairs: [['A', 0.2, 1, 4], ['A', 0.34, 1, 2], ['A', 0.5, 2, 5], ['B', 0.66, 2, 3], ['B', 0.82, 2, 6], ['B', 1, 2, 1]],
    late: [['intro', 0.1, 1, 5], ['A', 0.2, 2, 2], ['A', 0.27, 2, 4], ['C', 0.18, 1, 6], ['A', 0.36, 2, 3], ['B', 1, 2, 1]],
    bookend: [['B', 0.88, 1, 2], ['A', 0.36, 2, 4], ['C', 0.24, 1, 6], ['A', 0.54, 2, 3], ['B', 1, 2, 1], ['outro', 0.3, 1, 5]],
    pulse: [['A', 0.5, 2, 2], ['B', 0.72, 2, 1], ['C', 0.3, 1, 3], ['B', 0.78, 2, 4], ['B', 0.88, 2, 5], ['outro', 0.36, 1, 6]],
  };

  // ------------------------------------------------------------------ songs
  // One word per section: the part, how many half sections it lasts, and after the dot its place in line (1 = kept even in the
  // shortest cut). V verse, P build-up, C chorus, X last chorus, I instrumental, B bridge, b short break, O outro; v and i are a
  // verse and an instrumental with half the band left out. The bar | is where long tracks get more chapters, listed after the colon.
  // Z is a pause of two or three seconds for a key line. It takes no half sections, and stays only if the chorus after it does.
  const SONGS = {
    verse: ['V2.2 P1.7 C2.1 i1.4 V2.5 C2.3 | B1.8 C2.6 X2.9 O1.11 : I1 V2 C2', 'C2.3 v1.6 V1.2 C2.1 C2.7 i1.4 C2.5 | B2.9 C2.8 X2.10 O1.11 : i1 V2 C2',
      'v1.6 V1.2 C2.1 i1.4 V2.5 C2.3 C1.10 | b1.8 C2.7 X2.9 O1.11 : I1 V2 C2', 'V2.2 C2.1 I1.4 V1.5 P1.7 C2.3 | B1.8 I1.10 C2.6 X2.9 : i1 V2 C2'],
    front: ['C2.1 V2.2 P1.7 C2.3 i1.4 V1.6 C2.5 | b1.8 C2.9 X2.10 : I1 V2 C2', 'C2.1 v1.5 V1.2 C2.3 I1.4 V2.7 C2.6 | B1.8 C2.9 X2.10 : i1 V2 C2',
      'C2.1 i1.4 V2.2 C2.3 C1.10 v1.7 P1.8 C2.5 | B1.9 X2.6 X1.11 : I1 V2 C2'],
    strike: ['i1.4 I1.5 V1.2 C2.1 i1.6 I2.7 C2.3 | b1.8 C2.9 X2.10 : i1 V1 P1 C2', 'v1.4 V2.2 C2.1 b1.5 I1.6 V1.7 C2.3 | B1.9 C2.8 X2.10 : i1 V2 C2',
      'v1.4 P1.2 C2.1 I1.5 v1.6 P1.7 C2.3 | i1.9 P1.10 X2.8 X1.11 : v1 P1 C2'],
    speed: ['C2.1 I1.2 V1.4 C2.3 b1.5 C2.6 I2.7 V1.9 | C2.8 X2.10 X1.11 : I1 V1 C2', 'I1.2 C2.1 V2.4 C2.3 I1.6 b1.5 C2.7 V1.9 | I1.10 C2.8 X2.11 : V1 I1 C2',
      'V1.2 C2.1 I1.4 V1.6 C2.3 b1.5 P1.8 C2.7 | I1.9 V1.10 X2.11 X1.12 : I1 V1 C2'],
    drops: ['P1.2 C2.1 C1.6 b1.4 V1.7 P1.5 C2.3 C1.9 | B1.8 P1.10 C2.11 X2.12 : b1 V1 P1 C2', 'V1.4 P1.2 C2.1 I1.7 b1.5 P1.6 C2.3 C2.8 | B1.9 P1.10 X2.11 : V1 P1 C2',
      'C2.1 b1.4 P1.2 C2.3 I1.7 V1.6 P1.5 C2.8 | b1.9 P1.10 C2.11 X1.12 : I1 P1 C2'],
    even: ['V2.2 C2.1 V2.3 i1.4 C2.5 | V2.6 C2.7 : I1 V2 C2', 'C2.1 V2.2 C2.3 i1.5 V2.4 | C2.6 V2.7 : i1 C2 V2', 'V2.1 I1.4 C2.2 V2.3 b1.6 | C2.5 V2.7 : I1 V2 C2'],
    stops: ['v1.5 V1.2 P1.3 Z0 C2.1 i1.6 P1.7 Z0 C2.4 | B1.8 P1.10 Z0 C2.9 X1.11 : v1 P1 Z0 C2', 'P1.2 Z0 C2.1 V2.5 P1.4 Z0 C2.3 | b1.8 V1.10 P1.7 Z0 X2.6 X1.11 : I1 P1 Z0 C2',
      'V1.4 P1.2 Z0 C2.1 v1.6 P1.5 Z0 C1.3 I1.9 | B1.8 P1.10 Z0 X2.7 X1.11 : V1 P1 Z0 C2', 'C1.4 V2.2 P1.3 Z0 C2.1 i1.6 P1.7 Z0 C2.5 | b1.8 P1.10 Z0 X2.9 X1.11 : v1 P1 Z0 C2'],
  };
  // before and after a big moment that has to land on an exact second
  const UP_TO = 'V2.2 C2.4 i1.5 V1.3 P1.1 | : V2 C2 I1', AFTER = 'X2.1 C2.2 i1.4 V1.6 C2.3 | b1.5 X2.7 O1.8 : I1 V2 C2';
  const UP_STOP = 'V2.2 P1.6 Z0 C2.4 i1.5 V1.3 P1.1 Z0 | : V2 P1 Z0 C2 I1', AFTER_STOP = 'X2.1 C2.4 i1.5 V1.6 P1.3 Z0 C2.2 | b1.8 P1.9 Z0 X2.7 : I1 P1 Z0 C2';
  const KIND = { V: 'A', v: 'A', P: 'A', I: 'A', i: 'A', J: 'A', C: 'B', X: 'B', B: 'C', b: 'C', O: 'outro', Z: 'C' };
  /** Section names as the listener sees them. */
  const NAMES = { V: 'Verse', v: 'Verse', P: 'Build', I: 'Instrumental', i: 'Instrumental', C: 'Chorus', X: 'Chorus', B: 'Bridge', b: 'Break', O: 'Outro', Z: 'Pause', J: 'Intro', n: 'Intro' };
  // how strong each part is: for scores (0 to 1) and for bands (1 hints, 2 verse, 3 chorus, 4 everything); a pair rises from the first to the second
  const LEVELS = {
    base: { V: [0.58, 2.2], v: [0.44, 1.75], P: [[0.52, 0.8], [2.05, 2.8]], C: [0.92, 3.3], X: [1, 3.85], I: [0.7, 2.55], i: [0.46, 1.9], B: [0.36, 1.35], b: [0.32, 1.2], O: [0.24, 1.05], Z: [0.06, 0.6] },
    speed: { V: [0.74, 2.5], v: [0.62, 2.2], I: [0.82, 2.75], i: [0.6, 2.2], C: [0.94, 3.4], b: [0.42, 1.35], B: [0.46, 1.5] },
    strike: { i: [0.42, 1.8], v: [0.42, 1.7] },
    even: { V: [0.62, 2.15], v: [0.5, 1.8], C: [0.8, 2.8], X: [0.86, 3], I: [0.6, 2.3], i: [0.46, 1.75], b: [0.38, 1.3] },
  };
  // how hard everybody plays in each part; it makes the steps between sections clear even where the same instruments go on
  const TOUCH = { C: 1, X: 1.04, V: 0.84, v: 0.78, I: 0.9, i: 0.78, P: 0.8, B: 0.74, b: 0.7, O: 0.68, Z: 1, beat: 1, riff: 0.95, hook: 0.84, hit: 1, tease: 1, short: 0.76, slow: 0.68, fill: 1 };
  // openings: [seconds they take, the largest share of the track, strength for scores, strength for bands]
  const OPEN = {
    cold: [0, 0], beat: [6, 0.2, 0.86, 2.9], riff: [6.5, 0.2, 0.68, 2.6], hook: [7, 0.2, 0.5, 1.9], hit: [2.4, 0.2, 1, 3.8], tease: [7.5, 0.2, 0.74, 2.7],
    short: [5.5, 0.18, [0.22, 0.42], [1.35, 1.9]], slow: [13, 0.24, [0.12, 0.42], [0.9, 1.95]], fill: [0, 1, 0.8, 2.6],
  };
  // Which shapes and openings suit a kind of music; a name that is listed twice comes up twice as often.
  const W = (s) => s.split(' ');
  const KINDS = {
    // fast music never waits: strong verses, short ways into the first chorus
    rush: { shapes: W('speed speed front strike drops verse'), starts: W('cold cold cold riff riff beat beat hit'),
      levels: { V: [0.74, 2.6], v: [0.6, 2.2], I: [0.84, 2.85], i: [0.6, 2.25], P: [[0.64, 0.88], [2.45, 3]], b: [0.4, 1.35], B: [0.46, 1.5] }, open: { riff: [0.8, 2.9], beat: [0.9, 3.05] },
      songs: {
        verse: ['V1.2 C2.1 i1.4 V2.5 C2.3 | B1.8 I1.10 C2.6 X2.9 : I1 V2 C2', 'C2.1 v1.6 V1.2 C2.3 I1.4 C2.5 | b1.9 P1.10 C2.8 X2.11 : i1 V2 C2', 'I1.2 C2.1 V2.4 C2.3 i1.5 P1.7 C2.6 | b1.9 I1.10 X2.8 X1.11 : I1 V2 C2'],
        strike: ['i1.2 C2.1 I1.5 V1.4 C2.3 b1.6 P1.7 | C2.8 X2.10 : i1 V1 P1 C2', 'P1.2 C2.1 v1.4 I1.5 V1.6 C2.3 | B1.9 P1.10 C2.8 X2.11 : i1 V2 C2', 'v1.2 C2.1 I1.4 b1.6 P1.5 C2.3 | i1.9 V1.10 C2.8 X2.11 : v1 P1 C2'],
        drops: ['P1.2 C2.1 C1.6 b1.4 V1.7 P1.5 C2.3 C1.9 | B1.8 P1.10 C2.11 X2.12 : b1 V1 P1 C2', 'V1.2 C2.1 I1.7 b1.4 P1.5 C2.3 C2.8 | B1.9 P1.10 X2.11 : V1 P1 C2', 'C2.1 b1.4 P1.2 C2.3 I1.7 V1.6 P1.5 C2.8 | b1.9 P1.10 C2.11 X1.12 : I1 P1 C2'],
      } },
    dance: { shapes: W('drops drops front verse speed'), starts: W('beat beat riff cold cold hook tease tease hit') },
    pop: { shapes: W('verse verse front strike'), starts: W('cold cold riff hook beat hit short') },
    groove: { shapes: W('verse verse even front strike'), starts: W('cold cold beat riff riff hook hit') },
    bed: { shapes: W('even even verse flat'), starts: W('cold cold riff hook short') },
    soft: { shapes: W('verse verse even front build arch twopeaks'), starts: W('cold cold hook hook short') },
    score: { shapes: W('verse verse front strike even build twopeaks stairs'), starts: W('cold cold hook hook riff short slow') },
    epic: { shapes: W('strike front verse speed drop stairs'), starts: W('hit cold cold riff beat') },
    dread: { shapes: W('own own own verse strike even'), starts: W('short slow cold cold riff') }, // own: one of the style's own arcs
    // the montage that opens an interview: a thin bed under the voices, a build, silence for the key line, then the drop
    tease: { fill: false, shapes: W('stops stops stops stops stops stops strike'), starts: W('cold cold cold hit riff short'),
      levels: { V: [0.5, 2.1], v: [0.4, 1.75], P: [[0.5, 0.94], [2, 3.1]], C: [0.9, 3.35], X: [1, 3.85], I: [0.62, 2.35], i: [0.44, 1.8], B: [0.32, 1.3], b: [0.32, 1.2] }, open: { riff: [0.55, 2.3], short: [[0.24, 0.42], [1.35, 1.85]] } },
  };

  // ------------------------------------------------------------------ helpers
  const read = (txt) => txt.trim().split(/\s+/).filter(Boolean).map((w) => ({ tag: w[0], size: +w[1], p: +(w.split('.')[1] || 0) }));
  const parsed = new Map();
  /** The parts of a song that fill exactly n half sections, in playing order. */
  function fillOut(txt, n) {
    if (!parsed.has(txt)) { const [body, more] = txt.split(':'), [a, b] = body.split('|'); parsed.set(txt, { a: read(a), b: read(b || ''), more: read(more || '') }); }
    const { a, b, more } = parsed.get(txt), list = a.map((x) => Object.assign({}, x)), room = a.concat(b).reduce((s, x) => s + x.size, 0), chapter = more.reduce((s, x) => s + x.size, 0);
    for (let k = 0; chapter && room + k * chapter < n; k++) more.forEach((x, i) => list.push(Object.assign({}, x, { p: 100 + k * 10 + (more.length - i) })));
    b.forEach((x) => list.push(Object.assign({}, x)));
    let left = n;
    for (const x of list.map((q, i) => Object.assign(q, { i, u: 0 })).sort((p, q) => p.p - q.p || p.i - q.i)) { x.u = Math.min(x.size, left); left -= x.u; }
    const out = list.sort((p, q) => p.i - q.i).filter((x) => x.u || x.tag === 'Z'), end = out.filter((x) => x.u).pop();
    if (left > 0 && end) end.u += left;
    return out;
  }
  const pair = (x) => (Array.isArray(x) ? x : [x, x]);
  function section(tag, bars, shape, kind) {
    const L = (kind && kind.levels && kind.levels[tag]) || (LEVELS[shape] && LEVELS[shape][tag]) || LEVELS.base[tag], [I, I1] = pair(L[0]), [lv, lv1] = pair(L[1]);
    return { type: KIND[tag], tag, bars, I, I1, lv, lv1, flat: true, out: '' };
  }
  function opening(way, bars, kind) {
    const [a, b] = (kind && kind.open && kind.open[way]) || OPEN[way].slice(2), [I, I1] = pair(a), [lv, lv1] = pair(b);
    return { type: 'intro', tag: 'intro', way, bars, I, I1, lv, lv1, flat: true, out: '' };
  }
  /** How many bars an opening takes; 0 if the track is too short for it. */
  function openBars(way, barSec, total) {
    const [want, share] = OPEN[way];
    if (!want) return 0;
    let k = Math.pow(2, clamp(Math.round(Math.log2(want / barSec)), 0, 3));
    while (k > 1 && k * barSec > share * total) k /= 2;
    return k * barSec > share * total + 0.4 ? 0 : k;
  }

  // ------------------------------------------------------------------ building a form
  /** The classic way: one curve, cut or stretched to the number of bars. */
  function arc(name, bars) {
    const n4 = Math.floor(bars / 4), rest = bars % 4;
    if (n4 < 1) return [{ type: 'B', bars, I: 0.7, I0: 0.4 }];
    if (n4 === 1) return rest >= 2 ? [{ type: 'A', bars: rest, I: 0.35 }, { type: 'B', bars: 4, I: 0.85 }] : [{ type: 'B', bars, I: 0.85, I0: 0.35 }];
    const list = ARCS[name].map((a, i) => ({ type: a[0], I: a[1], w: a[2], p: a[3], i, u: 0 }));
    // long pieces get more chapters before the last climax, each one a little different in size and strength
    let size = list.reduce((s, a) => s + a.w, 0), k = 0;
    while (size < n4) {
      const flat = name === 'flat' || name === 'falling';
      const at = flat ? list.length - 1 : list.map((a) => a.type).lastIndexOf('B');
      const more = flat ? [{ type: 'C', I: 0.32, w: 1, p: 8 + k, u: 0 }, { type: 'A', I: name === 'flat' ? 0.5 + 0.04 * (k % 2) : 0.36, w: 2, p: 8 + k, u: 0 }, { type: 'A', I: name === 'flat' ? 0.46 : 0.28, w: 2, p: 8 + k, u: 0 }] : [{ type: 'C', I: 0.24 + 0.06 * (k % 2), w: 1 }, { type: 'A', I: 0.42 + 0.06 * k, w: 2 }, { type: 'B', I: 0.74 + 0.04 * k, w: 2 }].map((x) => Object.assign(x, { p: 8 + k, u: 0 }));
      list.splice(at, 0, ...more);
      size += 5; k++;
    }
    list.forEach((a, i) => { a.i = i; });
    const kept = list.slice().sort((a, b) => a.p - b.p || a.i - b.i).slice(0, n4);
    kept.forEach((a) => { a.u = 1; });
    let left = n4 - kept.length;
    for (const a of kept.slice().sort((x, y) => x.p - y.p)) while (left > 0 && a.u < a.w) { a.u++; left--; }
    for (let g = 0; left > 0; g++, left--) kept[g % kept.length].u++;
    const secs = kept.sort((a, b) => a.i - b.i).map((a) => ({ type: a.type, bars: a.u * 4, I: a.I }));
    if (rest) {
      if (secs[0].type === 'intro') secs[0].bars += rest;
      else if (rest >= 2) secs.unshift({ type: 'intro', bars: rest, I: 0.16 });
      else secs[0].bars += rest;
    }
    return secs;
  }
  /** The same with an opening of an exact length (0 = none). */
  function arcWith(name, bars, introBars, introI) {
    let extra = 0;
    let list = arc(name, bars - introBars).filter((x) => (x.type === 'intro' ? ((extra += x.bars), false) : true));
    if (!list.length) list = [{ type: 'B', bars: 0, I: 0.8 }];
    list[0].bars += extra;
    if (introBars > 0) list.unshift({ type: 'intro', bars: introBars, I: introI });
    return list;
  }
  /** Bars for a song whose big moment must land on an exact second (settings.hit): the tempo gives way a little. */
  function pinned(s, beats, wantTail) {
    if (!(s.hit >= 3) || s.hit > s.duration - 4) return null;
    const D = s.duration - OFFSET, hit = s.hit - OFFSET, bar0 = (beats * 60) / s.bpm, pre = Math.max(1, Math.round(hit / bar0)), barSec = hit / pre, post = Math.max(1, Math.floor((D - hit - Math.min(wantTail, 1.4)) / barSec));
    return { bars: pre + post, pre, post, barSec, bpm: (beats * 60) / barSec, tail: D - (pre + post) * barSec };
  }
  /** The speed at which a bar begins exactly at second t: how many bars come before it and how long each is. bar0: a bar as it is by itself.
      null where the song would have to play much faster or slower for that, which happens only in its first bars. */
  function lock(t, bar0) { const pre = Math.max(1, Math.round((t - OFFSET) / bar0)), barSec = (t - OFFSET) / pre; return barSec > bar0 * 0.83 && barSec < bar0 * 1.2 ? { pre, barSec } : null; }
  /** Bars for a song of n sections in which one begins on an exact second (order.pin); edge: that this isn't its big moment. */
  function locked(pin, s, beats, wantTail, n) {
    const D = s.duration - OFFSET, g = pin && pin.i > 0 && pin.i < n && lock(pin.t, (beats * 60) / s.bpm); if (!g) return null;
    const { pre, barSec } = g, post = Math.floor((D - pre * barSec - Math.min(wantTail, 1.4)) / barSec);
    return pre >= pin.i && post >= n - pin.i ? { bars: pre + post, pre, post, barSec, bpm: (beats * 60) / barSec, tail: D - (pre + post) * barSec, edge: true } : null;
  }
  /** One curve around a big moment. */
  function arcAround(pre, post) {
    const list = [];
    let n = pre;
    if (n >= 12) { list.push({ type: 'intro', bars: 4, I: 0.14 }); n -= 4; } else if (n >= 5) { const k = n % 4 || 2; list.push({ type: 'intro', bars: k, I: 0.16 }); n -= k; }
    const parts = []; while (n > 0) { const k = n > 11 ? 8 : n > 8 ? n - 4 : n; parts.push(k); n -= k; }
    parts.forEach((k, i) => list.push({ type: 'A', bars: k, I: 0.32 + (0.3 * (i + 1)) / parts.length }));
    let m = post;
    const out = m >= 12 ? 4 : m >= 7 ? 2 : 0; m -= out;
    if (m <= 11) list.push({ type: 'B', bars: m, I: 1 });
    else { list.push({ type: 'B', bars: 8, I: 1 }); m -= 8; if (m > 11) { list.push({ type: 'C', bars: 4, I: 0.3 }); m -= 4; } while (m > 0) { const k = m > 11 ? 8 : m; list.push({ type: 'B', bars: k, I: 0.92 }); m -= k; } }
    if (out) list.push({ type: 'outro', bars: out, I: 0.22 });
    return list;
  }
  /** The parts that fit into these bars, with as many pauses as there is room for: first the ones before the choruses that matter most. */
  function castOf(txt, bars, half, where, gap) {
    for (let k = /Z/.test(txt) ? gap.most : 0; k > 0; k--) {
      const n = Math.floor((bars - k * gap.bars) / half); if (n < (where === 'before' ? 1 : 2)) continue;
      const all = fillOut(txt, n).filter((x, i, l) => x.tag !== 'Z' || (i && (l[i + 1] ? 'CX'.includes(l[i + 1].tag) : where === 'before')));
      const stops = all.map((x, i) => [x, all[i + 1] ? all[i + 1].p : 0]).filter(([x]) => x.tag === 'Z').sort((a, b) => a[1] - b[1]).slice(0, k).map(([x]) => x);
      if (stops.length === k) return { n, words: all.filter((x) => x.tag !== 'Z' || stops.includes(x)), gone: k * gap.bars };
    }
    const n = Math.floor(bars / half), few = gap ? Math.floor((bars - gap.bars) / half) : 0;
    if (/Z/.test(txt) && !where && few >= 2) return { n: few, words: [{ tag: 'P', u: 1 }, { tag: 'Z', u: 0 }, { tag: 'C', u: few - 1 }], gone: gap.bars }; // the shortest cut still stops once
    return { n, words: n ? fillOut(txt, n).filter((x) => x.tag !== 'Z') : [{ tag: where === 'before' ? 'P' : where ? 'X' : 'C', u: 1, all: true }], gone: 0 };
  }
  /** Turns the words of a song into sections of whole bars. where: '' a whole song, 'before' or 'after' a pinned big moment.
      Bars left over lengthen a passage that leads into a chorus. gap: {bars: length of a pause, most: how many}. */
  function songOf(txt, shape, bars, half, where, kind, gap) {
    const { n, words, gone } = castOf(txt, bars, half, where, gap), rest = bars - gone - n * half, last = words[words.length - 1];
    if (words[0].all) return [section(words[0].tag, bars, shape, kind)];
    if (where !== 'before' && (where || shape !== 'even') && !'CXO'.includes(last.tag)) { // a short cut still ends on a chorus
      const long = words.filter((x) => x.tag === 'C' && x.u > 1).pop();
      if (long) { long.u--; words.push({ tag: 'C', u: 1 }); } else words.unshift(words.pop());
    }
    if (!where) { const end = words.filter((x) => x.tag === 'C' || x.tag === 'X').pop(); if (end) end.tag = 'X'; }
    const list = words.map((x) => section(x.tag, x.tag === 'Z' ? gap.bars : x.u * half, shape, kind));
    if (where === 'before') list.forEach((x) => { if (x.tag === 'C') { x.I = x.I1 = 0.78; x.lv = x.lv1 = 2.85; } }); // nothing before the big moment is as big
    if (rest) {
      const lead = list.filter((x, i) => (i < list.length - 1 || where === 'before') && 'bBPiI'.includes(x.tag)).reduce((a, x) => (a && a.bars < x.bars ? a : x), null); // the shortest one, or else the last
      if (lead) lead.bars += rest;
      else if (list.length < 3 && rest >= 2 && !where) list.unshift(section('V', rest, shape, kind));
      else list[list.length - 1].bars += rest;
    }
    return list;
  }

  // ------------------------------------------------------------------ a song built like another one (settings.form)
  // Two characters for the length it was taken from (seconds), then six for each section: its letter (as in SONGS; n is the
  // opening and J a second one), where it starts (two, in 1/1000 of the length), how loud its beginning and its end are (one
  // each, 0 to z), and who is silent (0 to v: drums 1, bass 2, chords 4, melody 8, extras 16; v = the song decides). All in base 36.
  const GIVEN = /^[0-9a-z]{2}(?:[nJVvPIiCXBbOZ][0-9a-z]{4}[0-9a-v]){1,40}$/, GROUPS = ['drums', 'bass', 'chords', 'melody', 'extras'], SILENT = ['drums core', 'bass', 'chords', 'tune', 'extras'];
  const b36 = (x, n) => Math.round(clamp(x, 0, 36 ** n - 1)).toString(36).padStart(n, '0');
  const maskOf = (off) => (off && off.length < 5 ? GROUPS.reduce((m, p, i) => m | (off.includes(p) ? 1 << i : 0), 0) : 31).toString(32), silentIn = (mask) => (mask === 31 ? null : GROUPS.filter((p, k) => mask & (1 << k)));
  const lvOf = (I) => clamp(1.05 + 3.4 * (I - 0.24), 0.8, 3.85); // the same strength for a band
  /** {seconds, secs: [{tag, a (where it starts, 0 to 1), f, b (level at its beginning and end, 0 to 1), off (list of silent groups) or null}]} as text. */
  const pack = ({ seconds, secs }) => b36(seconds, 2) + secs.map((s) => s.tag + b36(s.a * 1000, 2) + b36(s.f * 35, 1) + b36(s.b * 35, 1) + maskOf(s.off)).join('');
  function unpack(text) {
    if (typeof text !== 'string' || !GIVEN.test(text)) return null;
    const secs = [];
    for (let i = 2; i < text.length; i += 6) {
      const mask = parseInt(text[i + 5], 32), a = Math.min(1, parseInt(text.slice(i + 1, i + 3), 36) / 1000), l = secs[secs.length - 1];
      if (l && a <= l.a + 0.002) continue;
      secs.push({ tag: text[i], a: l ? a : 0, f: parseInt(text[i + 3], 36) / 35, b: parseInt(text[i + 4], 36) / 35, off: silentIn(mask) });
    }
    return { seconds: Math.max(5, parseInt(text.slice(0, 2), 36)), secs };
  }
  const chorus = (x) => x.tag === 'C' || x.tag === 'X';
  /** The section that everything leads to: the loudest chorus, and of two that are equal the later one. */
  const topOf = (list) => list.reduce((m, x, i) => (chorus(x) && (m < 0 || x.f + x.b >= list[m].f + list[m].b - 0.08) ? i : m), -1);
  /** The sections of a given song that belong into this many seconds, each with its length: short tracks leave some out, long ones play some twice. */
  function sized(secs, natural, total) {
    let list = secs.map((x, i) => Object.assign({ i, len: ((secs[i + 1] ? secs[i + 1].a : 1) - x.a) * natural }, x));
    const sum = () => list.reduce((s, x) => s + x.len, 0), most = (total * 1.12) / clamp(total / 60, 0.5, 1); // short tracks also have shorter sections
    if (sum() > most) {
      const top = topOf(list), first = (f) => list.findIndex(f), v1 = first((x) => 'Vv'.includes(x.tag)), i1 = first((x) => 'Ii'.includes(x.tag)), c1 = first(chorus), last = list.length - 1;
      list.forEach((x, i) => {
        const p = list[i - 1], again = p && p.tag === x.tag ? 18 : 0;
        x.p = i === top ? 100 : i === v1 || (v1 < 0 && i === i1) ? 92 : i === c1 ? 85 : x.tag === 'n' ? 70 : i === last ? 60 : x.tag === 'P' ? 50 : x.tag === 'B' ? 45 : chorus(x) ? 40 - again - i * 0.1 : i === i1 ? 38 : x.tag === 'b' ? 35 : 'Vv'.includes(x.tag) ? 30 - again : x.tag === 'J' ? 25 : 22 - again;
      });
      list.forEach((x, i) => { if (x.tag === 'Z') x.p = list[i + 1] ? list[i + 1].p - 0.05 : 0; }); // a pause belongs to what it leads to
      while (list.length > 1 && sum() > most) list.splice(list.reduce((m, x, i) => (x.p <= list[m].p ? i : m), 0), 1);
    } else if (list.length > 2) {
      const at = topOf(list) > 0 ? topOf(list) : list.length - 1, from = list.findIndex((x) => x.tag !== 'n' && x.tag !== 'J'), body = list.slice(from, at); // everything between the opening and the top
      for (let n = 0; n < 9 && body.length && list.length + body.length <= 40 && sum() + body.reduce((s, x) => s + x.len, 0) < total * 1.12 && sum() < total * 0.74; n++) list.splice(at + n * body.length, 0, ...body.map((x) => Object.assign({}, x)));
    }
    const k = total / sum(); let a = 0;
    return list.map((x) => { const y = Object.assign({}, x, { a, len: x.len * k }); a += y.len; return y; });
  }
  /** Puts the borders of these sections (starts in seconds) on whole bars, as near as possible, with whole phrases where that is possible. */
  function onBars(list, bars, barSec) {
    const n = list.length, small = barSec < 2.3 ? 2 : 1, least = list.map((x) => (x.tag === 'Z' ? 1 : small)), T = list.map((x) => x.a / barSec), cost = [], from = [];
    if (least.reduce((a, b) => a + b, 0) > bars) return null;
    const phrase = (len, i) => { const x = list[i], f = x.tag === 'Z' ? 0 : i === n - 1 || x.tag === 'n' ? 0.3 : 1; return f * (len % 4 === 0 ? 0 : len % 2 === 0 ? 0.35 : 1); };
    const reach = Math.ceil(8 / barSec); let ends = [0]; cost[0] = { 0: 0 };
    for (let i = 1; i <= n; i++) { // cost[i][z]: the first i sections end at bar z, at most 8 seconds from where they should
      cost[i] = {}; from[i] = {}; const now = [];
      for (let z = i === n ? bars : Math.max(1, Math.round(T[i]) - reach); z <= (i === n ? bars : Math.min(bars, Math.round(T[i]) + reach)); z++) {
        const d = i === n ? 0 : ((z - T[i]) * barSec) / 2; let best = Infinity;
        for (const a of ends) { if (z - a < least[i - 1]) continue; const c = cost[i - 1][a] + phrase(z - a, i - 1) + 0.7 * d * d; if (c < best) { best = c; from[i][z] = a; } }
        if (best < Infinity) { cost[i][z] = best; now.push(z); }
      }
      ends = now;
    }
    if (cost[n][bars] == null) return null;
    const out = []; for (let i = n, z = bars; i > 0; i--) { const a = from[i][z]; out.unshift(z - a); z = a; }
    return { lens: out, cost: cost[n][bars] };
  }
  /** The number of whole bars, near the speed that was asked for, on which these sections (they fill total seconds) sit best. */
  function bestBars(list, total, tail, bar0) {
    let best = null; const usual = Math.max(1, Math.round((total - tail) / bar0));
    for (let n = Math.max(1, Math.floor((total - tail) / bar0 / 1.04)); n <= Math.ceil((total - tail) / bar0 / 0.96); n++) {
      const barSec = (total - tail) / n, off = Math.abs(Math.log(barSec / bar0)); if (off > 0.045 && n !== usual) continue;
      const p = onBars(list, n, barSec), cost = p && p.cost + off * 40; if (p && (!best || cost < best.cost)) best = { lens: p.lens, cost, bars: n, barSec };
    }
    return best;
  }
  /** Does a given song die away, or go out without drums? Then it gets no final hit, unless somebody asks for one. */
  function dies(s) {
    const order = readOrder(s.order), end = order && order[order.length - 1];
    if (order) return /[0-9a-v]/.test(end.look[2]) ? parseInt(end.look[1], 36) / 35 < 0.6 || (silentIn(parseInt(end.look[2], 32)) || []).includes('drums') : 'bBZnJ'.includes(end.tag);
    const src = unpack(s.form); if (!src) return false;
    const list = sized(src.secs, src.seconds, s.duration - OFFSET), x = list[list.length - 1], loud = Math.max(0.05, ...list.map((y) => Math.max(y.f, y.b)));
    return x.b < loud * 0.6 || (!!x.off && x.off.includes('drums'));
  }
  /** How well a given form sits on whole bars at a speed (0 is perfect). */
  function fit(form, seconds, bpm, beats = 4) {
    const src = unpack(form); if (!src) return 0;
    const best = bestBars(sized(src.secs, src.seconds, seconds - OFFSET), seconds - OFFSET, Math.min(2.4, seconds * 0.2), (beats * 60) / bpm);
    return best ? best.cost : 1e3;
  }
  /** A section from how loud its beginning and its end are (0 to 1) and who is silent in it (null: the song decides). */
  function byEar(tag, f, b, off, bars, barSec) {
    const I = (v) => clamp(0.1 + 0.9 * v, 0.06, 1), plays = (p) => !off || !off.includes(p), sec = { type: KIND[tag], tag, bars, I: I(f), I1: I(b), lv: lvOf(I(f)), lv1: lvOf(I(b)), flat: true, out: '', touch: clamp(0.6 + 0.42 * ((I(f) + I(b)) / 2), 0.6, 1.02), box: tag + b36(f * 35, 1) + b36(b * 35, 1) + maskOf(off) };
    if (off && tag !== 'Z') { sec.set = true; sec.out = GROUPS.map((p, k) => (plays(p) ? '' : SILENT[k])).filter(Boolean).join(' '); }
    if (tag !== 'n') return sec;
    const way = (off ? (plays('melody') ? 'hook' : plays('drums') && !plays('bass') && !plays('chords') ? 'beat' : null) : null) || (f > 0.62 ? 'riff' : bars * barSec > 10 && f < 0.5 ? 'slow' : 'short');
    return Object.assign(sec, { type: 'intro', tag: 'intro', way });
  }
  /** The form of a song that is built like a given one. Its speed gives way by up to 4 percent, so that the sections fall on whole bars. */
  function given(o, thin, sub) {
    const { settings: s, beats } = o, src = unpack(s.form), D = s.duration - OFFSET, bar0 = (beats * 60) / s.bpm, kind = KINDS[o.kind] || KINDS.pop, asked = STARTS[s.start] ? s.start : null;
    let secs = src.secs, natural = src.seconds;
    // another opening than the one it came with
    const cut = (len) => { const old = secs[0].tag === 'n' && secs.length > 1 ? secs[1].a : 0, k = (1 - old) * natural; secs = secs.slice(old ? 1 : 0).map((x) => Object.assign({}, x, { a: (len + (x.a - old) * natural) / (len + k) })); natural = len + k; };
    const exact = Number.isFinite(s.intro) && s.intro >= 0 ? s.intro : null, open = secs[0].tag === 'n' && secs.length > 1 ? secs[0] : null;
    if (exact === 0 || (asked === 'cold' && !exact)) cut(0);
    else if (asked || exact) { const len = exact || (open && secs[1].a * natural) || (OPEN[asked || 'short'][0] || 6); cut(len); secs = [Object.assign({ f: 0.6, b: 0.6, off: null }, open, { tag: 'n', a: 0, way: asked || null }, asked ? { off: null } : null)].concat(secs); }
    let list = sized(secs, natural, D), hit = pinned(s, beats, o.wantTail), top = topOf(list), best = null;
    if (hit && top < 1) { top = list.reduce((m, x, i) => (i && (!m || x.f + x.b > list[m].f + list[m].b) ? i : m), 0); if (!top) hit = null; }
    while (!best) {
      if (hit) { // before and after the big moment
        const mid = list[top].a, A = list.slice(0, top).map((x) => Object.assign({}, x, { a: (x.a / mid) * (hit.pre * hit.barSec) })), Z = list.slice(top).map((x) => Object.assign({}, x, { a: ((x.a - mid) / (D - mid)) * (hit.post * hit.barSec) })), p = onBars(A, hit.pre, hit.barSec), q = onBars(Z, hit.post, hit.barSec);
        if (p && q) best = Object.assign({ lens: p.lens.concat(q.lens) }, hit);
      } else { best = bestBars(list, D, o.wantTail, bar0); if (best) Object.assign(best, { bpm: (beats * 60) / best.barSec, tail: D - best.bars * best.barSec }); }
      if (best) break;
      // too many sections for so few bars: the shortest one goes, but never the one that everything leads to
      if (list.length < 2) { best = hit ? Object.assign({ lens: [hit.bars] }, hit) : { lens: [Math.max(1, o.bars)], bars: Math.max(1, o.bars), barSec: o.barSec, bpm: (beats * 60) / o.barSec, tail: D - Math.max(1, o.bars) * o.barSec }; break; }
      const side = hit ? (onBars(list.slice(0, top).map((x) => Object.assign({}, x, { a: (x.a / list[top].a) * hit.pre * hit.barSec })), hit.pre, hit.barSec) ? 1 : -1) : 0;
      let gone = -1; list.forEach((x, i) => { if (i !== top && (!side || (side < 0 ? i < top : i > top)) && (gone < 0 || x.len < list[gone].len)) gone = i; });
      if (gone < 0 || (hit && top === 1 && gone === 0)) { hit = null; continue; }
      list.splice(gone, 1); if (gone < top) top--;
      const k = D / list.reduce((a, x) => a + x.len, 0); let a = 0; list.forEach((x) => { x.len *= k; x.a = a; a += x.len; });
    }
    const loud = Math.max(0.05, ...list.map((x) => Math.max(x.f, x.b))), lastC = list.reduce((m, x, i) => (chorus(x) ? i : m), -1);
    const out = list.map((x, i) => {
      const f = x.f / loud, b = x.b / loud, bars = best.lens[i];
      const tag = x.tag === 'n' && i ? 'J' : x.tag === 'V' && f + b < 0.9 ? 'v' : 'Ii'.includes(x.tag) ? (f + b < 1.1 ? 'i' : 'I') : i === lastC && f + b > 1.7 ? 'X' : x.tag === 'X' ? 'C' : x.tag;
      if (tag === 'n' && x.way) return Object.assign(opening(x.way, bars, kind), { touch: undefined });
      return Object.assign(byEar(tag, f, b, x.off, bars, best.barSec), { peak: i === top });
    });
    const { lens, cost, pre, post, ...time } = best;
    return Object.assign({ shape: null, start: out[0].type === 'intro' ? out[0].way : 'cold', list: dressUp(out, thin, sub), introBars: null }, time, hit ? { pre, post } : null);
  }

  // ------------------------------------------------------------------ sections in an order that somebody chose (settings.order)
  // Seven characters for each section: its letter (as in SONGS and GIVEN), its look (three), and how long it is (three: tenths of a
  // second times two, and one more if somebody chose that length). All in base 36. The look keeps what a section was in the song
  // it comes from, so that it stays the same wherever it is moved. Its last character says how to read it:
  //   y  a part of a song, as strong as the style makes it; the first character is 1 for the big moment, 2 for a chorus that stays below it
  //   x  a part of one long curve: the first two are its strength in 1/1000
  //   w  an opening: the first is its kind (WAYS)
  //   0 to v  as in GIVEN: how loud it begins, how loud it ends, and who is silent
  // At the end there can be a T: one section begins on an exact second. Which one (two) and when (four, in 1/1000 of a second).
  const ORDER = /^((?:[nJVvPIiCXBbOZ][0-9a-z]{2}[0-9a-y][0-9a-z]{3}){1,40})(T[0-9a-z]{6})?$/, WAYS = W('beat riff hook hit tease short slow fill'), OF_ARC = { intro: 'n', A: 'V', B: 'C', C: 'b', outro: 'O' };
  /** [{tag, look, len (seconds), set (somebody chose that length)}] in playing order, with pin: {i, t} if section i begins at second t; null if it isn't one. */
  function readOrder(text) {
    const m = typeof text === 'string' && ORDER.exec(text); if (!m) return null;
    const list = m[1].match(/.{7}/g).map((x) => { const n = parseInt(x.slice(4), 36); return { tag: x[0], look: x.slice(1, 4), len: Math.max(1, n >> 1) / 10, set: !!(n & 1) }; });
    if (m[2]) list.pin = { i: parseInt(m[2].slice(1, 3), 36), t: parseInt(m[2].slice(3), 36) / 1000 };
    return list;
  }
  /** An order without its exact second. */
  const loose = (text) => (text ? text.replace(/T.*$/, '') : text);
  const writeOrder = (list, pin) => list.slice(0, 40).map((x) => x.tag + x.look + b36(Math.round(clamp(x.len, 0.1, 999) * 10) * 2 + (x.set ? 1 : 0), 3)).join('') + (list.length && pin ? 'T' + b36(pin.i, 2) + b36(Math.round(pin.t * 1000), 4) : '') || null;
  /** The letter and the look of a section of any song. */
  const boxOf = (s) => s.box || (!s.flat ? OF_ARC[s.type] + b36(s.I * 1000, 2) + 'x' : s.way ? 'n' + WAYS.indexOf(s.way) + '0w' : s.tag + (s.peak ? 1 : s.tag === 'C' && s.I === 0.78 ? 2 : 0) + '0y');
  /** The last chorus is the biggest one, whichever that is now. With a big moment on an exact second (pinned) the one that lands there keeps its rank. */
  function crown(list, pinned) {
    const all = list.filter((x) => 'CX'.includes(x.tag) && x.look[2] === 'y'), big = Math.max(1, all.filter((x) => x.tag === 'X').length);
    if (!pinned) all.forEach((x, i) => { x.tag = i >= all.length - big ? 'X' : 'C'; x.look = (i === all.length - 1 ? '1' : '0') + '0y'; });
    return list;
  }
  /** Shares out n bars. parts: [{want (bars), set, tag}]. A length that somebody chose stays, a pause stays short, and the others
      share the rest, in whole phrases where that is possible. Gives {bars: [...], over: how many bars are too many, below 0: left}. */
  function deal(parts, n) {
    const own = parts.map((x) => Math.max(1, Math.round(x.want))), sum = (l) => l.reduce((a, b) => a + b, 0), firm = parts.map((x) => !!x.set || x.tag === 'Z');
    if (sum(own) === n) return { bars: own, over: 0 };
    const free = parts.map((x, i) => i).filter((i) => !firm[i]), rest = n - sum(own.filter((x, i) => firm[i]));
    if (rest < free.length || (!free.length && rest)) return { bars: own.map((x, i) => (firm[i] ? x : 1)), over: free.length - rest };
    const k = rest / sum(free.map((i) => Math.max(1, parts[i].want))), far = k < 0.5 || k > 2, from = []; let best = [0];
    free.forEach((i, j) => { // best[z]: the least it costs when the first ones take z bars
      const want = Math.max(1, parts[i].want) * (far ? k : 1), soft = 'bBPIinJO'.includes(parts[i].tag) ? 0.65 : 1, now = [], back = (from[j] = []);
      for (let len = 1; len <= Math.min(rest, Math.ceil(want * 3) + 8); len++) {
        const c = !far && len === own[i] ? 0 : soft * ((len === 1 ? 2 : len % 4 === 0 ? 0 : len % 2 === 0 ? 0.35 : 1) + 4 * Math.log(len / want) ** 2);
        best.forEach((b, z) => { const y = z + len; if (y <= rest && !(now[y] <= b + c)) { now[y] = b + c; back[y] = len; } });
      }
      best = now;
    });
    const bars = own.slice(); let z = rest;
    for (let j = free.length - 1; j >= 0; j--) { bars[free[j]] = from[j][z]; z -= from[j][z]; }
    return { bars, over: 0 };
  }
  /** The form of a song whose sections somebody put in order. own: the shape it would have by itself. */
  function ordered(o, order, own, thin, sub) {
    const { settings: s, beats } = o, D = s.duration - OFFSET, kind = KINDS[o.kind] || KINDS.pop, asked = STARTS[s.start] ? s.start : null, exact = Number.isFinite(s.intro) && s.intro >= 0 ? s.intro : null;
    let list = order.map((x) => Object.assign({}, x)), hit = pinned(s, beats, o.wantTail), top = -1, lens = null, pin = hit || !order.pin ? null : Object.assign({}, order.pin), edge = null;
    // another opening than the one in the order
    const lead = list[0].tag === 'n' ? list[0] : null;
    if (exact === 0 || (asked === 'cold' && !exact)) { if (lead && list.length > 1) { list.shift(); if (pin) pin.i--; } } else if (asked || exact) {
      const x = { tag: 'n', look: asked && asked !== 'cold' ? WAYS.indexOf(asked) + '0w' : lead ? lead.look : '50w', len: exact || (lead && !asked ? lead.len : OPEN[asked][0]), set: !!exact };
      if (lead) list[0] = x; else { list.unshift(x); if (pin) pin.i++; }
    }
    while (!lens) {
      if (!hit) crown(list);
      const kinds = list.map((x) => ('CX'.includes(x.tag) ? x.look[2] : '')), last = kinds.reduce((m, x, i) => (x ? i : m), -1), heard = list.map((x) => ({ tag: x.tag, f: parseInt(x.look[0], 36) / 35, b: parseInt(x.look[1], 36) / 35 }));
      const loudest = last >= 0 && kinds.every((x) => !x || /[0-9a-v]/.test(x)) ? topOf(heard) : last, marked = list.findIndex((x) => x.look[0] === '1' && x.look[2] === 'y');
      top = !hit ? loudest : marked >= 0 ? marked : kinds.includes('x') ? kinds.indexOf('x') : loudest;
      if (hit && top < 1) { hit = null; continue; }
      edge = hit ? null : locked(pin, s, beats, o.wantTail, list.length);
      const grid = hit || edge || o, tail = D - grid.bars * grid.barSec, parts = (from, to, loose) => list.slice(from, to).map((x, i) => ({ tag: x.tag, set: x.set && !loose, want: (x.len - (from + i === list.length - 1 ? tail : 0)) / grid.barSec }));
      const share = (from, to, n) => { let a = deal(parts(from, to), n); if (a.over) a = deal(parts(from, to, true), n); if (a.over < 0) { a.bars[a.bars.length - 1] -= a.over; a.over = 0; } return a; };
      const p = hit ? [share(0, top, hit.pre), share(top, list.length, hit.post)] : edge ? [share(0, pin.i, edge.pre), share(pin.i, list.length, edge.post)] : [share(0, list.length, o.bars)];
      if (!p.some((x) => x.over)) { lens = p.flatMap((x) => x.bars); break; }
      if (edge) { pin = null; continue; }
      if (list.length < 2) { hit = null; lens = [Math.max(1, o.bars)]; break; }
      // more sections than bars: the shortest goes, but never the one that everything leads to
      let gone = -1; list.forEach((x, i) => { if (i !== top && (gone < 0 || x.len <= list[gone].len)) gone = i; }); list.splice(gone, 1); if (pin && gone <= pin.i) pin = gone < pin.i ? { i: pin.i - 1, t: pin.t } : null;
    }
    const barSec = (hit || edge || o).barSec, quiet = (tag, type, I) => ({ type, tag, I, I1: I, lv: lvOf(I), lv1: lvOf(I), flat: true, out: '' });
    const out = list.map((x, i) => {
      const bars = lens[i], [p, q, how] = x.look, tag = x.tag === 'n' && i ? 'J' : x.tag, curve = how === 'x' ? parseInt(p + q, 36) / 1000 : null; let sec;
      if (/[0-9a-v]/.test(how)) sec = byEar(tag, parseInt(p, 36) / 35, parseInt(q, 36) / 35, silentIn(parseInt(how, 32)), bars, barSec);
      else if (tag === 'J') sec = Object.assign(quiet('J', 'A', curve == null ? 0.46 : curve), { set: true, out: 'core tune', touch: TOUCH.i }); // an opening in the middle of a song: the band without its tune
      else if (tag === 'O' && i < list.length - 1) sec = quiet('O', 'C', curve == null ? 0.3 : curve); // the music goes on after it
      else if (curve != null) sec = { type: Object.keys(OF_ARC).find((k) => OF_ARC[k] === tag) || KIND[tag], I: curve };
      else if (tag === 'n') {
        let way = (how === 'w' && WAYS[p]) || 'short';
        if ((way === 'fill' && (bars > 1 || kind.fill === false)) || (way === 'hit' && bars > 1 && bars * barSec > 4.2)) way = way === 'hit' ? 'riff' : 'beat'; // a count-in and a first blow are short, or they are something else
        if (o.drums === false && !ARCS[own] && (way === 'beat' || way === 'fill')) way = 'riff';
        sec = opening(way, bars, kind);
      } else { sec = section(tag, bars, own, kind); if (p === '2') { sec.I = sec.I1 = 0.78; sec.lv = sec.lv1 = 2.85; } }
      return Object.assign(sec, { bars, box: x.tag + x.look }, sec.flat && i === top ? { peak: true } : null);
    });
    return Object.assign({ shape: own, start: out[0].type === 'intro' ? out[0].way || 'slow' : 'cold', list: dressUp(out, thin, sub), introBars: null }, hit || edge);
  }

  // ------------------------------------------------------------------ an energy curve drawn over a song (settings.curve)
  // Three characters for each stretch: where it starts (two, in 1/1000 of the length), and how much stronger or weaker it is than the
  // song made it itself (one: h = as it is, every letter half a step on the scale from 0 to 10). All in base 36.
  const CURVE = /^(?:[0-9a-z]{3}){1,90}$/, AS_IS = 17;
  /** [{a (0 to 1), d (steps, up to 9 either way)}] in playing order; null if nothing is changed. */
  function readCurve(text) {
    if (typeof text !== 'string' || !CURVE.test(text)) return null;
    const out = [];
    for (let i = 0; i < text.length; i += 3) { const a = Math.min(1, parseInt(text.slice(i, i + 2), 36) / 1000), d = (parseInt(text[i + 2], 36) - AS_IS) / 2; if (!out.length || a > out[out.length - 1].a) out.push({ a, d }); else out[out.length - 1].d = d; }
    return out.some((x) => x.d) ? out : null;
  }
  /** The same list as text, neighbours that are alike in one; null if nothing is changed. */
  function writeCurve(list) {
    let t = '', last = 0, n = 0;
    for (const x of list) { const d = clamp(Math.round(x.d * 2), -AS_IS, 18); if (d === last || n >= 90) continue; t += b36(x.a * 1000, 2) + (d + AS_IS).toString(36); last = d; n++; }
    return t || null;
  }
  const atCurve = (list, p) => { let d = 0; for (const x of list || []) { if (x.a > p + 1e-6) break; d = x.d; } return d; };
  /** What a curve means for every bar of a song. start(b): when bar b begins, in seconds. */
  function barsOfCurve(text, bars, start, total) {
    const list = readCurve(text); if (!list) return null;
    const out = [...Array(bars).keys()].map((b) => atCurve(list, (start(b) + (start(b + 1) - start(b)) * 0.5) / total));
    return out.some(Boolean) ? out : null;
  }
  /** The curve of a song for a stretch of it, or for another length. to(seconds): where a moment of the song is in the new one. */
  function moveCurve(text, was, now, to, till = Infinity) {
    const list = readCurve(text); if (!list) return null;
    const out = [];
    for (const x of (list[0].a > 0 ? [{ a: 0, d: 0 }] : []).concat(list)) { const t = to(x.a * was) / now; if (t >= 1) break; if (t <= 0) out.length = 0; out.push({ a: Math.max(0, t), d: x.d }); }
    if (till < now) { const a = till / now; for (let i = out.length - 1; i >= 0 && out[i].a >= a; i--) out.pop(); out.push({ a, d: 0 }); }
    return writeCurve(out);
  }

  /** The curve for the same sections in another order. was, now: [start, end] of each section in seconds; from: for each section of now, which one of was it is (or -1). */
  function curveBy(text, was, now, from) {
    const list = readCurve(text); if (!list || !was.length || !now.length) return null;
    const A = was[was.length - 1][1], B = now[now.length - 1][1], out = [];
    now.forEach(([a, b], j) => {
      const w = was[from[j]]; out.push({ a: a / B, d: w ? atCurve(list, (w[0] + 0.02) / A) : 0 });
      if (w) for (const x of list) { const t = x.a * A; if (t > w[0] + 0.02 && t < w[1] - 0.02) out.push({ a: (a + ((t - w[0]) / (w[1] - w[0])) * (b - a)) / B, d: x.d }); }
    });
    return writeCurve(out);
  }

  /** The form of one song.
      o: {settings, r (its own random stream), kind (a name from KINDS), shapes, starts (lists that replace the kind's), arcs (the style's own),
          bars, barSec, beats (per bar), wantTail, introI, drums (false: nothing to open with a beat)}
      Returns {shape, start, list, introBars, and bars, barSec, bpm, tail if they had to change (pre: bars before a pinned big moment, or, with edge, before a section that begins on an exact second)}.
      Each section of the list also has its letter and its look (box, see ORDER). */
  function plan(o) { const f = formed(o); f.list.forEach((s) => { s.box = boxOf(s); }); return f; }
  function formed(o) {
    const { settings: s, r, barSec } = o, kind = KINDS[o.kind] || KINDS.pop, hit = pinned(s, o.beats, o.wantTail), bars = hit ? hit.bars : o.bars, bar = hit ? hit.barSec : barSec, total = s.duration;
    const like = r.pick(o.shapes || kind.shapes), mine = r.pick(o.arcs), own = like === 'own' ? mine : like, way0 = r.pick(o.starts || kind.starts), body = r.int(0, 11), thin = r.int(0, 5), sub = r.int(0, 11), pickup = r.chance(0.6);
    const order = readOrder(s.order); if (order) return ordered(o, order, SHAPES[s.shape] ? s.shape : own, thin, sub);
    if (GIVEN.test(s.form || '')) return given(o, thin, sub);
    const shape = SHAPES[s.shape] ? s.shape : own, asked = STARTS[s.start] ? s.start : null, exact = Number.isFinite(s.intro) && s.intro >= 0 && bars >= 5 && !hit ? clamp(Math.round(s.intro / bar), s.intro > 0 ? 1 : 0, bars - 4) : null;
    const done = (list, start, introBars) => Object.assign({ shape, start, list, introBars: introBars == null ? null : introBars }, hit);
    // ---- one long curve
    if (ARCS[shape]) {
      const auto = !SHAPES[s.shape]; // a curve somebody chose keeps the opening it always had, unless they chose that too
      if (hit) return done(arcAround(hit.pre, hit.post), 'slow');
      if (exact != null) return done(arcWith(shape, bars, exact, o.introI), exact ? 'short' : 'cold', exact);
      if (!asked && !auto) return done(arc(shape, bars), 'slow');
      let way = asked || way0;
      if (way === 'slow') { const list = arc(shape, bars); return done(list, list[0].type === 'intro' ? 'slow' : 'cold'); }
      const k = way === 'cold' || bars < 6 ? 0 : openBars(way, bar, total), list = arcWith(shape, bars, k, o.introI);
      if (!k) way = 'cold'; else list[0] = opening(way, k, kind);
      return done(dressUp(list, thin, sub), way);
    }
    // ---- a song
    // half a section is 4 to 8 seconds long, shorter in short tracks
    const half = Math.pow(2, clamp(Math.round(Math.log2(Math.max(3.4, clamp(total / 15, 3.4, 8)) / bar)), bar < 1.7 ? 2 : 1, 3)), songs = (kind.songs && kind.songs[shape]) || SONGS[shape], words = songs[body % songs.length];
    let way = asked || (shape === 'strike' && pickup ? 'hit' : way0);
    if (o.drums === false && (way === 'beat' || way === 'tease')) way = asked ? 'riff' : 'cold';
    if (exact != null && !asked && (way === 'cold' || way === 'hit')) way = 'short';
    if (exact === 0) way = 'cold';
    const front = hit ? hit.pre : bars;
    let k = exact != null ? exact : Math.min(openBars(way, bar, hit ? s.hit * 1.6 : total), Math.max(0, front - (hit ? 1 : half)));
    if (!k) way = 'cold';
    const rest = (front - k) % half;
    if (exact == null && rest) {
      if (k && way !== 'hit' && way !== 'hook' && (k + rest) * bar <= OPEN[way][0] * 1.6) k += rest;
      else if (!k && rest === 1 && pickup && o.drums !== false && kind.fill !== false && front > half * 2 && !asked) { k = 1; way = 'fill'; }
    }
    const list = [], stops = shape === 'stops', gapIn = (n) => ({ bars: Math.max(1, Math.round(2.8 / bar)), most: Math.max(1, Math.floor((n * bar) / 14)) }); // a pause is one key line long
    if (k) list.push(opening(way, k, kind));
    if (hit) {
      if (hit.pre - k > 0) list.push(...songOf(stops ? UP_STOP : UP_TO, shape, hit.pre - k, half, 'before', kind, gapIn(hit.pre - k)));
      const after = songOf(stops ? AFTER_STOP : AFTER, shape, hit.post, half, 'after', kind, gapIn(hit.post));
      after[0].peak = true; after[0].tag = 'X';
      list.push(...after);
    } else {
      const main = songOf(words, shape, bars - k, half, '', kind, gapIn(bars)), last = main.map((x) => x.type).lastIndexOf('B');
      if (last >= 0) main[last].peak = true;
      list.push(...main);
    }
    return done(dressUp(list, thin, sub), way === 'fill' ? 'cold' : way, exact);
  }
  /** Who stays silent where. Each song has its own way of thinning out, so that its verses and breaks belong together. */
  function dressUp(list, thin, sub) {
    const verse = ['bass', 'core', 'bass core', 'core', 'bass', 'bass core'][thin], inst = ['core', 'bass', 'core', '', 'bass', 'core'][thin];
    let stops = 0;
    list.forEach((s, i) => {
      if (!s.flat) return;
      s.sub = sub; if (s.touch == null) s.touch = TOUCH[s.way || s.tag];
      if (s.set) { /* a given section says itself who plays */ }
      else if (s.type === 'intro') { if (s.way === 'beat' || s.way === 'fill') s.out = 'bass chords tune extras'; else if (s.way === 'riff') s.out = 'tune'; else if (s.way === 'hook') s.out = 'drums bass'; }
      else if (s.tag === 'v') s.out = verse;
      else if (s.tag === 'i') s.out = 'tune ' + inst;
      else if (s.tag === 'I') s.out = 'tune';
      else if (s.tag === 'b') s.out = 'core';
      else if (s.tag === 'Z') { s.out = 'drums core bass chords tune extras'; s.stop = (sub + stops++) % 4; } // what is left in a pause: 0 one last blow, 1 nothing, 2 a clock or a heartbeat, 3 a single note
      if (s.type === 'intro') return;
      // sections of the same kind that follow each other carry on the same chords and the same tune
      const p = list[i - 1];
      s.run = p && p.flat && p.type === s.type && s.type !== 'outro' && s.tag !== 'Z' && p.tag !== 'Z' && p.tag !== 'J' && (s.type === 'B' || (s.tag !== 'P' && p.tag !== 'P')) ? (p.run || 0) + p.bars : 0;
      s.sung = s.run && !p.out.includes('tune') ? (p.sung || 0) + p.bars : 0;
    });
    return list;
  }

  /** The shape an earlier version of the composers would have picked for this track (tracks from then keep it). */
  function first(settings) {
    const st = MG.flavored(settings.style, settings.flavor), { RNG } = MG;
    if (st.engine === 4) return new RNG(settings.seed, 'band/' + settings.style + st.flavorIndex + '/arch').pick(st.band.arcs);
    const cx = MG.CINE.conceptOf(st), r = new RNG(settings.seed, 'cine3/' + (settings.style === 'cinematic' ? st.flavorIndex : settings.style + st.flavorIndex) + '/arch');
    r.pick(cx.meters);
    return r.pick(cx.arcs);
  }

  /** A small drawing of a given form. */
  MG.formIcon = (form) => {
    const { secs } = unpack(form) || { secs: [] }, top = Math.max(0.05, ...secs.map((s) => Math.max(s.f, s.b))), y = (v) => (16 - (v / top) * 13).toFixed(1);
    return `<svg class="shape-ic" viewBox="0 0 40 18" aria-hidden="true"><path d="${secs.map((s, i) => { const a = s.a * 38 + 1, b = (secs[i + 1] ? secs[i + 1].a : 1) * 38 + 1; return b - a < 1.2 ? '' : `M${(a + 0.4).toFixed(1)} ${y(s.f)}L${(b - 0.4).toFixed(1)} ${y(s.b)}`; }).join('')}"/></svg>`;
  };
  /** A small drawing of a shape: a curve for an arc, blocks for a song. */
  MG.shapeIcon = (id) => {
    let x = 0, d = '';
    if (SONGS[id]) {
      const list = fillOut(SONGS[id][0], 14).map((q) => [q.u || 0.7, pair(((LEVELS[id] && LEVELS[id][q.tag]) || LEVELS.base[q.tag])[0])[1], q.u]), total = list.reduce((n, a) => n + a[0], 0);
      for (const [u, I, on] of list) { if (!on) { x += u; continue; } const a = (x / total) * 38 + 1, b = ((x + u) / total) * 38 + 1, y = (16 - I * 14).toFixed(1); d += `M${(a + 0.5).toFixed(1)} ${y}H${(b - 0.5).toFixed(1)}`; x += u; }
      return `<svg class="shape-ic" viewBox="0 0 40 18" aria-hidden="true"><path d="${d}"/></svg>`;
    }
    const pts = [], total = ARCS[id].reduce((n, a) => n + a[2], 0);
    for (const [, I, w] of ARCS[id]) { pts.push([((x + w / 2) / total) * 36 + 2, 15 - I * 12]); x += w; }
    let px = 2, py = pts[0][1]; d = `M2 ${py.toFixed(1)}`;
    for (const [a, b] of pts.concat([[38, pts[pts.length - 1][1]]])) { const m = (px + a) / 2; d += `C${m.toFixed(1)} ${py.toFixed(1)} ${m.toFixed(1)} ${b.toFixed(1)} ${a.toFixed(1)} ${b.toFixed(1)}`; px = a; py = b; }
    return `<svg class="shape-ic" viewBox="0 0 40 18" aria-hidden="true"><path d="${d}"/></svg>`;
  };

  MG.FORM = { SHAPES, STARTS, ARCS, SONGS, NAMES, KINDS, GIVEN, GROUPS, pack, unpack, dies, fit, plan, first, fillOut, CURVE, readCurve, writeCurve, barsOfCurve, moveCurve, ORDER, readOrder, writeOrder, loose, lock, crown, deal, curveBy };
})();
