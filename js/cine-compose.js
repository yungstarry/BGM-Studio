/* The composer for orchestral and cinematic music (cine-layers.js holds its styles, shapes and extra layers;
   band-compose.js is the composer for everything with a beat).
   Instead of looping a 4-chord pattern it writes a small score: an arc, 8-bar harmony with moving bass lines,
   one theme that is stated, varied, broadened and answered, divided strings, and percussion that grows with the arc.
   Every random choice comes from a named stream, so the same track number always gives the same piece,
   and the theme, chords and instruments stay the same when only the length changes. */
(function () {
  'use strict';
  const MG = window.MG;
  const { RNG, T } = MG;
  const OFFSET = 0.03;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const mod12 = T.mod12;
  const lerp = (a, b, p) => a + (b - a) * p;
  const near12 = (pc, m) => m + mod12(pc - m); // first note of that name at or above m

  // ------------------------------------------------------------------ concepts (one per cinematic style)
  // meters: 4 = 4/4, 3 = 3/4, 6 = 6/8. bed: intensity at which cello, viola, 2nd and 1st violins join.
  const CONCEPTS = [
    { // Piano & strings
      kind: 'score', meters: [4, 4, 4, 3, 6], modes: ['ionian', 'ionian', 'aeolian', 'aeolian', 'dorian'], arcs: ['build', 'twopeaks', 'arch'],
      accomp: ['piano'], leads: { A: ['piano', 'piano', 'solo', 'oboe'], A2: ['vc', 'solo', 'clar', 'flute'], B: ['vln'], C: ['piano', 'clar', 'oboe'] },
      counter: ['vc', 'horn', 'clar'], bed: [0.2, 0.3, 0.36, 0.5], perc: 1, brass: 0.72, ost: 0.4, rubato: 1, hall: [2.6, 3.4], tex: 0.6, color: 0.45, felt: 0.4,
    },
    { // Ambient piano
      kind: 'soft', meters: [4, 4, 3, 6], modes: ['ionian', 'lydian', 'aeolian', 'dorian'], arcs: ['arch', 'slow'],
      accomp: ['piano'], leads: { A: ['piano', 'chime'], A2: ['piano', 'flute', 'sig'], B: ['solo', 'piano', 'sig'], C: ['sig', 'chime'] },
      counter: ['clar', 'vc'], bed: [0.45, 0.4, 0.5, 0.62], perc: 0, brass: 9, ost: 0, rubato: 1.4, hall: [4.2, 5.6], tex: 1, color: 0.8, felt: 0.85, ceil: 0.72,
    },
    { // Uplifting build
      kind: 'score', meters: [4, 4, 4, 6], modes: ['ionian', 'ionian', 'mixolydian', 'lydian'], arcs: ['build', 'slow', 'twopeaks'],
      accomp: ['pulse', 'piano'], leads: { A: ['piano', 'horn', 'vc'], A2: ['vc', 'horn', 'solo'], B: ['vln'], C: ['piano', 'flute'] },
      counter: ['vc', 'horn'], bed: [0.22, 0.32, 0.4, 0.52], perc: 2, brass: 0.6, ost: 0.85, rubato: 0.35, hall: [2.4, 3.0], tex: 0.6, color: 0.35, felt: 0.1,
    },
    { // Sad guitar
      kind: 'soft', meters: [4, 4, 3, 6], modes: ['aeolian', 'aeolian', 'dorian'], arcs: ['arch', 'build'],
      accomp: ['guitar'], leads: { A: ['solo', 'vc', 'clar'], A2: ['oboe', 'flute', 'solo'], B: ['vln', 'solo'], C: ['piano', 'vc'] },
      counter: ['vc', 'clar'], bed: [0.3, 0.36, 0.45, 0.58], perc: 0, brass: 9, ost: 0, rubato: 0.9, hall: [2.2, 3.0], tex: 0.7, color: 0.5, felt: 0.6, ceil: 0.82,
    },
    { // Epic crescendo
      kind: 'epic', meters: [4, 4, 4, 6, 3], modes: ['aeolian', 'aeolian', 'dorian', 'ionian'], arcs: ['slow', 'build', 'twopeaks'],
      accomp: ['spic', 'piano'], leads: { A: ['vc', 'horn', 'piano'], A2: ['horn', 'vln', 'solo'], B: ['vln'], C: ['solo', 'piano', 'horn'] },
      counter: ['horn', 'vc'], bed: [0.15, 0.25, 0.34, 0.45], perc: 3, brass: 0.45, ost: 1, rubato: 0.15, hall: [2.6, 3.4], tex: 0.5, color: 0.2, felt: 0,
    },
    { // Chamber (solo strings)
      kind: 'soft', meters: [4, 3, 3, 6], modes: ['aeolian', 'ionian', 'dorian', 'harmonic'], arcs: ['arch', 'twopeaks', 'build'],
      accomp: ['pizz', 'harp', 'piano'], leads: { A: ['solo', 'vc'], A2: ['vc', 'oboe', 'solo'], B: ['solo', 'vln'], C: ['clar', 'solo'] },
      counter: ['vc', 'clar', 'oboe'], bed: [0.24, 0.28, 0.38, 0.6], perc: 0, brass: 9, ost: 0.25, rubato: 1.3, hall: [1.9, 2.6], tex: 0.35, color: 0.4, felt: 0.3, ceil: 0.85,
    },
    { // Wonder & awe
      kind: 'score', meters: [4, 6, 3, 4], modes: ['lydian', 'lydian', 'ionian', 'mixolydian'], arcs: ['slow', 'arch', 'build'],
      accomp: ['harp', 'sigarp', 'piano'], leads: { A: ['flute', 'chime', 'sig'], A2: ['flute', 'oboe', 'vc'], B: ['vln', 'horn'], C: ['chime', 'flute', 'sig'] },
      counter: ['horn', 'clar', 'vc'], bed: [0.2, 0.26, 0.32, 0.42], perc: 1, brass: 0.6, ost: 0.3, rubato: 0.7, hall: [3.4, 4.6], tex: 1, color: 0.7, felt: 0.4,
    },
    { // Dark drama
      kind: 'epic', meters: [4, 4, 3], modes: ['harmonic', 'aeolian', 'phrygian', 'aeolian'], arcs: ['slow', 'twopeaks', 'build'],
      accomp: ['spic', 'piano', 'sigarp'], leads: { A: ['vc', 'clar', 'piano'], A2: ['solo', 'vc', 'horn'], B: ['vln', 'horn'], C: ['clar', 'piano', 'sig'] },
      counter: ['vc', 'horn', 'clar'], bed: [0.12, 0.22, 0.34, 0.48], perc: 2, brass: 0.55, ost: 0.8, rubato: 0.5, hall: [2.8, 4.0], tex: 1, color: 0.2, felt: 0.4, trem: 0.55,
    },
  ];

  /** The rules of one orchestral style (a row of styles.js). */
  MG.CINE.conceptOf = (st) => MG.CINE.concept(st.concept, CONCEPTS[st.concept], st.change);
  MG.CINE.walkChords = walkChords; // shared with the band engine

  // ------------------------------------------------------------------ harmony
  // Where each chord likes to go next, with weights (functional harmony plus common film-music borrowings).
  const WALK = {
    ionian: {
      I: { IV: 5, vi: 5, V: 3, iii: 2, ii: 2 }, ii: { V: 5, IV: 2, vi: 2, I: 1 }, iii: { vi: 4, IV: 5 }, IV: { I: 5, V: 5, vi: 2, ii: 1, iv: 1.2 },
      V: { vi: 5, I: 3, IV: 4 }, vi: { IV: 6, V: 2, iii: 2, ii: 2, I: 1 }, iv: { I: 5 },
    },
    lydian: {
      I: { II: 6, vi: 3, V: 3, iii: 3 }, II: { I: 4, vi: 3, V: 3, iii: 2 }, iii: { vi: 3, II: 3, I: 2 }, V: { II: 3, I: 4, vi: 3 }, vi: { II: 4, I: 3, V: 3, iii: 2 },
    },
    mixolydian: {
      I: { bVII: 6, IV: 4, v: 2, vi: 2 }, bVII: { IV: 6, I: 3, vi: 2 }, IV: { I: 6, bVII: 3, v: 2, vi: 1 }, v: { IV: 4, bVII: 3 }, vi: { bVII: 3, IV: 4 },
    },
    aeolian: {
      i: { bVI: 6, bVII: 3, iv: 3, bIII: 3, v: 2 }, bIII: { bVII: 6, bVI: 4, iv: 2 }, iv: { bVI: 3, bVII: 3, i: 3, v: 2 }, v: { bVI: 5, iv: 2, i: 2 },
      bVI: { bVII: 4, bIII: 5, iv: 2, i: 2 }, bVII: { i: 4, bVI: 3, iv: 3, bIII: 2 },
    },
    dorian: {
      i: { IV: 6, bVII: 4, bIII: 3, v: 2 }, IV: { i: 5, bVII: 3, bIII: 1 }, bIII: { IV: 4, bVII: 4 }, bVII: { i: 4, IV: 4, bIII: 2 }, v: { IV: 3, i: 3, bVII: 2 },
    },
    harmonic: {
      i: { bVI: 6, iv: 5, V: 3, bIII: 1 }, iv: { V: 5, i: 3, bVI: 2 }, bVI: { iv: 4, V: 4, bIII: 2, bII: 1.2 }, V: { i: 5, bVI: 4 }, bIII: { bVI: 4, iv: 3 }, bII: { V: 4, i: 2 },
    },
    phrygian: {
      i: { bII: 6, bvii: 3, iv: 3, bVI: 3 }, bII: { i: 5, bvii: 2, bIII: 2 }, bvii: { i: 4, bVI: 3 }, iv: { bII: 3, i: 3, bVI: 2 }, bVI: { bII: 3, iv: 3, bvii: 2 }, bIII: { bII: 4, iv: 2 },
    },
  };
  const OPEN = { ionian: ['V', 'IV', 'ii'], lydian: ['II', 'V'], mixolydian: ['bVII', 'IV'], aeolian: ['bVII', 'v', 'iv'], dorian: ['IV', 'bVII'], harmonic: ['V'], phrygian: ['bII', 'bvii'] };
  const WGT = (r, o, avoid) => {
    let ks = Object.keys(o).filter((k) => k !== avoid);
    if (!ks.length) ks = Object.keys(o); // a chord with only one way out may go back
    let s = 0; for (const k of ks) s += o[k];
    let x = r.float() * s;
    for (const k of ks) { x -= o[k]; if (x <= 0) return k; }
    return ks[ks.length - 1];
  };

  function walkChords(r, mode, start, n) {
    const W = WALK[mode], open = OPEN[mode];
    let best = null, bestScore = -1e9;
    // write a few candidates and keep the one with the most interesting, least repetitive line
    for (let c = 0; c < 6; c++) {
      const p = [start];
      while (p.length < n) p.push(WGT(r, W[p[p.length - 1]], p.length > 1 ? p[p.length - 2] : null));
      if (!open.includes(p[n - 1])) { const o = open.filter((x) => x !== p[n - 2]); p[n - 1] = r.pick(o.length ? o : open); }
      const uniq = new Set(p).size;
      let s = uniq * 1.2 + r.float();
      if (n >= 8 && p.slice(0, 4).join() === p.slice(4).join()) s -= 6;
      for (let i = 1; i < n; i++) if (p[i] === p[i - 1]) s -= 2;
      if (s > bestScore) { bestScore = s; best = p; }
    }
    return best;
  }
  const isMinorSym = (s) => /^[b#]?[iv]+$/.test(s);
  function colour(r, sym, amt, mode) {
    if (!r.chance(amt)) return sym;
    if (isMinorSym(sym)) return sym + r.pick(['add9', '7', 'add9']);
    if (sym === 'V' && mode !== 'harmonic') return sym + r.pick(['sus4', 'add9', 'sus4']);
    if ((sym === 'I' && mode !== 'mixolydian') || (sym === 'IV' && mode !== 'dorian') || sym === 'bVI') return sym + r.pick(['add9', 'maj7', 'add9', 'maj9']);
    return mode === 'phrygian' || mode === 'harmonic' ? sym : sym + 'add9';
  }

  // ------------------------------------------------------------------ theme
  // Rhythm cells for one bar, in beats. Negative = rest.
  const CELLS = {
    4: { move: [[1.5, 0.5, 2], [1, 1, 2], [2, 1, 1], [0.5, 0.5, 1, 2], [1.5, 0.5, 1, 1], [3, 0.5, 0.5], [-1, 1, 2], [-0.5, 0.5, 1, 2], [1, 0.5, 0.5, 2], [2, 1.5, 0.5], [1, 2, 1], [-1, 0.5, 0.5, 1, 1]], long: [[4], [3, 1], [2, 2], [3, -1], [2.5, 0.5, 1]] },
    3: { move: [[2, 1], [1, 1, 1], [1.5, 0.5, 1], [1, 0.5, 0.5, 1], [-1, 1, 1], [0.5, 0.5, 2], [1, 1.5, 0.5]], long: [[3], [2, 1], [2, -1]] },
    6: { move: [[1.5, 1, 0.5], [1, 0.5, 1.5], [1, 0.5, 1, 0.5], [0.5, 0.5, 0.5, 1.5], [1.5, 0.5, 0.5, 0.5], [-0.5, 0.5, 0.5, 1.5]], long: [[3], [1.5, 1.5], [2.5, 0.5]] },
  };
  // Melodic shapes as scale steps from note to note; longer motifs continue with small steps.
  const SHAPES = [[4, -1, -1, -2], [2, 2, -1, -1], [-1, -1, 3, -1], [1, 1, 2, -2], [5, -1, -2, 1], [-2, 1, 1, 2], [0, 1, 3, -1], [3, -1, 2, -1], [7, -1, -2, -1], [-1, 1, 4, -2], [2, -1, 3, -1], [-3, 1, 1, 2]];

  function makeMotif(r, meter) {
    const c = CELLS[meter];
    const a = r.pick(c.move), b = r.chance(0.55) ? r.pick(c.long) : r.pick(c.move);
    const shape = r.pick(SHAPES).slice();
    while (shape.length < 10) shape.push(r.pick([1, -1, -1, 2, -2, 1]));
    return { a, b, shape };
  }
  /** An 8-bar plan of one-bar cells: what repeats, what changes and where it breathes. */
  function makePlan(r, m, meter) {
    const c = CELLS[meter], other = r.pick(c.move), l1 = r.pick(c.long), l2 = r.pick(c.long), v = r.pick(c.move);
    const end = [c.long[0]];
    const M = (cell, ref) => ({ cell, ref }); // ref: follows the motif's own intervals from that note on
    const forms = [
      [M(m.a, 0), M(m.b, 1), M(m.a, 0), M(l1, 1), M(m.a, 0), M(m.a, 0), M(other), M(end[0])],
      [M(m.a, 0), M(m.b, 1), M(v), M(l1), M(m.a, 0), M(m.b, 1), M(other), M(end[0])],
      [M(m.a, 0), M(l1, 1), M(m.a, 0), M(l2, 1), M(v), M(v), M(m.a, 0), M(end[0])],
      [M(m.a, 0), M(m.b, 1), M(other), M(l2), M(v), M(m.b), M(m.a, 0), M(end[0])],
    ];
    return r.pick(forms);
  }

  // ------------------------------------------------------------------ instruments' melody ranges (MIDI)
  const RANGE = {
    piano: [65, 88], solo: [64, 90], vln: [66, 91], vc: [48, 69], flute: [69, 91], oboe: [64, 84], clar: [57, 80], horn: [50, 69],
    chime: [72, 91], sig: [67, 88], guitar: [57, 79],
    tpt: [58, 79], bsn: [43, 65], sax: [51, 72], harm: [60, 84], slead: [60, 84], choir: [57, 77], vibes: [60, 84], marimba: [57, 84], zither: [54, 81], xylo: [74, 95], organ: [60, 84],
    ag: [58, 79], nyl: [57, 79], eg: [58, 79], jg: [57, 77], rho: [64, 84], kal: [65, 84], glock: [79, 98], steel: [64, 83], hang: [57, 76], oca: [71, 88], acc: [62, 84], vox: [60, 78], pluck: [64, 85],
  };
  const COUNTER_RANGE = { vc: [45, 65], horn: [48, 65], clar: [55, 74], oboe: [62, 79], bsn: [43, 62] };
  const INST_OF = { solo: 'c_solo', vln: 'c_vln', vc: 'c_vc', flute: 'c_flute', oboe: 'c_oboe', clar: 'c_clar', horn: 'c_horn', chime: 'c_chime', sig: 'sigp', piano: 'c_piano', guitar: 'guitar',
    tpt: 'c_tpt', bsn: 'c_bsn', sax: 'c_sax', harm: 'c_harm', slead: 'slead', choir: 'choir', vibes: 'c_vibes', marimba: 'c_marimba', zither: 'c_zither', xylo: 'c_xylo', organ: 'c_organ',
    ag: 'g_ag', nyl: 'g_nyl', eg: 'g_eg', jg: 'g_jg', rho: 'g_rho', kal: 'g_kal', glock: 'g_glock', steel: 'g_steel', hang: 'g_hang', oca: 'g_oca', acc: 'g_acc', vox: 'vox', pluck: 'pluck' };
  const SUSTAINS = new Set(['solo', 'vln', 'vc', 'flute', 'oboe', 'clar', 'horn', 'tpt', 'bsn', 'sax', 'harm', 'slead', 'choir', 'organ', 'oca', 'acc']);
  const BLOWN = new Set(['flute', 'oboe', 'clar', 'bsn', 'horn', 'tpt', 'sax', 'harm', 'choir', 'oca']);
  const RINGS = { vibes: 2.4, marimba: 0.6, zither: 1.6, xylo: 0.4, guitar: 1.2, ag: 0.8, nyl: 0.9, eg: 0.8, jg: 0.6, rho: 0.5, kal: 1.6, glock: 1.8, steel: 0.9, hang: 2, vox: 0.2, pluck: 0.2 }; // struck and plucked leads

  function euclid(k, n, rot) {
    const out = [];
    for (let i = 0; i < n; i++) if (((i * k) % n) < k) out.push((i + rot) % n);
    return out.sort((a, b) => a - b);
  }

  // ------------------------------------------------------------------ main
  MG.composeCine = function (settings) {
    const st = MG.flavored(settings.style, settings.flavor);
    const cx = MG.CINE.conceptOf(st);
    const seed = settings.seed, rs = settings.reseed || {}, id = settings.style === 'cinematic' ? st.flavorIndex : settings.style + st.flavorIndex;
    const R = (label, part) => new RNG(rs[part] ? seed + '.' + rs[part] : seed, 'cine3/' + id + '/' + label);
    const rA = R('arch'), rH = R('harmony', 'chords'), rP = R('palette');

    // ---------------- key, mode, meter
    let mode = rH.pick(cx.modes);
    let meter = rA.pick(cx.meters); rA.pick(cx.arcs);
    let keyPc = rA.int(0, 11);
    const SC = { major: 'ionian', minor: 'aeolian', dorian: 'dorian', mixolydian: 'mixolydian', lydian: 'lydian', phrygian: 'phrygian' };
    if (settings.scale && SC[settings.scale]) {
      const want = SC[settings.scale];
      if (!(settings.scale === 'minor' && mode === 'harmonic')) mode = want;
    }
    // the tune and the chords of another song, if this one was turned into this style (theme.js)
    const th = settings.theme ? MG.THEME.view(settings.theme, { modes: cx.modes, want: SC[settings.scale], meters: cx.meters, colour: cx.color > 0.6 ? '7' : cx.color > 0.12 ? 'add' : 'tri', r: R('borrowed') }) : null;
    if (th) ({ mode, meter, key: keyPc } = th);
    if (Number.isInteger(settings.key) && settings.key >= 0 && settings.key < 12) keyPc = settings.key;
    const minor = !['ionian', 'lydian', 'mixolydian'].includes(mode);
    const scale = T.MODES[mode].map((i) => mod12(keyPc + i));
    const classic = !!MG.FORM.ARCS[settings.shape] && !settings.start; // one of the long curves, exactly as it is
    const ending = ['fade', 'stinger', 'natural'].includes(settings.ending) ? settings.ending : cx.stinger && !classic && settings.energy >= 6 && !MG.FORM.dies(settings) ? 'stinger' : 'natural';

    // ---------------- fit whole bars into the exact length
    const bpb = meter === 4 ? 4 : 3;
    let bpm = settings.bpm, barSec = (bpb * 60) / bpm;
    const usable = settings.duration - OFFSET;
    const crisp = ending === 'stinger' && !classic; // after a last hit three seconds of echo are plenty
    const wantTail = ending === 'fade' ? 0.25 : crisp ? Math.min(3, usable * 0.16) : Math.min(st.tail + 0.6, usable * 0.22);
    let bars = Math.max(1, Math.round((usable - wantTail) / barSec));
    let tail = usable - bars * barSec;
    if (ending === 'fade' ? tail < 0.1 || tail > 1.2 : tail < Math.min(2.2, wantTail) || tail > wantTail + (crisp ? 0.6 : 1.6)) {
      tail = wantTail;
      barSec = (usable - tail) / bars;
      bpm = (bpb * 60) / barSec;
    }
    // the form: which sections there are, and how the track opens (forms.js)
    const form = MG.FORM.plan({ settings, r: R('form'), kind: cx.kind || 'score', shapes: cx.shapes, starts: cx.starts, arcs: cx.arcs, bars, barSec, beats: bpb, wantTail, introI: 0.14, drums: cx.perc > 0 || (cx.kit || ['none'])[0] !== 'none' });
    const hit = form.pre ? form : null, arcName = form.shape, introBars = form.introBars;
    if (form.bars) ({ bars, barSec, bpm, tail } = form);
    const beatSec = barSec / bpb;

    // ---------------- sections
    const eMul = 0.55 + 0.09 * settings.energy, eTop = eMul > 1 ? 1 + (eMul - 1) * 0.33 : eMul; // songs keep the distance between verse and chorus at any energy
    const ceil = Math.min(1, (cx.ceil || 1) + (settings.energy - 5) * 0.04);
    let sb = 0;
    const occ = {};
    const sections = form.list.map((s, i) => {
      const o = s.run ? occ[s.type] - 1 : (occ[s.type] = (occ[s.type] || 0) + 1) - 1, m = s.flat ? eTop : eMul;
      const sec = { type: s.type, box: s.box, bars: s.bars, start: sb, index: i, occ: o, I: clamp(s.I * m, 0.06, ceil), I0: s.I0 != null ? clamp(s.I0 * m, 0.06, ceil) : null, shift: 0 };
      if (s.flat) Object.assign(sec, { flat: true, tag: s.tag, way: s.way, sub: s.sub || 0, run: s.run || 0, sung: s.sung || 0, touch: s.touch || 1, I1: clamp((s.I1 == null ? s.I : s.I1) * m, 0.06, ceil), out: new Set((s.out || '').split(' ').filter(Boolean)), peak: !!s.peak, stop: s.stop, set: !!s.set });
      sb += s.bars;
      return sec;
    });
    /** What a section leads into, looking past a pause. */
    const toward = (s) => { const n = sections[s.index + 1]; return n && n.tag === 'Z' ? sections[n.index + 1] : n; };
    const lastB = sections.map((s) => s.type).lastIndexOf('B');
    const firstB = sections.findIndex((s) => s.type === 'B');
    sections.forEach((s) => { s.isPeak = s.flat ? s.peak : s.index === (hit && !hit.edge ? firstB : lastB); });
    let lift = null;
    if (settings.lift && lastB > 0 && sections[lastB].start >= bars * 0.35) {
      for (let i = lastB; i < sections.length; i++) sections[i].shift = 2;
      lift = sections[lastB];
    }
    /** Intensity at any beat: sections lean towards what comes next, and grow inside themselves. */
    const secAt = (beat) => { for (let i = sections.length - 1; i >= 0; i--) if (beat >= sections[i].start * bpb - 1e-6) return sections[i]; return sections[0]; };
    const Iat0 = (beat) => {
      const s = secAt(beat), p = clamp((beat / bpb - s.start) / s.bars, 0, 1), nx = sections[s.index + 1];
      if (s.flat) return clamp(lerp(s.I, s.I1, p), 0.04, 1);
      const a = s.I0 != null ? s.I0 : s.I * 0.9;
      let b = s.I * 1.06;
      if (nx && nx.I > s.I) b = lerp(s.I, nx.I, 0.45);
      else if (nx && nx.type === 'C') b = s.I * 0.92;
      if (arcName === 'falling' && nx) b = lerp(s.I, nx.I, 0.5);
      if (s.type === 'outro') b = s.I * 0.6;
      const wave = 0.03 * Math.sin((p * s.bars * Math.PI) / 2);
      return clamp(lerp(a, b, p * p * 0.6 + p * 0.4) + wave, 0.04, 1);
    };

    // ---------------- tempo that breathes: phrase ends relax, the ending slows down; total length stays exact
    const beats = bars * bpb, rT = R('tempo');
    const w = [];
    for (let b = 0; b < beats; b++) {
      const s = secAt(b), inPh = (b - s.start * bpb) % (4 * bpb), calm = 1 - Iat0(b);
      let x = 1 + rT.gauss() * 0.006 * cx.rubato;
      if (inPh >= 4 * bpb - 2) x += 0.05 * cx.rubato * calm * (inPh - (4 * bpb - 3));
      else x -= 0.012 * cx.rubato * calm * Math.sin((Math.PI * inPh) / (4 * bpb));
      if (ending === 'natural' && beats - b <= bpb * 1.5) x += 0.09 * (1 - (beats - b - 1) / (bpb * 1.5)) * (0.6 + 0.4 * cx.rubato);
      w.push(x);
    }
    const at = [0], stretch1 = (from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += w[i]; for (let i = from; i < to; i++) at.push(at[i] + (w[i] / sum) * (to - from) * beatSec); };
    if (hit) { stretch1(0, hit.pre * bpb); stretch1(hit.pre * bpb, beats); } else stretch1(0, beats);
    const tb = (beat) => {
      if (beat >= beats) return OFFSET + bars * barSec + (beat - beats) * beatSec;
      const i = Math.max(0, Math.floor(beat));
      let f = beat - i;
      if (cx.swing) f = f < 0.5 ? f * 2 * cx.swing : cx.swing + (f - 0.5) * 2 * (1 - cx.swing);
      return OFFSET + lerp(at[i], at[i + 1], f);
    };
    sections.forEach((s) => { s.time = s.start === 0 ? 0 : tb(s.start * bpb); });

    // ---------------- an energy curve somebody drew over the song (forms.js): for every bar how many steps, on a scale of 10, it is above
    // or below what it would be. Tune, chords and timing never change, only who plays and how hard; pauses and opening blows stay
    const fixed = (s) => s.tag === 'Z' || s.way === 'hit', STEP = 0.1, marks = settings.marks, mark = marks ? (r, key) => marks.at(r, key) : () => {};
    const drawn = MG.FORM.barsOfCurve(settings.curve, bars, (b) => tb(b * bpb), settings.duration); if (drawn) drawn.forEach((d, b) => { if (fixed(secAt(b * bpb + 0.01))) drawn[b] = 0; });
    const more = drawn ? (beat) => drawn[clamp(Math.floor(beat / bpb + 1e-6), 0, bars - 1)] : () => 0;
    const bent = (I, d) => (d ? clamp(I + d * STEP, 0.04, 1) : I), Iat = drawn ? (beat) => bent(Iat0(beat), more(beat)) : Iat0;
    /** The strength of a section as a whole, in one of its bars, in its first and in its last one. */
    const force = drawn ? (s, beat) => bent(s.I, more(beat)) : (s) => s.I, opens = (s) => force(s, s.start * bpb), closes = (s) => force(s, (s.start + s.bars) * bpb - 0.01);
    /** Bars inside a section where the curve goes up: everybody arrives as if a new one began. */
    const climbs = []; if (drawn) for (let b = 1; b < bars; b++) { const s = secAt(b * bpb + 0.01); if (s.start !== b && drawn[b] - drawn[b - 1] >= 1.5 && Iat(b * bpb) > 0.4) climbs.push({ b: b * bpb, s, up: (drawn[b] - drawn[b - 1]) * STEP }); }
    /** The bar in which something sounds. */
    const barOf = (t) => { let b = 0; while (b + 1 < bars && tb((b + 1) * bpb) <= t + 0.05) b++; return b; };

    // ---------------- the palette: this track's own set of instruments and sounds
    const pick = (a) => rP.pick(a);
    const pal = {
      accomp: pick(cx.accomp), A: pick(cx.leads.A), A2: pick(cx.leads.A2), B: pick(cx.leads.B), C: pick(cx.leads.C), counter: pick(cx.counter),
      felt: rP.chance(cx.felt), ost: rP.chance(cx.ost), texture: rP.chance(cx.tex), breath: rP.chance(0.35),
      harp: rP.chance(0.35), bells: rP.chance(0.3), octaves: rP.chance(0.6),
    };
    if (pal.A2 === pal.A) pal.A2 = cx.leads.A2.find((x) => x !== pal.A) || pal.A2;
    if (pal.counter === pal.B || pal.counter === pal.A2) pal.counter = cx.counter.find((x) => x !== pal.B && x !== pal.A2) || pal.counter;
    // a chosen lead plays the theme and the big moment; the answer goes to someone else
    if (RANGE[settings.lead]) { pal.A = pal.B = settings.lead; if (pal.A2 === pal.A || !pal.A2) pal.A2 = cx.leads.A2.find((x) => x && x !== pal.A) || 'vc'; }
    pal.hr = pick(cx.hr || [1]);
    const lent = th && !rs.chords ? th : null, tunes = {}; // what is borrowed: the chords, and the tune
    if (th && !rs.melody) for (const id of ['A', 'B']) tunes[id] = MG.THEME.ease(th.hook[id], cx.kind || 'score', th.bars * barSec);
    if (tunes.A || tunes.B) { // a borrowed tune is always heard, from an instrument that can play all of it
      const r = R('singer'), L = cx.leads, some = (l) => l.filter(Boolean), all = some(L.B.concat(L.A, L.A2)), of = (l) => (some(l).length ? some(l) : all.length ? all : ['vln', 'horn', 'piano']);
      const fit = (tune, list, who, not) => { const can = MG.THEME.singers(tune, [...new Set(of(list))], (w) => RANGE[w]), others = can.filter((w) => w !== not); return can.includes(who) ? who : r.pick(others.length ? others : can); };
      if (!RANGE[settings.lead]) { pal.B = fit(tunes.B || tunes.A, L.B, pal.B); pal.A = fit(tunes.A || tunes.B, L.A, pal.A); }
      pal.A2 = fit(tunes.A || tunes.B, L.A2, pal.A2 === pal.A ? '' : pal.A2, pal.A);
    }
    // the recipe for this track's own synthesized texture and bell/pluck voice (see cine-render.js)
    const texture = (r) => ({
      src: r.pick(['c_glass', 'c_bowvib', 'c_psalt', 'c_solovln', 'c_flute', 'c_chime', 'c_piano', 'c_clar', 'c_vibes', 'c_organ', 'c_vla', 'c_sax']),
      grain: r.range(0.09, 0.42), overlap: r.range(5, 10), spray: r.range(0.1, 0.9), jitter: r.range(3, 16), reverse: r.range(0, 0.6),
      oct: [r.range(0, 0.35), r.range(0, 0.12), r.range(0, 0.25)], // chance of a grain an octave up, a 12th up, an octave down
      motion: r.range(0.05, 0.3), depth: r.range(0.15, 0.6), tone: r.range(1400, 5200), width: r.range(0.5, 1),
    });
    const sig = {
      ...texture(rP),
      partials: [], bright: rP.range(0.6, 2.2), decay: rP.range(0.7, 2.6), attack: rP.chance(0.3) ? rP.range(0.03, 0.12) : rP.range(0.002, 0.008),
      seed: seed + '/' + id,
    };
    const stretch = rP.chance(0.5) ? 0 : rP.range(0.0005, 0.006), hollow = rP.chance(0.35);
    for (let k = 1; k <= 9; k++) {
      sig.partials.push({ f: k * Math.sqrt(1 + stretch * k * k) * (k > 2 && rP.chance(0.15) ? rP.range(0.98, 1.03) : 1), a: (hollow && k % 2 === 0 ? 0.15 : 1) * Math.pow(k, -sig.bright) * rP.range(0.4, 1.2) });
    }

    if (rs.extras) { // another take of the extras: a new texture, and other instruments may join in
      const r = R('extras palette', 'extras');
      pal.texture = r.chance(Math.max(0.6, cx.tex)); pal.harp = r.chance(0.45);
      Object.assign(sig, texture(r));
    }

    const rN = R('name');
    const words = MG.CINE.WORDS[cx.words];
    const name = th ? MG.nameOf(th.src.style, th.src.flavor, seed) : rN.pick(words[0]) + ' ' + rN.pick(words[1]);

    const ev = [];
    const song = {
      engine: 3, shape: arcName, start: form.start, settings, style: st, styleKey: settings.style, seed, name, flavorName: st.fname, flavorIndex: st.flavorIndex, introBars,
      bpm, barSec, beatSec, stepSec: beatSec / 4, swing: 0.5, bars, tail, meter,
      duration: settings.duration, endT: OFFSET + bars * barSec,
      keyPc, minor, mode, scalePcs: scale, ending, sections, events: ev, kickTimes: [], inst: { drums: 'none' },
      fadeOut: ending === 'fade' ? Math.min(7, Math.max(2.5, settings.duration * 0.15)) : 0,
      pal, sig, mix: cx.mix, hall: rP.range(cx.hall[0], cx.hall[1]),
    };
    const MN = { ionian: ' major', lydian: ' lydian', mixolydian: ' mixolydian', dorian: ' dorian', phrygian: ' phrygian' };
    song.keyName = T.NOTE_NAMES[keyPc] + (MN[mode] || ' minor');
    song.lift = lift ? { t: lift.time, shift: 2, keyName: T.NOTE_NAMES[mod12(keyPc + 2)] + (minor ? ' minor' : ' major') } : null;

    // ================================================================== harmony
    // All chapters' chords are written first, in a fixed order, so they don't depend on the track length.
    const tonic = minor ? 'i' : 'I';
    const W = WALK[mode];
    const startsB = Object.keys(W[tonic]).filter((k) => k !== 'v' && k !== 'iii');
    const pA = walkChords(rH, mode, rH.chance(0.7) ? tonic : WGT(rH, W[tonic]), 8);
    let bStart = WGT(rH, Object.fromEntries(startsB.map((k) => [k, W[tonic][k]])), pA[0]);
    const pB = walkChords(rH, mode, bStart, 8);
    const pC = walkChords(rH, mode, WGT(rH, W[tonic]), 4);
    const pB2 = pB.slice(); // the last climax ends differently
    { const tailB = walkChords(rH, mode, pB[4], 4); for (let i = 0; i < 4; i++) pB2[4 + i] = tailB[i]; }
    const pA2 = pA.slice(); // the theme returns with new chords under its second half
    { const alt = walkChords(rH, mode, WGT(rH, W[pA[2]] || W[tonic], pA[3]), 5); for (let i = 0; i < 5; i++) pA2[3 + i] = alt[i]; }
    const tint = {};
    const col = (sym) => (tint[sym] = tint[sym] || colour(rH, sym, cx.color, mode));
    const pedalIntro = rH.chance(0.55), pedalC = rH.chance(0.5), slowIntro = rH.chance(0.6);
    [pA, pA2, pB, pB2, pC].forEach((p) => p.forEach(col));

    const segs = [], onChorus = (s) => { const nx = sections[s.index + 1]; return s.type === 'B' || !!(s.flat && (s.type === 'intro' ? s.way === 'hook' || (nx && nx.type === 'B') : s.type === 'A' && s.out.has('tune') && s.sub % 2)); };
    const sheetOf = (s) => (onChorus(s) ? 'B' : s.type === 'C' || s.tag === 'P' ? 'C' : 'A'), sings = (s) => !s.flat || (!s.out.has('tune') && (s.tag !== 'P' || s.set));
    if (th) MG.THEME.follow(sections, sings, th.bars);
    if (lent) for (const s of sections) { // the chords of another song, bar by bar; what lasts two bars is one long chord
      const P = lent.sheet[sheetOf(s)], first = segs.length, ped = (s.type === 'intro' && pedalIntro && !(s.flat && s.I > 0.5)) || (s.type === 'C' && pedalC);
      for (let k = 0; k < s.bars; k++) P[MG.THEME.bar(k + s.from, P.length)].forEach((x, i, all) => {
        const b = (s.start + k) * bpb + x.st / 4, d = (all[i + 1] ? all[i + 1].st : bpb * 4) / 4 - x.st / 4, l = segs[segs.length - 1];
        if (segs.length > first && !i && k % 2 && l.sym === x.sym && l.d === bpb) { l.d += d; return; }
        const ch = T.parseChord(x.sym), key = keyPc + s.shift, pcs = ch.tones.map((t) => mod12(key + ch.root + t));
        segs.push({ b, d, sec: s, sym: x.sym, pcs, root: mod12(key + ch.root), bass: ped ? mod12(key) : null, key: mod12(key), triad: pcs.slice(0, 3), quality: ch.tones[1] });
      });
    }
    for (const s of lent ? [] : sections) {
      const nx = sections[s.index + 1];
      const src = s.type === 'B' ? (s.isPeak && s.occ > 0 ? pB2 : pB) : s.type === 'C' ? pC : s.flat && (s.type === 'intro' ? s.way === 'hook' || (nx && nx.type === 'B') : s.out.has('tune') && s.sub % 2) ? pB : s.type === 'A' ? (s.occ % 2 || s.tag === 'P' ? pA2 : pA) : pA;
      // songs: openings and build-ups run up to the end of the progression, neighbours of one kind carry it on, short returns take the other half
      const from = !s.flat ? 0 : s.tag === 'P' || (s.type === 'intro' && s.way !== 'hook') ? 8 - (s.bars % 8) : s.run + (s.type === 'A' && s.occ > 0 && !s.run && s.bars <= 4 ? 4 : 0);
      let k = 0;
      while (k < s.bars) {
        let sym, len = 1;
        if (s.flat && s.type !== 'C' && s.type !== 'outro') { len = pal.hr > 1 ? Math.min(pal.hr, s.bars - k) : 1; sym = src[Math.floor((k + from) / pal.hr) % 8]; }
        else if (s.type === 'intro') { len = slowIntro && s.bars - k >= 2 ? 2 : 1; sym = src[Math.floor(k / len) % 4]; }
        else if (s.type === 'C') { len = s.bars - k >= 2 ? 2 : 1; sym = src[Math.floor(k / 2) % 4]; }
        else if (s.type === 'outro') { const o = [tonic, src[1], src[2], minor ? 'iv' : 'IV'].filter((x) => W[x] || x === tonic); sym = o[k % o.length]; }
        else if (pal.hr > 1) { len = Math.min(pal.hr, s.bars - k); sym = src[(Math.floor(k / pal.hr) + (s.occ > 0 && s.bars <= 4 * pal.hr ? 4 : 0)) % 8]; }
        else sym = src[(k + (s.occ > 0 && s.bars <= 4 ? 4 : 0)) % 8]; // short returns use the second half, so they never repeat the first
        // lead into the next chapter with an open chord instead of a full stop
        if (nx && !nx.run && k + len >= s.bars && s.bars >= 4 && s.type !== 'outro' && !OPEN[mode].includes(sym)) sym = OPEN[mode][s.index % OPEN[mode].length];
        const ped = (s.type === 'intro' && pedalIntro && !(s.flat && s.I > 0.5)) || (s.type === 'C' && pedalC);
        const ch = T.parseChord(col(sym));
        const key = keyPc + s.shift, pcs = ch.tones.map((t) => mod12(key + ch.root + t));
        segs.push({ b: (s.start + k) * bpb, d: len * bpb, sec: s, sym, pcs, root: mod12(key + ch.root), bass: ped ? mod12(key) : null, key: mod12(key), triad: pcs.slice(0, 3), quality: ch.tones[1] });
        k += len;
      }
    }
    // suspended chords resolve inside the bar
    for (let i = 0; i < segs.length; i++) {
      const g = segs[i];
      if (g.quality === 5 && g.d >= 3) {
        const third = mod12(g.root + 4);
        const half = g.d / 2 === Math.floor(g.d / 2) ? g.d / 2 : Math.ceil(g.d / 2);
        segs.splice(i + 1, 0, Object.assign({}, g, { b: g.b + half, d: g.d - half, pcs: [g.root, third, mod12(g.root + 7)], triad: [g.root, third, mod12(g.root + 7)], quality: 4 }));
        g.d = half; i++;
      }
    }
    segs.forEach((g, i) => { g.i = i; g.scale = T.chordScale(scale.map((x) => mod12(x + g.sec.shift)), g.triad, g.key); });
    // bass line: prefer steps, use inversions to get them; roots at phrase starts
    let pb = 40;
    segs.forEach((g, i) => {
      const opts = [[g.root, 0], [g.triad[1], g.quality === 3 || g.quality === 4 ? 0.9 : 3], [g.triad[2], 1.9]];
      const firm = i === 0 || (g.b - g.sec.start * bpb) % (4 * bpb) === 0 || g.sec.type === 'B' && g.sec.isPeak && i % 2 === 0;
      let best = null, bc = 1e9;
      for (const [pc, c0] of g.bass != null ? [[g.bass, 0]] : opts) for (let m = 28; m <= 46; m++) {
        if (mod12(m) !== pc) continue;
        const d = Math.abs(m - pb);
        const c = (firm && pc !== g.root ? 3 : c0) + (d === 0 ? 0.6 : d <= 2 ? 0 : d <= 5 ? 0.8 : d <= 7 ? 1.3 : 2.4) + Math.abs(m - 37) * 0.09;
        if (c < bc) { bc = c; best = m; }
      }
      g.bm = pb = best;
    });
    const segAt = (beat) => { let lo = 0, hi = segs.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].b <= beat + 1e-6) lo = m; else hi = m - 1; } return segs[lo]; };
    song.segs = segs;

    const add = (part, inst, b0, b1, m, v, x) => {
      if (inst === 'harp') inst = 'c_harp';
      const t = tb(b0) + (x && x.dt || 0);
      const e = Object.assign({ part, inst, t: Math.max(0, t), d: Math.max(0.04, tb(b1) - t), m, v: clamp(v, 0.02, 1) }, x || {});
      delete e.dt;
      ev.push(e);
      return e;
    };
    /** Volume shape of a held note, following the arc of the piece. */
    const swell = (b0, b1, amt) => {
      const pts = [], n = b1 - b0 > 5 ? 5 : 3, base = Iat(b0) + 0.02;
      for (let i = 0; i < n; i++) {
        const p = i / (n - 1);
        pts.push([p, clamp((Iat(lerp(b0, b1 - 0.01, p)) + 0.02) / base, 0.6, 1.7) * (1 - amt + amt * Math.sin(Math.PI * (0.18 + 0.68 * p)))]);
      }
      return pts;
    };
    const dyn = (b) => 0.3 + 0.7 * Iat(b);

    // ================================================================== theme
    const rM = R('theme', 'melody');
    const motif = makeMotif(rM, meter), planA = makePlan(rM, motif, meter);
    // the climax theme grows out of the same motif: longer notes, wider or mirrored intervals
    const motifB = { a: rM.pick(CELLS[meter].long.concat(CELLS[meter].move.slice(0, 3))), b: motif.a, shape: motif.shape.map((x) => (Math.abs(x) >= 3 ? x : x + Math.sign(x) * (rM.chance(0.4) ? 1 : 0))) };
    if (rM.chance(0.35)) motifB.shape = motifB.shape.map((x) => -x);
    const planB = makePlan(rM, motifB, meter);
    const introLead = rM.pick(['frag', 'frag', 'none']);

    /** Turn a plan into notes with beats, for one section. */
    function rhythmOf(sec, plan, how, r) {
      const out = [];
      for (let k = 0; k < sec.bars; k++) {
        const b0 = (sec.start + k) * bpb;
        let { cell, ref } = plan[(k + (sec.sung || 0)) % 8];
        const lastBar = k === sec.bars - 1 && !(sec.flat && sections[sec.index + 1] && sections[sec.index + 1].run), phraseEnd = k % 4 === 3 || lastBar;
        if (how === 'frag' && k % 2 === 1) { if (out.length) out[out.length - 1].d += bpb * 0.75; continue; }
        if (how === 'augment') {
          if (k % 2 === 1) continue;
          cell = plan[(k / 2) % 8].cell.map((x) => x * 2); ref = plan[(k / 2) % 8].ref;
        }
        if (lastBar && sec.bars >= 4) cell = CELLS[meter].long[0];
        let s = 0, idx = 0;
        for (const d0 of cell) {
          const d = Math.abs(d0);
          if (d0 > 0 && b0 + s < (sec.start + sec.bars) * bpb) {
            const dd = Math.min(d, (sec.start + sec.bars) * bpb - b0 - s);
            // later statements are decorated: long notes get a turn or a passing note
            if (how === 'ornament' && dd >= 1.5 && !phraseEnd && r.chance(0.55)) {
              const cut = dd >= 2 ? 1 : 0.5;
              out.push({ b: b0 + s, d: dd - cut, ref: ref != null ? idx + ref * 0 : null, k });
              if (r.chance(0.5) && cut === 1) { out.push({ b: b0 + s + dd - 1, d: 0.5, pass: true, k }); out.push({ b: b0 + s + dd - 0.5, d: 0.5, pass: true, k }); } else out.push({ b: b0 + s + dd - cut, d: cut, pass: true, k });
            } else out.push({ b: b0 + s, d: dd, ref: ref === 0 ? idx : ref === 1 ? idx + 3 : null, k, end: phraseEnd });
            idx++;
          }
          s += d;
        }
      }
      if (out.length) { const l = out[out.length - 1]; l.last = true; }
      return out;
    }

    /** The borrowed tune in one section, in the same ways: as it is, decorated, in hints, or twice as slow. */
    function borrow(sec, id, who, how, r, reg) {
      const out = [], W = bpb * 4, last = (sec.start + sec.bars) * bpb, src = MG.THEME.place(tunes[id], RANGE[who], reg), wide = how === 'augment' ? 2 : 1;
      const fits = lent && sheetOf(sec) === id && wide === 1; // the chords underneath are the ones it was written over
      for (let k = 0; k < sec.bars; k += wide) {
        const j = MG.THEME.bar(wide > 1 ? k / 2 : k + sec.from, th.bars), b0 = (sec.start + k) * bpb, phraseEnd = k % 4 === 4 - wide || k + wide >= sec.bars;
        if (how === 'frag' && k % 2 === 1) { if (out.length) out[out.length - 1].d += bpb * 0.75; continue; }
        const list = src.filter((n) => n.k === j);
        list.forEach((n, i) => {
          const b = b0 + (n.st / 4) * wide, d = Math.min((n.d / 4) * wide, last - b), end = phraseEnd && i === list.length - 1; if (d < 0.2) return;
          let m = n.m + sec.shift;
          if (!fits) { const g = segAt(b), ok = n.strong || d >= 1 ? g.pcs : g.scale; if (!ok.includes(mod12(m))) for (const x of [1, -1, 2, -2, 3, -3]) if (ok.includes(mod12(m + x))) { m += x; break; } }
          const nx = list[i + 1], g = segAt(b + d - 0.01), way = nx ? Math.sign(nx.m - n.m) : 0;
          if (how === 'ornament' && d >= 1.5 && !end && way && r.chance(0.45)) { // a step on the way to the next note
            let y = m + way; while (!g.scale.includes(mod12(y)) && Math.abs(y - m) < 4) y += way;
            if (g.scale.includes(mod12(y)) && y !== nx.m + sec.shift) { const cut = d >= 2 ? 1 : 0.5; out.push({ b, d: d - cut, m, k }, { b: b + d - cut, d: cut, m: y, pass: true, k }); return; }
          }
          out.push({ b, d, m, k, end });
        });
      }
      out.forEach((n, i) => { const nx = out[i + 1]; if (nx && n.b + n.d > nx.b) n.d = nx.b - n.b; });
      if (out.length) out[out.length - 1].last = true;
      return out;
    }

    /** Give the rhythm its notes: the path through the scale that fits chords, motif shape and register best. */
    function pitchLine(notes, sec, range, shape, r, o) {
      if (!notes.length) return;
      const [lo, hi] = range, L = [], total = sec.bars * bpb, wide = 0.55 + 0.45 * sec.I;
      const mid = lerp(lo, hi, o.reg);
      notes.forEach((n, i) => {
        const g = segAt(n.b), beat = (n.b - sec.start * bpb) % bpb;
        const strong = beat === 0 || n.d >= 1.5 || (meter === 4 && beat === 2) || (meter === 6 && beat === 1.5);
        const p = (n.b - sec.start * bpb) / total, ph = ((n.b / bpb - sec.start) % 4) / 4;
        const target = mid + (hi - lo) * wide * (0.2 * Math.sin(Math.PI * ph) + o.rise * (Math.sin(Math.PI * Math.min(1, p * 1.25)) - 0.4) * 0.5);
        const cands = [];
        for (let m = lo; m <= hi; m++) {
          const pc = mod12(m);
          if (!g.scale.includes(pc)) continue;
          let c = Math.abs(m - target) * 0.11 + r.float() * 0.9;
          const inCh = g.pcs.includes(pc);
          if (!inCh) c += strong && !n.pass ? 2.6 + Math.min(2, n.d) * 0.7 : 0.35;
          if (n.end || n.last) c += g.triad.includes(pc) ? 0 : 2.5;
          if (n.last && o.close) c += pc === g.key ? 0 : pc === g.triad[1] ? 0.8 : 1.8;
          if (o.against) { const q = o.against(n.b); if (q != null) { const iv = mod12(m - q); if (iv === 1 || iv === 11 || iv === 6) c += 3; if (iv === 0) c += 1.4; } }
          cands.push({ m, c, inCh, deg: Math.round(((m - 60) * 7) / 12) });
        }
        const prev = L[i - 1];
        for (const a of cands) {
          if (!prev) { a.t = a.c; continue; }
          a.t = 1e9;
          for (const b of prev) {
            const d = a.m - b.m, ad = Math.abs(d);
            let c = ad === 0 ? 1.1 : ad <= 2 ? 0 : ad <= 4 ? 0.55 : ad <= 7 ? 1.2 : ad <= 9 ? 2.4 : ad === 12 ? 2 : 4.5;
            if (n.ref != null && n.ref > 0 && shape) c = c * 0.45 + Math.abs(a.deg - b.deg - shape[(n.ref - 1) % shape.length]) * 0.75;
            if (n.pass) c += ad > 0 && ad <= 2 ? 0 : 2.2;
            if (!b.inCh && ad > 2) c += 1.6; // tensions resolve by step
            const s = b.t + c + a.c;
            if (s < a.t) { a.t = s; a.from = b; }
          }
        }
        L.push(cands);
      });
      let cur = L[L.length - 1].reduce((a, b) => (b.t < a.t ? b : a));
      for (let i = L.length - 1; i >= 0; i--) { notes[i].m = cur.m; cur = cur.from; }
    }

    const line = [], written = [], heard = { A: [], B: [] }; // the main melody as sounding, so other parts can avoid it, and as written; heard: where the theme is stated in full
    const melodyAt = (b) => { for (const n of written) if (b >= n.b - 1e-6 && b < n.b + n.d) return n.m; return null; };
    const melodyMoves = (b) => written.some((n) => Math.abs(n.b - b) < 0.01);

    function playLine(notes, who, part, gain, r, o) {
      const inst = INST_OF[who], held = SUSTAINS.has(who);
      let prev = null;
      notes.forEach((n, i) => {
        const nx = notes[i + 1], g = segAt(n.b), ph = ((n.b / bpb - g.sec.start) % 4) / 4;
        const joined = nx && nx.b - (n.b + n.d) < 0.05;
        mark(r, 'line' + who + part + (o.oct || 0) + (o.x ? Object.keys(o.x)[0] : '') + n.b);
        const shape = 0.86 + 0.2 * Math.sin(Math.PI * clamp(ph + 0.1, 0, 1)) + (nx && nx.m < n.m && prev && prev.m < n.m ? 0.06 : 0);
        const v = gain * (0.5 + 0.5 * Iat(n.b)) * shape * (n.pass ? 0.86 : 1) * (0.96 + 0.08 * r.float());
        const x = { dt: r.gauss() * (held ? 0.012 : 0.007) + (held ? -0.02 : 0) };
        if (held) {
          x.leg = !!(prev && prev.b + prev.d > n.b - 0.05);
          const peak = n.d >= 2 ? 0.45 : 0.3;
          x.x = n.d >= 1 ? [[0, 0.8], [peak, 1.06], [1, n.end ? 0.55 : 0.88]] : null;
          if (joined) x.over = 0.07;
        } else if (who === 'piano' || who === 'chime' || who === 'sig') x.ring = who === 'piano' ? Math.min(2.2, beatSec * 1.5) : 3;
        else if (RINGS[who]) x.ring = RINGS[who];
        // players breathe (or lift the bow) at the end of a phrase
        const breath = held && n.end && nx && n.d >= 1.5 ? (BLOWN.has(who) ? 0.5 : 0.25) : 0;
        if (breath) x.over = 0.02;
        add(part, inst, n.b, n.b + n.d * (held && !joined ? 0.94 : 1) - breath, n.m + (o.oct || 0), v, Object.assign(x, o.x || {}));
        prev = n;
      });
    }

    // chapters without a tune are fine, but never so many in a row that the track feels empty
    const stepIn = new Map();
    const leadOf = (s) => stepIn.get(s) || castOf(s);
    const castOf = (s) => {
      if (s.flat && s.type !== 'outro') { // songs: the tune rests in instrumentals, build-ups and most openings
        if (s.out.has('tune') || (s.tag === 'P' && !s.set)) return null;
        if (s.type === 'intro' && s.way !== 'short' && s.way !== 'slow') return s.way === 'hook' ? pal.B || pal.A || pal.A2 || 'vln' : null;
      }
      if (s.type === 'intro') return introLead === 'none' || s.bars < 2 ? null : !pal.A ? null : pal.accomp === 'piano' && pal.A === 'piano' ? 'sig' : pal.A === 'vln' ? 'solo' : pal.A;
      if (s.type === 'A') return s.occ % 2 ? pal.A2 : pal.A;
      if (s.type === 'B') return pal.B;
      if (s.type === 'C') return pal.C;
      if (!pal.A) return null;
      return s.bars >= 2 ? (pal.A === 'piano' || pal.accomp !== 'piano' ? pal.A : 'piano') : null;
    };
    const mostQuiet = cx.quiet || (cx.L && cx.L.drone ? 16 : 11);
    let quiet = 0;
    for (const s of sections) {
      const len = s.bars * barSec;
      if (s.tag === 'Z') continue;
      if (castOf(s) || s.type === 'outro' || s.set) { quiet = 0; continue; }
      if (quiet + len > mostQuiet && s.bars >= 2 && !(s.flat && s.type === 'intro')) { stepIn.set(s, s.type === 'B' ? pal.B || pal.A2 || 'vln' : s.type === 'intro' ? 'sig' : pal.A2 || pal.C || 'sig'); quiet = 0; } else quiet += len;
    }
    for (const s of sections) {
      const who = leadOf(s);
      if (!who) continue;
      const r = new RNG(seed + '.' + (rs.melody || 0), 'cine2/line/' + s.type + s.occ + (s.sung ? '+' + s.sung : ''));
      const isB = s.type === 'B', hook = s.way === 'hook';
      const how = hook || (s.flat && s.type === 'A' && !s.sung && !s.occ) ? 'plain' : s.sung ? 'ornament' : s.type === 'intro' || s.type === 'outro' ? 'frag' : s.type === 'C' ? (s.occ % 2 ? 'frag' : 'augment') : s.occ ? 'ornament' : 'plain';
      const id = isB || hook ? 'B' : 'A', tune = tunes[id === 'A' && s.type === 'intro' && lent && sheetOf(s) === 'B' ? 'B' : id], range = RANGE[who], notes = tune ? borrow(s, tune === tunes[id] ? id : 'B', who, how, r, isB ? 0.58 : 0.45) : rhythmOf(s, isB || hook ? planB : planA, how, r);
      if (how === 'plain' || how === 'ornament') heard[id].push({ s, notes, at: tune ? s.from : s.sung || 0, loop: tune ? th.bars : 8 });
      if (!tune) pitchLine(notes, s, range, (isB || hook ? motifB : motif).shape, r, { reg: isB ? 0.56 + 0.08 * Math.min(1, s.occ) : s.type === 'A' ? 0.4 + 0.08 * Math.min(2, s.occ) : 0.42, rise: isB ? 0.5 : 0.25, close: !sections[s.index + 1] || s.type === 'outro' });
      written.push(...notes);
      const sung = drawn ? notes.filter((n) => more(n.b) >= 0 || Iat(n.b) >= 0.15) : notes; // where a curve goes almost to nothing, the tune rests too
      line.push(...sung);
      playLine(sung, who, 'melody', hook ? 1 : s.type === 'intro' || s.type === 'outro' ? 0.7 : 0.92, r, {});
      const I = s.I, over = (th) => (drawn ? sung.filter((n) => force(s, n.b) > th) : I > th ? notes : []);
      const grand = isB && !cx.plain ? sung : drawn && !cx.plain && s.type === 'A' ? sung.filter((n) => more(n.b) > 0 && Iat(n.b) > 0.72) : []; // a verse that was raised to a chorus gets the same treatment
      const strong = (th) => (grand === sung ? over(th) : grand.filter((n) => force(s, n.b) > th));
      if (grand.length) {
        // the big statement is doubled in octaves and by the horns, like a full orchestra
        if (who === 'vln') {
          playLine(grand, 'vln', 'melody', 0.62 * (0.5 + 0.5 * I), r, { oct: -12, x: { div: 1 } });
          playLine(strong(cx.brass).filter((n) => !n.pass), 'horn', 'melody', 0.62, r, { oct: notes[0].m - 12 > 72 ? -24 : -12 });
        } else if (who !== 'piano') playLine(strong(0.55), 'vln', 'melody', 0.4, r, { oct: RANGE[who][0] < 60 ? 12 : 0, x: { div: 1 } });
        if (pal.accomp === 'piano' && pal.octaves) playLine(strong(0.6), 'piano', 'melody', 0.5, r, {});
      }
      if (!(isB && !cx.plain) && s.type === 'A' && s.occ > 0 && who === 'vc') playLine(over(0.5).filter((n) => !grand.includes(n)), 'vln', 'melody', 0.42, r, { oct: 12, x: { div: 1 } });
      mark(r, 'counter' + s.index);

      // ---------------- counter-melody: a second voice that moves while the theme holds
      if ((s.type === 'A' && s.occ > 0) || (isB && (s.occ > 0 || s.bars >= 8))) {
        const cw = pal.counter === who ? (who === 'vc' ? 'clar' : 'vc') : pal.counter;
        const cn = [];
        for (let b = s.start * bpb; b < (s.start + s.bars) * bpb;) {
          let d = r.pick(meter === 4 ? [2, 2, 4, 1] : meter === 3 ? [3, 2, 1] : [1.5, 1.5, 3]);
          d = Math.min(d, bpb - ((b - s.start * bpb) % bpb));
          if (melodyMoves(b) && melodyMoves(b + 0.5) && r.chance(0.5)) { b += Math.min(1, d); continue; }
          cn.push({ b, d, end: false });
          b += d;
        }
        if (isB && s.occ === 0) cn.splice(0, Math.floor(cn.length / 2)); // it joins halfway
        pitchLine(cn, s, COUNTER_RANGE[cw], null, r, { reg: 0.55, rise: 0.3, against: melodyAt });
        playLine(drawn ? cn.filter((n) => more(n.b) >= 0 || Iat(n.b) >= 0.35) : cn, cw, 'melody', 0.56, r, { x: { ctr: COUNTER_RANGE[cw][0] - 3 } });
      }
    }

    const who3 = (w) => pal.A === w || pal.A2 === w || pal.B === w;
    // ================================================================== strings bed: four independent voices
    const rS = R('strings', 'chords');
    const BED = who3('organ') ? cx.bed.map((x) => x + 0.1) : cx.bed;
    const VOICES = [
      { id: 'vc', inst: 'c_vc', lo: 40, hi: 57, th: BED[0], g: 0.74 }, { id: 'vla', inst: 'c_vla', lo: 51, hi: 67, th: BED[1], g: 0.7 },
      { id: 'vl2', inst: 'c_vln', lo: 58, hi: 74, th: BED[2], g: 0.62, div: 1 }, { id: 'vl1', inst: 'c_vln', lo: 64, hi: 81, th: BED[3], g: 0.6 },
    ];
    let pv = [48, 57, 64, 69];
    for (const g of segs) {
      const third = g.triad[1];
      const opts = VOICES.map((v, k) => { const o = []; for (let m = v.lo; m <= v.hi; m++) if (g.pcs.includes(mod12(m)) && Math.abs(m - pv[k]) <= 9) o.push(m); return o.length ? o : [pv[k]]; });
      let best = null, bc = 1e9;
      for (const a of opts[0]) for (const b of opts[1]) { if (b < a) continue; for (const c of opts[2]) { if (c <= b) continue; for (const d of opts[3]) {
        if (d <= c) continue;
        const v = [a, b, c, d], pcs = v.map(mod12);
        let cost = 0;
        v.forEach((m, k) => { const q = Math.abs(m - pv[k]); cost += q === 0 ? 0 : q <= 2 ? 0.25 : q * 0.33; });
        const n3 = pcs.filter((x) => x === third).length;
        cost += n3 === 0 ? 4 : n3 > 1 ? 1.6 : 0;
        cost += (4 - new Set(pcs).size) * 0.7;
        if (!pcs.includes(g.root)) cost += 1.2;
        if (b - a < 4 && a < 52) cost += 2;
        if (d - a > 32) cost += 1;
        if (d - pv[3] === a - pv[0] && d !== pv[3] && mod12(d - a) % 7 === 0) cost += 1.5; // no parallel fifths/octaves outside
        if (cost < bc) { bc = cost; best = v; }
      } } }
      g.v = best || pv; pv = g.v;
    }
    if (drawn) for (let i = 0; i < segs.length; i++) { // a chord that lasts over a step of the curve is struck again there
      const g = segs[i];
      for (let b = (Math.floor(g.b / bpb + 1e-6) + 1) * bpb; b < g.b + g.d - 1e-6; b += bpb) if (more(b) !== more(b - bpb)) { segs.splice(i + 1, 0, Object.assign({}, g, { b, d: g.b + g.d - b })); g.d = b - g.b; break; }
    }
    const after = (g) => segs[segs.indexOf(g) + 1];
    const on = VOICES.map(() => null);
    const flush = (k) => {
      const n = on[k]; on[k] = null;
      if (!n) return;
      const v = VOICES[k], i = Iat(n.b);
      const trem = n.trem;
      mark(rS, 'bed' + k + '/' + n.b);
      add('chords', trem ? 'c_trem' : v.inst, n.b, n.b + n.d, n.m, v.g * dyn(n.b) * (trem ? 0.72 : 1), { x: swell(n.b, n.b + n.d, 0.16), atk: n.fresh ? (n.sec.flat ? lerp(0.55, 0.04, i) : lerp(0.9, 0.18, i)) : lerp(0.35, 0.12, i), over: 0.18, leg: !n.fresh, dt: rS.gauss() * 0.014, div: v.div });
    };
    for (const g of segs) {
      const s = g.sec, I = Iat(g.b + 0.01), who = leadOf(s), nx = toward(s);
      const endB = (s.start + s.bars) * bpb;
      const building = nx && nx.type === 'B' && opens(nx) > force(s, g.b) + 0.15 && endB - g.b <= 2 * bpb;
      VOICES.forEach((v, k) => {
        const act = I >= v.th * (s.type === 'outro' ? 0.5 : 1) && !(v.id === 'vl1' && who === 'vln');
        const trem = k !== 1 && (building && k >= 2 && cx.perc > 0 || (cx.trem && s.type !== 'B' && I < 0.6 && k >= 2 && (s.index % 2 === 0) && cx.trem > 0.5));
        const p = on[k];
        if (!act) { flush(k); return; }
        if (p && p.m === g.v[k] && p.sec === s && p.trem === trem && p.d < 4 * bpb && more(p.b) === more(g.b)) { p.d += g.d; return; }
        const fresh = !p || p.sec !== s;
        flush(k);
        on[k] = { b: g.b, d: g.d, m: g.v[k], sec: s, fresh, trem };
      });
    }
    // a breath of silence before the biggest arrival
    VOICES.forEach((v, k) => flush(k));

    // ================================================================== accompaniment
    const rC = R('accomp', 'chords');
    const openVoicing = (g, low) => {
      const out = [];
      let m = low;
      while (mod12(m) !== g.root) m++;
      out.push(m, m + 7 + (g.triad[2] === mod12(g.root + 7) ? 0 : g.triad[2] === mod12(g.root + 6) ? -1 : 0));
      let q = out[1];
      const upper = T.unique([g.triad[1], ...g.pcs.slice(3), g.root, g.triad[2]]);
      for (let i = 0; i < 6; i++) { let n = q + 2; while (!upper.includes(mod12(n))) n++; if (n > low + 40) break; out.push(n); q = n; }
      return out;
    };
    function makeFigure(r, steps) {
      const f = [0];
      const top = r.int(3, 5), dir = r.chance(0.7) ? 1 : -1;
      let c = 0, d = 1;
      for (let i = 1; i < steps; i++) {
        c += d * r.pick([1, 1, 1, 2]);
        if (c >= top) { c = top; d = -1; } else if (c <= 1) { c = Math.max(1, c); d = 1; }
        if (r.chance(0.15)) d = -d;
        f.push(clamp(c, 1, 6));
      }
      if (dir < 0) { const h = f.slice(1).reverse(); return [0, ...h]; }
      return f;
    }
    const grid = meter === 6 ? 0.5 : rC.pick(cx.swing ? [0.5] : [0.5, 0.5, 0.5, 1 / 3]);
    const figs = {};
    ['intro', 'A', 'A2', 'B', 'B2', 'C', 'outro'].forEach((k) => { figs[k] = { f: makeFigure(rC, Math.round(bpb / grid)), order: [...Array(Math.round(bpb / grid)).keys()].slice(1).map((i) => [i, rC.float() - (i * grid) % 1 === 0 ? 0.4 : 0]).sort((a, b) => a[1] - b[1]).map((x) => x[0]) }; });
    const acc = pal.accomp;
    const ACC_INST = { piano: 'c_piano', pulse: 'c_piano', guitar: 'guitar', harp: 'harp', pizz: 'c_pizz', sigarp: 'sigp', spic: 'c_spic', marimba: 'c_marimba', vibes: 'c_vibes', hpsi: 'c_hpsi', zither: 'c_zither', organ: 'c_organ' };
    const FIG3 = { marimba: [48, 0.5], vibes: [53, 1.6], hpsi: [43, 0.4], zither: [45, 1.2], organ: [48, 0.25] }; // lowest note, how long notes ring
    const accGain = { piano: 0.6, pulse: 0.55, guitar: 0.72, harp: 0.62, pizz: 0.62, sigarp: 0.42, spic: 0.6, marimba: 0.6, vibes: 0.55, hpsi: 0.5, zither: 0.6, organ: 0.42 }[acc];
    for (const g of segs) {
      const s = g.sec, fk = (s.type === 'A' || s.type === 'B') && s.occ % 2 ? s.type + '2' : s.type;
      for (let b0 = g.b; b0 < g.b + g.d - 1e-6;) {
        const barB = Math.floor(b0 / bpb + 1e-6) * bpb, b1 = Math.min(barB + bpb, g.b + g.d);
        const I = Iat(b0), bar = barB / bpb - s.start;
        mark(rC, 'accomp' + b0);
        const { f, order } = figs[fk];
        const hold = Math.min(g.b + g.d, b0 + 2 * bpb);
        if (acc === 'piano' || acc === 'harp' || acc === 'guitar' || acc === 'pizz' || acc === 'sigarp' || FIG3[acc] || (acc === 'pulse' && (I < 0.42 || s.type === 'C' || s.type === 'intro'))) {
          const vo = openVoicing(g, FIG3[acc] ? FIG3[acc][0] : acc === 'guitar' ? 40 : acc === 'pizz' ? 43 : acc === 'sigarp' ? 60 : acc === 'harp' ? 43 : I > 0.7 ? 34 : 38);
          // the figure fills in as the music grows
          const dens = clamp((acc === 'pizz' ? 0.15 : 0.22) + I * 1.05, 0.2, 1), playing = new Set([0, ...order.slice(0, Math.round(order.length * dens))]);
          const skipBar = s.type === 'intro' && bar % 2 === 1 && I < 0.2;
          for (let i = 0; i < f.length; i++) {
            const b = barB + i * grid;
            if (b < b0 - 1e-6 || b >= b1 - 1e-6 || skipBar) continue;
            const first = Math.abs(b - b0) < 1e-6;
            if (!playing.has(i) && !first) continue;
            let idx = first ? 0 : f[i];
            if (!first && rC.chance(0.16)) idx = clamp(idx + rC.pick([-1, 1]), 1, vo.length - 1);
            const m = vo[Math.min(idx, vo.length - 1)];
            const onBeat = Math.abs(b - Math.round(b)) < 1e-6;
            const v = accGain * (0.42 + 0.5 * I) * (first ? 1.08 : onBeat ? 0.92 : 0.78) * (0.92 + 0.16 * rC.float());
            add('chords', ACC_INST[acc], b, Math.max(b + grid, hold), m, v, { dt: rC.gauss() * 0.007, ring: FIG3[acc] ? FIG3[acc][1] : acc === 'piano' || acc === 'pulse' ? 0.5 : 1.2 });
          }
          // full left hand and rolled chords for the climax
          if (acc === 'piano' && I > 0.62 && Math.abs(b0 - g.b) < 1e-6) {
            add('chords', 'c_piano', b0, hold, vo[0] - 12 >= 24 ? vo[0] - 12 : vo[0], 0.62 * dyn(b0), { ring: 0.5 });
            const ch = T.voiceChord(g.triad, 65, null, 3);
            ch.forEach((m, k) => add('chords', 'c_piano', b0, hold, m, 0.5 * dyn(b0), { dt: 0.012 * k, ring: 0.5 }));
          }
        } else if (acc === 'pulse') {
          // repeated right-hand chords that gently change shape
          const ch = T.voiceChord(g.pcs, 64 + (s.type === 'B' ? 5 : 0), null, 4), sub = I > 0.55 || meter === 6 ? 0.5 : 1;
          for (let b = b0, i = 0; b < b1 - 1e-6; b += sub, i++) {
            const acct = meter === 6 ? (i % 3 === 0 ? 1 : 0.72) : [1, 0.68, 0.84, 0.7, 0.92, 0.68, 0.84, 0.74][i % 8];
            ch.forEach((m, k) => { if (k === 1 && i % 2 && rC.chance(0.3)) return; add('chords', 'c_piano', b, b + sub * 0.95, m, accGain * (0.35 + 0.55 * I) * acct * (0.94 + 0.12 * rC.float()), { dt: rC.gauss() * 0.005, ring: 0.35 }); });
          }
          const lo = openVoicing(g, 30)[0];
          if (Math.abs(b0 - g.b) < 1e-6) [lo, lo + 12].forEach((m) => add('chords', 'c_piano', b0, hold, m, 0.55 * dyn(b0), { ring: 0.4 }));
        }
        b0 = b1;
      }
    }

    // ---------------- ostinato: a short string figure with its own accents (its length may not match the bar)
    const rO = R('ostinato', 'chords');
    const oDraw = meter === 6 ? 0.5 : rO.pick([0.5, 0.25, 0.5]), fast = cx.grid && meter !== 6 && !classic, oGrid = fast ? (bpm > 152 ? 0.5 : cx.grid) : oDraw, oDrawn = rO.pick(meter === 6 ? [6, 6, 9] : [8, 6, 8, 12, 16, 7]), oLen = fast ? { 6: 16, 7: 16 }[oDrawn] || oDrawn : oDrawn;
    const oCell = []; { let c = 0; for (let i = 0; i < oLen; i++) { oCell.push(c); c = rO.pick(i % 2 ? [0, 0, 1, 2] : [1, 2, 3, 2, 4]); } }
    const oHits = rO.pick([3, 3, 5, 4]), oAcc = new Set(euclid(fast ? { 8: 3, 12: oHits > 3 ? 5 : 4, 16: oHits > 3 ? 6 : 5 }[oLen] : oHits, oLen, 0)); // at speed the accents push in threes and twos
    if (acc === 'spic' || pal.ost) {
      let i = 0;
      for (let b = 0; b < beats - 1e-6; b += oGrid, i++) {
        const g = segAt(b), I = Iat(b), s = g.sec;
        const from = acc === 'spic' ? (s.type === 'intro' ? 0.12 : 0.18) : 0.56;
        mark(rO, 'ostinato' + i);
        if (I < from || s.type === 'outro' || (s.type === 'C' && I < 0.4)) continue;
        const t5 = g.triad[2], base = 48 + mod12(g.root - 48);
        const pool = [base, base + mod12(t5 - g.root), base + 12, base + mod12(g.triad[1] - g.root) + 12, base + 12 + mod12(t5 - g.root)];
        const ac = oAcc.has(i % oLen), v = (0.34 + 0.5 * I) * (ac ? 1 : 0.58) * (0.92 + 0.16 * rO.float());
        const m = pool[oCell[i % oLen]];
        if (oGrid === 0.25 && I < 0.45 && i % 2) continue;
        add('chords', 'c_spic', b, b + oGrid, m, v * 0.66, { dt: rO.gauss() * 0.006 });
        if (I > 0.5) add('chords', 'c_spic', b, b + oGrid, m - 12, v * 0.56, { dt: rO.gauss() * 0.006 });
        if (I > 0.74) add('chords', 'c_spic', b, b + oGrid, m + 12, v * 0.5, { dt: rO.gauss() * 0.006 });
      }
    }

    // ---------------- brass
    for (const g of segs) {
      const I = Iat(g.b);
      mark(rC, 'brass' + g.b);
      if (I < cx.brass || g.sec.type === 'outro' || (g.sec.type === 'intro' && !g.sec.flat)) continue;
      const ch = T.voiceChord(g.triad, 57, null, 3);
      ch.forEach((m, k) => add('chords', 'c_horn', g.b, g.b + g.d, m, 0.5 * I, { x: [[0, 0.72], [0.55, 1.05], [1, 0.8]], atk: 0.14, over: 0.1, dt: rC.gauss() * 0.012, div: k % 2 }));
      if (I > Math.max(0.78, cx.brass + 0.15)) {
        const r0 = g.bm + (g.bm < 34 ? 12 : 0);
        add('chords', 'c_low', g.b, g.b + g.d, r0, 0.62 * I, { x: [[0, 0.7], [0.6, 1.08], [1, 0.82]], atk: 0.1, over: 0.06 });
        add('chords', 'c_low', g.b, g.b + g.d, r0 + 12 <= 58 ? r0 + 12 : r0 + 7, 0.5 * I, { x: [[0, 0.7], [0.6, 1.08], [1, 0.82]], atk: 0.1, over: 0.06 });
      }
    }

    // ================================================================== bass
    const rB = R('bass', 'bass');
    const bassMove = rB.pick(['hold', 'hold', 'pulse', 'walk']), bassSub = rB.range(0.5, 0.75);
    const chug = cx.chug && !classic ? R('chug', 'bass').pick(meter === 4 ? [[[0, 1.5, 3], [0, 0.75, 1.5, 2.5, 3, 3.5]], [[0, 1.5, 2.5], [0, 0.5, 1.5, 2, 2.5, 3.5]], [[0, 2, 3.5], [0, 0.75, 1.5, 2, 2.75, 3.5]], [[0, 0.75, 2, 2.75], [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]]] : meter === 6 ? [[[0, 1.5], [0, 1, 1.5, 2.5]], [[0, 1, 1.5], [0, 0.5, 1, 1.5, 2, 2.5]]] : [[[0, 1.5], [0, 0.75, 1.5, 2.5]]]) : null;
    if (!cx.bass || cx.bass === 'both') for (const g of segs) {
      const s = g.sec, I = Iat(g.b), nx = after(g);
      mark(rB, 'bass' + g.b);
      if (I < 0.2 && s.type !== 'C') continue;
      const m = g.bm;
      if (chug && I > 0.42 && s.type !== 'C') { // the basses strike the accents, low and short
        const cell = chug[(I > 0.72 ? 1 : 0)];
        for (let b1 = Math.floor(g.b / bpb + 1e-6) * bpb; b1 < g.b + g.d - 1e-6; b1 += bpb) cell.forEach((q, i) => {
          const b = b1 + q, z = Math.min(b + 0.5, g.b + g.d);
          if (b < g.b - 1e-6 || b >= g.b + g.d - 1e-6) return;
          add('bass', 'c_cb', b, z, m, 0.86 * dyn(b) * (i ? 0.86 : 1), { atk: 0.014, over: 0.05, x: [[0, 1], [1, 0.45]], dt: rB.gauss() * 0.004 });
          if (I > bassSub) add('bass', 'c_sub', b, z, m < 31 ? m + 12 : m, (i ? 0.44 : 0.58) * I, { atk: 0.01 });
        });
        continue;
      }
      if (bassMove === 'pulse' && I > 0.6 && s.type === 'B') {
        const st0 = meter === 6 ? 1.5 : meter === 3 ? 1 : 2;
        for (let b = g.b; b < g.b + g.d - 1e-6; b += st0) add('bass', 'c_cb', b, Math.min(b + st0, g.b + g.d), m, 0.8 * dyn(b) * (b === g.b ? 1 : 0.86), { atk: 0.05, over: 0.03, x: [[0, 1], [1, 0.75]], dt: rB.gauss() * 0.01 });
      } else {
        let end = g.b + g.d;
        if (bassMove === 'walk' && I > 0.4 && nx && nx.sec === s && g.d >= 3 && Math.abs(nx.bm - m) >= 3) {
          const step = g.scale.map((pc) => { let q = nx.bm + (nx.bm > m ? -3 : 1); while (mod12(q) !== pc) q++; return q; }).filter((q) => Math.abs(q - nx.bm) <= 2 && q !== nx.bm)[0];
          if (step) { end -= 1; add('bass', 'c_cb', end, end + 1, step, 0.68 * dyn(end), { leg: true, over: 0.08 }); }
        }
        add('bass', 'c_cb', g.b, end, m, 0.78 * dyn(g.b), { x: swell(g.b, end, 0.1), atk: lerp(0.4, 0.09, I), over: 0.1, leg: g.i > 0 && I < 0.6, dt: rB.gauss() * 0.012 });
      }
      if (I > bassSub) add('bass', 'c_sub', g.b, g.b + g.d, m < 31 ? m + 12 : m, 0.55 * I, { atk: 0.06 });
    }

    // ================================================================== percussion: patterns that gain notes as the arc rises
    const rD = R('perc', 'drums');
    const steps = meter === 4 ? 16 : 12, stB = bpb / steps, loopBars = 2;
    const ranked = [];
    for (let i = 0; i < steps * loopBars; i++) ranked.push([i, (i % steps === 0 ? 3 : i % (steps / 2) === 0 ? 1.6 : i % 4 === 0 ? 0.8 : i % 2 === 0 ? 0.55 : 0) + rD.float() * 1.5]);
    ranked.sort((a, b) => b[1] - a[1]);
    const tomSet = ranked.map((x) => x[0]);
    const granEvery = rD.pick([1, 1, 2]), usesTimp = rD.chance(0.7), tomInst = rD.pick(['tom', 'tom', 'giant']);
    const struck = {}; // how often something was hit at one moment
    const D = (inst, b, v, x) => { if (marks) { const at = inst + b.toFixed(3); mark(rD, 'hit' + at + '/' + (struck[at] = (struck[at] || 0) + 1)); } return blow(inst, b, v, x); };
    const blow = (inst, b, v, x) => ev.push(Object.assign({ part: 'drums', inst, t: Math.max(0, tb(b) + rD.gauss() * 0.004), d: 0, m: 0, v: clamp(v, 0.05, 1) }, x || {}));
    for (let k = 0; k < bars; k++) {
      const b0 = k * bpb, I = Iat(b0), s = secAt(b0 + 0.01), inS = k - s.start, lastBar = inS === s.bars - 1, nx = toward(s);
      const toB = lastBar && nx && nx.type === 'B' && s.type !== 'B';
      mark(rD, 'perc' + k);
      if (cx.perc >= 1 && I > 0.55 && inS % granEvery === 0) D('gran', b0, 0.32 + 0.6 * I);
      if (usesTimp && cx.perc >= 1 && I > 0.6 && inS % 2 === 0) { const g = segAt(b0); D('timp', b0, 0.25 + 0.6 * I, { m: 41 + mod12(g.root - 41) }); }
      if (cx.perc >= 2 && I > (cx.perc === 3 ? 0.36 : 0.52)) {
        const n = Math.round(lerp(2, cx.perc === 3 ? 15 : 9, clamp((I - 0.35) / 0.6, 0, 1)));
        const set = tomSet.slice(0, n);
        for (const q of set) if (Math.floor(q / steps) === inS % loopBars && !(toB && pal.breath && (q % steps) >= steps * 0.75)) D(I > 0.8 && q % steps === 0 ? 'giant' : tomInst, b0 + (q % steps) * stB, (0.26 + 0.55 * I) * (q % 4 === 0 ? 1 : 0.7) * (0.88 + 0.24 * rD.float()));
        if (toB || (lastBar && s.type === 'B' && nx)) for (let i = steps / 2; i < steps; i++) if (i % 2 === 0 || I > 0.6) D('tom', b0 + i * stB, 0.22 + 0.6 * ((i - steps / 2) / (steps / 2)) * I + 0.1);
      }
    }
    sections.forEach((s, i) => {
      if (!i) { // a track that starts at full strength says so
        const I = opens(s); if (s.flat && I > 0.6 && cx.perc > 0 && s.way !== 'hit') { D('cym', 0, 0.35 + 0.45 * I); D(cx.perc > 1 ? 'giant' : 'gran', 0, 0.45 + 0.5 * I); if (usesTimp) D('timp', 0, 0.4 + 0.5 * I, { m: 41 + mod12(segAt(0).root - 41) }); }
        return;
      }
      const p = sections[i - 1], sI = opens(s), up = sI - closes(p), b = s.start * bpb;
      mark(rD, 'arrive' + i);
      if (s.run && !s.isPeak && !(more(b) > more(b - 1))) return;
      if (s.tag === 'Z') { // a roll that breaks off
        if (s.stop < 2 && cx.perc > 0 && p.I1 > 0.5) { D('swell4', b, 0.3 + 0.4 * p.I1, { land: true }); D(usesTimp ? 'timproll' : 'granroll', b, 0.35 + 0.35 * p.I1, { land: true, m: 41 + mod12(s.shift + keyPc + 7 - 41) }); }
        return;
      }
      if (up > 0.12 && p.tag !== 'Z' && (cx.perc > 0 || rD.chance(0.6))) {
        D(up > 0.3 || s.isPeak ? (p.bars * barSec > 7 && rD.chance(0.5) ? 'swell8' : 'swell4') : 'swell2', b, 0.3 + 0.5 * sI, { land: true });
        if (cx.perc > 0 && sI > 0.55) { if (usesTimp) D('timproll', b, 0.35 + 0.4 * sI, { land: true, m: 41 + mod12(s.shift + keyPc + 7 - 41) }); else D('granroll', b, 0.4 + 0.4 * sI, { land: true }); }
      }
      if ((s.type === 'B' || more(b) > more(b - 1)) && sI > 0.6 && cx.perc > 0) {
        D('cym', b, 0.35 + 0.5 * sI); D('gran', b, 0.5 + 0.5 * sI);
        if (s.isPeak && sI > 0.75) D('gong', b, 0.4 + 0.35 * sI);
        if (pal.bells && s.isPeak) { const g = segAt(b); add('drums', 'c_bells', b, b + 4, 60 + mod12(g.root - 60), 0.6, { ring: 4 }); }
      }
    });

    for (const { b, s, up } of climbs) { // the same where a curve climbs inside a section
      const I = Iat(b), roll = { land: true, m: 41 + mod12(s.shift + keyPc + 7 - 41) };
      D(up > 0.3 ? 'swell4' : 'swell2', b, 0.3 + 0.5 * I, { land: true });
      if (cx.perc > 0 && I > 0.55) { D(usesTimp ? 'timproll' : 'granroll', b, 0.35 + 0.4 * I, roll); D('gran', b, 0.4 + 0.5 * I); if (I > 0.65) D('cym', b, 0.3 + 0.5 * I); }
    }

    // ================================================================== texture: this track's own sound world
    const rE = R('extras', 'extras');
    for (const g of segs) {
      const s = g.sec, I = Iat(g.b);
      const amt = s.type === 'B' ? 0.5 : s.type === 'C' || s.type === 'intro' ? 1 : 0.75;
      const picks = [g.triad[0], g.triad[2], g.pcs[3] != null ? g.pcs[3] : g.triad[1]];
      if (pal.texture || (s.type === 'intro' && !(s.flat && s.I > 0.6)) || s.type === 'C') picks.slice(0, I < 0.2 ? 2 : 3).forEach((pc, k) => {
        const m = 60 + mod12(pc - 60) + (k === 2 ? 12 : 0);
        add('extras', 'tex', g.b, g.b + g.d, m, 0.5 * amt * (0.6 + 0.4 * I), { atk: 1.1, over: 0.9, dt: k * 0.05 });
      });
    }
    // echoes of the motif in the track's own bell voice, in the gaps of the melody
    const echo = rE.chance(0.65);
    if (echo) for (const s of sections) {
      if (s.type === 'outro' || (s.type === 'B' && s.I > 0.85 && !drawn)) continue;
      const every = s.type === 'C' || s.type === 'intro' ? 2 : 4;
      for (let k = every - 1; k < s.bars; k += every) {
        const b0 = (s.start + k) * bpb, g = segAt(b0), tones = [];
        mark(rE, 'echo' + b0);
        if (drawn && s.type === 'B' && force(s, b0) > 0.85) continue;
        for (let m = 76; m <= 96; m++) if (g.pcs.includes(mod12(m))) tones.push(m);
        let b = b0 + bpb / 2, idx = rE.int(0, Math.max(0, tones.length - 3));
        for (const d of motif.a.filter((x) => x > 0).slice(0, 3)) { if (b >= b0 + bpb) break; add('extras', 'sigp', b, b + 2, tones[clamp(idx, 0, tones.length - 1)], 0.36 + 0.1 * rE.float(), { ring: 3, far: true }); idx += rE.pick([1, 1, -1, 2]); b += Math.min(1, d) / (meter === 6 ? 1 : 1); }
      }
    }
    if (pal.harp && acc !== 'harp' && acc !== 'guitar') for (const g of segs) {
      const s = g.sec, I = Iat(g.b);
      mark(rE, 'harp' + g.b);
      if (!((s.type === 'A' && s.occ > 0) || (s.type === 'B' && I < 0.85)) || I < 0.35) continue;
      const vo = openVoicing(g, 48), n = Math.round(g.d / 0.5), dir = g.i % 3 === 2;
      for (let i = 0; i < n; i++) { const q = i % 8, idx = q < 5 ? q : 8 - q; if (dir && i % 2) continue; add('extras', 'harp', g.b + i * 0.5, g.b + i * 0.5 + 1.5, vo[Math.min(idx, vo.length - 1)], (0.36 + 0.2 * I) * (i % 4 === 0 ? 1 : 0.78) * (0.92 + 0.16 * rE.float()), { ring: 1.2, dt: rE.gauss() * 0.006 }); }
    }
    // backwards piano chords that bloom into a new chapter
    sections.forEach((s, i) => {
      mark(rE, 'back' + i);
      if (s.flat ? !i || cx.perc > 2 || !(s.type === 'C' || s.tag === 'v') : !i || !(s.type === 'C' || s.type === 'A' || rE.chance(0.4)) || sections[i - 1].bars < 2) return;
      const g = segAt(s.start * bpb);
      [g.triad[0], g.triad[1], g.triad[2]].forEach((pc, k) => ev.push({ part: 'extras', inst: 'revpiano', t: tb(s.start * bpb), d: Math.min(3, bpb * beatSec), m: 60 + mod12(pc - 60) + (k === 1 ? 12 : 0), v: 0.42, land: true }));
    });

    Object.assign(pal, MG.CINE.layers({ cx, R, segs, sections, segAt, Iat, add, D, tb, bpb, bpm, beats, bars, meter, dyn, leadOf, barSec, beatSec, pal, keyPc, minor, sig, again: rs, drawn, more, force, opens, closes, climbs, after, mark }));

    // ================================================================== pauses: everything stops dead, so that one line can be heard
    for (const s of sections) {
      if (s.tag !== 'Z') continue;
      const nx = sections[s.index + 1], a = s.time, z = nx ? nx.time : OFFSET + bars * barSec, b0 = s.start * bpb, len = s.bars * bpb, key = mod12(keyPc + s.shift), loud = (sections[s.index - 1] || {}).I1 || 0.5;
      for (let i = ev.length - 1; i >= 0; i--) {
        const e = ev[i];
        if (e.land) continue;
        if (e.t >= a - 0.05 && e.t < z - 0.05) ev.splice(i, 1);
        else if (e.t < a && e.d && e.t + e.d + Math.max(e.over || 0, e.ring || 0) > a) { e.d = Math.max(0.05, Math.min(e.d, a - 0.02 - e.t)); if (e.over) e.over = Math.min(e.over, 0.05); if (e.ring) e.ring = Math.min(e.ring, 0.2); }
      }
      if (s.stop === 0) { // one last blow, and the room rings
        const low = near12(key, 24), v = 0.55 + 0.45 * loud;
        [low, low + 12].forEach((m) => add('chords', 'c_piano', b0, b0 + len * 0.6, m, 0.85 * v, { ring: 2, keep: true }));
        add('bass', 'c_sub', b0, b0 + Math.min(2, len * 0.5), low + 12 > 41 ? low : low + 12, 0.8 * v, { atk: 0.008, over: 0.5, x: [[0, 1], [1, 0.2]] });
        if (cx.perc > 0) { D('gran', b0, v); D(cx.perc > 1 ? 'giant' : 'timp', b0, 0.9 * v, { m: 41 + mod12(key - 41) }); }
        if (cx.perc > 1 && cx.L && cx.L.braam) add('bass', 'braam', b0, b0 + Math.min(len * 0.7, bpb * 0.8), near12(key, 33), 0.66 * v, {});
      } else if (s.stop === 2) { // the clock goes on alone, or a heartbeat does
        if (cx.L && cx.L.tick) for (let q = 0; q < len; q++) D('tick', b0 + q, 0.34 * (q % 2 ? 0.7 : 1), { m: q % 2 });
        else for (let q = 0; q < len - 0.5; q += 2) { D('skick', b0 + q, 0.5); D('skick', b0 + q + 0.3 / beatSec, 0.34); }
      } else if (s.stop === 3) add('extras', sections.some((x) => leadOf(x) === 'piano') ? 'c_piano' : 'sigp', b0, b0 + len * 0.7, near12(mod12(key + (s.sub % 2 ? 7 : 0)), 79), 0.5, { ring: 3 }); // a single high note hangs in the air
      if (nx && s.stop % 2) { const g = segAt(nx.start * bpb); [g.triad[0], g.triad[1], g.triad[2]].forEach((pc, k) => ev.push({ part: 'extras', inst: 'revpiano', t: nx.time, d: Math.min(1.3, (z - a) * 0.5), m: 60 + mod12(pc - 60) + (k === 1 ? 12 : 0), v: 0.46, land: true })); }
    }

    // ================================================================== songs: the opening blow, and who stays silent where
    const CORE = new Set(['gran', 'giant', 'tom', 'timp', 'skick', 'ssnr', 'snr', 'brake', 'anvil', 'frame', 'framem', 'darlo', 'darhi', 'clap', 'conga', 'heart']);
    // more energy brings back who was resting, the rhythm section last; instrumentals stay without the tune
    const WAKES = { core: 0.5, bass: 0.4, drums: 0.34, chords: 0.28, extras: 0.28 }, woken = (e, what) => { if (!drawn) return false; const b = barOf(e.t); return drawn[b] > 0 && Iat(b * bpb) >= WAKES[what]; };
    if (sections[0].way === 'tease' && sections[1]) song.sweep = [[0, 300], [sections[1].time, 9000]]; // heard through a wall, then the door opens
    for (const s of sections) {
      if (!s.flat || s.tag === 'Z') continue;
      const a = s.index ? s.time - 0.05 : -1, nx = sections[s.index + 1], z = nx ? nx.time - 0.05 : OFFSET + bars * barSec, lead = nx ? z - bpb * beatSec : z;
      const blow = s.way === 'hit', has = (x) => s.out.has(x);
      if (!blow && !s.out.size) continue;
      for (let i = ev.length - 1; i >= 0; i--) {
        const e = ev[i];
        if (e.t < a || e.t >= z || e.land || (e.keep && e.t > lead)) continue;
        if (blow || (e.part !== 'melody' && has(e.part) && !woken(e, e.part)) || (e.part === 'drums' && has('core') && CORE.has(e.inst) && !(e.t > lead && nx.I > s.I) && !woken(e, 'core'))) ev.splice(i, 1);
      }
      if (!blow) continue;
      // the whole orchestra strikes a short rhythm, then the room rings before the music starts
      const g = segAt(s.start * bpb), b0 = s.start * bpb, big = cx.perc > 0 || cx.brass < 9, len = s.bars * bpb;
      const beatsOf = (meter === 4 ? [[0], [0, 0.75, 1.5], [0, 1.5], [0, 0.5, 1.5], [0, 2], [0, 0.75, 1.5, 2.5]] : meter === 6 ? [[0], [0, 1], [0, 1.5], [0, 0.5, 1]] : [[0], [0, 1], [0, 1.5], [0, 0.5, 1]])[s.sub % (meter === 4 ? 6 : 4)];
      const strikes = len > bpb + 0.1 && s.sub % 3 ? beatsOf.concat(beatsOf.map((x) => x + bpb)) : beatsOf, low = 28 + mod12(g.root - 28), chord = T.voiceChord(g.triad, 62, null, 4);
      strikes.forEach((q, i) => {
        const b = b0 + q, last = i === strikes.length - 1, d = last ? Math.min(2, len - q) : Math.max(0.3, (strikes[i + 1] - q) * 0.8), v = (i && !last ? 0.8 : 1) * (0.72 + 0.28 * s.I);
        const bow = last ? [[0, 1], [0.35, 0.8], [1, 0.25]] : [[0, 1], [1, 0.7]];
        chord.concat(chord[chord.length - 1] + 12 <= 86 ? chord[0] + 12 : []).forEach((m, k) => add('chords', m >= 55 ? 'c_vln' : m >= 48 ? 'c_vla' : 'c_vc', b, b + d, m, 0.7 * v, { atk: 0.012, x: bow, over: last ? 0.35 : 0.05, keep: true, div: k % 2 }));
        add('bass', 'c_cb', b, b + d, low, 0.95 * v, { atk: 0.012, x: bow, over: 0.2 }); if (big) add('bass', 'c_sub', b, b + Math.min(d, 1.5), low < 31 ? low + 12 : low, 0.7 * v, { atk: 0.01 });
        if (cx.brass < 9) { [near12(g.root, 41), near12(g.root, 53), ...chord.slice(0, 3)].forEach((m) => add('chords', 'c_stac', b, b + 0.4, m, 0.85 * v, { keep: true })); if (last) { add('chords', 'c_low', b, b + d, low + 12, 0.8 * v, { atk: 0.02, x: bow, over: 0.2, keep: true }); T.voiceChord(g.triad, 57, null, 3).forEach((m) => add('chords', 'c_horn', b, b + d, m, 0.7 * v, { atk: 0.02, x: bow, over: 0.2, keep: true })); } }
        else [low + 12, low + 24, ...chord].forEach((m) => add('chords', 'c_piano', b, b + d, m, 0.62 * v, { ring: last ? 2 : 0.3, keep: true }));
        if (big) { D('gran', b, v); D(cx.perc > 1 ? 'giant' : 'timp', b, 0.9 * v, { m: 41 + mod12(g.root - 41) }); if (last || !i) D('cym', b, 0.7 * v); if (cx.perc > 2) D('anvil', b, 0.4 * v); }
      });
      if (big && s.sub % 2 && nx) for (let q = 0; q < 4; q++) D(cx.perc > 1 ? 'tom' : 'timp', nx.start * bpb - 1 + q * 0.25, 0.4 + 0.14 * q, { m: 41 + mod12(segAt(nx.start * bpb).root - 41) }); // four strokes that pull into the first chapter
      if (cx.L.braam) add('bass', 'braam', b0, b0 + Math.min(len, bpb * 1.2), low < 33 ? low + 12 : low, 0.8, {});
    }

    // ================================================================== ending
    if (ending !== 'fade') {
      const lastS = sections[sections.length - 1], key = mod12(keyPc + lastS.shift), g0 = segs[segs.length - 1], from = ev.length;
      const fin = { root: key, triad: [key, mod12(key + (minor ? 3 : 4)), mod12(key + 7)], pcs: [key, mod12(key + (minor ? 3 : 4)), mod12(key + 7)] };
      if (minor && rH.chance(0.18)) fin.triad[1] = fin.pcs[1] = mod12(key + 4); // a warm major ending now and then
      const I = Iat(beats - 0.01), b = beats, hit = ending === 'stinger', len = hit ? 1.1 / beatSec : Math.max(1, (tail - 0.6) / beatSec);
      const v = VOICES.map((vo, k) => { let bm = null; for (let m = vo.lo; m <= vo.hi; m++) if (fin.triad.includes(mod12(m)) && (bm === null || Math.abs(m - g0.v[k]) < Math.abs(bm - g0.v[k]))) bm = m; return bm; });
      if (!v.map(mod12).includes(fin.triad[1])) { let m = VOICES[1].lo; while (mod12(m) !== fin.triad[1]) m++; v[1] = m; }
      const lvl = hit ? 1 : 0.34 + 0.4 * I;
      const bow = hit ? [[0, 1], [0.6, 0.9], [1, 0.4]] : [[0, 0.85], [0.25, 1], [1, 0.08]];
      VOICES.forEach((vo, k) => { if (hit || I > vo.th * 0.55) add('chords', vo.inst, b, b + len, v[k], vo.g * lvl * 1.05, { x: bow, atk: hit ? 0.03 : 0.3, over: 0.4, leg: !hit, div: vo.div }); });
      const bm = 28 + mod12(key - 28);
      if (cx.bass !== 'none') add('bass', cx.bass === 'synth' ? 'sbass' : 'c_cb', b, b + len, bm, 0.8 * lvl + 0.1, { x: bow, atk: hit ? 0.02 : 0.2, over: 0.4 });
      if (cx.bass === 'none') add('bass', 'drone', b, b + len, bm + (bm < 33 ? 12 : 0), 0.4 * lvl + 0.1, { x: bow, atk: 0.4, over: 0.4 });
      else if (hit || I > 0.4) add('bass', 'c_sub', b, b + Math.min(len, 2.5), bm < 31 ? bm + 12 : bm, 0.6 * lvl, { atk: 0.03 });
      if (acc === 'guitar') T.guitarVoicing(fin.triad, key, 6).forEach((m, k) => add('chords', 'guitar', b, b + len, m, 0.6, { dt: k * 0.035, ring: 2 }));
      else if (acc !== 'none' || cx.L.lowpiano) {
        const inst = acc === 'harp' ? 'harp' : FIG3[acc] ? ACC_INST[acc] : acc === 'pizz' && cx.plain ? 'c_pizz' : 'c_piano';
        const b1 = FIG3[acc] ? FIG3[acc][0] + mod12(key - FIG3[acc][0]) : bm + 12;
        [b1, b1 + 12, ...T.voiceChord(fin.triad, 66, null, 3)].forEach((m, k) => add('chords', inst, b, b + len, m, hit ? 0.85 : 0.36 + 0.25 * I, { dt: hit ? 0 : k * 0.045, ring: 3 }));
      }
      const who = leadOf(lastS) || pal.A, lastN = line[line.length - 1];
      if (lastN && who) {
        let m = null; const [lo, hi] = RANGE[who];
        for (let q = lo; q <= hi; q++) if (mod12(q) === key && (m === null || Math.abs(q - lastN.m) < Math.abs(m - lastN.m))) m = q;
        if (m !== null) add('melody', INST_OF[who], b, b + len * 0.9, m, 0.5 + 0.4 * lvl, SUSTAINS.has(who) ? { x: bow, leg: !hit, atk: hit ? 0.03 : null, over: 0.3 } : { ring: 3, dt: 0.02 });
      }
      if (pal.texture && !hit) fin.triad.forEach((pc) => add('extras', 'tex', b, b + len, 60 + mod12(pc - 60), 0.4, { atk: 0.8, over: 1 }));
      if (hit) {
        ['gran', 'cym', 'giant'].forEach((x) => D(x, b, 1)); D('timp', b, 1, { m: 41 + mod12(key - 41) });
        T.voiceChord(fin.triad, 57, null, 3).forEach((m) => add('chords', 'c_horn', b, b + len, m, 0.9, { x: bow, atk: 0.02 }));
        add('chords', 'c_low', b, b + len, bm < 34 ? bm + 12 : bm, 0.95, { x: bow, atk: 0.02 });
      } else if (I > 0.6 && cx.perc) { D('gran', b, 0.6); D('timp', b, 0.5, { m: 41 + mod12(key - 41) }); }
      else if (cx.perc && lastS.set && ['bass', 'chords', 'tune'].every((p) => lastS.out.has(p))) D('gran', b, 0.25 + 0.5 * I); // only the drums are left: one last stroke
      // a given song ends with those who play in its last section, unless somebody asks for a final hit
      if (lastS.set && settings.ending !== 'stinger') for (let i = ev.length - 1; i >= from; i--) if (lastS.out.has(ev[i].part === 'melody' ? 'tune' : ev[i].part)) ev.splice(i, 1);
    }

    // ---------------- tidy up
    const parts = settings.parts || {};
    for (const e of ev) { // everybody plays harder in the chorus than in the verse; the tune keeps most of its strength
      if (e.land || e.t >= song.endT - 0.05) continue;
      let s = sections[0]; for (const x of sections) if (x.index && x.time <= e.t + 0.05) s = x;
      const d = drawn ? drawn[barOf(e.t)] : 0;
      if (!d && (!s.flat || s.touch === 1)) continue;
      const nx = sections[s.index + 1], f = (!s.flat ? 1 : s.tag === 'P' ? lerp(s.touch, 1, clamp((e.t - s.time) / ((nx ? nx.time : song.endT) - s.time), 0, 1)) : s.touch) * (d ? clamp(1 + 0.025 * d, 0.7, s.flat ? Math.max(1, 1.04 / s.touch) : 1.1) : 1);
      e.v = clamp(e.v * (e.part === 'melody' ? 1 - (1 - f) * 0.4 : f), 0.02, 1);
    }
    const score = MG.CINE.arrange({ ev, line, tb, segAt, sections, cx, R, beats, bpb, accInst: acc === 'none' ? null : ACC_INST[acc] === 'harp' ? 'c_harp' : ACC_INST[acc], drawn, force, marks });
    song.events = score.filter((e) => parts[e.part] !== false && Number.isFinite(e.t) && (e.t < settings.duration || e.land));
    song.events.sort((a, b) => a.t - b.t);
    song.line = line;
    // how strong every bar is on the scale from 0 to 10: by itself, and with the curve
    song.power = [...Array(bars).keys()].map((b) => { const s = secAt(b * bpb + 0.01), mid = (b + 0.5) * bpb, z = s.tag === 'Z' ? 0 : 10; return { t: b ? tb(b * bpb) : 0, own: Iat0(mid) * z, now: Iat(mid) * z, fixed: fixed(s) }; });
    /** The tune and the chords of this song, for playing it in another style. */
    song.theme = () => {
      if (th && !rs.melody && !rs.chords) return settings.scale ? MG.THEME.recast(th.src, mode) : th.src; // it was borrowed, so it is passed on as it came
      const sheet = {}, hook = {}, chord = (g, s) => MG.THEME.chordFrom(g.pcs, g.root, mod12(keyPc + s.shift));
      for (const id of ['A', 'B', 'C']) {
        const src = { A: pA, B: pB, C: pC }[id], hr = id === 'C' ? 2 : pal.hr, bars8 = [...Array(8).keys()], got = [];
        sheet[id] = bars8.map((j) => (lent ? lent.sheet[id][j % lent.bars].map((c) => c.sym) : [col(src[Math.floor(j / hr) % src.length])]));
        for (const { s, notes, at, loop } of heard[id] || []) for (let k = 0; k < s.bars; k++) {
          const j = MG.THEME.bar(k + at, loop), b0 = (s.start + k) * bpb; if (j > 7 || got[j]) continue;
          sheet[id][j] = [chord(segAt(b0), s), chord(segAt(b0 + 2), s)]; got[j] = [];
          for (const n of notes) { if (n.k !== k) continue; const l = got[j][got[j].length - 1]; if (n.pass && l) l.d += n.d * 4; else got[j].push({ k: j, st: (n.b - b0) * 4, d: n.d * 4, m: n.m - s.shift }); }
        }
        hook[id] = bars8.flatMap((j) => got[j] || (j > 3 && got[j - 4] ? got[j - 4].map((n) => Object.assign({}, n, { k: j })) : [])); // a tune that was only heard halfway starts again
      }
      return MG.THEME.from({ style: th ? th.src.style : settings.style, flavor: th ? th.src.flavor : st.flavorIndex, meter, mode, key: keyPc, bpm, sheet, hook });
    };
    return song;
  };
})();
